import type { AdProvider, InterstitialResult, RewardedResult } from "../types.ts";

/**
 * CrazyGames HTML5 SDK v3 adapter.
 *
 * Verified against https://docs.crazygames.com/sdk/video-ads/ and
 * https://docs.crazygames.com/requirements/ads/ on 2026-08-02.
 *
 * Platform facts encoded here:
 *
 * - `requestAd("midgame" | "rewarded", { adStarted, adFinished, adError })`.
 * - `adFinished` means watched to completion — for rewarded, this is the reward
 *   signal. There is no separate "closed" callback, so a dismissed rewarded ad
 *   arrives as `adError`.
 * - CrazyGames paces midgame ads itself (max roughly 1 per 3 minutes, taking
 *   rewarded and preroll into account) and silently ignores requests that are
 *   too early. The docs explicitly say to request at every opportune moment
 *   without tracking intervals yourself — hence
 *   `platformControlsInterstitialPacing = true`.
 * - Error codes: adsDisabledBasicLaunch, unfilled, adblock, adCooldown, other.
 */

type CrazyErrorData = { code?: string; message?: string } | string | undefined;

interface CrazyAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: CrazyErrorData) => void;
}

interface CrazySdk {
  ad: {
    requestAd(type: "midgame" | "rewarded", callbacks: CrazyAdCallbacks): void;
    hasAdblock?(): Promise<boolean>;
  };
}

declare global {
  interface Window {
    CrazyGames?: { SDK?: CrazySdk };
  }
}

function errorCode(error: CrazyErrorData): string {
  if (typeof error === "string") return error;
  return error?.code ?? "other";
}

export class CrazyGamesAdProvider implements AdProvider {
  readonly name = "crazygames";

  /** See class docs: the SDK throttles midgame ads for us. */
  readonly platformControlsInterstitialPacing = true;

  private sdk: CrazySdk | null = null;

  async init(): Promise<void> {
    this.sdk = globalThis.window?.CrazyGames?.SDK ?? null;
  }

  async showInterstitial(): Promise<InterstitialResult> {
    if (!this.sdk) return { status: "error", error: "sdk_unavailable" };

    return new Promise<InterstitialResult>((resolve) => {
      let settled = false;
      const done = (result: InterstitialResult) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };

      this.sdk!.ad.requestAd("midgame", {
        adFinished: () => done({ status: "shown" }),
        adError: (error) => {
          const code = errorCode(error);
          if (code === "unfilled") return done({ status: "no_fill" });
          if (code === "adblock") return done({ status: "adblock" });
          if (code === "adCooldown") return done({ status: "cooldown" });
          // adsDisabledBasicLaunch also lands here. The game must continue.
          done({ status: "error", error: code });
        },
      });
    });
  }

  async showRewarded(): Promise<RewardedResult> {
    if (!this.sdk) return { status: "error", error: "sdk_unavailable" };

    return new Promise<RewardedResult>((resolve) => {
      let settled = false;
      const done = (result: RewardedResult) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };

      this.sdk!.ad.requestAd("rewarded", {
        // The docs are explicit: reward on adFinished, never on adError.
        adFinished: () => done({ status: "rewarded" }),
        adError: (error) => {
          const code = errorCode(error);
          if (code === "unfilled") return done({ status: "no_fill" });
          if (code === "adblock") return done({ status: "adblock" });
          done({ status: "error", error: code });
        },
      });
    });
  }

  async hasAdblock(): Promise<boolean> {
    try {
      return (await this.sdk?.ad.hasAdblock?.()) ?? false;
    } catch {
      return false;
    }
  }
}
