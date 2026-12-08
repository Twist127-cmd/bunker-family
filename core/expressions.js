// Expressions faciales officielles (Info/Expression Sheet 1-3.png) et correspondances.
// Le contenu, le moteur et le rendu appellent une expression par son nom français OU anglais.
export const EXPRESSIONS = ['neutre', 'heureux', 'hilare', 'surpris', 'mefiant', 'furieux', 'triste', 'panique'];

// Index stable (format ESP32 : uint8_t) — même ordre que les planches
export const EXPR_INDEX = Object.fromEntries(EXPRESSIONS.map((e, i) => [e, i]));

export const EXPR_EN = { neutre: 'neutral', heureux: 'happy', hilare: 'laugh', surpris: 'surprise', mefiant: 'suspicious', furieux: 'angry', triste: 'sad', panique: 'panic' };

const ALIAS = {
  neutral: 'neutre', happy: 'heureux', laugh: 'hilare', surprise: 'surpris', suspicious: 'mefiant', angry: 'furieux', sad: 'triste', panic: 'panique',
  // anciens noms / synonymes
  rire: 'hilare', colere: 'furieux', suspicieux: 'mefiant', 'méfiant': 'mefiant', 'paniqué': 'panique', panique: 'panique', fatigue: 'triste', peur: 'panique', content: 'heureux', choque: 'surpris',
};

export function normalizeExpr(e) {
  if (!e) return 'neutre';
  if (EXPR_INDEX[e] !== undefined) return e;
  return ALIAS[e] || null;
}
export function isExpr(e) { return normalizeExpr(e) !== null; }
