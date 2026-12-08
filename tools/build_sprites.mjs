// SPRITES PORTRAITS — source officielle : Info/Expression Sheet 1-3.png (expressions dessinées),
// en cohérence avec Info/Pixelart.png (casting visuel). Pipeline 100 % local :
//   1. découpe des 8 vignettes d'expression de chaque personnage (data/family/expression_sheets.json) ;
//   2. réduction 56×56 (moyenne de zone) + léger renfort de contraste ;
//   3. palette commune de 16 couleurs par personnage (median cut sur les 8 frames) → 4 bpp ;
//   4. stockage : frame « neutre » = base, 7 autres = patchs rectangulaires (format identique web / ESP32).
// Sorties (privées) : web/generated/portraits.js, assets/sprites/private/portraits_sheet*.png
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/root.mjs';
import { loadImage, resample, blit, blank, savePNG } from './lib/img.mjs';

const S = 56;
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/family/expression_sheets.json'), 'utf8'));
const chars = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/family/characters.json'), 'utf8')).characters
  .concat(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/family/extras.json'), 'utf8')).extras);
export const EXPRESSIONS = CFG.order; // neutre, heureux, hilare, surpris, mefiant, furieux, triste, panique

function medianCut(pixels, n) {
  let boxes = [pixels];
  while (boxes.length < n) {
    let bi = -1, best = -1, ch = 0;
    boxes.forEach((bx, k) => {
      if (bx.length < 2) return;
      for (let c = 0; c < 3; c++) {
        let mn = 255, mx = 0;
        for (const p of bx) { if (p[c] < mn) mn = p[c]; if (p[c] > mx) mx = p[c]; }
        const range = (mx - mn) * (c === 1 ? 1.2 : 1) * Math.sqrt(bx.length);
        if (range > best) { best = range; bi = k; ch = c; }
      }
    });
    if (bi < 0) break;
    const bx = boxes[bi].sort((a, b) => a[ch] - b[ch]);
    const mid = bx.length >> 1;
    boxes.splice(bi, 1, bx.slice(0, mid), bx.slice(mid));
  }
  return boxes.map((bx) => { const s = [0, 0, 0]; for (const p of bx) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; } return s.map((v) => Math.round(v / bx.length)); });
}
const dist = (a, b) => (a[0] - b[0]) ** 2 * 0.3 + (a[1] - b[1]) ** 2 * 0.59 + (a[2] - b[2]) ** 2 * 0.11;
const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;

function punch(img) {
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, (l + (d[i + k] - l) * 1.12 - 128) * 1.06 + 128));
  }
  return img;
}

function patch(base, img) {
  let x0 = S, y0 = S, x1 = -1, y1 = -1;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (base[y * S + x] !== img[y * S + x]) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  if (x1 < 0) return { x: 0, y: 0, w: 0, h: 0, d: '' };
  const w = x1 - x0 + 1, h = y1 - y0 + 1, n = w * h, buf = Buffer.alloc((n + 1) >> 1);
  for (let k = 0; k < n; k++) { const v = img[(y0 + Math.floor(k / w)) * S + x0 + (k % w)]; buf[k >> 1] |= (k & 1) ? v : v << 4; }
  return { x: x0, y: y0, w, h, d: buf.toString('base64') };
}
const pack4 = (idx) => { const b = Buffer.alloc(idx.length >> 1); for (let i = 0; i < idx.length; i += 2) b[i >> 1] = (idx[i] << 4) | idx[i + 1]; return b; };

