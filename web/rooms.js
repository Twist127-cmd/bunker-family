// Décors réalistes des salles (téléphone) : une photo de la salle + l'état du bunker par-dessus
// (énergie → pénombre et lampes qui grésillent, coupure, nuit, alerte rouge, moral bas → couleurs ternes, poussière).
// Une salle sans image (voir tools/build_rooms.mjs) renvoie false : l'appelant dessine le pixel art.
import ROOMS from './generated/rooms.js';

// réglages par IMAGE source (une nouvelle image dédiée repart des réglages neutres) :
// focus [u, v] point gardé au centre du cadrage ; lamps [u, v, rayon (× largeur), 'r,g,b'] ; out : extérieur ; dark : pénombre de base
const TUNE = {
  '13_bunker_large': { focus: [0.5, 0.5], lamps: [[0.59, 0.05, 0.2, '255,190,110'], [0.115, 0.3, 0.12, '255,180,100'], [0.41, 0.23, 0.12, '255,180,100'], [0.79, 0.55, 0.08, '255,170,90'], [0.26, 0.49, 0.06, '255,170,90']] },
  '10_escalier': { focus: [0.5, 0.42], lamps: [[0.21, 0.14, 0.22, '255,190,110'], [0.39, 0.33, 0.12, '255,180,100'], [0.44, 0.4, 0.08, '255,180,100']] },
  '11_porte': { focus: [0.5, 0.45], lamps: [] },
  '12_noir': { focus: [0.5, 0.5], lamps: [], keep: true },
  '09_jardin': { focus: [0.5, 0.58], out: true },
  '07_horizon': { focus: [0.5, 0.3], out: true },
  // images dédiées (assets/cine/salles) ; 5e valeur : 'blink' voyant qui clignote, 'spark' étincelles, 'keep' reste allumé
  'Générateur rétro dans un bunker de Noël': { focus: [0.5, 0.5], lamps: [[0.16, 0.15, 0.14, '255,190,110'], [0.81, 0.19, 0.14, '255,190,110'], [0.02, 0.24, 0.06, '255,170,90'], [0.41, 0.37, 0.025, '255,30,20', 'blink']] },
  'Générateur diesel de Noël dans la pénombre': { focus: [0.5, 0.5], dark: 0.08, lamps: [[0.34, 0.06, 0.15, '255,180,100'], [0.74, 0.22, 0.12, '255,180,100'], [0.57, 0.41, 0.025, '255,30,20', 'blink'], [0.89, 0.6, 0.05, '190,210,255', 'spark']] },
  'Garde-manger souterrain de Noël': { focus: [0.5, 0.45], lamps: [[0.06, 0.14, 0.13, '255,190,110'], [0.9, 0.14, 0.13, '255,190,110'], [0.63, 0.62, 0.05, '255,170,90']] },
  'Radio vintage de Noël dans un bunker': { focus: [0.55, 0.5], lamps: [[0.54, 0.14, 0.16, '255,190,110'], [0.85, 0.56, 0.06, '255,170,90'], [0.32, 0.5, 0.05, '255,190,90', 'keep']] },
  'Cuisine-bunker rustique décorée pour Noël': { focus: [0.45, 0.45], lamps: [[0.13, 0.14, 0.14, '255,190,110'], [0.88, 0.21, 0.13, '255,190,110'], [0.46, 0.71, 0.04, '120,160,255', 'keep']] },
  'Porte verrouillée dans un sous-sol abandonné': { focus: [0.5, 0.45], dark: 0.05, lamps: [[0.455, 0.13, 0.16, '255,200,130'], [0.52, 0.9, 0.12, '140,180,255', 'keep']] },
  'Dortoir souterrain de Noël chaleureux': { focus: [0.5, 0.45], lamps: [[0.56, 0.07, 0.15, '255,190,110'], [0.61, 0.23, 0.09, '255,180,100'], [0.34, 0.26, 0.08, '255,180,100']] },
  // décors supplémentaires
  commune_fete: { focus: [0.5, 0.5], lamps: [[0.53, 0.55, 0.16, '255,180,90'], [0.48, 0.72, 0.1, '255,190,100'], [0.25, 0.4, 0.1, '255,200,120'], [0.94, 0.5, 0.06, '255,170,90']] },
  supermarche: { focus: [0.5, 0.5], out: true, lamps: [[0.69, 0.12, 0.12, '255,60,200', 'neon']] },
  archives: { focus: [0.5, 0.5], dark: 0.05, lamps: [[0.28, 0.52, 0.12, '255,170,80', 'keep'], [0.84, 0.5, 0.12, '160,190,255', 'keep']] },
  ordinateur: { focus: [0.5, 0.5], lamps: [[0.43, 0.03, 0.14, '255,190,110'], [0.8, 0.22, 0.1, '255,180,100'], [0.03, 0.22, 0.08, '255,180,100'], [0.48, 0.49, 0.12, '80,255,120', 'keep']] },
  infirmerie: { focus: [0.5, 0.5], lamps: [[0.44, 0.03, 0.18, '220,235,255'], [0.35, 0.32, 0.1, '255,220,170'], [0.95, 0.38, 0.06, '255,200,120']] },
  atelier: { focus: [0.5, 0.5], lamps: [[0.06, 0.12, 0.1, '255,190,110'], [0.56, 0.1, 0.12, '255,190,110'], [0.72, 0.22, 0.1, '255,180,100'], [0.35, 0.6, 0.025, '255,40,30', 'blink'], [0.17, 0.78, 0.06, '170,200,255', 'spark']] },
  serre: { focus: [0.5, 0.5], lamps: [[0.27, 0.07, 0.24, '220,80,255'], [0.64, 0.19, 0.16, '220,80,255'], [0.8, 0.22, 0.1, '255,180,100']] },
  tunnel: { focus: [0.5, 0.45], lamps: [[0.3, 0.26, 0.1, '255,180,100'], [0.47, 0.31, 0.07, '255,180,100'], [0.53, 0.5, 0.08, '150,190,255', 'keep']] },
  ventilation: { focus: [0.5, 0.45], lamps: [[0.07, 0.19, 0.1, '255,180,100'], [0.82, 0.45, 0.08, '80,220,255', 'keep']] },
  sanitaires: { focus: [0.5, 0.45], lamps: [[0.45, 0.05, 0.16, '255,190,110'], [0.55, 0.2, 0.06, '255,170,90']] },
};
const DEF = { focus: [0.5, 0.5], lamps: [] };

