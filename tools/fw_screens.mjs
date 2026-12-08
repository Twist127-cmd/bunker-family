// Captures des écrans du FIRMWARE (code C) sur PC, sans carte : compile l'interface + le moteur pour RISC-V,
// joue une partie avec des appuis scriptés (firmware/bunker_fw/host/screens_main.c) dans l'émulateur et
// enregistre chaque nouvel écran en PNG 240×280 (×2) dans captures/firmware/ (dossier privé, ignoré par Git).
// Usage : node tools/fw_screens.mjs [taille du texte 0|1|2]   (sans argument : réglage par défaut)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { PNG } from 'pngjs';
import { ROOT } from './lib/root.mjs';
import { runElf } from './lib/rv32emu.mjs';

const FW = path.join(ROOT, 'firmware/bunker_fw');
const TS = process.argv[2];
const OUT = path.join(ROOT, 'captures/firmware' + (TS !== undefined ? '/taille_' + TS : ''));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const tc = fs.readdirSync('C:/Espressif/tools/riscv32-esp-elf').sort().pop();
const gcc = `C:/Espressif/tools/riscv32-esp-elf/${tc}/riscv32-esp-elf/bin/riscv32-esp-elf-gcc.exe`;
const libgcc = execFileSync(gcc, ['-march=rv32i_zicsr_zifencei', '-mabi=ilp32', '-print-libgcc-file-name']).toString().trim();
const elf = path.join(FW, 'build_host/screens.elf');
fs.mkdirSync(path.dirname(elf), { recursive: true });
const srcs = ['host/start.c', 'host/screens_main.c', 'host/minilibc.c', 'host/host_stubs.c', 'main/gfx.c', 'main/portraits.c', 'main/backgrounds.c',
  'main/app.c', 'main/save.c', 'main/engine.c', 'main/generated/bf_data.c'].map((s) => path.join(FW, s));
execFileSync(gcc, ['-march=rv32im', '-mabi=ilp32', '-O2', '-std=gnu17', ...(TS !== undefined ? ['-DBF_TEXT_SIZE=' + TS] : []), '-ffreestanding', '-fno-builtin', '-nostdlib', '-nostartfiles', '-msmall-data-limit=0',
  '-Wall', '-Wno-unused-function', '-Wno-format-truncation', '-I', path.join(FW, 'host'), '-I', path.join(FW, 'main'), '-T', path.join(FW, 'host/link.ld'),
  '-Wl,--no-relax', '-o', elf, ...srcs, libgcc], { stdio: 'inherit' });

const W = 240, H = 280, Z = 2;
let n = 0;
const t0 = Date.now();
runElf(elf, {
  onEcall(num, x, mem) {
    if (num !== 2000) return false;
    const fb = x[10] >>> 0, np = x[11] >>> 0;
    let e = np; while (mem[e]) e++;
    const name = new TextDecoder().decode(mem.subarray(np, e));
    const png = new PNG({ width: W * Z, height: H * Z });
    for (let y = 0; y < H; y++) for (let xx = 0; xx < W; xx++) {
      const v = mem[fb + (y * W + xx) * 2] | (mem[fb + (y * W + xx) * 2 + 1] << 8);
      const r = (v >> 11) & 31, g = (v >> 5) & 63, b = v & 31;
      for (let dy = 0; dy < Z; dy++) for (let dx = 0; dx < Z; dx++) {
        const o = ((y * Z + dy) * W * Z + xx * Z + dx) * 4;
        png.data[o] = (r << 3) | (r >> 2); png.data[o + 1] = (g << 2) | (g >> 4); png.data[o + 2] = (b << 3) | (b >> 2); png.data[o + 3] = 255;
      }
    }
    fs.writeFileSync(path.join(OUT, name + '.png'), PNG.sync.write(png));
    n++;
    return true;
  },
});
console.log(`${n} captures dans ${path.relative(ROOT, OUT)} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
