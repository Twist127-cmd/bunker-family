// Types des tables de contenu générées par tools/export_engine_c.mjs (generated/bf_data.c).
// Les noms (drapeaux, objets, rôles, personnages, événements…) sont des SYMBOLES : index dans bf_sym[].
#pragma once
#include <stdint.h>

#define NONE16 0xFFFF
typedef uint16_t code_t;          // index de bloc de bytecode (NONE16 = absent)

// Texte : soit une chaîne unique (s), soit une liste de variantes (vslot ≠ NONE16)
typedef struct { const char *s; uint16_t vslot; } txt_t;
typedef struct { const char *key; uint16_t cbase; uint8_t n; uint16_t sbase; } vslot_t;   // compteurs : bf_counts[cbase..]

enum { PICK_NONE, PICK_RANDOM, PICK_MAX, PICK_MIN, PICK_MAXREL, PICK_MINREL, PICK_LOWMOOD, PICK_OTHER };

typedef struct {
    uint16_t name;                // symbole du rôle
    uint8_t hero, optional, allow_hero;
    int8_t id_char;               // spec.id (index personnage) ou -1
    uint8_t nany; const int8_t *any;          // spec.any (index personnages ; -1 si inconnu)
    uint8_t nstates; const uint16_t *states;  // spec.states (symboles d'état) ; 0 = absent
    code_t cond;
    uint8_t pick_kind; int16_t pick_arg;      // MAX/MIN : index de stat ; MAXREL/MINREL : symbole de rôle (NONE16 = héros)
} role_t;

typedef struct { txt_t text; code_t effects; uint16_t expr, speaker; } branch_t;   // expr/speaker : symbole ou NONE16

typedef struct {
    const char *label; code_t cond, req; const char *req_text;
    uint8_t nskill; const uint16_t *skill;    // catégories de compétence (symboles)
    code_t effects;
    uint8_t has_check; uint16_t check_who;    // NONE16 = héros ; sinon symbole de rôle
    int8_t check_stat;                        // index de stat (-1 : inconnue → 5)
    int32_t check_dc100, check_bonus100;      // ×100 (valeurs décimales possibles)
    const branch_t *success, *fail;
    txt_t text; uint16_t expr, speaker;
    uint8_t ntags; const uint16_t *tags;
} choice_t;

typedef struct {
    const char *id; uint16_t sym;
    const char *title, *cat, *bg, *sfx;
    int8_t prio; uint16_t weight;
    uint8_t once, scheduled_only, fallback, cooldown, day_min, day_max;
    int8_t arc;
    code_t cond, expire;
    uint16_t speaker, expr;
    uint8_t ntags; const uint16_t *tags;
    uint8_t npages; const txt_t *pages;
    uint8_t nroles; const role_t *roles;
    uint8_t nchoices; const choice_t *choices;
} event_t;

typedef struct { const char *key; int8_t who; uint8_t non; const uint16_t *on; int16_t prio; uint8_t cooldown; code_t cond, effects; txt_t line; uint16_t expr; } reaction_t;
typedef struct { const char *key; int8_t who; int16_t prio; uint8_t cooldown; code_t cond, effects; txt_t text; uint16_t expr; uint8_t nstates; const uint16_t *states; uint8_t anonymous; } initiative_t;
typedef struct { const char *key; int8_t who; int16_t prio; code_t cond, effects; txt_t text; uint16_t expr; uint8_t once; } talk_t;
typedef struct { const char *id; uint16_t sym; int16_t prio; uint8_t early, defeat; code_t cond; const char *title, *reason; uint8_t ntext; const char *const *text; } ending_t;
typedef struct { const char *key; code_t cond; txt_t text; } epilogue_t;
typedef struct { const char *id; uint16_t sym; const char *titre; uint8_t always, locked, express_keep, netapes; const char *const *etapes; } arc_t;
typedef struct { const char *id; uint16_t sym; const char *titre, *indice; } secret_t;
typedef struct { const char *time, *text, *bg; } intro_page_t;
// Musique : notes MIDI (0 = silence) et durées en croches
typedef struct { uint8_t wave, vol100; uint16_t n; const uint8_t *note, *dur; } music_voice_t;
typedef struct { const char *id; uint16_t bpm; uint8_t loop, nvoices; music_voice_t voices[2]; } music_track_t;
enum { WAVE_SQUARE, WAVE_SINE, WAVE_SAWTOOTH, WAVE_TRIANGLE };
enum { AMB_ROOM, AMB_HUM, AMB_DRIP, AMB_STATIC, AMB_WIND };
typedef struct { const char *bg; uint8_t type; uint16_t freq; uint8_t vol100; } ambience_t;
typedef struct { uint16_t pitch; uint8_t wave, var100, ms, every, vol100; const char *expr_sfx[8]; } voice_t;

enum { KIND_FAMILY, KIND_ANIMAL, KIND_CREATURE, KIND_EXTERIEUR };
enum { LINK_PARTENAIRE, LINK_ENFANT, LINK_PARENT, LINK_AUTRE };
typedef struct { int8_t who; uint8_t type, certain; } link_t;
typedef struct {
    const char *id; uint16_t sym;
    const char *prenom, *nom, *surnom, *phrase;
    uint8_t female, kind; uint16_t dispo;     // dispo : symbole d'état initial (secondaires)
    int8_t stats[6];                          // bricolage, intelligence, social, physique, chance, sang_froid
    uint8_t ntags; const uint16_t *tags;
    uint16_t skill_cat; const char *skill_nom; uint8_t skill_cooldown, skill_uses_max;
    uint8_t nlinks; const link_t *links;
    int8_t allie, rival;
    const char *description;
    uint8_t npages; const char *const *page_h; const char *const *page_t;   // pages de fiche (mêmes que ui/app.js sheetPages)
    int8_t portrait;                          // index dans bf_portraits[] (-1 : aucun)
    voice_t voice;
} character_t;

typedef struct { int16_t loss_mul100, gain_mul100, dc100, start; } difficulty_t;
typedef struct {
    int16_t start[5], upkeep[5], crisis[5];
    uint8_t max_events_per_day, max_initiatives, max_reactions;
    uint8_t arcs_secondary[2], express_arcs_secondary[2], express_always_arcs;
    uint8_t secondary_chance, secondary_day_min, express_secondary;
    int16_t express_upkeep100;
    int16_t pacing_stale_pct, pacing_stale_cap, pacing_finale_days, pacing_finale_mul;
    uint8_t n_arc_penalty; int16_t arc_penalty[4];
    uint8_t n_event_weight_pct; int16_t event_weight_pct[4];
    int16_t mutiny_morale; uint8_t n_fatigue; int16_t fatigue[4][2];
    uint8_t ndiff; const char *diff_id[4]; const char *diff_label[4]; difficulty_t diff[4]; int8_t default_diff;
} balance_t;
