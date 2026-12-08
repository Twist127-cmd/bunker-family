// Framebuffer 240×280 RGB565 (format natif du LCD ESP32) + primitives de dessin.
// Le web convertit ce buffer en pixels canvas ; le firmware l'envoie au LCD.
import { glyph, measure } from './font.js';
import { normalizeExpr } from '../core/expressions.js';

export const W = 240, H = 280;
export const rgb = (r, g, b) => ((r & 0xf8) << 8) | ((g & 0xfc) << 3) | (b >> 3);
export const hex = (h) => rgb(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16));

// Palette UI (direction artistique : kaki/acier, rouille, orange voyant, phosphore, rouge alarme, sépia)
export const COL = {
  black: hex('#0b0a0a'), ink: hex('#1a1210'), steel0: hex('#1d2124'), steel1: hex('#2c3236'), steel2: hex('#454d52'), steel3: hex('#6b7479'),
  kaki0: hex('#232a1c'), kaki1: hex('#39432c'), kaki2: hex('#58653f'), rust0: hex('#3a1f14'), rust1: hex('#6b3420'), rust2: hex('#9a5130'),
  brick0: hex('#2a1a14'), brick1: hex('#4a2c20'), brick2: hex('#5e3826'), mortar: hex('#1c1310'),
  orange: hex('#ff9a1f'), amber: hex('#ffc94a'), yellow: hex('#ffe17a'), sepia: hex('#e8cf9a'), paper: hex('#f1e2bd'), paper2: hex('#d9c495'),
  phos: hex('#7dff7a'), phos2: hex('#2f8f3a'), red: hex('#e2342b'), red2: hex('#7d1712'), white: hex('#f6f0e2'), grey: hex('#9a9890'), blue: hex('#5ab4ff'),
  frame: hex('#c08a3e'), frame2: hex('#7a5222'), frameHi: hex('#f0c070'),
};
export const RES_COL = { food: hex('#e0a040'), water: hex('#4aa8ff'), energy: hex('#ffe14a'), morale: hex('#ff6a8a'), security: hex('#8fd16a') };

