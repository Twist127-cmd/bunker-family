// BUNKER FAMILY — décors « HD » de la version téléphone (pixel art 2× plus fin que la version console / ESP32).
// Tout est dessiné par le code (aucune image à télécharger) : couches fixes mises en cache (mur, puis sol et meubles),
// détails animés, éclairage (halos, coupures quand l'énergie baisse), poussière, et un décor qui suit l'état du
// bunker (étagères qui se vident, calendrier barré, dessins d'enfants, porte abîmée, couleurs plus froides…).
// La version console (ui/backgrounds.js) n'est pas touchée.
import { glyph, measure } from '../ui/font.js';

export const P = {
  black: '#0b0a0a', ink: '#1a1210', night: '#06050a',
  st0: '#121517', st1: '#1d2124', st2: '#2c3236', st3: '#454d52', st4: '#6b7479', st5: '#9aa3a8', st6: '#c4ccd0',
  ka0: '#171c12', ka1: '#232a1c', ka2: '#39432c', ka3: '#4b5737', ka4: '#58653f', ka5: '#7a8a56',
  ru0: '#2a160e', ru1: '#3a1f14', ru2: '#6b3420', ru3: '#9a5130', ru4: '#c0703f',
  br0: '#1f130e', br1: '#2a1a14', br2: '#4a2c20', br3: '#5e3826', br4: '#74472f', br5: '#8a5a3c', mortar: '#160f0c',
  wd0: '#2e1b0f', wd1: '#4a2e18', wd2: '#6a4424', wd3: '#8a5c32', wd4: '#a87444',
  orange: '#ff9a1f', amber: '#ffc94a', yellow: '#ffe17a', paper: '#f1e2bd', paper2: '#d9c495', paper3: '#a8936a',
  red: '#e2342b', red2: '#7d1712', red3: '#4a0e0a', green: '#7dff7a', green2: '#2f8f3a', green3: '#1d5a26',
  blue: '#5ab4ff', blue2: '#2a6aa8', blue3: '#173a5c', white: '#f6f0e2', grey: '#9a9890', pink: '#ff7aa0', purple: '#8a5ab4', teal: '#3aa89a',
};
const PAD = 10; // marge latérale des couches (léger travelling)

// ── Primitives (sur le contexte courant) ──
let c = null;
const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const px = (x, y, col) => R(x, y, 1, 1, col);
const A = (x, y, w, h, a, col = '#000') => { c.globalAlpha = a; R(x, y, w, h, col); c.globalAlpha = 1; };
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const hash = (i) => { let t = Math.imul((i | 0) + 0x9e3779b9, 2654435761) >>> 0; t ^= t >>> 13; t = Math.imul(t, 1274126177) >>> 0; return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
const pick = (rnd, arr) => arr[Math.floor(rnd() * arr.length) % arr.length];
function line(x0, y0, x1, y1, col) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let n = 0; n < 4000; n++) { px(x0, y0, col); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } }
}
function disc(cx, cy, r, col) { for (let j = -r; j <= r; j++) { const w = Math.round(Math.sqrt(r * r - j * j)); R(cx - w, cy + j, w * 2 + 1, 1, col); } }
function ring(cx, cy, r, col, th = 1) { for (let a = 0; a < 360; a += 2) { const rad = (a * Math.PI) / 180; for (let k = 0; k < th; k++) px(cx + Math.cos(rad) * (r - k), cy + Math.sin(rad) * (r - k), col); } }
function cable(x1, y1, x2, y2, sag, col) { const n = Math.max(2, Math.abs(x2 - x1)); for (let i = 0; i <= n; i++) { const t = i / n; px(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + sag * 4 * t * (1 - t), col); } }
function clip(x, y, w, h, fn) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); fn(); c.restore(); }
// texte bitmap du jeu (même police que la console), à l'échelle s
export function ptext(ctx, str, x, y, col, s = 1, shadow = null) {
  const old = c; c = ctx;
  for (const pass of shadow ? [0, 1] : [1]) {
    let cx = x;
    for (const ch of String(str)) { const g = glyph(ch); for (let k = 0; k < g.px.length; k += 2) R(cx + g.px[k] * s + (pass ? 0 : s), y + g.px[k + 1] * s + (pass ? 0 : s), s, s, pass ? col : shadow); cx += (g.w + 1) * s; }
  }
  c = old;
}
export const ptextW = (str, s = 1) => measure(String(str), s);
const T = (str, x, y, col, s = 1, sh = null) => ptext(c, str, x, y, col, s, sh);
const TC = (str, cx, y, col, s = 1, sh = null) => ptext(c, str, Math.round(cx - ptextW(str, s) / 2), y, col, s, sh);

