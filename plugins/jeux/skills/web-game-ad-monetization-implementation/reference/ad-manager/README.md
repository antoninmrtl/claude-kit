# Reference AdManager

A working, tested implementation of the contracts described in
[`web-game-ad-monetization-implementation`](../../skills/web-game-ad-monetization-implementation/SKILL.md).

Copy it, adapt it, or read it and write your own. It is deliberately small
(~350 lines of logic) and has no dependencies, no DOM access and no engine
coupling.

```bash
cd reference/ad-manager
npm test        # 31 tests, no install step, Node >= 22.6
```

## What it protects

Two invariants, both enforced by tests:

1. **A reward is granted if and only if the provider reported `rewarded`.**
   Not on `closed`. Not on `no_fill`. Not on `error`. Not on a thrown exception.
   Not twice, if the button is double-clicked.
2. **The game always resumes.** Success, no-fill, error, adblock, a provider
   that throws synchronously — the `finally` block in `runGuarded` restores
   audio, input and simulation every time.

Every ad-integration bug that gets a build rejected is a violation of one of
those two. Everything else here is scaffolding around them.

## Shape

```
src/
  types.ts                 # AdProvider, PlacementConfig, GameState, results
  ad-manager.ts            # all gating decisions + the pause/resume contract
  placements.ts            # example config for a level-based casual game
  providers/
    mock.ts                # scriptable, for tests and dev builds
    crazygames.ts          # verified against docs 2026-08-02
    poki.ts                # verified against docs 2026-08-02
    yandex.ts              # verified against docs 2026-08-02
    google-h5.ts           # verified against docs 2026-08-02
test/
  ad-manager.test.ts
```

The manager never inspects your game. It asks six questions through
`getGameState()` and refuses placements based on the answers:

```ts
{
  isActiveGameplay: boolean;      // an ad here is always a bug
  isAtNaturalBreak: boolean;      // level complete, game over, menu transition
  tutorialComplete: boolean;
  activeGameplaySeconds: number;  // excludes menus, ads and hidden-tab time
  isFrustrated: boolean;          // e.g. >= 3 consecutive fails on one level
  isDocumentHidden: boolean;
}
```

## Wiring it up

```ts
import { AdManager, placements } from "./src/index.ts";
import { CrazyGamesAdProvider } from "./src/providers/crazygames.ts";

const adManager = new AdManager({
  provider: new CrazyGamesAdProvider(),
  placements,
  hooks: {
    pauseGame: () => game.setPaused(true),
    resumeGame: () => game.setPaused(false),
    muteAudio: () => audio.setMuted(true),
    unmuteAudio: () => audio.setMuted(false),
    disableInput: () => input.setEnabled(false),
    enableInput: () => input.setEnabled(true),
  },
  analytics: { track: (e) => analytics.send(e.name, e.props) },
  getGameState: () => ({
    isActiveGameplay: game.phase === "playing",
    isAtNaturalBreak: game.phase === "levelComplete" || game.phase === "gameOver",
    tutorialComplete: save.tutorialDone,
    activeGameplaySeconds: game.activePlaySeconds,
    isFrustrated: game.consecutiveFailsOnLevel >= 3,
    isDocumentHidden: document.hidden,
  }),
  context: { game_version: BUILD_VERSION, device_type: deviceType() },
});

await adManager.init();
```

### Interstitial, at a level transition

```ts
async function onLevelComplete() {
  showResultsScreen();                                  // player sees the result FIRST
  await grantEarnedRewards();                           // and gets what they earned
  await adManager.requestInterstitial("level_complete_interstitial");
  goToNextLevel();                                      // runs whether or not an ad played
}
```

There is no error branch to write. `requestInterstitial` always resolves and
the transition always continues — that is the point.

### Rewarded, at a revive offer

```ts
function onPlayerDied() {
  // Ask first. Rendering a button that will be refused is worse than hiding it.
  if (!adManager.canShow("revive_rewarded").allowed) {
    showPlainGameOverScreen();
    return;
  }

  adManager.trackRewardedOffer("revive_rewarded");
  showReviveOffer({
    // Both buttons same size, same weight. Required by CrazyGames, correct anyway.
    adLabel: "Watch ad: revive with 50% health",
    skipLabel: "No thanks, restart",

    onAccept: async () => {
      setButtonsDisabled(true);                          // no double-click
      const outcome = await adManager.showRewarded("revive_rewarded");

      if (outcome.rewarded) {
        revivePlayer(0.5);
        showRewardConfirmation();                        // make the grant visible
      } else {
        showNotice(messageFor(outcome.result?.status));  // honest, brief
        restartLevel();
      }
    },

    onDecline: () => {
      adManager.declineRewarded("revive_rewarded");       // drives the decline cooldown
      restartLevel();
    },
  });
}

function messageFor(status?: string) {
  switch (status) {
    case "no_fill":  return "No ad available right now. Try again later.";
    case "adblock":  return "Ads are blocked, so the bonus is unavailable.";
    case "closed":   return "Ad did not finish, so no reward was granted.";
    default:         return "Something went wrong. You can keep playing.";
  }
}
```

## Platform pacing

CrazyGames, Poki, Yandex and Google H5 all throttle interstitials server-side
and explicitly ask the game to request at every opportunity. Adapters for those
platforms set `platformControlsInterstitialPacing = true`, and the manager then
skips its own `cooldownSeconds` and `everyNthOpportunity` checks for
interstitials.

Player-protection gates are **never** skipped: active gameplay, natural break,
tutorial, minimum playtime, frustration, hidden tab and session caps apply on
every platform. Only the revenue-pacing knobs defer to the SDK.

Keep the local numbers in `placements.ts` anyway. They apply on providers that
do not pace for you, and they document what you intended.

## Adapter notes worth knowing

| Platform | Reward signal | Dismissal arrives as | Pacing |
|---|---|---|---|
| CrazyGames | `adFinished` | `adError` (no separate close callback) | SDK, ~1 midgame / 3 min |
| Poki | `rewardedBreak()` resolves `true` | resolves `false` | SDK decides readiness |
| Yandex | `onRewarded` | `onClose(wasShown)` without `onRewarded` | SDK controls fullscreen |
| Google H5 | `adViewed` / `breakStatus: "viewed"` | `adDismissed` / `"dismissed"` | frequency capping |

Two traps these adapters exist to defuse:

- On CrazyGames there is no "user closed the ad" callback. A dismissed rewarded
  ad surfaces as `adError`, so any code that rewards on "not an error" rewards
  on dismissal.
- On Google H5, `adBreakDone` is the only callback guaranteed to fire. Settling
  the promise anywhere else means hanging forever when no ad is preloaded.

## Verify before you ship

These adapters were checked against official docs on **2026-08-02**. SDK
surfaces change. Re-read the platform docs before submission — if they disagree
with this code, they are right and this code is stale.

- [CrazyGames — Video ads](https://docs.crazygames.com/sdk/video-ads/) · [Ad requirements](https://docs.crazygames.com/requirements/ads/)
- [Poki — SDK documentation](https://sdk.poki.com/sdk-documentation)
- [Yandex Games — Advertising](https://yandex.com/dev/games/doc/en/sdk/sdk-adv)
- [Google — Ad Placement API `adBreak()`](https://developers.google.com/ad-placement/apis/adbreak)
