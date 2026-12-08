// Tests du moteur (node --test). Couvre le plan QA §16 du cahier des charges.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, RES } from '../core/engine.js';
import { compileContent } from '../core/content.js';
import { parseCond, parseEffects, evalExpr } from '../core/expr.js';
import { loadRawContent } from '../tools/build_content.mjs';
import { playGame, simulate } from '../tools/simulate.mjs';

const C = compileContent(loadRawContent());
const idx = (id) => C.characters.findIndex((c) => c.id === id);

// Prépare une partie et force un événement donné
function withEvent(hero, evId, seed = 42) {
  const g = new Game(C);
  g.newGame(hero, seed);
  g.startDay();
  g.devForceEvent(evId);
  return g;
}

test('casting V3 : 17 personnages, stats 1-10 totalisant 30, compétences catégorisées', () => {
  const fam = C.characters.filter((c) => !c.kind);
  assert.equal(fam.length, 17);
  for (const c of fam) {
    const v = Object.values(c.statistiques);
    assert.equal(v.length, 6, c.id);
    assert.equal(v.reduce((a, b) => a + b, 0), 30, c.id);
    assert.ok(v.every((x) => x >= 1 && x <= 10), c.id);
    assert.equal(c.points_forts.length, 3); assert.equal(c.points_faibles.length, 3);
    assert.ok(c.competence_speciale.categorie, c.id);
    assert.ok(['m', 'f'].includes(c.genre), c.id);
  }
  const ids = new Set(C.characters.map((c) => c.id));
  for (const c of fam) for (const id of [...c.liens_familiaux.map((l) => l.id), c.allie_naturel, c.rival_potentiel]) assert.ok(ids.has(id), `${c.id} → ${id} inconnu`);
  assert.ok(!fam.some((c, i) => fam.findIndex((d) => d.prenom_affiche === c.prenom_affiche) !== i), 'pas de doublon (Xavier/Nathalie)');
  const salome = C.characters.find((c) => c.id === 'salome');
  assert.deepEqual(salome.liens_familiaux.map((l) => l.id), ['louis']);
  const sacha = C.characters.find((c) => c.id === 'sacha');
  assert.ok(sacha.liens_familiaux.some((l) => l.id === 'louis' && l.type === 'fratrie'));
});

test('contenu : compile sans erreur, ≥ 3 intrigues à effets différés, ≥ 2 fins', () => {
  assert.equal(C.errors.length, 0);
  assert.ok(C.events.length >= 25);
  const arcsWithDelay = new Set(C.events.filter((e) => e.arc && JSON.stringify(e.choices).includes('schedule')).map((e) => e.arc));
  assert.ok(arcsWithDelay.size >= 3, [...arcsWithDelay].join());
  assert.ok(C.endings.length >= 10);
});

test('mini-langage : conditions et effets', () => {
  const ctx = { ident: (n) => ({ a: 3, b: 5 })[n], call: (f, a) => (f === 'max' ? Math.max(...a) : 0) };
  assert.equal(evalExpr(parseCond('a < b && !(a == 4) || 0'), ctx), 1);
  assert.equal(evalExpr(parseCond('max(a, b) * 2 - 1'), ctx), 9);
  assert.equal(parseEffects('food += 3; set("x"); rel(a, b) -= 2').length, 3);
  assert.throws(() => parseCond('a <'));
});

