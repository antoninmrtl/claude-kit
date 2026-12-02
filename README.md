# claude-kit

Mes skills Claude Code, rangés par usage. C'est une « marketplace » de plugins : chaque catégorie s'active seulement dans les projets qui en ont besoin.

| Catégorie | Plugins à activer |
|---|---|
| code | `mattpocock-skills` |
| code/design | `code-design`, `ui-ux-pro-max`, `anti-ia`, `impeccable` |
| monteur | `monteur` |
| ecriture | `ecriture` |
| jeux | `jeux` (voir `plugins/jeux/README.md`) |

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

## Licences

Les skills d'autres auteurs sont soit installés depuis leur dépôt d'origine, soit copiés avec leur licence (voir `SOURCE.md` dans chaque dossier).
