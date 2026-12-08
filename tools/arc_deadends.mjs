// Impasses d'intrigues : intrigue active non conclue, sans aucune avancée depuis le jour 15 ou avant,
// dans des parties de 30 jours allées au bout. Pour chacune : étape de blocage + dernier (événement#choix) joué.
// « étape 0 après (rien joué) » = intrigue jamais démarrée (trop d'intrigues en concurrence, ou ouverture trop rare).
// Usage : node tools/arc_deadends.mjs [parties par stratégie=300]
import { Game } from '../core/engine.js';
import { compileContent } from '../core/content.js';
import { loadRawContent } from './build_content.mjs';
import { playGame } from './simulate.mjs';

const N = +(process.argv[2] || 300);
const C = compileContent(loadRawContent());
const heroes = C.characters.filter((c) => !c.kind).map((c) => c.id);
const act = {}, dead = {};
for (const strategy of ['random', 'prudent']) {
  let h = [];
  for (let k = 0; k < N; k++) {
    const g = playGame(C, heroes[k % heroes.length], (k * 2654435761 + 4242) >>> 0, strategy, { recent: Game.recentFrom(h) });
    const s = g.state;
    h = [g.recentSummary(), ...h].slice(0, Game.RECENT_GAMES);
    if (s.day < 30) continue;
    for (const a of s.arcsOn) {
      act[a] = (act[a] || 0) + 1;
      if (g.arcDone(a)) continue;
      const last = [...s.history].reverse().find((x) => C.eventsById[x.ev].arc === a);
      if (last && last.d > 15) continue;
      const key = `étape ${s.arcs[a] || 0} après ${last ? last.ev + '#' + last.c : '(rien joué)'}`;
      (dead[a] ||= {})[key] = (dead[a][key] || 0) + 1;
    }
  }
}
const rows = Object.keys(dead).map((a) => ({ a, tot: Object.values(dead[a]).reduce((x, y) => x + y, 0) })).sort((x, y) => y.tot / act[y.a] - x.tot / act[x.a]);
for (const { a, tot } of rows) {
  console.log(`${a.padEnd(15)} bloquée dans ${(100 * tot / act[a]).toFixed(0)} % des parties complètes où elle est active`);
  Object.entries(dead[a]).sort((x, y) => y[1] - x[1]).slice(0, 4).forEach(([k, v]) => console.log(`     ${String(v).padStart(4)}× ${k}`));
}
