// Par intrigue : répartition de l'étape atteinte en fin de partie (9 = issue alternative/close)
// et fréquence de chacun de ses événements (* = planifié seulement). Joueur prudent, parties enchaînées.
// Usage : node tools/arc_stages.mjs [parties=300] [strategie=prudent]
import { Game } from '../core/engine.js';
import { compileContent } from '../core/content.js';
import { loadRawContent } from './build_content.mjs';
import { playGame } from './simulate.mjs';

const N = +(process.argv[2] || 300), strategy = process.argv[3] || 'prudent';
const C = compileContent(loadRawContent());
const heroes = C.characters.filter((c) => !c.kind).map((c) => c.id);
const hist = {}, act = {}, evSeen = {};
let h = [];
for (let k = 0; k < N; k++) {
  const g = playGame(C, heroes[k % heroes.length], (k * 2654435761 + 999) >>> 0, strategy, { recent: Game.recentFrom(h) });
  const s = g.state;
  for (const a of s.arcsOn) { act[a] = (act[a] || 0) + 1; const v = Math.min(s.arcs[a] || 0, 9); (hist[a] ||= {})[v] = (hist[a][v] || 0) + 1; }
  for (const id in s.seen) evSeen[id] = (evSeen[id] || 0) + 1;
  h = [g.recentSummary(), ...h].slice(0, Game.RECENT_GAMES);
}
for (const a of C.arcs) {
  if (!act[a.id]) continue;
  const row = Object.entries(hist[a.id]).sort((x, y) => x[0] - y[0]).map(([v, n]) => `${v}:${(100 * n / act[a.id]).toFixed(0)}%`).join(' ');
  const evs = C.events.filter((e) => e.arc === a.id).map((e) => `${e.id}${e.scheduledOnly ? '*' : ''}=${(100 * (evSeen[e.id] || 0) / act[a.id]).toFixed(0)}%`).join(' ');
  console.log(`${a.id.padEnd(15)} active ${String(act[a.id]).padStart(4)}× | dernière étape ${a.etapes.length - 1} | ${row}\n    ${evs}`);
}
