// Serveur local minimal (aucune dépendance). Ne sert QUE web/, ui/, core/ — jamais Info/ ni les sources privées.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/root.mjs';

const PORT = +(process.env.PORT || 5173);
// --dist : sert la version en ligne préparée par tools/build_web.mjs (dist/), pour la tester avant publication
const DIST = process.argv.includes('--dist');
// --lan : joignable depuis les autres appareils du réseau local (téléphone sur le même Wi-Fi), pour tester sur un vrai téléphone
const LAN = process.argv.includes('--lan');
const BASE = DIST ? path.join(ROOT, 'dist') : ROOT;
const ALLOWED = ['web', 'ui', 'core'];
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp', '.m4a': 'audio/mp4', '.css': 'text/css; charset=utf-8', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };

const server = http.createServer((req, res) => {
  let url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (DIST && url === '/') url = '/index.html';
  else if (url === '/' || url === '/web') { res.writeHead(302, { Location: '/web/' }); res.end(); return; }
  if (url.endsWith('/')) url += 'index.html';
  const parts = url.split('/').filter((p) => p && p !== '.');
  if (parts.includes('..')) { res.writeHead(403); res.end('Interdit'); return; }
  const top = parts[0];
  const file = path.join(BASE, ...parts);
  if ((!DIST && !ALLOWED.includes(top)) || !file.startsWith(BASE + path.sep)) { res.writeHead(403); res.end('Interdit'); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('Introuvable : ' + url); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
});
server.listen(PORT, LAN ? '0.0.0.0' : '127.0.0.1', async () => {
  console.log(`\n  BUNKER FAMILY — simulateur web prêt :  http://localhost:${PORT}/\n  Mode développeur :                     http://localhost:${PORT}/web/?dev\n  (Ctrl+C pour arrêter)\n`);
  if (LAN) { const os = await import('node:os'); for (const l of Object.values(os.networkInterfaces()).flat()) if (l && l.family === 'IPv4' && !l.internal) console.log(`  Sur le téléphone (même Wi-Fi) :         http://${l.address}:${PORT}/web/tel.html?pour=marie\n`); }
});
