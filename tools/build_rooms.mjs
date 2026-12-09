// Décors réalistes des salles (version téléphone).
// Sources : assets/cine/salles/<salle>.(png|jpg|webp) en priorité (et <salle>_abime.* pour l'état dégradé),
// sinon les images de l'ouverture listées dans DEFAUT. Sortie : web/rooms/<salle>.webp + web/generated/rooms.js.
// Une salle sans image reste en pixel art. Usage : npm run rooms
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPage } from './lib/edge.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CINE = path.join(ROOT, 'assets', 'cine'), OWN = path.join(CINE, 'salles');
const OUT = path.join(ROOT, 'web', 'rooms');
const SALLES = ['commune', 'generateur', 'reserve', 'dortoir', 'sas', 'radio', 'cuisine', 'couloir', 'piece', 'dehors', 'toit'];
// images de l'ouverture réutilisées en attendant des images dédiées
const DEFAUT = {
  commune: '_originaux/13_bunker_large.png',
  couloir: '10_escalier.png',
  sas: '11_porte.png',
  dortoir: '12_noir.png',
  dehors: '09_jardin.png',
  toit: '07_horizon.png',
};
const MAXS = 1600, Q = 0.82;

const find = (dir, base) => { if (!fs.existsSync(dir)) return null; const f = fs.readdirSync(dir).find((x) => new RegExp(`^${base}\\.(png|jpe?g|webp)$`, 'i').test(x)); return f ? path.join(dir, f) : null; };
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) fs.unlinkSync(path.join(OUT, f));
const page = await openPage('about:blank');
const meta = {};
try {
  for (const s of SALLES) {
    const own = find(OWN, s), src = own || (DEFAUT[s] && path.join(CINE, DEFAUT[s]));
    if (!src || !fs.existsSync(src)) { console.log(s.padEnd(11), '— pixel art (pas d\'image)'); continue; }
    const variants = [['', src]], bad = find(OWN, s + '_abime'); if (bad) variants.push(['_abime', bad]);
    for (const [suf, file] of variants) {
      const mime = /\.webp$/i.test(file) ? 'webp' : /\.jpe?g$/i.test(file) ? 'jpeg' : 'png';
      const r = await page.evaluate(`(async () => {
        const im = new Image(); im.src = 'data:image/${mime};base64,${fs.readFileSync(file).toString('base64')}'; await im.decode();
        const k = Math.min(1, ${MAXS} / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k);
        const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h);
        const u = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: ${Q} })).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
        return { w, h, b64: btoa(s) };
      })()`);
      fs.writeFileSync(path.join(OUT, s + suf + '.webp'), Buffer.from(r.b64, 'base64'));
      if (!suf) meta[s] = { src: path.basename(file).replace(/\.[^.]+$/, ''), w: r.w, h: r.h, bad: false };
      else meta[s].bad = true;
      console.log((s + suf).padEnd(18), path.relative(CINE, file), `${r.w}×${r.h}`, Math.round(fs.statSync(path.join(OUT, s + suf + '.webp')).size / 1024) + ' Ko');
    }
  }
} finally { await page.close(); }
fs.writeFileSync(path.join(ROOT, 'web', 'generated', 'rooms.js'), `// GÉNÉRÉ par tools/build_rooms.mjs — décors réalistes disponibles (web/rooms/<salle>.webp ; bad : variante <salle>_abime.webp)\nexport default ${JSON.stringify(meta)};\n`);
console.log(Object.keys(meta).length, 'salles réalistes sur', SALLES.length);
