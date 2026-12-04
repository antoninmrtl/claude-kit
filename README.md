# claude-kit

Mes skills Claude Code, rangés par usage. C'est une « marketplace » de plugins : chaque catégorie s'active seulement dans les projets qui en ont besoin.

| Catégorie | Plugins à activer |
|---|---|
| **common** (partout) | `ponytail`, `egm` : activés une fois pour toutes dans `~/.claude/settings.json` (voir plus bas) |
| code | `mattpocock-skills` |
| code/design | `code-design`, `ui-ux-pro-max`, `anti-ia`, `impeccable`, `unslop` |
| monteur | `monteur` |
| ecriture | `ecriture` |
| jeux | `jeux` (voir `plugins/jeux/README.md`) |
| diapo | `diapo` (à utiliser avec le skill pptx ; garder aussi `anti-ia` pour le style) |

## Ajouter la marketplace (une fois)

Dans Claude Code : `/plugin marketplace add antoninmrtl/claude-kit`

## Activer une catégorie dans un projet

Fichier `.claude/settings.json` du projet :

```json
{
  "extraKnownMarketplaces": {
    "claude-kit": { "source": { "source": "github", "repo": "antoninmrtl/claude-kit" } }
  },
  "enabledPlugins": {
    "code-design@claude-kit": true
  }
}
```

## Activer « common » dans tous les projets

Dans le fichier utilisateur `~/.claude/settings.json` (et non celui d'un projet) :

```json
{
  "extraKnownMarketplaces": {
    "claude-kit": { "source": { "source": "github", "repo": "antoninmrtl/claude-kit" } }
  },
  "enabledPlugins": {
    "ponytail@claude-kit": true,
    "egm@claude-kit": true
  }
}
```

## Licences

Les skills d'autres auteurs sont soit installés depuis leur dépôt d'origine, soit copiés avec leur licence (voir `SOURCE.md` dans chaque dossier).
