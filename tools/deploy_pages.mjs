// Publie la version en ligne sur GitHub Pages : reconstruit dist/ puis le pousse (écrasé) sur la branche gh-pages
// du dépôt « origin ». Le site est mis à jour 1 à 2 minutes plus tard ; les téléphones prennent la nouvelle
// version au lancement suivant (service worker).
// Usage : npm run deploy
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from './lib/root.mjs';

const git = (args, cwd = ROOT) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const remote = git(['remote', 'get-url', 'origin']);
const name = git(['config', 'user.name']), email = git(['config', 'user.email']);
const rev = git(['rev-parse', '--short', 'HEAD']);
const dirty = git(['status', '--porcelain']) ? ' (+ modifications non commitées)' : '';

execFileSync(process.execPath, [path.join(ROOT, 'tools/build_web.mjs')], { cwd: ROOT, stdio: 'inherit' });
const DIST = path.join(ROOT, 'dist');
fs.rmSync(path.join(DIST, '.git'), { recursive: true, force: true });
git(['init', '-q', '-b', 'gh-pages'], DIST);
git(['config', 'user.name', name], DIST);
git(['config', 'user.email', email], DIST);
git(['config', 'core.autocrlf', 'false'], DIST);
git(['config', 'http.postBuffer', '524288000'], DIST); // envoi d'un seul bloc (~15 Mo) : évite les coupures « unexpected disconnect »
git(['add', '-A'], DIST);
git(['commit', '-q', '-m', `Publication du jeu (source ${rev}${dirty})`], DIST);
execFileSync('git', ['push', '-f', remote, 'gh-pages'], { cwd: DIST, stdio: 'inherit' });
fs.rmSync(path.join(DIST, '.git'), { recursive: true, force: true });
const m = /github\.com[/:]([^/]+)\/([^/.]+)/.exec(remote);
if (m) console.log(`\nPublié. Le jeu sera à jour d'ici 1 à 2 minutes : https://${m[1].toLowerCase()}.github.io/${m[2]}/web/`);
