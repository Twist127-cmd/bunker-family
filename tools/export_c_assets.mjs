// Export des MÊMES assets que le web vers des en-têtes C pour le firmware ESP32 (Lot E).
// Sorties : firmware/generated/bf_portraits.h (PRIVÉ), firmware/generated/bf_font.h, firmware/generated/ASSET_BUDGET.md
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/root.mjs';
import { FONT } from '../ui/font.js';

const out = path.join(ROOT, 'firmware/generated');
fs.mkdirSync(out, { recursive: true });
const P = (await import('../web/generated/portraits.js')).default;
const rgb565 = ([r, g, b]) => ((r & 0xf8) << 8) | ((g & 0xfc) << 3) | (b >> 3);
const hexBytes = (buf) => [...buf].map((b) => '0x' + b.toString(16).padStart(2, '0')).join(',');

let h = '// GÉNÉRÉ par tools/export_c_assets.mjs — portraits issus de Info/Expression Sheet 1-3.png — PRIVÉ, NE PAS PUBLIER\n#pragma once\n#include <stdint.h>\n\n';
h += `#define BF_PORTRAIT_SIZE ${P.size}\n#define BF_PORTRAIT_COUNT ${Object.keys(P.chars).length}\n#define BF_FRAME_COUNT ${P.frames.length}\n`;
h += `// Ordre des frames : ${P.frames.join(', ')}\n`;
h += 'typedef struct { uint8_t x, y, w, h; const uint8_t* data; } bf_patch_t;\n';
h += 'typedef struct { const char* id; uint16_t pal[16]; const uint8_t* base; bf_patch_t frames[BF_FRAME_COUNT]; } bf_portrait_t;\n\n';
let bytes = 0;
const defs = [];
for (const [id, c] of Object.entries(P.chars)) {
  const base = Buffer.from(c.px, 'base64');
  bytes += base.length + 32;
  h += `static const uint8_t bf_${id}_base[${base.length}] = {${hexBytes(base)}};\n`;
  const fr = P.frames.map((f) => {
    const p = c.frames[f];
    if (!p.w) return '{0,0,0,0,0}';
    const d = Buffer.from(p.d, 'base64');
    bytes += d.length + 8;
    h += `static const uint8_t bf_${id}_${f.replace('+', '_')}[${d.length}] = {${hexBytes(d)}};\n`;
    return `{${p.x},${p.y},${p.w},${p.h},bf_${id}_${f.replace('+', '_')}}`;
  });
  defs.push(`  {"${id}", {${c.pal.map(rgb565).join(',')}}, bf_${id}_base, {${fr.join(',')}}}`);
}
h += `\nstatic const bf_portrait_t bf_portraits[BF_PORTRAIT_COUNT] = {\n${defs.join(',\n')}\n};\n`;
fs.writeFileSync(path.join(out, 'bf_portraits.h'), h);

// Police : glyphes sous forme (code, largeur, nb pixels, pixels x,y)
let f = '// GÉNÉRÉ par tools/export_c_assets.mjs — police BF5 (identique au web)\n#pragma once\n#include <stdint.h>\n#define BF_FONT_HEIGHT 10\n#define BF_FONT_LINE 11\n';
f += 'typedef struct { uint16_t code; uint8_t w; uint8_t n; const uint8_t* px; } bf_glyph_t;\n';
let fbytes = 0; const gl = [];
for (const [ch, g] of Object.entries(FONT.glyphs)) {
  const code = ch.codePointAt(0);
  const px = g.px.map((v, i) => v);
  fbytes += px.length + 4;
  f += `static const uint8_t bf_g${code}[${Math.max(1, px.length)}] = {${px.length ? px.join(',') : '0'}};\n`;
  gl.push(`{${code},${g.w},${px.length / 2},bf_g${code}}`);
}
f += `static const bf_glyph_t bf_glyphs[${gl.length}] = {${gl.join(',')}};\n#define BF_GLYPH_COUNT ${gl.length}\n`;
fs.writeFileSync(path.join(out, 'bf_font.h'), f);

