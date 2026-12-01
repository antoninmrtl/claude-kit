---
name: style-apple
description: Style d'interface « appli Apple iOS 26 » d'Antonin pour ses apps web (PWA). À utiliser pour créer ou retoucher une interface, un écran, une carte, une feuille ou une barre d'onglets, ou quand il parle de style, de design ou de « traits en trop ».
---

# Style « appli Apple iOS 26 »

Style par défaut de toutes les interfaces d'Antonin. Référence vivante : `Documents\Carres\carres\theme-apple.css`.

## Règles

- **Fond** gris groupé `#f2f2f7` ; **cartes** blanches « inset grouped », rayon 22 px, sans bordure ni ombre.
- **Séparateurs décalés** (alignés sur le texte, pas pleine largeur) et **jamais de trait au-dessus du premier élément** d'une liste. Marges égales partout.
- **Dégradé de teinte** en haut de l'écran (deux `radial-gradient` masqués vers le bas) dont les couleurs changent selon l'onglet, comme Santé / Forme.
- **Titres** : large title 34 px gras (letter-spacing -0.8 px), puis petite barre de titre floutée qui apparaît au défilement. Texte courant 17 px.
- **Barre d'onglets flottante** iOS 26 (capsule), qui se cache au défilement ; doit tenir à 320 px.
- **Saisie** dans des feuilles (sheets) qui montent du bas.
- **Boutons** capsule, hauteur minimale 44 px, effet ressort `cubic-bezier(.32,1.4,.6,1)` et `scale(.95)` à l'appui.
- **Couleurs système** iOS : vert `#34c759`, rouge `#ff3b30`, orange `#ff9500`, rose `#ff2d55`, bleu `#0071e3` (texte blanc lisible). Texte secondaire `#6c6c70`.
- **Police Inter** (il aime ses chiffres), **icônes Lucide**, **aucun emoji** dans l'interface.
- **Mode sombre** proposé : réglage Auto / Clair / Sombre.

## Avant de dire « fini »

Vérifier chaque écran à 320 px et 390 px de large (débordements, traits en trop, marges), de préférence par JavaScript/DOM, avec une seule capture réduite pour le contrôle final.