export class Framebuffer {
  constructor() { this.px = new Uint16Array(W * H); this.clip = [0, 0, W, H]; }
  setClip(x, y, w, h) { this.clip = [Math.max(0, x), Math.max(0, y), Math.min(W, x + w), Math.min(H, y + h)]; }
  noClip() { this.clip = [0, 0, W, H]; }
  clear(c) { this.px.fill(c); }
  pset(x, y, c) { x |= 0; y |= 0; const k = this.clip; if (x >= k[0] && y >= k[1] && x < k[2] && y < k[3]) this.px[y * W + x] = c; }
  fill(x, y, w, h, c) {
    x |= 0; y |= 0; w |= 0; h |= 0;
    const k = this.clip;
    const x0 = Math.max(k[0], x), y0 = Math.max(k[1], y), x1 = Math.min(k[2], x + w), y1 = Math.min(k[3], y + h);
    for (let j = y0; j < y1; j++) this.px.fill(c, j * W + x0, j * W + x1);
  }
  rect(x, y, w, h, c) { this.fill(x, y, w, 1, c); this.fill(x, y + h - 1, w, 1, c); this.fill(x, y, 1, h, c); this.fill(x + w - 1, y, 1, h, c); }
  // tramage 50 % (assombrir / ombres sans alpha : économique sur ESP32)
  dither(x, y, w, h, c, phase = 0) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (((i + j + phase) & 1) === 0) this.pset(i, j, c);
  }
  blitBuf(buf, bw, bh, x, y) {
    for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) this.pset(x + i, y + j, buf[j * bw + i]);
  }
  text(str, x, y, c, scale = 1, shadow = -1) {
    let cx = x;
    for (const ch of str) {
      const g = glyph(ch);
      for (let k = 0; k < g.px.length; k += 2) {
        const px = cx + g.px[k] * scale, py = y + g.px[k + 1] * scale;
        if (shadow >= 0) { if (scale === 1) this.pset(px + 1, py + 1, shadow); else this.fill(px + scale >> 0, py + scale, scale, scale, shadow); }
        if (scale === 1) this.pset(px, py, c); else this.fill(px, py, scale, scale, c);
      }
      cx += (g.w + 1) * scale;
    }
    return cx;
  }
  // texte avec contour (titres)
  textOutline(str, x, y, c, oc, scale = 1) {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]]) this.text(str, x + dx, y + dy, oc, scale);
    this.text(str, x, y, c, scale);
  }
  textC(str, cx, y, c, scale = 1, shadow = -1) { this.text(str, cx - (measure(str, scale) >> 1), y, c, scale, shadow); }
  textR(str, rx, y, c, scale = 1) { this.text(str, rx - measure(str, scale), y, c, scale); }
  // cadre industriel (bord biseauté + rivets)
  panel(x, y, w, h, bg = COL.steel1, rivets = true) {
    this.fill(x, y, w, h, bg);
    this.rect(x, y, w, h, COL.ink);
    this.fill(x + 1, y + 1, w - 2, 1, COL.steel3);
    this.fill(x + 1, y + 1, 1, h - 2, COL.steel2);
    this.fill(x + 1, y + h - 2, w - 2, 1, COL.steel0);
    if (rivets && w > 20 && h > 12) for (const [rx, ry] of [[x + 3, y + 3], [x + w - 4, y + 3], [x + 3, y + h - 4], [x + w - 4, y + h - 4]]) { this.pset(rx, ry, COL.steel3); this.pset(rx + 1, ry + 1, COL.ink); }
  }
  // carte bronze (comme la planche de référence)
  card(x, y, w, h) {
    this.rect(x, y, w, h, COL.ink);
    this.rect(x + 1, y + 1, w - 2, h - 2, COL.frame);
    this.rect(x + 2, y + 2, w - 4, h - 4, COL.frame2);
    this.fill(x + 1, y + 1, w - 2, 1, COL.frameHi);
  }
  plate(str, cx, y, w) {
    const x = cx - (w >> 1);
    this.fill(x, y, w, 11, COL.paper);
    this.rect(x, y, w, 11, COL.ink);
    this.fill(x + 1, y + 9, w - 2, 1, COL.paper2);
    this.textC(str, cx, y + 1, COL.ink);
  }
  bar(x, y, w, h, v, max, c, bg = COL.steel0) {
    this.fill(x, y, w, h, bg);
    const f = Math.round((w * Math.max(0, Math.min(max, v))) / max);
    this.fill(x, y, f, h, c);
    if (h > 2) this.fill(x, y, f, 1, COL.white & c);
  }
}

// ── Icônes 8×8 ─────────────────────────────────────────────
const ICONS = {
  food: ['..####..', '.#oooo#.', '#oooooo#', '########', '#yyyyyy#', '#yyyyyy#', '#oooooo#', '.######.'],
  water: ['...#....', '...##...', '..#oo#..', '.#oooo#.', '#oooo#o#', '#ooooo##', '.#oooo#.', '..####..'],
  energy: ['....##..', '...##...', '..##....', '.######.', '....##..', '...##...', '..##....', '.#......'],
  morale: ['.##..##.', '#oo##oo#', '#oooooo#', '#oooooo#', '.#oooo#.', '..#oo#..', '...##...', '........'],
  security: ['.######.', '#oooooo#', '#oo##oo#', '#o####o#', '#oo##oo#', '.#oooo#.', '..#oo#..', '...##...'],
  hp: ['........', '..#..#..', '.##..##.', '########', '########', '.######.', '..####..', '...##...'],
  mood: ['.######.', '#......#', '#.#..#.#', '#......#', '#.#..#.#', '#..##..#', '#......#', '.######.'],
};
export function icon(fb, name, x, y, c) {
  const ic = ICONS[name]; if (!ic) return;
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const ch = ic[j][i];
    if (ch === '#') fb.pset(x + i, y + j, COL.ink);
    else if (ch === 'o') fb.pset(x + i, y + j, c);
    else if (ch === 'y') fb.pset(x + i, y + j, COL.yellow);
  }
  if (name === 'energy') for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) if (ic[j][i] === '#') fb.pset(x + i, y + j, c);
}

