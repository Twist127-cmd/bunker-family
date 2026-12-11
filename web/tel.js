// BUNKER FAMILY — interface TÉLÉPHONE : tout se touche (choix, personnages, menus), plein écran, sans flèches.
// La logique de jeu (écrans, enchaînements, sauvegarde, sons) reste celle de ui/app.js : cette page n'en est
// qu'une autre présentation. Un toucher = « sélectionner l'élément puis VERT ». Sauvegardes communes avec la
// version console (index.html).
import { App, dateLabel, SPEEDS, ITEM_LABEL, STAT_LABEL, ST_LABEL } from '../ui/app.js';
import { BTN } from '../ui/input.js';
import { W, COL, RES_COL, Framebuffer, toRGBA, icon } from '../ui/gfx.js';
import { RES, RES_LABEL, STATS } from '../core/engine.js';
import content from './generated/content.js';
import portraits from './generated/portraits.js';
import { platform, bindApp } from './platform.js';
import { drawRoom, envOf, ptext, ptextW, P } from './hd.js';
import { playNight, cineActive } from './cine.js';
import { playOpening, preloadOpening, openingActive } from './opening.js';
import { drawTitle, preloadTitle } from './title.js';
import { drawFace, realReady, preloadReal, hasReal, drawHero, heroReady, preloadHero, hasHero } from './real.js';
import { drawRealRoom, roomReady, preloadRooms, roomFor, PIX } from './rooms.js';

const $ = (id) => document.getElementById(id);
const head = $('head'), main = $('main'), foot = $('foot');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const css = (v) => { const r = (v >> 11) & 31, g = (v >> 5) & 63, b = v & 31; return `rgb(${(r << 3) | (r >> 2)},${(g << 2) | (g >> 4)},${(b << 3) | (b >> 2)})`; };
const LETTERS = 'ABCDEF';

function showTip(text, dismissKey) {
  $('tiptext').textContent = text;
  $('tip').classList.add('show');
  $('tipok').onclick = () => { $('tip').classList.remove('show'); if (dismissKey) try { localStorage.setItem(dismissKey, '1'); } catch {} };
}
window.addEventListener('error', (e) => showTip('Erreur : ' + e.message));

// ── Application (même cœur que la version console) ──
let app;
try { app = new App(content, portraits, platform); } catch (e) { showTip('Impossible de démarrer : ' + e.message); throw e; }
window.app = app;
bindApp(app);
const C = app.C;
const ch = (i) => C.characters[i];
const press = (btn) => app.input({ type: 'press', btn });
const ok = () => press(BTN.OK);
const back = () => press(BTN.BACK);
const IN_GAME = ['daystart', 'event', 'result', 'free', 'freeres', 'target'];

