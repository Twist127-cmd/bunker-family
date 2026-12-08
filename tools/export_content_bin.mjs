// Exporte le contenu narratif au format binaire BFC1 pour l'ESP32 (firmware/generated/).
// La version web n'est PAS concernée : elle continue de lire web/generated/content.js.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/root.mjs';
import { loadRawContent } from './build_content.mjs';
import { encodeBFC, decodeBFC } from './lib/bfc.mjs';

const raw = loadRawContent();
const { buf, stats, content } = encodeBFC(raw);
const out = path.join(ROOT, 'firmware/generated');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'bf_content.bin'), buf);

// en-tête C (tableau constant en Flash)
let h = `// GÉNÉRÉ par tools/export_content_bin.mjs — contenu narratif BUNKER FAMILY au format BFC1 (voir docs/FORMAT_CONTENU_BINAIRE.md)\n#pragma once\n#include <stdint.h>\n#define BF_CONTENT_SIZE ${buf.length}\nstatic const uint8_t bf_content[BF_CONTENT_SIZE] = {\n`;
for (let i = 0; i < buf.length; i += 24) h += '  ' + Array.from(buf.subarray(i, i + 24), (b) => '0x' + b.toString(16).padStart(2, '0')).join(',') + ',\n';
h += '};\n';
fs.writeFileSync(path.join(out, 'bf_content.h'), h);

// vérification immédiate : relecture
const dec = decodeBFC(buf);
const json = JSON.stringify(content).length;
const pct = (a, b) => ((100 * a) / b).toFixed(0) + ' %';
const rep = [
  '# Contenu narratif : format binaire ESP32 (mesuré)', '',
  `Généré par \`node tools/export_content_bin.mjs\` le ${new Date().toISOString().slice(0, 10)}.`, '',
  '| Élément | Taille |', '|---|---|',
  `| Contenu JSON (sans documentation) | ${json} octets |`,
  `| **Fichier binaire BFC1** | **${buf.length} octets (${pct(buf.length, json)} du JSON)** |`,
  `| Textes : ${stats.strings} chaînes brutes | ${stats.rawStrBytes} octets |`,
  `| Textes compressés (dictionnaire de ${stats.dict} mots inclus) | ${stats.compStrBytes} octets (${pct(stats.compStrBytes, stats.rawStrBytes)}) |`,
  `| Bytecode : ${stats.bytecodes} conditions/effets | ${stats.bytecodeBytes} octets |`,
  `| Structure (arbre typé) | ${stats.treeBytes} octets |`,
  `| Symboles / fonctions / clés | ${stats.symbols} / ${stats.funcs} / ${stats.keys} |`, '',
  `Relecture : ${dec.strings.length} chaînes, ${dec.codes.length} blocs de bytecode, version ${dec.version}.`,
];
fs.writeFileSync(path.join(out, 'CONTENT_BUDGET.md'), rep.join('\n') + '\n');
console.log(rep.slice(4).join('\n'));
