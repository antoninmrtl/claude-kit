import type { AdProvider, InterstitialResult, RewardedResult } from "../types.ts";

/**
 * Poki SDK adapter.
 *
 * Verified against https://sdk.poki.com/sdk-documentation on 2026-08-02.
 *
 * Platform facts encoded here:
 *
 * - `commercialBreak()` returns a promise that resolves whether or not an ad
 *   actually played. There is no "was it shown" signal, so `shown` here means
 *   "the break completed", which is all Poki lets you know.
 * - `rewardedBreak()` resolves with a boolean `withReward`. False means skipped
 *   or not played — no reward.
 * - Both accept an optional callback fired only when an ad will actually be
 *   shown; that is the correct moment to mute, per Poki's own example.
 * - Poki decides when the player is ready for another ad, so the docs ask you
 *   to signal as many commercial break opportunities as possible.
 * - `gameplayStart()` / `gameplayStop()` must bracket gameplay. They are not
 *   ad calls, but Poki uses them for pacing, so they are exposed here.
 */

interface PokiSdk {
  init?(): Promise<unknown>;
  setDebug?(on: boolean): void;
  gameLoadingFinished?(): void;
  gameplayStart?(): void;
  gameplayStop?(): void;
  commercialBreak(onAdStart?: () => void): Promise<void>;
  rewardedBreak(onAdStart?: () => void): Promise<boolean>;
}

declare global {
  interface Window {
    PokiSDK?: PokiSdk;
  }
}

export class PokiAdProvider implements AdProvider {
  readonly name = "poki";

  /** Poki decides ad timing; request at every natural break. */
  readonly platformControlsInterstitialPacing = true;

  private sdk: PokiSdk | null = null;

  async init(): Promise<void> {
    const sdk = globalThis.window?.PokiSDK ?? null;
    if (!sdk) return;
    try {
      await sdk.init?.();
      this.sdk = sdk;
    } catch {
      this.sdk = null;
    }
  }

  /** Call after your loader finishes so Poki can measure load-to-play. */
  gameLoadingFinished(): void {
    this.sdk?.gameLoadingFinished?.();
  }

  /** Bracket every gameplay segment with these two. */
  gameplayStart(): void {
    this.sdk?.gameplayStart?.();
  }

  gameplayStop(): void {
    this.sdk?.gameplayStop?.();
  }

  async showInterstitial(): Promise<InterstitialResult> {
    if (!this.sdk) return { status: "error", error: "sdk_unavailable" };
    try {
      let adActuallyStarted = false;
      await this.sdk.commercialBreak(() => {
        adActuallyStarted = true;
      });
      // Poki resolves either way. Reporting no_fill when nothing played keeps
      // our analytics honest about impressions.
      return adActuallyStarted ? { status: "shown" } : { status: "no_fill" };
    } catch (error) {
      return { status: "error", error };
    }
  }

  async showRewarded(): Promise<RewardedResult> {
    if (!this.sdk) return { status: "error", error: "sdk_unavailable" };
    try {
      const withReward = await this.sdk.rewardedBreak();
      return withReward ? { status: "rewarded" } : { status: "closed" };
    } catch (error) {
      return { status: "error", error };
    }
  }
}
