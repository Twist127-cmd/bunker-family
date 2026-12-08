// Sauvegarde en mémoire flash (NVS) : partie en cours + collection et réglages (meta), comme bf_save / bf_meta du web.
#pragma once
#include <stdbool.h>
#include <stdint.h>
#include "engine.h"

typedef struct {
    uint32_t magic;
    uint8_t intro_seen, speed, volume, music, voices;
    int8_t difficulty;                       // index dans bf_balance.diff (-1 = défaut)
    uint16_t runs;
    uint8_t endings[(NEND + 7) / 8], secrets[(NSECRET + 7) / 8];
    uint8_t nrecent; recent_game_t recent[RECENT_GAMES];   // mémoire des dernières parties (variété)
    uint8_t text_size;                       // taille du texte de lecture : 0 normale, 1 grande (gras), 2 très grande
} meta_t;

extern meta_t meta;
void save_init(void);
void meta_load(void);
void meta_save(void);
bool save_exists(void);
bool save_game(void);           // état G + journal
bool load_game(void);
void save_clear(void);
// Journal de batterie (mesure d'autonomie) : une entrée toutes les 5 min, 4 dernières sessions
#define BLOG_N 192
typedef struct { uint8_t session; uint8_t flags; uint16_t minute, mv; } blog_entry_t;   // flags : 1 = début de session
void blog_add(uint16_t minute, uint16_t mv, bool start);
void blog_print(void);              // imprime le journal sur le port série
static inline bool bit_get(const uint8_t *b, int i) { return b[i >> 3] & (1 << (i & 7)); }
static inline void bit_set(uint8_t *b, int i) { b[i >> 3] |= 1 << (i & 7); }
