// Tests de l'interface 240×280 et des 4 boutons (sans navigateur : même code que le web).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ButtonInput, BTN } from '../ui/input.js';
import { App } from '../ui/app.js';
import { W, H } from '../ui/gfx.js';
import { wrap, measure, glyph } from '../ui/font.js';
import content from '../web/generated/content.js';
import portraits from '../web/generated/portraits.js';

function makeApp() {
  const store = new Map();
  const app = new App(content, portraits, { load: (k) => store.get(k) ?? null, save: (k, v) => store.set(k, v), sfx: () => {} });
  app.meta.speed = 3;
  app.store = store;
  return app;
}
const press = (app, b, n = 1) => { for (let i = 0; i < n; i++) { app.input({ type: 'press', btn: b }); app.tick(20); app.render(); app.tick(20); } };

test('boutons : anti-rebond, appui court, appui long ROUGE, répétition ◀ ▶', () => {
  const inp = new ButtonInput();
  const st = [false, false, false, false];
  let ev = [];
  // rebond de 10 ms ignoré
  st[BTN.OK] = true; ev.push(...inp.update(0, st)); st[BTN.OK] = false; ev.push(...inp.update(10, st)); ev.push(...inp.update(50, st));
  assert.equal(ev.length, 0, 'rebond filtré');
  // appui vert stable → un seul événement
  st[BTN.OK] = true; inp.update(100, st); ev = inp.update(130, st);
  assert.deepEqual(ev, [{ type: 'press', btn: BTN.OK }]);
  st[BTN.OK] = false; inp.update(200, st); inp.update(230, st);
  // rouge court : émis au relâchement
  st[BTN.BACK] = true; inp.update(300, st); assert.equal(inp.update(330, st).length, 0);
  st[BTN.BACK] = false; inp.update(400, st); ev = inp.update(430, st);
  assert.deepEqual(ev, [{ type: 'press', btn: BTN.BACK }]);
  // rouge long : 'long' une fois, pas de 'press' au relâchement
  st[BTN.BACK] = true; inp.update(1000, st); inp.update(1030, st);
  ev = inp.update(1700, st); assert.deepEqual(ev, [{ type: 'long', btn: BTN.BACK }]);
  assert.equal(inp.update(2000, st).length, 0);
  st[BTN.BACK] = false; inp.update(2100, st); assert.equal(inp.update(2130, st).length, 0);
  // ◀ maintenu : répétitions
  st[BTN.LEFT] = true; inp.update(3000, st); ev = inp.update(3030, st);
  let n = ev.length; for (let t = 3040; t < 4000; t += 20) n += inp.update(t, st).length;
  assert.ok(n >= 4, 'répétition automatique');
});

test('police : accents français présents, retour à la ligne dans la largeur', () => {
  for (const ch of 'àâäçéèêëîïôöùûüÿœÀÂÉÈÊÎÔÙÛÇ«»’…') assert.notEqual(glyph(ch), glyph('?'), 'glyphe manquant : ' + ch);
  const lines = wrap('« Survivre à la fin du monde, c\'est facile. Survivre à sa famille, beaucoup moins. »', 200);
  assert.ok(lines.every((l) => measure(l) <= 200));
});

test('framebuffer natif 240×280', () => {
  const app = makeApp();
  const fb = app.render();
  assert.equal(fb.px.length, W * H);
  assert.equal(W, 240); assert.equal(H, 280);
});

test('partie jouable de bout en bout uniquement avec les 4 boutons', () => {
  const app = makeApp();
  press(app, BTN.OK); // nouvelle partie
  assert.equal(app.screen, 'intro');
  press(app, BTN.OK, 10);
  assert.equal(app.screen, 'gallery');
  press(app, BTN.RIGHT, 16); press(app, BTN.OK); press(app, BTN.OK); // Martine (dernière) → fiche → incarner
  assert.equal(app.screen, 'confirmhero');
  press(app, BTN.OK);
  assert.equal(app.screen, 'mission', 'écran « Ta mission » avant le jour 1');
  press(app, BTN.OK, 2);
  assert.equal(app.game.chars[app.game.state.hero].id, 'martine');
  let guard = 0, screens = new Set();
  while (app.screen !== 'ending' && guard++ < 5000) {
    screens.add(app.screen);
    if (app.screen === 'event' && app.sc.mode === 'choices') {
      // choisir le premier choix disponible : ▶ jusqu'à un choix actif puis VERT VERT
      let k = 0; while (!app.sc.view.choices[app.sc.sel].enabled && k++ < 10) press(app, BTN.RIGHT);
      press(app, BTN.OK); press(app, BTN.OK);
    } else if (app.screen === 'free') {
      press(app, BTN.RIGHT, 2); press(app, BTN.OK); // fouiller
    } else press(app, BTN.OK);
  }
  assert.equal(app.screen, 'ending', 'fin atteinte');
  for (const s of ['daystart', 'event', 'result', 'free', 'freeres']) assert.ok(screens.has(s), 'écran visité : ' + s);
  press(app, BTN.OK, app.sc.steps.length);
  assert.equal(app.screen, 'gallery', 'rejouer immédiatement');
});

