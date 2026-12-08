# Firmware ESP32-C6-LCD-1.69 — Lot E (NON COMMENCÉ côté code, préparé côté assets)

**Rien ici n'a été compilé ni testé sur une carte.** Aucun compilateur C/C++, PlatformIO ou ESP-IDF n'est installé sur ce PC et aucune carte n'était branchée.

## Déjà prêt
* `generated/bf_portraits.h` — les 18 portraits × 8 expressions dessinées, **mêmes octets** que le web (4 bpp, palettes RGB565, patchs ; index d'expression = `core/expressions.js`) — PRIVÉ.
* `generated/bf_font.h` — police BF5 (134 glyphes, accents).
* `generated/bf_content.bin` / `bf_content.h` — **tout le contenu narratif au format BFC1 (≈ 198 Ko)**, avec bytecode des conditions/effets. Interpréteur de référence : `core/bytecode.js`.
* `data/audio/music.json` — musiques note par note (quelques centaines d'octets), à jouer via le codec.
* `generated/ASSET_BUDGET.md` — tailles mesurées.
* Logique d'entrée 4 boutons (`ui/input.js`) et de rendu RGB565 (`ui/gfx.js`) conçues pour un portage direct.
* Oracle de conformité : `tests/engine.test.mjs` + `tools/simulate.mjs` (parties déterministes par graine).

Régénérer : `npm run export:esp32`.

## Plan de portage
1. Installer PlatformIO (VS Code) ou ESP-IDF 5.x ; choix argumenté : **ESP-IDF** (contrôle mémoire, NVS, SPI DMA) avec composants LVGL non nécessaires (rendu maison).
2. Porter `core/` en C++17 : `GameState` à taille fixe, contenu compilé en tables binaires par un nouvel outil `tools/export_content_bin.mjs`, bytecode pour le mini-langage.
3. Vérifier la conformité : mêmes graines → mêmes états finaux que la version JS (test sur PC avec un build natif, puis sur carte).
4. HAL : `Display` (ST7789V2, SPI, framebuffer complet ou bandes 240×40), `Buttons` (PCF8574 I²C → `ButtonInput`), `Audio` (codec + haut-parleur MX1.25), `Storage` (NVS, écriture en fin de journée), `Power` (BAT_EN, veille écran).
5. Mesurer RAM/Flash/FPS/consommation et les consigner ; ne déclarer « validé » qu'après mesure sur carte réelle.

Voir `docs/ESP32_PINOUT_VERIFICATION.md` (aucun GPIO n'est figé tant que le schéma officiel n'est pas vérifié).
