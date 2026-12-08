// Port de ui/gfx.js (Framebuffer) et ui/font.js (police BF5, measure, wrap).
#include <string.h>
#include "esp_heap_caps.h"
#include "gfx.h"
#include "generated/bf_font.h"

uint16_t *fb;
static int clip_x0, clip_y0, clip_x1 = W, clip_y1 = H;

void gfx_init(void)
{
    fb = heap_caps_malloc(W * H * 2, MALLOC_CAP_INTERNAL | MALLOC_CAP_8BIT);
}

static inline int imax(int a, int b) { return a > b ? a : b; }
static inline int imin(int a, int b) { return a < b ? a : b; }

void set_clip(int x, int y, int w, int h) { clip_x0 = imax(0, x); clip_y0 = imax(0, y); clip_x1 = imin(W, x + w); clip_y1 = imin(H, y + h); }
void no_clip(void) { clip_x0 = 0; clip_y0 = 0; clip_x1 = W; clip_y1 = H; }
void clear(uint16_t c) { for (int i = 0; i < W * H; i++) fb[i] = c; }

void pset(int x, int y, uint16_t c)
{
    if (x >= clip_x0 && y >= clip_y0 && x < clip_x1 && y < clip_y1) fb[y * W + x] = c;
}

void fill(int x, int y, int w, int h, uint16_t c)
{
    int x0 = imax(clip_x0, x), y0 = imax(clip_y0, y), x1 = imin(clip_x1, x + w), y1 = imin(clip_y1, y + h);
    for (int j = y0; j < y1; j++) {
        uint16_t *p = fb + j * W;
        for (int i = x0; i < x1; i++) p[i] = c;
    }
}

void rect(int x, int y, int w, int h, uint16_t c)
{
    fill(x, y, w, 1, c); fill(x, y + h - 1, w, 1, c); fill(x, y, 1, h, c); fill(x + w - 1, y, 1, h, c);
}

// tramage 50 % (assombrir sans alpha)
void dither(int x, int y, int w, int h, uint16_t c, int phase)
{
    for (int j = y; j < y + h; j++) for (int i = x; i < x + w; i++) if (((i + j + phase) & 1) == 0) pset(i, j, c);
}

// ───── Police ─────
static int16_t glyph_lo[0x180];   // index de glyphe pour les codes < 0x180 (-1 = absent)
static int glyph_q = -1;          // '?' (repli)
static bool glyph_ready;

static void glyph_init(void)
{
    for (int i = 0; i < 0x180; i++) glyph_lo[i] = -1;
    for (int i = 0; i < BF_GLYPH_COUNT; i++) {
        if (bf_glyphs[i].code < 0x180) glyph_lo[bf_glyphs[i].code] = i;
        if (bf_glyphs[i].code == '?') glyph_q = i;
    }
    glyph_ready = true;
}

static const bf_glyph_t *glyph(uint32_t cp)
{
    if (!glyph_ready) glyph_init();
    if (cp < 0x180) { if (glyph_lo[cp] >= 0) return &bf_glyphs[glyph_lo[cp]]; }
    else for (int i = 0; i < BF_GLYPH_COUNT; i++) if (bf_glyphs[i].code == cp) return &bf_glyphs[i];
    return &bf_glyphs[glyph_q];
}

// décode un caractère UTF-8 ; renvoie le nombre d'octets lus
static int utf8(const char *s, uint32_t *cp)
{
    const uint8_t *p = (const uint8_t *)s;
    if (p[0] < 0x80) { *cp = p[0]; return 1; }
    if ((p[0] & 0xE0) == 0xC0 && p[1]) { *cp = ((p[0] & 0x1F) << 6) | (p[1] & 0x3F); return 2; }
    if ((p[0] & 0xF0) == 0xE0 && p[1] && p[2]) { *cp = ((p[0] & 0x0F) << 12) | ((p[1] & 0x3F) << 6) | (p[2] & 0x3F); return 3; }
    if ((p[0] & 0xF8) == 0xF0 && p[1] && p[2] && p[3]) { *cp = ((p[0] & 0x07) << 18) | ((p[1] & 0x3F) << 12) | ((p[2] & 0x3F) << 6) | (p[3] & 0x3F); return 4; }
    *cp = '?'; return 1;
}