// ── Dessin pixel (décors, portraits, icônes) avec le moteur graphique du jeu ──
const scratch = new Framebuffer();
const rgba = new ImageData(W, 280);
function blit(canvas, w, h) { toRGBA(scratch, rgba.data); canvas.getContext('2d').putImageData(rgba, 0, 0, 0, 0, w, h); }
// Portraits : version réaliste (fiches d'expressions IA) dès qu'elle est chargée, sinon pixel art.
// Réaliste : fondu entre expressions, respiration, petit mouvement quand le personnage parle, gris si absent.
const PS = 320, pstate = new WeakMap();
function drawPortrait(canvas, idx, expr, anim = false, talking = false, dim = false) {
  const c = idx >= 0 ? ch(idx) : null;
  if (c && realReady(c.id)) { drawRealPortrait(canvas, c.id, expr || 'neutre', anim, talking, dim); return; }
  if (c) preloadReal([c.id]);
  // portrait réaliste pas encore chargé : fond sombre le temps du chargement, jamais l'ancien pixel art (écrans affichés)
  if (c && hasReal(c.id) && canvas.isConnected) { canvas.getContext('2d').fillStyle = '#120807'; canvas.getContext('2d').fillRect(0, 0, canvas.width, canvas.height); return; }
  if (canvas.width !== 56) { canvas.width = canvas.height = 56; canvas.classList.remove('real'); }
  scratch.noClip(); scratch.fill(0, 0, 56, 56, COL.brick0);
  if (idx < 0 || !ch(idx)) { blit(canvas, 56, 56); return; }
  const id = ch(idx).id;
  const a = anim ? app.portraitAnim(id, expr, talking) : { dx: 0, dy: 0 };
  scratch.setClip(0, 0, 56, 56);
  app.P.draw(scratch, id, expr || 'neutre', a.dx, a.dy, 1, { blink: a.blink, talk: a.talk, dim });
  scratch.noClip();
  blit(canvas, 56, 56);
}
// Effets visuels complets ou réduits (moins de mouvement : pas de travelling, tremblement, flash ni particules)
let reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
try { const v = localStorage.getItem('bf_tel_fx'); if (v !== null) reduced = v === '1'; } catch {}
// décor : photo de la salle en haute définition si elle est là, sinon le pixel art d'origine
function drawBg(canvas, name, h) {
  name = name || 'commune';
  const base = canvas._base || (canvas._base = [canvas.width, canvas.height]), real = roomReady(name), k = real ? 2.25 : 1;
  if (canvas.width !== Math.round(base[0] * k)) { canvas.width = Math.round(base[0] * k); canvas.height = Math.round(base[1] * k); canvas.classList.toggle('real', real); }
  const ctx = canvas.getContext('2d');
  if (!real || !drawRealRoom(ctx, name, canvas.width, canvas.height, app.t, envOf(app), { reduced })) drawRoom(ctx, PIX[name] || name, canvas.width, canvas.height, app.t, envOf(app), { reduced });
}
function bigText(ctx, str, cx, y, col, s) {
  const x = Math.round(cx - ptextW(str, s) / 2);
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]]) ptext(ctx, str, x + dx * s, y + dy * s, P.ink, s);
  ptext(ctx, str, x + s, y + s * 2, P.black, s); ptext(ctx, str, x, y, col, s);
}
function drawLogo(canvas) {
  const ctx = canvas.getContext('2d');
  drawRoom(ctx, 'commune', 480, 192, app.t, envOf(app), { reduced });
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, 480, 192);
  bigText(ctx, 'BUNKER', 240, 28, P.amber, 7);
  bigText(ctx, 'FAMILY', 240, 104, P.yellow, 7);
}
function drawRealPortrait(canvas, id, expr, anim, talking, dim) {
  const now = performance.now(), fade = 260;
  let st = pstate.get(canvas);
  if (!st || st.id !== id) { st = { id, expr, prev: null, t0: 0, key: '' }; pstate.set(canvas, st); }
  if (st.expr !== expr) { st.prev = st.expr; st.expr = expr; st.t0 = now; }
  const k = Math.min(1, (now - st.t0) / fade), moving = anim && !reduced;
  const key = expr + dim + talking;
  if (!moving && k >= 1 && st.key === key && canvas.width === PS) return; // image fixe déjà dessinée
  st.key = key;
  if (canvas.width !== PS) { canvas.width = canvas.height = PS; canvas.classList.add('real'); }
  const g = canvas.getContext('2d'), t = now / 1000;
  // respiration + léger balancement ; quand il parle : petits hochements. Cadrage centré sur le visage.
  let sc = 1, dx = 0, dy = 0;
  if (moving) { sc += 0.02 + 0.015 * Math.sin(t * 1.6 + id.length); dx = Math.sin(t * 0.55 + id.length) * 0.008; if (talking) dy = -Math.abs(Math.sin(t * 8.5)) * 0.012; }
  const o = { fy: 0.3, sc, dx, dy };
  g.globalAlpha = 1; g.filter = dim ? 'grayscale(0.7) brightness(0.55)' : 'none';
  g.fillStyle = '#120807'; g.fillRect(0, 0, PS, PS);
  if (k < 1 && st.prev) drawFace(g, id, st.prev, PS, PS, o);
  g.globalAlpha = k < 1 && st.prev ? k : 1; drawFace(g, id, expr, PS, PS, o);
  g.globalAlpha = 1; g.filter = 'none';
}
// trio de l'écran titre : portraits réalistes qui défilent en fondu (repli : pixel art)
function drawTrio(c, j) {
  const n = app.fam.length, per = 2200, step = Math.floor(app.t / per), fr = (app.t % per) / per, base = Math.max(0, app.giftIdx);
  const pick = (k) => app.fam[(((k + base + j) % n) + n) % n], idOf = (k) => ch(pick(k)).id, expr = j === 0 ? 'hilare' : 'neutre';
  const cur = idOf(step), prev = idOf(step - 1);
  preloadReal([cur, prev, idOf(step + 1)]); preloadHero([cur, prev, idOf(step + 1)]);
  // grand portrait des fiches (plus net) s'il existe, sinon la case d'expression
  const face = (g, id) => (heroReady(id) ? drawHero(g, id, c.width, c.height) : drawFace(g, id, expr, c.width, c.height, { fy: 0.3 }));
  const ready = (id) => (hasHero(id) ? heroReady(id) : realReady(id));
  if (!ready(cur)) { if (!hasReal(cur) && !hasHero(cur)) { drawPortrait(c, pick(step), expr, j === 0, false, j !== 0); return; } // pas de portrait réaliste : pixel art
    const g = c.getContext('2d'); g.globalAlpha = 1; g.fillStyle = '#120807'; g.fillRect(0, 0, c.width, c.height); if (ready(prev)) face(g, prev); return; } // en chargement : on garde le précédent
  const g = c.getContext('2d'), a = reduced ? 1 : Math.min(1, fr * 3.5);
  const o = { fy: 0.3 };
  g.globalAlpha = 1; g.fillStyle = '#120807'; g.fillRect(0, 0, c.width, c.height); if (a < 1 && ready(prev)) face(g, prev);
  g.globalAlpha = a; face(g, cur); g.globalAlpha = 1;
}
// portrait fixe (cinématiques)
const pcache = new Map();
function portraitImg(idx, expr) {
  const k = idx + '|' + expr;
  if (!pcache.has(k)) { const cv = document.createElement('canvas'); cv.width = 56; cv.height = 56; drawPortrait(cv, idx, expr); pcache.set(k, cv); }
  return pcache.get(k);
}
const ICON = {};
for (const name of [...RES, 'hp', 'mood']) {
  scratch.noClip(); scratch.fill(0, 0, 8, 8, COL.black);
  icon(scratch, name, 0, 0, RES_COL[name] || COL.red);
  toRGBA(scratch, rgba.data);
  const c = document.createElement('canvas'); c.width = 8; c.height = 8;
  const im = new ImageData(8, 8);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const s = (y * W + x) * 4, d = (y * 8 + x) * 4; for (let k = 0; k < 4; k++) im.data[d + k] = rgba.data[s + k]; if (scratch.px[y * W + x] === COL.black) im.data[d + 3] = 0; }
  c.getContext('2d').putImageData(im, 0, 0);
  ICON[name] = c.toDataURL();
}

