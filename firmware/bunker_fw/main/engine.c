// Port de core/engine.js, core/bytecode.js (runBytecode) et core/rng.js.
// Règle : même ordre d'opérations, mêmes clés de tirage (keyedRoll), mêmes bornes → mêmes parties.
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#include <math.h>
#include "esp_log.h"
#include "engine.h"

static const char *TAG = "engine";
gstate_t G;
static gstate_t SNAP;            // instantané du Plan B (JSON.stringify de l'état côté JS)
result_t last_result;
day_bilan_t day_bilan;
journal_entry_t journal[JOURNAL_N];
ending_text_t ending_text;

static void jlog(const char *fmt, ...) __attribute__((format(printf, 1, 2)));
#include <stdarg.h>
static void jlog(const char *fmt, ...)
{
    journal_entry_t *e = &journal[G.jn % JOURNAL_N];
    e->day = G.day;
    va_list ap; va_start(ap, fmt); vsnprintf(e->t, sizeof e->t, fmt, ap); va_end(ap);
    G.jn++;
}
void eng_date_label(int d, char *out, int outsz) { int x = 24 + d; if (x <= 31) snprintf(out, outsz, "%d déc.", x); else snprintf(out, outsz, "%d janv.", x - 31); }
void (*engine_sfx_hook)(const char *id);

static inline int clampi(int v, int a, int b) { return v < a ? a : v > b ? b : v; }
static void sfx(const char *id) { if (engine_sfx_hook) engine_sfx_hook(id); }

// ═════════════ RNG (core/rng.js) ═════════════
// FNV-1a sur les unités UTF-16 (comme charCodeAt en JS) d'une chaîne UTF-8
uint32_t fnv1a(const char *s, uint32_t h)
{
    const uint8_t *p = (const uint8_t *)s;
    while (*p) {
        uint32_t cp;
        if (p[0] < 0x80) { cp = p[0]; p += 1; }
        else if ((p[0] & 0xE0) == 0xC0) { cp = ((p[0] & 0x1F) << 6) | (p[1] & 0x3F); p += 2; }
        else if ((p[0] & 0xF0) == 0xE0) { cp = ((p[0] & 0x0F) << 12) | ((p[1] & 0x3F) << 6) | (p[2] & 0x3F); p += 3; }
        else { cp = ((p[0] & 0x07) << 18) | ((p[1] & 0x3F) << 12) | ((p[2] & 0x3F) << 6) | (p[3] & 0x3F); p += 4; }
        if (cp >= 0x10000) { cp -= 0x10000; h ^= 0xD800 + (cp >> 10); h *= 0x01000193u; h ^= 0xDC00 + (cp & 0x3FF); h *= 0x01000193u; }
        else { h ^= cp; h *= 0x01000193u; }
    }
    return h;
}
static uint32_t mix(uint32_t a, uint32_t b)
{
    uint32_t h = a ^ (b * 0x9e3779b1u);
    h = (h ^ (h >> 16)) * 0x85ebca6bu;
    h = (h ^ (h >> 13)) * 0xc2b2ae35u;
    return h ^ (h >> 16);
}
uint32_t keyed_roll(uint32_t seed, int day, const char *key, uint32_t n)
{
    return mix(mix(seed, (uint32_t)day), fnv1a(key, 0x811c9dc5u)) % n;
}
static uint32_t rng_next(uint32_t *s)
{
    uint32_t t = (*s += 0x6d2b79f5u);
    t = (t ^ (t >> 15)) * (t | 1u);
    t ^= t + (t ^ (t >> 7)) * (t | 61u);
    return t ^ (t >> 14);
}
static uint32_t rng_int(uint32_t *s, uint32_t n) { return n == 0 ? 0 : rng_next(s) % n; }

static char kbuf[256];   // clés de tirage (une à la fois)
#define KEY(...) (snprintf(kbuf, sizeof kbuf, __VA_ARGS__), kbuf)
static uint32_t kroll(const char *key, uint32_t n) { return keyed_roll(G.seed, G.day, key, n); }

// ═════════════ Outils d'état ═════════════
int eng_len(void) { return G.len ? G.len : MAX_DAYS; }
static int story_day_of(int day)
{
    int L = eng_len();
    if (L >= MAX_DAYS) return day;
    int sd = 1 + ((day - 1) * (MAX_DAYS - 1)) / (L - 1);
    return sd > MAX_DAYS ? MAX_DAYS : sd;
}
int eng_story_day(void) { return story_day_of(G.day); }
static bool is_extra(int i) { return i >= 0 && i < NCHAR && bf_chars[i].kind != KIND_FAMILY; }
const char *eng_name(int i) { return i >= 0 && i < NCHAR ? bf_chars[i].prenom : "—"; }
bool eng_present(int i)
{
    if (i < 0 || i >= NCHAR) return false;
    const cstate_t *c = &G.ch[i];
    if (c->a[A_away] != 0) return false;
    return c->st == S_present || c->st == S_invite;
}
int eng_present_list(int8_t out[NCHAR]) { int n = 0; for (int i = 0; i < NCHAR; i++) if (!is_extra(i) && eng_present(i)) out[n++] = i; return n; }
static int extras_present(int8_t out[NCHAR]) { int n = 0; for (int i = 0; i < NCHAR; i++) if (is_extra(i) && eng_present(i)) out[n++] = i; return n; }
static bool in_list(const uint16_t *l, int n, uint16_t v) { for (int i = 0; i < n; i++) if (l[i] == v) return true; return false; }
static bool available_for(int i, uint8_t nstates, const uint16_t *states)
{
    if (nstates) { const cstate_t *c = &G.ch[i]; return in_list(states, nstates, c->st) && (c->st == S_dehors || c->a[A_away] == 0); }
    return eng_present(i);
}
int eng_get_rel(int a, int b) { return G.rel[a * NCHAR + b]; }
// getRel avec un index brut (b = -1 possible côté JS : lit la case précédente, ou undefined → NaN)
static double rel_raw(int a, int b) { int k = a * NCHAR + b; return k < 0 ? NAN : (double)G.rel[k]; }
static void set_rel(int a, int b, int v) { if (a != b && a >= 0 && b >= 0) G.rel[a * NCHAR + b] = (int8_t)clampi(v, -10, 10); }
bool eng_skill_ready(int i);
static bool skill_ready(int i) { return eng_skill_ready(i); }
bool eng_skill_ready(int i)
{
    const character_t *c = &bf_chars[i];
    if (c->skill_uses_max && G.ch[i].a[A_uses] >= c->skill_uses_max) return false;
    return G.ch[i].a[A_cd] <= G.day;
}
static uint16_t hero_cat(void) { return bf_chars[G.hero].skill_cat; }
static const difficulty_t *diff_cfg(void) { static const difficulty_t none = { 100, 100, 0, 0 }; return G.diff >= 0 && G.diff < bf_balance.ndiff ? &bf_balance.diff[G.diff] : &none; }
static int arc_on_index(int arc) { for (int k = 0; k < G.narcs_on; k++) if (G.arcs_on[k] == arc) return k; return -1; }
bool eng_arc_done(int arc) { return arc >= 0 && G.arcs[arc] >= bf_arcs[arc].netapes - 1; }

// ── liaisons de rôles ──
static int bind_idx(const bind_t *b, uint16_t role) { for (int k = 0; k < b->n; k++) if (b->p[k].role == role) return k; return -1; }
static void bind_set(bind_t *b, uint16_t role, int who)
{
    int k = bind_idx(b, role);
    if (k >= 0) { b->p[k].who = (int8_t)who; return; }
    if (b->n < MAXBIND) { b->p[b->n].role = role; b->p[b->n].who = (int8_t)who; b->n++; }
    else ESP_LOGE(TAG, "liaisons pleines");
}
static bool bind_get(const bind_t *b, uint16_t role, int *who) { int k = b ? bind_idx(b, role) : -1; if (k < 0) return false; *who = b->p[k].who; return true; }

// ── variantes de texte (pickVariant) ──
static int pick_variant(int slot)
{
    const vslot_t *v = &bf_vslot[slot];
    uint8_t *c = &G.counts[v->cbase];
    int min = 255; for (int i = 0; i < v->n; i++) if (c[i] < min) min = c[i];
    int cand[32], nc = 0; for (int i = 0; i < v->n && nc < 32; i++) if (c[i] == min) cand[nc++] = i;
    int i = cand[kroll(KEY("var:%s:%d", v->key, min), nc)];
    if (c[i] < 255) c[i]++;
    G.stats.lines++;
    return i;
}
static int worn(int slot) { if (slot == NONE16) return 0; const vslot_t *v = &bf_vslot[slot]; int s = 0; for (int i = 0; i < v->n; i++) s += G.counts[v->cbase + i]; return s; }
// variant() : compte (si variantes) puis formate
static void variant(txt_t t, const bind_t *bind, char *out, int outsz)
{
    if (t.vslot == NONE16) { eng_fmt(t.s ? t.s : "", bind, out, outsz); return; }
    int i = pick_variant(t.vslot);
    eng_fmt(bf_vstr[bf_vslot[t.vslot].sbase + i], bind, out, outsz);
}
void eng_variant_text(txt_t t, const char *fb, const bind_t *bind, char *out, int outsz)
{
    (void)fb;
    if (t.vslot == NONE16) { eng_fmt(t.s ? t.s : "", bind, out, outsz); return; }
    eng_fmt(bf_vstr[bf_vslot[t.vslot].sbase], bind, out, outsz);
}

// ═════════════ Mini-langage : contexte (ident / call / assign / doCall) ═════════════
typedef struct { int32_t n; int16_t s; } val_t;      // s ≥ 0 : chaîne (symbole) ; s < 0 : nombre n
#define NUMV(x) ((val_t){ (int32_t)(x), -1 })
#define STRV(x) ((val_t){ 0, (int16_t)(x) })
static inline bool truthy(val_t v) { return v.s >= 0 ? v.s != S_EMPTY : v.n != 0; }
typedef struct { const bind_t *bind; deltas_t *d; const char *origin; } ctx_t;

