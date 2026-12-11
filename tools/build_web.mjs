// Prépare la version en ligne (GitHub Pages) dans dist/ : uniquement les fichiers nécessaires au jeu.
//   dist/index.html          → redirige vers web/ en gardant ?pour=… (lien court des porte-clés)
//   dist/web/ ui/ core/      → le jeu, à l'identique du serveur local
//   dist/web/sw.js           → service worker : jeu jouable hors ligne, mise à jour au lancement suivant
// Usage : node tools/build_web.mjs   (lancé par « npm run build:web » et « npm run deploy »)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { ROOT } from './lib/root.mjs';

const DIST = path.join(ROOT, 'dist');
execFileSync(process.execPath, [path.join(ROOT, 'tools/build_content.mjs')], { cwd: ROOT, stdio: 'inherit' });
const portraits = fs.readFileSync(path.join(ROOT, 'web/generated/portraits.js'), 'utf8');
if (portraits.length < 10000) throw new Error('web/generated/portraits.js vide : lancer « npm run sprites » (nécessite Info/) avant de publier.');

fs.rmSync(DIST, { recursive: true, force: true });
const files = [];
function copy(rel) {
  const src = path.join(ROOT, rel), dst = path.join(DIST, rel);
  if (fs.statSync(src).isDirectory()) { if (rel === path.join('web', 'dev')) return; for (const f of fs.readdirSync(src)) copy(path.join(rel, f)); return; } // web/dev : pages d'essai locales
  if (!/\.(js|css|html|webmanifest|png|webp|m4a)$/.test(rel)) return;
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  files.push(rel.split(path.sep).join('/'));
}
for (const f of ['web', 'ui', 'core']) copy(f);

// Identifiant de version = empreinte du contenu : le service worker change dès qu'un fichier change.
const h = crypto.createHash('sha256');
for (const f of files.sort()) h.update(f).update(fs.readFileSync(path.join(DIST, f)));
const version = h.digest('hex').slice(0, 12);
const urls = ['./', ...files.filter((f) => f.startsWith('web/')).map((f) => './' + f.slice(4)), ...files.filter((f) => !f.startsWith('web/')).map((f) => '../' + f)];
fs.writeFileSync(path.join(DIST, 'web/sw.js'), `// GÉNÉRÉ par tools/build_web.mjs — version ${version}
const CACHE = 'bunker-${version}';
const FILES = ${JSON.stringify(urls)};
// cache: 'reload' : chaque fichier vient du serveur, pas du cache HTTP du navigateur (sinon une nouvelle version peut garder d'anciennes images)
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// Toujours la même version complète du jeu (le cache), jamais un mélange ancien / nouveau.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request))));
});
`);
fs.writeFileSync(path.join(DIST, 'index.html'), `<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>BUNKER FAMILY</title>
<script>location.replace('web/' + location.search + location.hash);</script>
<a href="web/">BUNKER FAMILY</a>
`);
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');
fs.writeFileSync(path.join(DIST, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
const size = files.reduce((a, f) => a + fs.statSync(path.join(DIST, f)).size, 0);
console.log(`dist/ prêt : ${files.length} fichiers, ${(size / 1024).toFixed(0)} Ko, version ${version}`);