// Casting : textes des 18 fiches (galerie + pages de fiche, MÊMES textes que ui/app.js → sheetPages) — PRIVÉ
const { compileContent } = await import('../core/content.js');
const { loadRawContent } = await import('./build_content.mjs');
const { App } = await import('../ui/app.js');
const C = compileContent(loadRawContent());
const fam = C.characters.filter((c) => !c.kind);
const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029);
const cstr = (s) => JSON.stringify(String(s ?? '')).split(LS).join(' ').split(PS).join(' ');
const pids = Object.keys(P.chars);
const STATS = ['bricolage', 'intelligence', 'social', 'physique', 'chance', 'sang_froid'];
const sheetCtx = { C, game: { state: null }, sc: { pick: true } };
let cast = '// GÉNÉRÉ par tools/export_c_assets.mjs — textes des 18 fiches (data/family) — PRIVÉ, NE PAS PUBLIER\n#pragma once\n#include <stdint.h>\n\n';
cast += `#define BF_CAST_COUNT ${fam.length}\n#define BF_SHEET_MAX_PAGES 6\n`;
cast += '// stats : bricolage, intelligence, social, physique, chance, sang-froid ; portrait = index dans bf_portraits[]\n';
cast += 'typedef struct { const char *id, *prenom, *nom, *surnom, *competence, *phrase; uint8_t stats[6]; int8_t portrait; uint8_t npages; const char *page_h[BF_SHEET_MAX_PAGES]; const char *page_t[BF_SHEET_MAX_PAGES]; } bf_cast_t;\n\n';
cast += `static const bf_cast_t bf_cast[BF_CAST_COUNT] = {\n`;
cast += fam.map((c) => {
  const pages = App.prototype.sheetPages.call(sheetCtx, c, C.characters.indexOf(c));
  return `  {${cstr(c.id)}, ${cstr(c.prenom_affiche)}, ${cstr(c.nom)}, ${cstr(c.surnom_satirique)}, ${cstr(c.competence_speciale.nom)}, ${cstr(c.phrase_culte)},\n   {${STATS.map((s) => c.statistiques[s]).join(',')}}, ${pids.indexOf(c.id)}, ${pages.length},\n   {${pages.map((p) => cstr(p.h)).join(', ')}},\n   {${pages.map((p) => cstr(p.t)).join(',\n    ')}}}`;
}).join(',\n') + '\n};\n\n';
const gift = C.cadeau.destinataire ? fam.findIndex((c) => c.id === C.cadeau.destinataire) : -1;
cast += `// Destinataire du cadeau (data/config/cadeau.json) : index dans bf_cast[] ou -1\n#define BF_GIFT_INDEX (${gift})\n#define BF_GIFT_MESSAGE ${cstr(C.cadeau.message || '')}\n`;
fs.writeFileSync(path.join(out, 'bf_cast.h'), cast);

// Copie dans le projet firmware (dossier ignoré par Git : données privées)
const fwGen = path.join(ROOT, 'firmware/bunker_fw/main/generated');
if (fs.existsSync(path.join(ROOT, 'firmware/bunker_fw'))) {
  fs.mkdirSync(fwGen, { recursive: true });
  for (const f of ['bf_portraits.h', 'bf_font.h', 'bf_cast.h']) fs.copyFileSync(path.join(out, f), path.join(fwGen, f));
}

const content = fs.statSync(path.join(ROOT, 'web/generated/content.js')).size;
const md = `# Budget d'assets (mesuré par tools/export_c_assets.mjs)\n\n| Élément | Octets (Flash) |\n|---|---|\n| Portraits ${Object.keys(P.chars).length} × ${P.frames.length} expressions dessinées (4 bpp + patchs + palettes RGB565) | ${bytes} |\n| Police BF5 (${gl.length} glyphes) | ${fbytes} |\n| Contenu narratif JSON brut (avant compactage binaire) | ${content} |\n| Décors | 0 (dessinés en primitives) |\n| Framebuffer RGB565 240×280 (RAM) | 134400 |\n\nFlash de la carte (wiki Waveshare) : 16 Mo NOR. RAM interne ESP32-C6 : 512 Ko HP SRAM (pas de PSRAM). Estimations : à confirmer à la compilation réelle.\n`;
fs.writeFileSync(path.join(out, 'ASSET_BUDGET.md'), md);
console.log(md);
