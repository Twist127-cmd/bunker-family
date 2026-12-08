// Banc d'essai PC : remplace le matériel (son, boutons, batterie) et les quelques fonctions mathématiques utilisées.
#include <stdint.h>
#include <stddef.h>
#include <stdbool.h>
#include "audio.h"
#include "power.h"
#include "input.h"

static uint8_t arena[512 * 1024]; static size_t used;
void *heap_caps_malloc(size_t n, int caps) { (void)caps; n = (n + 7) & ~7u; if (used + n > sizeof arena) return 0; void *p = arena + used; used += n; return p; }

bool audio_init(void *b) { (void)b; return true; }
void audio_volume(int v) { (void)v; }
void audio_music(int t) { (void)t; }
void audio_ambience(int a) { (void)a; }
void sfx(const char *id) { (void)id; }
void audio_voice(const voice_t *v, int k) { (void)v; (void)k; }
void tone(uint16_t f, uint16_t ms) { (void)f; (void)ms; }

void power_init(void) {}
int battery_mv(void) { return 4100; }
bool boot_key_down(void) { return false; }
bool pwr_key_down(void) { return false; }

bool input_start(void *b) { (void)b; return true; }
bool input_get(btn_event_t *e) { (void)e; return false; }
uint8_t input_raw(void) { return 0xFF; }

// sinf / floorf (décors) : réduction de période + série de Taylor
float floorf(float x) { int i = (int)x; float f = (float)i; return f > x ? f - 1 : f; }
float sinf(float x)
{
    const float PI = 3.14159265f, TWO_PI = 6.2831853f;
    x -= TWO_PI * floorf(x / TWO_PI);
    if (x > PI) x -= TWO_PI;
    float x2 = x * x;
    return x * (1 - x2 / 6 * (1 - x2 / 20 * (1 - x2 / 42 * (1 - x2 / 72))));
}
