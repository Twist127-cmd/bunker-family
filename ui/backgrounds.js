// Décors 2D du bunker, dessinés en primitives (aucun bitmap : ~0 octet de Flash).
// Style aligné sur la planche de référence : briques, tuyaux rouges, lampes grillagées, bandes de danger.
import { COL } from './gfx.js';

function bricks(fb, x, y, w, h, c0 = COL.brick1, c1 = COL.brick2, m = COL.mortar) {
  fb.fill(x, y, w, h, m);
  for (let row = 0; row * 7 < h; row++) {
    const off = row & 1 ? 8 : 0;
    for (let bx = -16 + off; bx < w; bx += 16) {
      const X = x + bx + 1, Y = y + row * 7 + 1;
      const shade = ((bx * 7 + row * 13) & 3) === 0 ? c0 : c1;
      fb.fill(Math.max(x, X), Y, Math.min(14, x + w - Math.max(x, X)) - (X < x ? x - X : 0), Math.min(5, y + h - Y), shade);
    }
  }
}
function pipe(fb, x, y, len, vertical, c = COL.red2, hi = COL.red) {
  if (vertical) { fb.fill(x, y, 6, len, c); fb.fill(x + 1, y, 1, len, hi); fb.fill(x - 1, y + 4, 8, 3, COL.steel2); }
  else { fb.fill(x, y, len, 6, c); fb.fill(x, y + 1, len, 1, hi); fb.fill(x + 4, y - 1, 3, 8, COL.steel2); }
}
function lamp(fb, x, y, t, on = true) {
  const flick = on && ((t >> 7) % 23 !== 0);
  fb.fill(x - 4, y, 9, 2, COL.steel2);
  fb.fill(x - 3, y + 2, 7, 6, flick ? COL.amber : COL.rust1);
  fb.fill(x - 2, y + 3, 5, 4, flick ? COL.yellow : COL.rust2);
  fb.fill(x - 3, y + 4, 7, 1, COL.ink); fb.fill(x, y + 2, 1, 6, COL.ink);
  if (flick) fb.dither(x - 10, y + 8, 21, 10, COL.amber, t >> 9);
}
function hazard(fb, x, y, w) {
  for (let i = 0; i < w; i++) for (let j = 0; j < 4; j++) fb.pset(x + i, y + j, ((i + j) >> 2) & 1 ? COL.amber : COL.ink);
}
function floor(fb, x, y, w, h) {
  fb.fill(x, y, w, h, COL.steel1);
  for (let i = 0; i < w; i += 12) fb.fill(x + i, y, 1, h, COL.steel0);
  fb.fill(x, y, w, 1, COL.steel3);
}
function shelf(fb, x, y, w, items, t) {
  fb.fill(x, y, w, 2, COL.rust2); fb.fill(x, y + 2, w, 1, COL.rust0);
  for (let i = 0; i < items; i++) {
    const cx = x + 2 + i * 7; fb.fill(cx, y - 7, 5, 7, i % 3 ? COL.steel3 : COL.orange); fb.fill(cx, y - 5, 5, 2, COL.paper);
  }
}

