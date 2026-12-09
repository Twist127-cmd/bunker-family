// Portraits réalistes (version téléphone) : bandes de 8 expressions découpées des fiches IA
// (web/generated/expr/<id>.webp, cf. tools/build_expressions.mjs). Chargement à la demande, repli possible sur le pixel art.
import EXPR from './generated/expr.js';

const strips = {};
export const REAL_FRAMES = EXPR.frames;
export const hasReal = (id) => EXPR.ids.includes(id);
export function loadReal(id) {
  if (!hasReal(id)) return null;
  if (!strips[id]) { const i = new Image(); i.decoding = 'async'; i.src = `./generated/expr/${id}.webp`; strips[id] = i; }
  return strips[id];
}
export const realReady = (id) => { const i = loadReal(id); return !!(i && i.complete && i.naturalWidth); };
export function preloadReal(ids) { for (const id of ids) loadReal(id); }

// Dessine l'expression (nom du moteur : neutre, heureux, hilare…) en remplissant (x, y, w, h), recadrée sans déformation.
// fy : centrage vertical du recadrage (0 haut, 1 bas). Renvoie false si l'image n'est pas encore là.
export function drawReal(ctx, id, expr, x, y, w, h, fy = 0.4) {
  const img = loadReal(id); if (!img || !img.complete || !img.naturalWidth) return false;
  const fi = Math.max(0, REAL_FRAMES.indexOf(expr)), fw = EXPR.w, fh = EXPR.h;
  const s = Math.max(w / fw, h / fh), sw = w / s, sh = h / s;
  ctx.drawImage(img, fi * fw + (fw - sw) / 2, (fh - sh) * fy, sw, sh, x, y, w, h);
  return true;
}

// Portrait dans (0, 0, W, H), en « cover » : toute la photo de la case (déjà centrée sur le visage), au même cadrage
// pour tout le monde — rien ne peut décentrer l'image. sc / dx / dy : respiration, balancement (fractions de W).
export function drawFace(ctx, id, expr, W, H, o = {}) {
  const img = loadReal(id); if (!img || !img.complete || !img.naturalWidth) return false;
  const fi = Math.max(0, REAL_FRAMES.indexOf(expr)), s = Math.max(W / EXPR.w, H / EXPR.h) * (o.sc ?? 1);
  const dw = EXPR.w * s, dh = EXPR.h * s;
  const x = (W - dw) / 2 + (o.dx ?? 0) * W, y = (H - dh) * (o.fy ?? 0.3) + (o.dy ?? 0) * W;
  ctx.drawImage(img, fi * EXPR.w, 0, EXPR.w, EXPR.h, x, y, dw, dh);
  return true;
}
