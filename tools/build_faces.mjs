// Visages « intermédiaires » (ni photo, ni pixel art du jeu) pour les cinématiques de la version web :
// photo source (assets/source/private/photos/<id>.jpeg) → recadrage du visage → peinture (filtre de Kuwahara) →
// palette réduite → contours doux → masque ovale fondu. Résultat : web/generated/faces/<id>.png (128 × 128, transparent).
// Le rendu se fait dans Edge (canvas), sans dépendance.   Usage : node tools/build_faces.mjs [--planche]
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/root.mjs';
import { openPage } from './lib/edge.mjs';

const SRC = path.join(ROOT, 'assets', 'source', 'private', 'photos');
const OUT = path.join(ROOT, 'web', 'generated', 'faces');
const chars = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'family', 'characters.json'), 'utf8')).characters;
// recadrage par défaut (fractions de la photo) : centre du visage et taille du carré ; réglages par personne si besoin
const CROP = { cx: 0.5, cy: 0.43, s: 1.0 };
const TWEAK = { antonin: { cy: 0.4 }, didier: { cy: 0.4 }, eric: { cy: 0.41 }, jean_pierre: { cy: 0.42 }, maelle: { cy: 0.38, s: 0.92 }, marie: { cy: 0.5 }, martine: { cy: 0.5 }, pierre: { cy: 0.47 }, sacha: { cy: 0.5 }, salome: { cy: 0.47 }, xavier: { cy: 0.45 } };
fs.mkdirSync(OUT, { recursive: true });

const page = await openPage('about:blank');
const made = [];
try {
  for (const c of chars) {
    const f = path.join(SRC, c.id + '.jpeg');
    if (!fs.existsSync(f)) { console.log('pas de photo pour', c.id); continue; }
    const crop = { ...CROP, ...(TWEAK[c.id] || {}) };
    const b64 = fs.readFileSync(f).toString('base64');
    const png = await page.evaluate(`(async () => {
      const img = new Image(); img.src = 'data:image/jpeg;base64,${b64}'; await img.decode();
      const W = img.naturalWidth, H = img.naturalHeight, S = Math.round(W * ${crop.s}), sx = Math.round(W * ${crop.cx} - S / 2), sy = Math.round(H * ${crop.cy} - S / 2);
      const N = 128, M = 256;
      const big = new OffscreenCanvas(M, M), g = big.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, sx, sy, S, S, 0, 0, M, M);
      let d = g.getImageData(0, 0, M, M);
      // Kuwahara (rayon 3) : aplats de peinture, garde les contours
      const src = d.data, out = new Uint8ClampedArray(src.length), r = 2;
      for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
        let best = 1e9, br = 0, bg = 0, bb = 0;
        for (const [ox, oy] of [[-r, -r], [0, -r], [-r, 0], [0, 0]]) {
          let sr = 0, sg = 0, sb = 0, s2 = 0, n = 0;
          for (let j = 0; j <= r; j++) for (let i = 0; i <= r; i++) { const X = Math.min(M - 1, Math.max(0, x + ox + i)), Y = Math.min(M - 1, Math.max(0, y + oy + j)), k = (Y * M + X) * 4; const R = src[k], G = src[k + 1], B = src[k + 2]; sr += R; sg += G; sb += B; s2 += R * R + G * G + B * B; n++; }
          const v = s2 / n - (sr * sr + sg * sg + sb * sb) / (n * n);
          if (v < best) { best = v; br = sr / n; bg = sg / n; bb = sb / n; }
        }
        const k = (y * M + x) * 4; out[k] = br; out[k + 1] = bg; out[k + 2] = bb; out[k + 3] = 255;
      }
      d = new ImageData(out, M, M); g.putImageData(d, 0, 0);
      // réduction à 128 px
      const sm = new OffscreenCanvas(N, N), s = sm.getContext('2d'); s.imageSmoothingQuality = 'high'; s.drawImage(big, 0, 0, N, N);
      const e = s.getImageData(0, 0, N, N), p = e.data;
      // étalonnage « film » : contraste, ombres légèrement froides, chairs chaudes ; puis palette réduite (paliers)
      for (let i = 0; i < p.length; i += 4) {
        let R = p[i] / 255, G = p[i + 1] / 255, B = p[i + 2] / 255;
        const L = 0.3 * R + 0.59 * G + 0.11 * B;
        const sat = 1.12; R = L + (R - L) * sat; G = L + (G - L) * sat; B = L + (B - L) * sat;
        const con = (v) => Math.min(1, Math.max(0, (v - 0.5) * 1.15 + 0.5));
        R = con(R + 0.02 * (1 - L)); G = con(G); B = con(B + 0.05 * (1 - L) - 0.03 * L);
        const tone = (v) => Math.pow(v, 1.25) * 0.92; R = tone(R); G = tone(G); B = tone(B);
        const q = (v) => Math.round(v * 16) / 16;
        p[i] = q(R) * 255; p[i + 1] = q(G) * 255; p[i + 2] = q(B) * 255;
      }
      // contour doux (bords sombres) + masque ovale fondu
      const lum = (x, y) => { const k = (Math.min(N - 1, Math.max(0, y)) * N + Math.min(N - 1, Math.max(0, x))) * 4; return p[k] * 0.3 + p[k + 1] * 0.59 + p[k + 2] * 0.11; };
      const edges = new Float32Array(N * N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const gx = lum(x + 1, y) - lum(x - 1, y), gy = lum(x, y + 1) - lum(x, y - 1); edges[y * N + x] = Math.min(1, Math.hypot(gx, gy) / 160); }
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const k = (y * N + x) * 4, ed = edges[y * N + x] * 0.45;
        p[k] *= 1 - ed; p[k + 1] *= 1 - ed; p[k + 2] *= 1 - ed;
        const dx = (x - N / 2) / (N * 0.46), dy = (y - N * 0.5) / (N * 0.52), dd = Math.hypot(dx, dy);
        const a = dd < 0.78 ? 1 : dd > 1 ? 0 : 1 - (dd - 0.78) / 0.22;
        p[k + 3] = Math.round(255 * a * a);
        const vig = Math.max(0.35, 1 - Math.max(0, dd - 0.55) * 1.2); p[k] *= vig; p[k + 1] *= vig; p[k + 2] *= vig;
      }
      s.putImageData(e, 0, 0);
      const blob = await sm.convertToBlob({ type: 'image/png' });
      const u = new Uint8Array(await blob.arrayBuffer()); let bin = ''; for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
      return btoa(bin);
    })()`);
    fs.writeFileSync(path.join(OUT, c.id + '.png'), Buffer.from(png, 'base64'));
    made.push(c.id);
  }
} finally { await page.close(); }
// liste des visages disponibles (le jeu ne charge que ceux qui existent)
fs.writeFileSync(path.join(ROOT, 'web', 'generated', 'faces.js'), `// Généré par tools/build_faces.mjs — visages des cinématiques (web/generated/faces/<id>.png)\nexport default ${JSON.stringify(made)};\n`);
console.log(`${made.length} visages → web/generated/faces/`);
