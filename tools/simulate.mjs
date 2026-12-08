// Simulation accélérée de centaines de parties SANS rendu : erreurs, fins, diversité, équilibrage.
// Usage : node tools/simulate.mjs [parties=400] [stratégie=mix]   (stratégies : random | prudent | mix)
import { Game, RES } from '../core/engine.js';
import { compileContent } from '../core/content.js';
import { loadRawContent } from './build_content.mjs';
import { keyedRoll } from '../core/rng.js';

export function playGame(C, heroId, seed, strategy = 'random', opts = {}) {
  const g = new Game(C);
  g.newGame(heroId, seed, { len: opts.len, difficulty: opts.difficulty, recent: opts.recent });
  g.lineLog = []; // répliques affichées (réactions, comportements auto, conversations)
  const s = () => g.state;
  let guard = 0;
  const pickIdx = (n, key) => keyedRoll(seed ^ 0xabcdef, s().day, key, n);
  while (s().phase !== 'ended' && guard++ < 2000) {
    const ph = s().phase;
    if (ph === 'day_start') { const b = g.startDay(); for (const it of b.initiatives) g.lineLog.push(it.text); }
    else if (ph === 'event') {
      const v = g.currentEvent();
      const en = v.choices.filter((c) => c.enabled);
      if (!en.length) throw new Error(`Aucun choix possible : ${v.id} (J${s().day})`);
      let c;
      if (strategy === 'prudent' || (strategy === 'mix' && seed % 2)) {
        // préfère compétences, puis tests à forte chance, sinon premier choix
        c = en.find((x) => x.skill) || en.filter((x) => x.chance !== null).sort((a, b) => b.chance - a.chance)[0] || en[pickIdx(en.length, v.id)];
      } else c = en[pickIdx(en.length, v.id)];
      const res = g.choose(c.i);
      for (const r of res.reactions) g.lineLog.push(r.text);
      if (opts.onChoice) opts.onChoice(g, v, c);
    } else if (ph === 'result') {
      if (g.canPlanB() && pickIdx(4, 'pb') === 0) g.planB(); else g.continueAfterResult();
    } else if (ph === 'free') {
      const acts = g.freeActions().filter((a) => a.enabled);
      let a;
      const r = s().res;
      const low = RES.filter((k) => k !== 'morale').reduce((x, y) => (r[y] < r[x] ? y : x), 'food');
      if (strategy !== 'random') {
        a = acts.find((x) => x.id === 'competence')
          || (r.energy < 35 && acts.find((x) => x.id === 'reparer'))
          || (r.security < 35 && acts.find((x) => x.id === 'garde'))
          || (r.morale < 35 && acts.find((x) => x.id === 'distribuer'))
          || (r[low] > 35 && pickIdx(3, 'talk') > 0 && acts.find((x) => x.id === 'parler'))
          || acts.find((x) => x.id === (low === 'energy' ? 'reparer' : low === 'security' ? 'garde' : 'fouiller'))
          || acts[0];
      } else a = acts[pickIdx(acts.length, 'free')];
      if (a) {
        const targets = g.freeTargets(a.id);
        const needs = a.target || (a.id === 'competence' && targets.length);
        const fr = g.doFree(a.id, needs ? targets[pickIdx(targets.length, 'tgt')] ?? -1 : -1);
        if (a.id === 'parler') g.lineLog.push(fr.text);
      } else { s().phase = 'free_result'; }
    } else if (ph === 'free_result') g.endDay();
    if (opts.everyStep) opts.everyStep(g);
  }
  if (guard >= 2000) throw new Error('Boucle infinie détectée');
  return g;
}

// Similarité de Jaccard entre deux ensembles (1 = identiques, 0 = disjoints)
const jaccard = (a, b) => { let i = 0; for (const x of a) if (b.has(x)) i++; const u = a.size + b.size - i; return u ? i / u : 0; };

