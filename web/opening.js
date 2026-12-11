// BUNKER FAMILY — cinématique d'ouverture (version web), ~96 s, calée sur la musique (web/audio/ouverture.m4a,
// repères CUES de web/score.js). Plans = images (web/cine/*.webp) animées : mouvements de caméra, neige en
// profondeur, cendres, braises, débris, halos, lampes torches, flash, onde de choc, éclat lumineux, grain de film,
// vignettage, étalonnage ; visages de la famille (web/generated/faces) ; titre néon ; dédicace personnalisée.
// Tant qu'une image manque, un plan provisoire la remplace (pour pouvoir régler le montage).
import { CUES } from './score.js';
import { getAudio, getScore, platform } from './platform.js';
import { drawRoom } from './hd.js';
import FACES from './generated/faces.js';
import EXPR from './generated/expr.js';

// a_… à h_… : plans de coupe en paysage 16:9 (la caméra y cadre une bande verticale)
const IMGS = ['01_ciel', '02_village', '03_maison', '04_fenetre', '05_tele', '06_guirlande', '07_horizon', '08_onde', '09_jardin', '10_escalier', '11_porte', '12_noir', '13_bunker', 'affiche', '14_neige_premier_plan', '15_debris',
  'a_horloge', 'b_table', 'c_vin', 'd_vitre', 'e_pieds', 'f_volant', 'g_dehors', 'h_papier'];
// Réglages par image (coordonnées 0-1 dans l'image).
//   lamps : [u, v, rayon (fraction de la largeur), couleur, scintillement 0-1] — halos additifs posés sur les lumières de l'image
//   smoke : cheminée ; screen : écran de télé [u, v, w, h] ; blast : point de l'explosion ; gap : porte entrouverte
//   torch : lampe torche de l'image [u, v] ; bolt : éclair de l'affiche
const WARM = '255,185,100', MOON = '190,215,255', RED = '255,60,30';
export const TUNE = {
  '01_ciel': { lamps: [[0.89, 0.225, 0.16, MOON, 0], [0.4, 0.9, 0.2, WARM, 0.3]] },
  '02_village': { lamps: [[0.39, 0.09, 0.1, MOON, 0], [0.8, 0.2, 0.12, WARM, 0.15], [0.52, 0.41, 0.06, WARM, 0.3], [0.64, 0.41, 0.06, WARM, 0.3], [0.78, 0.41, 0.06, WARM, 0.3], [0.64, 0.5, 0.05, WARM, 0.2], [0.77, 0.47, 0.09, WARM, 0.5]], smoke: [0.52, 0.29] },
  '03_maison': { lamps: [[0.35, 0.09, 0.1, MOON, 0], [0.84, 0.17, 0.13, WARM, 0.15], [0.43, 0.42, 0.06, WARM, 0.3], [0.62, 0.42, 0.06, WARM, 0.3], [0.81, 0.42, 0.06, WARM, 0.3], [0.38, 0.56, 0.08, WARM, 0.25], [0.62, 0.51, 0.04, WARM, 0.2], [0.82, 0.52, 0.1, WARM, 0.5]], smoke: [0.44, 0.24] },
  '04_fenetre': { lamps: [[0.58, 0.38, 0.12, WARM, 0.1], [0.6, 0.52, 0.12, WARM, 0.6], [0.81, 0.42, 0.12, WARM, 0.4]] },
  '05_tele': { screen: [0.285, 0.315, 0.325, 0.215], lamps: [[0.17, 0.16, 0.16, WARM, 0.05], [0.92, 0.07, 0.06, MOON, 0]] },
  '06_guirlande': { bulbs: [[0.31, 0.6, 0.3, '255,50,20'], [0.53, 0.24, 0.24, '255,160,30'], [0.72, 0.31, 0.18, '60,255,60'], [0.85, 0.23, 0.16, '60,120,255'], [0.93, 0.1, 0.16, '255,40,20'], [0.03, 0.11, 0.08, WARM]] },
  '07_horizon': { blast: [0.62, 0.21], lamps: [[0.31, 0.09, 0.08, MOON, 0], [0.72, 0.55, 0.12, WARM, 0.3], [0.48, 0.38, 0.06, WARM, 0.3]] },
  '08_onde': { blastAt: [0.7, 0.33], lamps: [[0.82, 0.15, 0.1, '255,140,70', 0.8], [0.1, 0.35, 0.14, '255,90,30', 0.9]] },
  '09_jardin': { lamps: [[0.5, 0.52, 0.12, WARM, 0.25], [0.06, 0.79, 0.12, '235,245,255', 0.2], [0.97, 0.75, 0.12, '235,245,255', 0.2]] },
  '10_escalier': { lamps: [[0.17, 0.12, 0.16, WARM, 0.35], [0.39, 0.33, 0.1, WARM, 0.35], [0.45, 0.42, 0.06, WARM, 0.35], [0.49, 0.46, 0.04, WARM, 0.35]] },
  '11_porte': { gap: [0.38, 0.55] },
  '12_noir': { torch: [0.07, 0.43] },
  '13_bunker': { lamps: [[0.47, 0.05, 0.22, WARM, 0.08], [0.03, 0.6, 0.06, WARM, 0.5], [0.75, 0.3, 0.25, '255,120,80', 0.3]] },
  affiche: { bolt: [0.8, 0.22] },
  a_horloge: { lamps: [[0.3, 0.41, 0.06, WARM, 0.5], [0.06, 0.06, 0.05, WARM, 0.3], [0.17, 0.98, 0.05, WARM, 0.3]] },
  b_table: { lamps: [[0.17, 0.31, 0.03, WARM, 0.6], [0.13, 0.31, 0.03, WARM, 0.6], [0.2, 0.52, 0.03, WARM, 0.6], [0.74, 0.54, 0.03, WARM, 0.6], [0.98, 0.35, 0.04, WARM, 0.5], [0.94, 0.47, 0.04, WARM, 0.5]] },
  c_vin: { lamps: [[0.26, 0.27, 0.07, WARM, 0.7], [0.9, 0.15, 0.04, WARM, 0.3]] },
  d_vitre: { lamps: [[0.78, 0.2, 0.14, '255,120,40', 0.8], [0.86, 0.4, 0.1, '255,120,40', 0.8], [0.04, 0.58, 0.08, '255,140,60', 0.6], [0.28, 0.48, 0.04, WARM, 0.3]] },
  e_pieds: { lamps: [[0.42, 0.2, 0.06, '235,245,255', 0.4], [0.66, 0.05, 0.06, '235,245,255', 0.4]] },
  f_volant: { lamps: [[0.18, 0.1, 0.1, '255,40,30', 0.5]] },
  g_dehors: { lamps: [[0.3, 0.41, 0.2, RED, 0.3], [0.87, 0.2, 0.03, WARM, 0.3], [0.99, 0.17, 0.03, WARM, 0.3], [0.74, 0.28, 0.03, WARM, 0.3], [0.82, 0.04, 0.03, WARM, 0.3]] },
  h_papier: { lamps: [[0.17, 0.12, 0.05, WARM, 0.4], [0.26, 0.69, 0.05, '255,245,220', 0.15]] },
};
const B = CUES.bar;