// ── Morceaux d'interface ──
const pcanvas = (idx, expr, opts = '') => `<canvas width="56" height="56" data-p="${idx}" data-e="${esc(expr || 'neutre')}" ${opts}></canvas>`;
const bar = (title, backAct = 'back', right = '') => `<div class="bar">${backAct ? `<button class="iconbtn" data-act="${backAct}" aria-label="Retour">‹</button>` : '<span class="spacer"></span>'}<h1>${esc(title)}</h1>${right || '<span class="spacer"></span>'}</div>`;
let shownRes = null;
const pct = (v) => Math.max(0, Math.min(100, v));
function hud() {
  const s = app.game.state, prev = shownRes && shownRes.seed === s.seed ? shownRes : null;
  const g = RES.map((r) => {
    const v = s.res[r], crit = v <= C.balance.crisis[r], d = prev ? v - prev[r] : 0;
    const loss = d < 0 ? `<i class="loss" style="left:${pct(v)}%;width:${pct(prev[r]) - pct(v)}%"></i>` : '';
    const lab = d ? `<em class="${d > 0 ? 'ok' : 'ko'}">${d > 0 ? '+' : ''}${d}</em>` : '';
    return `<div class="g ${crit ? 'crit' : ''}" title="${esc(RES_LABEL[r])}"><span class="top"><img src="${ICON[r]}" alt="">${v}</span><span class="bar2"><i class="${d > 0 ? 'gain' : ''}" style="width:${pct(v)}%;background:${crit ? 'var(--red)' : css(RES_COL[r])}"></i>${loss}</span>${lab}</div>`;
  }).join('');
  shownRes = { ...s.res, seed: s.seed };
  return `<div class="hud"><div class="day"><b>J${s.day}/${app.game.len()}</b><span>${esc(dateLabel(app.game.storyDay()))}</span></div><div class="gauges">${g}</div><button class="iconbtn" data-act="pause" aria-label="Menu">☰</button></div>`;
}
function scene(bg, speaker, expr, title, big = '') {
  const c = speaker >= 0 ? ch(speaker) : null;
  const alert = IN_GAME.includes(app.screen) && envOf(app).crisis.length && !reduced;
  return `<div class="scene ${alert ? 'alert' : ''}"><canvas class="bg" width="480" height="224" data-bg="${esc(bg)}"></canvas>${big}
    ${c ? `${pcanvas(speaker, expr, 'class="who" data-anim="1" data-talk="1"')}<div class="np"><b>${esc(c.prenom_affiche)}</b><span>${esc(c.surnom_satirique)}</span></div>` : ''}
    ${title ? `<div class="stitle ${c ? '' : 'alone'}">${esc(title)}</div>` : ''}</div>`;
}
function chips(d) {
  if (!d) return '';
  const out = [];
  const sg = (v) => (v > 0 ? '+' : '') + v;
  for (const r of RES) if (d[r]) out.push(`<span class="chip ${d[r] > 0 ? 'ok' : 'ko'}"><img src="${ICON[r]}" alt="${esc(RES_LABEL[r])}">${sg(d[r])}</span>`);
  if (d.hp) out.push(`<span class="chip ${d.hp > 0 ? 'ok' : 'ko'}"><img src="${ICON.hp}" alt="santé">${sg(d.hp)}</span>`);
  for (const k in d) if (k.startsWith('rel:') && d[k]) out.push(`<span class="chip ${d[k] > 0 ? 'ok' : 'ko'}"><span class="n">${esc(ch(+k.slice(4)).prenom_affiche)}</span>♥${sg(d[k])}</span>`);
  for (const k in d) if (k.startsWith('item:') && d[k] > 0) out.push(`<span class="chip" style="color:var(--amber)"><span class="n">${esc(ITEM_LABEL[k.slice(5)] || k.slice(5))}</span>+${d[k]}</span>`);
  if (d.secret) out.push('<span class="chip" style="color:#ffe17a">★ Secret</span>');
  return out.length ? `<div class="chips">${out.join('')}</div>` : '';
}
const paras = (t) => String(t || '').split(/\n+/).filter((x) => x.trim()).map((x) => `<p>${esc(x)}</p>`).join('');
// texte affiché lettre à lettre : même compteur que la version console (voix des personnages comprises)
function typedOf(lines) {
  const sc = app.sc;
  if (!sc.typing) return lines.join(' ');
  let left = Math.floor(sc.shown);
  const out = [];
  for (const l of lines) { out.push(left >= l.length ? l : l.slice(0, Math.max(0, left))); left -= l.length; if (left <= 0) break; }
  return out.join(' ');
}
const typedP = (kind) => `<p class="${app.sc.typing ? 'typed' : ''}" data-typed="${kind}"></p>`;
function stat(label, v, max, color = 'var(--green)') { return `<span>${esc(label)}</span><span class="meter"><i style="width:${(100 * Math.max(0, Math.min(max, v))) / max}%;background:${color}"></i></span><b>${v}</b>`; }
const meters = (st) => `<div class="stats">${stat('Santé', st.hp, 10, 'var(--red)')}${stat('Humeur', st.mood, 10, css(RES_COL.morale))}</div>`;

