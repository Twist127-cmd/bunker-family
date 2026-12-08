// Port fidèle de ui/backgrounds.js (mêmes formes, mêmes couleurs, mêmes animations en fonction de t en ms).
#include <string.h>
#include <math.h>
#include "gfx.h"
#include "backgrounds.h"

static inline int imax(int a, int b) { return a > b ? a : b; }
static inline int imin(int a, int b) { return a < b ? a : b; }

static void bricks(int x, int y, int w, int h, uint16_t c0, uint16_t c1, uint16_t m)
{
    fill(x, y, w, h, m);
    for (int row = 0; row * 7 < h; row++) {
        int off = (row & 1) ? 8 : 0;
        for (int bx = -16 + off; bx < w; bx += 16) {
            int X = x + bx + 1, Y = y + row * 7 + 1;
            uint16_t shade = (((bx * 7 + row * 13) & 3) == 0) ? c0 : c1;
            fill(imax(x, X), Y, imin(14, x + w - imax(x, X)) - (X < x ? x - X : 0), imin(5, y + h - Y), shade);
        }
    }
}
static void bricks_d(int x, int y, int w, int h) { bricks(x, y, w, h, C_BRICK1, C_BRICK2, C_MORTAR); }

static void pipe(int x, int y, int len, int vertical, uint16_t c, uint16_t hi)
{
    if (vertical) { fill(x, y, 6, len, c); fill(x + 1, y, 1, len, hi); fill(x - 1, y + 4, 8, 3, C_STEEL2); }
    else { fill(x, y, len, 6, c); fill(x, y + 1, len, 1, hi); fill(x + 4, y - 1, 3, 8, C_STEEL2); }
}

static void lamp(int x, int y, uint32_t t, int on)
{
    int flick = on && ((t >> 7) % 23 != 0);
    fill(x - 4, y, 9, 2, C_STEEL2);
    fill(x - 3, y + 2, 7, 6, flick ? C_AMBER : C_RUST1);
    fill(x - 2, y + 3, 5, 4, flick ? C_YELLOW : C_RUST2);
    fill(x - 3, y + 4, 7, 1, C_INK); fill(x, y + 2, 1, 6, C_INK);
    if (flick) dither(x - 10, y + 8, 21, 10, C_AMBER, (int)(t >> 9));
}

static void hazard(int x, int y, int w)
{
    for (int i = 0; i < w; i++) for (int j = 0; j < 4; j++) pset(x + i, y + j, (((i + j) >> 2) & 1) ? C_AMBER : C_INK);
}

static void floor_(int x, int y, int w, int h)
{
    fill(x, y, w, h, C_STEEL1);
    for (int i = 0; i < w; i += 12) fill(x + i, y, 1, h, C_STEEL0);
    fill(x, y, w, 1, C_STEEL3);
}

static void shelf(int x, int y, int w, int items)
{
    fill(x, y, w, 2, C_RUST2); fill(x, y + 2, w, 1, C_RUST0);
    for (int i = 0; i < items; i++) {
        int cx = x + 2 + i * 7; fill(cx, y - 7, 5, 7, (i % 3) ? C_STEEL3 : C_ORANGE); fill(cx, y - 5, 5, 2, C_PAPER);
    }
}

static void bg_commune(int x, int y, int w, int h, uint32_t t)
{
    bricks_d(x, y, w, h - 14);
    floor_(x, y + h - 14, w, 14);
    pipe(x, y + 6, w, 0, C_RED2, C_RED);
    lamp(x + w - 40, y + 14, t, 1);
    fill(x + w - 90, y + h - 30, 70, 4, C_RUST2); fill(x + w - 86, y + h - 26, 3, 12, C_RUST0); fill(x + w - 27, y + h - 26, 3, 12, C_RUST0);
    fill(x + w - 60, y + h - 36, 8, 6, C_PAPER);
    fill(x + w - 110, y + 20, 18, 22, C_PAPER2); rect(x + w - 110, y + 20, 18, 22, C_INK); fill(x + w - 105, y + 26, 8, 8, C_RUST1);
}

