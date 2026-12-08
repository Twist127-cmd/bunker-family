// Brochage de la carte Waveshare ESP32-C6-LCD-1.69 (non tactile)
// Source : firmware d'usine Waveshare (ESP-IDF/01_factory/components/esp_bsp), relevé le 01/12/2026.
// Voir docs/ESP32_PINOUT_VERIFICATION.md.
#pragma once

// Écran ST7789V2 240×280 (SPI2)
#define PIN_LCD_SCLK   1
#define PIN_LCD_MOSI   2
#define PIN_LCD_DC     3
#define PIN_LCD_RST    4
#define PIN_LCD_CS     5
#define PIN_LCD_BL     6
#define LCD_PCLK_HZ    (40 * 1000 * 1000)
#define LCD_W          240
#define LCD_H          280
#define LCD_Y_GAP      20      // la dalle 280 lignes est décalée de 20 lignes dans la RAM du ST7789

// Bus I²C (partagé : RTC PCF85063, IMU QMI8658, codec ES8311, module PCF8574 des boutons)
#define PIN_I2C_SDA    8
#define PIN_I2C_SCL    7

// Boutons du jeu : module PCF8574 à l'adresse 0x20 sur le bus I²C, appui = broche à 0
// (correspondance relevée sur la carte le 01/12/2026)
#define PCF8574_ADDR   0x20
#define BTN_BIT_LEFT   4       // P4 : ◀ gauche
#define BTN_BIT_RIGHT  5       // P5 : ▶ droite
#define BTN_BIT_OK     6       // P6 : 🟢 vert (valider)
#define BTN_BIT_BACK   7       // P7 : 🔴 rouge (retour, appui long = pause)

// Alimentation et boutons de la carte
#define PIN_BAT_EN     15      // à mettre à 1 dès le démarrage pour rester allumé sur batterie
#define PIN_PWR_KEY    18      // actif à 0
#define PIN_BOOT_KEY   9       // actif à 0
#define BAT_ADC_CHAN   ADC_CHANNEL_0   // GPIO0, tension batterie = mesure × 3

// Audio : codec ES8311 en I²S + ampli NS4150B (pas de broche d'activation) → connecteur SPK
#define PIN_I2S_MCLK   19
#define PIN_I2S_BCLK   20
#define PIN_I2S_WS     22
#define PIN_I2S_DOUT   23
#define PIN_I2S_DIN    21
#define AUDIO_RATE     16000
