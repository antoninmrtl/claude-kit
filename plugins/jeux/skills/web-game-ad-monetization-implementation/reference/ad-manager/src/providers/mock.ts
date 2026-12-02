import type { AdProvider, InterstitialResult, RewardedResult } from "../types.ts";

export interface MockCall {
  type: "interstitial" | "rewarded";
  placementId: string;
}

/**
 * Scriptable provider for tests and local development.
 *
 * Ship this as the default provider in dev builds. Being able to force a
 * no-fill or a dismissed rewarded ad on demand is the only practical way to
 * test the paths that actually break in production.
 */
export class MockAdProvider implements AdProvider {
  readonly name = "mock";

  readonly calls: MockCall[] = [];

  private interstitialQueue: InterstitialResult[] = [];
  private rewardedQueue: RewardedResult[] = [];

  private defaultInterstitial: InterstitialResult = { status: "shown" };
  private defaultRewarded: RewardedResult = { status: "rewarded" };

  /** When set, the provider throws instead of resolving. Tests the catch path. */
  throwOnNext = false;

  /** Resolve after this many ms of fake ad playback. */
  latencyMs = 0;

  private readonly options: { platformControlsInterstitialPacing?: boolean };

  constructor(options: { platformControlsInterstitialPacing?: boolean } = {}) {
    this.options = options;
  }

  get platformControlsInterstitialPacing(): boolean {
    return this.options.platformControlsInterstitialPacing === true;
  }

  async init(): Promise<void> {}

  /** Queue outcomes to be returned in order; falls back to the default after. */
  queueInterstitial(...results: InterstitialResult[]): this {
    this.interstitialQueue.push(...results);
    return this;
  }

  queueRewarded(...results: RewardedResult[]): this {
    this.rewardedQueue.push(...results);
    return this;
  }

  setDefaultInterstitial(result: InterstitialResult): this {
    this.defaultInterstitial = result;
    return this;
  }

  setDefaultRewarded(result: RewardedResult): this {
    this.defaultRewarded = result;
    return this;
  }

  async showInterstitial(placementId: string): Promise<InterstitialResult> {
    this.calls.push({ type: "interstitial", placementId });
    await this.wait();
    if (this.consumeThrow()) throw new Error("mock provider failure");
    return this.interstitialQueue.shift() ?? this.defaultInterstitial;
  }

  async showRewarded(placementId: string): Promise<RewardedResult> {
    this.calls.push({ type: "rewarded", placementId });
    await this.wait();
    if (this.consumeThrow()) throw new Error("mock provider failure");
    return this.rewardedQueue.shift() ?? this.defaultRewarded;
  }

  async isRewardedAvailable(): Promise<boolean> {
    return this.rewardedQueue[0]?.status !== "no_fill";
  }

  async hasAdblock(): Promise<boolean> {
    return false;
  }

  private consumeThrow(): boolean {
    if (!this.throwOnNext) return false;
    this.throwOnNext = false;
    return true;
  }

  private wait(): Promise<void> {
    if (this.latencyMs <= 0) return Promise.resolve();
    return new Promise((resolve) => setTimeout(resolve, this.latencyMs));
  }
}
