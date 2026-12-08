# Architecture — portabilité web / ESP32

## Principe

```
            ┌──────────────── contenu déclaratif (data/*.json) ────────────────┐
            │  événements · rôles · conditions · effets · intrigues · fins     │
            └───────────────┬──────────────────────────────────────────────────┘
                            │ compileContent() : parse + valide (AST)
┌───────────────────────────▼───────────────────────────┐
│ core/  GameCore (portable, sans E/S)                  │
│  engine.js  état, journée, ordonnanceur, résolveur    │
│  expr.js    mini-langage conditions/effets            │
│  rng.js     RNG 32 bits + tirages à clé               │
│  skills.js  17 compétences   actions.js  actions libres│
└───────────────────────────┬───────────────────────────┘
┌───────────────────────────▼───────────────────────────┐
│ ui/   Renderer + Input portables                      │
│  app.js  machine à écrans (4 boutons)                 │
│  gfx.js  framebuffer RGB565 240×280, portraits indexés│
│  font.js police BF5   backgrounds.js  input.js        │
└───────────────┬──────────────────────────┬────────────┘
     Plateforme │ web/main.js              │ firmware/ (Lot E)
                │ canvas, clavier, WebAudio│ LCD ST7789V2 SPI, PCF8574 I²C,
                │ localStorage             │ codec audio, NVS
```

* **GameCore** : toute la logique de partie. Arithmétique entière, pas de flottants dans les règles, pas d'accès DOM/fichier/horloge. Un seul `uint32` d'état RNG.
* **Content** : JSON → AST compact (tableaux). Validation à la construction : identifiants, rôles, cibles de `schedule`, secrets déclarés, intrigues connues.
* **Renderer** : dessine dans un **framebuffer RGB565 de 240×280 (134 400 octets)**, le format natif du LCD. Le web convertit ce buffer en pixels canvas, agrandi en *nearest-neighbor*. Aucune image HD réservée au web.
* **Input** : `ButtonInput` reçoit l'état brut des 4 boutons et produit `press` / `long` / `repeat` avec anti-rebond (25 ms), appui long ROUGE (650 ms), répétition ◀▶ (420 ms puis 130 ms). Sur le web, l'échantillonnage tourne à 200 Hz, indépendant de l'affichage.
* **Audio** : le moteur émet des identifiants d'effets (`game.audio`) ; la plateforme les joue (WebAudio synthétisé sur le web, codec de la carte sur ESP32).
* **Storage** : `game.save()` produit une chaîne versionnée (`SAVE_VERSION`) ; la plateforme la persiste (localStorage / NVS).

## Écart assumé : moteur JS, pas encore C++/WASM

Le cahier des charges préfère un `core/` en **C++ compilé en WebAssembly**. Sur ce PC, **aucun compilateur C/C++ ni Emscripten n'est installé** (vérifié : `g++`, `clang++`, `cl`, `emcc`, `cmake` absents ; seul Node.js 26 est présent). Plutôt que de livrer du C++ non compilé et non testé, le moteur est écrit en **JavaScript sans dépendance, conçu pour un portage C++ ligne à ligne** :

| Choix | Équivalent C++ prévu |
|---|---|
| état = objet JSON plat (nombres, petits tableaux) | `struct GameState` à taille bornée (`MAX_LOG`, `MAX_MEM`, `MAX_CAUSAL`) |
| relations `Int8` N×N (famille + personnages secondaires) | `int8_t rel[NCHAR][NCHAR]` |
| drapeaux/compteurs par nom | table d'indices générée à la compilation du contenu |
| AST du mini-langage | bytecode à pile (`uint8_t`) généré par `tools/` |
| `Math.imul`, `>>> 0` | `uint32_t` natif |

**Ce n'est donc pas encore un moteur partagé binaire.** C'est le même *modèle* : mêmes données, mêmes règles, et une **suite de tests de conformité** (`tests/engine.test.mjs` + simulation déterministe par graine) qui servira d'oracle au port C++. Le premier jalon du Lot E est de porter `core/` en C++17 et de vérifier qu'il reproduit à l'identique les parties de référence (mêmes graines → mêmes états finaux).

Les **assets sont déjà partagés** : `tools/export_c_assets.mjs` génère, à partir des mêmes données que le web, `firmware/generated/bf_portraits.h` (portraits 4 bpp + patchs d'expression + palettes RGB565) et `bf_font.h` (police BF5).

## Moteur de conséquences croisées

* **Événement** = conditions d'apparition (jour, ressources, intrigue, drapeaux, relations, objets, secrets, déjà vu…), **rôles** affectés à des personnages réels éligibles (présents, non héros sauf mention, filtrés par condition, choisis par `max:stat`, `minrel`, `maxrel`, liste ordonnée `any`…), textes, choix.
* **Choix** = visibilité (`cond`), coût/disponibilité (`req`), compétence requise (`skill`), test de caractéristique (`check` → `success`/`fail`), effets atomiques, tags (pour les réactions).
* **Effets différés** : `schedule("id", n)` mémorise l'événement à J+n **avec les mêmes personnages**. Durée de vie `ttl` (3 jours) puis expiration avec effet de secours (`expire`) : pas d'intrigue bloquée.
* **Ordonnanceur** (par jour) : 1) conséquences échues triées par priorité, 2) crises (priorité ≥ 3), 3) tirage pondéré (×2 pour l'intrigue dominante, ÷2 si même intrigue que la veille), 4) événement secondaire occasionnel (40 %), 5) journée de secours. Maximum 2 scènes par jour : pas de cascade infinie.
* **Anti-répétition** : `once`, `cooldown`, une seule planification par événement.
* **Journal causal** (`state.causal`, mode dev) : chaque déclenchement, planification, drapeau, changement d'étape et de chef, avec sa cause (`événement#choix@Jour`).
* **Tirages à clé** : chaque test = hash(graine, jour, événement, choix). Recharger une sauvegarde et refaire le même choix donne le même résultat ; les tirages déjà résolus ne changent jamais.

## Invariants garantis (et testés)

Ressources 0–100, relations −10…+10, santé/humeur 0–10, compteurs bornés ; rôles toujours présents ; effets appliqués une seule fois (contrôle de phase) ; sauvegarde → rechargement identique ; boucle bornée (garde de 2000 étapes en simulation) ; aucun « once » rejoué ; fins atteignables.

## Budget mémoire (prévisionnel, à mesurer sur la carte)

Voir `firmware/generated/ASSET_BUDGET.md`. Portraits ≈ 227 Ko (8 expressions dessinées), police ≈ 3,5 Ko, contenu au format binaire BFC1 ≈ 198 Ko (245 événements ; JSON ≈ 458 Ko) — voir `docs/FORMAT_CONTENU_BINAIRE.md`, état de partie < 8 Ko, framebuffer 134 400 octets (ou bandes de 240×40 = 19 200 octets si la RAM l'exige).

## Ajouts du 16/11/2026 (à reproduire dans le port C++)

* `state.cast` : rôle → personnage. `bindRoles` réutilise le titulaire pour les rôles `any` + `pick` s'il est disponible ; `choose()` enregistre les titulaires des rôles de la scène jouée (jamais pendant les tests d'éligibilité).
* `state.diff` + `diffCfg()` : pertes/gains de ressources pondérés via `state.frac` (reste en centièmes, calcul entier `d * round(m*100) + reste`, troncature vers zéro) ; `checkChance` retranche `dc*10`.
* `continueAfterResult` revalide la scène suivante de la file (`eligible(ev, bind, true)`).
