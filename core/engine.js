// BUNKER FAMILY — moteur de jeu portable (aucune dépendance DOM / plateforme).
// Toute la logique de partie vit ici : état, RNG, ordonnanceur d'événements, conditions,
// effets atomiques, relations directionnelles, mémoire, compétences, actions libres,
// sauvegarde, fins. Le rendu et les entrées sont ailleurs (ui/, web/).
import { Rng, keyedRoll, fnv1a } from './rng.js';
import { evalExpr, execStatements } from './expr.js';
import { compileContent } from './content.js';
import { SKILLS } from './skills.js';
import { FREE_ACTIONS } from './actions.js';

export const SAVE_VERSION = 3;
export const RES = ['food', 'water', 'energy', 'morale', 'security'];
export const RES_LABEL = { food: 'Nourriture', water: 'Eau', energy: 'Énergie', morale: 'Moral', security: 'Sécurité' };
export const STATS = ['bricolage', 'intelligence', 'social', 'physique', 'chance', 'sang_froid'];
export const MAX_DAYS = 30;
const MAX_LOG = 120, MAX_CAUSAL = 300, MAX_MEM = 96, MAX_CASCADE = 8;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export class Game {
  constructor(rawContent) {
    this.C = rawContent.__compiled ? rawContent : compileContent(rawContent);
    this.chars = this.C.characters;
    this.N = this.chars.length;
    // famille jouable (fiches V3) vs personnages secondaires (animaux, créature, visiteurs extérieurs)
    this.isExtra = (i) => !!(this.chars[i] && this.chars[i].kind);
    this.family = this.chars.map((c, i) => i).filter((i) => !this.isExtra(i));
    this.extras = this.chars.map((c, i) => i).filter((i) => this.isExtra(i));
    this.charIndex = Object.fromEntries(this.chars.map((c, i) => [c.id, i]));
    this.state = null;
    this.audio = []; // file d'événements sonores (consommée par la plateforme)
  }

  // ───────────────────────────── Mémoire des parties récentes ─────────────────────────────
  // La plateforme conserve le résumé des dernières parties (recentSummary, le plus récent en premier)
  // et le repasse à newGame(…, { recent }). Le moteur s'en sert pour varier intrigues et scènes.
  static RECENT_GAMES = 3;
  static recentFrom(history) { return Array.isArray(history) ? history.slice(0, Game.RECENT_GAMES) : []; }
  // id d'événement → ancienneté (1 = partie précédente, 2 = celle d'avant…)
  static recentEvents(recent) {
    const out = {};
    Game.recentFrom(recent).forEach((g, k) => { for (const id of (g && g.events) || []) if (!out[id]) out[id] = k + 1; });
    return out;
  }
  // id d'intrigue → pénalité de tirage (sur une échelle 0-999), selon la partie la plus récente où elle était active
  static recentArcPenalty(recent, V = {}) {
    const pen = V.arcPenalty || [], out = {};
    Game.recentFrom(recent).forEach((g, k) => { for (const id of (g && g.arcs) || []) if (out[id] === undefined) out[id] = pen[k] || 0; });
    return out;
  }
  recentSummary() {
    const s = this.state, C = this.C;
    return {
      arcs: s.arcsOn.slice(),
      events: Object.keys(s.seen).filter((id) => { const ev = C.eventsById[id]; return ev && !ev.fallback && !ev.scheduledOnly; }),
    };
  }
  arcDone(id) { const a = this.C.arcsById[id]; return !!a && (this.state.arcs[id] || 0) >= a.etapes.length - 1; }

  // Poids d'un événement au tirage. main = tirage principal de la journée (bonus intrigue dominante, priorité).
  //  • rythme des intrigues : une intrigue active non conclue pèse d'autant plus qu'elle n'a pas avancé depuis
  //    longtemps, et beaucoup plus dans les derniers jours (pour que ses conclusions soient jouées) ;
  //  • variété : une scène vue lors des parties récentes pèse moins.
  // Arithmétique entière (portage C).
  drawWeight(ev, main) {
    const s = this.state, B = this.C.balance, P = B.pacing || {}, V = B.variety || {};
    let w = ev.weight;
    if (main) {
      if (ev.arc && ev.arc === s.dominant) w *= 2;
      if (ev.arc && ev.arc === s.lastArc) w = Math.max(1, w >> 1);
      if (ev.prio >= 2) w *= 3;
    }
    if (ev.arc && !this.arcDone(ev.arc)) {
      const sd = this.storyDay();
      const stale = Math.min(P.staleCap ?? 0, sd - (s.arcLast[ev.arc] || 0));
      w = Math.trunc((w * (100 + stale * (P.stalePct ?? 0))) / 100);
      if (sd > MAX_DAYS - (P.finaleDays ?? 0)) w *= P.finaleMul ?? 1;
    }
    const age = s.recent && s.recent[ev.id];
    if (age && V.eventWeightPct && V.eventWeightPct[age - 1] !== undefined) w = Math.trunc((w * V.eventWeightPct[age - 1]) / 100);
    return Math.max(1, w);
  }

  // ───────────────────────────── Création de partie ─────────────────────────────
  // opts.len : durée de la partie en jours (30 = complète, 12 = express). Le contenu raisonne en « jours d'histoire » (1-30).
  newGame(heroId, seed, opts = {}) {
    const C = this.C, N = this.N;
    const hero = this.charIndex[heroId];
    if (hero === undefined || this.isExtra(hero)) throw new Error('Héros inconnu ou non jouable : ' + heroId);
    seed = seed >>> 0;
    const B = C.balance;
    const s = {
      v: SAVE_VERSION, seed, rng: seed ^ 0x5bd1e995, hero, day: 1, len: opts.len || MAX_DAYS, phase: 'day_start',
      diff: (B.difficulty && B.difficulty[opts.difficulty]) ? opts.difficulty : (B.defaultDifficulty || null),
      res: { ...B.start },
      chars: this.chars.map((c) => {
        const st = { hp: 10, mood: 6, away: 0, blesse: 0, malade: 0, cd: 0, uses: 0, lastSkill: -9, talked: -9, st: 'present' };
        if (c.kind) { st.st = { present: 'present', cache: 'cache', dehors: 'dehors' }[c.disponibilite] || 'dehors'; if (c.kind === 'animal') Object.assign(st, { faim: 3, fatigue: 2, confiance: 6 }); }
        return st;
      }),
      rel: new Array(N * N).fill(0),
      mem: [], flags: {}, counters: {}, items: {}, secrets: {}, arcs: {}, arcsOn: [], dominant: null,
      seen: {}, cast: {}, sched: [], sid: 1, leader: -1, queue: [], cur: null, lastResult: null, freeDone: false,
      log: [], causal: [], stats: { choices: 0, skills: 0, actions: 0, events: 0, checksOk: 0, checksKo: 0 },
      initCd: {}, lines: {}, reacDay: {}, ending: null, forcedEnding: null, planB: null, lastArc: null, history: [],
      arcLast: {}, recent: Game.recentEvents(opts.recent),
    };
    this.state = s;
    { const D = this.diffCfg(); if (D.start) for (const r of RES) s.res[r] = clamp(s.res[r] + D.start, 0, 100); }
    // Relations initiales : liens familiaux V3 + allié/rival (extrapolation de gameplay documentée)
    for (let a = 0; a < N; a++) {
      const ca = this.chars[a];
      for (let b = 0; b < N; b++) if (a !== b) s.rel[a * N + b] = 1;
      for (const l of ca.liens_familiaux) {
        const b = this.charIndex[l.id];
        if (b === undefined) continue;
        const v = l.type === 'partenaire' ? 7 : l.type === 'enfant' || l.type === 'parent' ? 5 : 4;
        s.rel[a * N + b] = Math.max(s.rel[a * N + b], l.certitude === 'certaine' ? v : v - 1);
      }
      if (ca.allie_naturel != null && this.charIndex[ca.allie_naturel] !== undefined) {
        const b = this.charIndex[ca.allie_naturel]; s.rel[a * N + b] = Math.max(s.rel[a * N + b], 4);
      }
      if (ca.rival_potentiel != null && this.charIndex[ca.rival_potentiel] !== undefined) {
        const b = this.charIndex[ca.rival_potentiel]; s.rel[a * N + b] = Math.min(s.rel[a * N + b], -1);
      }
    }
    // Sélection des intrigues de la partie : fondatrices + dominante + secondaires
    // Les intrigues jouées lors des dernières parties passent en fin de tirage (pénalité d'autant plus forte
    // que la partie est récente) : d'une partie à l'autre, ce ne sont pas les mêmes histoires.
    const rng = this.rng();
    const pool = C.arcs.filter((a) => !a.always && !a.locked);
    const arcPen = Game.recentArcPenalty(opts.recent, B.variety);
    const shuffled = pool.map((a) => ({ a, k: rng.int(1000) + (arcPen[a.id] || 0) })).sort((x, y) => x.k - y.k).map((x) => x.a);
    // moins d'intrigues secondaires en partie express (moins de scènes pour les mener à leur terme)
    const AS = s.len < MAX_DAYS && B.expressArcsSecondary ? B.expressArcsSecondary : B.arcsSecondary;
    const nSec = AS[0] + rng.int(AS[1] - AS[0] + 1);
    // intrigues fondatrices : toutes en partie complète ; en express, seulement expressAlwaysArcs d'entre elles
    // (tirées au sort, les plus récemment jouées en dernier), faute de scènes pour toutes les mener à terme.
    let always = C.arcs.filter((a) => a.always);
    // (expressKeep : intrigue gardée quoi qu'il arrive, ex. le générateur et sa crise de panne)
    if (s.len < MAX_DAYS && B.expressAlwaysArcs && B.expressAlwaysArcs < always.length) {
      const keep = always.filter((a) => a.expressKeep);
      const opt = always.filter((a) => !a.expressKeep).map((a) => ({ a, k: rng.int(1000) + (arcPen[a.id] || 0) })).sort((x, y) => x.k - y.k).map((x) => x.a);
      always = keep.concat(opt.slice(0, Math.max(0, B.expressAlwaysArcs - keep.length)));
    }
    s.arcsOn = always.map((a) => a.id).concat(shuffled.slice(0, nSec + 1).map((a) => a.id));
    s.dominant = shuffled[0] ? shuffled[0].id : null;
    this.saveRng(rng);
    this.causal(`Nouvelle partie : héros=${this.chars[hero].id}, seed=${seed}, intrigues=[${s.arcsOn.join(', ')}], dominante=${s.dominant}`);
    this.journal(`Jour 1. ${this.name(hero)} ouvre les yeux dans le bunker. Ça sent le renfermé et la conserve.`);
    return s;
  }

  rng() { return new Rng(this.state.rng); }
  len() { return (this.state && this.state.len) || MAX_DAYS; }
  // jour d'histoire (1..30) : identique au jour réel en partie complète, accéléré en partie express
  storyDay(d) { const day = d ?? this.state.day, L = this.len(); return L >= MAX_DAYS ? day : Math.min(MAX_DAYS, 1 + Math.floor(((day - 1) * (MAX_DAYS - 1)) / (L - 1))); }
  saveRng(r) { this.state.rng = r.s; }
  name(i) { return i >= 0 ? this.chars[i].prenom_affiche : '—'; }
  gw(i, m, f) { return i >= 0 && this.chars[i].genre === 'f' ? f : m; }
  // présent dans le bunker et visible (les secondaires : seulement « present » ou « invite »)
  present(i) {
    if (i < 0 || i >= this.N) return false;
    const c = this.state.chars[i];
    if (c.away !== 0) return false;
    return !c.st || c.st === 'present' || c.st === 'invite';
  }
  // liste des MEMBRES DE LA FAMILLE présents (rôles génériques, votes, réactions génériques…)
  presentList() { const out = []; for (const i of this.family) if (this.present(i)) out.push(i); return out; }
  // secondaires présents et visibles (animaux, monstre apprivoisé, invités)
  extrasPresent() { return this.extras.filter((i) => this.present(i)); }
  // disponibilité d'un personnage pour un rôle à identifiant (états permis par le rôle)
  availableFor(i, spec) {
    if (spec.states) { const c = this.state.chars[i]; return spec.states.includes(c.st || 'present') && (c.st === 'dehors' || c.away === 0); }
    return this.present(i);
  }
  getRel(a, b) { return this.state.rel[a * this.N + b]; }
  setRel(a, b, v) { if (a !== b && a >= 0 && b >= 0) this.state.rel[a * this.N + b] = clamp(v, -10, 10); }
  skillReady(i) {
    const c = this.state.chars[i], sk = this.chars[i].competence_speciale;
    if (sk.utilisations_max && c.uses >= sk.utilisations_max) return false;
    return c.cd <= this.state.day;
  }
  heroCat() { return this.chars[this.state.hero].competence_speciale.categorie; }

  journal(text) {
    const s = this.state; s.log.push({ d: s.day, t: text });
    if (s.log.length > MAX_LOG) s.log.shift();
  }
  causal(msg) {
    const s = this.state; s.causal.push(`J${s.day} ▸ ${msg}`);
    if (s.causal.length > MAX_CAUSAL) s.causal.shift();
  }
  sfx(id) { this.audio.push(id); }

  // ───────────────────────────── Contexte d'évaluation ─────────────────────────────
  ctx(bind = {}, deltas = null, origin = '') {
    const g = this, s = this.state, N = this.N;
    const idx = (v) => (typeof v === 'string' ? (g.charIndex[v] ?? -1) : v);
    const track = (key, d) => { if (deltas && d) deltas[key] = (deltas[key] || 0) + d; };
    const ctx = {
      ident(name) {
        if (name in bind) return bind[name];
        if (RES.includes(name)) return s.res[name];
        switch (name) {
          case 'day': return g.storyDay();
          case 'hero': return s.hero;
          case 'leader': return s.leader;
          case 'present_count': return g.presentList().length;
          case 'none': return -1;
        }
        if (name in g.charIndex) return g.charIndex[name];
        throw new Error(`Identifiant inconnu « ${name} » (${origin})`);
      },
      call(fn, a) {
        switch (fn) {
          case 'flag': return s.flags[a[0]] ? 1 : 0;
          case 'counter': return s.counters[a[0]] || 0;
          case 'arc': return s.arcs[a[0]] || 0;
          case 'arcOn': return s.arcsOn.includes(a[0]) ? 1 : 0;
          case 'dominant': return s.dominant === a[0] ? 1 : 0;
          case 'seen': return s.seen[a[0]] ? 1 : 0;
          case 'seenAgo': return s.seen[a[0]] ? s.day - s.seen[a[0]] : 999;
          case 'pending': return s.sched.some((e) => e.ev === a[0]) ? 1 : 0;
          case 'rel': { const x = idx(a[0]), y = idx(a[1]); return x < 0 || y < 0 ? 0 : g.getRel(x, y); }
          case 'stat': { const x = idx(a[0]); return x < 0 ? 0 : g.chars[x].statistiques[a[1]] ?? 0; }
          case 'hp': { const x = idx(a[0]); return x < 0 ? 0 : s.chars[x].hp; }
          case 'mood': { const x = idx(a[0]); return x < 0 ? 0 : s.chars[x].mood; }
          case 'present': { const x = idx(a[0]); return x >= 0 && g.present(x) ? 1 : 0; }
          case 'bound': return idx(a[0]) >= 0 ? 1 : 0;
          case 'tag': { const x = idx(a[0]); return x >= 0 && g.chars[x].tags.includes(a[1]) ? 1 : 0; }
          case 'is': { const x = idx(a[0]); return x >= 0 && g.chars[x].id === a[1] ? 1 : 0; }
          case 'isHero': return idx(a[0]) === s.hero ? 1 : 0;
          case 'heroIs': return g.chars[s.hero].id === a[0] ? 1 : 0;
          case 'heroSkill': return g.heroCat() === a[0] && g.skillReady(s.hero) ? 1 : 0;
          case 'skillCat': { const x = idx(a[0]); return x >= 0 && g.chars[x].competence_speciale.categorie === a[1] ? 1 : 0; }
          case 'item': return s.items[a[0]] || 0;
          case 'secret': return s.secrets[a[0]] ? 1 : 0;
          case 'status': { const x = idx(a[0]); return x >= 0 ? s.chars[x][a[1]] || 0 : 0; }
          case 'mem': return s.mem.some((m) => m.a === idx(a[0]) && m.b === idx(a[1]) && m.k === a[2]) ? 1 : 0;
          case 'relAvg': { const x = idx(a[0]); let t = 0, n = 0; for (const i of g.presentList()) if (i !== x) { t += g.getRel(i, x); n++; } return n ? Math.trunc(t / n) : 0; }
          case 'st': { const x = idx(a[0]); return x >= 0 ? s.chars[x].st || 'present' : ''; }
          case 'attr': { const x = idx(a[0]); return x >= 0 ? s.chars[x][a[1]] || 0 : 0; }
          case 'extrasCount': return g.extrasPresent().length;
          case 'min': return Math.min(...a);
          case 'max': return Math.max(...a);
          case 'abs': return Math.abs(a[0]);
          case 'char': return idx(a[0]);
          case 'chance': return keyedRoll(s.seed, s.day, origin + ':' + a[0], 100) < a[1] ? 1 : 0;
        }
        throw new Error(`Fonction inconnue « ${fn} » (${origin})`);
      },
      assign(lhs, op, v) {
        const apply = (cur) => (op === '+=' ? cur + v : op === '-=' ? cur - v : v);
        if (lhs[0] === 'id') {
          const n = lhs[1];
          if (RES.includes(n)) {
            const old = s.res[n];
            let d = apply(old) - old;
            // difficulté : pertes et gains de ressources pondérés (data/config/balance.json → difficulty)
            if (op !== '=' && d) {
              const D = g.diffCfg(), m = d < 0 ? D.lossMul ?? 1 : D.gainMul ?? 1;
              if (m !== 1) { // fractions cumulées (entiers ×100 pour rester déterministe et portable en C)
                s.frac = s.frac || {};
                const t = d * Math.round(m * 100) + (s.frac[n] || 0);
                d = Math.trunc(t / 100); s.frac[n] = t - d * 100;
              }
            }
            s.res[n] = clamp(old + d, 0, 100); track(n, s.res[n] - old); return;
          }
          if (n === 'leader') { s.leader = v; g.causal(`Nouveau chef : ${g.name(v)} (${origin})`); if (v >= 0) g.journal(`${g.name(v)} devient chef du bunker.`); return; }
          throw new Error(`Affectation impossible à « ${n} » (${origin})`);
        }
        if (lhs[0] !== 'call') throw new Error('Affectation invalide');
        const a = lhs[2].map((x) => evalExpr(x, ctx));
        switch (lhs[1]) {
          case 'rel': {
            const x = idx(a[0]), y = idx(a[1]); if (x < 0 || y < 0 || x === y) return;
            const old = g.getRel(x, y); g.setRel(x, y, apply(old));
            const d = g.getRel(x, y) - old;
            if (y === s.hero && d) track('rel:' + x, d);
            return;
          }
          case 'relm': { // mutuel
            const x = idx(a[0]), y = idx(a[1]); if (x < 0 || y < 0 || x === y) return;
            for (const [p, q] of [[x, y], [y, x]]) {
              const old = g.getRel(p, q); g.setRel(p, q, apply(old));
              if (q === s.hero) track('rel:' + p, g.getRel(p, q) - old);
            }
            return;
          }
          case 'hp': { const x = idx(a[0]); if (x < 0) return; const c = s.chars[x]; const old = c.hp; c.hp = clamp(apply(old), 0, 10); if (x === s.hero) track('hp', c.hp - old); return; }
          case 'mood': { const x = idx(a[0]); if (x < 0) return; const c = s.chars[x]; c.mood = clamp(apply(c.mood), 0, 10); return; }
          case 'counter': s.counters[a[0]] = clamp(apply(s.counters[a[0]] || 0), -999, 999); return;
          case 'arc': { const old = s.arcs[a[0]] || 0; s.arcs[a[0]] = clamp(apply(old), 0, 99); if (s.arcs[a[0]] !== old) g.causal(`Intrigue ${a[0]} : étape ${old} → ${s.arcs[a[0]]} (${origin})`); return; }
          case 'item': { const old = s.items[a[0]] || 0; s.items[a[0]] = clamp(apply(old), 0, 99); track('item:' + a[0], s.items[a[0]] - old); if (!s.items[a[0]]) delete s.items[a[0]]; return; }
          case 'status': { const x = idx(a[0]); if (x >= 0) s.chars[x][a[1]] = clamp(apply(s.chars[x][a[1]] || 0), 0, 1); return; }
          case 'attr': { const x = idx(a[0]); if (x >= 0) s.chars[x][a[1]] = clamp(apply(s.chars[x][a[1]] || 0), 0, 10); return; }
        }
        throw new Error(`Affectation impossible à ${lhs[1]}() (${origin})`);
      },
      doCall(fn, a) {
        switch (fn) {
          case 'set': if (!s.flags[a[0]]) { s.flags[a[0]] = s.day; g.causal(`Drapeau +${a[0]} (${origin})`); } return;
          case 'unset': delete s.flags[a[0]]; return;
          case 'secret': if (!s.secrets[a[0]]) { s.secrets[a[0]] = s.day; g.causal(`Secret découvert : ${a[0]} (${origin})`); track('secret', 1); const sc = g.C.secretsById[a[0]]; if (sc) g.journal(`Secret découvert : ${sc.titre}`); g.sfx('secret'); } return;
          case 'schedule': g.schedule(a[0], a[1] ?? 1, bind, origin, a[2]); return;
          case 'cancel': s.sched = s.sched.filter((e) => e.ev !== a[0]); return;
          case 'journal': g.journal(g.fmt(a[0], bind)); return;
          case 'memory': { const x = idx(a[0]), y = idx(a[1]); if (x >= 0 && y >= 0) { s.mem.push({ a: x, b: y, k: a[2], d: s.day }); if (s.mem.length > MAX_MEM) s.mem.shift(); } return; }
          case 'forget': { const x = idx(a[0]), y = idx(a[1]); s.mem = s.mem.filter((m) => !(m.a === x && m.b === y && (!a[2] || m.k === a[2]))); return; }
          case 'injure': { const x = idx(a[0]); if (x >= 0) { const c = s.chars[x]; c.blesse = 1; const old = c.hp; c.hp = clamp(c.hp - (a[1] ?? 3), 0, 10); if (x === s.hero) track('hp', c.hp - old); g.journal(`${g.name(x)} est ${g.chars[x].genre === 'f' ? 'blessée' : 'blessé'}.`); g.sfx('hurt'); } return; }
          case 'sicken': { const x = idx(a[0]); if (x >= 0) { s.chars[x].malade = 1; s.chars[x].hp = clamp(s.chars[x].hp - 1, 0, 10); } return; }
          case 'heal': { const x = idx(a[0]); if (x >= 0) { const c = s.chars[x]; c.blesse = 0; c.malade = 0; c.hp = clamp(c.hp + (a[1] ?? 3), 0, 10); } return; }
          case 'away': { const x = idx(a[0]); if (x >= 0 && x !== s.hero) { s.chars[x].away = s.day + (a[1] ?? 1); g.journal(`${g.name(x)} quitte le bunker pour un moment.`); } return; }
          case 'allMood': for (const i of g.presentList()) s.chars[i].mood = clamp(s.chars[i].mood + a[0], 0, 10); return;
          case 'relAll': { const x = idx(a[0]); if (x < 0) return; for (const i of g.presentList()) if (i !== x) { const old = g.getRel(i, x); g.setRel(i, x, old + a[1]); if (x === s.hero) track('relAll', a[1]); } return; }
          case 'unlockArc': if (!s.arcsOn.includes(a[0])) { s.arcsOn.push(a[0]); g.causal(`Intrigue débloquée : ${a[0]} (${origin})`); } return;
          case 'endGame': if (!s.forcedEnding) { s.forcedEnding = a[0]; g.causal(`Fin forcée : ${a[0]} (${origin})`); } return;
          case 'sfx': g.sfx(a[0]); return;
          case 'setSt': { const x = idx(a[0]); if (x >= 0 && g.isExtra(x)) { const old = s.chars[x].st; s.chars[x].st = a[1]; if (a[1] !== 'present' && a[1] !== 'invite') s.chars[x].away = 0; g.causal(`${g.chars[x].id} : ${old} → ${a[1]} (${origin})`); const msg = { invite: 'entre dans le bunker', present: 'fait désormais partie du bunker', parti: 'quitte le bunker', chasse: 'est chassé du bunker', hostile: 'devient une menace' }[a[1]]; if (msg) g.journal(`${g.name(x)} ${msg}.`); } return; }
          case 'skillUsed': { const h = s.hero; s.chars[h].cd = s.day + (g.chars[h].competence_speciale.cooldown_jours || 0) + 1; s.chars[h].uses++; s.stats.skills++; return; }
          case 'cooldown': { const x = idx(a[0]); if (x >= 0) s.chars[x].cd = s.day + a[1] + 1; return; }
          case 'election': g.runElection(a, bind, origin); return;
        }
        throw new Error(`Effet inconnu « ${fn} » (${origin})`);
      },
    };
    return ctx;
  }

  test(cond, bind, origin) { return !cond || !!evalExpr(cond, this.ctx(bind, null, origin)); }
  run(effects, bind, deltas, origin) { if (effects && effects.length) execStatements(effects, this.ctx(bind, deltas, origin)); }

  // Variantes de texte : une chaîne OU un tableau de formulations. Choisit la variante la moins
  // utilisée dans la partie (départage reproductible) → pas de répétition tant qu'il reste du neuf.
  variant(key, val, bind = {}) {
    if (!Array.isArray(val)) return this.fmt(val, bind);
    return this.fmt(val[this.pickVariant(key, val.length)], bind);
  }
  pickVariant(key, n) {
    const s = this.state;
    s.lines ||= {};
    const c = s.lines[key] || (s.lines[key] = new Array(n).fill(0));
    while (c.length < n) c.push(0);
    const min = Math.min(...c.slice(0, n));
    const cand = [];
    for (let i = 0; i < n; i++) if (c[i] === min) cand.push(i);
    const i = cand[keyedRoll(s.seed, s.day, 'var:' + key + ':' + min, cand.length)];
    c[i]++;
    s.stats.lines = (s.stats.lines || 0) + 1;
    return i;
  }

  // Gabarits : {role}, {role|forme masc|forme fém}, {hero}
  fmt(text, bind = {}) {
    if (!text) return '';
    const res = (r) => (r in bind ? bind[r] : r === 'hero' ? this.state.hero : r === 'leader' ? this.state.leader : this.charIndex[r]);
    if (text.includes('{echo}')) {
      const L = this.presentList();
      const who = L.length ? L[keyedRoll(this.state.seed, this.state.day, 'echo' + text.length, L.length)] : this.state.hero;
      text = text.split('{echo}').join(`« ${this.chars[who].phrase_culte} »`).split('{echo_qui}').join(this.chars[who].prenom_affiche);
    }
    // {?role:si lié|sinon}
    text = text.replace(/\{\?(\w+):([^|}]*)\|([^}]*)\}/g, (m, r, yes, no) => { const i = res(r); return i === undefined || i < 0 ? no : yes; });
    text = text.replace(/\{(\w+)\?([^}]*)\}/g, (m, r, fb) => { const i = res(r); return i === undefined || i < 0 ? fb : this.chars[i].prenom_affiche; });
    return text.replace(/\{(\w+)(?:\|([^|}]*)\|([^}]*))?\}/g, (m, r, masc, fem) => {
      let i = r in bind ? bind[r] : r === 'hero' ? this.state.hero : r === 'leader' ? this.state.leader : this.charIndex[r];
      if (i === undefined || i < 0) return masc !== undefined ? masc : 'quelqu\'un';
      if (masc !== undefined) return this.chars[i].genre === 'f' ? fem : masc;
      return this.chars[i].prenom_affiche;
    });
  }

  // ───────────────────────────── Ordonnancement ─────────────────────────────
  schedule(evId, days, bind, origin, ttl) {
    const s = this.state;
    if (!this.C.eventsById[evId]) throw new Error(`schedule : événement inconnu ${evId} (${origin})`);
    if (s.sched.some((e) => e.ev === evId)) { this.causal(`Planification ignorée (déjà prévue) : ${evId}`); return; }
    // en partie express, les délais suivent le temps accéléré de l'histoire
    if (this.len() < MAX_DAYS) days = Math.max(1, Math.round((days * (this.len() - 1)) / (MAX_DAYS - 1)));
    s.sched.push({ id: s.sid++, ev: evId, day: s.day + Math.max(1, days), bind: { ...bind }, origin, ttl: ttl ?? 3 });
    this.causal(`Planifié : ${evId} pour J${s.day + Math.max(1, days)} (cause : ${origin})`);
  }

  bindRoles(ev, pre = {}) {
    const s = this.state, bind = {};
    for (const [rn, spec] of ev.roleList) {
      if (rn in pre && pre[rn] >= 0 && (spec.states ? this.availableFor(pre[rn], spec) : this.present(pre[rn])) && (spec.allowHero || pre[rn] !== s.hero || spec.hero)) { bind[rn] = pre[rn]; continue; }
      if (spec.hero) { bind[rn] = s.hero; continue; }
      const taken = new Set(Object.values(bind));
      let cands = [];
      const ids = spec.id ? [spec.id] : spec.any || null;
      if (ids) {
        for (const id of ids) {
          const i = this.charIndex[id];
          if (i !== undefined && this.availableFor(i, spec) && !taken.has(i) && (spec.allowHero || i !== s.hero) && (!spec.condC || this.test(spec.condC, { ...bind, x: i }, ev.id + '.' + rn))) { cands.push(i); if (!spec.any) break; }
        }
        // liste « any » : ordre de priorité, sauf si la scène demande un tirage (pick)
        if (spec.any && !spec.pick && cands.length) cands = [cands[0]];
      } else {
        for (const i of this.presentList()) {
          if (taken.has(i) || (!spec.allowHero && i === s.hero)) continue;
          if (spec.condC && !this.test(spec.condC, { ...bind, x: i }, ev.id + '.' + rn)) continue;
          cands.push(i);
        }
      }
      if (!cands.length) { if (spec.optional) { bind[rn] = -1; continue; } return null; }
      // distribution de la partie : un rôle tiré au sort parmi une liste « any » garde son titulaire
      // d'une scène à l'autre (le vendeur du marché noir reste le même toute la partie)
      if (spec.any && spec.pick) {
        const c = s.cast[rn];
        if (c !== undefined && cands.includes(c)) { bind[rn] = c; continue; }
        bind[rn] = this.pick(cands, spec.pick, ev.id + '.' + rn, bind);
        continue;
      }
      bind[rn] = this.pick(cands, spec.pick, ev.id + '.' + rn, bind);
    }
    return bind;
  }

  pick(cands, how = 'random', key, bind) {
    if (cands.length === 1) return cands[0];
    const s = this.state;
    const score = (i) => {
      if (!how || how === 'random') return 0;
      const [kind, arg] = how.split(':');
      if (kind === 'max') return this.chars[i].statistiques[arg] ?? 0;
      if (kind === 'min') return -(this.chars[i].statistiques[arg] ?? 0);
      if (kind === 'maxrel') return this.getRel(i, arg ? bind[arg] ?? s.hero : s.hero);
      if (kind === 'minrel') return -this.getRel(i, arg ? bind[arg] ?? s.hero : s.hero);
      if (kind === 'lowmood') return -s.chars[i].mood;
      return 0;
    };
    // Égalités départagées de façon reproductible (clé + seed + jour)
    let best = null, bs = -Infinity, bt = -1;
    for (const i of cands) {
      const sc = score(i), tie = keyedRoll(s.seed, s.day, key + ':' + i, 1 << 30);
      if (sc > bs || (sc === bs && tie > bt)) { best = i; bs = sc; bt = tie; }
    }
    return best;
  }

  eligible(ev, pre = {}, ignoreArc = false) {
    const s = this.state;
    if (ev.once && s.seen[ev.id]) return null;
    if (ev.cooldown && s.seen[ev.id] && s.day - s.seen[ev.id] < ev.cooldown) return null;
    const sd = this.storyDay();
    if (ev.dayMin && sd < ev.dayMin) return null;
    if (ev.dayMax && sd > ev.dayMax) return null;
    if (!ignoreArc && ev.arc && !s.arcsOn.includes(ev.arc)) return null;
    const bind = this.bindRoles(ev, pre);
    if (!bind) return null;
    if (!this.test(ev.condC, bind, ev.id)) return null;
    return bind;
  }

  buildQueue() {
    const s = this.state, C = this.C, B = C.balance;
    const q = [];
    // 1) conséquences planifiées échues
    const due = s.sched.filter((e) => e.day <= s.day).sort((a, b) => (C.eventsById[b.ev].prio - C.eventsById[a.ev].prio) || a.id - b.id);
    for (const e of due) {
      if (q.length >= B.maxEventsPerDay) break;
      const ev = C.eventsById[e.ev];
      const bind = this.eligible(ev, e.bind, true);
      if (bind) {
        q.push({ ev: ev.id, bind, sid: e.id, origin: e.origin, tried: [] });
        s.sched = s.sched.filter((x) => x.id !== e.id);
      } else if (s.day - e.day >= e.ttl) {
        s.sched = s.sched.filter((x) => x.id !== e.id);
        this.causal(`Conséquence expirée : ${e.ev} (conditions jamais réunies)`);
        if (ev.expireC) this.run(ev.expireC, e.bind, null, ev.id + '.expire');
      }
    }
    // 2) crises (priorité ≥ 3)
    if (q.length < B.maxEventsPerDay) {
      const crises = C.events.filter((ev) => ev.prio >= 3 && !ev.scheduledOnly && !q.some((x) => x.ev === ev.id));
      for (const ev of crises) {
        if (q.length >= (q.length ? B.maxEventsPerDay : 1)) break;
        const bind = this.eligible(ev);
        if (bind) { q.push({ ev: ev.id, bind, origin: 'crise', tried: [] }); break; }
      }
    }
    // 3) un événement principal pondéré si rien d'autre
    if (!q.length) {
      const rng = this.rng();
      const cands = [];
      for (const ev of C.events) {
        if (ev.prio >= 3 || ev.scheduledOnly || ev.fallback) continue;
        const bind = this.eligible(ev);
        if (!bind) continue;
        cands.push({ ev, bind, w: this.drawWeight(ev, true) });
      }
      if (cands.length) {
        let tot = cands.reduce((a, c) => a + c.w, 0), r = rng.int(tot);
        let chosen = cands[0];
        for (const c of cands) { if (r < c.w) { chosen = c; break; } r -= c.w; }
        q.push({ ev: chosen.ev.id, bind: chosen.bind, origin: 'tirage', tried: [] });
      } else {
        const fb = C.events.filter((ev) => ev.fallback).map((ev) => [ev, this.eligible(ev, {}, true)]).filter((x) => x[1]);
        if (fb.length) { const [ev, bind] = fb[rng.int(fb.length)]; q.push({ ev: ev.id, bind, origin: 'secours', tried: [] }); }
      }
      this.saveRng(rng);
    }
    // 4) événement secondaire occasionnel (rythme : 1 à 2 scènes par jour)
    if (q.length === 1 && this.storyDay() >= (B.secondaryDayMin || 3) && q.length < B.maxEventsPerDay) {
      const rng = this.rng();
      if (rng.chance(this.len() < MAX_DAYS ? (B.expressSecondary || 90) : (B.secondaryChance || 0))) {
        const cands = [];
        for (const ev of C.events) {
          if (ev.prio >= 3 || ev.scheduledOnly || ev.fallback || ev.id === q[0].ev) continue;
          if (ev.arc && ev.arc === C.eventsById[q[0].ev].arc) continue;
          const bind = this.eligible(ev);
          if (bind) cands.push({ ev, bind, w: this.drawWeight(ev, false) });
        }
        if (cands.length) {
          let r = rng.int(cands.reduce((a, c) => a + c.w, 0)), ch = cands[0];
          for (const c of cands) { if (r < c.w) { ch = c; break; } r -= c.w; }
          q.push({ ev: ch.ev.id, bind: ch.bind, origin: 'secondaire', tried: [] });
        }
      }
      this.saveRng(rng);
    }
    s.queue = q;
  }

  // ───────────────────────────── Boucle d'une journée ─────────────────────────────
  startDay() {
    const s = this.state, B = this.C.balance;
    if (s.phase !== 'day_start') throw new Error('startDay hors phase');
    const deltas = {};
    const notes = [];
    // Retours d'absence
    for (let i = 0; i < this.N; i++) {
      const c = s.chars[i];
      if (c.away && c.away <= s.day) { c.away = 0; notes.push(`${this.name(i)} est de retour.`); }
    }
    // Entretien quotidien
    if (s.day > 1) {
      const ctx = this.ctx({}, deltas, 'entretien');
      const up = { ...B.upkeep };
      if (this.len() < MAX_DAYS) { const f = B.expressUpkeep || 1.5; for (const k in up) up[k] = Math.round(up[k] * f); }
      if (s.flags.ordinateur_actif) { up.food += 2; up.water += 2; up.morale -= 3; s.counters.ordinateur = (s.counters.ordinateur || 0) + 1; }
      if (s.flags.rationnement_elec) up.energy += 2;
      if (s.flags.potager) up.water -= 2;
      for (const r of RES) ctx.assign(['id', r], '+=', up[r]);
      if (s.res.food < 20 || s.res.water < 20) { ctx.assign(['id', 'morale'], '-=', 4); notes.push('La faim et la soif pèsent sur le moral.'); }
      if (s.res.energy < 15) { ctx.assign(['id', 'security'], '-=', 3); notes.push('Sans lumière, la porte est mal surveillée.'); }
      // Pénuries
      s.counters.faim_jours = s.res.food === 0 ? (s.counters.faim_jours || 0) + 1 : 0;
      s.counters.soif_jours = s.res.water === 0 ? (s.counters.soif_jours || 0) + 1 : 0;
      // Usure de l'enfermement : perte de moral supplémentaire passé certains jours d'histoire
      if (B.mutiny && B.mutiny.fatigue) { let f = 0; for (const [d, v] of B.mutiny.fatigue) if (this.storyDay() >= d) f = v; if (f) ctx.assign(['id', 'morale'], '-=', f); }
      // Grogne : jours consécutifs avec un moral au plancher (fin « mutinerie »)
      s.counters.moral_bas_jours = s.res.morale <= ((B.mutiny && B.mutiny.morale) ?? 0) ? (s.counters.moral_bas_jours || 0) + 1 : 0;
      for (const i of this.presentList()) {
        const c = s.chars[i];
        if (s.res.food === 0) { c.hp = clamp(c.hp - 1, 0, 10); c.mood = clamp(c.mood - 1, 0, 10); }
        if (s.res.water === 0) c.hp = clamp(c.hp - 2, 0, 10);
        if (c.malade && keyedRoll(s.seed, s.day, 'malade' + i, 100) < 40) { c.malade = 0; }
        // L'humeur suit doucement le moral collectif
        const target = Math.trunc(s.res.morale / 10);
        if (c.mood < target - 1) c.mood++; else if (c.mood > target + 2) c.mood--;
        if (c.hp === 0 && i !== s.hero) { c.away = s.day + 3; c.hp = 4; c.blesse = 0; notes.push(`${this.name(i)}, ${this.gw(i, 'épuisé', 'épuisée')}, est ${this.gw(i, 'mis', 'mise')} au repos forcé (3 jours).`); this.causal(`${this.chars[i].id} au repos forcé (santé 0)`); }
        else if (c.hp < 10 && !c.blesse && !c.malade && s.res.food > 0 && s.res.water > 0) c.hp++;
      }
    }
    // Secondaires : invités qui consomment, animaux qui ont faim et se fatiguent
    if (s.day > 1) {
      const ctx = this.ctx({}, deltas, 'secondaires');
      for (const i of this.extras) {
        const c = s.chars[i], k = this.chars[i].kind;
        if (c.st === 'invite' && c.away === 0 && keyedRoll(s.seed, s.day, 'invite' + i, 2)) { ctx.assign(['id', (s.day & 1) ? 'food' : 'water'], '-=', 1); }
        if (k === 'animal' && this.present(i)) {
          c.faim = clamp((c.faim || 0) + keyedRoll(s.seed, s.day, "faim" + i, 2), 0, 10);
          c.fatigue = clamp((c.fatigue || 0) + (keyedRoll(s.seed, s.day, 'fat' + i, 2)), 0, 10);
          if (c.faim >= 8) c.mood = clamp(c.mood - 1, 0, 10);
          if (c.fatigue >= 8) { c.fatigue = 3; notes.push(`${this.name(i)} a dormi toute la journée dans le meilleur fauteuil.`); }
        }
      }
    }
    // Comportements automatiques des PNJ (conditionnels, non aléatoires)
    const inits = this.runInitiatives(deltas);
    // Planifications en cours visibles (promesses, réparations…)
    s.queue = []; s.cur = null; s.freeDone = false; s.lastResult = null;
    this.buildQueue();
    const crises = [];
    for (const r of RES) if (s.res[r] <= B.crisis[r]) crises.push(r);
    s.phase = s.queue.length ? 'event' : 'free';
    if (s.queue.length) this.openEvent();
    return { day: s.day, deltas, notes, initiatives: inits, crises };
  }

  runInitiatives(deltas) {
    const s = this.state, out = [];
    let n = 0;
    const list = this.C.initiatives
      .map((it) => ({ it, w: it.prio * 1000 - 400 * ((s.lines && s.lines['I:' + it.key]) || []).reduce((x, y) => x + y, 0) + keyedRoll(s.seed, s.day, 'init:' + it.key, 1000) }))
      .sort((a, b) => b.w - a.w);
    for (const { it } of list) {
      if (n >= this.C.balance.maxInitiatives) break;
      const who = this.charIndex[it.who];
      if (who === undefined || who === s.hero || !(it.states ? this.availableFor(who, it) : this.present(who))) continue;
      if (s.initCd[it.key] && s.day - s.initCd[it.key] < it.cooldown) continue;
      const bind = { x: who };
      if (!this.test(it.condC, bind, 'init:' + it.key)) continue;
      const d = {};
      this.run(it.effectsC, bind, d, 'init:' + it.key);
      for (const k in d) deltas[k] = (deltas[k] || 0) + d[k];
      s.initCd[it.key] = s.day;
      out.push({ who: it.anonymous ? -1 : who, text: this.variant('I:' + it.key, it.text, bind), expr: it.expr || 'neutre', anonymous: !!it.anonymous });
      this.causal(`Initiative de ${it.who} : ${it.key}`);
      n++;
    }
    return out;
  }

  openEvent() {
    const s = this.state;
    const inst = s.queue[0];
    const ev = this.C.eventsById[inst.ev];
    s.cur = inst;
    // pages à variantes : choix figé à l'ouverture (stable pendant l'affichage et après rechargement)
    if (!inst.vi) inst.vi = ev.text.map((t, k) => (Array.isArray(t) ? this.pickVariant('EV:' + ev.id + ':' + k, t.length) : 0));
    if (!s.seen[ev.id]) s.stats.events++;
    s.seen[ev.id] = s.day;
    s.lastArc = ev.arc || s.lastArc;
    if (ev.arc) s.arcLast[ev.arc] = this.storyDay();
    this.causal(`Événement : ${ev.id} [${inst.origin || 'tirage'}] rôles={${Object.entries(inst.bind).map(([k, v]) => k + ':' + (v >= 0 ? this.chars[v].id : '-')).join(', ')}}`);
    if (ev.sfx) this.sfx(ev.sfx);
  }

  currentEvent() {
    const s = this.state;
    if (s.phase !== 'event' || !s.cur) return null;
    const ev = this.C.eventsById[s.cur.ev];
    const bind = s.cur.bind;
    const choices = ev.choices.map((ch, i) => {
      if (ch.condC && !this.test(ch.condC, bind, ev.id + '#' + i + '.cond')) return null;
      if (ch.skill && !(ch.skill.includes(this.heroCat()))) return null;
      let enabled = true, reason = '';
      if (ch.skill && !this.skillReady(s.hero)) { enabled = false; reason = 'Compétence en recharge'; }
      if (ch.reqC && !this.test(ch.reqC, bind, ev.id + '#' + i + '.req')) { enabled = false; reason = ch.reqText || 'Impossible'; }
      if (s.cur.tried.includes(i)) { enabled = false; reason = 'Déjà tenté'; }
      const label = (ch.skill ? '★ ' : '') + this.fmt(ch.label, bind);
      const chance = ch.check ? this.checkChance(ch.check, bind) : null;
      return { i, label, enabled, reason, skill: !!ch.skill, chance };
    }).filter(Boolean);
    const speaker = ev.speaker ? bind[ev.speaker] ?? -1 : -1;
    return {
      id: ev.id, title: this.fmt(ev.title, bind), bg: ev.bg, speaker, expr: ev.expr || 'neutre',
      pages: ev.text.map((t, k) => this.fmt(Array.isArray(t) ? t[(s.cur.vi && s.cur.vi[k]) || 0] : t, bind)), choices, cat: ev.cat, arc: ev.arc,
      extra: s.queue.length > 1, bind,
    };
  }

  diffCfg() {
    const B = this.C.balance;
    return (B.difficulty && B.difficulty[this.state.diff]) || {};
  }

  checkChance(chk, bind) {
    const who = chk.who === 'hero' || !chk.who ? this.state.hero : bind[chk.who];
    if (who === undefined || who < 0) return 50;
    const st = this.chars[who].statistiques;
    const val = st[chk.stat] ?? 5;
    let p = 50 + (val - chk.dc - (this.diffCfg().dc || 0)) * 10 + (st.chance - 5) * 2 + (chk.bonus || 0);
    if (this.state.chars[who].blesse && chk.stat === 'physique') p -= 15;
    return clamp(p, 5, 95);
  }

  choose(i) {
    const s = this.state;
    if (s.phase !== 'event' || !s.cur) throw new Error('choose hors phase');
    const ev = this.C.eventsById[s.cur.ev];
    const view = this.currentEvent();
    const vc = view.choices.find((c) => c.i === i);
    if (!vc || !vc.enabled) throw new Error(`Choix ${i} indisponible pour ${ev.id}`);
    const ch = ev.choices[i];
    // Plan B (Clément) : instantané avant application
    const planBAvail = this.heroCat() === 'plan' && this.skillReady(s.hero) && view.choices.filter((c) => c.enabled).length > 1;
    const snap = planBAvail ? JSON.stringify({ ...s, planB: null }) : null;
    const bind = s.cur.bind;
    // la scène est jouée : ses rôles tirés au sort entrent dans la distribution de la partie
    for (const [rn, spec] of ev.roleList) if (spec.any && spec.pick && s.cast[rn] === undefined && bind[rn] >= 0) s.cast[rn] = bind[rn];
    const deltas = {};
    const origin = `${ev.id}#${i}@J${s.day}`;
    let text = this.variant('CH:' + ev.id + ':' + i, ch.text, bind), expr = ch.expr || 'neutre', speaker = ch.speaker ? bind[ch.speaker] ?? -1 : view.speaker;
    let outcome = null;
    if (ch.skill) this.ctx(bind, deltas, origin).doCall('skillUsed', []);
    this.run(ch.effectsC, bind, deltas, origin);
    if (ch.check) {
      const p = this.checkChance(ch.check, bind);
      const ok = keyedRoll(s.seed, s.day, origin + ':check', 100) < p;
      outcome = { ok, p };
      s.stats[ok ? 'checksOk' : 'checksKo']++;
      const br = ok ? ch.success : ch.fail;
      if (br) {
        this.run(br.effectsC, bind, deltas, origin + (ok ? ':ok' : ':ko'));
        if (br.text) text = (text ? text + ' ' : '') + this.variant('BR:' + ev.id + ':' + i + (ok ? 'ok' : 'ko'), br.text, bind);
        if (br.expr) expr = br.expr;
        if (br.speaker) speaker = bind[br.speaker] ?? speaker;
      }
      this.sfx(ok ? 'success' : 'fail');
    } else this.sfx('confirm');
    s.stats.choices++;
    s.history.push({ d: s.day, ev: ev.id, c: i, o: s.cur.origin || 'tirage' });
    if (s.history.length > 60) s.history.shift();
    this.journal(`J${s.day} · ${this.fmt(ev.title, bind)} → ${this.fmt(ch.label, bind)}`);
    const reactions = this.runReactions(ev, ch, bind, deltas, origin, [speaker, view.speaker]);
    s.queue.shift();
    s.lastResult = { ev: ev.id, choice: i, text, expr, speaker, deltas, reactions, outcome, planB: !!snap };
    s.planB = snap ? { snap, choice: i } : null;
    s.phase = 'result';
    return s.lastResult;
  }

  canPlanB() { return !!(this.state.phase === 'result' && this.state.planB); }
  planB() {
    if (!this.canPlanB()) throw new Error('Plan B indisponible');
    const { snap, choice } = this.state.planB;
    const restored = JSON.parse(snap);
    this.state = restored;
    const s = this.state;
    s.cur.tried.push(choice);
    s.chars[s.hero].uses++;
    s.stats.skills++;
    s.flags.plan_b_utilise = s.day;
    this.causal(`PLAN B : le choix ${choice} est annulé`);
    this.journal(`J${s.day} · « Attends, j'ai une meilleure idée. » ${this.name(s.hero)} change d'avis.`);
    this.sfx('planb');
  }

  runReactions(ev, ch, bind, deltas, origin, exclude) {
    const s = this.state;
    const tags = new Set([...(ev.tags || []), ...(ch.tags || [])]);
    const used = new Set(exclude.filter((x) => x >= 0));
    used.add(s.hero);
    const cands = [];
    s.reacDay ||= {}; s.lines ||= {};
    for (const r of this.C.reactions) {
      if (!r.on.some((t) => tags.has(t))) continue;
      // délai avant qu'une même réaction revienne (anti-répétition)
      if (s.reacDay[r.key] && s.day - s.reacDay[r.key] < (r.cooldown ?? 2)) continue;
      const worn = (s.lines['R:' + r.key] || []).reduce((x, y) => x + y, 0);
      const size = Array.isArray(r.line) ? r.line.length : 1;
      const whoList = r.who ? [this.charIndex[r.who]] : this.presentList();
      const elig = [];
      for (const who of whoList) {
        if (who === undefined || used.has(who) || !this.present(who)) continue;
        const b = { ...bind, x: who };
        if (!this.test(r.condC, b, 'reac:' + r.key)) continue;
        elig.push({ who, b });
      }
      if (!elig.length) continue;
      // réaction générique : un seul locuteur, tiré de façon reproductible parmi les éligibles
      const pickd = r.who ? elig : [elig[keyedRoll(s.seed, s.day, origin + r.key, elig.length)]];
      for (const e of pickd) cands.push({ r, who: e.who, b: e.b, w: r.prio * 1000 - Math.floor((worn * 600) / size) + keyedRoll(s.seed, s.day, origin + r.key + e.who, 1000) });
    }
    cands.sort((a, b) => b.w - a.w);
    const out = [];
    for (const c of cands) {
      if (out.length >= this.C.balance.maxReactions) break;
      if (used.has(c.who)) continue;
      used.add(c.who);
      this.run(c.r.effectsC, c.b, deltas, 'reac:' + c.r.key);
      s.reacDay[c.r.key] = s.day;
      out.push({ who: c.who, text: this.variant('R:' + c.r.key, c.r.line, c.b), expr: c.r.expr || 'neutre' });
    }
    return out;
  }

  continueAfterResult() {
    const s = this.state;
    if (s.phase !== 'result') throw new Error('continue hors phase');
    s.planB = null;
    if (s.forcedEnding) { this.finish(); return; }
    // cascade bornée : une conséquence peut ajouter un événement immédiat (schedule 0 interdit, donc ≥ J+1)
    // la scène précédente a pu changer la situation (monstre chassé, visiteur parti…) : on revalide la suivante
    while (s.queue.length) {
      const inst = s.queue[0], ev = this.C.eventsById[inst.ev];
      const bind = this.eligible(ev, inst.bind, true);
      if (bind) { inst.bind = bind; break; }
      this.causal(`Scène annulée : ${ev.id} (la situation a changé)`);
      s.queue.shift();
    }
    if (s.queue.length) { s.phase = 'event'; this.openEvent(); }
    else s.phase = 'free';
  }

  // ───────────────────────────── Actions libres ─────────────────────────────
  freeActions() {
    const s = this.state;
    return FREE_ACTIONS.map((a) => {
      const st = a.available(this);
      return { id: a.id, label: typeof a.label === 'function' ? a.label(this) : a.label, enabled: st === true, reason: st === true ? '' : st, target: a.target || null, help: a.help };
    });
  }
  freeTargets(actionId) {
    const a = FREE_ACTIONS.find((x) => x.id === actionId);
    return a && a.targets ? a.targets(this) : [];
  }
  doFree(actionId, target = -1) {
    const s = this.state;
    if (s.phase !== 'free' || s.freeDone) throw new Error('Action libre indisponible');
    const a = FREE_ACTIONS.find((x) => x.id === actionId);
    if (!a || a.available(this) !== true) throw new Error('Action indisponible : ' + actionId);
    const deltas = {};
    const res = a.run(this, target, deltas);
    s.freeDone = true;
    s.stats.actions++;
    s.lastResult = { free: actionId, text: res.text, expr: res.expr || 'neutre', speaker: res.speaker ?? s.hero, deltas, reactions: res.reactions || [] };
    s.phase = 'free_result';
    this.sfx(res.sfx || 'confirm');
    return s.lastResult;
  }
  useSkill(target = -1, deltas = {}) {
    const s = this.state;
    const cat = this.heroCat();
    const sk = SKILLS[cat];
    const res = sk.run(this, s.hero, target, deltas);
    this.ctx({}, deltas, 'skill').doCall('skillUsed', []);
    this.causal(`Compétence ${cat} utilisée par ${this.chars[s.hero].id}${target >= 0 ? ' sur ' + this.chars[target].id : ''}`);
    return res;
  }

  // Réplique contextuelle quand on parle à quelqu'un (conditions : relation, humeur, intrigues…)
  talkLine(t) {
    const s = this.state, bind = { x: t };
    s.lines ||= {};
    let best = null, bw = -Infinity;
    for (const r of this.C.talk) {
      if (r.who && this.charIndex[r.who] !== t) continue;
      if (!this.test(r.condC, bind, 'talk:' + r.key)) continue;
      if (r.once && s.flags['talk_' + r.key]) continue;
      const worn = (s.lines['T:' + r.key] || []).reduce((a, b) => a + b, 0);
      const size = Array.isArray(r.text) ? r.text.length : 1;
      const w = r.prio * 1000 + (r.who ? 500 : 0) - Math.floor((worn * 900) / size) + keyedRoll(s.seed, s.day, 'talk' + r.key + t, 500);
      if (w > bw) { bw = w; best = r; }
    }
    if (!best) return { text: `${this.name(t)} hausse les épaules.`, expr: 'neutre' };
    if (best.once) s.flags['talk_' + best.key] = s.day;
    this.run(best.effectsC, bind, null, 'talk:' + best.key);
    return { text: this.variant('T:' + best.key, best.text, bind), expr: best.expr || 'neutre' };
  }

  // ───────────────────────────── Fin de journée & fins ─────────────────────────────
  endDay() {
    const s = this.state;
    if (!['free', 'free_result'].includes(s.phase)) throw new Error('endDay hors phase');
    if (this.checkEnding(false)) return s.ending;
    if (s.day >= this.len()) { this.checkEnding(true); return s.ending; }
    s.day++;
    s.phase = 'day_start';
    s.lastResult = null;
    return null;
  }

  checkEnding(final) {
    const s = this.state;
    let found = null;
    if (s.forcedEnding) found = this.C.endingsById[s.forcedEnding];
    if (!found) {
      for (const e of this.C.endings) {
        if (!final && !e.early) continue;
        if (this.test(e.condC, {}, 'fin:' + e.id)) { found = e; break; }
      }
    }
    if (!found) return false;
    s.forcedEnding = found.id;
    this.finish();
    return true;
  }

  finish() {
    const s = this.state;
    const e = this.C.endingsById[s.forcedEnding] || this.C.endingsById.survivants;
    // statistiques d'épilogue
    let best = -1, bv = -99, worst = -1, wv = 99;
    for (const i of this.family) {
      if (i === s.hero) continue;
      const v = this.getRel(i, s.hero);
      if (v > bv) { bv = v; best = i; }
      if (v < wv) { wv = v; worst = i; }
    }
    const pages = e.text.map((t) => this.fmt(t, { ami: best, rival: worst }));
    // variantes d'épilogue (chef, rancunes, secrets, chat…) — jusqu'à 3, par priorité
    const eb = { ami: best, rival: worst };
    const epi = [];
    for (const ep of this.C.epilogues || []) {
      if (epi.length >= 3) break;
      if (ep.key === 'secrets_nombreux' && epi.length >= 2) continue;
      if (this.test(ep.condC, eb, 'epi:' + ep.key)) epi.push(this.variant('E:' + ep.key, ep.text, eb));
    }
    if (epi.length) pages.push(epi.join(' '));
    s.ending = {
      id: e.id, title: e.title, defeat: !!e.defeat, pages,
      reason: this.fmt(e.reason || '', { ami: best, rival: worst }),
      stats: {
        day: s.day, choices: s.stats.choices, skills: s.stats.skills, events: s.stats.events,
        secrets: Object.keys(s.secrets).length, leader: s.leader, best, bestV: bv, worst, worstV: wv, res: { ...s.res },
      },
    };
    s.phase = 'ended';
    this.causal(`FIN : ${e.id}`);
    this.journal(`FIN — ${e.title}`);
    this.sfx(e.defeat ? 'defeat' : 'victory');
  }

  // ───────────────────────────── Élection (vote lié aux relations) ─────────────────────────────
  runElection(args, bind, origin) {
    const s = this.state;
    const cands = args.map((x) => (typeof x === 'string' ? this.charIndex[x] : x)).filter((x) => x !== undefined && x >= 0 && this.present(x));
    if (!cands.length) return;
    const votes = new Map(cands.map((c) => [c, 0]));
    const detail = [];
    for (const v of this.presentList()) {
      let bestC = cands[0], bs = -999;
      for (const c of cands) {
        let sc = v === c ? 6 : this.getRel(v, c) * 2 + this.chars[c].statistiques.social;
        if (s.mem.some((m) => m.a === v && m.b === c && (m.k === 'accusation' || m.k === 'trahison'))) sc -= 8;
        if (c === s.hero && s.counters.campagne) sc += s.counters.campagne;
        if (sc > bs) { bs = sc; bestC = c; }
      }
      votes.set(bestC, votes.get(bestC) + 1);
      detail.push(`${this.chars[v].id}→${this.chars[bestC].id}`);
    }
    let win = cands[0];
    for (const c of cands) if (votes.get(c) > votes.get(win)) win = c;
    s.leader = win;
    s.counters.votes_gagnant = votes.get(win);
    s.counters.votes_total = this.presentList().length;
    this.causal(`Élection : ${[...votes].map(([c, n]) => this.chars[c].id + '=' + n).join(' ')} → ${this.chars[win].id} [${detail.join(' ')}] (${origin})`);
    this.journal(`Élection : ${this.name(win)} l'emporte avec ${votes.get(win)} voix.`);
  }

  // ───────────────────────────── Outils développeur ─────────────────────────────
  devForceEvent(id) {
    const s = this.state, ev = this.C.eventsById[id];
    if (!ev) throw new Error('Événement inconnu : ' + id);
    const bind = this.bindRoles(ev, {});
    if (!bind) throw new Error('Rôles impossibles à affecter pour ' + id + ' (personnages absents ?)');
    s.queue = [{ ev: id, bind, origin: 'dev', tried: [] }];
    s.phase = 'event';
    this.openEvent();
    this.causal('DEV : scène forcée ' + id);
  }

  // ───────────────────────────── Sauvegarde ─────────────────────────────
  save() {
    const s = { ...this.state, planB: null };
    return JSON.stringify({ v: SAVE_VERSION, contentHash: this.C.hash, cast: this.castSig(), state: s });
  }
  castSig() { return fnv1a(this.chars.map((c) => c.id).join(',')); }
  load(str) {
    const o = JSON.parse(str);
    if (o.v !== SAVE_VERSION) throw new Error(`Sauvegarde incompatible (v${o.v}, attendu v${SAVE_VERSION})`);
    // l'état référence les personnages par indice : une sauvegarde faite avec une autre distribution est inutilisable
    if (o.cast !== this.castSig()) throw new Error("Sauvegarde d'une ancienne version du jeu");
    this.state = o.state;
    this.state.cast = this.state.cast || {};
    this.state.arcLast = this.state.arcLast || {};
    this.state.recent = this.state.recent || {};
    if (this.state.phase === 'event' && this.state.cur && !this.C.eventsById[this.state.cur.ev]) throw new Error('Sauvegarde : événement introuvable');
    return this.state;
  }
}

export { fnv1a };
