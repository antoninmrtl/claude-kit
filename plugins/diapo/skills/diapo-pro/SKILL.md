---
name: diapo-pro
description: Diaporama d'oral (école, projet, soutenance) sobre, professionnel, compréhensible par tous et qui ne fait pas « généré par IA ». À utiliser avec le skill pptx dès qu'Antonin demande un PowerPoint pour un oral, surtout à plusieurs orateurs avec une durée imposée.
---

# Diaporama d'oral pro

Complète le skill `pptx` (technique) et `academic-pptx` (structure). Ce skill fixe le fond, le style et la méthode qui ont marché pour Antonin.

## 1. Avant de construire

- Demander ou relever : durée, nombre d'orateurs, public (jury, profs, grand public).
- Compter environ 1 min 30 par diapo. 18 min = 12 diapos + annexe.
- Répartir les diapos par orateur, à peu près à parts égales. Le passage de parole se fait à la fin d'une partie, jamais au milieu d'une idée.
- Lire tous les documents fournis (cahier des charges, Gantt, cartes mentales, tableaux). Ne rien inventer : chiffres, dates et noms viennent des documents.
- Comparer les documents entre eux et signaler les incohérences (ex. tâches du Gantt après la date de l'événement) au lieu de les cacher.

## 2. Compréhensible par tout le monde

- Pas de schéma technique au cœur de l'oral. Le traduire en visuel simple :
  - Gantt → frise en 3 à 5 étapes avec dates et actions ; le Gantt complet va en annexe.
  - Matrice de risques → tableau « le problème / notre solution / niveau avant / après » (Élevé, Moyen, Faible en couleur).
  - Budget → « sur 10 € dépensés, 4 € servent à… » + une barre découpée + d'où vient l'argent.
  - MOA / MOE → « le commanditaire » / « les organisateurs », le sigle en petit à côté.
- Titres-messages (méthode academic-pptx) : une phrase qui dit ce qu'il faut retenir, en mots simples (« Loger et nourrir représente 42 % du budget », pas « Budget »). Lus à la suite, les titres racontent tout l'oral. Une seule ligne (≈ 45 caractères max à 26 pt).
- Une idée par diapo, phrases courtes, pas de jargon sans explication.

## 3. Style sobre (anti « look IA »)

Relire aussi le skill `anti-ia` (frontend-design). Règles retenues :

- Deux couleurs prises dans le sujet (ex. basket : bleu nuit + orange ballon) + gris. Pas d'arc-en-ciel par catégorie.
- Fond blanc pour le contenu, foncé seulement pour le titre et la conclusion.
- Polices : Franklin Gothic Medium (titres, gros chiffres, sans gras forcé) + Calibri (texte), présentes sur Windows. Refusées par Antonin : Segoe UI, Bahnschrift. Pas Inter. Fournir aussi un PDF si l'oral se fait sur un autre ordinateur.
- Titres alignés à gauche, 26 pt ; texte ≥ 12–14 pt.
- Interdit : cartes très arrondies, pastilles et ronds numérotés partout, ombres, sur-titres au-dessus des titres, listes « A · B · C », flèches « → » décoratives, numéros 01/02 quand ce n'est pas une suite, trait sous le titre.
- Structurer avec l'alignement, l'espace et de fins traits gris entre les lignes (jamais au-dessus de la première), une seule zone grisée par diapo au plus.
- Un seul élément mémorable lié au sujet (ex. le rond central d'un terrain de basket tracé finement sur les diapos sombres).
- Logo officiel seulement s'il est dans les documents fournis.

## 4. Notes de l'orateur

Dans `slide.addNotes()` : « ORATEUR n — durée », puis le texte à dire, à l'oral, en phrases simples. Annoncer le passage de parole (« Je laisse la parole à… »). La diapo d'annexe dit quand la montrer.

## 5. Vérifier (Windows, sans Python)

- `pptxgenjs` s'installe dans le dossier de travail (`npm install pptxgenjs`).
- Rendu fidèle via PowerPoint lui-même (PowerShell) :

```powershell
$p = New-Object -ComObject PowerPoint.Application
$d = $p.Presentations.Open($f, $true, $false, $false)
$i = 1; foreach ($s in $d.Slides) { $s.Export("$o\s$i.png", "PNG", 1280, 720); $i++ }
$d.SaveAs($pdf, 32)   # 32 = PDF
$d.Close(); $p.Quit()
```

- Assembler les images en planches (System.Drawing) pour tout relire en 2 images : texte qui déborde, titre sur 2 lignes qui touche le contenu, mots coupés, alignements.
