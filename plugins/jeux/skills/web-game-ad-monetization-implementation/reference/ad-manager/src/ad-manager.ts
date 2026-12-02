import type {
  AdHooks,
  AdProvider,
  AnalyticsSink,
  Clock,
  Decision,
  GameState,
  InterstitialOutcome,
  InterstitialResult,
  PlacementConfig,
  RewardOutcome,
  RewardedResult,
} from "./types.ts";

export interface AdManagerOptions {
  provider: AdProvider;
  placements: Record<string, PlacementConfig>;
  hooks: AdHooks;
  analytics: AnalyticsSink;
  /** Called whenever the manager needs to know what the game is doing. */
  getGameState: () => GameState;
  clock?: Clock;
  /** Extra context attached to every analytics event. */
  context?: Record<string, unknown>;
}

interface PlacementRuntime {
  lastShownAt: number | null;
  lastDeclinedAt: number | null;
  opportunities: number;
  shownThisSession: number;
}

const systemClock: Clock = { now: () => Date.now() };

/**
 * AdManager owns every decision about whether an ad may be shown, and owns the
 * pause/resume lifecycle around it. Game code never talks to the SDK directly.
 *
 * Two invariants this class exists to protect:
 *
 *   1. A reward is granted if and only if the provider reported `rewarded`.
 *   2. The game always resumes — on success, on no-fill, on error, on adblock,
 *      on an exception thrown inside the provider.
 */
export class AdManager {
  private readonly provider: AdProvider;
  private readonly placements: Record<string, PlacementConfig>;
  private readonly hooks: AdHooks;
  private readonly analytics: AnalyticsSink;
  private readonly getGameState: () => GameState;
  private readonly clock: Clock;
  private readonly context: Record<string, unknown>;

  private readonly runtime = new Map<string, PlacementRuntime>();

  /** Guards against overlapping ad calls from double-clicks or racing screens. */
  private adShowing = false;

  /**
   * Set between "player accepted the offer" and "provider reported an outcome".
   * Cleared before the reward is handed to the game, so a second callback from a
   * misbehaving SDK cannot grant the reward twice.
   */
  private pendingRewardToken: string | null = null;

  private initialised = false;

  constructor(options: AdManagerOptions) {
    this.provider = options.provider;
    this.placements = options.placements;
    this.hooks = options.hooks;
    this.analytics = options.analytics;
    this.getGameState = options.getGameState;
    this.clock = options.clock ?? systemClock;
    this.context = options.context ?? {};
  }

  async init(): Promise<void> {
    if (this.initialised) return;
    try {
      await this.provider.init();
    } catch (error) {
      // A dead SDK must never stop the game from starting.
      this.track("ad_provider_init_failed", { error: String(error) });
    }
    this.initialised = true;
  }

  get isAdShowing(): boolean {
    return this.adShowing;
  }

  /**
   * Ask whether a placement may fire right now, without firing it.
   *
   * Use this to decide whether to render a rewarded button at all. Rendering a
   * button that will be refused is worse than not rendering it.
   */
  canShow(placementId: string): Decision {
    const placement = this.placements[placementId];
    if (!placement) return { allowed: false, reason: "unknown_placement" };
    return this.evaluate(placement, this.getGameState());
  }

  /**
   * Request a non-rewarded fullscreen ad at a natural break.
   *
   * Always resolves. `shown` tells you whether an ad actually played; the game
   * must continue its transition either way.
   */
  async requestInterstitial(placementId: string): Promise<InterstitialOutcome> {
    const placement = this.placements[placementId];
    if (!placement) {
      return { shown: false, decision: { allowed: false, reason: "unknown_placement" } };
    }

    this.countOpportunity(placement.id);
    this.track("ad_placement_opportunity", { placement_id: placement.id, ad_type: "interstitial" });

    const decision = this.evaluate(placement, this.getGameState());
    if (!decision.allowed) {
      this.track("interstitial_skipped", {
        placement_id: placement.id,
        reason_skipped: decision.reason,
      });
      return { shown: false, decision };
    }

    this.track("interstitial_opportunity", { placement_id: placement.id });

    const result = await this.runGuarded(placement.id, "interstitial", () =>
      this.provider.showInterstitial(placement.id),
    );

    if (result.status === "shown") {
      this.markShown(placement.id);
      this.track("interstitial_complete", { placement_id: placement.id });
    } else {
      this.track(`interstitial_${result.status}`, {
        placement_id: placement.id,
        error: "error" in result ? String(result.error) : undefined,
      });
    }

    return { shown: result.status === "shown", result, decision };
  }

