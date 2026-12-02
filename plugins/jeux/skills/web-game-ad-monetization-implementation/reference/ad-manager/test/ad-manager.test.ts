import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { AdManager } from "../src/ad-manager.ts";
import { MockAdProvider } from "../src/providers/mock.ts";
import type { AnalyticsEvent, GameState, PlacementConfig } from "../src/types.ts";

// ---------------------------------------------------------------- test harness

class TestClock {
  t: number;
  constructor(start = 1_000_000) {
    this.t = start;
  }
  now(): number {
    return this.t;
  }
  advanceSeconds(s: number): void {
    this.t += s * 1000;
  }
}

function makeHooks() {
  const log: string[] = [];
  return {
    log,
    hooks: {
      pauseGame: () => void log.push("pauseGame"),
      resumeGame: () => void log.push("resumeGame"),
      muteAudio: () => void log.push("muteAudio"),
      unmuteAudio: () => void log.push("unmuteAudio"),
      disableInput: () => void log.push("disableInput"),
      enableInput: () => void log.push("enableInput"),
    },
  };
}

function makeAnalytics() {
  const events: AnalyticsEvent[] = [];
  return {
    events,
    names: () => events.map((e) => e.name),
    sink: { track: (e: AnalyticsEvent) => void events.push(e) },
  };
}

const atBreak: GameState = {
  isActiveGameplay: false,
  isAtNaturalBreak: true,
  tutorialComplete: true,
  activeGameplaySeconds: 600,
  isFrustrated: false,
  isDocumentHidden: false,
};

const testPlacements: Record<string, PlacementConfig> = {
  levelComplete: {
    id: "levelComplete",
    type: "interstitial",
    naturalBreakRequired: true,
    minActiveGameplaySeconds: 90,
    cooldownSeconds: 180,
    suppressDuringTutorial: true,
  },
  everyThird: {
    id: "everyThird",
    type: "interstitial",
    naturalBreakRequired: true,
    everyNthOpportunity: 3,
  },
  revive: {
    id: "revive",
    type: "rewarded",
    naturalBreakRequired: true,
    maxPerSession: 2,
    declineCooldownSeconds: 120,
    suppressDuringTutorial: true,
    suppressWhenFrustrated: true,
    rewardId: "revive_50",
  },
};

function setup(
  overrides: {
    state?: Partial<GameState>;
    provider?: MockAdProvider;
    placements?: Record<string, PlacementConfig>;
  } = {},
) {
  const clock = new TestClock();
  const provider = overrides.provider ?? new MockAdProvider();
  const { hooks, log } = makeHooks();
  const analytics = makeAnalytics();
  const state: GameState = { ...atBreak, ...overrides.state };

  const manager = new AdManager({
    provider,
    placements: overrides.placements ?? testPlacements,
    hooks,
    analytics: analytics.sink,
    getGameState: () => state,
    clock,
  });

  return { manager, provider, clock, log, analytics, state };
}

// ------------------------------------------------------------ gating decisions