// événements envoyés vers un décor plus juste que celui des données (version téléphone seulement)
const EVENT_ROOM = {"ouv_papier_toilette":"sanitaires","pq_penurie":"sanitaires","course_toilettes":"sanitaires","quot_coiffeur":"sanitaires","air_odeur":"ventilation","air_crise":"ventilation","x_champi_ventilation":"ventilation","air_conclusion":"ventilation","quot_chat_conduit":"ventilation","mon_bruits":"ventilation","mon_traces":"ventilation","champi_apparition":"ventilation","tunnel_bruits":"ventilation","tunnel_retour":"tunnel","tunnel_fuite":"tunnel","x_tunnel_contrebande":"tunnel","mon_passage":"tunnel","duo_antonin_lise":"tunnel","abou_jadis_poursuite":"tunnel","champi_conclusion":"tunnel","abou_trouvaille":"tunnel","pot_graines":"serre","pot_recolte":"serre","pot_recolte2":"serre","duo_nathalie_lise":"serre","pot_parasites":"serre","seed2_nathalie":"serre","x_potager_vol":"serre","pot_petite_recolte":"serre","journee_bricolage":"atelier","seed2_eric":"atelier","seed2_antonin":"atelier","seed2_didier":"atelier","broc_machine_effet":"atelier","leo_experience":"atelier","gen_duel":"atelier","duo_eric_didier":"atelier","duo_didier_antonin":"atelier","duo_eric_pierre":"atelier","seed2_pierre":"atelier","seed2_valerie":"infirmerie","seed_valerie":"infirmerie","seed_valerie_suite":"infirmerie","mon_soin_marie":"infirmerie","duo_valerie_marie":"infirmerie","cont_quarantaine":"infirmerie","ordi_demarre":"ordinateur","ordi_controle":"ordinateur","x_ordi_candidat":"ordinateur","ordi_poesie":"ordinateur","ordi_conclusion":"ordinateur","lise_cours_info":"ordinateur","duo_eric_clement":"ordinateur","piece_ouverte":"archives","piece_carnet":"archives","secret_lettres":"archives","secret_dictaphone":"archives","x_secret_heritage":"archives","mon_revelation":"archives","quot_spiritisme":"archives","exp_supermarche":"supermarche","exp_derniere_chance":"supermarche","rev_noel":"commune_fete","rev_fete":"commune_fete","fin_anniversaire":"commune_fete","duo_louis_salome":"commune_fete","duo_pierre_jp":"commune_fete","rev_galette":"commune_fete","seed_pierre":"commune_fete"};
// pixel art de secours tant que la photo d'un décor supplémentaire n'est pas chargée
export const PIX = { sanitaires: 'couloir', ventilation: 'couloir', tunnel: 'couloir', serre: 'reserve', atelier: 'generateur', infirmerie: 'dortoir', ordinateur: 'radio', archives: 'piece', supermarche: 'dehors', commune_fete: 'commune' };
export function roomFor(bg, id) { const r = id && EVENT_ROOM[id]; return r && ROOMS[r] ? r : bg; }

