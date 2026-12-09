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
const SALLES = ['commune', 'generateur', 'reserve', 'dortoir', 'sas', 'radio', 'cuisine', 'couloir', 'piece', 'dehors', 'toit',
  // décors supplémentaires (version téléphone) : certains événements y sont envoyés (web/rooms.js, EVENT_ROOM)
  'sanitaires', 'ventilation', 'tunnel', 'serre', 'atelier', 'infirmerie', 'ordinateur', 'archives', 'supermarche', 'commune_fete'];
// salles sans variante abîmée fabriquée : extérieurs, lieux déjà à l'abandon, la fête
const SANS_ABIME = ['dehors', 'toit', 'supermarche', 'piece', 'archives', 'tunnel', 'commune_fete'];
// images de l'ouverture réutilisées en attendant des images dédiées
const DEFAUT = {
  commune: '_originaux/13_bunker_large.png',
  couloir: '10_escalier.png',
  sas: '11_porte.png',
  dortoir: '12_noir.png',
  dehors: '09_jardin.png',
  toit: '07_horizon.png',
};
// images déposées sous leur propre nom : reconnues par mots-clés (le nom exact <salle>.png marche aussi)
const ALIAS = {
  generateur: /^g[ée]n[ée]rateur r[ée]tro/i, generateur_abime: /^g[ée]n[ée]rateur.*p[ée]nombre/i,
  reserve: /garde-manger|r[ée]serve/i, radio: /^radio/i, cuisine: /^cuisine/i, piece: /^porte verrouill/i, dortoir: /^dortoir/i,
};
const MAXS = 1600, Q = 0.82;

// Version abîmée fabriquée à partir de la photo (exécutée dans la page) : couleurs ternes et froides, suie au plafond,
// coulures d'humidité, taches, fissures dans les murs, gravats et poussière au sol, ampoules plus faibles.
function abimer(c, g, W, H, seed) {
  let st = seed || 1; const rnd = () => { st = (st + 0x6d2b79f5) >>> 0; let t = st; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // 1. étalonnage : désaturé, plus sombre, plus froid
  const tmp = new OffscreenCanvas(W, H), tg = tmp.getContext('2d'); tg.drawImage(c, 0, 0);
  g.clearRect(0, 0, W, H); g.filter = 'saturate(0.6) brightness(0.95) contrast(1.1) sepia(0.12)'; g.drawImage(tmp, 0, 0); g.filter = 'none';
  g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(228,232,234)'; g.fillRect(0, 0, W, H);
  // 2. crasse : bruit à grosses taches (petit bruit agrandi), plus fort en haut (suie) et en bas (sol mouillé)
  const nz = (n, alpha, blur) => { const s = new OffscreenCanvas(n, Math.round(n * H / W)), sg = s.getContext('2d'), d = sg.createImageData(s.width, s.height);
    for (let i = 0; i < d.data.length; i += 4) { const v = 120 + rnd() * 135; d.data[i] = v; d.data[i + 1] = v * 0.97; d.data[i + 2] = v * 0.92; d.data[i + 3] = 255; } sg.putImageData(d, 0, 0);
    g.globalAlpha = alpha; g.filter = 'blur(' + blur + 'px)'; g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, W, H); g.filter = 'none'; g.globalAlpha = 1; };
  nz(24, 0.4, 18); nz(90, 0.22, 3);
  g.globalCompositeOperation = 'multiply';
  let gr = g.createLinearGradient(0, 0, 0, H * 0.3); gr.addColorStop(0, 'rgba(40,32,28,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H * 0.3);
  gr = g.createLinearGradient(0, H, 0, H * 0.72); gr.addColorStop(0, 'rgba(50,45,40,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, H * 0.72, W, H * 0.28);
  // 3. coulures d'humidité depuis le plafond
  for (let i = 0; i < 16; i++) { const x = rnd() * W, len = H * (0.15 + rnd() * 0.45), w = 4 + rnd() * 16; const l = g.createLinearGradient(0, 0, 0, len);
    l.addColorStop(0, 'rgba(70,55,35,0.65)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.filter = 'blur(3px)'; g.fillRect(x, 0, w, len); g.filter = 'none'; }
  // 4. taches de moisissure
  for (let i = 0; i < 14; i++) { const x = rnd() * W, y = H * (0.1 + rnd() * 0.55), r = 20 + rnd() * 70, t = g.createRadialGradient(x, y, 0, x, y, r);
    t.addColorStop(0, 'rgba(60,62,40,0.55)'); t.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = t; g.fillRect(x - r, y - r, r * 2, r * 2); }
  g.globalCompositeOperation = 'source-over';
  // 5. fissures : marches aléatoires avec ramifications, trait sombre + reflet clair
  const crack = (x, y, a, n, wd) => { const pts = [[x, y]]; for (let i = 0; i < n; i++) { a += (rnd() - 0.5) * 0.9; x += Math.cos(a) * (6 + rnd() * 10) * W / 1000; y += Math.sin(a) * (6 + rnd() * 10) * W / 1000; pts.push([x, y]);
      if (rnd() < 0.07 && wd > 1) crack(x, y, a + (rnd() < 0.5 ? 1 : -1) * (0.5 + rnd()), Math.round(n * 0.4), wd * 0.6); }
    for (const [col, off, lw] of [['rgba(40,30,22,0.55)', 0, wd * 2.2], ['rgba(15,10,7,0.8)', 0, wd]]) { g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px + off, py + off) : g.moveTo(px + off, py + off))); g.stroke(); } };
  const k = W / 1000; // épaisseurs proportionnelles à la taille de l'image
  // en haut seulement (plafond, haut des murs) : une fissure qui passerait sur un meuble trahirait le trucage
  g.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 7; i++) crack(rnd() * W, H * (0.01 + rnd() * 0.22), Math.PI * (0.35 + rnd() * 0.3), 7 + Math.round(rnd() * 9), (1.3 + rnd() * 1.2) * k);
  g.globalCompositeOperation = 'source-over';
  // 6. gravats et poussière au sol, éclats sur les murs
  for (let p = 0; p < 7; p++) { const cx = rnd() * W, cy = H * (0.84 + rnd() * 0.14), sp = W * (0.03 + rnd() * 0.06);
    for (let i = 0; i < 70; i++) { const x = cx + (rnd() - 0.5) * sp * 2, y = cy + (rnd() - 0.5) * sp * 0.4, r = (0.8 + rnd() * rnd() * 5) * W / 1000;
      g.fillStyle = `rgba(${28 + rnd() * 30},${23 + rnd() * 24},${18 + rnd() * 18},${0.55 + rnd() * 0.3})`; g.beginPath(); g.ellipse(x, y, r * 1.4, r, rnd() * 3, 0, 6.3); g.fill(); } }
  // 7. voile de poussière et vignette plus lourde
  g.fillStyle = 'rgba(120,110,95,0.06)'; g.fillRect(0, 0, W, H);
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.35)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
}

