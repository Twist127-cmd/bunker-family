// Captures PNG natives 240×280 de tous les écrans, rendues SANS navigateur (même code UI que le web).
// Sortie : captures/ (privé : contient les portraits de la famille).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { ROOT } from './lib/root.mjs';
import { App } from '../ui/app.js';
import { BTN } from '../ui/input.js';
import { W, H, toRGBA } from '../ui/gfx.js';
import { playGame } from './simulate.mjs';

const content = (await import('../web/generated/content.js')).default;
const portraits = (await import('../web/generated/portraits.js')).default;
const OUT = path.join(ROOT, 'captures');
fs.mkdirSync(OUT, { recursive: true });

export function makeApp(store = new Map()) {
  const pf = { load: (k) => store.get(k) ?? null, save: (k, v) => store.set(k, v), sfx: () => {} };
  const app = new App(content, portraits, pf);
  app.meta.speed = 3; // texte instantané pour les captures
  return app;
}
export function press(app, btn, n = 1) { for (let i = 0; i < n; i++) { app.input({ type: 'press', btn }); app.tick(16); } }
function shot(app, name, t = 1000) {
  app.tick(t); app.render(); app.tick(t);
  const fb = app.render();
  const png = new PNG({ width: W, height: H });
  toRGBA(fb, png.data);
  fs.writeFileSync(path.join(OUT, name + '.png'), PNG.sync.write(png));
  return name;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const shots = [];
  const app = makeApp();
  shots.push(shot(app, '01_titre'));
  press(app, BTN.OK); // nouvelle partie → intro
  shots.push(shot(app, '02_intro'));
  press(app, BTN.OK, 8);
  shots.push(shot(app, '02b_intro_mission'));
  press(app, BTN.OK, 2);
  shots.push(shot(app, '03_galerie'));
  press(app, BTN.RIGHT, 5); // Maëlle
  shots.push(shot(app, '04_galerie_maelle'));
  press(app, BTN.OK);
  shots.push(shot(app, '05_fiche'));
  press(app, BTN.RIGHT, 2);
  shots.push(shot(app, '06_fiche_competence'));
  press(app, BTN.LEFT, 2);
  press(app, BTN.OK);
  shots.push(shot(app, '07_confirmation'));
  app.sc.seed = 12345;
  press(app, BTN.OK);
  shots.push(shot(app, '07b_mission_1'));
  press(app, BTN.OK);
  shots.push(shot(app, '07c_mission_2'));
  press(app, BTN.OK);
  shots.push(shot(app, '08_debut_jour'));
  press(app, BTN.OK, app.sc.steps.length);
  shots.push(shot(app, '09_evenement'));
  while (app.sc.mode === 'text') press(app, BTN.OK);
  shots.push(shot(app, '10_choix'));
  press(app, BTN.OK);
  shots.push(shot(app, '11_confirmation_choix'));
  press(app, BTN.OK);
  shots.push(shot(app, '12_resultat'));
  while (app.screen === 'result') press(app, BTN.OK);
  if (app.screen === 'event') { while (app.sc.mode === 'text') press(app, BTN.OK); press(app, BTN.OK, 2); while (app.screen === 'result') press(app, BTN.OK); }
  shots.push(shot(app, '13_action_libre'));
  app.input({ type: 'long', btn: BTN.BACK });
  shots.push(shot(app, '14_pause'));
  press(app, BTN.RIGHT); press(app, BTN.OK);
  shots.push(shot(app, '15_equipe'));
  press(app, BTN.BACK); press(app, BTN.RIGHT); press(app, BTN.OK);
  shots.push(shot(app, '16_journal'));
  press(app, BTN.BACK); press(app, BTN.RIGHT); press(app, BTN.OK);
  shots.push(shot(app, '17_intrigues'));
  press(app, BTN.BACK); press(app, BTN.RIGHT); press(app, BTN.OK);
  shots.push(shot(app, '18_inventaire'));
  press(app, BTN.BACK); press(app, BTN.BACK);
  press(app, BTN.OK); // parler
  shots.push(shot(app, '19_cible'));
  press(app, BTN.OK);
  shots.push(shot(app, '20_resultat_action'));
  // fin de partie
  const g = playGame(app.C, 'martine', 777, 'prudent');
  app.game.state = g.state;
  app.onEnding();
  const nEnd = app.sc.steps.length;
  for (let i = 0; i < nEnd; i++) { shots.push(shot(app, `21_fin_${i + 1}`)); press(app, BTN.OK); }
  // nouveaux personnages : scènes forcées + écran Compagnons
  const app2 = makeApp();
  app2.game.newGame('clement', 4242); app2.route();
  for (const ev of ['abou_saucisson', 'jadis_temoin', 'mon_sous_le_lit', 'cont_porte', 'broc_arrivee']) {
    try { app2.game.devForceEvent(ev); app2.stack = []; app2.route(); shots.push(shot(app2, '30_' + ev)); } catch (e) { console.log('capture impossible', ev, e.message); }
  }
  app2.game.state.flags.connu_monstre = 1; app2.go('companions', { sel: 2 });
  shots.push(shot(app2, '31_compagnons_monstre'));
  app2.go('companions', { sel: 0 }); shots.push(shot(app2, '31_compagnons_abou'));
  app2.go('options', { sel: 4 }); shots.push(shot(app2, '32_options_difficulte'));
  // planche contact de contrôle
  const cols = 6, rows = Math.ceil(shots.length / cols);
  const sheet = new PNG({ width: cols * (W + 4), height: rows * (H + 4) });
  shots.forEach((n, k) => {
    const im = PNG.sync.read(fs.readFileSync(path.join(OUT, n + '.png')));
    PNG.bitblt(im, sheet, 0, 0, W, H, (k % cols) * (W + 4), Math.floor(k / cols) * (H + 4));
  });
  fs.writeFileSync(path.join(OUT, '_planche.png'), PNG.sync.write(sheet));
  console.log(`${shots.length} captures 240×280 → captures/`);
}
