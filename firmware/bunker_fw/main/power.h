// Alimentation : maintien sur batterie (BAT_EN), boutons de la carte, tension batterie.
#pragma once
#include <stdbool.h>
void power_init(void);       // BAT_EN = 1 (à appeler en tout premier), BOOT/PWR en entrée, ADC batterie
int battery_mv(void);        // tension batterie en mV (-1 si indisponible)
bool boot_key_down(void);
bool pwr_key_down(void);
void power_off(void);        // BAT_EN = 0 : coupe l'alimentation sur batterie (sans effet si l'USB alimente la carte)
int battery_pct(int mv);     // estimation du niveau (courbe LiPo 1 cellule), 0-100
