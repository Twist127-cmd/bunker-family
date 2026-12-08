// Compare des variantes d'équilibrage SANS modifier data/config/balance.json.
// Chaque variante surcharge des clés de balance.json (les objets sont fusionnés clé par clé).
// Les parties s'enchaînent avec la mémoire des parties récentes, comme pour un même joueur.
// Usage : node tools/tune_balance.mjs [variantes.json] [parties=250]
//   sans fichier : mesure le réglage actuel. Exemple : tools/tune_variants.example.json
import fs from 'node:fs';
import { Game } from '../core/engine.js';
import { compileContent } from '../core/content.js';
import { loadRawContent } from './build_content.mjs';
import { playGame } from './simulate.mjs';

const file = process.argv[2] && !/^\d+$/.test(process.argv[2]) ? process.argv[2] : null;
const N = +(process.argv.find((a, i) => i >= 2 && /^\d+$/.test(a)) || 250);
const variants = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : { actuel: {} };
const jac = (a, b) => { let i = 0; for (const x of a) if (b.has(x)) i++; const u = a.size + b.size - i; return u ? i / u : 0; };

for (const [name, ov] of Object.entries(variants)) {
  if (name.startsWith('_')) continue;
  const raw = loadRawContent();
  for (const k in ov) raw.balance[k] = (ov[k] && typeof ov[k] === 'object' && !Array.isArray(ov[k])) ? { ...(raw.balance[k] || {}), ...ov[k] } : ov[k];
  const C = compileContent(raw);
  const heroes = C.characters.filter((c) => !c.kind).map((c) => c.id);
  const out = [];
  for (const strategy of ['random', 'prudent']) for (const len of [undefined, 12]) {
    let hist = [], prev = null, prevEnd = null, sim = 0, simN = 0, same = 0, aOn = 0, aDone = 0, defeats = 0, never0 = 0, full = 0;
    const ends = {}, seen = {}, arcG = {};
    for (let k = 0; k < N; k++) {
      const seed = (k * 2654435761 + 12345) >>> 0;
      const g = playGame(C, heroes[k % heroes.length], seed, strategy, { len, recent: Game.recentFrom(hist) });
      const s = g.state;
      ends[s.ending.id] = (ends[s.ending.id] || 0) + 1; if (s.ending.defeat) defeats++;
      for (const a of s.arcsOn) {
        aOn++; arcG[a] = (arcG[a] || 0) + 1; if (g.arcDone(a)) aDone++;
        if (s.day >= g.len()) { full++; if (!s.arcLast[a]) never0++; }
      }
      for (const id in s.seen) seen[id] = (seen[id] || 0) + 1;
      const set = new Set(s.history.filter((h) => h.o === 'tirage' || h.o === 'secondaire').map((h) => h.ev));
      if (prev) { sim += jac(set, prev); simN++; if (prevEnd === s.ending.id) same++; }
      prev = set; prevEnd = s.ending.id;
      hist = [g.recentSummary(), ...hist].slice(0, Game.RECENT_GAMES);
    }
    const rates = C.events.filter((e) => !e.fallback).map((e) => { const b = e.arc ? arcG[e.arc] || 0 : N; return b ? (seen[e.id] || 0) / b : null; }).filter((x) => x !== null);
    const p0 = C.events.filter((e) => !e.fallback && !e.arc && e.prio === 0).map((e) => (seen[e.id] || 0) / N).sort((a, b) => a - b);
    const top = Object.entries(ends).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${(100 * v / N).toFixed(0)}%`).join(', ');
    out.push(`  ${strategy.padEnd(7)} ${len ? '12j' : '30j'} | intrigues/partie ${(aOn / N).toFixed(1)} | conclues ${(100 * aDone / aOn).toFixed(0)}% | jamais démarrées ${(100 * never0 / Math.max(1, full)).toFixed(0)}% | évts rares ${(100 * rates.filter((r) => r < 0.02).length / rates.length).toFixed(0)}% | scènes communes ${(100 * sim / Math.max(1, simN)).toFixed(0)}% | même fin ${(100 * same / Math.max(1, simN)).toFixed(0)}% | défaites ${(100 * defeats / N).toFixed(0)}% | fins ${Object.keys(ends).length} | mutinerie ${ends.mutinerie || 0} | scènes prio 0 (médiane) ${(100 * p0[p0.length >> 1]).toFixed(0)}% | top ${top}`);
  }
  console.log(`=== ${name} ===\n${out.join('\n')}`);
}
console.log(`\n(${N} parties par ligne. conclues = intrigues actives arrivées à leur dernière étape ; jamais démarrées = sur les parties allées au bout ; évts rares = vus dans < 2 % des parties où ils sont possibles ; scènes communes = similarité des scènes tirées entre deux parties consécutives.)`);