int text(const char *s, int x, int y, uint16_t c, int scale, int shadow)
{
    int cx = x;
    while (*s) {
        uint32_t cp; s += utf8(s, &cp);
        const bf_glyph_t *g = glyph(cp);
        for (int k = 0; k < g->n; k++) {
            int px = cx + g->px[2 * k] * scale, py = y + g->px[2 * k + 1] * scale;
            if (shadow >= 0) { if (scale == 1) pset(px + 1, py + 1, (uint16_t)shadow); else fill(px + scale, py + scale, scale, scale, (uint16_t)shadow); }
            if (scale == 1) pset(px, py, c); else fill(px, py, scale, scale, c);
        }
        cx += (g->w + 1) * scale;
    }
    return cx;
}

void text_outline(const char *s, int x, int y, uint16_t c, uint16_t oc, int scale)
{
    static const int8_t d[8][2] = { {-1,0},{1,0},{0,-1},{0,1},{-1,-1},{1,1},{1,-1},{-1,1} };
    for (int i = 0; i < 8; i++) text(s, x + d[i][0], y + d[i][1], oc, scale, -1);
    text(s, x, y, c, scale, -1);
}

int measure_n(const char *s, int nbytes, int scale)
{
    int w = 0;
    const char *e = s + nbytes;
    while (s < e && *s) { uint32_t cp; s += utf8(s, &cp); w += (glyph(cp)->w + 1) * scale; }
    return w ? w - scale : 0;
}
int measure(const char *s, int scale) { return measure_n(s, (int)strlen(s), scale); }

void text_c(const char *s, int cx, int y, uint16_t c, int scale, int shadow) { text(s, cx - (measure(s, scale) >> 1), y, c, scale, shadow); }
void text_r(const char *s, int rx, int y, uint16_t c, int scale) { text(s, rx - measure(s, scale), y, c, scale, -1); }

// ───── Éléments d'interface (cadre industriel, carte bronze, plaque, barre) ─────
void panel(int x, int y, int w, int h, uint16_t bg, bool rivets)
{
    fill(x, y, w, h, bg);
    rect(x, y, w, h, C_INK);
    fill(x + 1, y + 1, w - 2, 1, C_STEEL3);
    fill(x + 1, y + 1, 1, h - 2, C_STEEL2);
    fill(x + 1, y + h - 2, w - 2, 1, C_STEEL0);
    if (rivets && w > 20 && h > 12) {
        const int r[4][2] = { {x + 3, y + 3}, {x + w - 4, y + 3}, {x + 3, y + h - 4}, {x + w - 4, y + h - 4} };
        for (int i = 0; i < 4; i++) { pset(r[i][0], r[i][1], C_STEEL3); pset(r[i][0] + 1, r[i][1] + 1, C_INK); }
    }
}

void card(int x, int y, int w, int h)
{
    rect(x, y, w, h, C_INK);
    rect(x + 1, y + 1, w - 2, h - 2, C_FRAME);
    rect(x + 2, y + 2, w - 4, h - 4, C_FRAME2);
    fill(x + 1, y + 1, w - 2, 1, C_FRAMEHI);
}

void plate(const char *s, int cx, int y, int w)
{
    int x = cx - (w >> 1);
    fill(x, y, w, 11, C_PAPER);
    rect(x, y, w, 11, C_INK);
    fill(x + 1, y + 9, w - 2, 1, C_PAPER2);
    text_c(s, cx, y + 1, C_INK, 1, -1);
}

void bar(int x, int y, int w, int h, int v, int max, uint16_t c, uint16_t bg)
{
    fill(x, y, w, h, bg);
    if (v < 0) v = 0;
    if (v > max) v = max;
    int f = (w * v * 2 + max) / (2 * max);   // arrondi (Math.round)
    fill(x, y, f, h, c);
    if (h > 2) fill(x, y, f, 1, C_WHITE & c);
}