describe("placement gating", () => {
  it("refuses an interstitial during active gameplay", async () => {
    const { manager, provider } = setup({ state: { isActiveGameplay: true } });
    const outcome = await manager.requestInterstitial("levelComplete");

    assert.equal(outcome.shown, false);
    assert.deepEqual(outcome.decision, { allowed: false, reason: "active_gameplay" });
    assert.equal(provider.calls.length, 0, "provider must not be called at all");
  });

  it("refuses when the placement requires a natural break and the game is not at one", async () => {
    const { manager } = setup({ state: { isAtNaturalBreak: false } });
    const outcome = await manager.requestInterstitial("levelComplete");
    assert.deepEqual(outcome.decision, { allowed: false, reason: "not_at_natural_break" });
  });

  it("refuses before the tutorial is complete", async () => {
    const { manager } = setup({ state: { tutorialComplete: false } });
    const outcome = await manager.requestInterstitial("levelComplete");
    assert.deepEqual(outcome.decision, { allowed: false, reason: "tutorial_incomplete" });
  });

  it("refuses before the player has enough active gameplay time", async () => {
    const { manager } = setup({ state: { activeGameplaySeconds: 30 } });
    const outcome = await manager.requestInterstitial("levelComplete");
    assert.deepEqual(outcome.decision, { allowed: false, reason: "min_gameplay_not_reached" });
  });

  it("refuses while the browser tab is hidden", async () => {
    const { manager } = setup({ state: { isDocumentHidden: true } });
    const outcome = await manager.requestInterstitial("levelComplete");
    assert.deepEqual(outcome.decision, { allowed: false, reason: "document_hidden" });
  });

  it("enforces the cooldown, then allows the ad once it expires", async () => {
    const { manager, clock } = setup();

    const first = await manager.requestInterstitial("levelComplete");
    assert.equal(first.shown, true);

    clock.advanceSeconds(60);
    const tooSoon = await manager.requestInterstitial("levelComplete");
    assert.deepEqual(tooSoon.decision, { allowed: false, reason: "cooldown_active" });

    clock.advanceSeconds(130); // 190s total, past the 180s cooldown
    const later = await manager.requestInterstitial("levelComplete");
    assert.equal(later.shown, true);
  });

  it("shows only on every Nth opportunity", async () => {
    const { manager, provider } = setup();

    const results = [];
    for (let i = 0; i < 6; i++) {
      results.push((await manager.requestInterstitial("everyThird")).shown);
    }

    assert.deepEqual(results, [false, false, true, false, false, true]);
    assert.equal(provider.calls.length, 2);
  });

  it("ignores local pacing when the platform paces interstitials itself", async () => {
    // CrazyGames, Poki, Yandex and Google H5 all throttle server-side and ask
    // the game to request at every opportunity.
    const provider = new MockAdProvider({ platformControlsInterstitialPacing: true });
    const { manager } = setup({ provider });

    const results = [];
    for (let i = 0; i < 4; i++) {
      results.push((await manager.requestInterstitial("everyThird")).shown);
    }

    assert.deepEqual(results, [true, true, true, true]);
  });

  it("still refuses active-gameplay placements when the platform paces ads", async () => {
    const provider = new MockAdProvider({ platformControlsInterstitialPacing: true });
    const { manager } = setup({ provider, state: { isActiveGameplay: true } });
    const outcome = await manager.requestInterstitial("everyThird");
    assert.deepEqual(outcome.decision, { allowed: false, reason: "active_gameplay" });
  });

  it("suppresses the revive offer when the player is frustrated", async () => {
    const { manager } = setup({ state: { isFrustrated: true } });
    const outcome = await manager.showRewarded("revive");
    assert.equal(outcome.rewarded, false);
    assert.deepEqual(outcome.decision, { allowed: false, reason: "player_frustrated" });
  });

  it("does not re-offer a rewarded placement right after it was declined", async () => {
    const { manager, clock } = setup();

    manager.declineRewarded("revive");
    assert.deepEqual(manager.canShow("revive"), { allowed: false, reason: "recently_declined" });

    clock.advanceSeconds(121);
    assert.deepEqual(manager.canShow("revive"), { allowed: true });
  });

  it("enforces the per-session cap", async () => {
    const { manager } = setup();

    assert.equal((await manager.showRewarded("revive")).rewarded, true);
    assert.equal((await manager.showRewarded("revive")).rewarded, true);

    const third = await manager.showRewarded("revive");
    assert.equal(third.rewarded, false);
    assert.deepEqual(third.decision, { allowed: false, reason: "session_cap_reached" });
  });

  it("reports unknown placements instead of silently doing nothing", async () => {
    const { manager } = setup();
    const outcome = await manager.requestInterstitial("does_not_exist");
    assert.deepEqual(outcome.decision, { allowed: false, reason: "unknown_placement" });
  });
});

// -------------------------------------------------------------- reward safety

describe("reward validation", () => {
  it("grants the reward only on a confirmed rewarded result", async () => {
    const provider = new MockAdProvider().queueRewarded({ status: "rewarded" });
    const { manager } = setup({ provider });

    const outcome = await manager.showRewarded("revive");
    assert.equal(outcome.rewarded, true);
    assert.equal(outcome.rewardId, "revive_50");
  });

  it("does NOT grant the reward when the player closes the ad early", async () => {
    const provider = new MockAdProvider().queueRewarded({ status: "closed" });
    const { manager, analytics } = setup({ provider });

    const outcome = await manager.showRewarded("revive");
    assert.equal(outcome.rewarded, false);
    assert.ok(analytics.names().includes("reward_blocked"));
    assert.ok(!analytics.names().includes("reward_granted"));
  });

  it("does NOT grant the reward on no-fill", async () => {
    const provider = new MockAdProvider().queueRewarded({ status: "no_fill" });
    const { manager } = setup({ provider });
    assert.equal((await manager.showRewarded("revive")).rewarded, false);
  });

  it("does NOT grant the reward on error", async () => {
    const provider = new MockAdProvider().queueRewarded({ status: "error", error: "boom" });
    const { manager } = setup({ provider });
    assert.equal((await manager.showRewarded("revive")).rewarded, false);
  });

  it("does NOT grant the reward when an adblocker is detected", async () => {
    const provider = new MockAdProvider().queueRewarded({ status: "adblock" });
    const { manager } = setup({ provider });
    assert.equal((await manager.showRewarded("revive")).rewarded, false);
  });

  it("does NOT grant the reward when the provider throws", async () => {
    const provider = new MockAdProvider();
    provider.throwOnNext = true;
    const { manager, log } = setup({ provider });

    const outcome = await manager.showRewarded("revive");
    assert.equal(outcome.rewarded, false);
    assert.ok(log.includes("resumeGame"), "the game must still resume after a throw");
  });

  it("grants only one reward when the button is double-clicked", async () => {
    const provider = new MockAdProvider();
    provider.latencyMs = 10;
    const { manager } = setup({ provider });

    const [a, b] = await Promise.all([
      manager.showRewarded("revive"),
      manager.showRewarded("revive"),
    ]);

    const granted = [a, b].filter((o) => o.rewarded).length;
    assert.equal(granted, 1, "exactly one of the two concurrent calls may grant");
    assert.equal(provider.calls.length, 1, "the SDK must be called once");

    const blocked = [a, b].find((o) => !o.rewarded)!;
    assert.deepEqual(blocked.decision, { allowed: false, reason: "ad_already_showing" });
  });
});

