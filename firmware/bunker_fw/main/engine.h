// Moteur BUNKER FAMILY en C — port ligne à ligne de core/engine.js (+ skills.js, actions.js, bytecode.js, rng.js).
// Objectif : à graine et décisions identiques, MÊME partie que la version web (vérifié par selftest.c).
#pragma once
#include <stdint.h>
#include <stdbool.h>
#include "generated/bf_data.h"

#define MAX_DAYS 30
#define MAXBIND 12
#define MAXSCHED 48
#define MAXQ 4
#define MAXMEM 96
#define MAXHIST 60
#define RECENT_GAMES 3
#define NRES 5
enum { R_FOOD, R_WATER, R_ENERGY, R_MORALE, R_SECURITY };
enum { PH_DAY_START, PH_EVENT, PH_RESULT, PH_FREE, PH_FREE_RESULT, PH_ENDED };
enum { OR_TIRAGE, OR_SECONDAIRE, OR_CRISE, OR_SECOURS, OR_PLANIFIE, OR_DEV };

typedef struct { uint16_t role; int8_t who; } bpair_t;
typedef struct { uint8_t n; bpair_t p[MAXBIND]; } bind_t;
typedef struct { int16_t id, ev, day; uint8_t ttl, origin; bind_t bind; } sched_t;
typedef struct { int16_t ev, sid; uint8_t origin; uint8_t tried; uint8_t vi[8]; bind_t bind; } qinst_t;
typedef struct { int8_t a, b; uint16_t k; int16_t d; } mem_t;
typedef struct { int16_t d, ev; uint8_t c, o; } hist_t;
typedef struct { int16_t a[NATTR]; uint16_t st; } cstate_t;

// Écarts affichés après une décision (puces + / −)
typedef struct { int16_t res[NRES], hp, rel[NCHAR], rel_all, secret; uint8_t nitems; uint16_t item_sym[6]; int16_t item_d[6]; } deltas_t;
typedef struct { int8_t who; uint16_t expr; char text[320]; } reaction_out_t;

typedef struct {
    uint32_t seed, rng;
    int8_t hero, leader, diff, dominant, last_arc, forced_ending;
    int16_t day, len, sid;
    uint8_t phase, free_done;
    int16_t res[NRES], frac[NRES];
    cstate_t ch[NCHAR];
    int8_t rel[NCHAR * NCHAR];
    mem_t mem[MAXMEM]; uint8_t nmem;
    int16_t flags[NSYM], counters[NSYM];
    uint8_t items[NSYM];
    int8_t cast[NSYM];
    int16_t secrets[NSECRET];
    uint8_t arcs[NARC]; int8_t arcs_on[NARC]; uint8_t narcs_on; int16_t arc_last[NARC];
    int16_t seen[NEV];
    uint8_t recent[NEV];                     // ancienneté (1..3) d'une scène vue lors des dernières parties
    sched_t sched[MAXSCHED]; uint8_t nsched;
    qinst_t queue[MAXQ]; uint8_t nqueue;
    qinst_t cur; uint8_t has_cur;
    int16_t init_cd[NINIT], reac_day[NREACT];
    uint8_t talk_once[NTALK];
    uint8_t counts[NVCOUNT];                 // compteurs de variantes de texte (pickVariant)
    struct { uint16_t choices, skills, actions, events, checks_ok, checks_ko, lines; } stats;
    hist_t hist[MAXHIST]; uint8_t nhist;
    uint8_t planb, planb_choice;
    // fin de partie
    struct { int8_t id; uint8_t defeat; int8_t best, worst; int8_t best_v, worst_v; } ending;
    uint16_t jn;                             // entrées de journal écrites (anneau journal[] hors de l'état)
} gstate_t;

typedef struct { uint8_t narcs; int8_t arcs[NARC]; uint16_t nev; int16_t ev[NEV]; } recent_game_t;

// ── Vue d'un événement (currentEvent) ──
typedef struct { uint8_t i, enabled, skill; int8_t chance; int16_t chance100; char label[160]; const char *reason; } choice_view_t;
typedef struct { int16_t ev; int8_t speaker; uint16_t expr; uint8_t nchoices; choice_view_t choices[8]; uint8_t extra; } event_view_t;

// ── Résultat de la dernière décision / action ──
typedef struct {
    int16_t ev; int8_t choice, free_action; char text[640]; uint16_t expr; int8_t speaker;
    deltas_t deltas; uint8_t nreac; reaction_out_t reac[2]; int8_t outcome_ok; int8_t outcome_p; uint8_t planb;
} result_t;

typedef struct { uint8_t i; char label[96]; uint8_t enabled; const char *reason; uint8_t target; } free_view_t;   // target : 0 aucune, 1 npc, 2 npc_hurt

// Bilan d'un début de journée (startDay) : écarts, notes, comportements automatiques, crises
typedef struct { int8_t who; uint16_t expr; char text[320]; } initiative_out_t;
typedef struct { deltas_t deltas; uint8_t nnotes; char notes[6][160]; uint8_t ninit; initiative_out_t init[3]; uint8_t crises; } day_bilan_t;
// Journal de la partie (texte) : anneau de JOURNAL_N entrées ; G.jn = nombre total d'entrées écrites
#define JOURNAL_N 60
typedef struct { int16_t day; char t[150]; } journal_entry_t;
// Textes de fin (finish)
typedef struct { uint8_t npages; char pages[4][520]; char reason[300]; } ending_text_t;

extern gstate_t G;
extern result_t last_result;
extern day_bilan_t day_bilan;
extern journal_entry_t journal[JOURNAL_N];
extern ending_text_t ending_text;
bool eng_skill_ready(int i);
void eng_date_label(int story_day, char *out, int outsz);
extern void (*engine_sfx_hook)(const char *id);

// ── API (mêmes noms que core/engine.js) ──
void eng_new_game(int hero, uint32_t seed, int len, int diff, const recent_game_t *recent, int nrecent);
int eng_story_day(void);
int eng_len(void);
void eng_start_day(void);
bool eng_current_event(event_view_t *v);
void eng_choose(int i);
bool eng_can_planb(void);
void eng_planb(void);
void eng_continue_after_result(void);
int eng_free_actions(free_view_t out[8]);
int eng_free_targets(int action, int8_t out[NCHAR]);
const char *eng_free_id(int action);
void eng_do_free(int action, int target);
void eng_end_day(void);
bool eng_arc_done(int arc);
void eng_recent_summary(recent_game_t *out);
bool eng_present(int i);
int eng_present_list(int8_t out[NCHAR]);
int eng_get_rel(int a, int b);
const char *eng_name(int i);
int eng_check_chance100(const choice_t *ch, const bind_t *bind);
void eng_fmt(const char *text, const bind_t *bind, char *out, int outsz);
void eng_variant_text(txt_t t, const char *fallback, const bind_t *bind, char *out, int outsz);   // sans compter (affichage)
uint32_t keyed_roll(uint32_t seed, int day, const char *key, uint32_t n);
uint32_t fnv1a(const char *s, uint32_t h);
