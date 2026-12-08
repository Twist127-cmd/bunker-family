// Planche contact locale des photos sources (contrôle personne/photo). Sortie privée.
import path from 'node:path';
import fs from 'node:fs';
import { ROOT } from './lib/root.mjs';
import { loadImage, resample, blit, blank, savePNG } from './lib/img.mjs';
const chars = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/family/characters.json'), 'utf8')).characters;
const out = process.argv[2] || path.join(ROOT, 'assets/source/private/contact_sheet.png');
const TW = 150, TH = 265, COLS = 6;
const sheet = blank(TW * COLS, TH * Math.ceil(chars.length / COLS));
chars.forEach((c, i) => {
  const img = loadImage(path.join(ROOT, c.photo_source));
  blit(sheet, resample(img, 0, 0, img.width, img.height, TW, TH), (i % COLS) * TW, Math.floor(i / COLS) * TH);
});
savePNG(out, sheet); console.log(out);
