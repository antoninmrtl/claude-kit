import type { PlacementConfig } from "./types.ts";

/**
 * Example placement configuration for a level-based casual web game.
 *
 * These are starting points, not laws. Tune them against your own retention and
 * decline-rate data. What matters more than the exact numbers is that they live
 * here, in one named and testable place, instead of being scattered across
 * screen code.
 *
 * Note that `cooldownSeconds` and `everyNthOpportunity` are ignored for
 * interstitials on platforms that pace ads themselves (CrazyGames, Poki,
 * Yandex, Google H5). Keep them anyway — they apply when you run a provider
 * that does not, and they document your intent.
 */
export const placements: Record<string, PlacementConfig> = {
  /**
   * Between levels. The single safest interstitial slot in a level-based game:
   * the player has already seen their result and is waiting for a transition.
   */
  levelCompleteInterstitial: {
    id: "level_complete_interstitial",
    type: "interstitial",
    naturalBreakRequired: true,
    minActiveGameplaySeconds: 90,
    cooldownSeconds: 180,
    everyNthOpportunity: 3,
    suppressDuringTutorial: true,
  },

  /**
   * After a failed run, before retry. Riskier than level complete: a player who
   * just lost is closer to quitting, so this is gated on not being frustrated.
   */
  gameOverInterstitial: {
    id: "game_over_interstitial",
    type: "interstitial",
    naturalBreakRequired: true,
    minActiveGameplaySeconds: 120,
    cooldownSeconds: 180,
    everyNthOpportunity: 4,
    suppressDuringTutorial: true,
    suppressWhenFrustrated: true,
  },

  /**
   * Revive after death. High emotional value, high abuse potential.
   *
   * Capped at 3 per session so it stays an opportunity rather than the way the
   * game is played, and suppressed when the player is already frustrated —
   * offering paid relief from pain you just caused is the exact pattern that
   * destroys trust. CrazyGames explicitly forbids offering this on every death.
   */
  reviveRewarded: {
    id: "revive_rewarded",
    type: "rewarded",
    naturalBreakRequired: true,
    maxPerSession: 3,
    declineCooldownSeconds: 120,
    suppressDuringTutorial: true,
    suppressWhenFrustrated: true,
    rewardId: "revive_50_percent_health",
  },

  /**
   * Double the coins the player already earned and can already see.
   *
   * Shown after the reward reveal, never before: the player must know what they
   * are doubling. This is the highest-accept, lowest-resentment offer in most
   * casual games.
   */
  doubleCoinsRewarded: {
    id: "double_coins_rewarded",
    type: "rewarded",
    naturalBreakRequired: true,
    maxPerSession: 8,
    declineCooldownSeconds: 60,
    suppressDuringTutorial: true,
    rewardId: "coins_x2",
  },

  /**
   * Player-initiated ad shop. No frequency gate beyond a session cap, because
   * every impression starts with a deliberate click on a screen the player
   * opened themselves.
   */
  adShopRewarded: {
    id: "ad_shop_rewarded",
    type: "rewarded",
    naturalBreakRequired: false,
    maxPerSession: 12,
    suppressDuringTutorial: true,
    rewardId: "shop_coin_pack",
  },
};