test('cas raviolis (§14) : A confisque → vengeance planifiée et réactivée à J+4', () => {
  const g = withEvent('clement', 'ravi_cache');
  const s = g.state, before = s.res.food, cacheur = s.cur.bind.cacheur;
  const relBefore = g.getRel(cacheur, s.hero);
  g.choose(0);
  assert.equal(s.res.food, Math.min(100, before + 15));
  assert.equal(g.getRel(cacheur, s.hero), relBefore - 4);
  const sch = s.sched.find((e) => e.ev === 'ravi_vengeance');
  assert.ok(sch, 'vengeance planifiée');
  assert.equal(sch.day, s.day + 4);
  assert.equal(sch.bind.cacheur, cacheur, 'même personnage réactivé');
  // avancer jusqu'à J+4 : l'événement planifié doit se déclencher
  g.continueAfterResult();
  let fired = false;
  for (let d = 0; d < 5 && !fired; d++) {
    while (g.state.phase === 'event' || g.state.phase === 'result') {
      if (g.state.phase === 'event') { if (g.state.cur.ev === 'ravi_vengeance') { fired = g.state.day; break; } g.choose(g.currentEvent().choices.find((c) => c.enabled).i); }
      else g.continueAfterResult();
    }
    if (fired) break;
    if (g.state.phase === 'free') g.endDay();
    if (g.state.phase === 'day_start') g.startDay();
    if (g.state.phase === 'event' && g.state.cur.ev === 'ravi_vengeance') fired = g.state.day;
  }
  assert.equal(fired, sch.day, 'déclenchée au jour prévu');
  assert.equal(g.state.cur.bind.cacheur, cacheur);
});

test('cas raviolis : C (ne rien dire) → secret puis disparition de stocks planifiée', () => {
  const g = withEvent('louis', 'ravi_cache');
  g.choose(2);
  assert.ok(g.state.flags.raviolis_secret);
  assert.ok(g.state.sched.some((e) => e.ev === 'stocks_disparus'));
});

test('un choix applique ses effets une seule fois', () => {
  const g = withEvent('marie', 'cafe_disparu');
  const m = g.state.res.morale;
  g.choose(1); // morale -4
  assert.equal(g.state.res.morale, m - 4);
  assert.throws(() => g.choose(1));
  assert.equal(g.state.res.morale, m - 4);
});

test('deux héros différents → variations réelles (option de compétence)', () => {
  const a = withEvent('eric', 'gen_tousse');
  const b = withEvent('valerie', 'gen_tousse');
  const sa = a.currentEvent().choices.filter((c) => c.skill).length;
  const sb = b.currentEvent().choices.filter((c) => c.skill).length;
  assert.equal(sa, 1, 'Éric voit « Réparer sans pièce »');
  assert.equal(sb, 0, 'Valérie ne la voit pas');
  // le rôle de réparateur n'est jamais le héros
  assert.notEqual(a.state.cur.bind.fixer, a.state.hero);
});

test('Plan B (Clément) : annule une décision une seule fois par partie', () => {
  const g = withEvent('clement', 'cafe_disparu');
  const m = g.state.res.morale;
  g.choose(1);
  assert.ok(g.canPlanB());
  g.planB();
  assert.equal(g.state.res.morale, m, 'effets annulés');
  assert.equal(g.state.phase, 'event');
  assert.ok(!g.currentEvent().choices.find((c) => c.i === 1).enabled, 'choix déjà tenté barré');
  g.choose(0);
  assert.ok(!g.canPlanB(), 'une seule fois');
  // un autre héros n'a jamais de plan B
  const h = withEvent('lise', 'cafe_disparu'); h.choose(1); assert.ok(!h.canPlanB());
});

test('sauvegarde / rechargement : état identique et suite déterministe', () => {
  const g1 = new Game(C); g1.newGame('sacha', 999);
  // jouer quelques jours
  for (let i = 0; i < 40 && g1.state.day < 6; i++) step(g1);
  const saved = g1.save();
  const g2 = new Game(C); g2.load(saved);
  assert.deepEqual(g2.state, JSON.parse(saved).state);
  for (let i = 0; i < 120 && g1.state.phase !== 'ended'; i++) { step(g1); step(g2); }
  assert.deepEqual(g2.state, g1.state, 'mêmes tirages, relations, ressources, planifications, secrets');
});
function step(g) {
  const s = g.state;
  if (s.phase === 'day_start') g.startDay();
  else if (s.phase === 'event') g.choose(g.currentEvent().choices.filter((c) => c.enabled).pop().i);
  else if (s.phase === 'result') g.continueAfterResult();
  else if (s.phase === 'free') g.doFree('fouiller');
  else if (s.phase === 'free_result') g.endDay();
}