// ── Chargement (images, musique, visages) ──
const store = { img: {}, faces: {}, expr: {}, audio: null, started: false, ready: null };
function loadImg(src) { return new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; }); }
export function preloadOpening() {
  if (store.ready) return store.ready;
  store.ready = (async () => {
    await Promise.all([
      ...IMGS.map(async (n) => { store.img[n] = await loadImg(`./cine/${n}.webp`); }),
      ...FACES.map(async (id) => { store.faces[id] = await loadImg(`./generated/faces/${id}.png`); }),
      ...EXPR.ids.map(async (id) => { store.expr[id] = await loadImg(`./generated/expr/${id}.webp`); }),
      (async () => { try { const r = await fetch('./audio/ouverture.m4a'); store.audioData = await r.arrayBuffer(); } catch {} })(),
    ]);
  })();
  return store.ready;
}

// ── Aides ──
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
const lerp = (a, b, k) => a + (b - a) * k;
const rnd = (i) => { let t = Math.imul((i | 0) + 0x9e3779b9, 2654435761) >>> 0; t ^= t >>> 13; t = Math.imul(t, 1274126177) >>> 0; return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
function sprite(r, col) { const c = document.createElement('canvas'); c.width = c.height = r * 2; const g = c.getContext('2d'), gr = g.createRadialGradient(r, r, 0, r, r, r); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2); return c; }

