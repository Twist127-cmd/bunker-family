// Icônes de l'appli web (écran d'accueil iPhone / Android, onglet) dessinées avec le moteur graphique du jeu.
// Sortie : web/icons/icon-{180,192,512}.png + favicon-32.png. Aucune donnée privée.
import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { ROOT } from './lib/root.mjs';
import { Framebuffer, COL, W, toRGBA } from '../ui/gfx.js';
import { measure } from '../ui/font.js';

const S = 64; // icône dessinée en 64×64 pixels « jeu », puis agrandie sans flou
const fb = new Framebuffer();
// mur de briques simple (fond du bunker)
fb.fill(0, 0, S, S, COL.brick1);
for (let y = 0; y < S; y += 8) {
  fb.fill(0, y, S, 1, COL.mortar);
  for (let x = (y / 8) % 2 ? 0 : 8; x < S; x += 16) fb.fill(x, y, 1, 8, COL.mortar);
  fb.fill(0, y + 1, S, 1, COL.brick2);
}
fb.dither(0, 0, S, S, COL.black, 0);
fb.textOutline('BF', (S - measure('BF', 3)) / 2 + 1, 12, COL.amber, COL.ink, 3);
fb.plate('BUNKER', S / 2, 46, 48);

const rgba = toRGBA(fb, new Uint8Array(fb.px.length * 4));
const out = path.join(ROOT, 'web/icons');
fs.mkdirSync(out, { recursive: true });
for (const [name, n] of [['icon-180', 180], ['icon-192', 192], ['icon-512', 512], ['favicon-32', 32]]) {
  const png = new PNG({ width: n, height: n });
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const sx = Math.floor((x * S) / n), sy = Math.floor((y * S) / n);
    const si = (sy * W + sx) * 4, di = (y * n + x) * 4;
    for (let k = 0; k < 4; k++) png.data[di + k] = rgba[si + k];
  }
  fs.writeFileSync(path.join(out, name + '.png'), PNG.sync.write(png));
}
console.log('Icônes écrites dans web/icons/');
