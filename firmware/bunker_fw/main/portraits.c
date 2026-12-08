// Port de PortraitBank (ui/gfx.js) : base 4 bpp + patch de l'expression, palette RGB565 par personnage.
#include <string.h>
#include "gfx.h"
#include "portraits.h"
#include "generated/bf_portraits.h"

#define S BF_PORTRAIT_SIZE

int portrait_size(void) { return S; }

int portrait_find(const char *id)
{
    for (int i = 0; i < BF_PORTRAIT_COUNT; i++) if (!strcmp(bf_portraits[i].id, id)) return i;
    return -1;
}

int expr_index(const char *e)
{
    static const char *const names[][2] = {
        {"neutre", "neutral"}, {"heureux", "happy"}, {"hilare", "laugh"}, {"surpris", "surprise"},
        {"mefiant", "suspicious"}, {"furieux", "angry"}, {"triste", "sad"}, {"panique", "panic"},
    };
    static const struct { const char *a; int e; } alias[] = {
        {"rire", EX_HILARE}, {"colere", EX_FURIEUX}, {"suspicieux", EX_MEFIANT}, {"méfiant", EX_MEFIANT}, {"paniqué", EX_PANIQUE},
        {"fatigue", EX_TRISTE}, {"peur", EX_PANIQUE}, {"content", EX_HEUREUX}, {"choque", EX_SURPRIS},
    };
    if (!e || !*e) return EX_NEUTRE;
    for (int i = 0; i < EX_COUNT; i++) if (!strcmp(e, names[i][0]) || !strcmp(e, names[i][1])) return i;
    for (unsigned i = 0; i < sizeof alias / sizeof alias[0]; i++) if (!strcmp(e, alias[i].a)) return alias[i].e;
    return -1;
}

// Petit cache des dernières frames décodées (index de palette, 1 octet par pixel)
#define CACHE_N 6
static struct { int16_t p, e; uint32_t use; uint8_t idx[S * S]; } cache[CACHE_N];
static uint32_t use_clock;

static const uint8_t *frame_idx(int p, int e)
{
    int free_slot = 0;
    for (int i = 0; i < CACHE_N; i++) {
        if (cache[i].use && cache[i].p == p && cache[i].e == e) { cache[i].use = ++use_clock; return cache[i].idx; }
        if (cache[i].use < cache[free_slot].use) free_slot = i;
    }
    uint8_t *idx = cache[free_slot].idx;
    const bf_portrait_t *c = &bf_portraits[p];
    for (int i = 0; i < S * S; i++) idx[i] = (i & 1) ? (c->base[i >> 1] & 15) : (c->base[i >> 1] >> 4);
    const bf_patch_t *pt = &c->frames[e];
    if (!pt->w) pt = &c->frames[EX_NEUTRE];
    for (int q = 0; q < pt->w * pt->h; q++)
        idx[(pt->y + q / pt->w) * S + pt->x + (q % pt->w)] = (q & 1) ? (pt->data[q >> 1] & 15) : (pt->data[q >> 1] >> 4);
    cache[free_slot].p = p; cache[free_slot].e = e; cache[free_slot].use = ++use_clock;
    return idx;
}

void portrait_draw(int p, int expr, int x, int y, int scale, bool dim, bool talk)
{
    int sz = scale > 0 ? S * scale : S / 2;
    if (p < 0 || p >= BF_PORTRAIT_COUNT) {
        fill(x, y, sz, sz, C_STEEL2);
        text_c("?", x + (sz >> 1), y + (sz >> 1) - 5, C_WHITE, 1, -1);
        return;
    }
    if (expr < 0) expr = EX_NEUTRE;
    // bouche qui parle : pas de frame dédiée sur les planches → alternance neutre ↔ heureux (comme le web)
    if (talk) { if (expr == EX_NEUTRE) expr = EX_HEUREUX; else if (expr == EX_HEUREUX) expr = EX_NEUTRE; }
    const uint8_t *idx = frame_idx(p, expr);
    const uint16_t *pal = bf_portraits[p].pal;
    if (scale >= 1) {
        for (int j = 0; j < S; j++) for (int i = 0; i < S; i++) {
            uint16_t c = pal[idx[j * S + i]];
            if (scale == 1) pset(x + i, y + j, c); else fill(x + i * scale, y + j * scale, scale, scale, c);
        }
    } else {
        const int step = 2, n = S / step;
        for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) pset(x + i, y + j, pal[idx[(j * step + (step >> 1)) * S + i * step + (step >> 1)]]);
    }
    if (dim) dither(x, y, sz, sz, C_BLACK, 0);
}