// ── Matières ──
function shade(x, y, w, h, top = 0.5, bottom = 0.4) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, `rgba(0,0,0,${top})`); g.addColorStop(0.3, 'rgba(0,0,0,0.06)'); g.addColorStop(0.8, 'rgba(0,0,0,0.04)'); g.addColorStop(1, `rgba(0,0,0,${bottom})`);
  c.fillStyle = g; c.fillRect(x, y, w, h);
}
function crack(x, y, len, rnd, col = P.black) {
  let cx = x, cy = y;
  for (let i = 0; i < len; i++) { px(cx, cy, col); cy += 1; cx += rnd() < 0.33 ? -1 : rnd() < 0.5 ? 1 : 0; if (rnd() < 0.06) crack(cx, cy, len / 3, rnd, col); }
}
function stains(x, y, w, h, rnd, n, a = 0.18) {
  for (let i = 0; i < n; i++) { const sx = x + rnd() * w, len = h * (0.2 + rnd() * 0.6), sw = 2 + Math.floor(rnd() * 5); for (let k = 0; k < len; k += 2) A(sx + Math.sin(k / 9) * 1.5, y + k, sw * (1 - k / len) + 1, 2, a * (1 - k / len)); }
}
function bricks(x, y, w, h, pal, rnd, o = {}) {
  const [m, d, b, l, hl] = pal, bw = o.bw || 22, bh = o.bh || 10;
  clip(x, y, w, h, () => {
    R(x, y, w, h, m);
    for (let row = 0; row * bh < h; row++) {
      const off = row & 1 ? bw / 2 : 0;
      for (let bx = -bw + off; bx < w; bx += bw) {
        const X = x + bx + 1, Y = y + row * bh + 1, ww = bw - 2, hh = bh - 2, r = rnd();
        R(X, Y, ww, hh, r < 0.22 ? d : r < 0.78 ? b : l);
        R(X, Y, ww, 1, hl); A(X, Y + hh - 1, ww, 1, 0.35); A(X + ww - 1, Y, 1, hh, 0.2);
        if (rnd() < 0.25) for (let k = 0; k < 3; k++) px(X + 2 + rnd() * (ww - 4), Y + 1 + rnd() * (hh - 2), rnd() < 0.5 ? d : hl);
        if (rnd() < (o.chip ?? 0.05)) R(X + (rnd() < 0.5 ? 0 : ww - 4), Y, 4, 3, m);
        if (rnd() < (o.crack ?? 0)) crack(X + ww / 2, Y, 8 + rnd() * 24, rnd);
      }
    }
  });
}
function plates(x, y, w, h, pal, rnd, pw = 64, ph = 44) {
  const [d, b, l, hl] = pal;
  R(x, y, w, h, d);
  for (let py = y; py < y + h; py += ph) for (let qx = x - ((py / ph) & 1 ? pw / 2 : 0); qx < x + w; qx += pw) {
    R(qx + 1, py + 1, pw - 2, ph - 2, rnd() < 0.3 ? l : b);
    R(qx + 1, py + 1, pw - 2, 1, hl); R(qx + 1, py + 1, 1, ph - 2, hl); A(qx + 1, py + ph - 2, pw - 2, 1, 0.4); A(qx + pw - 2, py + 1, 1, ph - 2, 0.3);
    for (const [rx, ry] of [[4, 4], [pw - 6, 4], [4, ph - 6], [pw - 6, ph - 6]]) { px(qx + rx, py + ry, hl); px(qx + rx + 1, py + ry + 1, d); }
    if (rnd() < 0.35) A(qx + rnd() * pw, py + rnd() * ph, 6 + rnd() * 14, 3 + rnd() * 8, 0.15, P.ru2); // rouille
  }
}
function tiles(x, y, w, h, rnd, base = '#cfc6b0', grout = '#7d7666', s = 12) {
  R(x, y, w, h, grout);
  for (let ty = 0; ty < h; ty += s) for (let tx = 0; tx < w; tx += s) {
    R(x + tx + 1, y + ty + 1, s - 1, s - 1, rnd() < 0.15 ? '#bdb49c' : base);
    px(x + tx + 2, y + ty + 2, '#efe8d4');
    if (rnd() < 0.18) A(x + tx + 1, y + ty + 1 + rnd() * 6, s - 1, 4, 0.12 + rnd() * 0.15, P.ru1);
    if (rnd() < 0.04) line(x + tx + 1, y + ty + 1, x + tx + s - 2, y + ty + s - 3, '#8a8270');
  }
}
export const floorY = (h) => h - Math.round(Math.min(48, h * 0.21));
function floor(x, fy, w, h, rnd, pal = [P.st1, P.st2, P.st3], o = {}) {
  const [d, b, l] = pal, H2 = h - fy, cx = x + w / 2;
  R(x, fy, w, H2, b);
  for (let i = 0; i < 160; i++) px(x + rnd() * w, fy + rnd() * H2, rnd() < 0.5 ? d : l);
  for (let sx = x - 40; sx < x + w + 40; sx += 52) line(sx, fy, sx + (sx - cx) * 0.55, h, d); // joints (perspective)
  for (const k of [0.22, 0.55]) R(x, fy + Math.round(H2 * k), w, 1, d);
  if (o.stains) for (let i = 0; i < o.stains; i++) { const sx = x + rnd() * w, sy = fy + 6 + rnd() * (H2 - 10); c.globalAlpha = 0.35; disc(sx, sy, 3 + rnd() * 6, P.black); c.globalAlpha = 1; }
  R(x, fy - 3, w, 3, P.black); R(x, fy, w, 1, l);
  const g = c.createLinearGradient(0, fy, 0, h); g.addColorStop(0, 'rgba(0,0,0,0.25)'); g.addColorStop(0.4, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.45)');
  c.fillStyle = g; c.fillRect(x, fy, w, H2);
}
function hazard(x, y, w, h = 5) { clip(x, y, w, h, () => { R(x, y, w, h, P.ink); for (let i = -h; i < w; i += 10) for (let j = 0; j < h; j++) R(x + i + j, y + j, 5, 1, P.amber); }); A(x, y + h - 1, w, 1, 0.4); }
function pipeH(x, y, len, th = 7, pal = [P.red3, P.red2, '#c03a2a', '#e8604a'], flange = 90) {
  const [d, b, m, hl] = pal;
  R(x, y, len, th, b); R(x, y + 1, len, 2, m); R(x, y + 1, len, 1, hl); R(x, y + th - 2, len, 2, d);
  A(x, y + th, len, 2, 0.35);
  for (let fx = x + 20; fx < x + len; fx += flange) { R(fx, y - 2, 5, th + 4, P.st3); R(fx, y - 2, 5, 1, P.st5); R(fx + 4, y - 2, 1, th + 4, P.st1); px(fx + 2, y - 1, P.st5); px(fx + 2, y + th + 1, P.st5); }
}
function pipeV(x, y, len, th = 7, pal = [P.red3, P.red2, '#c03a2a', '#e8604a']) {
  const [d, b, m, hl] = pal;
  R(x, y, th, len, b); R(x + 1, y, 2, len, m); R(x + 1, y, 1, len, hl); R(x + th - 2, y, 2, len, d); A(x + th, y, 2, len, 0.3);
  for (let fy = y + 30; fy < y + len; fy += 70) { R(x - 2, fy, th + 4, 5, P.st3); R(x - 2, fy, th + 4, 1, P.st5); }
}
const STEEL = [P.st1, P.st2, P.st3, P.st5];
function valve(cx, cy, r, col = P.red) { ring(cx, cy, r, col, 2); for (let a = 0; a < 4; a++) line(cx, cy, cx + Math.cos(a * 1.57 + 0.4) * r, cy + Math.sin(a * 1.57 + 0.4) * r, col); disc(cx, cy, 2, P.st5); }
function sign(x, y, w, h, txt, bg = P.amber, fg = P.ink, s = 1) { R(x, y, w, h, bg); R(x, y, w, 1, 'rgba(255,255,255,0.35)'); A(x, y + h - 1, w, 1, 0.35); A(x + 2, y + h, w, 2, 0.4); px(x + 2, y + 2, P.st2); px(x + w - 3, y + 2, P.st2); TC(txt, x + w / 2, y + Math.round((h - 8 * s) / 2) - s, fg, s); }
function paper(x, y, w, h, col = P.paper, tape = true) { A(x + 2, y + 2, w, h, 0.35); R(x, y, w, h, col); R(x, y, w, 1, '#fff7e0'); A(x, y + h - 2, w, 2, 0.08); if (tape) { A(x + w / 2 - 4, y - 2, 8, 4, 0.6, '#e8e0c0'); } }
function scribble(x, y, w, n, rnd, col = P.st3) { for (let i = 0; i < n; i++) R(x, y + i * 3, w * (0.5 + rnd() * 0.5), 1, col); }
function drawing(x, y, seed) { // dessin d'enfant scotché
  const r = rng(seed), w = 22 + Math.floor(r() * 8), h = 18 + Math.floor(r() * 6);
  paper(x, y, w, h, pick(r, [P.white, '#fff3d0', '#e8f0ff']));
  const cols = [P.red, P.blue, P.green2, P.orange, P.purple, P.pink];
  const kind = Math.floor(r() * 4);
  if (kind === 0) { disc(x + w - 5, y + 5, 3, P.amber); R(x + 3, y + h - 9, 10, 7, pick(r, cols)); line(x + 3, y + h - 9, x + 8, y + h - 14, P.red); line(x + 8, y + h - 14, x + 13, y + h - 9, P.red); }
  else if (kind === 1) { for (let k = 0; k < 3; k++) { const fx = x + 4 + k * 6; disc(fx, y + 6, 2, P.ink); R(fx, y + 8, 1, 6, P.ink); line(fx - 2, y + 10, fx + 2, y + 10, P.ink); line(fx, y + 14, fx - 2, y + 17, P.ink); line(fx, y + 14, fx + 2, y + 17, P.ink); } R(x + 2, y + h - 3, w - 4, 1, P.green2); }
  else if (kind === 2) { for (let k = 0; k < 5; k++) R(x + 3, y + 3 + k * 3, w - 6, 2, cols[k % cols.length]); }
  else { disc(x + w / 2, y + h / 2, 5, P.orange); R(x + w / 2 - 2, y + h / 2 - 1, 1, 1, P.ink); R(x + w / 2 + 2, y + h / 2 - 1, 1, 1, P.ink); line(x + w / 2 - 2, y + h / 2 + 2, x + w / 2 + 2, y + h / 2 + 2, P.ink); }
}
function crate(x, y, w, h, txt = '') {
  A(x + 3, y + h - 2, w, 4, 0.4); R(x, y, w, h, P.wd2); R(x, y, w, 2, P.wd3); R(x, y + h - 2, w, 2, P.wd1);
  for (let k = 0; k < h; k += 7) R(x, y + k, w, 1, P.wd1);
  R(x, y, 2, h, P.wd1); R(x + w - 2, y, 2, h, P.wd1); line(x + 2, y + 2, x + w - 3, y + h - 3, P.wd1);
  if (txt) TC(txt, x + w / 2, y + h / 2 - 4, P.ink);
}
function box(x, y, w, h, col = '#a87a48') { A(x + 2, y + h - 1, w, 3, 0.35); R(x, y, w, h, col); R(x, y, w, 1, '#c89a60'); R(x + w / 2 - 1, y, 2, h, '#d8c08a'); A(x, y + h - 2, w, 2, 0.25); }
function can(x, y, col) { R(x, y, 6, 8, P.st4); R(x, y + 2, 6, 4, col); R(x, y, 6, 1, P.st6); px(x + 1, y + 3, 'rgba(255,255,255,0.6)'); A(x + 5, y, 1, 8, 0.3); }
function jar(x, y, col) { R(x + 1, y, 4, 2, P.st4); R(x, y + 2, 6, 7, col); px(x + 1, y + 3, '#ffffffa0'); A(x + 5, y + 2, 1, 7, 0.3); }
function bottle(x, y) { R(x + 1, y, 2, 2, P.blue2); R(x, y + 2, 4, 9, '#7ac4ff'); R(x, y + 5, 4, 2, P.white); px(x + 1, y + 3, '#e0f4ff'); }
function jerrycan(x, y, col = P.blue2) { A(x + 2, y + 15, 14, 3, 0.4); R(x, y + 3, 14, 13, col); R(x + 2, y, 6, 3, col); R(x + 10, y + 1, 3, 2, P.st4); R(x, y + 3, 14, 1, 'rgba(255,255,255,0.3)'); line(x + 2, y + 6, x + 11, y + 14, 'rgba(0,0,0,0.3)'); line(x + 11, y + 6, x + 2, y + 14, 'rgba(0,0,0,0.3)'); }
function sack(x, y, w = 18, h = 14) { A(x + 2, y + h - 2, w, 4, 0.4); R(x + 1, y + 3, w - 2, h - 3, '#c8b088'); R(x, y + 5, w, h - 7, '#c8b088'); R(x + 3, y, w - 6, 4, '#b09870'); R(x + 3, y + 6, w - 6, 4, '#8a7050'); A(x, y + h - 3, w, 3, 0.15); }
function mug(x, y, col = P.white) { R(x, y, 5, 6, col); R(x + 5, y + 1, 2, 3, col); px(x + 5, y + 2, P.ink); R(x, y, 5, 1, 'rgba(0,0,0,0.3)'); }
function chair(x, gy, flip = false, tipped = false) {
  if (tipped) { R(x - 4, gy - 5, 22, 3, P.wd2); R(x - 4, gy - 3, 2, 3, P.wd1); R(x + 15, gy - 3, 2, 3, P.wd1); R(x + 16, gy - 14, 3, 12, P.wd2); A(x - 4, gy - 1, 24, 2, 0.4); return; }
  A(x - 2, gy - 1, 18, 3, 0.4);
  R(x, gy - 16, 14, 3, P.wd3); R(x, gy - 13, 14, 1, P.wd1);
  R(x + 1, gy - 13, 2, 13, P.wd1); R(x + 11, gy - 13, 2, 13, P.wd1);
  const bx = flip ? x + 11 : x;
  R(bx, gy - 34, 3, 18, P.wd2); R(bx, gy - 34, 3, 1, P.wd4);
  R(flip ? x + 3 : x + 3, gy - 32, 9, 2, P.wd2); R(flip ? x + 3 : x + 3, gy - 26, 9, 2, P.wd2);
}
function table(x, gy, w, top = 30) {
  A(x - 4, gy - 2, w + 8, 4, 0.45);
  R(x, gy - top, w, 5, P.wd3); R(x, gy - top, w, 1, P.wd4); R(x, gy - top + 5, w, 2, P.wd1);
  for (const lx of [x + 3, x + w - 7]) { R(lx, gy - top + 7, 4, top - 7, P.wd1); R(lx, gy - top + 7, 1, top - 7, P.wd2); }
  A(x, gy - top + 7, w, 3, 0.3);
}
function lampFixture(x, y, on, inten, col = P.amber, wire = 0) {
  if (wire) R(x, y - wire, 1, wire, P.st1);
  R(x - 6, y, 13, 3, P.st3); R(x - 6, y, 13, 1, P.st5);
  const bulb = on ? (inten > 0.75 ? P.yellow : col) : P.ru1;
  R(x - 4, y + 3, 9, 8, bulb); R(x - 3, y + 4, 3, 3, on ? P.white : P.ru2);
  for (const k of [-4, 0, 4]) R(x + k, y + 3, 1, 8, P.ink);
  R(x - 4, y + 7, 9, 1, P.ink); R(x - 4, y + 11, 9, 1, P.st2);
}
function bed(x, gy, w, blanket, pillow, sleeper, top = false) {
  const y = gy;
  R(x, y - 9, w, 4, P.st3); R(x, y - 9, w, 1, P.st5);
  R(x + 1, y - 14, w - 2, 6, blanket); R(x + 1, y - 14, w - 2, 1, 'rgba(255,255,255,0.25)');
  for (let k = 6; k < w - 8; k += 9) R(x + k, y - 13, 1, 5, 'rgba(0,0,0,0.18)');
  R(x + 2, y - 17, 13, 5, pillow); R(x + 2, y - 17, 13, 1, P.white);
  if (sleeper) { R(x + 16, y - 19, w - 26, 6, blanket); R(x + 16, y - 19, w - 26, 1, 'rgba(255,255,255,0.25)'); disc(x + 9, y - 18, 3, '#c89070'); R(x + 6, y - 22, 7, 3, pick(rng(x + gy), [P.ink, P.wd1, P.paper3, P.ru2])); }
  if (!top) A(x, y - 5, w, 4, 0.3);
}
function bunk(x, gy, w, rnd, night) {
  const cols = [P.blue2, P.red2, P.green3, '#5a3a7a', P.ru2, '#2a5a5a', '#7a6a2a'];
  R(x, gy - 64, 3, 64, P.st3); R(x + w - 3, gy - 64, 3, 64, P.st3); R(x, gy - 64, 3, 1, P.st5); R(x + w - 3, gy - 64, 3, 1, P.st5);
  for (let k = 0; k < 4; k++) R(x + w - 3 - 6, gy - 58 + k * 12, 6, 2, P.st4); // échelle
  bed(x + 2, gy - 36, w - 4, pick(rnd, cols), P.paper, night && rnd() < 0.8, true);
  bed(x + 2, gy - 4, w - 4, pick(rnd, cols), P.paper2, night && rnd() < 0.9);
  A(x, gy - 2, w, 3, 0.45);
}
function calendar(x, y, day) {
  paper(x, y, 54, 50, P.paper);
  R(x, y, 54, 10, P.red); T('DÉC.', x + 4, y + 1, P.white);
  for (let i = 0; i < 35; i++) {
    const cx = x + 3 + (i % 7) * 7, cy = y + 13 + Math.floor(i / 7) * 7;
    R(cx, cy, 5, 5, i === 0 ? '#ffd0a0' : '#e8d8b0');
    if (i < day - 1) { line(cx, cy, cx + 4, cy + 4, P.red2); line(cx + 4, cy, cx, cy + 4, P.red2); }
    else if (i === day - 1) { ring(cx + 2, cy + 2, 3, P.red); }
  }
}
function tally(x, y, n) { for (let i = 0; i < n; i++) { const g = Math.floor(i / 5), k = i % 5, gx = x + g * 9 + (g >= 6 ? -54 : 0), gy = y + (g >= 6 ? 14 : 0); if (k < 4) R(gx + k * 2, gy, 1, 9, P.paper2); else line(gx - 1, gy + 7, gx + 7, gy + 1, P.paper2); } }
function cobweb(x, y, s, flip) { const d = flip ? -1 : 1; for (let k = 1; k <= 3; k++) cable(x, y + k * s / 3, x + d * k * s / 3, y, -2, 'rgba(200,200,200,0.35)'); line(x, y, x + d * s, y + s, 'rgba(200,200,200,0.35)'); line(x, y + s * 0.5, x + d * s * 0.9, y + 2, 'rgba(200,200,200,0.25)'); }
function tree(x, gy, h = 56) { // petit sapin de Noël (bricolé)
  R(x - 3, gy - 10, 7, 10, P.wd1); R(x - 9, gy - 6, 19, 6, P.ru2); R(x - 9, gy - 6, 19, 1, P.ru4);
  for (let k = 0; k < 4; k++) { const ty = gy - 12 - k * (h - 14) / 4, tw = 26 - k * 6; for (let j = 0; j < 12; j++) R(x - (tw * j) / 24, ty - j, (tw * j) / 12 + 1, 1, j % 3 ? P.green3 : P.green2); }
  for (let j = 0; j < 5; j++) R(x - 1, gy - h - 4 + j, 3, 1, P.yellow); R(x - 3, gy - h - 2, 7, 1, P.yellow);
}