// ───── Texte de lecture (taille réglable) ─────
rstyle_t RS = { 2, 1, 12 };
void rstyle_set(int size)
{
    if (size == 0) RS = (rstyle_t){ 2, 0, 11 };
    else if (size == 2) RS = (rstyle_t){ 3, 1, 17 };
    else RS = (rstyle_t){ 2, 1, 12 };
}
int rglyph_h(void) { return 10 * RS.s2 / 2; }
// avance d'un caractère en demi-pixels
static int adv2(const bf_glyph_t *g) { return (g->w + 1 + RS.bold) * RS.s2; }
int rtext(const char *s, int x, int y, uint16_t c)
{
    int cx2 = x * 2;                                   // position en demi-pixels (échelle 1,5 sans dérive)
    while (*s) {
        uint32_t cp; s += utf8(s, &cp);
        const bf_glyph_t *g = glyph(cp);
        int gx = cx2 / 2;
        for (int k = 0; k < g->n; k++) {
            int px = g->px[2 * k], py = g->px[2 * k + 1];
            int x0 = gx + px * RS.s2 / 2, x1 = gx + (px + 1) * RS.s2 / 2;
            int y0 = y + py * RS.s2 / 2, y1 = y + (py + 1) * RS.s2 / 2;
            fill(x0, y0, x1 - x0 + RS.bold, y1 - y0, c);
        }
        cx2 += adv2(g);
    }
    return cx2 / 2;
}
int rmeasure_n(const char *s, int nbytes)
{
    int w2 = 0, last = 0; const char *e = s + nbytes;
    while (s < e && *s) { uint32_t cp; s += utf8(s, &cp); last = adv2(glyph(cp)); w2 += last; }
    return w2 ? (w2 - RS.s2) / 2 : 0;
}

// ───── wrap : retour à la ligne par mots ─────
static int (*wrap_measure)(const char *, int) = NULL;
static int m1(const char *s, int n) { return measure_n(s, n, 1); }
static void push_line(char out[][WRAP_LEN], int *n, int max_lines, const char *s, int len)
{
    if (*n >= max_lines) return;
    if (len >= WRAP_LEN) len = WRAP_LEN - 1;
    memcpy(out[*n], s, len); out[*n][len] = 0;
    (*n)++;
}

static int wrap_impl(const char *s, int max_w, char out[][WRAP_LEN], int max_lines)
{
    int n = 0;
    char line[WRAP_LEN * 2];
    while (1) {
        const char *pe = strchr(s, '\n');
        int plen = pe ? (int)(pe - s) : (int)strlen(s);
        int ll = 0;                          // longueur de la ligne en cours (octets)
        const char *w = s, *end = s + plen;
        while (w <= end) {
            const char *we = w;
            while (we < end && *we != ' ') we++;
            int wl = (int)(we - w);
            // candidat = ligne + ' ' + mot
            char cand[WRAP_LEN * 2]; int cl = 0;
            if (ll) { memcpy(cand, line, ll); cand[ll] = ' '; cl = ll + 1; }
            if (cl + wl < (int)sizeof cand) { memcpy(cand + cl, w, wl); cl += wl; }
            if (wrap_measure(cand, cl) <= max_w) { memcpy(line, cand, cl); ll = cl; }
            else {
                if (ll) push_line(out, &n, max_lines, line, ll);
                if (wrap_measure(w, wl) <= max_w) { memcpy(line, w, wl); ll = wl; }
                else {
                    // mot trop long : découpe caractère par caractère
                    int chunk = 0; const char *c = w; ll = 0;
                    while (c < we) {
                        uint32_t cp; int k = utf8(c, &cp);
                        if (wrap_measure(c - chunk, chunk + k) > max_w) { push_line(out, &n, max_lines, c - chunk, chunk); chunk = 0; }
                        chunk += k; c += k;
                    }
                    memcpy(line, we - chunk, chunk); ll = chunk;
                }
            }
            if (we >= end) break;
            w = we + 1;
        }
        push_line(out, &n, max_lines, line, ll);
        if (!pe) break;
        s = pe + 1;
    }
    return n;
}

int wrap(const char *s, int max_w, char out[][WRAP_LEN], int max_lines) { wrap_measure = m1; return wrap_impl(s, max_w, out, max_lines); }
int rwrap(const char *s, int max_w, char out[][WRAP_LEN], int max_lines) { wrap_measure = rmeasure_n; return wrap_impl(s, max_w, out, max_lines); }
