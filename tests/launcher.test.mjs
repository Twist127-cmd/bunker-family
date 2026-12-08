// Reproduit ce que fait « web/Lancer BUNKER FAMILY.bat » : reconstruction du contenu, serveur local,
// page accessible, fichiers privés refusés. Garantit que le lanceur reste fonctionnel après chaque modification.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { ROOT } from '../tools/lib/root.mjs';

const BAT = path.join(ROOT, 'web', 'Lancer BUNKER FAMILY.bat');

test('le lanceur existe et appelle les bonnes étapes', () => {
  assert.ok(fs.existsSync(BAT), 'web/Lancer BUNKER FAMILY.bat manquant');
  const s = fs.readFileSync(BAT, 'utf8');
  assert.match(s, /tools\\build_content\.mjs/);
  assert.match(s, /tools\\serve\.mjs/);
  assert.match(s, /localhost:5173/);
  for (const f of ['tools/build_content.mjs', 'tools/serve.mjs', 'web/index.html', 'web/main.js']) assert.ok(fs.existsSync(path.join(ROOT, f)), f + ' manquant');
});

test('reconstruction du contenu puis serveur : la page répond, les fichiers privés sont refusés', async () => {
  execFileSync(process.execPath, [path.join(ROOT, 'tools/build_content.mjs')], { cwd: ROOT, stdio: 'pipe' });
  const port = 5600 + Math.floor(Math.random() * 300);
  const srv = spawn(process.execPath, [path.join(ROOT, 'tools/serve.mjs')], { cwd: ROOT, env: { ...process.env, PORT: String(port) }, stdio: 'pipe' });
  try {
    await new Promise((res, rej) => {
      const to = setTimeout(() => rej(new Error('serveur non démarré')), 8000);
      srv.stdout.on('data', (d) => { if (String(d).includes('prêt')) { clearTimeout(to); res(); } });
      srv.on('exit', (c) => rej(new Error('serveur arrêté : ' + c)));
    });
    const get = async (u) => (await fetch(`http://127.0.0.1:${port}${u}`, { redirect: 'manual' })).status;
    assert.equal(await get('/'), 302);
    for (const u of ['/web/', '/web/main.js', '/web/tel.html', '/web/tel.js', '/web/tel.css', '/web/platform.js', '/web/generated/content.js', '/ui/app.js', '/core/engine.js']) assert.equal(await get(u), 200, u);
    for (const u of ['/Info/Pixelart.png', '/assets/source/private/contact_sheet.png', '/web/%2e%2e/Info/Pixelart.png']) assert.equal(await get(u), 403, u);
  } finally {
    srv.kill();
  }
});