static void track_res(deltas_t *d, int r, int v) { if (d && v) d->res[r] += v; }
static void track_rel(deltas_t *d, int x, int v) { if (d && v) d->rel[x] += v; }
static void track_item(deltas_t *d, uint16_t s, int v)
{
    if (!d || !v) return;
    for (int i = 0; i < d->nitems; i++) if (d->item_sym[i] == s) { d->item_d[i] += v; return; }
    if (d->nitems < 6) { d->item_sym[d->nitems] = s; d->item_d[d->nitems++] = v; }
}
static int idx(val_t v) { return v.s >= 0 ? bf_sym2char[v.s] : v.n; }
static int res_of(int sym) { switch (sym) { case S_food: return R_FOOD; case S_water: return R_WATER; case S_energy: return R_ENERGY; case S_morale: return R_MORALE; case S_security: return R_SECURITY; } return -1; }

static void schedule(int ev, int days, const bind_t *bind, int ttl);
static void run_election(const val_t *a, int n);

static int32_t ident(ctx_t *x, int name)
{
    int who;
    if (bind_get(x->bind, name, &who)) return who;
    int r = res_of(name); if (r >= 0) return G.res[r];
    switch (name) {
    case S_day: return eng_story_day();
    case S_hero: return G.hero;
    case S_leader: return G.leader;
    case S_present_count: { int8_t L[NCHAR]; return eng_present_list(L); }
    case S_none: return -1;
    }
    if (bf_sym2char[name] >= 0) return bf_sym2char[name];
    ESP_LOGE(TAG, "Identifiant inconnu « %s » (%s)", bf_sym[name], x->origin);
    return 0;
}

static val_t call(ctx_t *x, int fn, const val_t *a, int n)
{
    switch (fn) {
    case F_flag: return NUMV(G.flags[a[0].s] ? 1 : 0);
    case F_counter: return NUMV(G.counters[a[0].s]);
    case F_arc: { int k = bf_sym2arc[a[0].s]; return NUMV(k >= 0 ? G.arcs[k] : 0); }
    case F_arcOn: { int k = bf_sym2arc[a[0].s]; return NUMV(k >= 0 && arc_on_index(k) >= 0); }
    case F_dominant: return NUMV(G.dominant >= 0 && bf_arcs[G.dominant].sym == a[0].s);
    case F_seen: { int e = bf_sym2ev[a[0].s]; return NUMV(e >= 0 && G.seen[e] ? 1 : 0); }
    case F_seenAgo: { int e = bf_sym2ev[a[0].s]; return NUMV(e >= 0 && G.seen[e] ? G.day - G.seen[e] : 999); }
    case F_pending: for (int k = 0; k < G.nsched; k++) if (bf_events[G.sched[k].ev].sym == a[0].s) return NUMV(1); return NUMV(0);
    case F_rel: { int p = idx(a[0]), q = idx(a[1]); return NUMV(p < 0 || q < 0 ? 0 : eng_get_rel(p, q)); }
    case F_stat: { int p = idx(a[0]); if (p < 0) return NUMV(0); int s = bf_sym2stat[a[1].s]; return NUMV(s >= 0 ? bf_chars[p].stats[s] : 0); }
    case F_hp: { int p = idx(a[0]); return NUMV(p < 0 ? 0 : G.ch[p].a[A_hp]); }
    case F_mood: { int p = idx(a[0]); return NUMV(p < 0 ? 0 : G.ch[p].a[A_mood]); }
    case F_present: { int p = idx(a[0]); return NUMV(p >= 0 && eng_present(p)); }
    case F_bound: return NUMV(idx(a[0]) >= 0);
    case F_tag: { int p = idx(a[0]); return NUMV(p >= 0 && in_list(bf_chars[p].tags, bf_chars[p].ntags, a[1].s)); }
    case F_is: { int p = idx(a[0]); return NUMV(p >= 0 && bf_chars[p].sym == a[1].s); }
    case F_isHero: return NUMV(idx(a[0]) == G.hero);
    case F_heroIs: return NUMV(bf_chars[G.hero].sym == a[0].s);
    case F_heroSkill: return NUMV(hero_cat() == a[0].s && skill_ready(G.hero));
    case F_skillCat: { int p = idx(a[0]); return NUMV(p >= 0 && bf_chars[p].skill_cat == a[1].s); }
    case F_item: return NUMV(G.items[a[0].s]);
    case F_secret: { int k = bf_sym2secret[a[0].s]; return NUMV(k >= 0 && G.secrets[k] ? 1 : 0); }
    case F_status: case F_attr: { int p = idx(a[0]); if (p < 0) return NUMV(0); int k = bf_sym2attr[a[1].s]; return NUMV(k >= 0 ? G.ch[p].a[k] : 0); }
    case F_mem: { int p = idx(a[0]), q = idx(a[1]); for (int k = 0; k < G.nmem; k++) if (G.mem[k].a == p && G.mem[k].b == q && G.mem[k].k == a[2].s) return NUMV(1); return NUMV(0); }
    case F_relAvg: {
        int p = idx(a[0]); if (p < 0) return NUMV(0);
        int8_t L[NCHAR]; int nl = eng_present_list(L), t = 0, c = 0;
        for (int k = 0; k < nl; k++) if (L[k] != p) { t += eng_get_rel(L[k], p); c++; }
        return NUMV(c ? t / c : 0);
    }
    case F_st: { int p = idx(a[0]); return p >= 0 ? STRV(G.ch[p].st) : STRV(S_EMPTY); }
    case F_extrasCount: { int8_t L[NCHAR]; return NUMV(extras_present(L)); }
    case F_min: { int32_t m = a[0].n; for (int k = 1; k < n; k++) if (a[k].n < m) m = a[k].n; return NUMV(m); }
    case F_max: { int32_t m = a[0].n; for (int k = 1; k < n; k++) if (a[k].n > m) m = a[k].n; return NUMV(m); }
    case F_abs: return NUMV(a[0].n < 0 ? -a[0].n : a[0].n);
    case F_char: return NUMV(idx(a[0]));
    case F_chance: {
        char k[200];
        if (a[0].s >= 0) snprintf(k, sizeof k, "%s:%s", x->origin, bf_sym[a[0].s]); else snprintf(k, sizeof k, "%s:%ld", x->origin, (long)a[0].n);
        return NUMV(kroll(k, 100) < (uint32_t)(a[1].n < 0 ? 0 : a[1].n) ? 1 : 0);
    }
    }
    ESP_LOGE(TAG, "Fonction inconnue %d (%s)", fn, x->origin);
    return NUMV(0);
}

static int apply_op(int op, int cur, int v) { return op == 1 ? cur + v : op == 2 ? cur - v : v; }   // 0 '=', 1 '+=', 2 '-='

static void assign_res(ctx_t *x, int r, int op, int v)
{
    int old = G.res[r], d = apply_op(op, old, v) - old;
    if (op != 0 && d) {
        const difficulty_t *D = diff_cfg();
        int m = d < 0 ? D->loss_mul100 : D->gain_mul100;
        if (m != 100) { int t = d * m + G.frac[r]; d = t / 100; G.frac[r] = (int16_t)(t - d * 100); }   // division tronquée (Math.trunc)
    }
    G.res[r] = (int16_t)clampi(old + d, 0, 100);
    track_res(x->d, r, G.res[r] - old);
}

static void assign_id(ctx_t *x, int name, int op, val_t v)
{
    int r = res_of(name);
    if (r >= 0) { assign_res(x, r, op, v.n); return; }
    if (name == S_leader) { G.leader = (int8_t)v.n; if (v.n >= 0) jlog("%s devient chef du bunker.", eng_name(v.n)); return; }
    ESP_LOGE(TAG, "Affectation impossible à « %s » (%s)", bf_sym[name], x->origin);
}

static void assign_call(ctx_t *x, int fn, const val_t *a, int op, int v)
{
    switch (fn) {
    case F_rel: {
        int p = idx(a[0]), q = idx(a[1]); if (p < 0 || q < 0 || p == q) return;
        int old = eng_get_rel(p, q); set_rel(p, q, apply_op(op, old, v));
        int d = eng_get_rel(p, q) - old; if (q == G.hero && d) track_rel(x->d, p, d);
        return;
    }
    case F_relm: {
        int p = idx(a[0]), q = idx(a[1]); if (p < 0 || q < 0 || p == q) return;
        int pr[2][2] = { { p, q }, { q, p } };
        for (int k = 0; k < 2; k++) { int u = pr[k][0], w = pr[k][1]; int old = eng_get_rel(u, w); set_rel(u, w, apply_op(op, old, v)); if (w == G.hero) track_rel(x->d, u, eng_get_rel(u, w) - old); }
        return;
    }
    case F_hp: { int p = idx(a[0]); if (p < 0) return; int old = G.ch[p].a[A_hp]; G.ch[p].a[A_hp] = clampi(apply_op(op, old, v), 0, 10); if (p == G.hero && x->d) x->d->hp += G.ch[p].a[A_hp] - old; return; }
    case F_mood: { int p = idx(a[0]); if (p < 0) return; G.ch[p].a[A_mood] = clampi(apply_op(op, G.ch[p].a[A_mood], v), 0, 10); return; }
    case F_counter: G.counters[a[0].s] = (int16_t)clampi(apply_op(op, G.counters[a[0].s], v), -999, 999); return;
    case F_arc: { int k = bf_sym2arc[a[0].s]; if (k < 0) { ESP_LOGE(TAG, "arc inconnu %s", bf_sym[a[0].s]); return; } G.arcs[k] = (uint8_t)clampi(apply_op(op, G.arcs[k], v), 0, 99); return; }
    case F_item: { int old = G.items[a[0].s]; G.items[a[0].s] = (uint8_t)clampi(apply_op(op, old, v), 0, 99); track_item(x->d, a[0].s, G.items[a[0].s] - old); return; }
    case F_status: { int p = idx(a[0]); int k = bf_sym2attr[a[1].s]; if (p >= 0 && k >= 0) G.ch[p].a[k] = clampi(apply_op(op, G.ch[p].a[k], v), 0, 1); return; }
    case F_attr: { int p = idx(a[0]); int k = bf_sym2attr[a[1].s]; if (p >= 0 && k >= 0) G.ch[p].a[k] = clampi(apply_op(op, G.ch[p].a[k], v), 0, 10); return; }
    }
    ESP_LOGE(TAG, "Affectation impossible à %d() (%s)", fn, x->origin);
}