export const BACKGROUNDS = {
  commune(fb, x, y, w, h, t) {
    bricks(fb, x, y, w, h - 14);
    floor(fb, x, y + h - 14, w, 14);
    pipe(fb, x, y + 6, w, false);
    lamp(fb, x + w - 40, y + 14, t);
    // table et chaises
    fb.fill(x + w - 90, y + h - 30, 70, 4, COL.rust2); fb.fill(x + w - 86, y + h - 26, 3, 12, COL.rust0); fb.fill(x + w - 27, y + h - 26, 3, 12, COL.rust0);
    fb.fill(x + w - 60, y + h - 36, 8, 6, COL.paper); // tasse vide
    // affiche
    fb.fill(x + w - 110, y + 20, 18, 22, COL.paper2); fb.rect(x + w - 110, y + 20, 18, 22, COL.ink); fb.fill(x + w - 105, y + 26, 8, 8, COL.rust1);
  },
  generateur(fb, x, y, w, h, t) {
    bricks(fb, x, y, w, h - 14, COL.kaki1, COL.kaki2, COL.kaki0);
    floor(fb, x, y + h - 14, w, 14);
    const gx = x + w - 96, gy = y + h - 64;
    fb.panel(gx, gy, 80, 50, COL.kaki1);
    for (let i = 0; i < 3; i++) { fb.fill(gx + 8 + i * 22, gy + 10, 14, 14, COL.ink); fb.fill(gx + 10 + i * 22, gy + 12, 10, 10, COL.steel0); fb.fill(gx + 15 + i * 22, gy + 13, 1, 8 - ((t >> 8) + i) % 6, COL.phos); }
    fb.fill(gx + 8, gy + 32, 64, 4, COL.steel0);
    const on = (t >> 6) & 1;
    fb.fill(gx + 70, gy + 4, 4, 4, on ? COL.red : COL.red2);
    pipe(fb, gx + 30, y, gy - y, true);
    hazard(fb, x, y + h - 18, w);
    lamp(fb, x + 30, y + 10, t);
  },
  reserve(fb, x, y, w, h, t) {
    bricks(fb, x, y, w, h - 12);
    floor(fb, x, y + h - 12, w, 12);
    for (let r = 0; r < 3; r++) shelf(fb, x + w - 120, y + 30 + r * 24, 110, 15, t);
    lamp(fb, x + 30, y + 8, t);
  },
  dortoir(fb, x, y, w, h, t) {
    bricks(fb, x, y, w, h - 12, COL.rust0, COL.rust1);
    floor(fb, x, y + h - 12, w, 12);
    for (let b = 0; b < 2; b++) {
      const bx = x + w - 150 + b * 70, by = y + h - 40;
      fb.fill(bx, by, 60, 6, COL.paper2); fb.fill(bx, by + 6, 60, 3, COL.steel2); fb.fill(bx + 2, by - 4, 14, 5, COL.white);
      fb.fill(bx, by - 30, 60, 6, COL.paper2); fb.fill(bx, by - 24, 60, 2, COL.steel2); fb.fill(bx, by - 30, 2, 40, COL.steel3); fb.fill(bx + 58, by - 30, 2, 40, COL.steel3);
    }
    lamp(fb, x + 24, y + 10, t, true);
  },
  sas(fb, x, y, w, h, t) {
    bricks(fb, x, y, w, h - 12, COL.steel1, COL.steel2, COL.steel0);
    floor(fb, x, y + h - 12, w, 12);
    const dx = x + w - 90, dy = y + 8;
    fb.panel(dx, dy, 70, h - 22, COL.steel2);
    fb.fill(dx + 30, dy + 30, 10, 10, COL.ink); fb.fill(dx + 33, dy + 33, 4, 4, COL.amber);
    for (let i = 0; i < 4; i++) fb.fill(dx + 4, dy + 10 + i * 18, 62, 2, COL.steel0);
    hazard(fb, dx, dy - 4, 70);
    if ((t >> 8) & 1) fb.fill(dx + 60, dy + 6, 4, 4, COL.red);
  },
  radio(fb, x, y, w, h, t) {
    bricks(fb, x, y, w, h - 12, COL.kaki0, COL.kaki1);
    floor(fb, x, y + h - 12, w, 12);
    const rx = x + w - 110, ry = y + h - 56;
    fb.fill(rx - 6, ry + 34, 104, 6, COL.rust2);
    fb.panel(rx, ry, 92, 34, COL.rust1);
    fb.fill(rx + 6, ry + 6, 40, 16, COL.ink);
    for (let i = 0; i < 38; i++) fb.pset(rx + 7 + i, ry + 14 + Math.round(Math.sin(i * 0.6 + t / 120) * ((t >> 9) % 3 + 1)), COL.phos);
    fb.fill(rx + 56, ry + 8, 10, 10, COL.steel3); fb.fill(rx + 72, ry + 8, 10, 10, COL.steel3);
    fb.fill(rx + 80, ry - 30, 2, 30, COL.steel3);
    lamp(fb, x + 30, y + 8, t);
  },
  cuisine(fb, x, y, w, h, t) {
    bricks(fb, x, y, w, h - 12);
    floor(fb, x, y + h - 12, w, 12);
    const kx = x + w - 120;
    fb.fill(kx, y + h - 40, 110, 28, COL.steel2); fb.fill(kx, y + h - 40, 110, 2, COL.steel3);
    fb.fill(kx + 20, y + h - 52, 22, 12, COL.steel3); fb.fill(kx + 18, y + h - 52, 26, 2, COL.ink);
    for (let i = 0; i < 3; i++) fb.pset(kx + 26 + i * 5, y + h - 56 - ((t >> 7) + i * 3) % 6, COL.white);
    for (let i = 0; i < 4; i++) fb.fill(kx + 60 + i * 12, y + 22, 8, 10, COL.steel3);
    lamp(fb, x + 30, y + 8, t);
  },
  couloir(fb, x, y, w, h, t) {
    bricks(fb, x, y, w, h - 12, COL.brick0, COL.brick1);
    floor(fb, x, y + h - 12, w, 12);
    pipe(fb, x, y + 4, w, false); pipe(fb, x, y + 14, w, false, COL.steel2, COL.steel3);
    for (let i = 0; i < 3; i++) lamp(fb, x + 40 + i * 80, y + 24, t + i * 333);
  },
  piece(fb, x, y, w, h, t) {
    bricks(fb, x, y, w, h - 12, COL.brick0, COL.rust0, COL.black);
    floor(fb, x, y + h - 12, w, 12);
    const dx = x + w - 80, dy = y + 14;
    fb.fill(dx, dy, 56, h - 26, COL.rust1); fb.rect(dx, dy, 56, h - 26, COL.ink);
    fb.fill(dx + 40, dy + 34, 8, 12, COL.amber); fb.fill(dx + 42, dy + 38, 4, 6, COL.ink);
    fb.text('P.I.', dx + 16, dy + 8, COL.paper2);
    fb.dither(x, y, w, h - 12, COL.black, 0);
  },
  dehors(fb, x, y, w, h, t) {
    fb.fill(x, y, w, h, COL.rust0);
    for (let j = 0; j < h; j += 3) fb.dither(x, y + j, w, 1, COL.rust1, j);
    fb.fill(x, y + h - 26, w, 26, COL.ink);
    for (let i = 0; i < w; i += 22) { const bh = 12 + ((i * 37) % 30); fb.fill(x + i, y + h - 26 - bh, 16, bh, COL.steel0); }
    const sx = x + w - 50; fb.fill(sx, y + 14, 16, 16, COL.orange); fb.dither(sx - 6, y + 8, 28, 28, COL.amber, t >> 9);
  },
  toit(fb, x, y, w, h, t) {
    BACKGROUNDS.dehors(fb, x, y, w, h, t);
    fb.fill(x, y + h - 14, w, 14, COL.steel1); hazard(fb, x, y + h - 16, w);
    if ((t >> 8) & 1) { fb.fill(x + w - 70, y + h - 22, 4, 4, COL.white); fb.pset(x + w - 72, y + h - 24, COL.white); }
  },
};
export const BG_LIST = Object.keys(BACKGROUNDS);
export function drawBackground(fb, name, x, y, w, h, t) {
  fb.setClip(x, y, w, h);
  (BACKGROUNDS[name] || BACKGROUNDS.commune)(fb, x, y, w, h, t);
  fb.noClip();
}
