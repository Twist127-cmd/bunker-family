# Rapport d'import du casting V3

Généré par `node tools/import_v3.mjs` le 2026-11-15.

## Résumé

- PowerPoint détecté : Info/BUNKER_FAMILY_V3_LEGER.pptx
- PDF détecté : Info/BUNKER_FAMILY_Personnages_V3.pdf
- Diapositives : 21
- Fiches survivants trouvées : 18/18
- Personnages importés : **18/18**
- Photos exportées (privées) : **18/18** → `assets/source/private/photos/`
- Stats à 6 valeurs : 18/18 ; total 30 : 18/18
- Contrôle PDF : surnoms et pouvoirs des 18 fiches retrouvés à l'identique dans le PDF

## Correspondance diapositive → personnage → photo

| # | Diapo | ID | Nom affiché | Surnom | Photo PPTX | Stats (BRI/INT/SOC/PHY/CHA/S-F) |
|---|---|---|---|---|---|---|
| 1 | 2 | `eric` | Éric Pillon | LE ROI DU BOUTON QUI CLIGNOTE | image1.jpeg | 9/8/2/3/3/5 |
| 2 | 3 | `valerie` | Valérie Pillon | LA GUÉRISSEUSE DU SOURIRE | image2.jpeg | 2/6/9/3/6/4 |
| 3 | 4 | `clement` | Clément Pillon | MONSIEUR J’AI UN PLAN | image3.jpeg | 5/7/4/7/3/4 |
| 4 | 5 | `marie` | Marie Pillon | L’INFIRMIÈRE QUI A TOUT VU | image4.jpeg | 2/6/8/3/6/5 |
| 5 | 6 | `pierre` | Pierre Pillon | LE MÉCANO DU CHAOS | image5.jpeg | 8/4/5/8/2/3 |
| 6 | 7 | `hatim` | Hatim  | LE MÉGAPHONE DU BUNKER | image6.jpeg | 3/6/7/8/3/3 |
| 7 | 8 | `maelle` | Maëlle Riccoboni | LA REINE DES RUMEURS | image7.jpeg | 2/8/9/4/4/3 |
| 8 | 9 | `xavier` | Xavier Marceau | LE POMPIER SANS FREIN | image8.jpeg | 6/4/4/8/2/6 |
| 9 | 10 | `caroline` | Caroline Marceau | LA POLICE DES CONSERVES | image9.jpeg | 2/9/5/3/4/7 |
| 10 | 11 | `louis` | Louis Marceau | LE MULET SUPERSONIQUE | image10.jpeg | 3/3/5/10/3/6 |
| 11 | 12 | `sacha` | Sacha Marceau | LE STYLISTE DU DÉSASTRE | image11.jpeg | 2/6/8/3/5/6 |
| 12 | 13 | `salome` | Salomé Vyt | L’ANGE QUI NE SE LAISSE PAS FAIRE | image12.jpeg | 2/6/8/4/5/5 |
| 13 | 14 | `didier` | Didier Marceau | LE ROI DE LA CLÉ DE 13 | image13.jpeg | 9/5/4/6/2/4 |
| 14 | 15 | `nathalie` | Nathalie Marceau | LA JARDINIÈRE QUI RIGOLE TROP | image14.jpeg | 3/5/8/3/5/6 |
| 15 | 16 | `antonin` | Antonin Marceau | LE SOUDEUR AU VENTRE FRAGILE | image15.jpeg | 8/4/5/7/2/4 |
| 16 | 17 | `lise` | Lise Marceau | LA RÉVOLUTION EN SWEAT | image16.jpeg | 3/5/6/7/5/4 |
| 17 | 18 | `jean_pierre` | Jean-Pierre Marceau | LE PAPI QUI N’ENTEND QUE L’APÉRO | image17.jpeg | 5/5/10/2/2/6 |
| 18 | 19 | `martine` | Martine Marceau | MÉMÉ, CHEFFE SUPRÊME DES CASSEROLES | image18.jpeg | 5/5/7/5/2/6 |

## Corrections de casting appliquées (validées)

- Diapositive 15 : la fiche anciennement « Xavier » est Nathalie Marceau, partenaire de Didier (V3 corrigée, aucun doublon Xavier).
- Salomé Vyt : partenaire de Louis ; liens copiés depuis Xavier écartés.
- Sacha Marceau : frère de Louis (et non de lui-même).

## Conflits, asymétries et champs à confirmer

- Hatim : nom de famille incomplet dans la source (« nom à préciser ») → affiché « Hatim », aucun nom inventé.
- Asymétrie : Antonin → Nathalie (parent, probable) non réciproque sur la fiche de Nathalie.
- Asymétrie : Lise → Nathalie (parent, probable) non réciproque sur la fiche de Nathalie.

## Champs extrapolés (gameplay, non biographiques)

Les champs listés dans `_trace.champs_extrapoles_gameplay` de chaque fiche proviennent de `data/family/gameplay_overlay.json` : ce sont des règles de jeu, pas des faits sur les personnes.