// ── Écrans ──
// Chaque écran renvoie { head, main, foot, tap (toucher l'écran = continuer), scroll }.
const S = {};
S.title = () => {
  const items = app.titleItems();
  const gift = app.giftIdx >= 0 ? ch(app.fam[app.giftIdx]).prenom_affiche : null;
  return {
    main: `<div class="title-wrap tt"><canvas class="tt-bg" data-hero="1"></canvas><div class="tt-space"></div>
      <div class="plate">${gift ? 'POUR ' + esc(gift.toUpperCase()) : 'SURVIE FAMILIALE'}</div>
      <p class="quote">${gift && C.cadeau.message ? esc(C.cadeau.message) + '<br>' : ''}« Survivre à la fin du monde, c'est facile. Survivre à sa famille, beaucoup moins. »</p>
      <div class="trio">${[-1, 0, 1].map((j) => `<canvas width="320" height="400" data-trio="${j}" class="${j ? 'dim' : ''}"></canvas>`).join('')}</div>
      <div class="menu">${items.map((it, i) => `<button class="btn ${i === 0 ? 'primary' : ''}" data-act="sel:${i}">${esc(it.l)}</button>`).join('')}</div></div>`,
  };
};
S.intro = () => {
  const p = C.intro[app.sc.page];
  return {
    main: `<div class="intro"><canvas class="bg" width="480" height="560" data-bg="${esc(p.bg)}"></canvas>
      <div class="box">${p.time ? `<div class="when">${esc(p.time.toUpperCase())}</div>` : ''}${typedP('intro')}<span class="muted">${app.sc.page + 1}/${C.intro.length} · touche pour continuer</span></div></div>`,
    foot: (app.meta.introSeen ? '<button class="btn" data-act="back">Passer</button>' : '') + '<button class="btn primary" data-act="ok">Suite</button>',
    tap: true,
  };
};
S.gallery = () => ({
  head: bar(app.sc.pick ? 'Choisis ton survivant' : `Les ${app.fam.length} survivants`),
  main: `${app.sc.pick ? '<p class="hintline">Touche un visage pour lire sa fiche.</p>' : ''}<div class="grid">${app.fam.map((i, k) => {
    const c = ch(i);
    return `<button class="pc ${k === app.giftIdx ? 'gift' : ''}" data-act="sel:${k}">${pcanvas(i, k === app.giftIdx ? 'heureux' : 'neutre')}<b>${esc(c.prenom_affiche)}</b><small>★ ${esc(c.competence_speciale.nom)}</small></button>`;
  }).join('')}</div>`,
});
S.sheet = () => {
  const idx = app.sc.idx, c = ch(idx), pages = app.sheetPages(c, idx);
  const st = c.statistiques ? `<div class="card"><div class="stats">${STATS.map((k) => stat(STAT_LABEL[k], c.statistiques[k], 10, k === 'chance' ? 'var(--amber)' : 'var(--green)')).join('')}</div></div>` : '';
  const sec = pages.map((p) => `<div class="card sheet"><h3>${esc(p.h)}</h3>${String(p.t).split('\n').map((l) => (l.trim() ? `<p class="${l.startsWith('+') ? 'plus' : l.startsWith('−') ? 'minus' : ''}">${esc(l)}</p>` : '<p></p>')).join('')}</div>`).join('');
  return {
    head: bar(c.prenom_affiche),
    main: `<div class="hero">${pcanvas(idx, 'heureux', 'data-anim="1"')}<div class="who"><b>${esc(`${c.prenom_affiche} ${c.nom || ''}`.trim())}</b><span>${esc(c.surnom_satirique)}</span></div></div>${st}${sec}`,
    foot: app.sc.pick ? `<button class="btn primary" data-act="ok">Incarner ${esc(c.prenom_affiche)}</button>` : '',
  };
};
S.confirmhero = () => {
  const c = ch(app.sc.idx), cur = app.diffKey();
  return {
    head: bar('Prêt·e ?'),
    main: `<div class="center">${pcanvas(app.sc.idx, 'hilare', 'data-anim="1"')}</div>
      <p class="end-title">${esc(c.prenom_affiche)}</p><p class="hintline" style="font-size:1rem;color:var(--paper)">Survivre dans ce bunker avec toute la famille ?</p>
      <div class="card"><h3>Difficulté</h3><div class="seg">${app.diffKeys().map((k) => `<button class="${k === cur ? 'on' : ''}" data-act="diff:${k}">${esc(app.diffLabel(k))}</button>`).join('')}</div></div>
      <div class="menu" style="margin-top:16px"><button class="btn primary" data-act="sel:0">Partie complète : 30 jours</button><button class="btn" data-act="sel:1">Partie express : 12 jours</button><button class="btn" data-act="sel:2">Changer de survivant</button></div>`,
  };
};
S.mission = () => {
  const s = app.game.state, hero = ch(s.hero), L = app.game.len();
  const desc = { food: 'Nourriture : on mange chaque jour', water: 'Eau : on boit chaque jour', energy: 'Énergie : le générateur', morale: 'Moral : la bonne humeur', security: 'Sécurité : la porte et les murs' };
  return {
    head: bar('Ta mission', ''),
    main: `<div class="hero">${pcanvas(s.hero, 'heureux', 'data-anim="1"')}<div class="who"><b>${esc(hero.prenom_affiche)}</b><span style="text-transform:none;font-family:inherit;font-size:.95rem;color:#ffe17a">Survivre ${L} jours sous terre, avec toute ta famille.${L < 30 ? ' (Partie express : le temps passe plus vite !)' : ''}</span></div></div>
      <div class="card"><h3>Garde ces 5 jauges au-dessus de zéro</h3>${RES.map((r) => `<p><img src="${ICON[r]}" style="width:16px;image-rendering:pixelated;vertical-align:-2px"> ${esc(desc[r])}</p>`).join('')}</div>
      <div class="card"><p>Chaque jour : un événement à trancher, puis une action libre. Tes choix changent le bunker <b>et</b> ce que les autres pensent de toi.</p><p class="muted">Le bouton ☰ en haut à droite ouvre l'équipe, le journal, les intrigues et les options.</p></div>
      <div class="card"><h3>Comment on perd</h3><p class="ko">Plus de nourriture 3 jours, plus d'eau 2 jours, moral ou sécurité à zéro.</p><h3 style="margin-top:10px">Comment on gagne</h3><p>Tenir ${L} jours… ou s'échapper avant (sauvetage radio, tunnel…). Ta fin dépend de tout ce que tu as fait : il y en a ${C.endings.length}.</p></div>`,
    foot: '<button class="btn primary" data-act="mission">Commencer le jour 1</button>',
  };
};
S.daystart = () => {
  const s = app.game.state, b = app.sc.bilan, st = app.sc.steps[app.sc.step];
  let body;
  if (st.kind === 'sum') {
    const big = `<div class="big"><b>JOUR ${s.day}</b><span>${esc(dateLabel(app.game.storyDay()))} — ${app.game.len() - s.day} jour(s) restant(s)</span>${s.leader >= 0 ? `<span>Chef : ${esc(app.game.name(s.leader))}</span>` : ''}</div>`;
    const crises = b.crises.length ? `<p class="ko" style="font-weight:800">CRISE : ${esc(b.crises.map((r) => RES_LABEL[r]).join(', '))} !</p>` : '';
    body = scene('dortoir', -1, null, '', big) + `<div class="card story"><h3>Bilan de la nuit</h3>${chips(b.deltas)}${b.notes.map((n) => `<p style="margin-top:8px">${esc(n)}</p>`).join('')}${crises}${s.day === 1 ? '<p class="muted">Un événement par jour, puis une action libre. ☰ en haut : équipe, journal, options.</p>' : ''}</div>`;
  } else {
    const c = st.who >= 0 ? ch(st.who) : null;
    body = scene(st.who >= 0 ? 'commune' : 'couloir', st.who, st.expr, c ? 'Initiative' : 'Dans la nuit…') + `<div class="card story"><h3>${c ? `${esc(c.prenom_affiche)} agit seul${c.genre === 'f' ? 'e' : ''} :` : 'Pendant la nuit…'}</h3>${paras(st.text)}</div>`;
  }
  return { head: hud(), main: body + `<span class="cont" style="margin:8px 16px">${app.sc.step + 1}/${app.sc.steps.length}</span>`, foot: '<button class="btn primary" data-act="ok">Continuer</button>', tap: true };
};
S.event = () => {
  const sc = app.sc, v = sc.view, last = sc.page === sc.pages.length - 1;
  const showChoices = sc.mode === 'choices' || (last && !sc.typing);
  const upto = showChoices ? sc.pages.length : sc.page;
  let text = sc.pages.slice(0, upto).map((p) => `<p>${esc(p.join(' '))}</p>`).join('');
  if (!showChoices) text += typedP('event');
  let choices = '';
  if (showChoices) {
    choices = `<div class="choices">${v.choices.map((c, k) => `<button class="choice ${c.enabled ? '' : 'off'} ${c.skill ? 'skill' : ''} ${sc.confirm && sc.sel === k ? 'sel' : ''}" data-act="choice:${k}">
      <span class="l">${LETTERS[k]}</span><span class="t">${esc(c.label)}${!c.enabled ? `<small>${esc(c.reason || 'Indisponible')}</small>` : ''}</span>${c.chance !== null && c.enabled ? `<span class="p">${c.chance}%</span>` : ''}</button>`).join('')}</div>`;
    if (!sc.confirm) choices += '<p class="hintline">Touche ton choix. Une décision confirmée est définitive.</p>';
  }
  let footer = '';
  if (sc.confirm) footer = `<button class="btn" data-act="back">Annuler</button><button class="btn primary" data-act="ok">Valider ${LETTERS[sc.sel]}</button>`;
  else if (!showChoices) footer = `<button class="btn primary" data-act="ok">${sc.typing ? 'Passer' : 'Suite'}</button>`;
  return { head: hud(), main: scene(roomFor(v.bg, v.id), v.speaker, v.expr, v.title) + `<div class="card story">${text}</div>` + choices, foot: footer, tap: !showChoices, scroll: showChoices && !sc.confirm ? 'choices' : sc.confirm ? 'keep' : 'top' };
};
S.result = () => {
  const sc = app.sc, cur = sc.steps[sc.step];
  const v = C.eventsById[app.game.state.lastResult?.ev || ''] || {};
  const cards = sc.steps.slice(0, sc.step + 1).map((st, i) => {
    const now = i === sc.step;
    const txt = now ? typedP('result') : `<p>${esc(st.lines.join(' '))}</p>`;
    const out = st.outcome ? `<span class="outcome ${st.outcome.ok ? 'ok' : 'ko'}">${st.outcome.ok ? 'RÉUSSITE' : 'ÉCHEC'} (${st.outcome.p}%)</span>` : '';
    const d = st.deltas && (!now || !sc.typing) ? chips(st.deltas) : '';
    if (st.reaction) return `<div class="card story reaction">${pcanvas(st.speaker, st.expr, now ? 'data-anim="1" data-talk="1"' : '')}<div><span class="lbl">${esc(ch(st.speaker).prenom_affiche)} :</span>${txt}</div></div>`;
    return `<div class="card story">${out}${txt}${d}</div>`;
  }).join('');
  const lastStep = sc.step === sc.steps.length - 1;
  const footer = lastStep && app.game.canPlanB() && !sc.typing
    ? '<button class="btn" data-act="planb:0">Continuer</button><button class="btn gold" data-act="planb:1">★ Plan B</button>'
    : `<button class="btn primary" data-act="ok">${sc.typing ? 'Passer' : 'Continuer'}</button>`;
  const pb = lastStep && app.game.canPlanB() && !sc.typing ? '<p class="hintline">Plan B : annule ce choix (une fois par partie).</p>' : '';
  return { head: hud(), main: scene(roomFor(v.bg, v.id) || 'commune', cur.speaker, cur.expr, cur.reaction ? 'Réaction' : 'Conséquences') + cards + pb, foot: footer, tap: true, scroll: 'bottom' };
};
S.free = () => {
  const s = app.game.state, items = app.freeItems();
  return {
    head: hud(),
    main: scene('commune', s.hero, 'neutre', 'Action libre') + `<p class="hintline" style="color:var(--paper);font-size:1rem">Que fais-tu de ta journée ?</p><div class="choices">${items.map((a, i) => `<button class="choice ${a.enabled ? '' : 'off'} ${a.id === 'competence' ? 'skill' : ''}" data-act="sel:${i}"><span class="t">${esc(a.label)}<small>${esc(a.enabled ? a.help || '' : a.reason || 'Indisponible')}</small></span></button>`).join('')}</div>`,
  };
};
S.target = () => {
  const sc = app.sc, s = app.game.state, sel = sc.targets[sc.sel];
  return {
    head: bar(sc.label),
    main: `<p class="hintline">Avec qui ?</p><div class="grid">${sc.targets.map((idx, k) => {
      const st = s.chars[idx], rel = app.game.getRel(idx, s.hero);
      return `<button class="pc ${k === sc.sel ? 'sel' : ''}" data-act="pick:${k}">${pcanvas(idx, st.mood <= 3 ? 'triste' : 'neutre')}<b>${esc(ch(idx).prenom_affiche)}</b><span class="mini">${meters(st)}</span><small style="color:${rel >= 0 ? 'var(--green)' : 'var(--red)'}">Confiance ${rel > 0 ? '+' : ''}${rel}</small>${st.blesse || st.malade ? '<span class="mk r">✚</span>' : ''}</button>`;
    }).join('')}</div>`,
    foot: `<button class="btn" data-act="back">Annuler</button><button class="btn primary" data-act="ok">${esc(ch(sel).prenom_affiche)}</button>`,
  };
};
S.freeres = () => {
  const r = app.sc.res;
  return {
    head: hud(),
    main: scene('commune', r.speaker ?? app.game.state.hero, r.expr, 'Action libre') + `<div class="card story">${typedP('freeres')}${app.sc.typing ? '' : chips(r.deltas)}</div>`,
    foot: `<button class="btn primary" data-act="ok">${app.sc.typing ? 'Passer' : app.game.state.day >= app.game.len() ? 'Dernière nuit…' : 'Fin de la journée'}</button>`,
    tap: true,
  };
};
S.pause = () => {
  const s = app.game.state;
  const items = app.pauseItems().map((l, i) => [l, i]).filter(([, i]) => i !== 6); // sauvegarde automatique : pas de bouton
  return {
    head: bar('Pause'),
    main: `<p class="hintline">${esc(app.game.name(s.hero))} · Jour ${s.day}/${app.game.len()} · partie sauvegardée automatiquement</p><div class="menu" style="margin-top:14px">${items.map(([l, i]) => `<button class="btn ${i === 0 ? 'primary' : ''}" data-act="sel:${i}">${esc(l)}</button>`).join('')}</div>`,
  };
};
function memberDetail(idx, withSheet) {
  const s = app.game.state, c = ch(idx), st = s.chars[idx];
  const lines = [];
  if (idx !== s.hero) {
    const a = app.game.getRel(idx, s.hero), b = app.game.getRel(s.hero, idx);
    lines.push(`<p class="${a >= 0 ? 'ok' : 'ko'}">Confiance envers toi : ${a > 0 ? '+' : ''}${a}</p><p>Ta confiance : ${b > 0 ? '+' : ''}${b}</p>`);
    const mems = s.mem.filter((m) => m.a === idx && m.b === s.hero).map((m) => m.k);
    if (mems.length) lines.push(`<p style="color:var(--orange)">Se souvient : ${esc([...new Set(mems)].join(', '))}</p>`);
  } else lines.push('<p class="lbl">C\'est toi !</p>');
  const fe = c.genre === 'f' ? 'e' : '';
  const status = [st.blesse ? 'blessé' + fe : '', st.malade ? 'malade' : '', st.away ? `absent${fe} (retour J${st.away})` : ''].filter(Boolean);
  if (status.length) lines.push(`<p style="color:var(--orange)">État : ${esc(status.join(', '))}</p>`);
  if (s.leader === idx) lines.push('<p class="lbl">♥ Chef du bunker</p>');
  return `<div class="hero">${pcanvas(idx, st.mood <= 3 ? 'triste' : 'neutre', 'data-anim="1"')}<div class="who"><b>${esc(c.prenom_affiche)}</b><span>${esc(c.surnom_satirique)}</span><div style="margin-top:8px">${meters(st)}</div></div></div><div class="card">${lines.join('')}${withSheet ? '<button class="btn" style="margin-top:10px" data-act="ok">Voir la fiche</button>' : ''}</div>`;
}
S.team = () => {
  const s = app.game.state, idx = app.fam[app.sc.sel];
  return {
    head: bar('Équipe'),
    main: memberDetail(idx, true) + `<div class="grid">${app.fam.map((k, i) => {
      const st = s.chars[k];
      return `<button class="pc ${i === app.sc.sel ? 'sel' : ''} ${st.away ? 'away' : ''}" data-act="pick:${i}">${pcanvas(k, st.mood <= 3 ? 'triste' : 'neutre')}<b>${esc(ch(k).prenom_affiche)}</b>${k === s.hero ? '<span class="mk">★</span>' : k === s.leader ? '<span class="mk">♥</span>' : ''}${st.blesse || st.malade ? '<span class="mk r">✚</span>' : ''}</button>`;
    }).join('')}</div>`,
    scroll: 'top',
  };
};
S.companions = () => {
  const s = app.game.state, L = app.ext, i = L[app.sc.sel], c = ch(i), st = s.chars[i], known = app.companionKnown(i);
  let detail;
  if (!known) detail = `<div class="card"><p class="end-title" style="color:var(--grey)">???</p><p class="hintline">${c.kind === 'creature' ? 'Quelque chose… quelque part ?' : "Personne de ce nom pour l'instant."}</p></div>`;
  else {
    const lab = st.st === 'cache' ? 'Caché dans les murs' : st.st === 'dehors' ? 'Dehors, quelque part' : (ST_LABEL[st.st] || st.st);
    let extra;
    if (c.kind === 'animal') extra = `<div class="stats">${stat('Faim', st.faim || 0, 10, 'var(--orange)')}${stat('Humeur', st.mood, 10, css(RES_COL.morale))}${stat('Confiance', st.confiance || 0, 10)}</div>`;
    else { const r = app.game.getRel(i, s.hero); extra = `<p class="${r >= 0 ? 'ok' : 'ko'}">Confiance envers toi : ${r > 0 ? '+' : ''}${r}</p>`; }
    detail = `<div class="hero">${pcanvas(i, st.st === 'hostile' ? 'furieux' : 'neutre', 'data-anim="1"')}<div class="who"><b>${esc(`${c.prenom_affiche} ${c.nom || ''}`.trim())}</b><span>${esc(c.surnom_satirique)}</span><p class="${st.st === 'hostile' ? 'ko' : 'ok'}" style="margin:8px 0 0">${esc(lab)}</p></div></div><div class="card">${extra}<p style="margin-top:8px">${esc(c.description)}</p><button class="btn" style="margin-top:10px" data-act="ok">Voir la fiche</button></div>`;
  }
  return {
    head: bar('Compagnons & visiteurs'),
    main: detail + `<div class="grid six">${L.map((k, n) => {
      const kn = app.companionKnown(k);
      return `<button class="pc ${n === app.sc.sel ? 'sel' : ''} ${kn && !app.game.present(k) ? 'away' : ''}" data-act="pick:${n}">${kn ? pcanvas(k, 'neutre') : '<canvas width="56" height="56" data-unknown="1"></canvas>'}<b>${kn ? esc(ch(k).prenom_affiche) : '???'}</b></button>`;
    }).join('')}</div>`,
    scroll: 'top',
  };
};
function listView(title, lines, raw = false) {
  const body = lines.map((l) => {
    if (!l.t || !l.t.trim()) return '<p class="gap"></p>';
    const ind = /^\s/.test(l.t);
    return `<p class="${ind ? 'ind' : ''}" style="color:${l.c !== undefined ? css(l.c) : 'var(--txt)'}${!ind && !raw && l.c === COL.yellow ? ';font-weight:800' : ''}">${esc(l.t.trim())}</p>`;
  }).join('');
  return { head: bar(title), main: `<div class="card list">${body || '<p class="muted">Rien pour l\'instant.</p>'}</div>` };
}
S.journal = () => listView('Journal', app.journalLines(), true);
S.arcs = () => listView('Intrigues', app.arcsLines());
S.inventory = () => listView('Inventaire', app.inventoryLines());
S.secrets = () => listView('Secrets & fins', app.secretsLines());
let fontSize = 1;
try { fontSize = +(localStorage.getItem('bf_tel_fs') ?? 1); } catch {}
const FS = [{ n: 'Petit', v: 15 }, { n: 'Normal', v: 17 }, { n: 'Grand', v: 19 }, { n: 'Très grand', v: 21 }];
function applyFont() { document.documentElement.style.setProperty('--fs', FS[fontSize].v + 'px'); }
applyFont();
S.options = () => {
  const m = app.meta;
  const rows = [['Vitesse du texte', SPEEDS[m.speed].n], ['Son', ['Muet', 'Faible', 'Moyen', 'Fort'][m.volume]], ['Musique & ambiances', m.music ? 'Oui' : 'Non'], ['Voix des personnages', m.voices ? 'Oui' : 'Non'], ['Difficulté (prochaine partie)', app.diffLabel()]];
  return {
    head: bar('Options'),
    main: `<div class="rows">${rows.map(([l, v], i) => `<button class="row" data-act="opt:${i}"><span>${esc(l)}</span><span>${esc(v)}</span></button>`).join('')}
      <button class="row" data-act="fs"><span>Taille du texte</span><span>${FS[fontSize].n}</span></button>
      <button class="row" data-act="fx"><span>Effets visuels</span><span>${reduced ? 'Réduits' : 'Complets'}</span></button>
      <button class="row" data-act="replay"><span>Revoir l'ouverture</span><span>▶</span></button></div>
      <p class="hintline"><a href="./index.html?console" style="color:var(--grey)">Version « console » (écran 240×280 et 4 boutons)</a></p>`,
  };
};
S.message = () => ({ head: bar('Message', ''), main: `<div class="card">${paras(app.sc.text)}</div>`, foot: '<button class="btn primary" data-act="ok">Retour</button>' });
S.ending = () => {
  const s = app.game.state, e = s.ending, st = app.sc.steps[app.sc.step], lastStep = app.sc.step === app.sc.steps.length - 1;
  let body;
  if (st.kind === 'title') {
    const L = app.game.len(), early = e.stats.day < L;
    body = `<div class="end-banner ${e.defeat ? 'lose' : 'win'}">${e.defeat ? 'FIN — DÉFAITE' : 'FIN — VICTOIRE'}</div><div class="center">${pcanvas(s.hero, e.defeat ? 'triste' : 'hilare', 'data-anim="1"')}</div><p class="end-title">${esc(e.title)}</p>${app.sc.newEnding ? '<p class="badge">★ Nouvelle fin débloquée ! ★</p>' : ''}
      <div class="card" style="text-align:center"><p class="${e.defeat ? 'ko' : 'ok'}" style="font-weight:800">${!e.defeat ? (early ? `Objectif atteint avant l'heure (jour ${e.stats.day})` : `Objectif atteint : ${L} jours survécus`) : `Objectif raté : jour ${e.stats.day}/${L}`}</p><p class="muted">${esc(app.game.name(s.hero))}</p></div>`;
  } else if (st.kind === 'text') {
    body = scene(e.defeat ? 'dehors' : 'commune', st.who, e.defeat ? 'triste' : 'heureux', e.title) + `<div class="card story">${paras(st.text)}</div>`;
  } else if (st.kind === 'reason') {
    body = `<div class="card"><h3>Pourquoi cette fin ?</h3>${paras(e.reason)}<h3 style="margin-top:12px">Tes dernières décisions</h3>${s.history.slice(-4).map((h) => { const ev = C.eventsById[h.ev]; return `<p class="muted">J${h.d} · ${esc(ev ? ev.title : h.ev)}</p>`; }).join('')}</div>`;
  } else {
    const S2 = e.stats;
    const rows = [['Jours survécus', `${S2.day}/${app.game.len()}`], ['Décisions', S2.choices], ['Compétences utilisées', S2.skills], ['Événements vécus', S2.events], ['Secrets trouvés', S2.secrets], ['Chef final', S2.leader >= 0 ? app.game.name(S2.leader) : 'personne'], ['Meilleur·e allié·e', `${app.game.name(S2.best)} (${S2.bestV > 0 ? '+' : ''}${S2.bestV})`], ['Pire relation', `${app.game.name(S2.worst)} (${S2.worstV})`]];
    body = `<div class="card"><h3>Statistiques</h3><table class="kv">${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table><div class="chips">${RES.map((r) => `<span class="chip"><img src="${ICON[r]}" alt="">${S2.res[r]}</span>`).join('')}</div><p class="muted" style="margin-top:10px">Graine : ${s.seed} · ${esc(app.diffLabel(s.diff))}</p></div>`;
  }
  return {
    head: bar(`Fin ${app.sc.step + 1}/${app.sc.steps.length}`, app.sc.step > 0 ? 'back' : ''),
    main: body,
    foot: `<button class="btn primary" data-act="ok">${lastStep ? 'Rejouer avec un autre survivant' : 'Suite'}</button>`,
    tap: !lastStep,
  };
};

