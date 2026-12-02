import type { AdProvider, InterstitialResult, RewardedResult } from "../types.ts";

/**
 * Google H5 Games Ads (Ad Placement API) adapter.
 *
 * Verified against https://developers.google.com/ad-placement/apis/adbreak
 * on 2026-08-02.
 *
 * Platform facts encoded here:
 *
 * - `adBreak({ type, name, beforeAd, afterAd, adBreakDone })`, where type is one
 *   of preroll | start | pause | next | browse | reward.
 * - `adBreakDone(placementInfo)` is ALWAYS called last, even when no ad showed.
 *   That makes it the only safe place to settle our promise.
 * - Rewarded flow is two-stage: `beforeReward(showAdFn)` fires only if an ad is
 *   available, and you must call `showAdFn()` from the player's click. Reward on
 *   `adViewed`; never on `adDismissed`.
 * - `breakStatus` values: notReady, timeout, invalid, error, noAdPreloaded,
 *   frequencyCapped, ignored, other, dismissed, viewed.
 * - Google applies its own frequency capping, hence
 *   `platformControlsInterstitialPacing = true`.
 *
 * NOTE on the rewarded flow: this adapter calls `showAdFn()` immediately,
 * because AdManager only reaches the provider after the player has already
 * clicked an explicit rewarded offer. If you instead want Google's own reward
 * prompt, surface `beforeReward` to your UI layer rather than auto-calling it.
 */

interface PlacementInfo {
  breakType?: string;
  breakName?: string;
  breakFormat?: "interstitial" | "reward";
  breakStatus?: string;
}

interface AdBreakParams {
  type: "preroll" | "start" | "pause" | "next" | "browse" | "reward";
  name?: string;
  beforeAd?: () => void;
  afterAd?: () => void;
  beforeReward?: (showAdFn: () => void) => void;
  adDismissed?: () => void;
  adViewed?: () => void;
  adBreakDone?: (info: PlacementInfo) => void;
}

declare global {
  interface Window {
    adBreak?: (params: AdBreakParams) => void;
    adConfig?: (params: Record<string, unknown>) => void;
  }
}

const NO_FILL_STATUSES = new Set(["noAdPreloaded", "notReady", "timeout", "other"]);

export class GoogleH5AdProvider implements AdProvider {
  readonly name = "google_h5";

  readonly platformControlsInterstitialPacing = true;

  private adBreak: ((params: AdBreakParams) => void) | null = null;

  async init(): Promise<void> {
    this.adBreak = globalThis.window?.adBreak ?? null;
    // Preloading is what makes the first break actually fill.
    globalThis.window?.adConfig?.({ preloadAdBreaks: "on" });
  }

  async showInterstitial(placementId: string): Promise<InterstitialResult> {
    if (!this.adBreak) return { status: "error", error: "sdk_unavailable" };

    return new Promise<InterstitialResult>((resolve) => {
      this.adBreak!({
        type: "next",
        name: placementId,
        // adBreakDone always fires last, so settling here cannot be missed.
        adBreakDone: (info) => {
          const status = info.breakStatus ?? "other";
          if (status === "viewed") return resolve({ status: "shown" });
          if (status === "frequencyCapped") return resolve({ status: "cooldown" });
          if (NO_FILL_STATUSES.has(status)) return resolve({ status: "no_fill" });
          resolve({ status: "error", error: status });
        },
      });
    });
  }

  async showRewarded(placementId: string): Promise<RewardedResult> {
    if (!this.adBreak) return { status: "error", error: "sdk_unavailable" };

    return new Promise<RewardedResult>((resolve) => {
      let viewed = false;

      this.adBreak!({
        type: "reward",
        name: placementId,
        // Fired only when an ad is available. The player already opted in, so
        // we show immediately.
        beforeReward: (showAdFn) => showAdFn(),
        adViewed: () => {
          viewed = true;
        },
        adDismissed: () => {
          viewed = false;
        },
        adBreakDone: (info) => {
          if (viewed || info.breakStatus === "viewed") return resolve({ status: "rewarded" });
          if (info.breakStatus === "dismissed") return resolve({ status: "closed" });
          const status = info.breakStatus ?? "other";
          if (NO_FILL_STATUSES.has(status) || status === "ignored") {
            return resolve({ status: "no_fill" });
          }
          resolve({ status: "error", error: status });
        },
      });
    });
  }
}