test('tirages à clé : recharger puis refaire le même choix donne le même résultat', () => {
  const g = withEvent('pierre', 'gen_tousse', 7);
  const snap = g.save();
  const r1 = g.choose(0);
  const g2 = new Game(C); g2.load(snap);
  const r2 = g2.choose(0);
  assert.deepEqual(r1.outcome, r2.outcome);
  assert.deepEqual(r1.deltas, r2.deltas);
});

test('aucun personnage absent ne participe à une scène', () => {
  const g = new Game(C); g.newGame('xavier', 5);
  g.startDay();
  const lise = idx('lise');
  g.state.chars[lise].away = 99;
  for (let i = 0; i < 300 && g.state.phase !== 'ended'; i++) {
    if (g.state.phase === 'event') for (const v of Object.values(g.state.cur.bind)) assert.ok(v < 0 || g.present(v) || g.isExtra(v), 'rôle absent');
    if (g.state.phase === 'result') for (const r of g.state.lastResult.reactions) assert.notEqual(r.who, lise);
    step(g);
    if (g.state.chars[lise].away) g.state.chars[lise].away = 99;
  }
});

test('secret découvert via sa condition réelle (piste du café, négociation)', () => {
  const g = withEvent('maelle', 'cafe_piste');
  g.choose(1);
  assert.ok(g.state.secrets.cafe_coupable);
  assert.ok(g.state.flags.cafe_retrouve);
});

test('élection : vote déterminé par les relations', () => {
  const g = withEvent('caroline', 'pouvoir_elections');
  const { c1, c2 } = g.state.cur.bind;
  // tout le monde adore c2 et déteste c1
  for (const v of g.family) { g.setRel(v, c2, 10); g.setRel(v, c1, -10); }
  g.choose(1); // soutenir c1… mais les relations l'emportent
  assert.equal(g.state.leader, c2);
});

test('simulation : 300 parties sans erreur, bornes, gagnable ET perdable, ≥ 4 fins, aucune répétition', () => {
  const r = simulate(300, 'mix');
  assert.equal(r.errors.length, 0, r.errors.slice(0, 3).join('\n'));
  assert.equal(r.repeats, 0);
  const ends = Object.keys(r.endings);
  assert.ok(ends.length >= 4, ends.join());
  assert.ok(r.defeats > 0, 'perdable');
  assert.ok(r.n - r.defeats > 0, 'gagnable');
  assert.ok(r.avgDays > 15);
  // Rythme des intrigues : les intrigues actives vont au bout, aucune ne reste bloquée en route
  assert.ok(r.arcDonePct >= 30, `intrigues conclues ${r.arcDonePct.toFixed(0)} % (< 30 %)`);
  for (const a in r.arcsOn) if (r.arcsOn[a] >= 30) assert.ok((r.arcsDone[a] || 0) / r.arcsOn[a] >= 0.1, `intrigue ${a} conclue dans ${(100 * (r.arcsDone[a] || 0) / r.arcsOn[a]).toFixed(0)} % des parties (< 10 %)`);
  assert.ok(r.rarePct <= 12, `${r.rarePct.toFixed(0)} % d'événements quasi invisibles`);
  // Fins variées, dont la mutinerie (atteignable), et la fin par défaut minoritaire
  assert.ok(ends.length >= 14, `${ends.length} fins atteintes : ${ends.join()}`);
  assert.ok(r.endings.mutinerie > 0, 'fin « mutinerie » jamais atteinte');
  assert.ok((r.endings.survivants || 0) / r.n < 0.4, `fin par défaut ${(100 * (r.endings.survivants || 0) / r.n).toFixed(0)} %`);
  // Variété d'une partie à la suivante (mémoire des parties récentes)
  assert.ok(r.simEvPct < 12, `scènes tirées communes d'une partie à l'autre : ${r.simEvPct.toFixed(0)} %`);
  assert.ok(r.simArcsPct < 15, `intrigues secondaires communes d'une partie à l'autre : ${r.simArcsPct.toFixed(0)} %`);
});

