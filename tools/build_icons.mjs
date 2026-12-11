// Icônes de l'appli web (écran d'accueil iPhone / Android, onglet).
// Source : le logo assets/cine/logo/*.png (carré, cadre arrondi sur fond noir) recadré sur son cadre, réduit dans Edge.
// À défaut de logo : icône dessinée avec le moteur graphique du jeu.
// Sortie : web/icons/icon-{180,192,512}.png, icon-maskable-512.png (Android : logo réduit, zone sûre), favicon-32.png.
import fs from 'node:fs';
import { openPage } from './lib/edge.mjs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { ROOT } from './lib/root.mjs';
import { Framebuffer, COL, W, toRGBA } from '../ui/gfx.js';
import { measure } from '../ui/font.js';

const LOGO_DIR = path.join(ROOT, 'assets/cine/logo');
const logo = fs.existsSync(LOGO_DIR) && fs.readdirSync(LOGO_DIR).find((f) => /\.(png|jpe?g|webp)$/i.test(f));
if (logo) {
  const b64 = fs.readFileSync(path.join(LOGO_DIR, logo)).toString('base64');
  const page = await openPage('about:blank');
  try {
    const out = await page.evaluate(`(async () => {
      const img = new Image(); img.src = 'data:image/png;base64,${b64}'; await img.decode();
      const N = img.naturalWidth, c0 = new OffscreenCanvas(N, N), g0 = c0.getContext('2d'); g0.drawImage(img, 0, 0);
      // cadre du logo : tout ce qui n'est pas (presque) noir
      const d = g0.getImageData(0, 0, N, N).data; let x0 = N, y0 = N, x1 = 0, y1 = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; if (d[i] + d[i + 1] + d[i + 2] > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      const side = Math.max(x1 - x0, y1 - y0) + 1, sx = Math.round((x0 + x1 - side) / 2), sy = Math.round((y0 + y1 - side) / 2);
      // réduction par paliers (net, sans crénelage)
      const shrink = (n, k = 1, bg = null) => {
        let cur = new OffscreenCanvas(side, side); cur.getContext('2d').drawImage(img, sx, sy, side, side, 0, 0, side, side);
        const t = Math.round(n * k); while (cur.width / 2 >= t) { const h = new OffscreenCanvas(Math.round(cur.width / 2), Math.round(cur.height / 2)), hg = h.getContext('2d'); hg.imageSmoothingQuality = 'high'; hg.drawImage(cur, 0, 0, h.width, h.height); cur = h; }
        const c = new OffscreenCanvas(n, n), g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
        if (bg) { g.fillStyle = bg; g.fillRect(0, 0, n, n); } // noir : les coins noirs du logo s'y fondent
        g.drawImage(cur, (n - t) / 2, (n - t) / 2, t, t); return c;
      };
      const enc = async (c) => { const u = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
      return { crop: [sx, sy, side], files: {
        'icon-180': await enc(shrink(180)), 'icon-192': await enc(shrink(192)), 'icon-512': await enc(shrink(512)), 'favicon-32': await enc(shrink(32)),
        'icon-maskable-512': await enc(shrink(512, 0.74, '#000')) } };
    })()`);
    const dir = path.join(ROOT, 'web/icons'); fs.mkdirSync(dir, { recursive: true });
    for (const [n, b] of Object.entries(out.files)) fs.writeFileSync(path.join(dir, n + '.png'), Buffer.from(b, 'base64'));
    console.log(`Icônes écrites dans web/icons/ depuis ${logo} (cadre ${out.crop.join(', ')})`);
  } finally { await page.close(); }
  process.exit(0);
}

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
