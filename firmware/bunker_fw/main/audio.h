// Son : codec ES8311 (I²S) → haut-parleur SPK. Mélangeur 16 kHz en arithmétique entière (pas d'unité flottante sur l'ESP32-C6) :
// musique (data/audio/music.json), ambiance du lieu (ambiances.json), effets (table SFX de web/main.js), voix des personnages.
#pragma once
#include <stdbool.h>
#include <stdint.h>
#include "bf_types.h"
bool audio_init(void *i2c_bus);      // i2c_master_bus_handle_t (NULL : banc d'essai, pas de sortie)
void audio_volume(int vol);          // 0 = muet … 3 (réglage « Son », défaut 2)
void audio_music(int track);         // index dans bf_music, -1 = arrêt
void audio_ambience(int amb);        // index dans bf_ambiences, -1 = arrêt
void sfx(const char *id);            // « click », « confirm »… (remplace l'effet en cours)
void audio_voice(const voice_t *v, int k);   // bip de voix (k = rang du caractère, pour la variation)
void tone(uint16_t freq, uint16_t ms);
