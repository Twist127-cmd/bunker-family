// Taux de défaite par difficulté, stratégie et durée (protocole de l'équilibrage : mêmes graines, sans mémoire).
// Usage : node tools/difficulty_report.mjs [parties=300]
import { compileContent } from '../core/content.js';
import { loadRawContent } from './build_content.mjs';
import { playGame } from './simulate.mjs';

const N = +(process.argv[2] || 300);
const C = compileContent(loadRawContent());
const heroes = C.characters.filter((c) => !c.kind).map((c) => c.id);
const diffs = Object.keys(C.balance.difficulty || {}).filter((k) => !k.startsWith('_'));
for (const len of [undefined, 12]) for (const st of ['prudent', 'random']) {
  const row = [];
  for (const d of diffs) {
    let def = 0;
    for (let k = 0; k < N; k++) { const g = playGame(C, heroes[k % heroes.length], (k * 2654435761 + 17) >>> 0, st, { len, difficulty: d }); if (g.state.ending.defeat) def++; }
    row.push(`${d} ${(100 * def / N).toFixed(0)} %`);
  }
  console.log(`${(len ? 'express' : '30 jours').padEnd(8)} ${st.padEnd(8)} : ${row.join(' / ')}`);
}
