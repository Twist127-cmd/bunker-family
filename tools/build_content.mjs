// Assemble data/**/*.json en un module unique (web/generated/content.js), valide le contenu,
// et crée des portraits de secours si les sprites privés n'ont pas été générés.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './lib/root.mjs';
import { compileContent } from '../core/content.js';

export function loadRawContent() {
  const J = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
  const evDir = path.join(ROOT, 'data/events');
  const events = fs.readdirSync(evDir).filter((f) => f.endsWith('.json')).sort().flatMap((f) => J('data/events/' + f).events);
  return {
    characters: J('data/family/characters.json').characters.concat(J('data/family/extras.json').extras),
    events,
    arcs: J('data/arcs/arcs.json').arcs,
    endings: J('data/endings/endings.json').endings,
    epilogues: J('data/endings/epilogues.json').epilogues,
    reactions: J('data/dialogues/reactions.json').reactions,
    initiatives: J('data/dialogues/initiatives.json').initiatives,
    talk: J('data/dialogues/talk.json').talk,
    balance: J('data/config/balance.json'),
    secrets: J('data/config/secrets.json').secrets,
    intro: J('data/config/intro.json').pages,
    music: J('data/audio/music.json').tracks,
    voices: J('data/audio/voices.json'),
    cadeau: J('data/config/cadeau.json'),
    ambiances: J('data/audio/ambiances.json').lieux,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const raw = loadRawContent();
  // retire les champs privés inutiles au jeu (chemins photo)
  raw.characters = raw.characters.map(({ photo_source, _trace, ...c }) => c);
  let C;
  try { C = compileContent(raw); } catch (e) { console.error(e.message); process.exit(1); }
  const out = path.join(ROOT, 'web/generated');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'content.js'), '// GÉNÉRÉ par tools/build_content.mjs — ne pas éditer\nexport default ' + JSON.stringify(raw) + ';\n');
  const pp = path.join(out, 'portraits.js');
  if (!fs.existsSync(pp)) {
    fs.writeFileSync(pp, 'export default { size: 56, frames: [], chars: {} };\n');
    console.warn('⚠ Sprites absents : lancer « npm run sprites » (nécessite Info/Pixelart.png). Portraits de remplacement utilisés.');
  }
  const nChoices = C.events.reduce((a, e) => a + e.choices.length, 0);
  console.log(`Contenu OK : ${C.events.length} événements, ${nChoices} choix, ${C.reactions.length} réactions, ${C.initiatives.length} comportements auto, ${C.talk.length} répliques, ${C.endings.length} fins, ${C.secrets.length} secrets, ${C.arcs.length} intrigues.`);
}