test('mémoire des parties récentes : autres intrigues et autres scènes, conservée dans la sauvegarde', () => {
  const heroes = C.characters.filter((c) => !c.kind).map((c) => c.id);
  let sameArcs = 0, sameArcsMem = 0, total = 0;
  for (let k = 0; k < 40; k++) {
    const seed = (k * 7919 + 1) >>> 0;
    const g1 = playGame(C, heroes[k % heroes.length], seed, 'mix');
    const recent = Game.recentFrom([g1.recentSummary()]);
    const sec = (g) => g.state.arcsOn.filter((a) => !C.arcsById[a].always && !C.arcsById[a].locked);
    const a1 = new Set(sec(g1));
    const fresh = new Game(C); fresh.newGame(heroes[(k + 1) % heroes.length], seed + 1);
    const mem = new Game(C); mem.newGame(heroes[(k + 1) % heroes.length], seed + 1, { recent });
    sameArcs += sec(fresh).filter((a) => a1.has(a)).length;
    sameArcsMem += sec(mem).filter((a) => a1.has(a)).length;
    total += sec(mem).length;
    // une scène vue à la partie précédente pèse moins au tirage
    const ev = C.events.find((e) => !e.arc && !e.fallback && e.prio === 0 && recent[0].events.includes(e.id));
    if (ev) assert.ok(mem.drawWeight(ev, true) < fresh.drawWeight(ev, true), ev.id);
    if (k === 0) { const g2 = new Game(C); g2.load(mem.save()); assert.deepEqual(g2.state.recent, mem.state.recent); }
  }
  assert.ok(sameArcsMem < sameArcs / 2, `intrigues reprises : ${sameArcsMem} avec mémoire contre ${sameArcs} sans`);
  assert.ok(sameArcsMem / total < 0.15, `${sameArcsMem}/${total} intrigues reprises de la partie précédente`);
});

test('réveillon : la fête programme le lendemain et conclut l\'intrigue', () => {
  const g = new Game(C);
  g.newGame('eric', 7);
  g.state.arcsOn.push('reveillon');
  g.state.arcs.reveillon = 1;
  g.state.day = 8;
  g.startDay();
  g.devForceEvent('rev_fete');
  const v = g.currentEvent();
  g.choose(v.choices.find((c) => c.enabled).i);
  assert.ok(g.arcDone('reveillon'), 'intrigue du réveillon conclue');
  assert.ok(g.state.sched.some((e) => e.ev === 'rev_lendemain'), 'lendemain programmé');
});

test('variantes de texte : pas de répétition tant qu\'il reste des formulations neuves', () => {
  const g = new Game(C); g.newGame('eric', 3);
  const v = ['a', 'b', 'c'];
  const seen = [g.variant('K', v), g.variant('K', v), g.variant('K', v)];
  assert.equal(new Set(seen).size, 3, 'les 3 variantes avant toute répétition');
  assert.ok(v.includes(g.variant('K', v)));
  // reproductible après sauvegarde
  const g2 = new Game(C); g2.load(g.save());
  assert.equal(g2.variant('K', v), g.variant('K', v));
});

test('dialogues : répétition des répliques < 15 % par partie (simulation 150 parties)', () => {
  const r = simulate(150, 'mix');
  assert.equal(r.errors.length, 0);
  assert.ok(r.lineRepeatPct < 15, `répétition ${r.lineRepeatPct.toFixed(1)} %`);
  assert.ok(r.worstDup <= 4, `pire réplique ${r.worstDup}×`);
});

test('épilogues personnalisés ajoutés à la fin', () => {
  const g = playGame(C, 'louis', 4242, 'mix');
  const base = C.endingsById[g.state.ending.id].text.length;
  assert.ok(g.state.ending.pages.length > base, 'au moins une variante d\'épilogue');
});

