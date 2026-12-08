// Banc d'essai PC : temps = nombre d'instructions émulées / 160 (≈ µs à 160 MHz)
#pragma once
#include <stdint.h>
int64_t esp_timer_get_time(void);
