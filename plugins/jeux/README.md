# jeux

Skills pour faire de petits jeux web HTML5 (Phaser), les tester, y mettre des pubs et les soumettre à Poki / CrazyGames. Recherche faite le 2026-12-02 : chaque SKILL.md a été lu, les licences vérifiées, les scripts inspectés (aucun accès réseau ni exécution cachée).

## Retenus (17)

| Skill | Sert à | Source (licence) |
|---|---|---|
| `phaser-core` | monter un jeu Phaser 4 : scènes, chargement, règles séparées de l'affichage | gamedev-skills/awesome-gamedev-agent-skills (Apache-2.0) |
| `phaser-arcade-physics` | collisions, mouvements, sauts en Phaser | idem |
| `prototype-fast` | prototype jetable en ~1 h pour répondre à « est-ce fun ? » (garder / jeter / régler) | idem |
| `game-feel` | « juice » : réactivité, secousses, retours visuels et sonores | idem |
| `audio-design` | effets sonores et musique, mixage, mobile | idem |
| `input-systems` | clavier + tactile, tampon d'entrée, contrôles mobiles | idem |
| `game-ui-ux` | HUD, menus, lisibilité | idem |
| `designing-mini-games` | concevoir un mini-jeu original : règles, contrôles, score, difficulté | abagames/agentic-gamedev-skills (MIT) |
| `exploring-game-design-space` | générer des idées de jeux variées et originales | idem |
| `stress-testing-game-concepts` | attaquer une idée avant de la coder (stratégie dominante, ennui…) | idem |
| `evaluating-gameplay-balance` | équilibrer la difficulté à partir de mesures | idem |
| `smoke-testing-web-games` | test automatique dans un navigateur (erreurs, plantages) ; demande Playwright | idem |
| `player-cognition-ux-review` | pourquoi les joueurs décrochent dans la 1re minute | horn111/web-game-ad-skills (MIT) |
| `web-game-ad-monetization-implementation` | placer et coder les pubs (SDK Poki, CrazyGames…) sans casser le jeu ; code de référence testé inclus | idem |
| `portal-publish-readiness` | check-list finale avant soumission à un portail | idem |
| `portal-store-page-packaging` | titre, vignette, description, tags de la fiche du jeu | idem |
| `codixel` | pixel art à partir d'une image de référence, animé, en JavaScript | mankidev/codixel (MIT) |

Certains skills citent des « voisins » non copiés (ex. `level-design`) : ils restent dans leur dépôt d'origine si besoin.
Pour les bandes-annonces : catégorie `monteur` (Remotion).

## Écartés (et pourquoi)

| Dépôt | Raison |
|---|---|
| Donchitos/Claude-Code-Game-Studios (MIT) | 49 agents + 75 skills : un « studio » complet, trop lourd pour un débutant et coûteux en tokens |
| htdt/godogen, jame581/GodotPrompter, skills Godot | moteur Godot : on a choisi Phaser (web natif) |
| chongdashu/vibejam-starter-pack, Yakoub-ai/phaser4-gamedev | pas de licence publiée : copie interdite |
| patch-gg/pixelfx | demande d'installer un outil externe (`pch`) par `curl … \| sh` |
| Gamezxz/pixel-art-studio | demande Python (absent sur ce PC) ; `codixel` fait le même travail en JS |
| aldegad/sprite-gen | génère via des API payantes (GPT, Grok…) |
| horn111 : `game-feel-juice-pass`, abagames : `maximizing-game-feel`, opengamehq/game-feel, ronniebasak/game-feel-skill | doublons de `game-feel` |
| jrejaud/claude-game-playtest-skills | très récent, sans retours ; `smoke-testing-web-games` + le navigateur de Claude suffisent |
| skills Unity / Unreal / Roblox / Blender / 3D | hors sujet pour des jeux web 2D |
