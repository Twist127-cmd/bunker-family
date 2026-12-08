// Décors du bunker dessinés en primitives — port de ui/backgrounds.js.
#pragma once
#include <stdint.h>
// name : commune, generateur, reserve, dortoir, sas, radio, cuisine, couloir, piece, dehors, toit (défaut : commune)
void draw_background(const char *name, int x, int y, int w, int h, uint32_t t);
