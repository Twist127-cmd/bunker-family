// Framebuffer 240×280 RGB565 + primitives — port de ui/gfx.js et ui/font.js (mêmes règles, mêmes couleurs).
#pragma once
#include <stdint.h>
#include <stdbool.h>

#define W 240
#define H 280
#define LINE 11

#define RGB565(r, g, b) ((uint16_t)((((r) & 0xF8) << 8) | (((g) & 0xFC) << 3) | ((b) >> 3)))
#define HEXC(h) RGB565(((h) >> 16) & 255, ((h) >> 8) & 255, (h) & 255)

// Palette UI (identique à COL dans ui/gfx.js)
enum {
    C_BLACK = HEXC(0x0b0a0a), C_INK = HEXC(0x1a1210), C_STEEL0 = HEXC(0x1d2124), C_STEEL1 = HEXC(0x2c3236), C_STEEL2 = HEXC(0x454d52), C_STEEL3 = HEXC(0x6b7479),
    C_KAKI0 = HEXC(0x232a1c), C_KAKI1 = HEXC(0x39432c), C_KAKI2 = HEXC(0x58653f), C_RUST0 = HEXC(0x3a1f14), C_RUST1 = HEXC(0x6b3420), C_RUST2 = HEXC(0x9a5130),
    C_BRICK0 = HEXC(0x2a1a14), C_BRICK1 = HEXC(0x4a2c20), C_BRICK2 = HEXC(0x5e3826), C_MORTAR = HEXC(0x1c1310),
    C_ORANGE = HEXC(0xff9a1f), C_AMBER = HEXC(0xffc94a), C_YELLOW = HEXC(0xffe17a), C_SEPIA = HEXC(0xe8cf9a), C_PAPER = HEXC(0xf1e2bd), C_PAPER2 = HEXC(0xd9c495),
    C_PHOS = HEXC(0x7dff7a), C_PHOS2 = HEXC(0x2f8f3a), C_RED = HEXC(0xe2342b), C_RED2 = HEXC(0x7d1712), C_WHITE = HEXC(0xf6f0e2), C_GREY = HEXC(0x9a9890), C_BLUE = HEXC(0x5ab4ff),
    C_FRAME = HEXC(0xc08a3e), C_FRAME2 = HEXC(0x7a5222), C_FRAMEHI = HEXC(0xf0c070),
};

extern uint16_t *fb;   // W×H, RGB565 natif (octets non inversés ; l'inversion se fait à l'envoi au LCD)

void gfx_init(void);
void set_clip(int x, int y, int w, int h);
void no_clip(void);
void clear(uint16_t c);
void pset(int x, int y, uint16_t c);
void fill(int x, int y, int w, int h, uint16_t c);
void rect(int x, int y, int w, int h, uint16_t c);
void dither(int x, int y, int w, int h, uint16_t c, int phase);
int text(const char *s, int x, int y, uint16_t c, int scale, int shadow);   // shadow < 0 : sans ombre
void text_outline(const char *s, int x, int y, uint16_t c, uint16_t oc, int scale);
void text_c(const char *s, int cx, int y, uint16_t c, int scale, int shadow);
void text_r(const char *s, int rx, int y, uint16_t c, int scale);
int measure(const char *s, int scale);
int measure_n(const char *s, int nbytes, int scale);
void panel(int x, int y, int w, int h, uint16_t bg, bool rivets);
void card(int x, int y, int w, int h);
void plate(const char *s, int cx, int y, int w);
void bar(int x, int y, int w, int h, int v, int max, uint16_t c, uint16_t bg);

// Retour à la ligne par mots (respecte \n, coupe les mots trop longs) — même algorithme que wrap() de ui/font.js.
#define WRAP_LEN 160
#define WRAP_MAX 40
int wrap(const char *s, int max_w, char out[][WRAP_LEN], int max_lines);

// Style du texte de LECTURE et des MENUS (réglage « Taille du texte ») :
// s2 = échelle en demi-pixels (2 = ×1, 3 = ×1,5), gras = trait épaissi d'1 pixel, line = interligne
typedef struct { uint8_t s2, bold, line; } rstyle_t;
extern rstyle_t RS;
void rstyle_set(int size);                 // 0 normale, 1 grande (gras), 2 très grande (×1,5 gras)
int rglyph_h(void);                        // hauteur d'un caractère dans le style courant
int rtext(const char *s, int x, int y, uint16_t c);
int rmeasure_n(const char *s, int nbytes);
int rwrap(const char *s, int max_w, char out[][WRAP_LEN], int max_lines);
