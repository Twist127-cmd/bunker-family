// Format binaire ESP32 (BFC1) : relecture exacte du contenu et équivalence du bytecode avec le moteur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../core/engine.js';
import { compileContent } from '../core/content.js';
import { evalExpr, execStatements } from '../core/expr.js';
import { runBytecode } from '../core/bytecode.js';
import { loadRawContent } from '../tools/build_content.mjs';
import { encodeBFC, decodeBFC } from '../tools/lib/bfc.mjs';
import { playGame } from '../tools/simulate.mjs';

const raw = loadRawContent();
const C = compileContent(raw);
const enc = encodeBFC(raw);
const dec = decodeBFC(enc.buf);

test('taille du binaire < 200 Ko et < 50 % du JSON', () => {
  assert.ok(enc.buf.length < 200 * 1024, `${enc.buf.length} octets`);
  assert.ok(enc.buf.length < JSON.stringify(enc.content).length / 2);
});

test('relecture exacte : chaque valeur du contenu est retrouvée (expressions → bytecode)', () => {
  let n = 0, nbc = 0;
  const cmp = (a, b, path) => {
    if (b && typeof b === 'object' && b.__bc !== undefined) {
      assert.equal(typeof a, 'string', path);
      assert.equal(enc.exprSources[b.__bc].src, a, path);
      nbc++; return;
    }
    if (Array.isArray(a)) { assert.ok(Array.isArray(b), path); assert.equal(a.length, b.length, path); a.forEach((x, i) => cmp(x, b[i], path + '.' + i)); return; }
    if (a && typeof a === 'object') { assert.deepEqual(Object.keys(b), Object.keys(a), path); for (const k in a) cmp(a[k], b[k], path + '.' + k); return; }
    assert.equal(b, a, path); n++;
  };
  cmp(enc.content, dec.root, 'racine');
  assert.ok(n > 5000 && nbc > 1000, `${n} valeurs, ${nbc} expressions`);
});

// Index des blocs de bytecode par chemin (lu depuis le binaire décodé)
const bcAt = (obj, key) => obj && obj[key] && obj[key].__bc !== undefined ? dec.codes[obj[key].__bc] : null;
const run = (code, ctx) => runBytecode(code, dec.symbols, dec.funcs, ctx);

test('bytecode ≡ moteur : conditions et effets identiques sur des parties simulées', () => {
  let conds = 0, effs = 0;
  for (let k = 0; k < 40; k++) {
    playGame(C, C.characters.filter((c) => !c.kind)[k % 17].id, (k * 2654435761) >>> 0, 'mix', {
      everyStep(g) {
        const s = g.state;
        if (s.phase !== 'event' || !s.cur) return;
        // 1) toutes les conditions d'événements, avec des rôles affectés dans l'état courant
        if (s.day % 3 === 0) {
          C.events.forEach((ev, i) => {
            const bind = g.bindRoles(ev, {});
            if (!bind) return;
            const code = bcAt(dec.root.events[i], 'cond');
            if (!ev.condC || !code) return;
            const a = evalExpr(ev.condC, g.ctx(bind, null, ev.id)) ? 1 : 0;
            const b = run(code, g.ctx(bind, null, ev.id)) ? 1 : 0;
            assert.equal(b, a, `condition ${ev.id} (J${s.day})`);
            conds++;
          });
        }
        // 2) effets de chaque choix de l'événement courant, appliqués sur deux copies de l'état
        const ev = C.eventsById[s.cur.ev], ei = C.events.indexOf(ev);
        ev.choices.forEach((ch, ci) => {
          const code = bcAt(dec.root.events[ei].choices[ci], 'effects');
          if (!code) return;
          const save = g.save();
          const g1 = new Game(C); g1.load(save); const g2 = new Game(C); g2.load(save);
          const origin = `${ev.id}#${ci}@J${s.day}`;
          execStatements(ch.effectsC, g1.ctx(s.cur.bind, {}, origin));
          run(code, g2.ctx(s.cur.bind, {}, origin));
          assert.equal(JSON.stringify(g2.state), JSON.stringify(g1.state), `effets ${ev.id}#${ci}`);
          effs++;
        });
      },
    });
  }
  assert.ok(conds > 2000 && effs > 500, `${conds} conditions, ${effs} effets comparés`);
});