static void bg_generateur(int x, int y, int w, int h, uint32_t t)
{
    bricks(x, y, w, h - 14, C_KAKI1, C_KAKI2, C_KAKI0);
    floor_(x, y + h - 14, w, 14);
    int gx = x + w - 96, gy = y + h - 64;
    panel(gx, gy, 80, 50, C_KAKI1, true);
    for (int i = 0; i < 3; i++) {
        fill(gx + 8 + i * 22, gy + 10, 14, 14, C_INK); fill(gx + 10 + i * 22, gy + 12, 10, 10, C_STEEL0);
        fill(gx + 15 + i * 22, gy + 13, 1, 8 - (int)(((t >> 8) + i) % 6), C_PHOS);
    }
    fill(gx + 8, gy + 32, 64, 4, C_STEEL0);
    int on = (t >> 6) & 1;
    fill(gx + 70, gy + 4, 4, 4, on ? C_RED : C_RED2);
    pipe(gx + 30, y, gy - y, 1, C_RED2, C_RED);
    hazard(x, y + h - 18, w);
    lamp(x + 30, y + 10, t, 1);
}

static void bg_reserve(int x, int y, int w, int h, uint32_t t)
{
    bricks_d(x, y, w, h - 12);
    floor_(x, y + h - 12, w, 12);
    for (int r = 0; r < 3; r++) shelf(x + w - 120, y + 30 + r * 24, 110, 15);
    lamp(x + 30, y + 8, t, 1);
}

static void bg_dortoir(int x, int y, int w, int h, uint32_t t)
{
    bricks(x, y, w, h - 12, C_RUST0, C_RUST1, C_MORTAR);
    floor_(x, y + h - 12, w, 12);
    for (int b = 0; b < 2; b++) {
        int bx = x + w - 150 + b * 70, by = y + h - 40;
        fill(bx, by, 60, 6, C_PAPER2); fill(bx, by + 6, 60, 3, C_STEEL2); fill(bx + 2, by - 4, 14, 5, C_WHITE);
        fill(bx, by - 30, 60, 6, C_PAPER2); fill(bx, by - 24, 60, 2, C_STEEL2); fill(bx, by - 30, 2, 40, C_STEEL3); fill(bx + 58, by - 30, 2, 40, C_STEEL3);
    }
    lamp(x + 24, y + 10, t, 1);
}

static void bg_sas(int x, int y, int w, int h, uint32_t t)
{
    bricks(x, y, w, h - 12, C_STEEL1, C_STEEL2, C_STEEL0);
    floor_(x, y + h - 12, w, 12);
    int dx = x + w - 90, dy = y + 8;
    panel(dx, dy, 70, h - 22, C_STEEL2, true);
    fill(dx + 30, dy + 30, 10, 10, C_INK); fill(dx + 33, dy + 33, 4, 4, C_AMBER);
    for (int i = 0; i < 4; i++) fill(dx + 4, dy + 10 + i * 18, 62, 2, C_STEEL0);
    hazard(dx, dy - 4, 70);
    if ((t >> 8) & 1) fill(dx + 60, dy + 6, 4, 4, C_RED);
}

static void bg_radio(int x, int y, int w, int h, uint32_t t)
{
    bricks(x, y, w, h - 12, C_KAKI0, C_KAKI1, C_MORTAR);
    floor_(x, y + h - 12, w, 12);
    int rx = x + w - 110, ry = y + h - 56;
    fill(rx - 6, ry + 34, 104, 6, C_RUST2);
    panel(rx, ry, 92, 34, C_RUST1, true);
    fill(rx + 6, ry + 6, 40, 16, C_INK);
    for (int i = 0; i < 38; i++) pset(rx + 7 + i, ry + 14 + (int)floorf(0.5f + sinf(i * 0.6f + t / 120.0f) * (float)((t >> 9) % 3 + 1)), C_PHOS);
    fill(rx + 56, ry + 8, 10, 10, C_STEEL3); fill(rx + 72, ry + 8, 10, 10, C_STEEL3);
    fill(rx + 80, ry - 30, 2, 30, C_STEEL3);
    lamp(x + 30, y + 8, t, 1);
}

