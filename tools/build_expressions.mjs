// Portraits réalistes (version téléphone) : découpe des fiches d'expressions générées par IA.
// assets/sprites/private/Fiche d'expressions du bunker N.png (planches réalistes) →
// web/generated/expr/<id>.webp : bande de 8 vignettes (neutre, heureux, hilare, surpris, mefiant, furieux, triste, panique).
// Les cases sont repérées automatiquement grâce aux étiquettes crème placées sous chaque vignette.
// Usage : node tools/build_expressions.mjs [--planche]   (--planche : écrit aussi une planche de contrôle)
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/root.mjs';
import { openPage } from './lib/edge.mjs';

const SRC = path.join(ROOT, 'assets', 'sprites', 'private');
const OUT = path.join(ROOT, 'web', 'generated', 'expr');
const FW = 256, FH = 256; // taille d'une vignette (carrée, comme la photo de chaque case) — environ 2× la case d'origine, agrandie avec netteté
// rangées de chaque fiche, de haut en bas (fiches générées dans cet ordre)
const SHEETS = [
  // hero : centre (fraction de la largeur) du grand portrait à gauche de chaque rangée, plus détaillé que les cases
  [/bunker 1\.png$/, ['eric', 'valerie', 'clement', 'marie', 'pierre'], { hero: 0.168 }],
  [/bunker 2\.png$/, ['maelle', 'xavier', 'caroline', 'louis', 'sacha', 'salome'], { hero: 0.168 }],
  [/bunker 3\.png$/, ['didier', 'nathalie', 'antonin', 'lise', 'jean_pierre', 'martine'], { hero: 0.172 }],
  // le monstre a ses propres cases (Neutre, Surpris, Méfiant, Furieux, Paniqué, Curieux, Affamé, Blessé) :
  // remises dans l'ordre du jeu — heureux ← curieux, hilare ← affamé, triste ← blessé
  [/bunker 4\.png$/, ['monstre', 'contamine', 'abou', 'jadis', 'leonie', 'brocanteur'], { cols: { monstre: [0, 5, 6, 1, 2, 3, 7, 4] }, hero: 0.076, heroMaxW: 170 }],
];
fs.mkdirSync(OUT, { recursive: true });
const files = fs.readdirSync(SRC);
const page = await openPage('about:blank');
const done = {}, heroes = [];
try {
  for (const [re, ids, opt = {}] of SHEETS) {
    const f = files.find((x) => re.test(x));
    if (!f) { console.log('fiche absente :', re); continue; }
    const b64 = fs.readFileSync(path.join(SRC, f)).toString('base64');
    const res = await page.evaluate(`(async () => {
      const img = new Image(); img.src = 'data:image/png;base64,${b64}'; await img.decode();
      const W = img.naturalWidth, H = img.naturalHeight, c = new OffscreenCanvas(W, H), g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, W, H).data;
      // étiquettes : pixels crème (clairs, chauds, peu saturés)
      const m = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) { const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2]; m[i] = r > 170 && gg > 140 && b > 110 && r - b < 95 && r - b > 15 && r >= gg && gg >= b ? 1 : 0; }
      // composantes connexes (balayage + pile)
      const lab = new Int32Array(W * H), boxes = []; let n = 0;
      for (let i = 0; i < W * H; i++) if (m[i] && !lab[i]) {
        n++; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, cnt = 0; const st = [i]; lab[i] = n;
        while (st.length) { const j = st.pop(), x = j % W, y = (j / W) | 0; cnt++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          for (const k of [j - 1, j + 1, j - W, j + W]) if (k >= 0 && k < W * H && m[k] && !lab[k] && Math.abs((k % W) - x) <= 1) { lab[k] = n; st.push(k); } }
        const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
        if (bw > W * 0.05 && bw < W * 0.14 && bh > H * 0.012 && bh < H * 0.06 && cnt > bw * bh * 0.3) boxes.push({ x0, y0, x1, y1 });
      }
      // rangées : le BAS des étiquettes est aligné (le haut peut se coller à un vêtement clair au-dessus)
      boxes.sort((a, b) => a.y1 - b.y1);
      const rows = []; for (const b of boxes) { const r = rows.find((r) => Math.abs(r[0].y1 - b.y1) < H * 0.015); if (r) r.push(b); else rows.push([b]); }
      return { W, H, rows: rows.filter((r) => r.length >= 3 && r[0].y1 > H * 0.12).map((r) => r.sort((a, b) => a.x0 - b.x0).map((b) => [b.x0, b.y0, b.x1, b.y1])) };
    })()`);
    // une fiche individuelle peut avoir d'autres étiquettes (vues de face, profil…) : on garde les premières rangées
    // colonnes : médianes des rangées complètes ; une étiquette manquante ou déformée est reconstituée
    const med = (a) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
    const full = res.rows.filter((r) => r.length >= 8).map((r) => r.slice(-8));
    if (!full.length) { console.log(f, ': aucune rangée complète — ignorée'); continue; }
    const cols = [...Array(8)].map((_, i) => med(full.map((r) => (r[i][0] + r[i][2]) / 2)));
    const lw = med(full.flat().map((b) => b[2] - b[0])), lh = med(full.flat().map((b) => b[3] - b[1]));
    // grille régulière : chaque case reprend les colonnes médianes et le bas médian de sa rangée (une étiquette
    // mal repérée — coupée par le texte, collée à un vêtement clair — ne décale plus sa vignette)
    const rows = res.rows.map((r) => { const y1 = med(r.map((b) => b[3])); return cols.map((cx) => [cx - lw / 2, y1 - lh, cx + lw / 2, y1]); }).filter((r, i, a) => true).slice(0, ids.length);
    if (rows.length < ids.length) { console.log(`${f} : ${rows.length} rangées trouvées sur ${ids.length} — ignorée`); continue; }
    for (let r = 0; r < ids.length; r++) {
      const row = rows[r];
      // hauteur de la vignette : jusqu'à la rangée précédente (ou même pas que la rangée suivante pour la première)
      const pitch = opt.pitch ?? (r > 0 ? row[0][1] - rows[r - 1][0][3] : (rows[1] ? rows[1][0][1] - rows[0][0][3] : (row[0][2] - row[0][0]) * 1.25));
      // toute la photo visible de chaque case : largeur de l'étiquette, du cadre du haut jusqu'à l'étiquette
      const cells0 = row.map(([x0, y0, x1]) => { const w = x1 - x0, cx = (x0 + x1) / 2, top = y0 - pitch + pitch * 0.05, h = y0 - top - 4; const cw = w * 0.98; return [Math.round(cx - cw / 2), Math.round(top), Math.round(cw), Math.round(h)]; });
      const map = opt.cols?.[ids[r]], cells = map ? map.map((k) => cells0[k]) : cells0;
      const out = await page.evaluate(`(async () => {
        const img = new Image(); img.src = 'data:image/png;base64,${b64}'; await img.decode();
        // retire les traits clairs du cadre de la fiche en haut et en bas de chaque case
        const src = new OffscreenCanvas(img.naturalWidth, img.naturalHeight), sg = src.getContext('2d'); sg.drawImage(img, 0, 0);
        const lum = (x, y, w) => { const d = sg.getImageData(x, y, w, 1).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; return s / (d.length / 4); };
        const cells = ${JSON.stringify(cells)}.map(([x, y, w, h]) => {
          const ref = [...Array(10)].map((_, i) => lum(x + 4, y + 14 + i, w - 8)).sort((a, b) => a - b)[5];
          let t = 0; for (let i = 0; i < 12; i++) if (lum(x + 4, y + i, w - 8) > ref + 22) t = i + 2;
          const refB = [...Array(10)].map((_, i) => lum(x + 4, y + h - 24 + i, w - 8)).sort((a, b) => a - b)[5];
          let b = 0; for (let i = 0; i < 8; i++) if (lum(x + 4, y + h - 1 - i, w - 8) > refB + 22) b = i + 2;
          return [x, y + t, w, h - t - b];
        });
        const c = new OffscreenCanvas(${FW * 8}, ${FH}), g = c.getContext('2d');
        cells.forEach(([x, y, w, h], i) => {
          // agrandissement progressif (×1,5 par étape) puis netteté (masque flou)
          let cur = new OffscreenCanvas(w, h); cur.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h);
          // case haute (tête en haut, cou et buste en bas) : on garde la tête entière, en largeur réduite,
          // les côtés vides étant comblés par la même photo, agrandie et floutée
          const tall = h > w * 1.12, hh = tall ? Math.min(h, w * 1.25) : h;
          const s = tall ? ${FH} / hh : Math.max(${FW} / w, ${FH} / h);
          while (cur.width * 1.5 < w * s) { const n = new OffscreenCanvas(Math.round(cur.width * 1.5), Math.round(cur.height * 1.5)), ng = n.getContext('2d'); ng.imageSmoothingQuality = 'high'; ng.drawImage(cur, 0, 0, n.width, n.height); cur = n; }
          const fr = new OffscreenCanvas(${FW}, ${FH}), fg = fr.getContext('2d'); fg.imageSmoothingQuality = 'high';
          const dw = w * s, dh = h * s;
          if (tall) { const k = ${FW} / w; fg.filter = 'blur(18px) brightness(0.8)'; fg.drawImage(cur, (${FW} - w * k) / 2, 0, w * k, h * k); fg.filter = 'none'; }
          fg.drawImage(cur, (${FW} - dw) / 2, 0, dw, dh);
          if (tall) for (const [a, b] of [[(${FW} - dw) / 2 - 1, (${FW} - dw) / 2 + 14], [(${FW} + dw) / 2 + 1, (${FW} + dw) / 2 - 14]]) { // raccord fondu
            const gr = fg.createLinearGradient(a, 0, b, 0); gr.addColorStop(0, 'rgba(0,0,0,0.2)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); fg.fillStyle = gr; fg.fillRect(Math.min(a, b), 0, 15, ${FH}); }
          const bl = new OffscreenCanvas(${FW}, ${FH}), bg = bl.getContext('2d'); bg.filter = 'blur(1.3px)'; bg.drawImage(fr, 0, 0);
          const d = fg.getImageData(0, 0, ${FW}, ${FH}), p = d.data, q = bg.getImageData(0, 0, ${FW}, ${FH}).data;
          for (let k = 0; k < p.length; k += 4) for (let j = 0; j < 3; j++) p[k + j] = p[k + j] + 0.85 * (p[k + j] - q[k + j]);
          fg.putImageData(d, 0, 0);
          g.drawImage(fr, i * ${FW}, 0);
        });
        const u = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: 0.88 })).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s);
      })()`);
      fs.writeFileSync(path.join(OUT, ids[r] + '.webp'), Buffer.from(out, 'base64'));
      done[ids[r]] = `${f} (${cells[0][2]}×${cells[0][3]} px)`;
      if (opt.hero) { // grand portrait de la rangée (écran titre) : 4:5, du haut des cases au bas des étiquettes
        const top = cells0[0][1] + 8, bot = Math.round(row[0][3]), hh = bot - top, hw = Math.min(Math.round(hh * 0.8), opt.heroMaxW ?? 1e9), hx = Math.round(res.W * opt.hero - hw / 2);
        const hb = await page.evaluate(`(async () => {
          const img = new Image(); img.src = 'data:image/png;base64,${b64}'; await img.decode();
          const [x, y, w, h] = [${hx}, ${top}, ${hw}, ${hh}], OW = 384, OH = 480;
          let cur = new OffscreenCanvas(w, h); cur.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h);
          const s = Math.max(OW / w, OH / h);
          while (cur.width * 1.5 < w * s) { const n = new OffscreenCanvas(Math.round(cur.width * 1.5), Math.round(cur.height * 1.5)), ng = n.getContext('2d'); ng.imageSmoothingQuality = 'high'; ng.drawImage(cur, 0, 0, n.width, n.height); cur = n; }
          const fr = new OffscreenCanvas(OW, OH), fg = fr.getContext('2d'); fg.imageSmoothingQuality = 'high'; fg.drawImage(cur, (OW - w * s) / 2, (OH - h * s) / 2, w * s, h * s);
          const bl = new OffscreenCanvas(OW, OH), bg = bl.getContext('2d'); bg.filter = 'blur(1.4px)'; bg.drawImage(fr, 0, 0);
          const d = fg.getImageData(0, 0, OW, OH), p = d.data, q = bg.getImageData(0, 0, OW, OH).data;
          for (let k = 0; k < p.length; k += 4) for (let j = 0; j < 3; j++) p[k + j] = p[k + j] + 0.9 * (p[k + j] - q[k + j]);
          fg.putImageData(d, 0, 0);
          const u = new Uint8Array(await (await fr.convertToBlob({ type: 'image/webp', quality: 0.9 })).arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 0x8000) t += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(t);
        })()`);
        fs.writeFileSync(path.join(OUT, ids[r] + '_hero.webp'), Buffer.from(hb, 'base64'));
        heroes.push(ids[r]);
      }
    }
  }
  if (process.argv.includes('--planche')) {
    const ids = Object.keys(done), strips = ids.map((id) => fs.readFileSync(path.join(OUT, id + '.webp')).toString('base64'));
    const b = await page.evaluate(`(async () => {
      const S = ${JSON.stringify(strips)}, c = new OffscreenCanvas(${FW * 8 / 2}, S.length * ${FH / 2}), g = c.getContext('2d');
      for (let i = 0; i < S.length; i++) { const im = new Image(); im.src = 'data:image/webp;base64,' + S[i]; await im.decode(); g.drawImage(im, 0, i * ${FH / 2}, ${FW * 4}, ${FH / 2}); }
      const u = new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.85 })).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s);
    })()`);
    fs.writeFileSync(path.join(ROOT, 'captures', 'expressions_planche.jpg'), Buffer.from(b, 'base64'));
  }
} finally { await page.close(); }
const ids = Object.keys(done);
fs.writeFileSync(path.join(ROOT, 'web', 'generated', 'expr.js'), `// GÉNÉRÉ par tools/build_expressions.mjs — portraits réalistes disponibles (web/generated/expr/<id>.webp, 8 vignettes ${FW}×${FH})\nexport default ${JSON.stringify({ w: FW, h: FH, frames: ['neutre', 'heureux', 'hilare', 'surpris', 'mefiant', 'furieux', 'triste', 'panique'], ids, heroes })};\n`);
for (const id of ids) console.log(id.padEnd(12), done[id]);
console.log(ids.length, 'personnages');
