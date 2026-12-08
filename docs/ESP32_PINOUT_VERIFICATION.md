# Vérification du matériel — Waveshare ESP32-C6-LCD-1.69 (NON tactile)

> **Statut global (01/12/2026) : MATÉRIEL VALIDÉ SUR LA CARTE** (écran, son, I²C, boutons, batterie) avec le firmware de mise en route `firmware/bunker_fw`. Brochage issu du code officiel Waveshare.

## Brochage officiel (relevé le 01/12/2026 dans le code de démonstration Waveshare)

Source : `ESP32-C6-LCD-1.69-Demo.zip` (files.waveshare.com), firmware d'usine `ESP-IDF/01_factory/components/esp_bsp/*.h|*.c`, recoupé avec les exemples Arduino (`03_battery_example`, `05_gfx_helloworld`, `01_audio_out`, `02_button_example`). Carte confirmée par l'utilisateur : **ESP32-C6-LCD-1.69** ; esptool : ESP32-C6 QFN40 rév. v0.2, **flash 16 Mo**, USB-Serial/JTAG natif (COM3 sur le PC de dev).

| Fonction | GPIO | Détails (firmware d'usine) |
|---|---|---|
| LCD SCLK | 1 | SPI2_HOST, 40 MHz, mode 0, pas de MISO |
| LCD MOSI (DIN) | 2 | |
| LCD DC | 3 | |
| LCD RST | 4 | |
| LCD CS | 5 | |
| LCD rétroéclairage | 6 | PWM LEDC 5 kHz, 10 bits |
| ST7789V2 | — | RGB, 16 bpp, **inversion des couleurs activée**, portrait 240×280 avec **décalage de 20 lignes** (`set_gap(0, 20)`) |
| I²C SDA | 8 | port 0, pull-ups internes activés ; bus partagé (RTC PCF85063, IMU QMI8658, codec ES8311) |
| I²C SCL | 7 | |
| BAT_EN (maintien d'alimentation) | 15 | sortie à 1 dès le démarrage pour rester allumé sur batterie |
| Bouton PWR | 18 | actif à 0 ; le firmware d'usine attend son relâchement au démarrage |
| Bouton BOOT | 9 | actif à 0 |
| Tension batterie | 0 | ADC1 canal 0, atténuation 12 dB, **tension = mesure × 3** |
| I²S MCLK / BCLK / LRCK / DOUT / DIN | 19 / 20 / 22 / 23 / 21 | codec **ES8311** (adresse I²C par défaut), ampli NS4150B sans broche d'activation (`pa_pin = NC`), haut-parleur sur le connecteur **SPK** |

## Vérifié sur la carte (01/12/2026, firmware de mise en route `firmware/bunker_fw`)

* Démarrage OK, 427 Ko de RAM libre au lancement, flash 16 Mo, console série sur l'USB natif (les GPIO 16/17 sont réservés à l'UART0 de la console : ne pas les utiliser).
* Bus I²C (GPIO8/7) : **0x18** ES8311, **0x20** PCF8574 (A0–A2 à la masse), **0x51** PCF85063, **0x6B** QMI8658.
* Codec ES8311 : initialisation OK (I²S 16 kHz) ; **bips entendus dans le haut-parleur** (confirmé par l'utilisateur).
* Batterie : 4,18 V mesurés (ADC GPIO0 × 3).
* **Écran validé** par l'utilisateur : orientation, décalage de 20 lignes, inversion et ordre des couleurs corrects avec les réglages de `board.h`.
* **Boutons validés** : PCF8574 @0x20, **P4 = ◀ gauche, P5 = ▶ droite, P6 = 🟢 vert, P7 = 🔴 rouge** (appui = 0). Constantes dans `firmware/bunker_fw/main/board.h`.

**Matériel entièrement validé le 01/12/2026.**

## Montage BUNKER FAMILY (01/12/2026, d'après l'utilisateur)

* Module **PCF8574** relié au connecteur I²C de la carte (SDA, SCL, GND, VCC) → bus GPIO8/GPIO7 partagé. INT non relié → lecture par scrutation.
* Boutons sur **P4, P5, P6, P7** du PCF8574 (et non P0–P3). Correspondance exacte bouton ↔ broche à relever avec le firmware de test.
* Batterie sur **BAT**, haut-parleur sur **SPK**.

## Informations relevées dans la documentation constructeur (15/11/2026)

| Point | Source documentaire | Statut |
|---|---|---|
| Écran 1,69" 240×280, 262K couleurs, contrôleur **ST7789V2**, interface **SPI** | wiki Waveshare `docs.waveshare.com/ESP32-C6-LCD-1.69` | documenté, non testé |
| Flash **16 Mo** NOR (W25Q128JVSIQ) | wiki Waveshare | documenté, non testé |
| **Pas de PSRAM** listée pour les cartes ESP32-C6 | tableaux comparatifs Waveshare | documenté → ne pas supposer de PSRAM |
| RAM interne ESP32-C6 : 512 Ko HP SRAM (+16 Ko LP) | datasheet Espressif ESP32-C6 | à confirmer avec `heap_caps_get_free_size` |
| Alimentation batterie : **BAT_EN = GPIO15** à mettre à l'état haut pour rester alimenté sur batterie | wiki Waveshare | documenté, **à vérifier** |
| Audio : connecteur haut-parleur **MX1.25** ; pas de buzzer intégré | wiki Waveshare (version non tactile) | documenté, chaîne codec/ampli à confirmer |
| Variante **tactile** (ESP32-C6-Touch-LCD-1.69) : brochage différent | revendeurs + Waveshare | ne pas confondre les schémas |

Les numéros GPIO du LCD (MOSI, SCLK, CS, DC, RST, BL) et du bus I²C exposé figurent sur une **image** de brochage du wiki : ils doivent être **recopiés depuis le schéma officiel** au moment du Lot E, puis vérifiés. Aucun numéro n'est figé dans le code à ce stade.

## Boutons via PCF8574 (prévu, non câblé)

* PCF8574 alimenté en **3,3 V** (vérifier la référence exacte : PCF8574 vs PCF8574A → plages d'adresse 0x20–0x27 vs 0x38–0x3F).
* `A0`, `A1`, `A2` fixent l'adresse (à relier à GND/VCC), **ce ne sont pas des entrées de boutons**.
* Boutons : **P0 = ◀ Gauche, P1 = ▶ Droite, P2 = 🟢 Vert, P3 = 🔴 Rouge**, chacun entre la broche et **GND commun** (entrées quasi-bidirectionnelles à 1 par défaut → appui = 0).
* Lecture par scrutation I²C (~5 ms) ou via la sortie `INT` (open-drain, pull-up) sur un GPIO libre, à confirmer.
* L'anti-rebond, l'appui long (650 ms) et la répétition sont déjà gérés par `ui/input.js` (logique portable testée).

## Check-list à exécuter sur la carte (Lot E)

- [ ] Référence exacte imprimée sur la carte + révision.
- [ ] Schéma officiel téléchargé et archivé dans `docs/hardware/`.
- [ ] GPIO LCD et rétroéclairage confirmés (affichage d'une mire 240×280, décalage de colonnes/lignes du ST7789V2 280 lignes).
- [ ] Bus I²C disponible (broches, pull-ups présents ?), scan d'adresses avec le PCF8574 branché.
- [ ] Polarité et connecteur de batterie LiPo 3,7 V, comportement BAT_EN, mesure de consommation écran allumé/éteint.
- [ ] Chaîne audio : codec, ampli, haut-parleur MX1.25, volume.
- [ ] Mémoire libre réelle après initialisation (framebuffer complet ou bandes).
- [ ] Partition NVS pour la sauvegarde (écriture en fin de journée uniquement pour limiter l'usure).