const find = (dir, base) => {
  if (!fs.existsSync(dir)) return null;
  const L = fs.readdirSync(dir).filter((x) => /\.(png|jpe?g|webp)$/i.test(x));
  const f = L.find((x) => new RegExp(`^${base}\\.(png|jpe?g|webp)$`, 'i').test(x)) || (ALIAS[base] && L.find((x) => ALIAS[base].test(x.normalize('NFC'))));
  return f ? path.join(dir, f) : null;
};
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) fs.unlinkSync(path.join(OUT, f));
const page = await openPage('about:blank');
const meta = {};
try {
  for (const s of SALLES) {
    const own = find(OWN, s), src = own || (DEFAUT[s] && path.join(CINE, DEFAUT[s]));
    if (!src || !fs.existsSync(src)) { console.log(s.padEnd(11), '— pixel art (pas d\'image)'); continue; }
    const variants = [['', src]], bad = find(OWN, s + '_abime');
    if (bad) variants.push(['_abime', bad]); else if (!SANS_ABIME.includes(s)) variants.push(['_abime', src, true]); // abîmée fabriquée
    for (const [suf, file, fake] of variants) {
      const mime = /\.webp$/i.test(file) ? 'webp' : /\.jpe?g$/i.test(file) ? 'jpeg' : 'png';
      const r = await page.evaluate(`(async () => {
        const im = new Image(); im.src = 'data:image/${mime};base64,${fs.readFileSync(file).toString('base64')}'; await im.decode();
        const k = Math.min(1, ${MAXS} / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k);
        const c = new OffscreenCanvas(w, h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h);
        ${fake ? `(${abimer.toString()})(c, g, w, h, ${[...s].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) >>> 0});` : ''}
        const u = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: ${Q} })).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
        return { w, h, b64: btoa(s) };
      })()`);
      fs.writeFileSync(path.join(OUT, s + suf + '.webp'), Buffer.from(r.b64, 'base64'));
      const nom = path.basename(file).replace(/\.[^.]+$/, '').normalize('NFC'); // NFC : clé des réglages de web/rooms.js
      if (!suf) meta[s] = { src: nom, w: r.w, h: r.h, bad: false };
      else { meta[s].bad = true; if (!fake) meta[s].srcBad = nom; }
      console.log((s + suf).padEnd(18), fake ? '(abîmée fabriquée)' : path.relative(CINE, file), `${r.w}×${r.h}`, Math.round(fs.statSync(path.join(OUT, s + suf + '.webp')).size / 1024) + ' Ko');
    }
  }
} finally { await page.close(); }
fs.writeFileSync(path.join(ROOT, 'web', 'generated', 'rooms.js'), `// GÉNÉRÉ par tools/build_rooms.mjs — décors réalistes disponibles (web/rooms/<salle>.webp ; bad : variante <salle>_abime.webp)\nexport default ${JSON.stringify(meta)};\n`);
console.log(Object.keys(meta).length, 'salles réalistes sur', SALLES.length);