// ── Construction et mise à jour de l'écran ──
let key = '', live = [];
function keyOf() {
  const sc = app.sc, n = app.screen;
  const base = [n, sc.sel, sc.page, sc.step, sc.mode, sc.confirm, !!sc.typing, sc.msg, app.stack.length];
  if (n === 'options' || n === 'confirmhero') base.push(JSON.stringify(app.meta), fontSize, reduced);
  if (n === 'title') base.push(app.hasSave());
  if (IN_GAME.includes(n)) base.push(JSON.stringify(app.game.state.res), app.game.state.day);
  return base.join('|');
}
function mount() {
  live = [];
  for (const c of main.querySelectorAll('canvas[data-p], canvas[data-bg], canvas[data-logo], canvas[data-hero], canvas[data-trio], canvas[data-unknown]')) {
    if (c.dataset.p !== undefined) {
      const idx = +c.dataset.p, e = c.dataset.e;
      if (c.dataset.anim) { const talk = !!c.dataset.talk; live.push(() => drawPortrait(c, idx, e, true, talk && !!app.sc.typing)); } else live.push(() => drawPortrait(c, idx, e));
    } else if (c.dataset.bg !== undefined) { const h = +(c.dataset.h || 112); live.push(() => drawBg(c, c.dataset.bg, h)); }
    else if (c.dataset.logo) live.push(() => drawLogo(c));
    else if (c.dataset.hero) { const sp = main.querySelector('.tt-space'); let lastH = -1; live.push(() => { const h = Math.round(drawTitle(c, app.t / 1000, reduced)); if (h && h !== lastH && sp) { lastH = h; sp.style.height = h + 'px'; } }); }
    else if (c.dataset.trio) {
      const j = +c.dataset.trio;
      live.push(() => drawTrio(c, j));
    } else { scratch.noClip(); scratch.fill(0, 0, 56, 56, COL.steel0); scratch.textC('?', 28, 22, COL.steel3, 2); blit(c, 56, 56); }
  }
  for (const f of live) f();
}
function rebuild() {
  const r = (S[app.screen] || (() => ({ main: '<p class="hintline">…</p>' })))();
  const prevScroll = main.scrollTop;
  head.innerHTML = r.head || '';
  main.innerHTML = r.main || '';
  foot.innerHTML = r.foot || '';
  if (r.tap) main.dataset.act = 'ok'; else delete main.dataset.act;
  mount();
  updateTyped();
  if (r.scroll === 'bottom') main.scrollTop = main.scrollHeight;
  else if (r.scroll === 'keep') main.scrollTop = prevScroll;
  else if (r.scroll === 'choices') { const el = main.querySelector('.choices'); if (el) { main.scrollTop = 0; const top = el.offsetTop - main.clientHeight * 0.35; main.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); } }
  else main.scrollTop = 0;
}
function updateTyped() {
  const sc = app.sc;
  for (const el of main.querySelectorAll('[data-typed]')) {
    const k = el.dataset.typed;
    const lines = k === 'intro' ? sc.lines || [] : k === 'event' ? sc.pages[sc.page] : k === 'result' ? sc.steps[sc.step].lines : sc.lines || [];
    const t = typedOf(lines);
    if (el.textContent !== t) el.textContent = t;
  }
}