static void mem_push(int p, int q, uint16_t k)
{
    if (G.nmem >= MAXMEM) { memmove(&G.mem[0], &G.mem[1], sizeof(mem_t) * (MAXMEM - 1)); G.nmem--; }
    G.mem[G.nmem++] = (mem_t){ (int8_t)p, (int8_t)q, k, G.day };
}
static void mem_forget(int p, int q, int k)   // k < 0 : toutes
{
    int w = 0;
    for (int r = 0; r < G.nmem; r++) { mem_t m = G.mem[r]; if (!(m.a == p && m.b == q && (k < 0 || m.k == k))) G.mem[w++] = m; }
    G.nmem = w;
}

static void do_call(ctx_t *x, int fn, const val_t *a, int n)
{
    switch (fn) {
    case F_set: if (!G.flags[a[0].s]) G.flags[a[0].s] = G.day; return;
    case F_unset: G.flags[a[0].s] = 0; return;
    case F_secret: { int k = bf_sym2secret[a[0].s]; if (k >= 0 && !G.secrets[k]) { G.secrets[k] = G.day; if (x->d) x->d->secret++; jlog("Secret découvert : %s", bf_secrets[k].titre); sfx("secret"); } return; }
    case F_schedule: { int e = bf_sym2ev[a[0].s]; if (e < 0) { ESP_LOGE(TAG, "schedule : événement inconnu %s", bf_sym[a[0].s]); return; } schedule(e, n > 1 ? a[1].n : 1, x->bind, n > 2 ? a[2].n : 3); return; }
    case F_cancel: { int w = 0; for (int k = 0; k < G.nsched; k++) if (bf_events[G.sched[k].ev].sym != a[0].s) G.sched[w++] = G.sched[k]; G.nsched = w; return; }
    case F_journal: { char t[150]; eng_fmt(a[0].s >= 0 ? bf_sym[a[0].s] : "", x->bind, t, sizeof t); jlog("%s", t); return; }
    case F_memory: { int p = idx(a[0]), q = idx(a[1]); if (p >= 0 && q >= 0) mem_push(p, q, a[2].s); return; }
    case F_forget: { int p = idx(a[0]), q = idx(a[1]); mem_forget(p, q, n > 2 && truthy(a[2]) ? a[2].s : -1); return; }
    case F_injure: { int p = idx(a[0]); if (p >= 0) { cstate_t *c = &G.ch[p]; c->a[A_blesse] = 1; int old = c->a[A_hp]; c->a[A_hp] = clampi(c->a[A_hp] - (n > 1 ? a[1].n : 3), 0, 10); if (p == G.hero && x->d) x->d->hp += c->a[A_hp] - old; jlog("%s est %s.", eng_name(p), bf_chars[p].female ? "blessée" : "blessé"); sfx("hurt"); } return; }
    case F_sicken: { int p = idx(a[0]); if (p >= 0) { G.ch[p].a[A_malade] = 1; G.ch[p].a[A_hp] = clampi(G.ch[p].a[A_hp] - 1, 0, 10); } return; }
    case F_heal: { int p = idx(a[0]); if (p >= 0) { cstate_t *c = &G.ch[p]; c->a[A_blesse] = 0; c->a[A_malade] = 0; c->a[A_hp] = clampi(c->a[A_hp] + (n > 1 ? a[1].n : 3), 0, 10); } return; }
    case F_away: { int p = idx(a[0]); if (p >= 0 && p != G.hero) { G.ch[p].a[A_away] = G.day + (n > 1 ? a[1].n : 1); jlog("%s quitte le bunker pour un moment.", eng_name(p)); } return; }
    case F_allMood: { int8_t L[NCHAR]; int nl = eng_present_list(L); for (int k = 0; k < nl; k++) G.ch[L[k]].a[A_mood] = clampi(G.ch[L[k]].a[A_mood] + a[0].n, 0, 10); return; }
    case F_relAll: { int p = idx(a[0]); if (p < 0) return; int8_t L[NCHAR]; int nl = eng_present_list(L); for (int k = 0; k < nl; k++) if (L[k] != p) { set_rel(L[k], p, eng_get_rel(L[k], p) + a[1].n); if (p == G.hero && x->d) x->d->rel_all += a[1].n; } return; }
    case F_unlockArc: { int k = bf_sym2arc[a[0].s]; if (k >= 0 && arc_on_index(k) < 0) G.arcs_on[G.narcs_on++] = k; return; }
    case F_endGame: if (G.forced_ending < 0) G.forced_ending = bf_sym2end[a[0].s]; return;
    case F_sfx: if (a[0].s >= 0) sfx(bf_sym[a[0].s]); return;
    case F_setSt: {
        int p = idx(a[0]);
        if (p >= 0 && is_extra(p)) {
            G.ch[p].st = a[1].s;
            if (a[1].s != S_present && a[1].s != S_invite) G.ch[p].a[A_away] = 0;
            const char *msg = a[1].s == S_invite ? "entre dans le bunker" : a[1].s == S_present ? "fait désormais partie du bunker" : a[1].s == S_parti ? "quitte le bunker" : a[1].s == S_chasse ? "est chassé du bunker" : a[1].s == S_hostile ? "devient une menace" : NULL;
            if (msg) jlog("%s %s.", eng_name(p), msg);
        }
        return;
    }
    case F_skillUsed: { int h = G.hero; G.ch[h].a[A_cd] = G.day + bf_chars[h].skill_cooldown + 1; G.ch[h].a[A_uses]++; G.stats.skills++; return; }
    case F_cooldown: { int p = idx(a[0]); if (p >= 0) G.ch[p].a[A_cd] = G.day + a[1].n + 1; return; }
    case F_election: run_election(a, n); return;
    }
    ESP_LOGE(TAG, "Effet inconnu %d (%s)", fn, x->origin);
}

// ── Interpréteur de bytecode (port de runBytecode) ──
static uint32_t rd_vint(const uint8_t **p) { uint32_t v = 0, m = 1; uint8_t b; do { b = *(*p)++; v += (b & 127) * m; m *= 128; } while (b & 128); return v; }
static int32_t unzig(uint32_t n) { return (n & 1) ? -(int32_t)((n + 1) / 2) : (int32_t)(n / 2); }

static val_t run_code(code_t c, ctx_t *x)
{
    const uint8_t *base = bf_code + bf_code_off[c], *p = base;
    val_t st[24]; int sp = 0;
    for (;;) {
        uint8_t op = *p++;
        switch (op) {
        case 0x00: return sp ? st[sp - 1] : NUMV(0);
        case 0x01: st[sp++] = NUMV(unzig(rd_vint(&p))); break;
        case 0x02: st[sp++] = STRV(rd_vint(&p)); break;
        case 0x03: st[sp++] = NUMV(ident(x, rd_vint(&p))); break;
        case 0x04: {
            int o = *p++; val_t b = st[--sp], a = st[--sp]; int32_t r = 0;
            switch (o) {
            case 0: r = a.n + b.n; break; case 1: r = a.n - b.n; break; case 2: r = a.n * b.n; break;
            case 3: r = b.n == 0 ? 0 : a.n / b.n; break; case 4: r = b.n == 0 ? 0 : a.n % b.n; break;
            case 5: r = a.n < b.n; break; case 6: r = a.n > b.n; break; case 7: r = a.n <= b.n; break; case 8: r = a.n >= b.n; break;
            case 9: r = (a.s == b.s) && (a.s >= 0 || a.n == b.n); break;
            case 10: r = !((a.s == b.s) && (a.s >= 0 || a.n == b.n)); break;
            }
            st[sp++] = NUMV(r); break;
        }
        case 0x05: { val_t v = st[--sp]; st[sp++] = NUMV(truthy(v) ? 0 : 1); break; }
        case 0x06: { val_t v = st[--sp]; st[sp++] = NUMV(-v.n); break; }
        case 0x0e: { val_t v = st[--sp]; st[sp++] = NUMV(truthy(v) ? 1 : 0); break; }
        case 0x07: { int t = p[0] | (p[1] << 8); p += 2; if (!truthy(st[sp - 1])) p = base + t; break; }
        case 0x08: { int t = p[0] | (p[1] << 8); p += 2; if (truthy(st[sp - 1])) p = base + t; break; }
        case 0x09: sp--; break;
        case 0x0a: { int f = rd_vint(&p), n = *p++; sp -= n; val_t r = call(x, f, &st[sp], n); st[sp++] = r; break; }
        case 0x0b: { int f = rd_vint(&p), n = *p++; sp -= n; val_t args[8]; memcpy(args, &st[sp], n * sizeof(val_t)); do_call(x, f, args, n); break; }
        case 0x0c: { int name = rd_vint(&p), o = *p++; val_t v = st[--sp]; assign_id(x, name, o, v); break; }
        case 0x0d: { int f = rd_vint(&p), n = *p++, o = *p++; val_t v = st[--sp]; sp -= n; val_t args[8]; memcpy(args, &st[sp], n * sizeof(val_t)); assign_call(x, f, args, o, v.n); break; }
        default: ESP_LOGE(TAG, "Opcode inconnu 0x%02x (%s)", op, x->origin); return NUMV(0);
        }
    }
}