// plan provisoire si l'image n'est pas encore là
function placeholder(name, W, H) {
  const c = document.createElement('canvas'); c.width = 540; c.height = 810; const g = c.getContext('2d');
  const room = { '10_escalier': 'couloir', '11_porte': 'sas', '12_noir': 'dortoir', '13_bunker': 'commune', '05_tele': 'commune', '06_guirlande': 'commune' }[name];
  if (room) { drawRoom(g, room, 540, 810, 3000, { food: 70, water: 70, energy: 80, morale: 70, security: 70, day: 1, crisis: [], night: name === '12_noir' }, { still: true }); }
  else {
    const red = ['08_onde', '09_jardin'].includes(name), gr = g.createLinearGradient(0, 0, 0, 810);
    gr.addColorStop(0, red ? '#2a0606' : '#05081a'); gr.addColorStop(0.6, red ? '#c0401a' : '#1d2a52'); gr.addColorStop(1, red ? '#3a2a24' : '#c8d4ec'); g.fillStyle = gr; g.fillRect(0, 0, 540, 810);
    for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(255,255,255,${rnd(i) * 0.8})`; g.fillRect(rnd(i + 1) * 540, rnd(i + 2) * 450, 1.5, 1.5); }
    g.fillStyle = '#0a0d18'; for (let x = 0; x < 540; x += 30) { const h = 60 + rnd(x) * 120; g.fillRect(x, 560 - h, 28, h + 40); }
    g.fillStyle = '#ffc94a'; for (let i = 0; i < 40; i++) g.fillRect(rnd(i + 9) * 540, 460 + rnd(i + 19) * 110, 4, 5);
  }
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 760, 540, 50); g.fillStyle = '#ffc94a'; g.font = 'bold 22px system-ui'; g.textAlign = 'center'; g.fillText(`image ${name}.webp à venir`, 270, 792);
  return c;
}

// ── Le film ──
// Chaque plan : de t0 à t1 (s), image, caméra (centre x,y et zoom, début → fin), étalonnage, effets, dessin propre.
function shots() {
  const C = CUES;
  return [
    // ACTE 1 — l'heure, la montagne, le village, la maison, la fenêtre, la table du réveillon
    // (plans de coupe en paysage : on cadre une bande verticale ; « cut » = coupe franche, sans fondu au noir)
    { t0: 0, t1: 1.5 * B, img: 'a_horloge', cam: [[0.665, 0.3, 1.25], [0.67, 0.5, 1.06]], grade: 'warm', tick: 1 },
    // la nuit tombe sur la montagne : de la lune au village
    { t0: 1.5 * B, t1: 3 * B, img: '01_ciel', cam: [[0.66, 0.2, 1.12], [0.45, 0.78, 1.04]], snow: 1, grade: 'night' },
    // la rue, puis travelling avant jusqu'à la maison (02 et 03 ont le même cadrage : le zoom s'enchaîne)
    { t0: 3 * B, t1: 4.25 * B, img: '02_village', cam: [[0.45, 0.6, 1.02], [0.64, 0.46, 1.35]], snow: 1, grade: 'night', smoke: 1 },
    { t0: 4.25 * B, t1: 5.5 * B, img: '03_maison', cam: [[0.62, 0.45, 1.1], [0.6, 0.45, 1.55]], snow: 1, grade: 'night', smoke: 1 },
    { t0: 5.5 * B, t1: 7 * B, img: '04_fenetre', cam: [[0.45, 0.45, 1.05], [0.6, 0.52, 1.35]], snow: 0.6, grade: 'warm', faces: 'window' },
    // la table vue du dessus : travelling le long de la raclette
    { t0: 7 * B, t1: C.act2, img: 'b_table', cam: [[0.3, 0.5, 1.08], [0.56, 0.42, 1.2]], grade: 'warm', cut: 1 },
    // ACTE 2 — la télé, la guirlande qui grésille, le vin qui frissonne, l'horizon qui rougit
    { t0: C.act2, t1: C.act2 + 2 * B, img: '05_tele', cam: [[0.42, 0.4, 1.05], [0.445, 0.425, 1.45]], grade: 'tv', tv: 1 },
    { t0: C.act2 + 2 * B, t1: C.act2 + 3.5 * B, img: '06_guirlande', cam: [[0.4, 0.55, 1.05], [0.55, 0.35, 1.2]], grade: 'warm', flicker: 1 },
    { t0: C.act2 + 3.5 * B, t1: C.act2 + 5 * B, img: 'c_vin', cam: [[0.36, 0.42, 1.08], [0.6, 0.44, 1.3]], grade: 'warm', tremor: 1, cut: 1 },
    { t0: C.act2 + 5 * B, t1: C.blast, img: '07_horizon', cam: [[0.62, 0.55, 1.02], [0.62, 0.26, 1.4]], snow: 0.4, grade: 'night', glowSky: 1 },
    // L'EXPLOSION — l'onde, puis la baie vitrée du salon qui vole en éclats
    { t0: C.blast, t1: C.blast + 1.5 * B, img: '08_onde', cam: [[0.55, 0.45, 1.4], [0.5, 0.55, 1.08]], grade: 'fire', blast: 1, ash: 1, embers: 1, debris: 1 },
    { t0: C.blast + 1.5 * B, t1: C.run, img: 'd_vitre', cam: [[0.63, 0.4, 1.15], [0.58, 0.48, 1.02]], grade: 'fire', handheld: 1.5, embers: 0.6, ash: 0.3, debris: 0.3, cut: 1 },
    // LA FUITE — le jardin, les pantoufles dans l'escalier, la famille qui dévale
    { t0: C.run, t1: C.run + 2.5 * B, img: '09_jardin', cam: [[0.5, 0.5, 1.02], [0.48, 0.56, 1.5]], grade: 'fire', handheld: 1, ash: 1, embers: 0.5, siren: 1 },
    { t0: C.run + 2.5 * B, t1: C.stairs, img: 'e_pieds', cam: [[0.5, 0.35, 1.2], [0.52, 0.6, 1.04]], grade: 'bunker', handheld: 1.2, cut: 1 },
    { t0: C.stairs, t1: C.descent, img: '10_escalier', cam: [[0.45, 0.3, 1.05], [0.5, 0.62, 1.5]], grade: 'bunker', handheld: 0.5, faces: 'rush' },
    // LA PORTE — elle se referme, on serre le volant (CLANG), dehors le silence et la neige
    { t0: C.descent, t1: C.descent + 2 * B, img: '11_porte', cam: [[0.6, 0.5, 1.02], [0.45, 0.55, 1.3]], grade: 'bunker', door: 1 },
    { t0: C.descent + 2 * B, t1: C.clang + 0.4, img: 'f_volant', cam: [[0.44, 0.5, 1.0], [0.47, 0.5, 1.22]], grade: 'bunker', door: 1, clangFx: 1, handheld: 0.6, cut: 1 },
    { t0: C.clang + 0.4, t1: C.dark, img: 'g_dehors', cam: [[0.32, 0.42, 1.08], [0.57, 0.62, 1.18]], snow: 0.7, ash: 0.25, grade: 'night', cut: 1 },
    // LE NOIR — la lampe torche, le (dernier) rouleau de papier toilette
    { t0: C.dark, t1: C.torch + 2.2, img: '12_noir', cam: [[0.4, 0.5, 1.15], [0.6, 0.5, 1.25]], grade: 'bunker', torch: 1 },
    { t0: C.torch + 2.2, t1: C.title - 0.5 * B, img: 'h_papier', cam: [[0.56, 0.5, 1.02], [0.62, 0.52, 1.3]], grade: 'bunker', cut: 1 },
    // les lampes du bunker s'allument : on est chez nous
    { t0: C.title - 0.5 * B, t1: C.title, img: '13_bunker', cam: [[0.5, 0.5, 1.15], [0.5, 0.5, 1.05]], grade: 'warm', lightsOn: 1 },
    // l'affiche : néon qui s'allume, éclairs, braises, dédicace
    { t0: C.title, t1: C.end, img: 'affiche', grade: 'fire', title: 1, embers: 0.6 },
  ];
}
const CAPTIONS = [
  [0.9, 1.5 * B + 0.8, '24 décembre, 18 h 42.'],
  [5.5 * B + 0.4, CUES.act2 - 0.2, 'Toute la famille est réunie pour le réveillon.'],
  [CUES.act2 + 0.6, CUES.act2 + 2 * B, '« … restez chez vous. Ce n\'est pas un exercice. »', 'tv'],
  [CUES.run + 0.6, CUES.run + 2 * B, 'TOUT LE MONDE AU BUNKER !', 'shout'],
  [CUES.stairs + 0.3, CUES.stairs + 3 * B, '{N} personnes. Un escalier. Aucune patience.'],
  [CUES.descent + 1, CUES.dark - 0.2, '19 h 06. La porte se referme.'],
  [CUES.torch + 2.4, CUES.title - 0.2, '« Quelqu\'un a pensé au papier toilette ? »'],
  [CUES.title + 2.6, CUES.dedication + 0.2, 'Survivre à la fin du monde, c\'est facile. Survivre à sa famille, beaucoup moins.', 'quote'],
];
const NB = ['zéro', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf', 'vingt'];

let cur = null;
export const openingActive = () => !!cur;

// o = { vol (0-3), reduced, fam: [ids], gift: { prenom, message } | null, voice(id) }
export async function playOpening(o) {
  const el = document.createElement('div'); el.className = 'cine';
  el.innerHTML = '<canvas></canvas><div class="cap"><p></p></div><div class="load">Chargement…<i></i></div><button class="skip" type="button">Passer ›</button>';
  document.body.appendChild(el);
  const cv = el.querySelector('canvas'), cap = el.querySelector('.cap p'), load = el.querySelector('.load');
  el.classList.add('full');
  let done = false, raf = 0, src = null, synth = false;
  const end = () => { if (done) return; done = true; cancelAnimationFrame(raf); try { src && src.stop(); } catch {} if (synth) getScore()?.stop(0.6); el.classList.add('out'); setTimeout(() => el.remove(), 400); cur = null; resolveEnd(); };
  let resolveEnd; const finished = new Promise((r) => (resolveEnd = r));
  el.querySelector('.skip').addEventListener('click', (e) => { e.stopPropagation(); end(); });
  cur = { end };

  // chargement (8 s maximum, sinon on joue avec ce qu'on a)
  await Promise.race([preloadOpening(), new Promise((r) => setTimeout(r, 8000))]);
  if (done) return finished;
  load.remove();
  const a = o.vol ? getAudio() : null;
  let T0 = performance.now() / 1000, clock = () => performance.now() / 1000 - T0;
  if (a && store.audioData) {
    try {
      if (!store.audio) store.audio = await a.decodeAudioData(store.audioData.slice(0));
      src = a.createBufferSource(); src.buffer = store.audio;
      const g = a.createGain(); g.gain.value = [0, 0.55, 0.8, 1][o.vol] ?? 0.8; src.connect(g).connect(a.destination);
      const t = a.currentTime + 0.15; src.start(t); clock = () => a.currentTime - t;
    } catch (e) { console.warn('ouverture.m4a illisible ici (AAC absent ?) : musique synthétisée en direct', e); src = null; }
  }
  // secours : navigateur sans AAC (aperçu de VS Code, certains Chromium) → la même musique, jouée par le synthétiseur
  if (a && !src) { const sc = getScore(); sc?.setVolume([0, 0.5, 0.75, 1][o.vol] ?? 0.75); if (sc?.play('ouverture', { fade: 0 })) { const st = sc.cur; synth = window.__bfOpenSynth = true; clock = () => a.currentTime - st.t0; } }
  const F = a ? getScore()?.F : null;

  // ── surfaces ──
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.min(900, Math.round(innerWidth * dpr)), H = Math.round((W * innerHeight) / innerWidth);
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const S = W / 540; // échelle des effets
  const small = document.createElement('canvas'); small.width = Math.max(1, Math.round(W / 8)); small.height = Math.max(1, Math.round(H / 8));
  const sctx = small.getContext('2d');
  const grains = [0, 1, 2, 3].map((k) => { const c = document.createElement('canvas'); c.width = c.height = 160; const g = c.getContext('2d'), d = g.createImageData(160, 160); for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (Math.random() - 0.5) * 120; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); return c; });
  const vign = (() => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.6); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.75)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); return c; })();
  const dot = sprite(32, 'rgba(255,255,255,1)'), warm = sprite(64, 'rgba(255,190,110,0.9)'), ember = sprite(16, 'rgba(255,150,40,1)'), redGlow = sprite(64, 'rgba(255,60,30,0.9)');
  const sprC = {}; const spr = (rgb) => sprC[rgb] || (sprC[rgb] = sprite(64, `rgba(${rgb},0.9)`));
  const imgs = {}; const imgOf = (n) => imgs[n] || (imgs[n] = store.img[n] || placeholder(n, W, H));
  const N = o.fam.length, NBtxt = NB[N] ? NB[N][0].toUpperCase() + NB[N].slice(1) : String(N);
  const SH = shots();
  const fired = new Set(); const once = (k, f) => { if (!fired.has(k)) { fired.add(k); try { f(); } catch {} } };
  const faceOf = (id) => store.faces[id] || null;

  // dessine une image « cover » centrée sur (fx, fy) avec un zoom z
  function cover(img, fx, fy, z, alpha = 1) {
    const iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight;
    const sc = Math.max(W / iw, H / ih) * z, dw = iw * sc, dh = ih * sc;
    let x = W / 2 - fx * dw, y = H / 2 - fy * dh;
    x = clamp(x, W - dw, 0); y = clamp(y, H - dh, 0);
    ctx.globalAlpha = alpha; ctx.drawImage(img, x, y, dw, dh); ctx.globalAlpha = 1;
    return { x, y, dw, dh, at: (u, v) => [x + u * dw, y + v * dh] };
  }
  function grade(kind, k = 1) {
    const G = { night: ['rgba(40,70,140,0.28)', 'soft-light'], warm: ['rgba(255,150,60,0.22)', 'soft-light'], tv: ['rgba(80,120,200,0.25)', 'soft-light'], fire: ['rgba(255,80,20,0.3)', 'soft-light'], bunker: ['rgba(255,170,90,0.18)', 'soft-light'] }[kind];
    if (!G) return; ctx.globalCompositeOperation = G[1]; ctx.globalAlpha = k; ctx.fillStyle = G[0]; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  function glow(x, y, r, spr, a) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(a); ctx.drawImage(spr, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  function snow(t, k, wind = 0) {
    const n = o.reduced ? 60 : 170;
    for (let i = 0; i < n; i++) {
      const d = 0.25 + rnd(i) * 0.75, sp = (30 + 90 * d) * S, sz = (1 + 5 * d * d) * S;
      const x = ((rnd(i + 7) * W + Math.sin(t * 0.6 + i) * 18 * S * d + wind * t * 60 * S * d) % (W + 40)) - 20, y = ((rnd(i + 3) * H + t * sp) % (H + 40)) - 20;
      ctx.globalAlpha = k * (0.35 + 0.65 * d); ctx.drawImage(dot, x - sz, y - sz, sz * 2, sz * 2);
    }
    ctx.globalAlpha = 1;
    const fg = store.img['14_neige_premier_plan'];
    if (fg && !o.reduced) { // calque sur fond noir : fusion « écran » (le noir disparaît), proportions gardées, défile vers le bas
      const fh = H, fw = fh * fg.width / fg.height, fx = (W - fw) / 2 + Math.sin(t * 0.4) * 20 * S + wind * ((t * 40 * S) % fw * 0.1), yy = (t * 140 * S) % fh;
      ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.55 * k; ctx.drawImage(fg, fx, yy - fh, fw, fh); ctx.drawImage(fg, fx, yy, fw, fh); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  }
  function ash(t, k) { const n = o.reduced ? 40 : 120; for (let i = 0; i < n; i++) { const d = 0.3 + rnd(i + 50) * 0.7, x = ((rnd(i + 51) * W + t * 25 * S * d + Math.sin(t + i) * 10 * S) % W), y = ((rnd(i + 52) * H + t * (25 + 40 * d) * S) % H); ctx.globalAlpha = k * 0.6 * d; ctx.fillStyle = i % 3 ? '#8a7f78' : '#c8bdb4'; ctx.fillRect(x, y, 2 * S * d + 1, 2 * S * d + 1); } ctx.globalAlpha = 1; }
  function embers(t, k) { ctx.globalCompositeOperation = 'lighter'; const n = o.reduced ? 20 : 60; for (let i = 0; i < n; i++) { const p = (t * (0.08 + rnd(i + 80) * 0.12) + rnd(i + 81)) % 1, x = rnd(i + 82) * W + Math.sin(t * 2 + i) * 20 * S, y = H * (1.05 - p * 1.1), sz = (3 + rnd(i + 83) * 6) * S; ctx.globalAlpha = k * Math.sin(p * Math.PI) * (0.5 + 0.5 * Math.sin(t * 9 + i)); ctx.drawImage(ember, x - sz, y - sz, sz * 2, sz * 2); } ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  function debris(t, k, speed = 1) { const n = o.reduced ? 15 : 45; ctx.fillStyle = '#1a1210'; for (let i = 0; i < n; i++) { const p = (t * speed * (0.15 + rnd(i + 90) * 0.3) + rnd(i + 91)) % 1, x = W * (-0.1 + p * 1.2), y = rnd(i + 92) * H + Math.sin(p * 6 + i) * 30 * S, s = (2 + rnd(i + 93) * 7) * S; ctx.globalAlpha = k * 0.8; ctx.save(); ctx.translate(x, y); ctx.rotate(t * 3 * rnd(i + 94) + i); ctx.fillRect(-s, -s / 3, s * 2, s * 0.66); ctx.restore(); } ctx.globalAlpha = 1; const dbr = store.img['15_debris']; if (dbr && !o.reduced) { const dh = H * 1.1, dw = dh * dbr.width / dbr.height, z = 1 + ((t * speed * 0.35) % 1) * 0.6; ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.75 * k; ctx.drawImage(dbr, (W - dw * z) / 2, (H - dh * z) / 2, dw * z, dh * z); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; } }
  function faceAt(id, x, y, size, alpha = 1, lit = 1) {
    const f = faceOf(id); if (!f) return;
    ctx.globalAlpha = clamp(alpha); ctx.drawImage(f, x - size / 2, y - size / 2, size, size); ctx.globalAlpha = 1;
    if (lit < 1) { ctx.globalAlpha = clamp((1 - lit) * alpha); ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = '#000'; ctx.fillRect(x - size / 2, y - size / 2, size, size); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
  }
  // titre néon
  function neon(text, cx, cy, size, on) {
    ctx.save(); ctx.font = `900 ${size}px Georgia, 'Times New Roman', serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, size / 22); ctx.lineJoin = 'round';
    if (on > 0) { ctx.shadowColor = `rgba(255,30,20,${0.9 * on})`; ctx.shadowBlur = size * 0.45 * on; ctx.strokeStyle = `rgba(255,60,40,${on})`; ctx.strokeText(text, cx, cy); ctx.shadowBlur = size * 0.15; ctx.strokeText(text, cx, cy); }
    ctx.shadowBlur = 0; ctx.strokeStyle = on > 0 ? `rgba(255,200,190,${0.85 * on})` : 'rgba(80,20,18,0.8)'; ctx.lineWidth = Math.max(1, size / 60); ctx.strokeText(text, cx, cy);
    ctx.restore();
  }

  let posterOff = null;
  function makePosterOff(P) { const c = document.createElement('canvas'); c.width = P.width; c.height = P.height; const g = c.getContext('2d'); g.filter = 'saturate(0.35) brightness(0.42) contrast(1.1)'; g.drawImage(P, 0, 0); return c; }
  // visage réaliste (fiches d'expressions) : vignette fondue en ovale ; fi = 0 neutre … 7 panique
  const EXC = {};
  function realFace(id, fi) {
    const key = id + fi; if (EXC[key] !== undefined) return EXC[key];
    const strip = store.expr[id]; if (!strip) return (EXC[key] = null);
    const c = document.createElement('canvas'); c.width = EXPR.w; c.height = EXPR.h; const g = c.getContext('2d');
    g.drawImage(strip, fi * EXPR.w, 0, EXPR.w, EXPR.h, 0, 0, EXPR.w, EXPR.h);
    g.globalCompositeOperation = 'destination-in'; g.translate(EXPR.w / 2, EXPR.h * 0.47); g.scale(1, EXPR.h / EXPR.w);
    const gr = g.createRadialGradient(0, 0, EXPR.w * 0.2, 0, 0, EXPR.w * 0.5); gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(-EXPR.w, -EXPR.w, EXPR.w * 2, EXPR.w * 2);
    return (EXC[key] = c);
  }
  function realAt(id, fi, x, y, h, alpha = 1, lit = 1, op = 'source-over') {
    const f = realFace(id, fi); if (!f) return faceAt(id, x, y, h * 0.8, alpha, lit);
    const w = h * EXPR.w / EXPR.h; ctx.globalCompositeOperation = op; ctx.globalAlpha = clamp(alpha); ctx.filter = lit < 1 ? `brightness(${Math.max(0.05, lit)})` : 'none';
    ctx.drawImage(f, x - w / 2, y - h / 2, w, h); ctx.filter = 'none'; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  // silhouette humaine vue de dos, en pleine course (pieds en (x, y), hauteur h)
  function person(x, y, h, ph) {
    const sw = Math.sin(ph), bob = Math.abs(Math.cos(ph)) * h * 0.02, Y = (v) => y - v * h - bob;
    ctx.fillStyle = ctx.strokeStyle = '#120a06'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // jambes
    ctx.lineWidth = h * 0.075;
    for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + k * h * 0.05, Y(0.47)); ctx.lineTo(x + k * h * 0.06 + k * sw * h * 0.02, Y(0.24 + 0.05 * k * sw)); ctx.lineTo(x + k * h * 0.055, Y(0.02 + Math.max(0, 0.1 * k * sw))); ctx.stroke(); }
    // bras
    ctx.lineWidth = h * 0.05;
    for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + k * h * 0.12, Y(0.79)); ctx.lineTo(x + k * h * 0.16, Y(0.62 - 0.04 * k * sw)); ctx.lineTo(x + k * h * (0.15 - 0.03 * k * sw), Y(0.47 + 0.08 * k * sw)); ctx.stroke(); }
    // torse (épaules tombantes, taille plus fine)
    ctx.beginPath(); ctx.moveTo(x - h * 0.03, Y(0.86)); ctx.quadraticCurveTo(x - h * 0.14, Y(0.85), x - h * 0.135, Y(0.76)); ctx.lineTo(x - h * 0.1, Y(0.46)); ctx.lineTo(x + h * 0.1, Y(0.46)); ctx.lineTo(x + h * 0.135, Y(0.76)); ctx.quadraticCurveTo(x + h * 0.14, Y(0.85), x + h * 0.03, Y(0.86)); ctx.closePath(); ctx.fill();
    // cou et tête
    ctx.fillRect(x - h * 0.025, Y(0.9), h * 0.05, h * 0.06);
    ctx.beginPath(); ctx.ellipse(x, Y(0.935), h * 0.058, h * 0.07, 0, 0, 7); ctx.fill();
  }
  const fam = o.fam.filter((id) => faceOf(id) || store.expr[id]);
  const mask = document.createElement('canvas'); mask.width = W; mask.height = H; const mg = mask.getContext('2d');
  // ── image par image ──
  const frame = () => {
    if (done) return;
    raf = requestAnimationFrame(frame);
    const t = Math.max(0, window.__bfCineT ?? clock()); // __bfCineT : figer un instant (outil de capture)
    if (t > CUES.end + 0.3) { end(); return; }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const s = SH.find((x) => t >= x.t0 && t < x.t1) || SH[SH.length - 1];
    const k = clamp((t - s.t0) / (s.t1 - s.t0)), e = ease(k);
    // tremblement
    let shake = 0;
    if (s.blast) shake = Math.max(0, 1 - (t - CUES.blast) / 2.5) * 22;
    if (s.handheld) shake = Math.max(shake, 2.5 * s.handheld);
    if (s.tremor) shake = Math.max(shake, 0.8 + 5 * k * k); // le sol se met à vibrer avant l'explosion
    if (s.door && t > CUES.clang) shake = Math.max(shake, Math.max(0, 1 - (t - CUES.clang) / 0.8) * 18);
    if (s.title && t > CUES.title) shake = Math.max(shake, Math.max(0, 1 - (t - CUES.title) / 0.5) * 10);
    if (o.reduced) shake = 0;
    if (shake) ctx.translate((Math.sin(t * 47) + Math.sin(t * 31)) * shake * S * 0.5, (Math.cos(t * 41) + Math.sin(t * 23)) * shake * S * 0.5);
    // caméra (ralenti juste après l'explosion)
    const ke = s.blast ? 1 - (1 - k) ** 3 : e;
    const img = imgOf(s.img), tune = TUNE[s.img] || {};
    let vis = null;
    if (s.cam) { const [c0, c1] = s.cam; vis = cover(img, lerp(c0[0], c1[0], ke), lerp(c0[1], c1[1], ke), lerp(c0[2], c1[2], ke)); }
    // ── effets propres au plan ──
    if (tune.lamps && vis && !s.lightsOn) for (const [u, v, r, rgb, fl] of tune.lamps) { const [x, y] = vis.at(u, v); const f = 1 - fl * (0.5 + 0.5 * Math.sin(t * 11 + u * 40) * Math.sin(t * 4.3 + v * 30)); glow(x, y, r * vis.dw, spr(rgb), 0.32 * f); }
    if (s.smoke && tune.smoke) { const [x, y] = vis.at(...tune.smoke); for (let i = 0; i < 8; i++) { const p = (t * 0.14 + i / 8) % 1; ctx.globalAlpha = 0.16 * Math.sin(p * Math.PI); ctx.drawImage(dot, x + p * 60 * S - 20 * S * (1 + p * 2), y - p * 160 * S - 20 * S * (1 + p * 2), 40 * S * (1 + p * 2), 40 * S * (1 + p * 2)); } ctx.globalAlpha = 1; }
    if (s.tv) {
      const [u, v, w, h] = tune.screen; const [x, y] = vis.at(u, v), sw = w * vis.dw, sh = h * vis.dh;
      ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, sw, sh, sw * 0.08); ctx.clip();
      ctx.globalAlpha = 0.85; ctx.drawImage(grains[Math.floor(t * 30) % 4], x, y, sw, sh); ctx.globalAlpha = 1;
      if (t > s.t0 + 1.2) { ctx.fillStyle = 'rgba(160,10,10,0.92)'; ctx.fillRect(x, y + sh * 0.36, sw, sh * 0.28); ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(sh * 0.13)}px Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; if (Math.floor(t * 2) % 2 || t > s.t0 + 3) ctx.fillText('FLASH SPÉCIAL', x + sw / 2, y + sh / 2); }
      for (let j = 0; j < sh; j += 3 * S) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x, y + j, sw, S); }
      ctx.restore();
      glow(x + sw / 2, y + sh / 2, sw * 0.9, dot, 0.12 + 0.05 * Math.sin(t * 40));
      once('static', () => F?.static(getAudio().currentTime + 0.05, 4.2, 0.8));
    }
    if (s.flicker) {
      const fl = Math.sin(t * 13) + Math.sin(t * 29) + Math.sin(t * 7.3) > 1.2 * (1.2 - k) || (k > 0.55 && Math.floor(t * 9) % 3 === 0);
      if (fl) { ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(0, 0, W, H); for (const [u, v, r] of tune.bulbs || []) { const [x, y] = vis.at(u, v); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.arc(x, y, r * vis.dw * 0.35, 0, 7); ctx.fill(); } }
      else for (const [u, v, r, rgb] of tune.bulbs || []) { const [x, y] = vis.at(u, v); glow(x, y, r * vis.dw, spr(rgb), 0.45 + 0.1 * Math.sin(t * 17 + u * 9)); }
      once('fl1', () => F?.flicker(getAudio().currentTime + 0.05, 1)); if (k > 0.5) once('fl2', () => F?.flicker(getAudio().currentTime + 0.05, 1));
    }
    if (s.glowSky) {
      const kk = ease(k); const [bx, by] = vis.at(...tune.blast);
      ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = `rgba(255,40,10,${0.5 * kk})`; ctx.fillRect(0, 0, W, by + 40 * S); ctx.globalCompositeOperation = 'source-over';
      glow(bx, by, (120 + 300 * kk) * S, redGlow, 0.3 + 0.6 * kk);
      if (t > CUES.blast - 0.35) { const f = (t - (CUES.blast - 0.35)) / 0.35; glow(bx, by, (300 + 900 * f) * S, dot, f); }
      once('bark', () => setTimeout(() => F?.bark(getAudio().currentTime + 0.05, 0.7), 1200));
    }
    if (s.blast) {
      const dt = t - CUES.blast;
      if (dt < 0.05) once('glass', () => F?.glass(getAudio().currentTime + 0.3, 1));
      // désaturé au début (sous le choc), la couleur revient
      ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = `rgba(128,128,128,${clamp(1 - dt / 4)})`; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over';
      debris(t, 1, 0.25); embers(t, 1); ash(t, 1);
      // onde de choc : anneau qui balaie l'image
      if (dt < 1.6 && !o.reduced) { const r = dt * W * 1.4; ctx.strokeStyle = `rgba(255,230,200,${0.5 * (1 - dt / 1.6)})`; ctx.lineWidth = 30 * S * (1 - dt / 1.6) + 2; const [sx, sy] = vis.at(...(tune.blastAt || [0.6, 0.4])); ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.stroke(); }
      const fl = clamp(1 - dt / (o.reduced ? 0.6 : 1.4)); if (fl) { ctx.fillStyle = `rgba(255,248,235,${fl})`; ctx.fillRect(0, 0, W, H); }
    }
    if (s.beams) { ctx.globalCompositeOperation = 'lighter'; for (let b = 0; b < 3; b++) { const ang = -Math.PI / 2 + Math.sin(t * (0.9 + b * 0.37) + b * 2) * 0.6, ox = W * (0.25 + b * 0.25), oy = H * 1.02; const g = ctx.createLinearGradient(ox, oy, ox + Math.cos(ang) * H, oy + Math.sin(ang) * H); g.addColorStop(0, 'rgba(255,245,220,0.35)'); g.addColorStop(1, 'rgba(255,245,220,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + Math.cos(ang - 0.09) * H * 1.2, oy + Math.sin(ang - 0.09) * H * 1.2); ctx.lineTo(ox + Math.cos(ang + 0.09) * H * 1.2, oy + Math.sin(ang + 0.09) * H * 1.2); ctx.closePath(); ctx.fill(); } ctx.globalCompositeOperation = 'source-over'; }
    if (s.siren) { const p = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 0.7); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = `rgba(255,0,0,${0.35 * p})`; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; }
    if (s.faces === 'window' && fam.length) { // souvenirs : les visages apparaissent doucement, comme des reflets dans la vitre
      const per = (s.t1 - s.t0 - 1) / Math.min(6, fam.length);
      for (let j = 0; j < Math.min(6, fam.length); j++) { const st = s.t0 + 0.5 + j * per * 0.55, p = clamp((t - st) / 2.2); if (p <= 0 || p >= 1) continue; const id = fam[(j * 3 + 1) % fam.length]; realAt(id, j % 2 ? 2 : 1, W * (0.28 + 0.44 * rnd(j + 200)), H * (0.3 + 0.3 * rnd(j + 201)), W * 0.62, 0.8 * Math.sin(p * Math.PI), 1, 'screen'); }
    }
    if (s.faces === 'rush' && fam.length) { // la famille dévale l'escalier devant la caméra
      const n = fam.length, span = (s.t1 - s.t0 - 1.2) / n, [vx, vy] = vis.at(0.5, 0.5);
      ctx.save(); if (!o.reduced) ctx.filter = 'blur(' + Math.round(3 * S) + 'px)';
      for (let j = n - 1; j >= 0; j--) {
        const st = s.t0 + 0.3 + j * span + rnd(j + 400) * 0.3, p = (t - st) / 1.3; if (p <= 0 || p >= 1) continue;
        once('wh' + j, () => F?.whoosh(getAudio().currentTime + 0.02, 0.45));
        // entre par le bas de l'image (tout près de la caméra) et file vers le fond du couloir
        const q = 1 - (1 - p) ** 2.2, side = (rnd(j + 401) - 0.5) * 0.45, h = lerp(H * 1.15, H * 0.13, q) * (0.85 + 0.25 * rnd(j + 402));
        const x = lerp(W * (0.5 + side), vx + side * W * 0.06, q), y = lerp(H * 1.5, vy + H * 0.16, q);
        ctx.globalAlpha = clamp(Math.min(p * 5, (1 - p) * 3)) * 0.93;
        person(x, y, h, t * 9 + j * 1.7);
      }
      ctx.restore(); ctx.globalAlpha = 1;
    }
    if (s.door && tune.gap) {
      const [x, y] = vis.at(...tune.gap), before = t < CUES.clang, kk = before ? 1 - ease(clamp((t - s.t0) / (CUES.clang - s.t0))) : 0;
      glow(x, y, (80 + 260 * kk) * S, redGlow, 0.2 + 0.7 * kk + (before ? 0.1 * Math.sin(t * 9) : 0));
      if (!before) { const dt = t - CUES.clang; const fl = clamp(1 - dt / 0.35); if (fl && !o.reduced) { ctx.fillStyle = `rgba(255,255,255,${fl * 0.7})`; ctx.fillRect(0, 0, W, H); } for (let i = 0; i < (o.reduced ? 30 : 90); i++) { const a = rnd(i + 300) * Math.PI * 2, d = (dt * (80 + rnd(i + 301) * 260)) * S; ctx.globalAlpha = clamp(1 - dt / 2.2) * 0.8; ctx.fillStyle = '#b8a890'; ctx.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d + dt * dt * 60 * S, 2 * S, 2 * S); } ctx.globalAlpha = 1; ctx.fillStyle = `rgba(0,0,0,${clamp((dt - 0.6) / 1.6) * 0.6})`; ctx.fillRect(0, 0, W, H); }
    }
    if (s.torch) {
      const on = t >= CUES.torch;
      ctx.save(); ctx.fillStyle = '#000';
      if (!on) ctx.fillRect(0, 0, W, H);
      else {
        once('voice', () => o.voice && setTimeout(() => o.voice(o.fam[Math.floor(rnd(7) * o.fam.length)]), 2000));
        const dt = t - CUES.torch, [tx, ty] = vis.at(...tune.torch), [ex, ey] = vis.at(0.72, 0.5), kk = ease(clamp(dt / 3.2)), bx = lerp(tx + W * 0.25, ex, kk) + Math.sin(t * 2.3) * 12 * S, by = lerp(ty, ey, kk) + Math.sin(dt * 1.3) * 10 * S, br = W * (0.34 + 0.04 * Math.sin(t * 5));
        // visages dans le faisceau
        for (let j = 0; j < Math.min(5, fam.length); j++) { const fx = W * (0.15 + j * 0.18), fy = H * (0.47 + (j % 2) * 0.08), d = Math.abs(fx - bx) / br; if (d < 1.2) realAt(fam[(j * 5 + 2) % fam.length], [7, 3, 6, 7, 4][j], fx, fy, W * 0.42, clamp(1.3 - d), clamp(1.15 - d)); }
        const g = mg; // calque d'obscurité percé par le faisceau
        g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(0,0,0,0.97)'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'destination-out';
        const gr = g.createRadialGradient(bx, by, 0, bx, by, br); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
        ctx.drawImage(mask, 0, 0);
        glow(bx, by, br * 0.8, warm, 0.18); glow(tx, ty, W * 0.08, dot, 0.6);
        if (dt < 0.12) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
      }
      ctx.restore();
    }
    const flick = (d) => (d < 0 ? 0 : d < 0.08 ? 1 : d < 0.18 ? 0.15 : d < 0.26 ? 1 : d < 0.34 ? 0.3 : d < 0.5 ? 0.85 : 1);
    if (s.lightsOn) {
      const dt = t - s.t0, on = flick(dt - 0.35);
      if (on > 0.5) once('lon', () => F?.flicker(getAudio().currentTime + 0.02, 0.8));
      ctx.fillStyle = `rgba(0,0,0,${0.93 * (1 - on)})`; ctx.fillRect(0, 0, W, H);
      if (on) for (const [u, v, r, rgb] of tune.lamps || []) { const [x, y] = vis.at(u, v); glow(x, y, r * vis.dw, spr(rgb), 0.4 * on); }
    }
    if (s.title) {
      const dt = t - CUES.title, P = store.img.affiche;
      const on1 = flick(dt) * (0.93 + 0.07 * Math.sin(t * 30) * Math.sin(t * 7)), on2 = flick(dt - 0.5) * (0.92 + 0.08 * Math.sin(t * 27 + 1));
      if (P) {
        // fond noir ; l'affiche en grand (titre sur toute la largeur), lent zoom ; bords fondus dans le noir
        if (!posterOff) posterOff = makePosterOff(P);
        const z = 1.32 + 0.08 * clamp(dt / 14), pw = W * z, ph = pw * P.height / P.width, px = (W - pw) / 2, py = H * 0.4 - ph / 2;
        const fadeEdge = (src, a) => { ctx.globalAlpha = a; ctx.drawImage(src, px, py, pw, ph); ctx.globalAlpha = 1; };
        fadeEdge(posterOff, 1); fadeEdge(P, clamp(on1));
        // fondu haut/bas de l'affiche vers le fond
        for (const [y0, y1] of [[py, py + ph * 0.18], [py + ph, py + ph * 0.8]]) { const g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)); }
        // éclairs
        for (const tb of [3.2, 3.45, 8.1, 11.7]) { const d = dt - tb; if (d > 0 && d < 0.25 && !o.reduced) { const [u, v] = TUNE.affiche.bolt; glow(px + u * pw, py + v * ph, pw * 0.5, dot, 0.6 * (1 - d / 0.25)); ctx.fillStyle = `rgba(255,220,220,${0.12 * (1 - d / 0.25)})`; ctx.fillRect(0, 0, W, H); } }
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.18 * on1; ctx.drawImage(redGlow, -W * 0.2, py - ph * 0.3, W * 1.4, ph * 1.8); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      } else {
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
        neon('BUNKER', W / 2, H * 0.33, Math.round(W * 0.2), on1);
        neon('FAMILY', W / 2, H * 0.33 + W * 0.21, Math.round(W * 0.2), on2);
      }
      if (o.gift && t > CUES.dedication) {
        const p = clamp((t - CUES.dedication) / 1.8);
        ctx.save(); ctx.globalAlpha = p; ctx.textAlign = 'center'; ctx.fillStyle = '#ffe9c8'; ctx.shadowColor = 'rgba(255,180,90,0.8)'; ctx.shadowBlur = 18 * S;
        ctx.font = `${Math.round(W * 0.085)}px 'Snell Roundhand', 'Segoe Script', 'Brush Script MT', 'Apple Chancery', cursive`;
        ctx.fillText(`Joyeux Noël, ${o.gift.prenom}`, W / 2, H * 0.73);
        if (o.gift.message) { ctx.font = `italic ${Math.round(W * 0.042)}px Georgia, serif`; ctx.shadowBlur = 8 * S; wrapText(o.gift.message, W / 2, H * 0.73 + W * 0.09, W * 0.8, W * 0.055); }
        ctx.restore();
      }
      const fo = clamp((t - (CUES.end - 2.5)) / 2.5); if (fo) { ctx.fillStyle = `rgba(0,0,0,${fo})`; ctx.fillRect(0, 0, W, H); }
    }
    if (s.tick) for (let j = 1; j < 4; j++) if (t > s.t0 + j) once('tick' + j, () => F?.click(getAudio().currentTime + 0.01, 0.7)); // tic-tac de la pendule
    if (s.tremor) { once('hb1', () => F?.heartbeat(getAudio().currentTime + 0.4, 0.8)); if (k > 0.5) once('hb2', () => F?.heartbeat(getAudio().currentTime + 0.05, 1)); }
    if (s.clangFx && t > CUES.clang) { const dt = t - CUES.clang, fl = clamp(1 - dt / 0.3); if (fl && !o.reduced) { ctx.fillStyle = `rgba(255,235,220,${fl * 0.6})`; ctx.fillRect(0, 0, W, H); } }
    if (s.debris && !s.blast) debris(t, s.debris, 0.5);
    // ── particules d'ambiance ──
    if (s.snow) snow(t, s.snow, s.img === '07_horizon' ? 0.3 : 0);
    if (s.ash && !s.blast) ash(t, s.ash);
    if (s.embers && !s.blast) embers(t, s.embers);
    // ── finition : étalonnage, éclat lumineux, grain, vignette, fondus entre plans ──
    grade(s.grade);
    if (!o.reduced) {
      sctx.clearRect(0, 0, small.width, small.height); sctx.drawImage(cv, 0, 0, small.width, small.height);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.35; ctx.imageSmoothingEnabled = true; ctx.drawImage(small, 0, 0, W, H); ctx.restore();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(vign, 0, 0);
    ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.16; const gt = grains[Math.floor(t * 24) % 4]; const ox = Math.floor(rnd(Math.floor(t * 24)) * 160);
    for (let y = -ox; y < H; y += 160 * 2) for (let x = -ox; x < W; x += 160 * 2) ctx.drawImage(gt, x, y, 320, 320);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    const nx = SH[SH.indexOf(s) + 1], fin = s.cut ? 1 : clamp((t - s.t0) / (s.t0 === 0 ? 0.6 : 0.35)), fout = s.title || (nx && nx.cut) ? 1 : clamp((s.t1 - t) / 0.25);
    const fade = 1 - Math.min(fin, fout); if (fade > 0 && !(s.blast && t - CUES.blast < 1)) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, W, H); }
    // sous-titres
    const c = CAPTIONS.find(([a0, a1]) => t >= a0 && t < a1);
    let txt = '', cls = '';
    if (c) { const full = c[2].replace('{N}', NBtxt); const n = Math.floor((t - c[0]) * 38); txt = full.slice(0, n); cls = c[3] || ''; }
    if (cap.textContent !== txt) cap.textContent = txt;
    if (cap.className !== cls) cap.className = cls;
  };
  function wrapText(str, x, y, maxW, lh) { const words = str.split(' '); let line = ''; for (const w of words) { const tt = line ? line + ' ' + w : w; if (ctx.measureText(tt).width > maxW && line) { ctx.fillText(line, x, y); y += lh; line = w; } else line = tt; } if (line) ctx.fillText(line, x, y); }
  raf = requestAnimationFrame(frame);
  return finished;
}
