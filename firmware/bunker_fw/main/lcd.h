// Écran ST7789V2 240×280 (SPI2, DMA par bandes de 20 lignes, seules les bandes modifiées sont envoyées) + rétroéclairage.
#pragma once
#include <stdint.h>
#include <stdbool.h>
void lcd_init(void);
void lcd_backlight(uint8_t percent);
void lcd_present(const uint16_t *fb);   // envoie les bandes modifiées du framebuffer (RGB565 natif) ; bloque jusqu'à la fin
void lcd_sleep(bool sleep);              // écran en veille (rétroéclairage éteint) / réveil (prochain envoi complet)
void lcd_invalidate(void);               // force un envoi complet au prochain lcd_present
int lcd_bands_sent(void);                // nombre de bandes envoyées lors du dernier lcd_present (sur 14)