const where = {};
for (const sh of CFG.sheets) sh.chars.forEach((id, p) => (where[id] = { sh, p }));
const imgs = {};
const out = {};
const rows = [];
let total = 0;
for (const c of chars) {
  const w = where[c.id];
  if (!w) throw new Error('Personnage absent des planches d\'expressions : ' + c.id);
  const src = (imgs[w.sh.file] ||= loadImage(path.join(ROOT, w.sh.file)));
  const pc = w.p % 2, pr = w.p >> 1, side = w.sh.side || CFG.crop.side;
  const frames = EXPRESSIONS.map((e, k) => {
    let cx, top;
    if (w.sh.layout === 'rows') { const col = (w.sh.columns && w.sh.columns[c.id]) ? w.sh.columns[c.id][k] : k; cx = w.sh.cx[col]; top = w.sh.top[w.p]; }
    else { cx = w.sh.cx[pc * 4 + (k % 4)]; top = w.sh.top[pr * 2 + (k >> 2)]; }
    return punch(resample(src, cx - side / 2, top - CFG.crop.gap - side, side, side, S, S));
  });
  const all = [];
  for (const f of frames) for (let i = 0; i < S * S; i++) all.push([f.data[i * 4], f.data[i * 4 + 1], f.data[i * 4 + 2]]);
  // 14 couleurs propres + 2 couleurs d'effets fixes (sueur/larmes bleues, symbole de colère rouge) pour garder les FX des planches
  const pal = medianCut(all.filter((p) => !(p[2] > 170 && p[2] > p[0] + 60) && !(p[0] > 190 && p[1] < 80 && p[2] < 80)), 14).sort((a, b) => lum(a) - lum(b));
  while (pal.length < 14) pal.push([0, 0, 0]);
  pal.push([110, 195, 255], [225, 45, 40]);
  const idxs = frames.map((f) => {
    const idx = new Uint8Array(S * S);
    for (let i = 0; i < S * S; i++) {
      const p = [f.data[i * 4], f.data[i * 4 + 1], f.data[i * 4 + 2]];
      let bi = 0, bd = Infinity;
      for (let j = 0; j < 16; j++) { const d = dist(p, pal[j]); if (d < bd) { bd = d; bi = j; } }
      idx[i] = bi;
    }
    return idx;
  });
  const base = idxs[0], fr = {};
  EXPRESSIONS.forEach((e, k) => (fr[e] = patch(base, idxs[k])));
  const baseBuf = pack4(base);
  let bytes = baseBuf.length + 32;
  for (const e of EXPRESSIONS) bytes += 4 + Math.ceil(fr[e].w * fr[e].h / 2);
  total += bytes;
  out[c.id] = { pal, px: baseBuf.toString('base64'), frames: fr };
  const Z = 2, row = blank((S * Z + 2) * EXPRESSIONS.length, S * Z + 2, [10, 10, 10]);
  idxs.forEach((im, k) => {
    for (let y = 0; y < S * Z; y++) for (let x = 0; x < S * Z; x++) {
      const p = pal[im[Math.floor(y / Z) * S + Math.floor(x / Z)]], o = (y * row.width + k * (S * Z + 2) + x) * 4;
      row.data[o] = p[0]; row.data[o + 1] = p[1]; row.data[o + 2] = p[2];
    }
  });
  rows.push(row);
}

const js = `// GÉNÉRÉ par tools/build_sprites.mjs depuis Info/Expression Sheet 1-3.png — DONNÉES PRIVÉES (famille), ne pas publier.\n` +
  `// ${chars.length} portraits ${S}x${S} 4 bpp, palette 16 couleurs/personnage, ${EXPRESSIONS.length} expressions dessinées (base + patchs). ~${total} octets.\n` +
  `export default ${JSON.stringify({ size: S, frames: EXPRESSIONS, source: 'expression_sheets', chars: out })};\n`;
fs.mkdirSync(path.join(ROOT, 'web/generated'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'web/generated/portraits.js'), js);
const priv = path.join(ROOT, 'assets/sprites/private');
fs.mkdirSync(priv, { recursive: true });
for (let k = 0; k < Math.ceil(rows.length / 6); k++) {
  const part = rows.slice(k * 6, k * 6 + 6);
  const sh = blank(part[0].width, part.reduce((a, r) => a + r.height, 0));
  let y = 0; for (const r of part) { blit(sh, r, 0, y); y += r.height; }
  savePNG(path.join(priv, `portraits_sheet${k + 1}.png`), sh);
}
console.log(`Sprites : ${chars.length} × ${EXPRESSIONS.length} expressions dessinées, ${S}x${S} 4bpp — ${total} octets. Planches de contrôle : assets/sprites/private/`);
