// Concurrence au tirage : les jours où des événements donnés sont éligibles, quelle chance ont-ils d'être tirés,
// et combien de fois la journée est prise par une conséquence planifiée ou une crise.
// Usage : node tools/draw_competition.mjs <id_evt> [id_evt…] [--parties=200]
import { Game } from '../core/engine.js';
import { compileContent } from '../core/content.js';
import { loadRawContent } from './build_content.mjs';
import { playGame } from './simulate.mjs';

const N = +((process.argv.find((a) => a.startsWith('--parties=')) || '=200').split('=')[1]);
const C = compileContent(loadRawContent());
const EVS = process.argv.slice(2).filter((a) => !a.startsWith('--'));
for (const id of EVS) if (!C.eventsById[id]) { console.error(`Événement inconnu : ${id}`); process.exit(1); }
if (!EVS.length) { console.error('Usage : node tools/draw_competition.mjs <id_evt> [id_evt…] [--parties=200]'); process.exit(1); }
const heroes = C.characters.filter((c) => !c.kind).map((c) => c.id);
const st = Object.fromEntries(EVS.map((e) => [e, { days: 0, sumP: 0, drawDays: 0, blockedSched: 0, blockedCrisis: 0, picked: 0 }]));
let totDays = 0, drawTot = 0, schedTot = 0, crisisTot = 0, candTot = 0, candN = 0;

for (const strategy of ['random', 'prudent']) for (const len of [undefined, 12]) {
  let h = [];
  for (let k = 0; k < N; k++) {
    const seed = ((k + 7919 * (len || 1)) * 2654435761 + strategy.length * 97) >>> 0;
    let pending = null, lastDay = -1;
    const g = playGame(C, heroes[k % heroes.length], seed, strategy, { len, recent: Game.recentFrom(h), everyStep(g) {
      const s = g.state;
      if (s.phase === 'day_start' && s.day !== lastDay) {
        lastDay = s.day;
        // candidats du tirage principal (mêmes filtres et poids que Game.buildQueue)
        const cands = [];
        for (const ev of C.events) {
          if (ev.prio >= 3 || ev.scheduledOnly || ev.fallback) continue;
          if (g.eligible(ev)) cands.push({ id: ev.id, w: g.drawWeight(ev, true) });
        }
        const tot = cands.reduce((a, c) => a + c.w, 0);
        candTot += cands.length; candN++;
        pending = {};
        for (const c of cands) if (st[c.id]) pending[c.id] = c.w / tot;
      } else if (pending && s.phase === 'event') {
        totDays++;
        const origins = s.queue.map((q) => q.origin);
        const draw = origins.includes('tirage'), crisis = origins.includes('crise');
        if (draw) drawTot++; else if (crisis) crisisTot++; else schedTot++;
        for (const id in pending) {
          const x = st[id];
          x.days++; x.sumP += pending[id];
          if (draw) x.drawDays++; else if (crisis) x.blockedCrisis++; else x.blockedSched++;
          if (s.queue.some((q) => q.ev === id)) x.picked++;
        }
        pending = null;
      }
    } });
    h = [g.recentSummary(), ...h].slice(0, Game.RECENT_GAMES);
  }
}
console.log(`Jours joués : ${totDays} | tirage pondéré ${(100 * drawTot / totDays).toFixed(0)} % | conséquence planifiée ${(100 * schedTot / totDays).toFixed(0)} % | crise ${(100 * crisisTot / totDays).toFixed(0)} %`);
console.log(`Candidats au tirage : ${(candTot / Math.max(1, candN)).toFixed(1)} par jour en moyenne`);
for (const id of EVS) {
  const x = st[id], ev = C.eventsById[id];
  console.log(`${id} (poids ${ev.weight}, prio ${ev.prio}${ev.arc ? ', intrigue ' + ev.arc : ''}) : éligible ${x.days} j | chance moyenne au tirage ${(100 * x.sumP / Math.max(1, x.days)).toFixed(1)} % | jours avec tirage ${x.drawDays}, pris par planifié ${x.blockedSched}, par crise ${x.blockedCrisis} | choisi ${x.picked}`);
}