const cache = {};
function load(name, bad) {
  const k = name + (bad ? '_abime' : '');
  if (!cache[k]) { const im = new Image(); im.decoding = 'async'; im.src = new URL(`./rooms/${k}.webp`, import.meta.url).href; cache[k] = im; }
  return cache[k];
}
const ok = (im) => im && im.complete && im.naturalWidth > 0;
export const hasRoom = (name) => !!ROOMS[name];
export function roomReady(name) { return !!ROOMS[name] && ok(load(name)); }
export function preloadRooms() { for (const n in ROOMS) { load(n); if (ROOMS[n].bad) load(n, true); } }

const hash = (i) => { let t = Math.imul((i | 0) + 0x9e3779b9, 2654435761) >>> 0; t ^= t >>> 13; t = Math.imul(t, 1274126177) >>> 0; return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function drawRealRoom(ctx, name, W, H, t, e = {}, fx = {}) {
  const m = ROOMS[name]; if (!m) return false;
  const en = clamp((e.energy ?? 70) / 100, 0, 1), crisis = e.crisis || [], cut = crisis.includes('energy');
  const worn = (e.security ?? 60) < 30 || (e.energy ?? 60) < 25 || (e.morale ?? 60) < 25;
  let im = load(name); if (worn && m.bad && ok(load(name, true))) im = load(name, true);
  if (!ok(im)) return false;
  const T = (im === cache[name + '_abime'] && TUNE[m.srcBad]) || TUNE[m.src] || TUNE[name] || DEF, still = fx.reduced || fx.still;

  // cadrage « cover » autour du point focal, léger travelling lent
  const z = still ? 1.04 : 1.07 + 0.02 * Math.sin(t / 9000);
  const s = Math.max(W / m.w, H / m.h) * z, dw = m.w * s, dh = m.h * s;
  const pan = still ? 0 : Math.sin(t / 5200) * 0.025 * W;
  const x = clamp(W / 2 - T.focus[0] * dw + pan, W - dw, 0), y = clamp(H / 2 - T.focus[1] * dh, H - dh, 0);
  ctx.save();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.filter = worn && !m.bad ? 'saturate(0.65) contrast(1.06) brightness(0.92)' : (e.morale ?? 60) < 35 ? 'saturate(0.8)' : 'none';
  ctx.drawImage(im, x, y, dw, dh);
  ctx.filter = 'none';
  const P = (u, v) => [x + u * dw, y + v * dh];

  if (!T.out) {
    // lampes : grésillent quand l'énergie baisse ; une lampe « éteinte » assombrit toute la pièce (la lumière est dans la photo)
    const flick = (en < 0.35 ? 0.12 : 0.015) + (worn ? 0.05 : 0);
    const n = Math.floor(t / 70);
    const lit = !cut && !e.night && (still || hash(n) > flick);
    let dark = (1 - en) * 0.42 + (e.night ? 0.36 : 0) + (cut ? 0.55 : 0) + (lit ? 0 : 0.28) + (T.dark || 0);
    if (T.keep) dark *= 0.5; // la photo est déjà dans le noir (lampe torche)
    if (dark > 0.01) { ctx.fillStyle = `rgba(6,4,10,${clamp(dark, 0, 0.82)})`; ctx.fillRect(0, 0, W, H); }
    // voyants, étincelles, lumières indépendantes du courant
    ctx.globalCompositeOperation = 'lighter';
    for (const [u, v, r, rgb, kind] of T.lamps || []) {
      if (!kind) continue;
      let k = 0;
      if (kind === 'blink') k = cut ? 0 : Math.sin(t / 260) > 0 ? 0.7 : 0.08;
      else if (kind === 'neon') k = hash(Math.floor(t / 90)) > 0.18 ? 0.45 : 0.04;
      else if (kind === 'spark') k = !still && hash(Math.floor(t / 45)) > 0.72 ? 0.5 + 0.5 * hash(Math.floor(t / 45) * 7) : 0;
      else k = 0.22 * (0.85 + 0.15 * Math.sin(t / 500 + u * 7));
      if (k <= 0) continue;
      const [lx, ly] = P(u, v), R = r * dw;
      const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, R);
      g.addColorStop(0, `rgba(${rgb},${k})`); g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g; ctx.fillRect(lx - R, ly - R, R * 2, R * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    if (lit) {
      ctx.globalCompositeOperation = 'lighter';
      for (const [u, v, r, rgb, kind] of T.lamps || []) {
        if (kind) continue;
        const [lx, ly] = P(u, v), R = r * dw * (0.9 + 0.1 * Math.sin(t / 900 + u * 9));
        const k = (0.16 + 0.12 * en) * (hash(n * 3 + Math.round(u * 50)) < 0.05 ? 0.6 : 1);
        const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, R);
        g.addColorStop(0, `rgba(${rgb},${k})`); g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g; ctx.fillRect(lx - R, ly - R, R * 2, R * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    // poussière dans la lumière
    if (!still) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 26; i++) {
        const sp = 0.4 + hash(i * 7) * 0.8, px = ((hash(i) * W + t * 0.006 * sp * W / 100) % (W + 20)) - 10;
        const py = ((hash(i * 3) * H + t * 0.004 * sp * H / 100) % (H + 20)) - 10, a = 0.05 + 0.12 * hash(i * 5) * (0.5 + 0.5 * Math.sin(t / 700 + i));
        ctx.fillStyle = `rgba(255,220,170,${lit ? a : a * 0.3})`; ctx.fillRect(px, py, 1.4 + hash(i * 11) * 1.6, 1.4 + hash(i * 11) * 1.6);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  } else {
    if (e.night) { ctx.fillStyle = 'rgba(4,6,18,0.35)'; ctx.fillRect(0, 0, W, H); }
    ctx.globalCompositeOperation = 'lighter';
    for (const [u, v, r, rgb, kind] of T.lamps || []) {
      const k = kind === 'neon' ? (hash(Math.floor(t / 90)) > 0.18 ? 0.45 : 0.04) : 0.2;
      const [lx, ly] = P(u, v), R = r * dw, g = ctx.createRadialGradient(lx, ly, 0, lx, ly, R);
      g.addColorStop(0, `rgba(${rgb},${k})`); g.addColorStop(1, `rgba(${rgb},0)`); ctx.fillStyle = g; ctx.fillRect(lx - R, ly - R, R * 2, R * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // alerte : gyrophare rouge
  if (cut || crisis.length) {
    const k = still ? 0.5 : 0.5 + 0.5 * Math.max(0, Math.sin(t / 180));
    ctx.fillStyle = `rgba(200,20,10,${0.1 + 0.14 * k})`; ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W * 0.92, H * 0.12, 0, W * 0.92, H * 0.12, W * 0.5);
    g.addColorStop(0, `rgba(255,40,20,${0.35 * k})`); g.addColorStop(1, 'rgba(255,40,20,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over';
  }
  // vignette
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  ctx.restore();
  return true;
}