test('6 nouveaux personnages : disponibilité initiale et non jouables', () => {
  const g = new Game(C); g.newGame('clement', 11);
  const st = (id) => g.state.chars[C.characters.findIndex((c) => c.id === id)].st;
  assert.equal(st('abou'), 'present'); assert.equal(st('jadis'), 'present');
  assert.equal(st('monstre'), 'cache');
  for (const id of ['contamine', 'leonie', 'brocanteur']) assert.equal(st(id), 'dehors');
  assert.equal(g.presentList().length, 17, 'les rôles génériques ne concernent que la famille');
  assert.ok(g.extrasPresent().every((i) => ['abou', 'jadis'].includes(C.characters[i].id)));
  assert.throws(() => new Game(C).newGame('abou', 1), /non jouable/);
  assert.ok(g.state.arcsOn.includes('monstre'), 'le monstre est présent dans toutes les parties');
});

test('apparitions cohérentes : visiteurs seulement après leur arrivée, monstre montré seulement à sa découverte', () => {
  const idx = (id) => C.characters.findIndex((c) => c.id === id);
  const outs = ['contamine', 'leonie', 'brocanteur'].map(idx), mon = idx('monstre');
  let checkedEvents = 0;
  for (let k = 0; k < 120; k++) {
    playGame(C, C.characters.filter((c) => !c.kind)[k % 17].id, (k * 2654435761) >>> 0, 'mix', {
      everyStep(g) {
        const s = g.state;
        if (s.phase === 'event' && s.cur) {
          const ev = C.eventsById[s.cur.ev];
          for (const [rn, spec] of ev.roleList) {
            const i = s.cur.bind[rn];
            if (i === undefined || i < 0 || !g.isExtra(i)) continue;
            const ok = spec.states ? spec.states.includes(s.chars[i].st) : g.present(i);
            assert.ok(ok, `${ev.id} : ${C.characters[i].id} lié dans l'état ${s.chars[i].st}`);
          }
          // le visage du monstre n'apparaît qu'au moment (ou après) de sa découverte
          if (ev.speaker && s.cur.bind[ev.speaker] === mon && !s.flags.connu_monstre) assert.ok(['mon_sous_le_lit', 'mon_vengeance', 'crise_monstre_libre'].includes(ev.id), 'monstre montré trop tôt : ' + ev.id);
          checkedEvents++;
        }
        if (s.phase === 'result' && s.lastResult && s.lastResult.reactions) {
          for (const r of s.lastResult.reactions) if (outs.includes(r.who)) assert.equal(s.chars[r.who].st, 'invite', 'un visiteur absent ne réagit pas');
        }
      },
    });
  }
  assert.ok(checkedEvents > 1000);
});

test('difficulté : Tranquille < Normale < Survie, niveau conservé dans la sauvegarde, distribution des rôles stable', () => {
  const heroes = C.characters.filter((c) => !c.kind).map((c) => c.id);
  const defeats = {};
  for (const d of ['tranquille', 'normale', 'survie']) {
    defeats[d] = 0;
    for (let k = 0; k < 90; k++) {
      const g = new Game(C);
      g.newGame(heroes[k % heroes.length], (k * 2654435761 + 17) >>> 0, { difficulty: d });
      assert.equal(g.state.diff, d);
      const p = playGame(C, heroes[k % heroes.length], (k * 2654435761 + 17) >>> 0, 'prudent', { difficulty: d });
      if (p.state.ending.defeat) defeats[d]++;
    }
  }
  assert.ok(defeats.tranquille < defeats.normale && defeats.normale < defeats.survie, JSON.stringify(defeats));
  const g = new Game(C);
  g.newGame('marie', 42, { difficulty: 'survie' });
  const g2 = new Game(C); g2.load(g.save());
  assert.equal(g2.state.diff, 'survie');
  assert.deepEqual(g2.state.cast, {});
});