// opts.memory (défaut true) : les parties s'enchaînent comme pour un même joueur, avec la mémoire des
// parties récentes (Game.recentSummary), exactement comme la version web (meta.recent).
export function simulate(n = 400, strategy = 'mix', len, opts = {}) {
  const memory = opts.memory !== false;
  const raw = loadRawContent();
  const C = compileContent(raw);
  const heroes = C.characters.filter((c) => !c.kind).map((c) => c.id);
  const endings = {}, evSeen = {}, errors = [], days = [], secrets = {}, arcsOn = {}, arcsDone = {};
  let chkOk = 0, chkKo = 0, minRes = 0, repeats = 0, totalEvents = 0, choices = 0, defeats = 0, linesTot = 0, linesUniq = 0, worstDup = 0;
  let history = [], prevEv = null, prevArcs = null, simEv = 0, simArcs = 0, simN = 0, prevEnd = null, sameEnd = 0;
  for (let k = 0; k < n; k++) {
    const hero = heroes[k % heroes.length];
    const seed = (k * 2654435761) >>> 0;
    try {
      const g = playGame(C, hero, seed, strategy, { len, recent: memory ? Game.recentFrom(history) : undefined,
        everyStep(g) {
          const s = g.state;
          for (const r of RES) if (s.res[r] < 0 || s.res[r] > 100) throw new Error('Ressource hors bornes');
          for (const v of s.rel) if (v < -10 || v > 10) throw new Error('Relation hors bornes');
        },
      });
      const s = g.state;
      endings[s.ending.id] = (endings[s.ending.id] || 0) + 1;
      if (s.ending.defeat) defeats++;
      days.push(s.day);
      const ids = s.history.map((h) => h.ev);
      totalEvents += ids.length; choices += s.stats.choices; chkOk += s.stats.checksOk; chkKo += s.stats.checksKo;
      const cnt = {}; for (const id of ids) cnt[id] = (cnt[id] || 0) + 1;
      for (const id in cnt) { evSeen[id] = (evSeen[id] || 0) + 1; if (cnt[id] > 1 && C.eventsById[id].once) repeats++; }
      linesTot += g.lineLog.length; linesUniq += new Set(g.lineLog).size;
      const dc = {}; for (const l of g.lineLog) dc[l] = (dc[l] || 0) + 1; worstDup = Math.max(worstDup, ...Object.values(dc), 0);
      for (const sc in s.secrets) secrets[sc] = (secrets[sc] || 0) + 1;
      for (const a of s.arcsOn) { arcsOn[a] = (arcsOn[a] || 0) + 1; if (g.arcDone(a)) arcsDone[a] = (arcsDone[a] || 0) + 1; }
      // variété d'une partie à la suivante (scènes tirées, intrigues secondaires, fin)
      const evSet = new Set(s.history.filter((h) => h.o === 'tirage' || h.o === 'secondaire').map((h) => h.ev));
      const arcSet = new Set(s.arcsOn.filter((a) => !C.arcsById[a].always));
      if (prevEv) { simEv += jaccard(evSet, prevEv); simArcs += jaccard(arcSet, prevArcs); simN++; if (prevEnd === s.ending.id) sameEnd++; }
      prevEv = evSet; prevArcs = arcSet; prevEnd = s.ending.id;
      history = [g.recentSummary(), ...history].slice(0, Game.RECENT_GAMES);
    } catch (e) { errors.push(`${hero}/${seed}: ${e.message}`); }
  }
  const never = C.events.filter((e) => !evSeen[e.id]).map((e) => e.id);
  // fréquence d'apparition de chaque événement parmi les parties où il est possible (intrigue active)
  const ok = Math.max(1, n - errors.length);
  const evRate = {};
  for (const e of C.events) if (!e.fallback) { const base = e.arc ? (arcsOn[e.arc] || 0) : ok; if (base) evRate[e.id] = (evSeen[e.id] || 0) / base; }
  const rates = Object.values(evRate);
  const arcTot = Object.values(arcsOn).reduce((a, b) => a + b, 0), arcDoneTot = Object.values(arcsDone).reduce((a, b) => a + b, 0);
  return { n, strategy, endings, defeats, errors, avgDays: days.reduce((a, b) => a + b, 0) / Math.max(1, days.length), avgChoices: choices / ok, never, repeats, secrets, arcsOn, arcsDone, totalEvents, linesPerGame: linesTot / ok, checkPct: 100 * chkOk / Math.max(1, chkOk + chkKo), lineRepeatPct: linesTot ? 100 * (1 - linesUniq / linesTot) : 0, worstDup,
    arcDonePct: 100 * arcDoneTot / Math.max(1, arcTot), evRate, rarePct: 100 * rates.filter((r) => r < 0.02).length / Math.max(1, rates.length),
    simEvPct: 100 * simEv / Math.max(1, simN), simArcsPct: 100 * simArcs / Math.max(1, simN), sameEndPct: 100 * sameEnd / Math.max(1, simN) };
}

import { fileURLToPath } from 'node:url';
import path from 'node:path';
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const n = +(args[0] || 400), st = args[1] || 'mix', len = args[2] ? +args[2] : undefined;
  const memory = !process.argv.includes('--sans-memoire');
  const t0 = Date.now();
  const r = simulate(n, st, len, { memory });
  console.log(`\n=== Simulation : ${r.n} parties (stratégie ${r.strategy}) en ${((Date.now() - t0) / 1000).toFixed(1)} s ===`);
  console.log(`Erreurs : ${r.errors.length}`); r.errors.slice(0, 10).forEach((e) => console.log('  ✗ ' + e));
  console.log(`Durée moyenne : ${r.avgDays.toFixed(1)} jours — décisions moyennes : ${r.avgChoices.toFixed(1)} — défaites : ${(100 * r.defeats / r.n).toFixed(0)} % — tests réussis : ${r.checkPct.toFixed(0)} %`);
  console.log('Fins :'); Object.entries(r.endings).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(`  ${k.padEnd(26)} ${String(v).padStart(4)}  ${(100 * v / r.n).toFixed(1)} %`));
  console.log(`Événements « once » répétés (doit être 0) : ${r.repeats}`);
  console.log(`Répliques affichées par partie : ${r.linesPerGame.toFixed(0)} — répétition : ${r.lineRepeatPct.toFixed(1)} % (pire réplique répétée ${r.worstDup}× dans une partie)`);
  console.log(`Événements jamais vus (${r.never.length}) : ${r.never.join(', ') || '—'}`);
  console.log(`Secrets découverts au moins une fois : ${Object.keys(r.secrets).length}`);
  console.log(`\nIntrigues menées à leur conclusion : ${r.arcDonePct.toFixed(0)} % des intrigues actives`);
  Object.keys(r.arcsOn).sort().forEach((a) => console.log(`  ${a.padEnd(16)} active ${String(r.arcsOn[a]).padStart(4)}×  conclue ${(100 * (r.arcsDone[a] || 0) / r.arcsOn[a]).toFixed(0).padStart(3)} %`));
  console.log(`Événements quasi invisibles (< 2 % des parties où ils sont possibles) : ${r.rarePct.toFixed(0)} %`);
  console.log(`Variété d'une partie à la suivante (${memory ? 'avec' : 'sans'} mémoire des parties récentes) : scènes tirées communes ${r.simEvPct.toFixed(0)} % | intrigues secondaires communes ${r.simArcsPct.toFixed(0)} % | même fin ${r.sameEndPct.toFixed(0)} %`);
  if (r.errors.length) process.exitCode = 1;
}
