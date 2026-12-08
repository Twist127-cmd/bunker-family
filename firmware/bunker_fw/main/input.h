// Entrées 4 boutons — port de ui/input.js (anti-rebond 25 ms, appui long ROUGE 650 ms, répétition ◀ ▶).
#pragma once
#include <stdint.h>
#include <stdbool.h>

enum { BTN_LEFT, BTN_RIGHT, BTN_OK, BTN_BACK };
enum { EV_PRESS, EV_LONG, EV_REPEAT };
typedef struct { uint8_t type, btn; } btn_event_t;

// Lance la tâche de scrutation du PCF8574 (toutes les 5 ms) ; les événements arrivent dans input_get().
bool input_start(void *i2c_bus);          // i2c_master_bus_handle_t ; false si le PCF8574 ne répond pas
bool input_get(btn_event_t *ev);          // non bloquant
uint8_t input_raw(void);                  // dernier octet lu (diagnostic), 0xFF = rien d'appuyé
