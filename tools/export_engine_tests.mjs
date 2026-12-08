// Parties de RÉFÉRENCE pour vérifier le moteur C (firmware) contre le moteur JS.
// Joue N parties avec le bot de tools/simulate.mjs (playGame), en enregistrant chaque décision :
//   C<événement>#<choix>@<jour>;   F<action>:<cible>@<jour>;   P@<jour>;   puis le bilan de fin.
// Sorties : firmware/bunker_fw/main/generated/bf_tests.h (empreintes) + firmware/generated/engine_traces.txt (traces lisibles)
// Le firmware compilé avec -DBF_SELFTEST=1 rejoue ces parties et compare les empreintes.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/root.mjs';
import { Game, RES } from '../core/engine.js';
import { compileContent } from '../core/content.js';
import { loadRawContent } from './build_content.mjs';
import { playGame } from './simulate.mjs';
import { fnv1a } from '../core/rng.js';

const N = +(process.argv[2] || 30);
const C = compileContent(loadRawContent());
const heroes = C.characters.filter((c) => !c.kind).map((c) => c.id);
const diffIds = Object.keys(C.balance.difficulty || {}).filter((k) => !k.startsWith('_'));
const evIdx = Object.fromEntries(C.events.map((e, i) => [e.id, i]));

// Enregistrement des décisions (sur le prototype : playGame crée son propre Game)
let trace = '';
const P = Game.prototype, oc = P.choose, of = P.doFree, op = P.planB;
P.choose = function (i) { trace += `C${this.state.cur.ev}#${i}@${this.state.day};`; return oc.call(this, i); };
P.doFree = function (id, t = -1) { trace += `F${id}:${t}@${this.state.day};`; return of.call(this, id, t); };
P.planB = function () { trace += `P@${this.state.day};`; return op.call(this); };

const STRAT = ['random', 'prudent', 'mix'];
const tests = [], lines = [];
let hist = [];
for (let k = 0; k < N; k++) {
  const hero = heroes[(k * 7) % heroes.length];
  const seed = (k * 2654435761 + 99) >>> 0;
  const strategy = STRAT[k % 3];
  const len = k % 4 === 3 ? 12 : 30;
  const diff = diffIds[(k >> 1) % diffIds.length];
  const chain = k % 5 !== 0;
  trace = '';
  const g = playGame(C, hero, seed, strategy, { len, difficulty: diff, recent: chain ? Game.recentFrom(hist) : undefined });
  const s = g.state;
  trace += `E:${s.ending.id}:${s.day}:${RES.map((r) => s.res[r]).join(',')}:${s.leader}:${Object.keys(s.secrets).length}:${s.stats.choices}:${s.stats.events}:${s.stats.skills}:${s.stats.actions}:${s.stats.lines || 0}`;
  hist = [g.recentSummary(), ...hist].slice(0, Game.RECENT_GAMES);
  tests.push({ hero: heroes.indexOf(hero), seed, strategy: STRAT.indexOf(strategy), len, diff: diffIds.indexOf(diff), chain: chain ? 1 : 0, hash: fnv1a(trace), tlen: trace.length, ending: s.ending.id });
  lines.push(`#${k} ${hero} seed=${seed} ${strategy} ${len}j ${diff}${chain ? ' (mémoire)' : ''}\n${trace}\n`);
}
P.choose = oc; P.doFree = of; P.planB = op;

let h = '// GÉNÉRÉ par tools/export_engine_tests.mjs — parties de référence du moteur JS (empreintes FNV-1a des traces)\n#pragma once\n#include <stdint.h>\n';
h += 'typedef struct { int8_t hero; uint32_t seed; uint8_t strategy, len; int8_t diff; uint8_t chain; uint32_t hash; uint16_t tlen; const char *ending; } bf_test_t;\n';
h += `#define BF_NTESTS ${tests.length}\n// strategy : 0 random, 1 prudent, 2 mix\nstatic const bf_test_t bf_tests[BF_NTESTS] = {\n`;
h += tests.map((t) => `  {${t.hero}, ${t.seed}u, ${t.strategy}, ${t.len}, ${t.diff}, ${t.chain}, 0x${(t.hash >>> 0).toString(16)}u, ${t.tlen}, ${JSON.stringify(t.ending)}}`).join(',\n') + '\n};\n';
fs.mkdirSync(path.join(ROOT, 'firmware/bunker_fw/main/generated'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'firmware/bunker_fw/main/generated/bf_tests.h'), h);
fs.mkdirSync(path.join(ROOT, 'firmware/generated'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'firmware/generated/engine_traces.txt'), lines.join('\n'));
const ends = {}; for (const t of tests) ends[t.ending] = (ends[t.ending] || 0) + 1;
console.log(`${tests.length} parties de référence — fins : ${Object.entries(ends).map(([k, v]) => k + '×' + v).join(', ')}`);
