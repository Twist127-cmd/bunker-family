// Portraits 56×56 4 bpp + patchs d'expression — port de PortraitBank (ui/gfx.js).
#pragma once
#include <stdbool.h>

// Expressions (même ordre que core/expressions.js et que les planches)
enum { EX_NEUTRE, EX_HEUREUX, EX_HILARE, EX_SURPRIS, EX_MEFIANT, EX_FURIEUX, EX_TRISTE, EX_PANIQUE, EX_COUNT };

int portrait_size(void);
int portrait_find(const char *id);           // index dans bf_portraits[] ou -1
int expr_index(const char *name);            // nom FR/EN (+ alias) → EX_*, -1 si inconnu
// scale : 1, 2… (entier) ou -2 pour une demi-taille (28 px, comme scale 0.5 sur le web)
void portrait_draw(int pidx, int expr, int x, int y, int scale, bool dim, bool talk);