test('pause (ROUGE long), dossiers et retour', () => {
  const app = makeApp();
  press(app, BTN.OK); press(app, BTN.OK, 10); press(app, BTN.OK); press(app, BTN.OK); press(app, BTN.OK); press(app, BTN.OK, 2);
  assert.equal(app.screen, 'daystart');
  app.input({ type: 'long', btn: BTN.BACK });
  assert.equal(app.screen, 'pause');
  for (let k = 1; k <= 5; k++) {
    press(app, BTN.RIGHT); press(app, BTN.OK);
    assert.ok(['team', 'companions', 'journal', 'arcs', 'inventory'].includes(app.screen), app.screen);
    press(app, BTN.BACK);
    assert.equal(app.screen, 'pause');
  }
  press(app, BTN.RIGHT); press(app, BTN.OK); // sauvegarder
  assert.ok(app.store.get('bf_save'));
  press(app, BTN.BACK);
  assert.equal(app.screen, 'daystart');
});

test('décision confirmée non annulable ; ROUGE annule seulement la pré-sélection', () => {
  const app = makeApp();
  press(app, BTN.OK); press(app, BTN.OK, 10); press(app, BTN.OK); press(app, BTN.OK); press(app, BTN.OK); press(app, BTN.OK, 2);
  while (app.screen === 'daystart') press(app, BTN.OK);
  assert.equal(app.screen, 'event');
  while (app.sc.mode === 'text') press(app, BTN.OK);
  press(app, BTN.OK); assert.equal(app.sc.confirm, true);
  press(app, BTN.BACK); assert.equal(app.sc.confirm, false); assert.equal(app.screen, 'event');
  press(app, BTN.OK); press(app, BTN.OK);
  assert.equal(app.screen, 'result');
  press(app, BTN.BACK);
  assert.equal(app.screen, 'result', 'ROUGE ne revient pas sur la décision');
});

test('continuer une partie sauvegardée', () => {
  const app = makeApp();
  press(app, BTN.OK); press(app, BTN.OK, 10); press(app, BTN.OK); press(app, BTN.OK); press(app, BTN.OK); press(app, BTN.OK, 2);
  const day = app.game.state.day;
  const app2 = new App(content, portraits, { load: (k) => app.store.get(k) ?? null, save: () => {}, sfx: () => {} });
  assert.equal(app2.titleItems()[0].id, 'cont');
  press(app2, BTN.OK);
  assert.ok(['event', 'daystart', 'free'].includes(app2.screen));
  assert.equal(app2.game.state.day, day);
});

test('portraits : 17 personnages × 8 expressions dessinées distinctes, mapping FR/EN', async () => {
  const { EXPRESSIONS, normalizeExpr } = await import('../core/expressions.js');
  const { PortraitBank } = await import('../ui/gfx.js');
  assert.deepEqual(portraits.frames, EXPRESSIONS);
  const bank = new PortraitBank(portraits);
  for (const c of content.characters) {
    assert.ok(portraits.chars[c.id], 'portrait manquant : ' + c.id); // 17 familiaux + 6 secondaires
    const sigs = new Set(EXPRESSIONS.map((e) => Buffer.from(bank.frame(c.id, e)).toString('base64')));
    assert.equal(sigs.size, 8, c.id + ' : expressions non distinctes');
  }
  for (const [en, fr] of [['neutral', 'neutre'], ['happy', 'heureux'], ['laugh', 'hilare'], ['surprise', 'surpris'], ['suspicious', 'mefiant'], ['angry', 'furieux'], ['sad', 'triste'], ['panic', 'panique']]) assert.equal(normalizeExpr(en), fr);
});

test('voix : les 23 personnages ont une voix et chaque son de signature existe', async () => {
  const fs = await import('node:fs');
  const main = fs.readFileSync(new URL('../web/platform.js', import.meta.url), 'utf8');
  const sfxIds = new Set([...main.matchAll(/^\s+(\w+): \[\[/gm), ...main.matchAll(/ (\w+): \[\[/g)].map((m) => m[1]));
  for (const c of content.characters) {
    const v = content.voices.voices[c.id];
    assert.ok(v && v.pitch > 0, 'voix manquante : ' + c.id);
    for (const id of Object.values(v.expr || {})) assert.ok(sfxIds.has(id), `son « ${id} » inconnu (${c.id})`);
  }
  // un bip de voix est émis pendant la frappe du texte d'un personnage
  const calls = [];
  const app = new App(content, portraits, { load: () => null, save: () => {}, sfx: () => {}, voice: (v) => calls.push(v.pitch) });
  app.meta.speed = 1;
  app.game.newGame('jean_pierre', 3); app.route();
  while (app.screen === 'daystart') { app.input({ type: 'press', btn: BTN.OK }); app.tick(20); }
  for (let i = 0; i < 60; i++) app.tick(50);
  assert.ok(calls.length > 3, 'bips de voix émis : ' + calls.length);
});