static void bg_cuisine(int x, int y, int w, int h, uint32_t t)
{
    bricks_d(x, y, w, h - 12);
    floor_(x, y + h - 12, w, 12);
    int kx = x + w - 120;
    fill(kx, y + h - 40, 110, 28, C_STEEL2); fill(kx, y + h - 40, 110, 2, C_STEEL3);
    fill(kx + 20, y + h - 52, 22, 12, C_STEEL3); fill(kx + 18, y + h - 52, 26, 2, C_INK);
    for (int i = 0; i < 3; i++) pset(kx + 26 + i * 5, y + h - 56 - (int)(((t >> 7) + i * 3) % 6), C_WHITE);
    for (int i = 0; i < 4; i++) fill(kx + 60 + i * 12, y + 22, 8, 10, C_STEEL3);
    lamp(x + 30, y + 8, t, 1);
}

static void bg_couloir(int x, int y, int w, int h, uint32_t t)
{
    bricks(x, y, w, h - 12, C_BRICK0, C_BRICK1, C_MORTAR);
    floor_(x, y + h - 12, w, 12);
    pipe(x, y + 4, w, 0, C_RED2, C_RED); pipe(x, y + 14, w, 0, C_STEEL2, C_STEEL3);
    for (int i = 0; i < 3; i++) lamp(x + 40 + i * 80, y + 24, t + i * 333, 1);
}

static void bg_piece(int x, int y, int w, int h, uint32_t t)
{
    bricks(x, y, w, h - 12, C_BRICK0, C_RUST0, C_BLACK);
    floor_(x, y + h - 12, w, 12);
    int dx = x + w - 80, dy = y + 14;
    fill(dx, dy, 56, h - 26, C_RUST1); rect(dx, dy, 56, h - 26, C_INK);
    fill(dx + 40, dy + 34, 8, 12, C_AMBER); fill(dx + 42, dy + 38, 4, 6, C_INK);
    text("P.I.", dx + 16, dy + 8, C_PAPER2, 1, -1);
    dither(x, y, w, h - 12, C_BLACK, 0);
}

static void bg_dehors(int x, int y, int w, int h, uint32_t t)
{
    fill(x, y, w, h, C_RUST0);
    for (int j = 0; j < h; j += 3) dither(x, y + j, w, 1, C_RUST1, j);
    fill(x, y + h - 26, w, 26, C_INK);
    for (int i = 0; i < w; i += 22) { int bh = 12 + ((i * 37) % 30); fill(x + i, y + h - 26 - bh, 16, bh, C_STEEL0); }
    int sx = x + w - 50; fill(sx, y + 14, 16, 16, C_ORANGE); dither(sx - 6, y + 8, 28, 28, C_AMBER, (int)(t >> 9));
}

static void bg_toit(int x, int y, int w, int h, uint32_t t)
{
    bg_dehors(x, y, w, h, t);
    fill(x, y + h - 14, w, 14, C_STEEL1); hazard(x, y + h - 16, w);
    if ((t >> 8) & 1) { fill(x + w - 70, y + h - 22, 4, 4, C_WHITE); pset(x + w - 72, y + h - 24, C_WHITE); }
}

void draw_background(const char *name, int x, int y, int w, int h, uint32_t t)
{
    static const struct { const char *n; void (*f)(int, int, int, int, uint32_t); } BG[] = {
        {"commune", bg_commune}, {"generateur", bg_generateur}, {"reserve", bg_reserve}, {"dortoir", bg_dortoir},
        {"sas", bg_sas}, {"radio", bg_radio}, {"cuisine", bg_cuisine}, {"couloir", bg_couloir},
        {"piece", bg_piece}, {"dehors", bg_dehors}, {"toit", bg_toit},
    };
    void (*f)(int, int, int, int, uint32_t) = bg_commune;
    if (name) for (unsigned i = 0; i < sizeof BG / sizeof BG[0]; i++) if (!strcmp(name, BG[i].n)) { f = BG[i].f; break; }
    set_clip(x, y, w, h);
    f(x, y, w, h, t);
    no_clip();
}