  /**
   * Record that the player was shown a rewarded offer and declined it.
   *
   * Call this from the "No thanks" button. It is what makes
   * `declineCooldownSeconds` work, and it is a genuinely useful analytics
   * signal — decline rate tells you whether the reward is worth the 30 seconds.
   */
  declineRewarded(placementId: string): void {
    const rt = this.runtimeFor(placementId);
    rt.lastDeclinedAt = this.clock.now();
    this.track("rewarded_ad_decline", { placement_id: placementId });
  }

  /** Fire when the offer UI becomes visible, for offer→accept funnel maths. */
  trackRewardedOffer(placementId: string, rewardAmount?: number): void {
    this.track("rewarded_ad_offer", {
      placement_id: placementId,
      reward_id: this.placements[placementId]?.rewardId,
      reward_amount: rewardAmount,
    });
  }

  /**
   * Show a rewarded ad. MUST be called from a direct player action.
   *
   * The caller grants the reward if and only if `rewarded === true`.
   */
  async showRewarded(placementId: string): Promise<RewardOutcome> {
    const placement = this.placements[placementId];
    if (!placement) {
      return { rewarded: false, decision: { allowed: false, reason: "unknown_placement" } };
    }

    const decision = this.evaluate(placement, this.getGameState());
    if (!decision.allowed) {
      this.track("rewarded_ad_blocked", {
        placement_id: placement.id,
        reason_skipped: decision.reason,
      });
      return { rewarded: false, decision };
    }

    this.track("rewarded_ad_accept", {
      placement_id: placement.id,
      reward_id: placement.rewardId,
    });

    // The token is what makes double-granting impossible: it is minted here and
    // consumed exactly once below.
    const token = `${placement.id}:${this.clock.now()}:${Math.random().toString(36).slice(2)}`;
    this.pendingRewardToken = token;

    const result = await this.runGuarded(placement.id, "rewarded", () =>
      this.provider.showRewarded(placement.id),
    );

    const tokenStillValid = this.pendingRewardToken === token;
    this.pendingRewardToken = null;

    if (result.status === "rewarded" && tokenStillValid) {
      this.markShown(placement.id);
      this.track("rewarded_ad_complete", { placement_id: placement.id });
      this.track("reward_granted", {
        placement_id: placement.id,
        reward_id: placement.rewardId,
      });
      return { rewarded: true, result, decision, rewardId: placement.rewardId };
    }

    if (result.status === "rewarded" && !tokenStillValid) {
      // Duplicate/late callback. Loud, because it means the adapter is wrong.
      this.track("reward_blocked", { placement_id: placement.id, reason: "stale_token" });
      return { rewarded: false, result, decision };
    }

    this.track(`rewarded_ad_${result.status}`, {
      placement_id: placement.id,
      error: "error" in result ? String(result.error) : undefined,
    });
    this.track("reward_blocked", { placement_id: placement.id, reason: result.status });

    return { rewarded: false, result, decision };
  }

  // ---------------------------------------------------------------- internals

