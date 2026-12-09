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
