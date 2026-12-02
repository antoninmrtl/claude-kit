/**
 * Core types for the reference ad integration.
 *
 * Everything here is deliberately framework-agnostic: no DOM, no engine, no
 * global state. The AdManager is driven entirely through injected collaborators
 * so it can be unit-tested without a browser.
 */

export type AdType = "interstitial" | "rewarded";

/** Outcome of a non-rewarded fullscreen ad. */
export type InterstitialResult =
  | { status: "shown" }
  | { status: "no_fill" }
  | { status: "adblock" }
  | { status: "cooldown" }
  | { status: "error"; error?: unknown };

/**
 * Outcome of a rewarded ad.
 *
 * `rewarded` is the ONLY status that may grant a reward. Every other status —
 * including `closed` — must leave the player exactly as they were.
 */
export type RewardedResult =
  | { status: "rewarded" }
  | { status: "closed" }
  | { status: "no_fill" }
  | { status: "adblock" }
  | { status: "error"; error?: unknown };

/**
 * A platform SDK adapter.
 *
 * Implementations live in `src/providers/`. Adapters translate the platform's
 * callback shape into the two promises above and nothing else — no game logic,
 * no pausing, no reward granting.
 */
export interface AdProvider {
  readonly name: string;

  /** Called once before any ad request. Should resolve even if the SDK is absent. */
  init(): Promise<void>;

  showInterstitial(placementId: string): Promise<InterstitialResult>;

  showRewarded(placementId: string): Promise<RewardedResult>;

  /** Optional availability probe. Used to disable rewarded buttons honestly. */
  isRewardedAvailable?(placementId: string): Promise<boolean>;

  /** Optional adblock probe. Games must stay playable when this is true. */
  hasAdblock?(): Promise<boolean>;

  /**
   * True when the platform enforces its own interstitial pacing and expects the
   * game to request at every opportunity (CrazyGames, Poki). When true the
   * AdManager skips its local cooldown and everyNth gating for interstitials.
   */
  readonly platformControlsInterstitialPacing?: boolean;
}

export interface PlacementConfig {
  id: string;
  type: AdType;

  /** Refuse the placement unless the game reports it is at a natural break. */
  naturalBreakRequired: boolean;

  /** Refuse until the player has accumulated this much ACTIVE gameplay time. */
  minActiveGameplaySeconds?: number;

  /** Local pacing. Ignored for interstitials when the platform paces them itself. */
  cooldownSeconds?: number;

  /** Show on every Nth qualifying opportunity (3 = every third level transition). */
  everyNthOpportunity?: number;

  /** Hard cap per session. Applies to both types. */
  maxPerSession?: number;

  /** Never fire while the tutorial is incomplete. */
  suppressDuringTutorial?: boolean;

  /** Never fire while the player is in a frustration state (see GameState). */
  suppressWhenFrustrated?: boolean;

  /**
   * After the player declines a rewarded offer, suppress the same placement for
   * this long. Prevents nagging at the same decision point.
   */
  declineCooldownSeconds?: number;

  /** Human-readable reward id. Rewarded placements only. */
  rewardId?: string;
}

/**
 * What the game tells the AdManager about itself.
 *
 * The manager never inspects game internals; it asks these questions and
 * refuses placements based on the answers.
 */
export interface GameState {
  /** True while the player has control. An ad here is always a bug. */
  isActiveGameplay: boolean;

  /** True at level complete, game over, menu transition, etc. */
  isAtNaturalBreak: boolean;

  tutorialComplete: boolean;

  /** Seconds of ACTIVE gameplay, excluding menus, ads and idle tab time. */
  activeGameplaySeconds: number;

  /**
   * True when the player looks frustrated — repeated deaths on one level,
   * rapid retries, a just-failed tutorial step. Tune the heuristic per game;
   * `>= 3 consecutive failures on the same level` is a reasonable default.
   */
  isFrustrated: boolean;

  /** True while the browser tab is hidden. */
  isDocumentHidden: boolean;
}

export interface AdHooks {
  /** Freeze simulation, timers, spawns. Must be synchronous. */
  pauseGame(): void;
  /** Resume simulation and timers. Must be safe to call after any failure. */
  resumeGame(): void;
  muteAudio(): void;
  unmuteAudio(): void;
  disableInput(): void;
  enableInput(): void;
}

export interface AnalyticsEvent {
  name: string;
  props: Record<string, unknown>;
}

export interface AnalyticsSink {
  track(event: AnalyticsEvent): void;
}

/** Injected so tests can advance time deterministically. */
export interface Clock {
  now(): number;
}

export type DenyReason =
  | "active_gameplay"
  | "not_at_natural_break"
  | "tutorial_incomplete"
  | "min_gameplay_not_reached"
  | "cooldown_active"
  | "nth_opportunity_not_reached"
  | "session_cap_reached"
  | "player_frustrated"
  | "recently_declined"
  | "ad_already_showing"
  | "document_hidden"
  | "unknown_placement";

export type Decision =
  | { allowed: true }
  | { allowed: false; reason: DenyReason };

/** What the game gets back. `continue` is always true: flow never blocks. */
export interface InterstitialOutcome {
  shown: boolean;
  result?: InterstitialResult;
  decision: Decision;
}

export interface RewardOutcome {
  /** The ONLY field that should drive granting anything. */
  rewarded: boolean;
  result?: RewardedResult;
  decision: Decision;
  rewardId?: string;
}