// ---------------------------------------------------- pause / resume contract

describe("pause and resume contract", () => {
  it("pauses, mutes and disables input before the ad, and restores after", async () => {
    const { manager, log } = setup();
    await manager.requestInterstitial("levelComplete");

    assert.deepEqual(log, [
      "pauseGame",
      "disableInput",
      "muteAudio",
      "unmuteAudio",
      "enableInput",
      "resumeGame",
    ]);
  });

  it("restores the game after a no-fill", async () => {
    const provider = new MockAdProvider().queueInterstitial({ status: "no_fill" });
    const { manager, log } = setup({ provider });

    const outcome = await manager.requestInterstitial("levelComplete");
    assert.equal(outcome.shown, false);
    assert.equal(log.filter((l) => l === "resumeGame").length, 1);
    assert.equal(log.filter((l) => l === "unmuteAudio").length, 1);
  });

  it("restores the game after an error", async () => {
    const provider = new MockAdProvider().queueInterstitial({ status: "error" });
    const { manager, log } = setup({ provider });

    await manager.requestInterstitial("levelComplete");
    assert.ok(log.includes("resumeGame"));
    assert.ok(log.includes("enableInput"));
  });

  it("never leaves adShowing set after a failure", async () => {
    const provider = new MockAdProvider();
    provider.throwOnNext = true;
    const { manager } = setup({ provider });

    await manager.requestInterstitial("levelComplete");
    assert.equal(manager.isAdShowing, false);
  });

  it("refuses a second ad while one is showing", async () => {
    const provider = new MockAdProvider();
    provider.latencyMs = 10;
    const { manager } = setup({ provider });

    const inFlight = manager.requestInterstitial("levelComplete");
    const second = await manager.requestInterstitial("everyThird");

    assert.deepEqual(second.decision, { allowed: false, reason: "ad_already_showing" });
    await inFlight;
  });
});

// ------------------------------------------------------------------ analytics

describe("analytics", () => {
  it("keeps offer, accept, complete and reward as four distinct events", async () => {
    const { manager, analytics } = setup();

    manager.trackRewardedOffer("revive", 50);
    await manager.showRewarded("revive");

    const names = analytics.names();
    assert.ok(names.includes("rewarded_ad_offer"));
    assert.ok(names.includes("rewarded_ad_accept"));
    assert.ok(names.includes("rewarded_ad_complete"));
    assert.ok(names.includes("reward_granted"));

    // Order matters for funnel maths.
    assert.ok(names.indexOf("rewarded_ad_offer") < names.indexOf("rewarded_ad_accept"));
    assert.ok(names.indexOf("rewarded_ad_accept") < names.indexOf("reward_granted"));
  });

  it("records a skip reason when a placement is refused", async () => {
    const { manager, analytics } = setup({ state: { isActiveGameplay: true } });
    await manager.requestInterstitial("levelComplete");

    const skipped = analytics.events.find((e) => e.name === "interstitial_skipped");
    assert.ok(skipped);
    assert.equal(skipped.props.reason_skipped, "active_gameplay");
  });

  it("counts an opportunity even when the ad is not shown", async () => {
    const { manager, analytics } = setup({ state: { activeGameplaySeconds: 10 } });
    await manager.requestInterstitial("levelComplete");

    assert.ok(analytics.names().includes("ad_placement_opportunity"));
  });

  it("tags every event with the provider name", async () => {
    const { manager, analytics } = setup();
    await manager.requestInterstitial("levelComplete");

    assert.ok(analytics.events.every((e) => e.props.provider === "mock"));
  });
});

// ------------------------------------------------------------------- lifecycle

describe("lifecycle", () => {
  let manager: AdManager;

  beforeEach(() => {
    manager = setup().manager;
  });

  it("survives a provider whose init rejects", async () => {
    const provider = new MockAdProvider();
    provider.init = async () => {
      throw new Error("no sdk");
    };
    const { manager: m, analytics } = setup({ provider });

    await m.init();
    assert.ok(analytics.names().includes("ad_provider_init_failed"));

    // And the game still works afterwards.
    const outcome = await m.requestInterstitial("levelComplete");
    assert.equal(outcome.shown, true);
  });

  it("is safe to init twice", async () => {
    await manager.init();
    await manager.init();
    assert.equal(manager.isAdShowing, false);
  });
});
