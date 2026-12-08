// Vérifie le moteur C du firmware SUR PC, sans carte : compile engine.c + selftest.c pour RISC-V (compilateur
// d'ESP-IDF), l'exécute dans un émulateur RV32IM (tools/lib/rv32emu.mjs) et compare aux parties du moteur JS.
// Usage : node tools/engine_check.mjs [nombre de parties=30]
// Prérequis : ESP-IDF 5.5 installé dans C:\Espressif (compilateur riscv32-esp-elf).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from './lib/root.mjs';
import { runElf } from './lib/rv32emu.mjs';

const N = process.argv[2] || '30';
const FW = path.join(ROOT, 'firmware/bunker_fw');
const node = process.execPath;
execFileSync(node, [path.join(ROOT, 'tools/export_engine_c.mjs')], { stdio: 'inherit' });
execFileSync(node, [path.join(ROOT, 'tools/export_engine_tests.mjs'), N], { stdio: 'inherit' });

const tc = fs.readdirSync('C:/Espressif/tools/riscv32-esp-elf').sort().pop();
const BIN = `C:/Espressif/tools/riscv32-esp-elf/${tc}/riscv32-esp-elf/bin`;
const gcc = path.join(BIN, 'riscv32-esp-elf-gcc.exe');
const libgcc = execFileSync(gcc, ['-march=rv32i_zicsr_zifencei', '-mabi=ilp32', '-print-libgcc-file-name']).toString().trim();
const out = path.join(FW, 'build_host');
fs.mkdirSync(out, { recursive: true });
const elf = path.join(out, 'engine_test.elf');
const srcs = ['host/start.c', 'host/selftest_main.c', 'host/minilibc.c', 'main/engine.c', 'main/selftest.c', 'main/generated/bf_data.c'].map((s) => path.join(FW, s));
const t0 = Date.now();
const extra = (process.env.BF_CHECK_DEFS || '').split(',').filter(Boolean).map((d) => '-D' + d);
execFileSync(gcc, ['-march=rv32im', '-mabi=ilp32', '-O2', '-std=gnu17', '-DBF_DUMP_TRACES', ...extra, '-ffreestanding', '-fno-builtin', '-nostdlib', '-nostartfiles',
  '-msmall-data-limit=0', '-Wall', '-Wno-unused-function', '-Wno-format-truncation', '-I', path.join(FW, 'host'), '-I', path.join(FW, 'main'), '-T', path.join(FW, 'host/link.ld'),
  '-Wl,--no-relax', '-o', elf, ...srcs, libgcc], { stdio: 'inherit' });
console.log(`compilé en ${((Date.now() - t0) / 1000).toFixed(1)} s`);

let text = '';
const t1 = Date.now();
const r = runElf(elf, { onWrite: (s) => { text += s; process.stdout.write(s); } });
console.log(`\némulation : ${(r.steps / 1e6).toFixed(0)} M instructions en ${((Date.now() - t1) / 1000).toFixed(1)} s`);

// Écarts : première décision différente par rapport à la trace JS
const js = fs.readFileSync(path.join(ROOT, 'firmware/generated/engine_traces.txt'), 'utf8').split('\n').filter((l) => l && !l.startsWith('#'));
const re = /TRACE (\d+) \([^)]*\) :\n([\s\S]*?)\nFIN TRACE/g;
let m, fails = 0, same = 0;
while ((m = re.exec(text))) {
  const k = +m[1], c = m[2].split('\n').join(''), j = js[k] || '';
  if (c === j) { same++; continue; }
  fails++;
  let i = 0; while (i < c.length && c[i] === j[i]) i++;
  const from = Math.max(0, c.lastIndexOf(';', i - 1) + 1);
  console.log(`\n▶ partie ${k} : premier écart à la position ${i}`);
  console.log(`  JS : …${j.slice(Math.max(0, from - 120), from + 160)}`);
  console.log(`  C  : …${c.slice(Math.max(0, from - 120), from + 160)}`);
}
console.log(`\nComparaison texte des traces C / JS : ${same} identiques, ${fails} différentes (sur ${js.length}).`);
process.exitCode = fails || same !== js.length ? 1 : 0;
