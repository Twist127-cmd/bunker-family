# bunker_fw — firmware ESP32-C6-LCD-1.69

Projet ESP-IDF 5.5. Portage en 4 étapes :

| Étape | Contenu | État |
|---|---|---|
| 1 | Affichage (police, portraits, décors), boutons (anti-rebond, appui long, répétition), sons ; écrans titre, galerie des 18, fiches | **fait**, flashé et démarré sur la carte (≈ 20 img/s, 222 Ko de RAM libre) |
| 2 | Moteur du jeu en C + contenu | **fait** : 120/120 parties identiques au moteur JS, sur PC et sur la carte (0,45 s de calcul par partie de 30 jours) |
| 3 | Jeu complet : tous les écrans de `ui/app.js`, sauvegarde NVS (partie, collection, réglages, mémoire des parties), musique, ambiances, voix | **fait** : partie complète jouée aux boutons sur PC (captures), sauvegarde/reprise vérifiées ; flashé (≈ 19 img/s, 104 Ko de RAM libre). Son à valider à l'oreille |
| 4 | Fluidité, veille, bouton PWR, batterie | **fait** : envoi des seules bandes modifiées → **30 img/s** (dessin ≈ 10 ms, envoi 2–14 ms), 117 Ko de RAM libre ; veille (luminosité réduite après 90 s, écran éteint après 5 min) ; PWR court = écran éteint/allumé, PWR long (2 s) = sauvegarde + extinction ; batterie dans la pause, alerte et sauvegarde si faible, extinction si épuisée ; journal de tension (toutes les 5 min, imprimé au démarrage). **Autonomie à mesurer** (session sur batterie) |

## Compiler et flasher

ESP-IDF refuse les chemins avec espaces : on compile depuis la jonction **`C:\DEV\bunker_fw`** (→ ce dossier).
Dans le terminal « ESP-IDF 5.5 PowerShell » :

```powershell
cd C:\DEV\bunker_fw
idf.py -DBF_SELFTEST=0 build        # jeu normal
idf.py -p COM3 flash monitor         # Ctrl+] pour quitter le moniteur
```

Avant la première compilation (et après toute modification du contenu) : `npm run export:esp32` puis
`node tools/export_engine_c.mjs` depuis `C:\DEV\BUNKER FAMILY` (génère `main/generated/`, **privé**, ignoré par Git).
Si la jonction manque : `cmd /c mklink /J C:\DEV\bunker_fw "C:\DEV\BUNKER FAMILY\firmware\bunker_fw"`.

## Vérifier le moteur C

* **Sur PC, sans carte** : `node tools/engine_check.mjs 120` (depuis `C:\DEV\BUNKER FAMILY`). Compile le moteur pour RISC-V
  avec le compilateur d'ESP-IDF, l'exécute dans un émulateur RV32IM écrit en JS (`tools/lib/rv32emu.mjs`) et compare chaque
  décision aux parties jouées par le moteur JS (`tools/export_engine_tests.mjs`, bot de `tools/simulate.mjs`). Affiche le
  premier écart s'il y en a un. Contre-épreuve faite : une erreur d'un caractère dans une clé de tirage fait échouer 30/30 parties.
* **Sur la carte** : `idf.py -DBF_SELFTEST=1 build`, flasher, lire le port série (les mêmes parties tournent au démarrage).
* **Écrans, sur PC** : `node tools/fw_screens.mjs` joue une partie avec des appuis scriptés (`host/screens_main.c`) et enregistre
  chaque nouvel écran en PNG dans `captures/firmware/` (privé) ; vérifie aussi sauvegarde → titre → « Continuer » (état identique).

Après un changement de table de partitions : effacer la zone NVS une fois (`python -m esptool --chip esp32c6 -p COM3 erase_region 0x9000 0x30000`).

## Organisation du code (main/)

| Fichier | Rôle | Port de |
|---|---|---|
| `board.h` | brochage (validé sur la carte) | — |
| `gfx.c` | framebuffer, texte, cadres, retour à la ligne | `ui/gfx.js`, `ui/font.js` |
| `portraits.c`, `backgrounds.c` | portraits 4 bpp + expressions, 11 décors | `PortraitBank`, `ui/backgrounds.js` |
| `lcd.c`, `input.c`, `audio.c`, `power.c` | écran, boutons PCF8574, son ES8311, batterie | `ui/input.js`, effets de `web/main.js` |
| `app.c` | les 22 écrans (titre, intro, galerie, fiches, mission, journée, scène, résultat, actions, pause, dossiers, options, fin…) | `ui/app.js` |
| `save.c` | sauvegarde NVS (partie en 4 clés + meta) | `bf_save` / `bf_meta` du web |
| `audio.c` | mélangeur entier 16 kHz : musique 2 voix, ambiances, effets, voix | `web/main.js` |
| `engine.c`, `engine_actions.inc` | moteur, mini-langage (bytecode), compétences, actions libres | `core/*.js` |
| `bf_types.h` + `generated/bf_data.c` | tables du contenu (événements, rôles, choix, réactions, fins…) | généré par `tools/export_engine_c.mjs` |
| `selftest.c` | rejoue les parties de référence | `tools/simulate.mjs` (playGame) |

Brochage et vérifications matérielles : `docs/ESP32_PINOUT_VERIFICATION.md`.