  /**
   * Wraps every provider call in the pause/resume contract.
   *
   * The `finally` block is the whole point: whatever the provider does —
   * resolves, rejects, hangs up on us, throws synchronously — the player gets
   * their game back.
   */
  private async runGuarded<T extends InterstitialResult | RewardedResult>(
    placementId: string,
    adType: string,
    run: () => Promise<T>,
  ): Promise<T> {
    this.adShowing = true;
    this.hooks.pauseGame();
    this.hooks.disableInput();
    this.hooks.muteAudio();
    this.track(`${adType}_start`, { placement_id: placementId });

    try {
      return await run();
    } catch (error) {
      this.track(`${adType}_error`, { placement_id: placementId, error: String(error) });
      return { status: "error", error } as T;
    } finally {
      this.adShowing = false;
      this.hooks.unmuteAudio();
      this.hooks.enableInput();
      this.hooks.resumeGame();
    }
  }

  private evaluate(placement: PlacementConfig, state: GameState): Decision {
    if (this.adShowing) return { allowed: false, reason: "ad_already_showing" };

    // A hidden tab means the player is not watching. Showing an ad here burns an
    // impression and, on some networks, counts as invalid traffic.
    if (state.isDocumentHidden) return { allowed: false, reason: "document_hidden" };

    if (state.isActiveGameplay) return { allowed: false, reason: "active_gameplay" };

    if (placement.naturalBreakRequired && !state.isAtNaturalBreak) {
      return { allowed: false, reason: "not_at_natural_break" };
    }

    if (placement.suppressDuringTutorial && !state.tutorialComplete) {
      return { allowed: false, reason: "tutorial_incomplete" };
    }

    if (
      placement.minActiveGameplaySeconds !== undefined &&
      state.activeGameplaySeconds < placement.minActiveGameplaySeconds
    ) {
      return { allowed: false, reason: "min_gameplay_not_reached" };
    }

    if (placement.suppressWhenFrustrated && state.isFrustrated) {
      return { allowed: false, reason: "player_frustrated" };
    }

    const rt = this.runtimeFor(placement.id);
    const now = this.clock.now();

    if (placement.maxPerSession !== undefined && rt.shownThisSession >= placement.maxPerSession) {
      return { allowed: false, reason: "session_cap_reached" };
    }

    if (
      placement.declineCooldownSeconds !== undefined &&
      rt.lastDeclinedAt !== null &&
      now - rt.lastDeclinedAt < placement.declineCooldownSeconds * 1000
    ) {
      return { allowed: false, reason: "recently_declined" };
    }

    // CrazyGames and Poki explicitly want an ad request at every opportunity and
    // throttle server-side. Applying our own cooldown on top only loses revenue,
    // so we defer to the platform for interstitials.
    const platformPaces =
      placement.type === "interstitial" && this.provider.platformControlsInterstitialPacing === true;

    if (!platformPaces) {
      if (
        placement.cooldownSeconds !== undefined &&
        rt.lastShownAt !== null &&
        now - rt.lastShownAt < placement.cooldownSeconds * 1000
      ) {
        return { allowed: false, reason: "cooldown_active" };
      }

      if (
        placement.everyNthOpportunity !== undefined &&
        placement.everyNthOpportunity > 1 &&
        rt.opportunities % placement.everyNthOpportunity !== 0
      ) {
        return { allowed: false, reason: "nth_opportunity_not_reached" };
      }
    }

    return { allowed: true };
  }

  private runtimeFor(placementId: string): PlacementRuntime {
    let rt = this.runtime.get(placementId);
    if (!rt) {
      rt = { lastShownAt: null, lastDeclinedAt: null, opportunities: 0, shownThisSession: 0 };
      this.runtime.set(placementId, rt);
    }
    return rt;
  }

  private countOpportunity(placementId: string): void {
    this.runtimeFor(placementId).opportunities += 1;
  }

  private markShown(placementId: string): void {
    const rt = this.runtimeFor(placementId);
    rt.lastShownAt = this.clock.now();
    rt.shownThisSession += 1;
  }

  private track(name: string, props: Record<string, unknown>): void {
    const clean: Record<string, unknown> = { ...this.context };
    for (const [key, value] of Object.entries(props)) {
      if (value !== undefined) clean[key] = value;
    }
    clean.provider = this.provider.name;
    this.analytics.track({ name, props: clean });
  }
}