static bool test(code_t c, const bind_t *bind, const char *origin)
{
    if (c == NONE16) return true;
    ctx_t x = { bind, NULL, origin };
    return truthy(run_code(c, &x));
}
static void run(code_t c, const bind_t *bind, deltas_t *d, const char *origin)
{
    if (c == NONE16) return;
    ctx_t x = { bind, d, origin };
    run_code(c, &x);
}

// ═════════════ Gabarits de texte (fmt) ═════════════
static int sym_find(const char *s, int len)
{
    for (int i = 0; i < NSYM; i++) if ((int)strlen(bf_sym[i]) == len && !strncmp(bf_sym[i], s, len)) return i;
    return -1;
}
// res(r) : rôle lié, hero, leader, ou identifiant de personnage ; renvoie -2 si indéfini
static int fmt_res(const char *r, int len, const bind_t *bind)
{
    int s = sym_find(r, len), who;
    if (s >= 0 && bind && bind_get(bind, s, &who)) return who;
    if (len == 4 && !strncmp(r, "hero", 4)) return G.hero;
    if (len == 6 && !strncmp(r, "leader", 6)) return G.leader;
    if (s >= 0 && bf_sym2char[s] >= 0) return bf_sym2char[s];
    return -2;
}
static int is_w(char c) { return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_'; }
static int utf16_len(const char *s) { int n = 0; const uint8_t *p = (const uint8_t *)s; while (*p) { if (*p < 0x80) p++; else if ((*p & 0xE0) == 0xC0) p += 2; else if ((*p & 0xF0) == 0xE0) p += 3; else { p += 4; n++; } n++; } return n; }
static void app(char *o, int *k, int sz, const char *s, int len) { if (len < 0) len = (int)strlen(s); if (*k + len >= sz) len = sz - 1 - *k; if (len > 0) { memcpy(o + *k, s, len); *k += len; } o[*k] = 0; }

void eng_fmt(const char *text, const bind_t *bind, char *out, int outsz)
{
    static char a[1024], b[1024];
    if (!text || !*text) { out[0] = 0; return; }
    int k = 0;
    a[0] = 0;
    // 1) {echo} / {echo_qui}
    if (strstr(text, "{echo}")) {
        int8_t L[NCHAR]; int nl = eng_present_list(L);
        int who = nl ? L[kroll(KEY("echo%d", utf16_len(text)), nl)] : G.hero;
        char ph[200]; snprintf(ph, sizeof ph, "« %s »", bf_chars[who].phrase);
        for (const char *p = text; *p;) {
            if (!strncmp(p, "{echo}", 6)) { app(a, &k, sizeof a, ph, -1); p += 6; }
            else if (!strncmp(p, "{echo_qui}", 10)) { app(a, &k, sizeof a, bf_chars[who].prenom, -1); p += 10; }
            else app(a, &k, sizeof a, p++, 1);
        }
    } else app(a, &k, sizeof a, text, -1);
    // 2) {?role:si lié|sinon}
    k = 0; b[0] = 0;
    for (const char *p = a; *p;) {
        if (p[0] == '{' && p[1] == '?') {
            const char *r = p + 2, *e = r; while (is_w(*e)) e++;
            if (e > r && *e == ':') {
                const char *y = e + 1, *bar = y; while (*bar && *bar != '|' && *bar != '}') bar++;
                if (*bar == '|') {
                    const char *no = bar + 1, *end = no; while (*end && *end != '}') end++;
                    if (*end == '}') { int i = fmt_res(r, (int)(e - r), bind); if (i < 0) app(b, &k, sizeof b, no, (int)(end - no)); else app(b, &k, sizeof b, y, (int)(bar - y)); p = end + 1; continue; }
                }
            }
        }
        app(b, &k, sizeof b, p++, 1);
    }
    // 3) {role?repli}
    k = 0; a[0] = 0;
    for (const char *p = b; *p;) {
        if (p[0] == '{') {
            const char *r = p + 1, *e = r; while (is_w(*e)) e++;
            if (e > r && *e == '?') {
                const char *f = e + 1, *end = f; while (*end && *end != '}') end++;
                if (*end == '}') { int i = fmt_res(r, (int)(e - r), bind); if (i < 0) app(a, &k, sizeof a, f, (int)(end - f)); else app(a, &k, sizeof a, bf_chars[i].prenom, -1); p = end + 1; continue; }
            }
        }
        app(a, &k, sizeof a, p++, 1);
    }
    // 4) {role} et {role|masc|fém}
    k = 0; out[0] = 0;
    for (const char *p = a; *p;) {
        if (p[0] == '{') {
            const char *r = p + 1, *e = r; while (is_w(*e)) e++;
            if (e > r && *e == '}') {
                int i = fmt_res(r, (int)(e - r), bind);
                app(out, &k, outsz, i < 0 ? "quelqu'un" : bf_chars[i].prenom, -1); p = e + 1; continue;
            }
            if (e > r && *e == '|') {
                const char *m = e + 1, *m2 = m; while (*m2 && *m2 != '|' && *m2 != '}') m2++;
                if (*m2 == '|') {
                    const char *f = m2 + 1, *end = f; while (*end && *end != '}') end++;
                    if (*end == '}') {
                        int i = fmt_res(r, (int)(e - r), bind);
                        if (i < 0 || !bf_chars[i].female) app(out, &k, outsz, m, (int)(m2 - m)); else app(out, &k, outsz, f, (int)(end - f));
                        p = end + 1; continue;
                    }
                }
            }
        }
        app(out, &k, outsz, p++, 1);
    }
}

// ═════════════ Ordonnancement ═════════════
static void schedule(int ev, int days, const bind_t *bind, int ttl)
{
    for (int k = 0; k < G.nsched; k++) if (G.sched[k].ev == ev) return;
    int L = eng_len();
    if (L < MAX_DAYS) { int num = days * (L - 1); days = (int)floor((double)num / (MAX_DAYS - 1) + 0.5); if (days < 1) days = 1; }
    if (G.nsched >= MAXSCHED) { ESP_LOGE(TAG, "planification pleine"); return; }
    sched_t *s = &G.sched[G.nsched++];
    s->id = G.sid++; s->ev = ev; s->day = G.day + (days > 1 ? days : 1); s->ttl = ttl; s->origin = OR_PLANIFIE;
    if (bind) s->bind = *bind; else s->bind.n = 0;
}

static double pick_score(int i, const role_t *sp, const bind_t *bind)
{
    switch (sp->pick_kind) {
    case PICK_MAX: return sp->pick_arg >= 0 ? bf_chars[i].stats[sp->pick_arg] : 0;
    case PICK_MIN: return sp->pick_arg >= 0 ? -bf_chars[i].stats[sp->pick_arg] : 0;
    case PICK_MAXREL: case PICK_MINREL: {
        int t = G.hero, w;
        if ((uint16_t)sp->pick_arg != NONE16 && bind_get(bind, (uint16_t)sp->pick_arg, &w)) t = w;
        double r = rel_raw(i, t);
        return sp->pick_kind == PICK_MAXREL ? r : -r;
    }
    case PICK_LOWMOOD: return -G.ch[i].a[A_mood];
    }
    return 0;
}

static int pick(const int8_t *cands, int nc, const role_t *sp, const char *key, const bind_t *bind)
{
    if (nc == 1) return cands[0];
    int best = -1; double bs = -INFINITY; int64_t bt = -1;
    for (int k = 0; k < nc; k++) {
        int i = cands[k];
        double sc = pick_score(i, sp, bind);
        char kk[160]; snprintf(kk, sizeof kk, "%s:%d", key, i);
        int64_t tie = kroll(kk, 1u << 30);
        if (sc > bs || (sc == bs && tie > bt)) { best = i; bs = sc; bt = tie; }
    }
    return best;
}

// bindRoles : renvoie false si un rôle obligatoire est impossible
static bool bind_roles(const event_t *ev, const bind_t *pre, bind_t *bind)
{
    bind->n = 0;
    char key[96];
    for (int r = 0; r < ev->nroles; r++) {
        const role_t *sp = &ev->roles[r];
        int pv;
        if (pre && bind_get(pre, sp->name, &pv) && pv >= 0 && (sp->nstates ? available_for(pv, sp->nstates, sp->states) : eng_present(pv)) && (sp->allow_hero || pv != G.hero || sp->hero)) { bind_set(bind, sp->name, pv); continue; }
        if (sp->hero) { bind_set(bind, sp->name, G.hero); continue; }
        snprintf(key, sizeof key, "%s.%s", ev->id, bf_sym[sp->name]);
        int8_t cands[NCHAR]; int nc = 0;
        bool taken[NCHAR] = { 0 };
        for (int k = 0; k < bind->n; k++) if (bind->p[k].who >= 0) taken[bind->p[k].who] = true;
        if (sp->id_char >= 0 || sp->nany) {
            int nids = sp->id_char >= 0 ? 1 : sp->nany;
            for (int k = 0; k < nids; k++) {
                int i = sp->id_char >= 0 ? sp->id_char : sp->any[k];
                if (i < 0) continue;
                if (!available_for(i, sp->nstates, sp->states) || taken[i] || (!sp->allow_hero && i == G.hero)) continue;
                if (sp->cond != NONE16) { bind_t b2 = *bind; bind_set(&b2, S_x, i); if (!test(sp->cond, &b2, key)) continue; }
                cands[nc++] = i;
                if (!sp->nany) break;
            }
            if (sp->nany && sp->pick_kind == PICK_NONE && nc) nc = 1;
        } else {
            int8_t L[NCHAR]; int nl = eng_present_list(L);
            for (int k = 0; k < nl; k++) {
                int i = L[k];
                if (taken[i] || (!sp->allow_hero && i == G.hero)) continue;
                if (sp->cond != NONE16) { bind_t b2 = *bind; bind_set(&b2, S_x, i); if (!test(sp->cond, &b2, key)) continue; }
                cands[nc++] = i;
            }
        }
        if (!nc) { if (sp->optional) { bind_set(bind, sp->name, -1); continue; } return false; }
        if (sp->nany && sp->pick_kind != PICK_NONE) {
            int c = G.cast[sp->name];
            if (c >= 0) { for (int k = 0; k < nc; k++) if (cands[k] == c) { bind_set(bind, sp->name, c); goto next; } }
        }
        bind_set(bind, sp->name, pick(cands, nc, sp, key, bind));
    next:;
    }
    return true;
}

static bool eligible(int e, const bind_t *pre, bool ignore_arc, bind_t *bind)
{
    const event_t *ev = &bf_events[e];
    if (ev->once && G.seen[e]) return false;
    if (ev->cooldown && G.seen[e] && G.day - G.seen[e] < ev->cooldown) return false;
    int sd = eng_story_day();
    if (ev->day_min && sd < ev->day_min) return false;
    if (ev->day_max && sd > ev->day_max) return false;
    if (!ignore_arc && ev->arc >= 0 && arc_on_index(ev->arc) < 0) return false;
    if (!bind_roles(ev, pre, bind)) return false;
    return test(ev->cond, bind, ev->id);
}

// Poids au tirage (drawWeight)
static int draw_weight(int e, bool main)
{
    const event_t *ev = &bf_events[e];
    const balance_t *B = &bf_balance;
    int w = ev->weight;
    if (main) {
        if (ev->arc >= 0 && ev->arc == G.dominant) w *= 2;
        if (ev->arc >= 0 && ev->arc == G.last_arc) { w >>= 1; if (w < 1) w = 1; }
        if (ev->prio >= 2) w *= 3;
    }
    if (ev->arc >= 0 && !eng_arc_done(ev->arc)) {
        int sd = eng_story_day();
        int stale = sd - G.arc_last[ev->arc]; if (stale > B->pacing_stale_cap) stale = B->pacing_stale_cap;
        w = (w * (100 + stale * B->pacing_stale_pct)) / 100;
        if (sd > MAX_DAYS - B->pacing_finale_days) w *= B->pacing_finale_mul;
    }
    int age = G.recent[e];
    if (age && age <= B->n_event_weight_pct) w = (w * B->event_weight_pct[age - 1]) / 100;
    return w < 1 ? 1 : w;
}

static void q_push(int e, const bind_t *bind, int sid, int origin)
{
    if (G.nqueue >= MAXQ) return;
    qinst_t *q = &G.queue[G.nqueue++];
    memset(q, 0, sizeof *q);
    q->ev = e; q->bind = *bind; q->sid = sid; q->origin = origin;
}
static bool q_has(int e) { for (int k = 0; k < G.nqueue; k++) if (G.queue[k].ev == e) return true; return false; }

static void build_queue(void)
{
    const balance_t *B = &bf_balance;
    G.nqueue = 0;
    // 1) conséquences planifiées échues (prio décroissante, puis ordre de planification)
    {
        int idxs[MAXSCHED], nd = 0;
        for (int k = 0; k < G.nsched; k++) if (G.sched[k].day <= G.day) idxs[nd++] = k;
        for (int a = 1; a < nd; a++) {   // tri stable
            int v = idxs[a], b = a - 1;
            while (b >= 0) {
                const sched_t *x = &G.sched[idxs[b]], *y = &G.sched[v];
                int cmp = bf_events[y->ev].prio - bf_events[x->ev].prio; if (!cmp) cmp = x->id - y->id;
                if (cmp > 0) { idxs[b + 1] = idxs[b]; b--; } else break;
            }
            idxs[b + 1] = v;
        }
        int16_t ids[MAXSCHED]; for (int k = 0; k < nd; k++) ids[k] = G.sched[idxs[k]].id;
        for (int k = 0; k < nd; k++) {
            if (G.nqueue >= B->max_events_per_day) break;
            int si = -1; for (int m = 0; m < G.nsched; m++) if (G.sched[m].id == ids[k]) si = m;
            if (si < 0) continue;
            sched_t e = G.sched[si];
            bind_t bind;
            if (eligible(e.ev, &e.bind, true, &bind)) {
                q_push(e.ev, &bind, e.id, e.origin);
                memmove(&G.sched[si], &G.sched[si + 1], sizeof(sched_t) * (G.nsched - si - 1)); G.nsched--;
            } else if (G.day - e.day >= e.ttl) {
                memmove(&G.sched[si], &G.sched[si + 1], sizeof(sched_t) * (G.nsched - si - 1)); G.nsched--;
                if (bf_events[e.ev].expire != NONE16) { char o[96]; snprintf(o, sizeof o, "%s.expire", bf_events[e.ev].id); run(bf_events[e.ev].expire, &e.bind, NULL, o); }
            }
        }
    }
    // 2) crises (prio ≥ 3)
    if (G.nqueue < B->max_events_per_day) {
        for (int e = 0; e < NEV; e++) {
            const event_t *ev = &bf_events[e];
            if (ev->prio < 3 || ev->scheduled_only || q_has(e)) continue;
            if (G.nqueue >= (G.nqueue ? B->max_events_per_day : 1)) break;
            bind_t bind;
            if (eligible(e, NULL, false, &bind)) { q_push(e, &bind, -1, OR_CRISE); break; }
        }
    }
    // 3) un événement principal pondéré si rien d'autre
    static bind_t cbind[NEV]; static int16_t cev[NEV]; static int32_t cw[NEV];
    if (!G.nqueue) {
        uint32_t rng = G.rng;
        int nc = 0;
        for (int e = 0; e < NEV; e++) {
            const event_t *ev = &bf_events[e];
            if (ev->prio >= 3 || ev->scheduled_only || ev->fallback) continue;
            if (!eligible(e, NULL, false, &cbind[nc])) continue;
            cev[nc] = e; cw[nc] = draw_weight(e, true); nc++;
        }
        if (nc) {
            int32_t tot = 0; for (int k = 0; k < nc; k++) tot += cw[k];
            int32_t r = rng_int(&rng, tot); int ch = 0;
            for (int k = 0; k < nc; k++) { if (r < cw[k]) { ch = k; break; } r -= cw[k]; }
            q_push(cev[ch], &cbind[ch], -1, OR_TIRAGE);
        } else {
            int nf = 0;
            for (int e = 0; e < NEV; e++) if (bf_events[e].fallback && eligible(e, NULL, true, &cbind[nf])) cev[nf++] = e;
            if (nf) { int k = rng_int(&rng, nf); q_push(cev[k], &cbind[k], -1, OR_SECOURS); }
        }
        G.rng = rng;
    }
    // 4) événement secondaire occasionnel
    if (G.nqueue == 1 && eng_story_day() >= (B->secondary_day_min ? B->secondary_day_min : 3) && G.nqueue < B->max_events_per_day) {
        uint32_t rng = G.rng;
        if (rng_int(&rng, 100) < (uint32_t)(eng_len() < MAX_DAYS ? B->express_secondary : B->secondary_chance)) {
            int nc = 0, q0 = G.queue[0].ev;
            for (int e = 0; e < NEV; e++) {
                const event_t *ev = &bf_events[e];
                if (ev->prio >= 3 || ev->scheduled_only || ev->fallback || e == q0) continue;
                if (ev->arc >= 0 && ev->arc == bf_events[q0].arc) continue;
                if (!eligible(e, NULL, false, &cbind[nc])) continue;
                cev[nc] = e; cw[nc] = draw_weight(e, false); nc++;
            }
            if (nc) {
                int32_t tot = 0; for (int k = 0; k < nc; k++) tot += cw[k];
                int32_t r = rng_int(&rng, tot); int ch = 0;
                for (int k = 0; k < nc; k++) { if (r < cw[k]) { ch = k; break; } r -= cw[k]; }
                q_push(cev[ch], &cbind[ch], -1, OR_SECONDAIRE);
            }
        }
        G.rng = rng;
    }
}

// ═════════════ Nouvelle partie ═════════════
void eng_new_game(int hero, uint32_t seed, int len, int diff, const recent_game_t *recent, int nrecent)
{
    const balance_t *B = &bf_balance;
    memset(&G, 0, sizeof G);
    G.seed = seed; G.rng = seed ^ 0x5bd1e995u; G.hero = hero; G.day = 1; G.len = len ? len : MAX_DAYS; G.phase = PH_DAY_START;
    G.diff = diff >= 0 && diff < B->ndiff ? diff : B->default_diff;
    G.leader = -1; G.dominant = -1; G.last_arc = -1; G.forced_ending = -1; G.sid = 1;
    memset(G.cast, -1, sizeof G.cast);
    for (int r = 0; r < NRES; r++) G.res[r] = B->start[r];
    for (int i = 0; i < NCHAR; i++) {
        cstate_t *c = &G.ch[i];
        c->a[A_hp] = 10; c->a[A_mood] = 6; c->a[A_lastSkill] = -9; c->a[A_talked] = -9; c->st = S_present;
        if (bf_chars[i].kind != KIND_FAMILY) { c->st = bf_chars[i].dispo; if (bf_chars[i].kind == KIND_ANIMAL) { c->a[A_faim] = 3; c->a[A_fatigue] = 2; c->a[A_confiance] = 6; } }
    }
    // mémoire des parties récentes
    if (nrecent > RECENT_GAMES) nrecent = RECENT_GAMES;
    for (int k = 0; k < nrecent; k++) for (int j = 0; j < recent[k].nev; j++) { int e = recent[k].ev[j]; if (e >= 0 && e < NEV && !G.recent[e]) G.recent[e] = k + 1; }
    { const difficulty_t *D = diff_cfg(); if (D->start) for (int r = 0; r < NRES; r++) G.res[r] = clampi(G.res[r] + D->start, 0, 100); }
    // relations initiales
    for (int a = 0; a < NCHAR; a++) {
        const character_t *ca = &bf_chars[a];
        for (int b = 0; b < NCHAR; b++) if (a != b) G.rel[a * NCHAR + b] = 1;
        for (int l = 0; l < ca->nlinks; l++) {
            int b = ca->links[l].who; if (b < 0) continue;
            int v = ca->links[l].type == LINK_PARTENAIRE ? 7 : (ca->links[l].type == LINK_ENFANT || ca->links[l].type == LINK_PARENT) ? 5 : 4;
            int w = ca->links[l].certain ? v : v - 1;
            if (w > G.rel[a * NCHAR + b]) G.rel[a * NCHAR + b] = w;
        }
        if (ca->allie >= 0 && G.rel[a * NCHAR + ca->allie] < 4) G.rel[a * NCHAR + ca->allie] = 4;
        if (ca->rival >= 0 && G.rel[a * NCHAR + ca->rival] > -1) G.rel[a * NCHAR + ca->rival] = -1;
    }
    // pénalités des intrigues jouées récemment
    int16_t pen[NARC]; memset(pen, 0, sizeof pen); bool has_pen[NARC] = { 0 };
    for (int k = 0; k < nrecent; k++) for (int j = 0; j < recent[k].narcs; j++) { int a = recent[k].arcs[j]; if (a >= 0 && a < NARC && !has_pen[a]) { has_pen[a] = true; pen[a] = k < B->n_arc_penalty ? B->arc_penalty[k] : 0; } }
    uint32_t rng = G.rng;
    int pool[NARC], np = 0; int32_t key[NARC];
    for (int a = 0; a < NARC; a++) if (!bf_arcs[a].always && !bf_arcs[a].locked) { pool[np] = a; key[np] = rng_int(&rng, 1000) + pen[a]; np++; }
    for (int i = 1; i < np; i++) { int pa = pool[i]; int32_t pk = key[i]; int j = i - 1; while (j >= 0 && key[j] > pk) { pool[j + 1] = pool[j]; key[j + 1] = key[j]; j--; } pool[j + 1] = pa; key[j + 1] = pk; }
    const uint8_t *AS = G.len < MAX_DAYS && B->express_arcs_secondary[1] ? B->express_arcs_secondary : B->arcs_secondary;
    int nsec = AS[0] + rng_int(&rng, AS[1] - AS[0] + 1);
    int always[NARC], na = 0;
    for (int a = 0; a < NARC; a++) if (bf_arcs[a].always) always[na++] = a;
    if (G.len < MAX_DAYS && B->express_always_arcs && B->express_always_arcs < na) {
        int keep[NARC], nk = 0, opt[NARC], no = 0; int32_t ok[NARC];
        for (int k = 0; k < na; k++) if (bf_arcs[always[k]].express_keep) keep[nk++] = always[k];
        for (int k = 0; k < na; k++) if (!bf_arcs[always[k]].express_keep) { opt[no] = always[k]; ok[no] = rng_int(&rng, 1000) + pen[always[k]]; no++; }
        for (int i = 1; i < no; i++) { int pa = opt[i]; int32_t pk = ok[i]; int j = i - 1; while (j >= 0 && ok[j] > pk) { opt[j + 1] = opt[j]; ok[j + 1] = ok[j]; j--; } opt[j + 1] = pa; ok[j + 1] = pk; }
        na = 0; for (int k = 0; k < nk; k++) always[na++] = keep[k];
        int take = B->express_always_arcs - nk; for (int k = 0; k < no && k < take; k++) always[na++] = opt[k];
    }
    for (int k = 0; k < na; k++) G.arcs_on[G.narcs_on++] = always[k];
    for (int k = 0; k < np && k < nsec + 1; k++) G.arcs_on[G.narcs_on++] = pool[k];
    G.dominant = np ? pool[0] : -1;
    G.rng = rng;
    jlog("Jour 1. %s ouvre les yeux dans le bunker. Ça sent le renfermé et la conserve.", eng_name(hero));
}

// ═════════════ Journée ═════════════
static int initiatives_run(deltas_t *d);

static void open_event(void)
{
    qinst_t *inst = &G.queue[0];
    const event_t *ev = &bf_events[inst->ev];
    for (int k = 0; k < ev->npages && k < 8; k++) inst->vi[k] = ev->pages[k].vslot != NONE16 ? pick_variant(ev->pages[k].vslot) : 0;
    G.cur = *inst; G.has_cur = 1;
    if (!G.seen[inst->ev]) G.stats.events++;
    G.seen[inst->ev] = G.day;
    if (ev->arc >= 0) { G.last_arc = ev->arc; G.arc_last[ev->arc] = eng_story_day(); }
    if (ev->sfx) sfx(ev->sfx);
}

void eng_start_day(void)
{
    const balance_t *B = &bf_balance;
    day_bilan_t *DB = &day_bilan; memset(DB, 0, sizeof *DB);
    deltas_t *dp = &DB->deltas, d0; memset(&d0, 0, sizeof d0);
    #define NOTE(...) do { if (DB->nnotes < 6) snprintf(DB->notes[DB->nnotes++], sizeof DB->notes[0], __VA_ARGS__); } while (0)
    for (int i = 0; i < NCHAR; i++) { cstate_t *c = &G.ch[i]; if (c->a[A_away] && c->a[A_away] <= G.day) { c->a[A_away] = 0; NOTE("%s est de retour.", eng_name(i)); } }
    if (G.day > 1) {
        ctx_t x = { NULL, dp, "entretien" };
        int up[NRES]; for (int r = 0; r < NRES; r++) up[r] = B->upkeep[r];
        if (eng_len() < MAX_DAYS) for (int r = 0; r < NRES; r++) up[r] = (int)floor((double)up[r] * B->express_upkeep100 / 100.0 + 0.5);
        if (G.flags[S_ordinateur_actif]) { up[R_FOOD] += 2; up[R_WATER] += 2; up[R_MORALE] -= 3; G.counters[S_ordinateur] = G.counters[S_ordinateur] + 1; }
        if (G.flags[S_rationnement_elec]) up[R_ENERGY] += 2;
        if (G.flags[S_potager]) up[R_WATER] -= 2;
        for (int r = 0; r < NRES; r++) assign_res(&x, r, 1, up[r]);
        if (G.res[R_FOOD] < 20 || G.res[R_WATER] < 20) { assign_res(&x, R_MORALE, 2, 4); NOTE("La faim et la soif pèsent sur le moral."); }
        if (G.res[R_ENERGY] < 15) { assign_res(&x, R_SECURITY, 2, 3); NOTE("Sans lumière, la porte est mal surveillée."); }
        G.counters[S_faim_jours] = G.res[R_FOOD] == 0 ? G.counters[S_faim_jours] + 1 : 0;
        G.counters[S_soif_jours] = G.res[R_WATER] == 0 ? G.counters[S_soif_jours] + 1 : 0;
        if (B->n_fatigue) { int f = 0; for (int k = 0; k < B->n_fatigue; k++) if (eng_story_day() >= B->fatigue[k][0]) f = B->fatigue[k][1]; if (f) assign_res(&x, R_MORALE, 2, f); }
        G.counters[S_moral_bas_jours] = G.res[R_MORALE] <= B->mutiny_morale ? G.counters[S_moral_bas_jours] + 1 : 0;
        int8_t L[NCHAR]; int nl = eng_present_list(L);
        for (int k = 0; k < nl; k++) {
            int i = L[k]; cstate_t *c = &G.ch[i];
            if (G.res[R_FOOD] == 0) { c->a[A_hp] = clampi(c->a[A_hp] - 1, 0, 10); c->a[A_mood] = clampi(c->a[A_mood] - 1, 0, 10); }
            if (G.res[R_WATER] == 0) c->a[A_hp] = clampi(c->a[A_hp] - 2, 0, 10);
            if (c->a[A_malade] && kroll(KEY("malade%d", i), 100) < 40) c->a[A_malade] = 0;
            int target = G.res[R_MORALE] / 10;
            if (c->a[A_mood] < target - 1) c->a[A_mood]++; else if (c->a[A_mood] > target + 2) c->a[A_mood]--;
            if (c->a[A_hp] == 0 && i != G.hero) { c->a[A_away] = G.day + 3; c->a[A_hp] = 4; c->a[A_blesse] = 0; NOTE("%s, %s, est %s au repos forcé (3 jours).", eng_name(i), bf_chars[i].female ? "épuisée" : "épuisé", bf_chars[i].female ? "mise" : "mis"); }
            else if (c->a[A_hp] < 10 && !c->a[A_blesse] && !c->a[A_malade] && G.res[R_FOOD] > 0 && G.res[R_WATER] > 0) c->a[A_hp]++;
        }
    }
    if (G.day > 1) {
        ctx_t x = { NULL, dp, "secondaires" };
        for (int i = 0; i < NCHAR; i++) {
            if (!is_extra(i)) continue;
            cstate_t *c = &G.ch[i];
            if (c->st == S_invite && c->a[A_away] == 0 && kroll(KEY("invite%d", i), 2)) assign_res(&x, (G.day & 1) ? R_FOOD : R_WATER, 2, 1);
            if (bf_chars[i].kind == KIND_ANIMAL && eng_present(i)) {
                c->a[A_faim] = clampi(c->a[A_faim] + (int)kroll(KEY("faim%d", i), 2), 0, 10);
                c->a[A_fatigue] = clampi(c->a[A_fatigue] + (int)kroll(KEY("fat%d", i), 2), 0, 10);
                if (c->a[A_faim] >= 8) c->a[A_mood] = clampi(c->a[A_mood] - 1, 0, 10);
                if (c->a[A_fatigue] >= 8) { c->a[A_fatigue] = 3; NOTE("%s a dormi toute la journée dans le meilleur fauteuil.", eng_name(i)); }
            }
        }
    }
    #undef NOTE
    (void)d0;
    initiatives_run(dp);
    G.nqueue = 0; G.has_cur = 0; G.free_done = 0;
    build_queue();
    for (int r = 0; r < NRES; r++) if (G.res[r] <= B->crisis[r]) DB->crises |= 1 << r;
    G.phase = G.nqueue ? PH_EVENT : PH_FREE;
    if (G.nqueue) open_event();
}

// Comportements automatiques (runInitiatives)
static int initiatives_run(deltas_t *d)
{
    const balance_t *B = &bf_balance;
    int order[NINIT]; int32_t w[NINIT];
    for (int k = 0; k < NINIT; k++) { order[k] = k; w[k] = bf_inits[k].prio * 1000 - 400 * worn(bf_inits[k].text.vslot) + (int32_t)kroll(KEY("init:%s", bf_inits[k].key), 1000); }
    for (int a = 1; a < NINIT; a++) { int o = order[a]; int32_t v = w[a]; int b = a - 1; while (b >= 0 && w[b] < v) { order[b + 1] = order[b]; w[b + 1] = w[b]; b--; } order[b + 1] = o; w[b + 1] = v; }
    int n = 0;
    for (int k = 0; k < NINIT; k++) {
        if (n >= B->max_initiatives) break;
        const initiative_t *it = &bf_inits[order[k]];
        int who = it->who;
        if (who < 0 || who == G.hero || !(it->nstates ? available_for(who, it->nstates, it->states) : eng_present(who))) continue;
        if (G.init_cd[order[k]] && G.day - G.init_cd[order[k]] < it->cooldown) continue;
        bind_t b = { 0 }; bind_set(&b, S_x, who);
        char o[80]; snprintf(o, sizeof o, "init:%s", it->key);
        if (!test(it->cond, &b, o)) continue;
        deltas_t dd; memset(&dd, 0, sizeof dd);
        run(it->effects, &b, &dd, o);
        if (d) {
            for (int r = 0; r < NRES; r++) d->res[r] += dd.res[r];
            d->hp += dd.hp; d->rel_all += dd.rel_all; d->secret += dd.secret;
            for (int c = 0; c < NCHAR; c++) d->rel[c] += dd.rel[c];
            for (int q = 0; q < dd.nitems; q++) track_item(d, dd.item_sym[q], dd.item_d[q]);
        }
        G.init_cd[order[k]] = G.day;
        initiative_out_t *io = n < 3 ? &day_bilan.init[n] : NULL;
        char txt[320]; variant(it->text, &b, io ? io->text : txt, io ? (int)sizeof io->text : (int)sizeof txt);
        if (io) { io->who = it->anonymous ? -1 : who; io->expr = it->expr != NONE16 ? it->expr : S_neutre; day_bilan.ninit = n + 1; }
        n++;
    }
    return n;
}

// ═════════════ Décisions ═════════════
int eng_check_chance100(const choice_t *ch, const bind_t *bind)
{
    int who;
    if (ch->check_who == NONE16) who = G.hero;
    else if (!bind_get(bind, ch->check_who, &who)) return 5000;
    if (who < 0) return 5000;
    const int8_t *st = bf_chars[who].stats;
    int val100 = ch->check_stat >= 0 ? st[ch->check_stat] * 100 : 500;
    int p = 5000 + (val100 - ch->check_dc100 - diff_cfg()->dc100) * 10 + (st[4] - 5) * 200 + ch->check_bonus100;
    if (G.ch[who].a[A_blesse] && ch->check_stat == 3) p -= 1500;
    return clampi(p, 500, 9500);
}

static bool choice_visible(const event_t *ev, int i, const bind_t *bind)
{
    const choice_t *ch = &ev->choices[i];
    char o[96];
    if (ch->cond != NONE16) { snprintf(o, sizeof o, "%s#%d.cond", ev->id, i); if (!test(ch->cond, bind, o)) return false; }
    if (ch->nskill && !in_list(ch->skill, ch->nskill, hero_cat())) return false;
    return true;
}
static bool choice_enabled(const event_t *ev, int i, const bind_t *bind, const char **reason)
{
    const choice_t *ch = &ev->choices[i];
    bool en = true; char o[96];
    if (reason) *reason = "";
    if (ch->nskill && !skill_ready(G.hero)) { en = false; if (reason) *reason = "Compétence en recharge"; }
    if (ch->req != NONE16) { snprintf(o, sizeof o, "%s#%d.req", ev->id, i); if (!test(ch->req, bind, o)) { en = false; if (reason) *reason = ch->req_text ? ch->req_text : "Impossible"; } }
    if (G.cur.tried & (1 << i)) { en = false; if (reason) *reason = "Déjà tenté"; }
    return en;
}

bool eng_current_event(event_view_t *v)
{
    if (G.phase != PH_EVENT || !G.has_cur) return false;
    const event_t *ev = &bf_events[G.cur.ev];
    const bind_t *bind = &G.cur.bind;
    v->ev = G.cur.ev; v->nchoices = 0; v->extra = G.nqueue > 1;
    int who; v->speaker = ev->speaker != NONE16 && bind_get(bind, ev->speaker, &who) ? who : -1;
    v->expr = ev->expr;
    for (int i = 0; i < ev->nchoices && v->nchoices < 8; i++) {
        if (!choice_visible(ev, i, bind)) continue;
        choice_view_t *c = &v->choices[v->nchoices++];
        c->i = i; c->skill = ev->choices[i].nskill > 0;
        c->enabled = choice_enabled(ev, i, bind, &c->reason);
        char lab[150]; eng_fmt(ev->choices[i].label, bind, lab, sizeof lab);
        snprintf(c->label, sizeof c->label, "%s%s", c->skill ? "★ " : "", lab);
        c->chance100 = ev->choices[i].has_check ? (int16_t)eng_check_chance100(&ev->choices[i], bind) : -1;
        c->chance = c->chance100 >= 0 ? (int8_t)(c->chance100 / 100) : -1;
    }
    return true;
}

static void reactions_run(const event_t *ev, const choice_t *ch, const bind_t *bind, deltas_t *d, const char *origin, int ex1, int ex2);

void eng_choose(int i)
{
    if (G.phase != PH_EVENT || !G.has_cur) { ESP_LOGE(TAG, "choose hors phase"); return; }
    const event_t *ev = &bf_events[G.cur.ev];
    const choice_t *ch = &ev->choices[i];
    bind_t bind = G.cur.bind;
    // choix visibles / activés (comme currentEvent)
    int nen = 0; bool ok_i = false;
    for (int k = 0; k < ev->nchoices; k++) if (choice_visible(ev, k, &bind) && choice_enabled(ev, k, &bind, NULL)) { nen++; if (k == i) ok_i = true; }
    if (!ok_i) { ESP_LOGE(TAG, "Choix %d indisponible pour %s", i, ev->id); return; }
    bool planb_avail = hero_cat() == S_plan && skill_ready(G.hero) && nen > 1;
    if (planb_avail) { SNAP = G; SNAP.planb = 0; }
    int who;
    int view_speaker = ev->speaker != NONE16 && bind_get(&bind, ev->speaker, &who) ? who : -1;
    for (int r = 0; r < ev->nroles; r++) { const role_t *sp = &ev->roles[r]; if (sp->nany && sp->pick_kind != PICK_NONE && G.cast[sp->name] < 0 && bind_get(&bind, sp->name, &who) && who >= 0) G.cast[sp->name] = who; }
    result_t *R = &last_result; memset(R, 0, sizeof *R);
    R->ev = G.cur.ev; R->choice = i; R->free_action = -1; R->outcome_ok = -1;
    char origin[96]; snprintf(origin, sizeof origin, "%s#%d@J%d", ev->id, i, G.day);
    variant(ch->text, &bind, R->text, sizeof R->text);
    R->expr = ch->expr != NONE16 ? ch->expr : S_neutre;
    int speaker = ch->speaker != NONE16 ? (bind_get(&bind, ch->speaker, &who) ? who : -1) : view_speaker;
    if (ch->nskill) { ctx_t x = { &bind, &R->deltas, origin }; do_call(&x, F_skillUsed, NULL, 0); }
    run(ch->effects, &bind, &R->deltas, origin);
    if (ch->has_check) {
        int p100 = eng_check_chance100(ch, &bind);
        char k2[110]; snprintf(k2, sizeof k2, "%s:check", origin);
        bool ok = (int)kroll(k2, 100) * 100 < p100;
        R->outcome_ok = ok; R->outcome_p = p100 / 100;
        if (ok) G.stats.checks_ok++; else G.stats.checks_ko++;
        const branch_t *br = ok ? ch->success : ch->fail;
        if (br) {
            char o2[110]; snprintf(o2, sizeof o2, "%s%s", origin, ok ? ":ok" : ":ko");
            run(br->effects, &bind, &R->deltas, o2);
            if (br->text.s || br->text.vslot != NONE16) {
                char t2[400]; variant(br->text, &bind, t2, sizeof t2);
                if (t2[0]) { int L = strlen(R->text); snprintf(R->text + L, sizeof R->text - L, "%s%s", L ? " " : "", t2); }
            }
            if (br->expr != NONE16) R->expr = br->expr;
            if (br->speaker != NONE16 && bind_get(&bind, br->speaker, &who)) speaker = who;
        }
        sfx(ok ? "success" : "fail");
    } else sfx("confirm");
    G.stats.choices++;
    if (G.nhist >= MAXHIST) { memmove(&G.hist[0], &G.hist[1], sizeof(hist_t) * (MAXHIST - 1)); G.nhist--; }
    G.hist[G.nhist++] = (hist_t){ G.day, G.cur.ev, (uint8_t)i, G.cur.origin };
    { char t1[100], t2[120]; eng_fmt(ev->title, &bind, t1, sizeof t1); eng_fmt(ch->label, &bind, t2, sizeof t2); jlog("J%d · %s → %s", G.day, t1, t2); }
    reactions_run(ev, ch, &bind, &R->deltas, origin, speaker, view_speaker);
    if (G.nqueue) { memmove(&G.queue[0], &G.queue[1], sizeof(qinst_t) * (G.nqueue - 1)); G.nqueue--; }
    R->speaker = speaker; R->planb = planb_avail;
    G.planb = planb_avail; G.planb_choice = i;
    G.phase = PH_RESULT;
}

bool eng_can_planb(void) { return G.phase == PH_RESULT && G.planb; }
void eng_planb(void)
{
    if (!eng_can_planb()) return;
    int choice = G.planb_choice;
    G = SNAP;
    G.cur.tried |= 1 << choice;
    G.ch[G.hero].a[A_uses]++;
    G.stats.skills++;
    G.flags[S_plan_b_utilise] = G.day;
    jlog("J%d · « Attends, j'ai une meilleure idée. » %s change d'avis.", G.day, eng_name(G.hero));
    sfx("planb");
}

static void reactions_run(const event_t *ev, const choice_t *ch, const bind_t *bind, deltas_t *d, const char *origin, int ex1, int ex2)
{
    const balance_t *B = &bf_balance;
    bool used[NCHAR] = { 0 };
    if (ex1 >= 0) used[ex1] = true;
    if (ex2 >= 0) used[ex2] = true;
    used[G.hero] = true;
    static struct { int16_t r; int8_t who; int32_t w; } cands[NREACT * 2];
    int nc = 0;
    int8_t L[NCHAR]; int nl = eng_present_list(L);
    for (int ri = 0; ri < NREACT; ri++) {
        const reaction_t *r = &bf_reactions[ri];
        bool hit = false;
        for (int k = 0; k < r->non && !hit; k++) hit = in_list(ev->tags, ev->ntags, r->on[k]) || in_list(ch->tags, ch->ntags, r->on[k]);
        if (!hit) continue;
        if (G.reac_day[ri] && G.day - G.reac_day[ri] < r->cooldown) continue;
        int wn = worn(r->line.vslot);
        int size = r->line.vslot != NONE16 ? bf_vslot[r->line.vslot].n : 1;
        int8_t whoList[NCHAR]; int nw = 0;
        if (r->who >= 0) whoList[nw++] = r->who; else { memcpy(whoList, L, nl); nw = nl; }
        int8_t elig[NCHAR]; int ne = 0;
        char o[80]; snprintf(o, sizeof o, "reac:%s", r->key);
        for (int k = 0; k < nw; k++) {
            int who = whoList[k];
            if (who < 0 || used[who] || !eng_present(who)) continue;
            bind_t b = *bind; bind_set(&b, S_x, who);
            if (!test(r->cond, &b, o)) continue;
            elig[ne++] = who;
        }
        if (!ne) continue;
        int pk[NCHAR], np = 0;
        if (r->who >= 0) { for (int k = 0; k < ne; k++) pk[np++] = elig[k]; }
        else { char kk[160]; snprintf(kk, sizeof kk, "%s%s", origin, r->key); pk[np++] = elig[kroll(kk, ne)]; }
        for (int k = 0; k < np && nc < NREACT * 2; k++) {
            char kk[170]; snprintf(kk, sizeof kk, "%s%s%d", origin, r->key, pk[k]);
            cands[nc].r = ri; cands[nc].who = pk[k];
            cands[nc].w = r->prio * 1000 - (wn * 600) / size + (int32_t)kroll(kk, 1000);
            nc++;
        }
    }
    for (int a = 1; a < nc; a++) { typeof(cands[0]) v = cands[a]; int b = a - 1; while (b >= 0 && cands[b].w < v.w) { cands[b + 1] = cands[b]; b--; } cands[b + 1] = v; }
    int out = 0;
    for (int k = 0; k < nc; k++) {
        if (out >= B->max_reactions) break;
        int who = cands[k].who;
        if (used[who]) continue;
        used[who] = true;
        const reaction_t *r = &bf_reactions[cands[k].r];
        bind_t b = *bind; bind_set(&b, S_x, who);
        char o[80]; snprintf(o, sizeof o, "reac:%s", r->key);
        run(r->effects, &b, d, o);
        G.reac_day[cands[k].r] = G.day;
        if (out < 2) { reaction_out_t *ro = &last_result.reac[out]; ro->who = who; ro->expr = r->expr != NONE16 ? r->expr : S_neutre; variant(r->line, &b, ro->text, sizeof ro->text); last_result.nreac = out + 1; }
        else { char t[320]; variant(r->line, &b, t, sizeof t); }
        out++;
    }
}

static void finish(void);

void eng_continue_after_result(void)
{
    if (G.phase != PH_RESULT) return;
    G.planb = 0;
    if (G.forced_ending >= 0) { finish(); return; }
    while (G.nqueue) {
        qinst_t *inst = &G.queue[0];
        bind_t bind;
        if (eligible(inst->ev, &inst->bind, true, &bind)) { inst->bind = bind; break; }
        memmove(&G.queue[0], &G.queue[1], sizeof(qinst_t) * (G.nqueue - 1)); G.nqueue--;
    }
    if (G.nqueue) { G.phase = PH_EVENT; open_event(); }
    else G.phase = PH_FREE;
}

// ═════════════ Fin de journée, fins ═════════════
static bool check_ending(bool final)
{
    int found = G.forced_ending >= 0 ? G.forced_ending : -1;
    if (found < 0) {
        for (int e = 0; e < NEND; e++) {
            if (!final && !bf_endings[e].early) continue;
            char o[80]; snprintf(o, sizeof o, "fin:%s", bf_endings[e].id);
            bind_t b = { 0 };
            if (test(bf_endings[e].cond, &b, o)) { found = e; break; }
        }
    }
    if (found < 0) return false;
    G.forced_ending = found;
    finish();
    return true;
}

static void finish(void)
{
    int e = G.forced_ending;
    if (e < 0 || e >= NEND) e = bf_sym2end[S_survivants];
    int best = -1, bv = -99, worst = -1, wv = 99;
    for (int i = 0; i < NCHAR; i++) {
        if (is_extra(i) || i == G.hero) continue;
        int v = eng_get_rel(i, G.hero);
        if (v > bv) { bv = v; best = i; }
        if (v < wv) { wv = v; worst = i; }
    }
    bind_t eb = { 0 }; bind_set(&eb, S_ami, best); bind_set(&eb, S_rival, worst);
    ending_text_t *T = &ending_text; memset(T, 0, sizeof *T);
    for (int k = 0; k < bf_endings[e].ntext && k < 3; k++) eng_fmt(bf_endings[e].text[k], &eb, T->pages[T->npages++], sizeof T->pages[0]);
    int nepi = 0; char epi[520] = "";
    for (int k = 0; k < NEPI; k++) {
        if (nepi >= 3) break;
        if (!strcmp(bf_epilogues[k].key, "secrets_nombreux") && nepi >= 2) continue;
        char o[80]; snprintf(o, sizeof o, "epi:%s", bf_epilogues[k].key);
        if (test(bf_epilogues[k].cond, &eb, o)) {
            char t[400]; variant(bf_epilogues[k].text, &eb, t, sizeof t); nepi++;
            int L = strlen(epi); snprintf(epi + L, sizeof epi - L, "%s%s", L ? " " : "", t);
        }
    }
    if (nepi) snprintf(T->pages[T->npages++], sizeof T->pages[0], "%s", epi);
    eng_fmt(bf_endings[e].reason ? bf_endings[e].reason : "", &eb, T->reason, sizeof T->reason);
    jlog("FIN — %s", bf_endings[e].title);
    G.ending.id = e; G.ending.defeat = bf_endings[e].defeat;
    G.ending.best = best; G.ending.worst = worst; G.ending.best_v = bv; G.ending.worst_v = wv;
    G.phase = PH_ENDED;
    sfx(bf_endings[e].defeat ? "defeat" : "victory");
}

void eng_end_day(void)
{
    if (G.phase != PH_FREE && G.phase != PH_FREE_RESULT) return;
    if (check_ending(false)) return;
    if (G.day >= eng_len()) { check_ending(true); return; }
    G.day++;
    G.phase = PH_DAY_START;
}

// ═════════════ Élection ═════════════
static void run_election(const val_t *a, int n)
{
    int cands[8], nc = 0;
    for (int k = 0; k < n && nc < 8; k++) { int x = a[k].s >= 0 ? bf_sym2char[a[k].s] : a[k].n; if (x >= 0 && eng_present(x)) cands[nc++] = x; }
    if (!nc) return;
    int votes[8] = { 0 };
    int8_t L[NCHAR]; int nl = eng_present_list(L);
    for (int k = 0; k < nl; k++) {
        int v = L[k], bestk = 0, bs = -999;
        for (int c = 0; c < nc; c++) {
            int cc = cands[c];
            int sc = v == cc ? 6 : eng_get_rel(v, cc) * 2 + bf_chars[cc].stats[2];
            for (int m = 0; m < G.nmem; m++) if (G.mem[m].a == v && G.mem[m].b == cc && (G.mem[m].k == S_accusation || G.mem[m].k == S_trahison)) { sc -= 8; break; }
            if (cc == G.hero && G.counters[S_campagne]) sc += G.counters[S_campagne];
            if (sc > bs) { bs = sc; bestk = c; }
        }
        votes[bestk]++;
    }
    int win = 0; for (int c = 0; c < nc; c++) if (votes[c] > votes[win]) win = c;
    G.leader = cands[win];
    G.counters[S_votes_gagnant] = votes[win];
    G.counters[S_votes_total] = nl;
    jlog("Élection : %s l'emporte avec %d voix.", eng_name(cands[win]), votes[win]);
}

// ═════════════ Mémoire des parties récentes ═════════════
void eng_recent_summary(recent_game_t *out)
{
    out->narcs = G.narcs_on; memcpy(out->arcs, G.arcs_on, G.narcs_on);
    out->nev = 0;
    for (int e = 0; e < NEV; e++) if (G.seen[e] && !bf_events[e].fallback && !bf_events[e].scheduled_only) out->ev[out->nev++] = e;
}

// ═════════════ Compétences et actions libres (core/skills.js, core/actions.js) ═════════════
#include "engine_actions.inc"
