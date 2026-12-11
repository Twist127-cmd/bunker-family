// Compilation + validation du contenu déclaratif (JSON) en structures prêtes à exécuter.
import { parseCond, parseEffects } from './expr.js';
import { fnv1a } from './rng.js';
import { isExpr } from './expressions.js';

function walk(node, fn) {
  if (!Array.isArray(node)) return;
  fn(node);
  for (const x of node) if (Array.isArray(x)) walk(x, fn);
}

export function compileContent(raw) {
  const errors = [];
  const where = (w, f) => { try { return f(); } catch (e) { errors.push(`${w} : ${e.message}`); return null; } };
  const C = { __compiled: true };
  C.characters = raw.characters;
  C.balance = raw.balance;
  C.arcs = raw.arcs;
  C.arcsById = Object.fromEntries(raw.arcs.map((a) => [a.id, a]));
  C.secrets = raw.secrets;
  C.secretsById = Object.fromEntries(raw.secrets.map((s) => [s.id, s]));
  C.intro = raw.intro;
  C.music = raw.music || {};
  C.voices = raw.voices || { default: {}, voices: {} };
  C.cadeau = raw.cadeau || {};
  C.ambiances = raw.ambiances || {};
  C.ui = raw.ui || {};
  const charIds = new Set(raw.characters.map((c) => c.id));

  const schedTargets = [];
  const usedSecrets = [];
  const scanEffects = (eff, w) => {
    for (const st of eff || []) walk(st, (n) => {
      if (n[0] === 'call' && n[1] === 'schedule' && n[2][0] && n[2][0][0] === 'str') schedTargets.push([n[2][0][1], w]);
      if (n[0] === 'call' && n[1] === 'secret' && n[2][0] && n[2][0][0] === 'str') usedSecrets.push([n[2][0][1], w]);
      if (n[0] === 'call' && (n[1] === 'unlockArc' || n[1] === 'arcOn') && n[2][0] && n[2][0][0] === 'str' && !C.arcsById[n[2][0][1]]) errors.push(`${w} : intrigue inconnue ${n[2][0][1]}`);
    });
  };

  C.events = [];
  const seen = new Set();
  for (const ev of raw.events) {
    const w = 'événement ' + ev.id;
    if (seen.has(ev.id)) errors.push(`${w} : identifiant dupliqué`);
    seen.add(ev.id);
    if (ev.arc && !C.arcsById[ev.arc]) errors.push(`${w} : intrigue inconnue ${ev.arc}`);
    const roleList = Object.entries(ev.roles || {}).map(([rn, spec]) => {
      if (spec.id && !charIds.has(spec.id)) errors.push(`${w} : personnage inconnu ${spec.id}`);
      for (const id of spec.any || []) if (!charIds.has(id)) errors.push(`${w} : personnage inconnu ${id}`);
      return [rn, { ...spec, condC: where(`${w}.roles.${rn}`, () => parseCond(spec.cond)) }];
    });
    if (!Array.isArray(ev.text) || !ev.text.length) errors.push(`${w} : texte manquant`);
    if (!ev.choices || ev.choices.length < 1) errors.push(`${w} : aucun choix`);
    const choices = (ev.choices || []).map((ch, i) => {
      const cw = `${w}#${i}`;
      const c = {
        ...ch,
        skill: ch.skill ? [].concat(ch.skill) : null,
        condC: where(cw + '.cond', () => parseCond(ch.cond)),
        reqC: where(cw + '.req', () => parseCond(ch.req)),
        effectsC: where(cw + '.effects', () => parseEffects(ch.effects)) || [],
      };
      scanEffects(c.effectsC, cw);
      for (const br of ['success', 'fail']) if (ch[br]) {
        c[br] = { ...ch[br], effectsC: where(`${cw}.${br}`, () => parseEffects(ch[br].effects)) || [] };
        scanEffects(c[br].effectsC, cw + '.' + br);
      }
      if (ch.check && !ch.success && !ch.fail) errors.push(`${cw} : test sans issue`);
      return c;
    });
    const e = {
      ...ev, prio: ev.prio ?? (ev.arc ? 1 : 0), weight: ev.weight ?? 10, roleList, choices,
      condC: where(w + '.cond', () => parseCond(ev.cond)),
      expireC: ev.expire ? where(w + '.expire', () => parseEffects(ev.expire)) : null,
    };
    if (e.expireC) scanEffects(e.expireC, w + '.expire');
    if (e.speaker && !(ev.roles || {})[e.speaker]) errors.push(`${w} : speaker « ${e.speaker} » n'est pas un rôle`);
    C.events.push(e);
  }
  C.eventsById = Object.fromEntries(C.events.map((e) => [e.id, e]));

  const compileList = (list, kind) => list.map((r, i) => {
    const w = `${kind} ${r.key || r.id || i}`;
    if (r.who && !charIds.has(r.who)) errors.push(`${w} : personnage inconnu ${r.who}`);
    const o = { ...r, key: r.key || `${kind}${i}`, prio: r.prio ?? 1, condC: where(w + '.cond', () => parseCond(r.cond)), effectsC: where(w + '.effects', () => parseEffects(r.effects)) || [] };
    scanEffects(o.effectsC, w);
    return o;
  });
  C.reactions = compileList(raw.reactions, 'réaction');
  C.initiatives = compileList(raw.initiatives, 'initiative');
  C.talk = compileList(raw.talk, 'réplique');
  C.endings = compileList(raw.endings, 'fin').sort((a, b) => b.prio - a.prio);
  C.endingsById = Object.fromEntries(C.endings.map((e) => [e.id, e]));
  C.epilogues = compileList(raw.epilogues || [], 'épilogue').sort((a, b) => b.prio - a.prio);
  if (!C.endingsById.survivants) errors.push('fin « survivants » (par défaut) manquante');
  for (const [t, w] of schedTargets) if (!C.eventsById[t]) errors.push(`${w} : schedule vers événement inconnu ${t}`);
  for (const [t, w] of usedSecrets) if (!C.secretsById[t]) errors.push(`${w} : secret non déclaré ${t}`);
  for (const ev of C.events) if (ev.scheduledOnly && !ev.scheduledBy && !schedTargets.some(([t]) => t === ev.id)) errors.push(`événement ${ev.id} : scheduledOnly mais jamais planifié`);

  // toutes les expressions citées doivent exister dans les planches officielles
  const chk = (e, w) => { if (e !== undefined && !isExpr(e)) errors.push(`${w} : expression inconnue « ${e} »`); };
  for (const e of C.events) { chk(e.expr, e.id); e.choices.forEach((c, i) => { chk(c.expr, e.id + '#' + i); chk(c.success?.expr, e.id + '#' + i); chk(c.fail?.expr, e.id + '#' + i); }); }
  for (const r of [...C.reactions, ...C.initiatives, ...C.talk]) chk(r.expr, r.key);
  C.errors = errors;
  C.hash = fnv1a(JSON.stringify(raw.events.map((e) => e.id)) + raw.events.length);
  if (errors.length && !raw.__lenient) {
    const err = new Error('Contenu invalide :\n  - ' + errors.join('\n  - '));
    err.errors = errors;
    throw err;
  }
  return C;
}
