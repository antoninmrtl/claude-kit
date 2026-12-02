import type { AdProvider, InterstitialResult, RewardedResult } from "../types.ts";

/**
 * Yandex Games SDK adapter.
 *
 * Verified against https://yandex.com/dev/games/doc/en/sdk/sdk-adv on 2026-08-02.
 *
 * Platform facts encoded here:
 *
 * - `ysdk.adv.showFullscreenAdv({ callbacks: { onOpen, onClose(wasShown), onError } })`.
 *   `onClose` fires on close, on error, AND when the ad failed to open because
 *   it was called too often — `wasShown` is how you tell the difference.
 * - `ysdk.adv.showRewardedVideo({ callbacks: { onOpen, onRewarded, onClose, onError } })`.
 *   `onRewarded` is the reward signal. `onClose` alone is not.
 * - Interstitial frequency is controlled by Yandex; rewarded may be called as
 *   often as you like.
 * - Yandex warns that accidental clicks during gameplay count as ad fraud and
 *   reduce revenue. Never fire on a timer during play.
 */

interface YandexCallbacks {
  onOpen?: () => void;
  onRewarded?: () => void;
  onClose?: (wasShown: boolean) => void;
  onError?: (error: unknown) => void;
}

interface YandexSdk {
  adv: {
    showFullscreenAdv(params: { callbacks: YandexCallbacks }): void;
    showRewardedVideo(params: { callbacks: YandexCallbacks }): void;
  };
}

declare global {
  interface Window {
    ysdk?: YandexSdk;
  }
}

export class YandexAdProvider implements AdProvider {
  readonly name = "yandex";

  /** Yandex controls fullscreen ad frequency itself. */
  readonly platformControlsInterstitialPacing = true;

  private sdk: YandexSdk | null = null;

  async init(): Promise<void> {
    this.sdk = globalThis.window?.ysdk ?? null;
  }

  async showInterstitial(): Promise<InterstitialResult> {
    if (!this.sdk) return { status: "error", error: "sdk_unavailable" };

    return new Promise<InterstitialResult>((resolve) => {
      let settled = false;
      let errored = false;
      const done = (result: InterstitialResult) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };

      this.sdk!.adv.showFullscreenAdv({
        callbacks: {
          onError: (error) => {
            errored = true;
            done({ status: "error", error });
          },
          // onClose is the reliable terminator; wasShown distinguishes a real
          // impression from a throttled or failed call.
          onClose: (wasShown) => {
            if (errored) return;
            done(wasShown ? { status: "shown" } : { status: "no_fill" });
          },
        },
      });
    });
  }

  async showRewarded(): Promise<RewardedResult> {
    if (!this.sdk) return { status: "error", error: "sdk_unavailable" };

    return new Promise<RewardedResult>((resolve) => {
      let settled = false;
      let rewarded = false;
      const done = (result: RewardedResult) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };

      this.sdk!.adv.showRewardedVideo({
        callbacks: {
          // Reward is decided here and only here.
          onRewarded: () => {
            rewarded = true;
          },
          onError: (error) => done({ status: "error", error }),
          onClose: (wasShown) => {
            if (rewarded) return done({ status: "rewarded" });
            done(wasShown ? { status: "closed" } : { status: "no_fill" });
          },
        },
      });
    });
  }
}
