// Liens personnalisés à écrire dans les porte-clés NFC : un par survivant (?pour=<id>), plus un lien générique.
// Écrit docs/LIENS_NFC.md avec la taille de chaque lien (une puce NTAG215 contient 504 octets).
// Usage : npm run nfc            (adresse du site déduite du dépôt « origin »)
//         npm run nfc -- https://exemple.github.io/bunker-family/web/
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from './lib/root.mjs';

let base = process.argv[2];
if (!base) {
  const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const m = /github\.com[/:]([^/]+)\/([^/.]+)/.exec(remote);
  if (!m) throw new Error('Adresse du site introuvable : la passer en argument.');
  base = `https://${m[1].toLowerCase()}.github.io/${m[2]}/web/`;
}
if (!base.endsWith('/')) base += '/';
const chars = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/family/characters.json'), 'utf8')).characters;
// Taille NDEF d'un enregistrement URI « https:// » : en-tête (3) + code de préfixe (1) + reste de l'adresse, + TLV (2) et fin (1)
const ndef = (u) => u.replace(/^https:\/\//, '').length + 1 + 3 + 3;
const rows = chars.map((c) => ({ who: c.prenom_affiche, url: `${base}?pour=${c.id}` }));
rows.push({ who: '(sans prénom)', url: base });
const out = [
  '# Liens des porte-clés NFC',
  '',
  'Un lien par porte-clé. Le jeu ouvert avec un lien personnalisé affiche « POUR <PRÉNOM> » sur l\'écran titre et ouvre la galerie sur la fiche de la personne (elle peut toujours choisir un autre survivant). Le prénom reste mémorisé sur le téléphone.',
  '',
  'Écriture : application **NFC Tools** (iPhone ou Android) → *Écrire* → *Ajouter un enregistrement* → *URL / URI* → coller le lien → *Écrire* et approcher le porte-clé. Option : *Autres* → *Verrouiller la puce* une fois testé (**définitif**).',
  '',
  '| Pour | Lien | Taille |',
  '|---|---|---|',
  ...rows.map((r) => `| ${r.who} | ${r.url} | ${ndef(r.url)} / 504 octets |`),
  '',
  'Ouverture : sur iPhone (XS et plus récents) et sur la plupart des Android, il suffit d\'approcher le porte-clé du haut du téléphone déverrouillé (Android : NFC activé dans les réglages). Une notification propose d\'ouvrir le lien.',
  '',
];
fs.writeFileSync(path.join(ROOT, 'docs/LIENS_NFC.md'), out.join('\n'));
console.log(`docs/LIENS_NFC.md : ${rows.length} liens, le plus long fait ${Math.max(...rows.map((r) => ndef(r.url)))} octets sur 504.`);