// ── État du bunker utile au décor ──
export function envOf(app) {
  const g = app && app.game, s = g && g.state;
  const base = { food: 70, water: 70, energy: 75, morale: 65, security: 70, day: 1, storyDay: 1, len: 30, crisis: [], night: false };
  if (!s || !s.res || !(app.screen in { daystart: 1, event: 1, result: 1, free: 1, freeres: 1, target: 1, ending: 1 })) return base;
  const crisis = Object.keys(app.C.balance.crisis).filter((r) => s.res[r] <= app.C.balance.crisis[r]);
  return { ...s.res, day: s.day, storyDay: g.storyDay(), len: g.len(), crisis, night: false };
}
const B = (v, n = 5) => Math.max(0, Math.min(n, Math.round((v / 100) * n)));
const stateKey = (e) => [B(e.food, 8), B(e.water, 8), B(e.energy, 3), B(e.morale, 3), B(e.security, 4), e.day, e.night ? 1 : 0, e.crisis.join('')].join(',');

// ── Salles ──
// back : mur (couche lointaine) · front : sol et objets · animBack/animFront : détails animés · lamps : sources de lumière
const WARM = [P.mortar, P.br2, P.br3, P.br4, P.br5];
const ROOMS = {};
ROOMS.commune = {
  dark: 0.5,
  back(W, h, e, r) {
    const fy = floorY(h);
    bricks(0, 0, W, fy, WARM, r, { crack: e.security < 30 ? 0.04 : 0.006 });
    stains(0, 0, W, fy, r, 10); shade(0, 0, W, fy);
    pipeH(0, 10, W); pipeH(0, 26, W, 4, [P.st1, P.st2, P.st3, P.st5], 120);
    // panneau « règles du bunker »
    R(40, fy - 128, 74, 56, P.wd1); R(42, fy - 126, 70, 52, '#8a6a44');
    paper(46, fy - 122, 30, 36); T('RÈGLES', 48, fy - 120, P.red2); scribble(48, fy - 108, 24, 6, r);
    paper(80, fy - 118, 28, 22, P.yellow); scribble(82, fy - 112, 22, 4, r);
    paper(82, fy - 92, 26, 16, P.white); scribble(84, fy - 88, 20, 3, r);
    calendar(250, fy - 132, e.day);
    // dessins d'enfants : un de plus tous les 3 jours
    const spots = [[312, fy - 150], [346, fy - 146], [380, fy - 152], [318, fy - 122], [414, fy - 148], [354, fy - 118], [448, fy - 150], [392, fy - 122], [430, fy - 120]];
    const nd = Math.min(spots.length, 1 + Math.floor((e.day - 1) / 3));
    for (let i = 0; i < nd; i++) drawing(spots[i][0], spots[i][1], 77 + i * 13);
    // étagère murale
    R(150, fy - 74, 70, 4, P.wd2); R(150, fy - 74, 70, 1, P.wd4); R(156, fy - 70, 3, 6, P.wd1); R(210, fy - 70, 3, 6, P.wd1);
    for (let i = 0; i < 6; i++) R(154 + i * 6, fy - 90 + (i % 2) * 2, 5, 16 - (i % 2) * 2, [P.red2, P.blue2, P.green3, P.ru3, P.purple, P.paper3][i]);
    box(196, fy - 86, 20, 12, '#3a6a8a'); T('JEUX', 197, fy - 84, P.white);
  },
  front(W, h, e, r) {
    const fy = floorY(h), gy = fy + 14;
    floor(0, fy, W, h, r, [P.st1, P.st2, P.st3], { stains: 4 });
    // tapis
    R(226, gy - 6, 170, 12, P.red2); for (let k = 0; k < 170; k += 8) R(226 + k, gy - 5, 4, 10, '#a0302a'); R(226, gy - 6, 170, 1, '#c04a3a');
    chair(232, gy, false, e.morale < 30);
    table(250, gy, 120);
    chair(376, gy, true);
    // sur la table
    mug(262, gy - 36, P.white); mug(282, gy - 36, P.red); mug(352, gy - 36, P.blue);
    R(300, gy - 33, 24, 3, P.white); for (let k = 0; k < 4; k++) R(302 + k * 5, gy - 34, 3, 1, P.red); // cartes
    if (e.food > 45) { R(326, gy - 38, 18, 6, P.st4); R(328, gy - 40, 14, 2, P.st5); for (let k = 0; k < 3; k++) px(330 + k * 4, gy - 41, P.orange); }
    tree(456, gy - 2);
    // fauteuil
    R(404, gy - 26, 34, 18, '#3a5a3a'); R(400, gy - 34, 8, 28, '#2e4a2e'); R(434, gy - 34, 8, 28, '#2e4a2e'); R(404, gy - 40, 34, 14, '#456a45'); R(404, gy - 40, 34, 1, '#5a8a5a'); A(400, gy - 6, 44, 4, 0.45);
    // désordre quand le moral baisse
    const mess = e.morale < 25 ? 9 : e.morale < 45 ? 4 : 0;
    for (let i = 0; i < mess; i++) { const mx = 200 + hash(i * 3) * 260, my = gy + 2 + hash(i * 5) * 16; if (i % 3 === 0) can(mx, my - 6, P.red2); else if (i % 3 === 1) { R(mx, my, 6, 4, P.paper2); px(mx + 2, my + 1, P.paper3); } else R(mx, my, 8, 2, P.paper); }
  },
  lamps: (W, h) => [{ x: 170, y: 52, r: 150 }, { x: 380, y: 52, r: 160 }],
  animBack(W, h, t, e) { // guirlande sur le tuyau + horloge
    for (let i = 0; i < W; i += 14) { const yy = 20 + Math.sin(i / 14) * 3; px(i, yy, P.green3); const on = ((i / 14 + Math.floor(t / 600)) % 3) === 0; R(i - 1, yy + 1, 3, 3, on ? [P.red, P.yellow, P.blue, P.green][(i / 14) % 4] : P.st2); }
    const fy = floorY(h), cx = 184, cy = fy - 132;
    disc(cx, cy, 12, P.paper); ring(cx, cy, 12, P.ink, 2); for (let k = 0; k < 12; k++) px(cx + Math.cos(k * 0.5236) * 9, cy + Math.sin(k * 0.5236) * 9, P.ink);
    const m = (t / 1000) % 60, hh = (t / 60000) % 12;
    line(cx, cy, cx + Math.cos(m / 60 * 6.283 - 1.571) * 9, cy + Math.sin(m / 60 * 6.283 - 1.571) * 9, P.ink);
    line(cx, cy, cx + Math.cos(hh / 12 * 6.283 - 1.571) * 6, cy + Math.sin(hh / 12 * 6.283 - 1.571) * 6, P.red2);
  },
  animFront(W, h, t, e) { const gy = floorY(h) + 14; if (e.food > 45) for (let k = 0; k < 3; k++) { const p = ((t / 900 + k / 3) % 1); A(330 + k * 4 + Math.sin(t / 300 + k) * 2, gy - 44 - p * 14, 1, 2, 0.5 * (1 - p), P.white); } },
};
ROOMS.generateur = {
  dark: 0.55,
  back(W, h, e, r) {
    const fy = floorY(h);
    plates(0, 0, W, fy, [P.ka1, P.ka2, P.ka3, P.ka4], r);
    stains(0, 0, W, fy, r, 8, 0.22); shade(0, 0, W, fy);
    hazard(0, fy - 16, W, 6);
    pipeH(0, 8, W, 8, [P.st1, P.st2, P.st3, P.st5]);
    pipeV(338, 16, fy - 100, 10, [P.st1, P.st2, P.st3, P.st5]);
    // tableau électrique
    R(100, fy - 118, 56, 70, P.st2); R(100, fy - 118, 56, 1, P.st4); R(104, fy - 114, 48, 62, P.st1);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { R(108 + i * 11, fy - 108 + j * 18, 7, 12, P.st3); R(110 + i * 11, fy - 106 + j * 18 + ((i + j) % 2) * 5, 3, 4, P.ink); }
    sign(212, fy - 140, 60, 18, 'DANGER', P.amber, P.ink);
    // triangle d'avertissement
    for (let j = 0; j < 18; j++) R(298 - j / 2 * 1.1, fy - 140 + j, j * 1.1 + 1, 1, P.amber); R(297, fy - 134, 2, 6, P.ink); R(297, fy - 126, 2, 2, P.ink);
    for (let k = 0; k < 3; k++) cable(156, fy - 90 + k * 4, 250, fy - 70 + k * 6, 18 + k * 4, [P.ink, P.red2, P.st1][k]);
  },
  front(W, h, e, r) {
    const fy = floorY(h), gy = fy + 12;
    floor(0, fy, W, h, r, [P.st0, P.st1, P.st2], { stains: 9 });
    hazard(228, gy + 4, 240, 4);
    // groupe électrogène
    const x = 250, y = gy - 92;
    A(x - 6, gy - 4, 230, 8, 0.5);
    R(x, gy - 12, 220, 12, P.st1); R(x, gy - 12, 220, 1, P.st3);
    R(x + 40, y, 150, 80, P.ka3); R(x + 40, y, 150, 2, P.ka5); R(x + 40, y + 78, 150, 2, P.ka1);
    for (let k = 0; k < 9; k++) R(x + 104 + k * 9, y + 16, 4, 50, P.ka2); // ailettes
    R(x + 50, y + 10, 46, 30, P.st1); R(x + 50, y + 10, 46, 1, P.st3); // panneau
    R(x + 50, y + 46, 46, 24, P.ka2); T('GE-380', x + 54, y + 52, P.paper2);
    R(x + 84, y - 14, 12, 14, P.st2); // sortie vers le conduit
    // réservoir
    R(x + 196, y + 20, 34, 60, P.red2); R(x + 196, y + 20, 34, 2, '#c03a2a'); R(x + 200, y + 30, 6, 40, P.ink);
    const lvl = Math.round((Math.max(0, Math.min(100, e.energy)) / 100) * 38); R(x + 201, y + 69 - lvl, 4, lvl, e.energy < 30 ? P.red : P.amber);
    T('GASOIL', x + 208, y + 24, P.paper2);
    // caisse à outils, bidons
    R(196, gy - 14, 30, 14, P.red); R(196, gy - 14, 30, 2, '#ff5a4a'); R(204, gy - 18, 14, 4, P.st3); A(196, gy, 32, 3, 0.4);
    jerrycan(472, gy - 18, P.red2); jerrycan(486, gy - 14, P.ka3);
  },
  lamps: (W, h) => [{ x: 60, y: 40, r: 150 }, { x: 300, y: 36, r: 150 }],
  animFront(W, h, t, e) {
    const fy = floorY(h), gy = fy + 12, x = 250, y = gy - 92, en = Math.max(0, e.energy) / 100;
    // volant d'inertie
    const fx = x + 18, fyy = gy - 46, rr = 26, ang = (t / 1000) * (1 + en * 8);
    disc(fx, fyy, rr, P.st2); ring(fx, fyy, rr, P.st4, 3); ring(fx, fyy, rr - 8, P.st1);
    for (let k = 0; k < 5; k++) { const a = ang + (k * 6.283) / 5; line(fx, fyy, fx + Math.cos(a) * (rr - 4), fyy + Math.sin(a) * (rr - 4), P.st4); }
    disc(fx, fyy, 4, P.st5); px(fx + Math.cos(ang) * (rr - 2), fyy + Math.sin(ang) * (rr - 2), P.amber);
    // cadrans
    for (let i = 0; i < 3; i++) {
      const cx = x + 60 + i * 14, cy = y + 24; disc(cx, cy, 5, P.paper); ring(cx, cy, 5, P.ink);
      const v = [en, 0.4 + 0.3 * Math.sin(t / 700 + i), en * (0.8 + 0.2 * Math.sin(t / 200))][i];
      const a = Math.PI * (1 - Math.max(0.02, Math.min(0.98, v))) + Math.PI; line(cx, cy, cx + Math.cos(a) * 4, cy + Math.sin(a) * 4 * -1 + 0, v < 0.3 ? P.red : P.ink);
    }
    for (let k = 0; k < 3; k++) R(x + 58 + k * 10, y + 36, 4, 2, (Math.floor(t / 300) + k) % 3 === 0 ? P.green : P.green3);
    R(x + 180, y + 6, 4, 4, Math.floor(t / 400) % 2 ? P.red : P.red2);
    // vibration / fumée
    for (let k = 0; k < 5; k++) { const p = (t / 2200 + k / 5) % 1; A(x + 88 + Math.sin(t / 500 + k) * 4 * p, y - 16 - p * 40, 3 + p * 6, 3 + p * 6, 0.25 * (1 - p), e.energy < 30 ? P.ink : P.st4); }
    if (e.energy < 35 && Math.floor(t / 90) % 17 === 0) for (let k = 0; k < 8; k++) px(x + 96 + hash(k + Math.floor(t / 90)) * 10, y + 12 + hash(k * 3 + Math.floor(t / 90)) * 20, P.yellow);
  },
};
ROOMS.reserve = {
  dark: 0.55,
  back(W, h, e, r) {
    const fy = floorY(h);
    bricks(0, 0, W, fy, WARM, r, { crack: 0.01 }); stains(0, 0, W, fy, r, 14, 0.22); shade(0, 0, W, fy);
    pipeH(0, 12, W, 6, [P.st1, P.st2, P.st3, P.st5]);
    paper(120, fy - 130, 40, 52, P.white); T('STOCK', 124, fy - 126, P.red2); scribble(124, fy - 112, 30, 10, r, P.st2); R(122, fy - 134, 36, 4, P.st3);
    sign(60, fy - 150, 90, 16, 'RATIONNEMENT', P.red, P.white);
  },
  front(W, h, e, r) {
    const fy = floorY(h), gy = fy + 12;
    floor(0, fy, W, h, r, [P.st1, P.st2, P.st3], { stains: 3 });
    // étagère métallique 3 niveaux
    const x0 = 226, x1 = 486, levels = [gy - 112, gy - 76, gy - 40];
    for (const lx of [x0, (x0 + x1) / 2, x1 - 4]) { R(lx, gy - 120, 4, 120, P.st3); R(lx, gy - 120, 1, 120, P.st5); }
    A(x0, gy - 2, x1 - x0, 4, 0.45);
    const fcols = [P.red2, P.orange, P.green2, P.ru3, P.blue2, P.amber, P.purple];
    const nFood = Math.round((Math.max(0, Math.min(100, e.food)) / 100) * 56), nWater = Math.round((Math.max(0, Math.min(100, e.water)) / 100) * 26);
    let k = 0;
    for (let L = 0; L < 2; L++) { const ly = levels[L]; R(x0, ly, x1 - x0, 4, P.st4); R(x0, ly, x1 - x0, 1, P.st6); A(x0, ly + 4, x1 - x0, 3, 0.3);
      for (let i = 0; i < 28; i++) { if (k >= nFood) break; const ix = x0 + 6 + i * 9; if (Math.abs(ix - (x0 + x1) / 2) < 6) { k++; continue; } const kind = hash(i + L * 40); if (kind < 0.55) { can(ix, ly - 8, fcols[i % fcols.length]); if (hash(i * 7 + L) < 0.5) can(ix, ly - 16, fcols[(i + 3) % fcols.length]); } else if (kind < 0.8) jar(ix, ly - 9, [P.orange, P.red2, P.amber][i % 3]); else box(ix - 1, ly - 12, 9, 12, '#b08050'); k++; } }
    { const ly = levels[2]; R(x0, ly, x1 - x0, 4, P.st4); R(x0, ly, x1 - x0, 1, P.st6);
      for (let i = 0; i < nWater; i++) { const ix = x0 + 6 + i * 9.5; if (Math.abs(ix - (x0 + x1) / 2) < 6) continue; bottle(ix, ly - 11); } }
    // au sol : sacs, caisses, bidons d'eau
    if (e.food > 25) sack(236, gy - 16); if (e.food > 55) sack(254, gy - 15, 16, 13);
    crate(290, gy - 26, 30, 24, 'RIZ'); if (e.food > 70) crate(294, gy - 48, 24, 22);
    for (let i = 0; i < Math.round(e.water / 25); i++) jerrycan(330 + i * 18, gy - 18);
    // seau sous la fuite
    R(186, gy - 14, 18, 14, P.st3); R(184, gy - 15, 22, 2, P.st5); R(188, gy - 12, 14, 2, '#3a7ab8');
  },
  lamps: (W, h) => [{ x: 80, y: 30, r: 140 }, { x: 360, y: 30, r: 170 }],
  animFront(W, h, t, e) {
    const fy = floorY(h), gy = fy + 12, p = (t % 1400) / 1400;
    if (p < 0.8) { const y = 18 + (gy - 14 - 18) * (p / 0.8) ** 2; R(195, y, 1, 3, '#8ac8ff'); }
    else { const q = (p - 0.8) / 0.2; px(195 - q * 6, gy - 13, '#bfe4ff'); px(195 + q * 6, gy - 13, '#bfe4ff'); }
  },
};
ROOMS.dortoir = {
  dark: 0.6,
  back(W, h, e, r) {
    const fy = floorY(h);
    bricks(0, 0, W, fy, [P.mortar, P.ru0, P.ru1, P.br2, P.br3], r); stains(0, 0, W, fy, r, 8); shade(0, 0, W, fy);
    pipeH(0, 8, W, 6, [P.st1, P.st2, P.st3, P.st5]);
    // corde à linge
    cable(0, 40, W, 44, 14, P.paper3);
    const cl = [[60, P.red], [92, P.white], [150, P.blue2], [200, P.amber], [300, P.green2], [338, P.pink], [420, P.white]];
    for (const [x, col] of cl) { const yy = 40 + 4 * (x / W) + 14 * 4 * (x / W) * (1 - x / W); if (col === P.white || col === P.blue2) { R(x, yy, 16, 12, col); R(x - 3, yy, 4, 6, col); R(x + 15, yy, 4, 6, col); } else { R(x, yy, 5, 12, col); R(x, yy + 10, 8, 3, col); } R(x + 1, yy - 1, 2, 3, P.wd3); }
    // photos et dessins
    for (let i = 0; i < 4; i++) { const x = 220 + i * 20, y = fy - 110 + (i % 2) * 6; paper(x, y, 14, 12, P.white); R(x + 2, y + 2, 10, 7, [P.blue2, P.ka3, P.ru3, P.teal][i]); disc(x + 7, y + 5, 2, '#d0a080'); }
    drawing(320, fy - 132, 9); drawing(440, fy - 126, 21);
    tally(212, fy - 82, Math.max(0, e.day - 1));
  },
  front(W, h, e, r) {
    const fy = floorY(h), gy = fy + 12;
    floor(0, fy, W, h, r, [P.br0, P.br1, P.br2]);
    for (let k = 0; k < W; k += 16) R(k, fy, 1, h - fy, P.br0); // parquet
    bunk(226, gy, 96, rng(5), e.night); bunk(338, gy, 96, rng(11), e.night);
    // valise, ours, caisse-chevet
    R(232, gy - 10, 26, 10, P.ru2); R(232, gy - 10, 26, 1, P.ru4); R(242, gy - 12, 6, 2, P.ink);
    disc(452, gy - 22, 4, P.ru3); disc(452, gy - 13, 6, P.ru3); px(450, gy - 23, P.ink); px(454, gy - 23, P.ink); disc(448, gy - 26, 1, P.ru3); disc(456, gy - 26, 1, P.ru3);
    crate(466, gy - 20, 28, 20);
  },
  lamps: (W, h, e) => (e.night ? [{ x: 480, y: floorY(h) - 12, r: 80, col: 'fire', keep: true }, { x: 330, y: floorY(h) - 60, r: 190, col: 'cold', keep: true, k0: 0.45 }] : [{ x: 120, y: 30, r: 140 }, { x: 480, y: floorY(h) - 12, r: 60, col: 'fire', keep: true }]),
  animFront(W, h, t, e) {
    const gy = floorY(h) + 12, f = Math.sin(t / 90) + Math.sin(t / 37);
    R(478, gy - 30, 4, 10, P.paper); R(479, gy - 34 - (f > 0.5 ? 1 : 0), 2, 4, P.orange); px(479, gy - 35 - (f > 0.5 ? 1 : 0), P.yellow);
    if (e.night) for (let k = 0; k < 3; k++) { const p = (t / 2600 + k / 3) % 1; T('z', 290 + k * 30 + Math.sin(t / 500 + k) * 4, gy - 50 - p * 30 - (k % 2) * 30, `rgba(220,230,255,${(1 - p) * 0.9})`, 1 + (p > 0.5 ? 1 : 0)); }
  },
};
ROOMS.sas = {
  dark: 0.5,
  back(W, h, e, r) {
    const fy = floorY(h), cx = 360, cy = fy - 74, rad = 66;
    plates(0, 0, W, fy, [P.st1, P.st2, P.st3, P.st4], r, 72, 48); stains(0, 0, W, fy, r, 10, 0.2); shade(0, 0, W, fy);
    pipeH(0, 8, W, 7, [P.st1, P.st2, P.st3, P.st5], 70);
    // porte blindée ronde
    for (let k = 0; k < 10; k++) { c.globalAlpha = 1; ring(cx, cy, rad + 10 - k, k < 3 ? P.ink : (Math.floor(k / 2) % 2 ? P.amber : P.ink)); }
    disc(cx, cy, rad, P.st3); ring(cx, cy, rad, P.st5, 2); ring(cx, cy, rad - 14, P.st2, 3); ring(cx, cy, rad - 30, P.st2, 2);
    for (let k = 0; k < 16; k++) { const a = (k * 6.283) / 16; disc(cx + Math.cos(a) * (rad - 7), cy + Math.sin(a) * (rad - 7), 2, P.st5); }
    R(cx - rad - 16, cy - 30, 12, 18, P.st2); R(cx - rad - 16, cy + 12, 12, 18, P.st2); // gonds
    valve(cx, cy, 24, P.red); valve(cx, cy, 23, '#ff5a4a');
    // dégâts selon la sécurité
    const dmg = e.security < 25 ? 3 : e.security < 50 ? 2 : e.security < 70 ? 1 : 0;
    for (let i = 0; i < dmg * 3; i++) { const a = hash(i) * 6.283, d = hash(i + 9) * (rad - 10); c.globalAlpha = 0.55; disc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 3 + (i % 3), P.st1); c.globalAlpha = 1; px(cx + Math.cos(a) * d - 1, cy + Math.sin(a) * d - 2, P.st5); }
    if (dmg >= 2) { const rr = rng(3); crack(cx + rad + 8, cy - 40, 40, rr); crack(cx - rad - 6, cy - 50, 30, rr); crack(200, 30, 50, rr); }
    if (dmg >= 3) for (let i = 0; i < 3; i++) { const y = cy - 30 + i * 26; c.save(); c.translate(cx, y); c.rotate((i - 1) * 0.12); R(-rad - 12, -5, rad * 2 + 24, 10, P.wd2); R(-rad - 12, -5, rad * 2 + 24, 2, P.wd3); px(-rad - 6, 0, P.st5); px(rad + 6, 0, P.st5); c.restore(); }
    // panneau, crochets et masques à gaz
    sign(160, fy - 150, 90, 28, 'SAS', P.amber, P.ink, 2);
    sign(150, fy - 116, 110, 14, 'FERMEZ LA PORTE !', P.ink, P.amber);
    R(180, fy - 92, 80, 4, P.wd2);
    for (let i = 0; i < 3; i++) { const mx = 188 + i * 26; R(mx + 4, fy - 88, 2, 6, P.st4); disc(mx + 5, fy - 74, 8, P.ka3); disc(mx + 2, fy - 76, 3, P.st1); disc(mx + 8, fy - 76, 3, P.st1); R(mx + 2, fy - 69, 6, 7, P.st2); disc(mx + 5, fy - 62, 3, P.st3); }
    // digicode
    R(448, fy - 92, 22, 32, P.st1); R(448, fy - 92, 22, 1, P.st4); for (let i = 0; i < 9; i++) R(452 + (i % 3) * 5, fy - 80 + Math.floor(i / 3) * 5, 3, 3, P.st4);
  },
  front(W, h, e, r) {
    const fy = floorY(h), gy = fy + 12;
    floor(0, fy, W, h, r, [P.st1, P.st2, P.st3]);
    hazard(280, fy + 2, 160, 5);
    R(330, gy - 4, 60, 8, P.st0); for (let k = 0; k < 60; k += 4) R(330 + k, gy - 4, 2, 8, P.st3); // grille
    for (let i = 0; i < 3; i++) { const bx = 200 + i * 22; R(bx, gy - 10, 7, 10, P.ink); R(bx + 8, gy - 10, 7, 10, P.ink); R(bx, gy - 2, 10, 3, P.ink); R(bx + 8, gy - 2, 10, 3, P.ink); }
  },
  lamps: (W, h) => [{ x: 120, y: 30, r: 140 }, { x: 360, y: 26, r: 150 }],
  animBack(W, h, t, e) {
    const fy = floorY(h), cr = e.crisis.includes('security'), blink = Math.floor(t / 350) % 2;
    const col = e.security > 50 ? P.green : e.security > 25 ? P.amber : P.red;
    R(453, fy - 88, 12, 5, cr && blink ? P.red3 : col);
    if (cr && Math.floor(t / 70) % 13 === 0) for (let k = 0; k < 10; k++) px(458 + (hash(k + t) - 0.5) * 20, fy - 70 + hash(k * 2 + t) * 20, P.yellow);
  },
};
ROOMS.radio = {
  dark: 0.6,
  back(W, h, e, r) {
    const fy = floorY(h);
    bricks(0, 0, W, fy, [P.ka0, P.ka1, P.ka2, P.ka3, P.ka4], r); stains(0, 0, W, fy, r, 8); shade(0, 0, W, fy);
    pipeH(0, 8, W, 6, [P.st1, P.st2, P.st3, P.st5]);
    // carte de la région avec épingles et ficelles
    const mx = 196, my = fy - 150; R(mx - 3, my - 3, 106, 76, P.wd1); R(mx, my, 100, 70, '#d8cfa8');
    for (let k = 0; k < 9; k++) line(mx + hash(k) * 100, my, mx + hash(k + 20) * 100, my + 70, '#b8c8a0');
    for (let k = 0; k < 5; k++) { c.globalAlpha = 0.5; disc(mx + 10 + hash(k + 40) * 80, my + 10 + hash(k + 50) * 50, 6 + k, '#a8c090'); c.globalAlpha = 1; }
    R(mx + 70, my, 3, 70, '#7aa8d0');
    const pins = [[mx + 20, my + 20], [mx + 74, my + 14], [mx + 54, my + 50], [mx + 86, my + 58]];
    for (let i = 1; i < pins.length; i++) line(pins[0][0], pins[0][1], pins[i][0], pins[i][1], P.red);
    for (const [x, y] of pins) { R(x - 1, y - 1, 3, 3, P.red); px(x, y - 1, P.white); }
    paper(310, fy - 140, 30, 22, P.yellow); T('QRZ ?', 312, fy - 136, P.ink);
    paper(312, fy - 110, 26, 18, P.white); scribble(314, fy - 106, 20, 4, r);
    // câble d'antenne qui descend du plafond
    R(440, 0, 2, fy - 90, P.ink); R(441, 0, 1, fy - 90, P.st2);
  },
  front(W, h, e, r) {
    const fy = floorY(h), gy = fy + 12;
    floor(0, fy, W, h, r, [P.st0, P.st1, P.st2]);
    table(300, gy, 186, 38);
    chair(262, gy);
    // poste radio
    const rx = 318, ry = gy - 38 - 50;
    R(rx, ry, 140, 50, P.ru2); R(rx, ry, 140, 2, P.ru4); R(rx, ry + 48, 140, 2, P.ru0); R(rx + 2, ry + 2, 2, 46, P.ru3);
    R(rx + 8, ry + 8, 46, 26, P.ink);
    R(rx + 62, ry + 8, 30, 12, P.ink); // fréquence
    for (let i = 0; i < 2; i++) { disc(rx + 106 + i * 18, ry + 16, 7, P.st3); ring(rx + 106 + i * 18, ry + 16, 7, P.st1); }
    for (let i = 0; i < 6; i++) R(rx + 62 + i * 5, ry + 26, 3, 6, P.st5);
    R(rx + 8, ry + 38, 124, 6, P.ru1); for (let k = 0; k < 124; k += 3) R(rx + 8 + k, ry + 38, 1, 6, P.ru0);
    R(rx + 120, ry - 18, 2, 18, P.st4); // micro
    disc(rx + 121, ry - 22, 4, P.st2);
    // casque, tasse, papiers
    ring(rx + 30, gy - 44, 8, P.ink, 2); R(rx + 20, gy - 44, 5, 6, P.ink); R(rx + 36, gy - 44, 5, 6, P.ink);
    mug(470, gy - 44, P.amber);
    R(200, gy + 4, 12, 8, P.white); R(214, gy + 10, 10, 6, P.paper);
  },
  lamps: (W, h) => [{ x: 380, y: floorY(h) - 120, r: 110 }, { x: 80, y: 30, r: 100, dim: 0.6 }],
  animFront(W, h, t, e) {
    const gy = floorY(h) + 12, rx = 318, ry = gy - 88;
    // oscilloscope
    R(rx + 9, ry + 9, 44, 24, P.ink);
    for (let i = 0; i < 44; i++) { const y = ry + 21 + Math.sin(i * 0.45 + t / 110) * (3 + 5 * Math.abs(Math.sin(t / 1300))) + (hash(i + Math.floor(t / 80)) - 0.5) * 3; px(rx + 9 + i, y, P.green); }
    for (let k = 0; k < 44; k += 11) R(rx + 9 + k, ry + 9, 1, 24, '#0f2a12');
    // fréquence qui défile
    const f = (1455 + Math.floor(t / 260) % 40 * 2.5).toFixed(1);
    T(f, rx + 64, ry + 10, P.red, 1);
    // vu-mètres
    for (let i = 0; i < 6; i++) { const v = (Math.sin(t / 150 + i) + 1) / 2; R(rx + 62 + i * 5, ry + 26 + 6 - v * 6, 3, v * 6, v > 0.8 ? P.red : P.green); }
  },
};
ROOMS.cuisine = {
  dark: 0.45,
  back(W, h, e, r) {
    const fy = floorY(h);
    bricks(0, 0, W, fy - 96, WARM, r); stains(0, 0, W, fy - 96, r, 6);
    tiles(0, fy - 96, W, 96, r);
    shade(0, 0, W, fy);
    pipeH(0, 8, W, 6);
    // ardoise du menu
    R(160, fy - 150, 80, 44, P.wd2); R(164, fy - 146, 72, 36, '#1e2a24');
    T('MENU', 182, fy - 143, P.white);
    const menus = ['RAVIOLIS', 'RAVIOLIS (2)', 'RAVIOLIS ?', 'SURPRISE', 'RAVIOLIS !', 'PÂTES', 'SOUPE'];
    TC(e.food < 20 ? 'RIEN.' : menus[(e.day - 1) % menus.length], 200, fy - 128, P.yellow);
    // barre d'ustensiles
    R(300, fy - 112, 120, 3, P.st4);
    for (let i = 0; i < 6; i++) { const ux = 306 + i * 19; R(ux, fy - 109, 1, 6, P.st5); if (i % 3 === 0) { R(ux - 1, fy - 103, 3, 14, P.st4); disc(ux, fy - 88, 4, P.st4); } else if (i % 3 === 1) { disc(ux, fy - 96, 6, P.st2); R(ux - 1, fy - 103, 2, 4, P.st5); } else { R(ux - 1, fy - 103, 2, 12, P.wd3); R(ux - 3, fy - 91, 6, 6, P.st4); } }
    // étagère à épices / conserves (suit la nourriture)
    R(430, fy - 140, 60, 4, P.wd2);
    const n = Math.round((Math.max(0, e.food) / 100) * 8);
    for (let i = 0; i < n; i++) jar(432 + i * 7, fy - 149, [P.red2, P.orange, P.green2, P.amber][i % 4]);
  },
  front(W, h, e, r) {
    const fy = floorY(h), gy = fy + 12;
    floor(0, fy, W, h, r, [P.st1, '#3a3a36', P.st3]);
    for (let i = 0; i < W; i += 16) for (let j = fy; j < h; j += 16) if (((i + j) / 16) % 2 < 1) A(i, j, 16, 16, 0.12);
    // plan de travail
    R(240, gy - 40, 250, 40, P.st2); R(240, gy - 40, 250, 4, P.st4); R(240, gy - 40, 250, 1, P.st6);
    for (let k = 0; k < 4; k++) { R(250 + k * 60, gy - 32, 52, 28, P.st3); R(250 + k * 60 + 22, gy - 22, 8, 2, P.st5); }
    A(240, gy, 252, 3, 0.45);
    // réchaud et marmite
    R(316, gy - 44, 50, 4, P.ink); for (const bx of [326, 352]) { ring(bx, gy - 44, 6, P.st4); }
    R(312, gy - 66, 30, 22, P.st4); R(310, gy - 66, 34, 3, P.st5); R(306, gy - 60, 6, 3, P.st4); R(342, gy - 60, 6, 3, P.st4); R(314, gy - 50, 26, 1, P.st3);
    // évier
    R(420, gy - 44, 46, 4, P.st5); R(424, gy - 44, 38, 2, P.st1); R(440, gy - 62, 3, 18, P.st5); R(440, gy - 62, 10, 3, P.st5);
    // conserves (nourriture) et cruches (eau)
    const nc = Math.round((Math.max(0, e.food) / 100) * 6);
    for (let i = 0; i < nc; i++) can(250 + i * 8, gy - 48, [P.red2, P.orange, P.green2][i % 3]);
    const nw = Math.round((Math.max(0, e.water) / 100) * 3);
    for (let i = 0; i < nw; i++) { R(372 + i * 14, gy - 56, 10, 14, '#7ac4ffc0'); R(374 + i * 14, gy - 60, 6, 4, '#7ac4ffc0'); R(372 + i * 14, gy - 56, 10, 1, P.white); }
  },
  lamps: (W, h) => [{ x: 120, y: 30, r: 140 }, { x: 340, y: 30, r: 170 }],
  animFront(W, h, t, e) {
    const gy = floorY(h) + 12;
    for (const bx of [326, 352]) for (let k = 0; k < 4; k++) px(bx - 3 + k * 2, gy - 45 - (hash(k + Math.floor(t / 70)) * 2 | 0), hash(k + Math.floor(t / 90)) < 0.5 ? P.blue : '#9ad0ff');
    if (e.food > 0) for (let k = 0; k < 6; k++) { const p = (t / 1800 + k / 6) % 1; A(316 + hash(k) * 22 + Math.sin(t / 400 + k) * 4 * p, gy - 70 - p * 40, 2 + p * 5, 2 + p * 5, 0.35 * (1 - p), P.white); }
    const d = (t % 2000) / 2000; if (d < 0.5) R(447, gy - 58 + d * 28, 1, 2, '#8ac8ff');
  },
};
ROOMS.couloir = {
  dark: 0.55,
  back(W, h, e, r) {
    const fy = floorY(h);
    plates(0, 0, W, fy, ['#3a3a30', '#5a5a48', '#66664f', '#7a7a60'], r, 80, 40);
    R(0, fy - 62, W, 10, P.amber); R(0, fy - 52, W, 2, P.ink); hazard(0, fy - 66, W, 4);
    stains(0, 0, W, fy, r, 14, 0.2); shade(0, 0, W, fy, 0.6, 0.4);
    pipeH(0, 6, W, 8); pipeH(0, 18, W, 6, [P.st1, P.st2, P.st3, P.st5], 100); pipeH(0, 28, W, 5, [P.ka1, P.ka2, P.ka4, P.ka5], 140);
    for (const [dx, lab] of [[110, 'DORTOIR'], [300, 'RÉSERVE']]) {
      R(dx, fy - 110, 54, 110, P.st1); R(dx + 4, fy - 106, 46, 106, P.st3); R(dx + 4, fy - 106, 46, 1, P.st5); R(dx + 40, fy - 56, 6, 4, P.st5);
      for (let k = 0; k < 3; k++) R(dx + 8, fy - 96 + k * 30, 38, 22, P.st2);
      sign(dx - 4, fy - 128, 62, 14, lab, P.paper, P.ink);
    }
    T('GÉNÉRATEUR', 384, fy - 92, P.paper2); R(384, fy - 82, 72, 1, P.paper3); R(462, fy - 89, 8, 2, P.paper2); for (let k = 0; k < 4; k++) R(468 + k, fy - 91 + k, 1, 6 - k * 2, P.paper2);
    // extincteur, boîte à fusibles
    R(232, fy - 64, 10, 28, P.red); R(232, fy - 64, 3, 28, '#ff5a4a'); R(234, fy - 70, 6, 6, P.ink); R(240, fy - 68, 6, 2, P.ink); sign(226, fy - 84, 22, 10, 'FEU', P.red, P.white);
    R(430, fy - 130, 40, 30, P.st2); R(430, fy - 130, 40, 1, P.st4); for (let k = 0; k < 4; k++) R(434 + k * 9, fy - 124, 5, 8, P.ink);
  },
  front(W, h, e, r) {
    const fy = floorY(h);
    floor(0, fy, W, h, r, [P.st1, P.st2, P.st3], { stains: 5 });
    R(220, fy + 14, 40, 10, P.st0); for (let k = 0; k < 40; k += 4) R(220 + k, fy + 14, 2, 10, P.st3);
  },
  lamps: (W, h) => [{ x: 70, y: 46, r: 100 }, { x: 250, y: 46, r: 100, bad: true }, { x: 430, y: 46, r: 100 }],
  animBack(W, h, t, e) { for (let k = 0; k < 6; k++) { const p = (t / 1500 + k / 6) % 1; A(360 + p * 30 + Math.sin(t / 300 + k) * 3, 20 + p * 10, 2 + p * 6, 2 + p * 4, 0.3 * (1 - p), P.white); } },
};
ROOMS.piece = {
  dark: 0.86,
  back(W, h, e, r) {
    const fy = floorY(h), dx = 300, dw = 84;
    bricks(0, 0, W, fy, [P.black, P.br0, P.br1, P.br2, P.br3], r, { crack: 0.03, chip: 0.12 }); stains(0, 0, W, fy, r, 18, 0.3); shade(0, 0, W, fy, 0.7, 0.5);
    cobweb(0, 0, 40, false); cobweb(W, 0, 46, true); cobweb(dx - 2, fy - 136, 18, false);
    // porte interdite
    R(dx - 6, fy - 140, dw + 12, 140, P.ink); R(dx, fy - 134, dw, 134, P.wd1);
    for (let k = 0; k < dw; k += 12) R(dx + k, fy - 134, 1, 134, P.wd0);
    for (const yy of [fy - 116, fy - 60]) { R(dx, yy, dw, 8, P.st2); R(dx, yy, dw, 1, P.st4); for (let k = 6; k < dw; k += 16) px(dx + k, yy + 4, P.st5); }
    T('P.I.', dx + 24, fy - 100, P.red2, 2);
    // chaînes et cadenas
    for (let k = 0; k < 20; k++) { const t2 = k / 19; ring(dx + t2 * dw, fy - 120 + t2 * 90, 2, P.st4); ring(dx + dw - t2 * dw, fy - 120 + t2 * 90, 2, P.st4); }
    R(dx + dw / 2 - 7, fy - 78, 14, 12, P.amber); ring(dx + dw / 2, fy - 80, 5, P.st5, 2); R(dx + dw / 2 - 1, fy - 74, 2, 4, P.ink);
    sign(150, fy - 120, 110, 16, "DÉFENSE D'ENTRER", P.red, P.white);
  },
  front(W, h, e, r) {
    const fy = floorY(h), gy = fy + 12;
    floor(0, fy, W, h, r, [P.black, P.st0, P.st1]);
    // meubles sous des draps
    for (const [x, w, hh] of [[160, 50, 40], [420, 60, 52]]) { A(x - 2, gy - 3, w + 6, 5, 0.5); R(x, gy - hh, w, hh, '#b0a890'); R(x + 3, gy - hh - 4, w - 6, 5, '#c8c0a8'); for (let k = 8; k < w; k += 13) R(x + k, gy - hh, 2, hh, '#968e78'); R(x - 2, gy - 6, w + 4, 6, '#a8a088'); }
    chair(250, gy, false, true);
  },
  lamps: (W, h) => [{ x: 342, y: floorY(h) + 2, r: 120, col: 'eerie', keep: true }],
  animFront(W, h, t, e) {
    const fy = floorY(h), p = 0.5 + 0.5 * Math.sin(t / 700);
    A(302, fy - 3, 80, 3, 0.4 + 0.5 * p, '#b8ff9a');
    // deux yeux dans le noir, de temps en temps
    const cyc = t % 11000;
    if (cyc > 9000 && cyc < 10500 && !(cyc > 9700 && cyc < 9800)) { R(70, fy - 60, 3, 2, P.yellow); R(80, fy - 60, 3, 2, P.yellow); }
  },
};
function sky(W, h, r, t0 = 0) {
  const g = c.createLinearGradient(0, 0, 0, h * 0.8);
  g.addColorStop(0, '#1a0a10'); g.addColorStop(0.45, '#5a1a14'); g.addColorStop(0.8, '#b0461c'); g.addColorStop(1, '#e07a2a');
  c.fillStyle = g; c.fillRect(0, 0, W, h);
  for (let j = 0; j < h * 0.7; j += 4) A(0, j + (hash(j) * 3 | 0), W, 1, 0.08, P.black);
  c.globalAlpha = 0.5; disc(W - 90, Math.round(h * 0.3), 18, '#ffb060'); c.globalAlpha = 0.25; disc(W - 90, Math.round(h * 0.3), 30, '#ff8030'); c.globalAlpha = 1;
}
function skyline(W, base, r, col, minH, maxH, winCol) {
  for (let x = -10; x < W + 20;) {
    const w = 18 + Math.floor(r() * 34), hh = minH + Math.floor(r() * (maxH - minH));
    R(x, base - hh, w, hh, col);
    // bords cassés
    for (let k = 0; k < w; k += 3) R(x + k, base - hh - Math.floor(r() * 6), 3, 6, col);
    if (r() < 0.3) R(x + w / 2, base - hh - 14, 2, 14, col);
    if (winCol) for (let wy = base - hh + 6; wy < base - 6; wy += 8) for (let wx = x + 3; wx < x + w - 4; wx += 6) if (r() < 0.08) R(wx, wy, 2, 3, winCol);
    x += w + Math.floor(r() * 6);
  }
}
ROOMS.dehors = {
  dark: 0, outdoor: true,
  back(W, h, e, r) {
    const fy = floorY(h);
    sky(W, h, r);
    skyline(W, fy - 10, rng(4), '#3a1a18', 20, 70, P.orange);
    skyline(W, fy, rng(8), '#1e0e0c', 10, 44, null);
  },
  front(W, h, e, r) {
    const fy = floorY(h), gy = fy + 14;
    R(0, fy, W, h - fy, '#2a1a16'); for (let i = 0; i < 300; i++) px(r() * W, fy + r() * (h - fy), r() < 0.5 ? '#4a3026' : '#1a0e0c');
    R(0, fy, W, 2, '#4a2a20');
    // arbre mort
    R(60, fy - 80, 5, 82, P.black); line(62, fy - 60, 40, fy - 90, P.black); line(62, fy - 70, 84, fy - 98, P.black); line(48, fy - 78, 40, fy - 96, P.black); line(76, fy - 88, 92, fy - 92, P.black);
    // clôture cassée
    for (let k = 0; k < 8; k++) { const x = 130 + k * 22; if (k === 3 || k === 5) continue; R(x, fy - 26 + (k % 2) * 4, 4, 28 - (k % 2) * 4, '#2a1a12'); } R(130, fy - 20, 70, 3, '#2a1a12'); line(200, fy - 18, 270, fy - 8, '#2a1a12');
    // trappe du bunker
    const hx = 380; R(hx - 46, gy - 14, 92, 14, P.st2); R(hx - 46, gy - 14, 92, 2, P.st4); hazard(hx - 46, gy - 4, 92, 4);
    R(hx - 34, gy - 22, 68, 10, P.st3); R(hx - 34, gy - 22, 68, 2, P.st5); valve(hx, gy - 26, 9, P.red);
  },
  lamps: () => [],
  animBack(W, h, t, e) {
    const fy = floorY(h);
    for (const [sx, sp] of [[120, 1], [300, 1.3], [440, 0.8]]) for (let k = 0; k < 7; k++) { const p = (t / (5000 / sp) + k / 7) % 1; c.globalAlpha = 0.35 * (1 - p); disc(sx + p * 40 + Math.sin(k + t / 2000) * 6, fy - 30 - p * 140, 5 + p * 18, '#2a1a1a'); } c.globalAlpha = 1;
  },
  animFront(W, h, t, e) { for (let k = 0; k < 24; k++) { const p = (t / 7000 + hash(k)) % 1; R(hash(k + 3) * W + Math.sin(t / 900 + k) * 10, h - p * h, 1, 1, hash(k + 7) < 0.5 ? P.orange : P.yellow); } for (let k = 0; k < 30; k++) { const p = (t / 9000 + hash(k + 50)) % 1; px(hash(k + 60) * W + p * 40, p * h, '#8a7a70'); } },
};
ROOMS.toit = {
  dark: 0, outdoor: true,
  back(W, h, e, r) { const fy = floorY(h); sky(W, h, r); skyline(W, fy - 4, rng(14), '#3a1a18', 16, 60, P.orange); },
  front(W, h, e, r) {
    const fy = floorY(h), gy = fy + 14;
    R(0, fy - 10, W, h - fy + 10, P.st2); R(0, fy - 10, W, 2, P.st4); hazard(0, fy - 4, W, 5); for (let i = 0; i < 200; i++) px(r() * W, fy + r() * (h - fy), r() < 0.5 ? P.st1 : P.st3);
    // mât d'antenne
    R(300, fy - 150, 4, 140, P.st4); for (let k = 0; k < 140; k += 10) { line(300, fy - 150 + k, 304, fy - 140 + k, P.st3); }
    line(302, fy - 150, 250, fy - 10, P.st3); line(302, fy - 150, 360, fy - 10, P.st3);
    // sacs de sable
    for (let k = 0; k < 5; k++) sack(160 + k * 18, fy - 24, 20, 12); for (let k = 0; k < 4; k++) sack(169 + k * 18, fy - 34, 20, 12);
    // parabole
    R(420, fy - 40, 4, 30, P.st4); disc(424, fy - 52, 14, P.st5); disc(426, fy - 52, 11, P.st4); line(424, fy - 52, 440, fy - 60, P.st3);
    R(60, gy - 18, 70, 16, P.st3); R(60, gy - 18, 70, 2, P.st5); valve(95, gy - 22, 8, P.red);
  },
  lamps: () => [],
  animBack: (...a) => ROOMS.dehors.animBack(...a),
  animFront(W, h, t, e) { ROOMS.dehors.animFront(W, h, t, e); const fy = floorY(h); R(300, fy - 156, 4, 5, Math.floor(t / 600) % 2 ? P.red : P.red3); },
};
export const ROOM_NAMES = Object.keys(ROOMS);