// ── Touchers ──
function act(a) {
  const sc = app.sc;
  const [name, arg] = a.split(':');
  const n = +arg;
  switch (name) {
    case 'ok': ok(); break;
    case 'back': back(); break;
    case 'sel': sc.sel = n; ok(); break;
    case 'pick': if (sc.sel === n && (app.screen === 'team' || app.screen === 'companions')) ok(); else { sc.sel = n; app.sfx('click'); } break;
    case 'pause': app.input({ type: 'long', btn: BTN.BACK }); break;
    case 'mission': if (sc.page === 0) ok(); ok(); break;
    case 'planb': sc.sel = n; ok(); break;
    case 'diff': app.meta.difficulty = arg; app.saveMeta(); app.sfx('click'); break;
    case 'opt': sc.sel = n; ok(); break;
    case 'fx': reduced = !reduced; try { localStorage.setItem('bf_tel_fx', reduced ? '1' : '0'); } catch {} app.sfx('click'); key = ''; break;
    case 'replay': opening(); break;
    case 'fs': fontSize = (fontSize + 1) % FS.length; try { localStorage.setItem('bf_tel_fs', fontSize); } catch {} applyFont(); app.sfx('click'); key = ''; break;
    case 'choice': {
      const ch2 = sc.view.choices[n];
      if (sc.mode === 'text') { sc.mode = 'choices'; sc.typing = 0; }
      if (sc.confirm && sc.sel === n) { ok(); break; } // deuxième toucher sur le même choix = valider
      sc.confirm = false; sc.sel = n;
      if (!ch2.enabled) { app.sfx('fail'); key = ''; break; }
      ok(); // → demande de confirmation
      break;
    }
  }
}
document.getElementById('app').addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (e.target.closest('a')) return;
  navigator.vibrate?.(6);
  try { act(el.dataset.act); } catch (err) { showTip('Erreur : ' + err.message); console.error(err); }
});
// Retour d'Android (geste ou bouton) : ‹ dans le jeu, pause pendant une partie
history.replaceState({ bf: 0 }, '');
history.pushState({ bf: 1 }, '');
addEventListener('popstate', () => {
  if (app.screen === 'title') { history.back(); return; }
  history.pushState({ bf: 1 }, '');
  if (IN_GAME.includes(app.screen) && app.screen !== 'target') app.input({ type: 'long', btn: BTN.BACK });
  else back();
});
for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', (e) => e.preventDefault());

