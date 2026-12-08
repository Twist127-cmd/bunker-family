// Lance tous les tests de tests/*.test.mjs avec le lanceur intégré de Node.
// « node --test tests/ » (dossier) n'est pas reconnu par toutes les versions de Node (échec sous Node 22),
// et les motifs « *.test.mjs » ne sont gérés qu'à partir de Node 21 : on liste donc les fichiers nous-mêmes.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from './lib/root.mjs';

const dir = path.join(ROOT, 'tests');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => path.join(dir, f));
if (!files.length) {
  console.error('Aucun fichier de test trouvé dans tests/');
  process.exit(1);
}
const r = spawnSync(process.execPath, ['--test', ...files], { cwd: ROOT, stdio: 'inherit' });
process.exit(r.status ?? 1);