// ── Couches en cache ──
const cache = new Map();
function layer(name, part, W, h, e) {
  const k = `${name}|${part}|${W}x${h}|${stateKey(e)}`;
  let cv = cache.get(k);
  if (cv) { cache.delete(k); cache.set(k, cv); return cv; }
  cv = document.createElement('canvas'); cv.width = W; cv.height = h;
  const old = c; c = cv.getContext('2d');
  const room = ROOMS[name];
  room[part](W, h, e, rng(name.length * 977 + (part === 'back' ? 1 : 2)));
  c = old;
  cache.set(k, cv);
  while (cache.size > 40) cache.delete(cache.keys().next().value);
  return cv;
}
let lightCv = null;
function lightLayer(W, h) { if (!lightCv) lightCv = document.createElement('canvas'); if (lightCv.width !== W || lightCv.height !== h) { lightCv.width = W; lightCv.height = h; } return lightCv; }
const LCOL = { warm: [255, 200, 110], fire: [255, 150, 60], eerie: [150, 255, 140], cold: [170, 210, 255], red: [255, 40, 30] };

// Dessine une salle complète dans ctx (w×h) à l'instant t, selon l'état e du bunker. fx.reduced : sans travelling ni particules.
export function drawRoom(ctx, name, w, h, t, e, fx = {}) {
  if (!ROOMS[name]) name = 'commune';
  const room = ROOMS[name], W = w + PAD * 2;
  const pan = fx.reduced || fx.still ? 0 : Math.sin(t / 5200) * PAD * 0.8;
  const old = c; c = ctx;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(layer(name, 'back', W, h, e), Math.round(-PAD + pan * 0.5), 0);
  ctx.save(); ctx.translate(Math.round(-PAD + pan * 0.5), 0); room.animBack?.(W, h, t, e); ctx.restore();
  ctx.drawImage(layer(name, 'front', W, h, e), Math.round(-PAD + pan), 0);
  ctx.save(); ctx.translate(Math.round(-PAD + pan), 0); room.animFront?.(W, h, t, e);
  // ── lumière ──
  const en = Math.max(0, Math.min(100, e.energy)) / 100, cut = e.crisis.includes('energy');
  const lamps = (room.lamps(W, h, e) || []).map((L) => {
    if (L.keep) return { ...L, on: true, k: L.k0 || 1 };
    let k = (0.55 + 0.45 * en) * (L.dim || 1);
    const n = Math.floor(t / 70) + L.x;
    const flick = (L.bad ? 0.08 : 0) + (en < 0.35 ? 0.12 : 0.015);
    let on = !cut && hash(n) > flick;
    if (e.night) on = false;
    if (on && hash(n * 3) < 0.05) k *= 0.8;
    return { ...L, on, k };
  });
  if (!room.outdoor) {
    for (const L of lamps) if (!L.keep && L.y < floorY(h) - 30) lampFixture(L.x, L.y - 12, L.on, L.k, P.amber, L.y > 40 ? L.y - 24 : 0);
    const dark = Math.min(e.night || name === 'piece' ? 0.92 : 0.8, room.dark + (1 - en) * 0.25 + (e.night ? 0.3 : 0));
    const lc = lightLayer(W, h), l = lc.getContext('2d');
    l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, W, h);
    l.fillStyle = `rgba(4,3,8,${dark})`; l.fillRect(0, 0, W, h);
    l.globalCompositeOperation = 'destination-out';
    const beacons = [];
    if (cut || e.crisis.length) beacons.push({ x: W - 60, y: 40, r: 220, col: 'red', k: 0.5 + 0.5 * Math.max(0, Math.sin(t / 180)) });
    for (const L of [...lamps, ...beacons]) {
      if (L.on === false) continue;
      const r = L.r * (0.85 + 0.15 * L.k);
      const g = l.createRadialGradient(L.x, L.y, 0, L.x, L.y, r);
      g.addColorStop(0, `rgba(0,0,0,${0.95 * L.k})`); g.addColorStop(0.45, `rgba(0,0,0,${0.55 * L.k})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      l.fillStyle = g; l.fillRect(L.x - r, L.y - r, r * 2, r * 2);
    }
    ctx.drawImage(lc, 0, 0);
    // halos colorés (additif)
    ctx.globalCompositeOperation = 'lighter';
    for (const L of [...lamps, ...beacons]) {
      if (L.on === false) continue;
      const [rr, gg, bb] = LCOL[L.col || 'warm'], r = L.r * 0.6;
      const g = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, r);
      g.addColorStop(0, `rgba(${rr},${gg},${bb},${0.28 * L.k})`); g.addColorStop(1, `rgba(${rr},${gg},${bb},0)`);
      ctx.fillStyle = g; ctx.fillRect(L.x - r, L.y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    // poussière dans la lumière
    if (!fx.reduced) for (const L of lamps) {
      if (!L.on || L.keep) continue;
      for (let i = 0; i < 9; i++) {
        const s = L.x * 7 + i, p = (t / (9000 + hash(s) * 6000) + hash(s + 1)) % 1;
        const x = L.x + (hash(s + 2) - 0.5) * L.r * 0.9 + Math.sin(t / 1700 + i) * 6, y = L.y + p * L.r * 0.8;
        ctx.globalAlpha = 0.5 * Math.sin(p * Math.PI) * L.k; ctx.fillStyle = '#ffe8c0'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
      ctx.globalAlpha = 1;
    }
  } else {
    // dehors : lueur des incendies qui respire
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,90,30,${0.06 + 0.04 * Math.sin(t / 900)})`; ctx.fillRect(0, 0, W, h);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
  // étalonnage selon le moral : froid quand ça va mal, chaud quand ça va bien
  if (e.morale < 35) { ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = `rgba(40,80,160,${(35 - e.morale) / 60})`; ctx.fillRect(0, 0, w, h); ctx.globalCompositeOperation = 'source-over'; }
  else if (e.morale > 75) { ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = 'rgba(255,170,80,0.25)'; ctx.fillRect(0, 0, w, h); ctx.globalCompositeOperation = 'source-over'; }
  // vignette
  const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  ctx.restore();
  c = old;
}