// ── Cinématiques et effets d'écran ──
const vol = () => app.meta.volume;
async function cinema(play) {
  platform.music(null); platform.ambience(null); app.curMusic = null; app.curPlace = null;
  try { await play(); } catch (e) { console.error(e); }
  app.curMusic = undefined; app.curPlace = undefined; app.updateMusic(); key = '';
}
function giftInfo() {
  if (app.giftIdx < 0) return null;
  const c = ch(app.fam[app.giftIdx]);
  return { prenom: c.prenom_affiche, message: (C.cadeau.dedicaces || {})[c.id] || '' };
}
function opening() {
  const voices = C.voices.voices || {};
  return cinema(() => playOpening({ vol: vol(), reduced, fam: app.fam.map((i) => ch(i).id), gift: giftInfo(), voice: (id) => { const v = voices[id]; if (v) for (let k = 0; k < 16; k++) setTimeout(() => platform.voice(v, vol(), k), k * 70); } }));
}
setTimeout(() => preloadOpening(), 1500); preloadTitle(); // images et musique de l'ouverture, affiche du titre
preloadHero(app.fam.map((i) => ch(i).id)); preloadReal(app.fam.map((i) => ch(i).id)); // visages de l'écran titre : tout de suite
setTimeout(() => preloadReal(C.characters.map((c) => c.id)), 2500);
setTimeout(() => preloadRooms(), 3200); // décors réalistes des salles (~0,6 Mo) // portraits réalistes de tout le monde (~1 Mo)
function nightCine() {
  const s = app.game.state, b = app.sc.bilan;
  const left = app.game.len() - s.day;
  return cinema(() => playNight({ vol: vol(), reduced, env: envOf(app), day: s.day, date: dateLabel(app.game.storyDay()), left: left > 1 ? `encore ${left} jours` : left === 1 ? 'encore 1 jour' : 'dernier jour !', crises: (b?.crises || []).map((r) => RES_LABEL[r]) }));
}
function fxFlash(kind) {
  if (reduced) return;
  const d = document.createElement('div'); d.className = 'flash ' + kind; document.body.appendChild(d); setTimeout(() => d.remove(), 800);
  if (kind === 'red') { const a = $('app'); a.classList.remove('shake'); void a.offsetWidth; a.classList.add('shake'); setTimeout(() => a.classList.remove('shake'), 500); navigator.vibrate?.([60, 40, 90]); }
  if (kind === 'gold') {
    navigator.vibrate?.(25);
    for (let i = 0; i < 18; i++) { const s = document.createElement('i'); s.className = 'spark'; const a = (i / 18) * Math.PI * 2; s.style.cssText = `left:50%;top:38%;background:${['#ffe17a', '#ffc94a', '#7dff7a', '#fff'][i % 4]};--dx:${Math.cos(a) * (80 + Math.random() * 60)}px;--dy:${Math.sin(a) * (80 + Math.random() * 60)}px`; document.body.appendChild(s); setTimeout(() => s.remove(), 1100); }
  }
}
// transitions repérées entre deux images : nouvelle partie, nouveau jour, résultat d'un choix
const seen = new WeakSet();
let prevScreen = '';
function watch() {
  const sc = app.sc, n = app.screen;
  if (n === 'intro' && prevScreen !== 'intro' && sc.page === 0 && !seen.has(sc)) { seen.add(sc); opening(); }
  else if (n === 'daystart' && !seen.has(sc) && prevScreen !== 'pause') { seen.add(sc); nightCine(); }
  else if (n === 'result') {
    const st = sc.steps && sc.steps[sc.step], k = sc.step;
    if (st && st.outcome && sc.fxStep !== k && !sc.typing) { sc.fxStep = k; fxFlash(st.outcome.ok ? 'gold' : 'red'); }
  }
  if (n === 'daystart') seen.add(sc);
  prevScreen = n;
}

