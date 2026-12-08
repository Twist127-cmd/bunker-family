# Direction artistique

## Référence officielle
**`Info/Pixelart.png`** (planche « CASTING VISUEL », fournie par l'utilisateur) : portraits pixel art caricaturaux, grosses têtes, contours marqués, cartes à cadre bronze sur mur de briques, tuyaux rouges, lampes grillagées, panneaux radioactifs. Note : la carte n° 14 est étiquetée « Xavier marceau » sur la planche mais représente **Nathalie** (correction de casting validée). La carte 6 correspond à un personnage retiré du jeu.

## Références officielles des expressions
**`Info/Expression Sheet 1.png`, `2.png`, `3.png`** : feuilles d'expressions dessinées, 6 personnages par planche dans l'ordre V3 (planche 1 : Éric, Valérie, Clément, Marie, Pierre — le 6ᵉ panneau, personnage retiré du jeu, est ignoré ; planche 2 : Maëlle, Xavier, Caroline, Louis, Sacha, Salomé ; planche 3 : Didier, Nathalie — étiquetée « Xavier marceau », correction validée —, Antonin, Lise, Jean-Pierre, Martine). Chaque personnage : 8 expressions validées.

| Expression (moteur) | Nom anglais accepté | Usage narratif typique |
|---|---|---|
| `neutre` | `neutral` | narration, réflexion |
| `heureux` | `happy` | succès, accord, soulagement |
| `hilare` | `laugh` | fête, blague, absurde |
| `surpris` | `surprise` | découverte, rebondissement |
| `mefiant` | `suspicious` | enquête, mensonge, rumeur |
| `furieux` | `angry` | conflit, injustice, confiscation |
| `triste` | `sad` | perte, échec, sacrifice |
| `panique` | `panic` | crise, alarme, danger |

Mapping central : `core/expressions.js` (`normalizeExpr` accepte français, anglais et anciens synonymes ; index stable 0–7 pour l'ESP32). La validation du contenu (`npm run build`) **refuse toute expression inconnue**.

**`Info/Expression Sheet 4.png`** : 6 personnages secondaires (Monstre, Contaminé, Abou, Jadis, Dr Léonie, Brocanteur), une rangée de 8 expressions chacun. Le Monstre a ses propres libellés (Curieux, Affamé, Blessé), associés aux expressions moteur heureux / hilare / triste (voir `docs/PERSONNAGES_SECONDAIRES.md`). Total : **24 personnages × 8 expressions ≈ 303 Ko**.

## Sprites portraits (implémenté)
Pipeline local `tools/build_sprites.mjs` :
1. découpe des **144 vignettes dessinées** des planches (grille détectée automatiquement sur les plaques d'étiquette, consignée dans `data/family/expression_sheets.json`) ;
2. réduction **56×56** (affichage ×2 = 112 px en scène, ×1 en liste, ×0,5 en mosaïque) avec léger renfort de contraste ;
3. palette **4 bpp par personnage** : 14 couleurs communes à ses 8 expressions + 2 couleurs d'effets fixes (bleu sueur/larmes, rouge symbole de colère) pour conserver les FX des planches ;
4. stockage **base (neutre) + 7 patchs rectangulaires** : 17 × 8 ≈ **215 Ko**, format identique web et ESP32 (`firmware/generated/bf_portraits.h`).

Animation au rendu : bouche qui parle (alternance neutre ↔ heureux pendant la frappe du texte), tremblement (furieux/panique), sautillement (hilare), sursaut (surpris), respiration lente. `Info/Pixelart.png` reste la référence du casting visuel global ; les photos du PowerPoint ne servent qu'au contrôle d'identité, **aucune photo n'est affichée en jeu**.

Limites : réduction 92 → 56 px (certains détails fins des planches — reflets, rides — sont simplifiés) ; pas encore de frame de clignement dessinée (à ajouter dans les planches si souhaité, le moteur la gère automatiquement si une frame `cligne` existe).

## Décors
Dessinés en primitives (0 octet de Flash) : salle commune, générateur, réserve, dortoir, sas, radio, cuisine, couloir, pièce interdite, dehors, toit. Briques, tuyaux rouges, lampes animées (scintillement), bandes de danger, voyants, oscilloscope radio, vapeur de casserole.

## Palette UI
Kaki/acier (`#232a1c` → `#6b7479`), rouille (`#3a1f14` → `#9a5130`), briques, orange voyant `#ff9a1f`, ambre `#ffc94a`, phosphore `#7dff7a`, rouge alarme `#e2342b`, sépia/papier `#f1e2bd`. Cadres bronze (`#c08a3e`) repris de la planche. Tramages 50 % au lieu de transparence (économique sur ESP32).

## Typographie
Police **BF5** dessinée pour l'écran : proportionnelle, cellule 10 px (capitales 7, x-height 5, jambages 2), interligne 11 px, ~45 caractères par ligne, **tous les accents français**, guillemets « », apostrophe typographique, ★ ♥ ▶ ◀ ▲ ▼. Titres en ×2/×3 avec contour.

## Mise en page 240×280
HUD 18 px (jour, date, 5 ressources avec jauges clignotantes en crise) · scène 112 px (portrait 112×112 en carte bronze + plaque nom + surnom + titre de scène) · boîte de dialogue 149 px (9 lignes de texte ou liste de choix défilante) · ligne d'aide 11 px rappelant les boutons. Captures de contrôle natives : `npm run screenshots` → `captures/`.
