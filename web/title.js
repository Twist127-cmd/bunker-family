// Écran titre (version téléphone) : l'affiche animée en fond plein écran.
// Néon qui grésille, éclairs, braises qui montent, cendres, lent mouvement de caméra, vignettage.
// Effets réduits : affiche fixe, sans particules ni grésillement.

const poster = new Image();
let posterOff = null;
const sprites = {};
function sprite(r, col) {
  const k = r + col; if (sprites[k]) return sprites[k];
  const c = document.createElement('canvas'); c.width = c.height = r * 2; const g = c.getContext('2d'), gr = g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2); return (sprites[k] = c);
}
const rnd = (i) => { let t = Math.imul((i | 0) + 0x9e3779b9, 2654435761) >>> 0; t ^= t >>> 13; t = Math.imul(t, 1274126177) >>> 0; return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export function preloadTitle() { if (!poster.src) poster.src = './cine/affiche.webp'; }
// éclair de l'affiche (fractions de l'image)
const BOLT = [0.8, 0.22];

// t en secondes ; renvoie la hauteur (px CSS) occupée par l'affiche, pour placer le reste
export function drawTitle(canvas, t, reduced) {
  preloadTitle();
  const dpr = Math.min(2, window.devicePixelRatio || 1), cw = canvas.clientWidth, chh = canvas.clientHeight;
  const W = Math.max(1, Math.round(Math.min(900, cw * dpr))), H = Math.max(1, Math.round((W * chh) / Math.max(1, cw)));
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const ctx = canvas.getContext('2d'), S = W / 540;
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.filter = 'none';
  ctx.fillStyle = '#060203'; ctx.fillRect(0, 0, W, H);
  if (!poster.complete || !poster.naturalWidth) return 0;
  if (!posterOff) { const c = document.createElement('canvas'); c.width = poster.naturalWidth; c.height = poster.naturalHeight; const g = c.getContext('2d'); g.filter = 'saturate(0.35) brightness(0.42) contrast(1.1)'; g.drawImage(poster, 0, 0); posterOff = c; }
  // affiche : le titre occupe toute la largeur (les bords de l'affiche débordent), lent mouvement
  const z = 1.32 + (reduced ? 0 : 0.025 * Math.sin(t / 11)), pw = W * z, ph = (pw * poster.naturalHeight) / poster.naturalWidth;
  const px = (W - pw) / 2 + (reduced ? 0 : Math.sin(t / 9) * W * 0.012), py = Math.min(0, H * 0.02) - ph * 0.04;
  // néon : allumé, avec de brefs grésillements (toutes les ~7 s)
  let on = 1;
  if (!reduced) { const cyc = t % 7.3, slot = Math.floor(t * 12); if (cyc > 6.6) on = rnd(slot) > 0.45 ? 1 : 0.2 + 0.3 * rnd(slot + 1); on *= 0.95 + 0.05 * Math.sin(t * 31) * Math.sin(t * 7); }
  ctx.drawImage(posterOff, px, py, pw, ph);
  ctx.globalAlpha = clamp(on); ctx.drawImage(poster, px, py, pw, ph); ctx.globalAlpha = 1;
  // fondu du bas de l'affiche dans le noir
  const fy0 = py + ph * 0.72, fy1 = py + ph, g = ctx.createLinearGradient(0, fy0, 0, fy1); g.addColorStop(0, 'rgba(6,2,3,0)'); g.addColorStop(1, 'rgba(6,2,3,1)'); ctx.fillStyle = g; ctx.fillRect(0, fy0, W, fy1 - fy0 + 1);
  // lueur rouge du néon sur tout l'écran
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.16 * on; ctx.drawImage(sprite(64, 'rgba(255,40,20,0.9)'), -W * 0.3, py, W * 1.6, ph * 1.3);
  ctx.globalAlpha = 0.1; ctx.drawImage(sprite(64, 'rgba(255,60,20,0.9)'), -W * 0.2, H * 0.75, W * 1.4, H * 0.5);
  if (!reduced) {
    // éclairs : un toutes les 9 à 14 s, en double flash
    const per = 11.5, k = Math.floor(t / per), dt = t - k * per - 2 - rnd(k) * 6;
    for (const off of [0, 0.22]) { const d = dt - off; if (d > 0 && d < 0.2) { const a = 1 - d / 0.2; ctx.globalAlpha = 0.55 * a; const r = pw * 0.45; ctx.drawImage(sprite(64, 'rgba(255,255,255,1)'), px + BOLT[0] * pw - r, py + BOLT[1] * ph - r, r * 2, r * 2); ctx.globalAlpha = 0.08 * a; ctx.fillStyle = '#ffdede'; ctx.fillRect(0, 0, W, H); } }
    // braises qui montent
    const em = sprite(16, 'rgba(255,140,40,1)');
    for (let i = 0; i < 46; i++) {
      const p = (t * (0.035 + rnd(i + 80) * 0.05) + rnd(i + 81)) % 1, x = rnd(i + 82) * W + Math.sin(t * 0.8 + i) * 24 * S, y = H * (1.05 - p * 1.1), sz = (2 + rnd(i + 83) * 5) * S;
      ctx.globalAlpha = Math.sin(p * Math.PI) * (0.45 + 0.4 * Math.sin(t * 6 + i)); ctx.drawImage(em, x - sz, y - sz, sz * 2, sz * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    // cendres qui tombent
    for (let i = 0; i < 60; i++) { const d = 0.3 + rnd(i + 50) * 0.7, x = (rnd(i + 51) * W + t * 12 * S * d + Math.sin(t * 0.7 + i) * 10 * S) % W, y = (rnd(i + 52) * H + t * (14 + 22 * d) * S) % H; ctx.globalAlpha = 0.35 * d; ctx.fillStyle = i % 3 ? '#7a706a' : '#b8ada4'; ctx.fillRect(x, y, 2 * S * d + 1, 2 * S * d + 1); }
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  // vignettage
  const v = ctx.createRadialGradient(W / 2, H * 0.4, Math.min(W, H) * 0.35, W / 2, H * 0.45, Math.hypot(W, H) * 0.62); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.7)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  return ((py + ph * 0.8) * cw) / W;
}
