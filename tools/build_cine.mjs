// Images de la cinématique d'ouverture (générées par IA, voir docs/CINEMATIQUE_IMAGES.md) :
// assets/cine/<nom>.(png|jpg|jpeg|webp) → web/cine/<nom>.webp, 864 px de large max, qualité 0,82.
// Le nom doit commencer comme dans la liste (01_ciel, 02_maison…) : « 01_ciel_v3.png » convient.
// La conversion se fait dans Edge (canvas), sans dépendance.   Usage : node tools/build_cine.mjs
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/root.mjs';
import { openPage } from './lib/edge.mjs';
// liste des images : lue dans web/opening.js (le module lui-même dépend du navigateur)
const IMGS = JSON.parse(fs.readFileSync(path.join(ROOT, 'web', 'opening.js'), 'utf8').match(/const IMGS = (\[[^\]]*\])/)[1].replace(/'/g, '"'));

const SRC = path.join(ROOT, 'assets', 'cine');
const OUT = path.join(ROOT, 'web', 'cine');
const MAXW = 864, Q = 0.82;
fs.mkdirSync(OUT, { recursive: true });
const all = fs.existsSync(SRC) ? fs.readdirSync(SRC).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)) : [];
const MIMES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

const page = await openPage('about:blank');
const missing = [];
let total = 0;
try {
  for (const name of IMGS) {
    const pre = name.slice(0, 3); // « 01_ »
    const f = all.filter((x) => x.toLowerCase().startsWith(name.toLowerCase())).sort().pop() || all.filter((x) => x.startsWith(pre)).sort().pop();
    if (!f) { missing.push(name); continue; }
    const mime = MIMES[f.split('.').pop().toLowerCase()];
    const b64 = fs.readFileSync(path.join(SRC, f)).toString('base64');
    const out = await page.evaluate(`(async () => {
      const img = new Image(); img.src = 'data:${mime};base64,${b64}'; await img.decode();
      const k = Math.min(1, ${MAXW} / img.naturalWidth), W = Math.round(img.naturalWidth * k), H = Math.round(img.naturalHeight * k);
      const c = new OffscreenCanvas(W, H), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, W, H);
      const blob = await c.convertToBlob({ type: 'image/webp', quality: ${Q} });
      const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
      return { w: W, h: H, b64: btoa(s) };
    })()`);
    const buf = Buffer.from(out.b64, 'base64');
    fs.writeFileSync(path.join(OUT, name + '.webp'), buf);
    total += buf.length;
    console.log(`${f.padEnd(28)} → web/cine/${name}.webp  ${out.w}×${out.h}  ${(buf.length / 1024).toFixed(0)} Ko`);
  }
} finally { await page.close(); }
console.log(`${IMGS.length - missing.length}/${IMGS.length} images, ${(total / 1024).toFixed(0)} Ko`);
if (missing.length) console.log('manquantes (plan provisoire en attendant) :', missing.join(', '));