// ── Portraits (sprites indexés + patchs d'expression) ─────────────────
export class PortraitBank {
  constructor(data) {
    this.S = data.size; this.data = data; this.cache = {}; this.pal = {};
    for (const id in data.chars) this.pal[id] = data.chars[id].pal.map(([r, g, b]) => rgb(r, g, b));
  }
  has(id) { return !!this.data.chars[id]; }
  frame(id, name) {
    if (!name.includes('+')) name = normalizeExpr(name) || 'neutre';
    const key = id + ':' + name;
    if (this.cache[key]) return this.cache[key];
    const c = this.data.chars[id], S = this.S;
    const b = atobBytes(c.px);
    const idx = new Uint8Array(S * S);
    for (let i = 0; i < S * S; i++) idx[i] = i & 1 ? b[i >> 1] & 15 : b[i >> 1] >> 4;
    const apply = (p) => {
      if (!p || !p.w) return;
      const d = atobBytes(p.d);
      for (let q = 0; q < p.w * p.h; q++) idx[(p.y + Math.floor(q / p.w)) * S + p.x + (q % p.w)] = q & 1 ? d[q >> 1] & 15 : d[q >> 1] >> 4;
    };
    if (name.includes('+')) { for (const n of name.split('+')) apply(c.frames[normalizeExpr(n) || n]); }
    else apply(c.frames[name] || c.frames.neutre);
    return (this.cache[key] = idx);
  }
  // Dessine un portrait à l'échelle entière `scale` (2 = 112 px) ou réduit (scale 0.5 = 28 px)
  draw(fb, id, expr, x, y, scale = 1, opts = {}) {
    if (!this.has(id)) { fb.fill(x, y, this.S * scale, this.S * scale, COL.steel2); fb.textC('?', x + (this.S * scale >> 1), y + (this.S * scale >> 1) - 5, COL.white); return; }
    let name = normalizeExpr(expr) || 'neutre';
    const fr = this.data.chars[id].frames;
    if (opts.blink && fr.cligne && !['hilare', 'triste', 'mefiant'].includes(name)) name = name + '+cligne';
    else if (opts.talk) {
      // bouche qui parle : frame dédiée si elle existe, sinon alternance neutre ↔ heureux (planches dessinées)
      if (fr.parle && (name === 'neutre' || name === 'heureux')) name = 'neutre+parle';
      else if (name === 'neutre') name = 'heureux';
      else if (name === 'heureux') name = 'neutre';
    }
    const idx = this.frame(id, name), pal = this.pal[id], S = this.S;
    if (scale >= 1) {
      for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
        const c = pal[idx[j * S + i]];
        if (scale === 1) fb.pset(x + i, y + j, c); else fb.fill(x + i * scale, y + j * scale, scale, scale, c);
      }
    } else {
      const step = Math.round(1 / scale), n = Math.floor(S / step);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) fb.pset(x + i, y + j, pal[idx[(j * step + (step >> 1)) * S + i * step + (step >> 1)]]);
    }
    if (opts.dim) fb.dither(x, y, Math.floor(S * scale), Math.floor(S * scale), COL.black);
  }
}
function atobBytes(b64) {
  if (typeof Buffer !== 'undefined') return Buffer.from(b64, 'base64');
  const s = atob(b64), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// Convertit le framebuffer RGB565 en RGBA (canvas / PNG)
export function toRGBA(fb, out) {
  const p = fb.px;
  for (let i = 0; i < p.length; i++) {
    const v = p[i];
    const r = (v >> 11) & 31, g = (v >> 5) & 63, b = v & 31;
    out[i * 4] = (r << 3) | (r >> 2); out[i * 4 + 1] = (g << 2) | (g >> 4); out[i * 4 + 2] = (b << 3) | (b >> 2); out[i * 4 + 3] = 255;
  }
  return out;
}