// ── Boucle ──
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(100, now - last); last = now;
  if (cineActive() || openingActive()) { last = now; return; }
  try {
    watch();
    if (cineActive() || openingActive()) return;
    app.tick(dt);
    app.render(); // garde la logique liée à l'affichage (musique, sons du moteur, frappe de l'intro)
    const k = keyOf();
    if (k !== key) { key = k; rebuild(); }
    updateTyped();
    for (const f of live) f();
  } catch (e) { showTip('Erreur : ' + e.message); console.error(e); }
}
requestAnimationFrame(frame);

// ── Installation et hors ligne ──
const STANDALONE = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let seenTip = false;
try { seenTip = localStorage.getItem('bf_tip_ios') === '1'; } catch {}
if (IOS && !STANDALONE && !seenTip) showTip("Astuce : pour garder ta partie, installe le jeu avant de commencer. Appuie sur Partager (le carré avec la flèche ↑), puis « Sur l'écran d'accueil ». Ensuite, lance le jeu depuis la nouvelle icône. Et monte le son !", 'bf_tip_ios');
try { navigator.storage?.persist?.(); } catch {}
if ('serviceWorker' in navigator && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  // Une nouvelle version publiée s'installe pendant qu'on joue l'ancienne (copie hors ligne). Si elle prend la main
  // alors qu'on est encore sur l'écran titre, on recharge tout de suite : sinon l'écran titre montre l'ancienne
  // version et la partie la nouvelle (anciens visages puis nouveaux). En pleine partie : rien, elle servira au lancement suivant.
  const hadSW = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadSW || reloading || app.screen !== 'title' || openingActive()) return;
    reloading = true; location.reload();
  });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
}
