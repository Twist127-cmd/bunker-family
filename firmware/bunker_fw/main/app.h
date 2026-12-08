// Écrans de la console — port des écrans de ui/app.js (étape 1 : titre, galerie des survivants, fiches, test matériel).
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include "input.h"
void app_init(bool hwtest);
void app_input(btn_event_t ev);
void app_tick(uint32_t dt_ms);
void app_render(void);
// Services pour la boucle principale
void app_toast(const char *msg, uint32_t ms, bool alert);   // bandeau temporaire en haut de l'écran
void app_set_battery(int pct);                              // niveau affiché dans le menu pause
void app_autosave(void);                                    // sauvegarde immédiate (partie en cours + réglages)
void app_audio_pause(bool pause);                           // coupe / relance musique et ambiance (veille)
void app_message_screen(const char *line1, const char *line2);
