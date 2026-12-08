// Moral au plus bas : part des parties où le moral du soir passe sous un seuil, et sur plusieurs soirs d'affilée
// (utile pour régler balance.mutiny). Usage : node tools/morale_report.mjs [parties=300]
import { compileContent } from '../core/content.js';
import { loadRawContent } from './build_content.mjs';
import { playGame } from './simulate.mjs';

const N = +(process.argv[2] || 300);
const C = compileContent(loadRawContent());
const heroes = C.characters.filter((c) => !c.kind).map((c) => c.id);
const TH = [10, 15, 20, 25, 30, 35];
for (const strategy of ['random', 'prudent']) {
  const mins = [], streak = Object.fromEntries(TH.map((t) => [t, []]));
  for (let k = 0; k < N; k++) {
    const run = Object.fromEntries(TH.map((t) => [t, 0])), best = Object.fromEntries(TH.map((t) => [t, 0]));
    let mm = 100, last = -1;
    playGame(C, heroes[k % heroes.length], (k * 2654435761 + 31) >>> 0, strategy, { everyStep(g) {
      const s = g.state;
      if (s.phase === 'free_result' && s.day !== last) { // le soir
        last = s.day; mm = Math.min(mm, s.res.morale);
        for (const t of TH) { run[t] = s.res.morale <= t ? run[t] + 1 : 0; best[t] = Math.max(best[t], run[t]); }
      }
    } });
    mins.push(mm); for (const t of TH) streak[t].push(best[t]);
  }
  console.log(`--- ${strategy} (${N} parties) ---`);
  for (const t of TH) console.log(`moral ≤ ${String(t).padStart(2)} : au moins 1 soir ${(100 * mins.filter((m) => m <= t).length / N).toFixed(1)} % | 2 soirs d'affilée ${(100 * streak[t].filter((x) => x >= 2).length / N).toFixed(1)} % | 3 soirs ${(100 * streak[t].filter((x) => x >= 3).length / N).toFixed(1)} %`);
}
