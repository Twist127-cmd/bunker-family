// Exporte le contenu COMPILÉ (core/content.js) en tables C pour le moteur du firmware (firmware/bunker_fw).
// Sorties (PRIVÉES : textes de la famille) : firmware/bunker_fw/main/generated/bf_data.h, bf_data.c
// Conditions / effets : MÊME bytecode que core/bytecode.js (équivalence avec le moteur JS testée par
// tests/content_bin.test.mjs). Les noms deviennent des symboles (index dans bf_sym[]).
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/root.mjs';
import { compileContent } from '../core/content.js';
import { loadRawContent } from './build_content.mjs';
import { compileBytecode, Symbols } from '../core/bytecode.js';
import { RES, STATS } from '../core/engine.js';
import { EXPRESSIONS } from '../core/expressions.js';

const raw = loadRawContent();
raw.characters = raw.characters.map(({ photo_source, _trace, ...c }) => c);
const C = compileContent(raw);

// ── Fonctions du mini-langage : ordre FIGÉ (le moteur C utilise les constantes F_*) ──
export const FUNCS = ['flag', 'counter', 'arc', 'arcOn', 'dominant', 'seen', 'seenAgo', 'pending', 'rel', 'stat', 'hp', 'mood', 'present',
  'bound', 'tag', 'is', 'isHero', 'heroIs', 'heroSkill', 'skillCat', 'item', 'secret', 'status', 'mem', 'relAvg', 'st', 'attr', 'extrasCount',
  'min', 'max', 'abs', 'char', 'chance', 'relm', 'set', 'unset', 'schedule', 'cancel', 'journal', 'memory', 'forget', 'injure', 'sicken', 'heal',
  'away', 'allMood', 'relAll', 'unlockArc', 'endGame', 'sfx', 'setSt', 'skillUsed', 'cooldown', 'election'];
export const ATTRS = ['hp', 'mood', 'away', 'blesse', 'malade', 'cd', 'uses', 'lastSkill', 'talked', 'faim', 'fatigue', 'confiance'];
// Noms utilisés directement par le code du moteur (engine.js, skills.js, actions.js)
const ENGINE_NAMES = ['', ...RES, 'day', 'hero', 'leader', 'present_count', 'none', 'x', 'ami', 'rival',
  'present', 'invite', 'cache', 'dehors', 'parti', 'chasse', 'hostile', ...STATS, ...ATTRS, ...EXPRESSIONS,
  'ordinateur_actif', 'rationnement_elec', 'potager', 'plan_b_utilise', 'panne_active', 'bruit', 'stocks_audites', 'raviolis_secret',
  'cafe_disparu', 'cafe_retrouve', 'piece_ouverte', 'cle_rouillee', 'cafe', 'chocolat', 'piles', 'medicaments', 'pieces', 'bibelot',
  'dictaphone', 'fauteuil', 'trophee', 'nain_jardin', 'cables', 'cache_raviolis', 'derniere_tablette', 'ordinateur', 'faim_jours',
  'soif_jours', 'moral_bas_jours', 'campagne', 'votes_gagnant', 'votes_total', 'piece', 'bruit_inquietant', 'accusation', 'trahison',
  'confiscation', 'insulte', 'rumeur', 'plan', 'cook', 'reconcile'];

const syms = new Symbols(), funcs = new Symbols();
for (const f of FUNCS) funcs.id(f);
for (const n of ENGINE_NAMES) syms.id(n);
for (const c of C.characters) syms.id(c.id);
for (const e of C.events) syms.id(e.id);
for (const a of C.arcs) syms.id(a.id);
for (const s of C.secrets) syms.id(s.id);
for (const e of C.endings) syms.id(e.id);

// ── Bytecode ──
const codes = [];
// On compile à partir des AST déjà parsés par compileContent (condC / effectsC)
const cond = (condC) => (condC ? (codes.push(compileBytecode(condC, false, syms, funcs)), codes.length - 1) : 'NONE16');
const eff = (effC) => (effC && effC.length ? (codes.push(compileBytecode(effC, true, syms, funcs)), codes.length - 1) : 'NONE16');

// ── Chaînes C ──
const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029);
const cs = (s) => (s === undefined || s === null ? 'NULL' : JSON.stringify(String(s)).split(LS).join(' ').split(PS).join(' ').replace(/\?\?/g, '?\\?'));
const sym = (s) => (s === undefined || s === null ? 'NONE16' : syms.id(String(s)));
const charIdx = Object.fromEntries(C.characters.map((c, i) => [c.id, i]));
const ci = (id) => (id === undefined || id === null ? -1 : charIdx[id] ?? -1);
const arcIdx = Object.fromEntries(C.arcs.map((a, i) => [a.id, i]));

// ── Variantes de texte : un compteur par formulation (clé = même clé que pickVariant côté JS) ──
const vslots = [], vstr = [];
let cbase = 0;
const txt = (val, key) => {
  if (Array.isArray(val)) {
    vslots.push({ key, cbase, n: val.length, sbase: vstr.length });
    cbase += val.length; for (const s of val) vstr.push(s);
    return `{NULL, ${vslots.length - 1}}`;
  }
  return `{${cs(val ?? '')}, NONE16}`;
};

let out = '';            // définitions (bf_data.c)
let uid = 0;
const arr = (type, items, prefix = 'a') => { if (!items.length) return 'NULL'; const n = `${prefix}${uid++}`; out += `static const ${type} ${n}[${items.length}] = {${items.join(', ')}};\n`; return n; };
const symList = (list) => arr('uint16_t', (list || []).map((x) => sym(x)), 'sl');

// ── Personnages ──
const { App } = await import('../ui/app.js');
const P = (await import('../web/generated/portraits.js')).default;
const pids = Object.keys(P.chars || {});
const sheetCtx = { C, game: { state: null }, sc: { pick: true } };
const WAVE = { square: 'WAVE_SQUARE', sine: 'WAVE_SINE', sawtooth: 'WAVE_SAWTOOTH', triangle: 'WAVE_TRIANGLE' };
const VOICES = C.voices || { default: {}, voices: {} };
const voiceOf = (id) => {
  const v = { ...VOICES.default, ...((VOICES.voices || {})[id] || {}) };
  return `{${v.pitch || 330}, ${WAVE[v.wave] || 'WAVE_SQUARE'}, ${Math.round((v.var || 0) * 100)}, ${v.ms || 45}, ${v.every || 3}, ${Math.round((v.vol ?? 0.5) * 100)}, {${EXPRESSIONS.map((e) => cs((v.expr || {})[e])).join(', ')}}}`;
};
const KIND ={ undefined: 'KIND_FAMILY', animal: 'KIND_ANIMAL', creature: 'KIND_CREATURE', exterieur: 'KIND_EXTERIEUR' };
const LINK = { partenaire: 'LINK_PARTENAIRE', enfant: 'LINK_ENFANT', parent: 'LINK_PARENT' };
const charDefs = C.characters.map((c) => {
  const sk = c.competence_speciale || {};
  const pages = App.prototype.sheetPages.call(sheetCtx, c, C.characters.indexOf(c));
  const links = arr('link_t', (c.liens_familiaux || []).map((l) => `{${ci(l.id)}, ${LINK[l.type] || 'LINK_AUTRE'}, ${l.certitude === 'certaine' ? 1 : 0}}`), 'lk');
  return `{${cs(c.id)}, ${sym(c.id)}, ${cs(c.prenom_affiche)}, ${cs(c.nom || '')}, ${cs(c.surnom_satirique || '')}, ${cs(c.phrase_culte || '')}, ${c.genre === 'f' ? 1 : 0}, ${KIND[c.kind]}, ${c.kind ? sym({ present: 'present', cache: 'cache', dehors: 'dehors' }[c.disponibilite] || 'dehors') : sym('present')}, {${STATS.map((s) => (c.statistiques || {})[s] ?? 0).join(',')}}, ${(c.tags || []).length}, ${symList(c.tags)}, ${sym(sk.categorie || '')}, ${cs(sk.nom || '')}, ${sk.cooldown_jours || 0}, ${sk.utilisations_max || 0}, ${(c.liens_familiaux || []).length}, ${links}, ${ci(c.allie_naturel)}, ${ci(c.rival_potentiel)}, ` +
    `${cs(c.description || '')}, ${pages.length}, ${arr('char *const', pages.map((p) => cs(p.h)), 'ph')}, ${arr('char *const', pages.map((p) => cs(p.t)), 'pt')}, ${pids.indexOf(c.id)}, ${voiceOf(c.id)}}`;
});

// ── Événements ──
const PICK = (p) => {
  if (p === undefined) return ['PICK_NONE', 0];
  const [k, a] = p.split(':');
  if (k === 'random') return ['PICK_RANDOM', 0];
  if (k === 'max' || k === 'min') return [k === 'max' ? 'PICK_MAX' : 'PICK_MIN', STATS.indexOf(a)];
  if (k === 'maxrel' || k === 'minrel') return [k === 'maxrel' ? 'PICK_MAXREL' : 'PICK_MINREL', a ? sym(a) : 'NONE16'];
  if (k === 'lowmood') return ['PICK_LOWMOOD', 0];
  return ['PICK_OTHER', 0];
};
const x100 = (v) => Math.round((v || 0) * 100);
const evDefs = C.events.map((e) => {
  const roles = arr('role_t', e.roleList.map(([rn, sp]) => {
    const [pk, pa] = PICK(sp.pick);
    const any = sp.any ? arr('int8_t', sp.any.map(ci), 'an') : 'NULL';
    return `{${sym(rn)}, ${sp.hero ? 1 : 0}, ${sp.optional ? 1 : 0}, ${sp.allowHero ? 1 : 0}, ${sp.id ? ci(sp.id) : -1}, ${(sp.any || []).length}, ${any}, ${(sp.states || []).length}, ${symList(sp.states)}, ${cond(sp.condC)}, ${pk}, ${pa}}`;
  }), 'ro');
  const branch = (b, key) => (b ? `&(const branch_t){${txt(b.text, key)}, ${eff(b.effectsC)}, ${sym(b.expr)}, ${sym(b.speaker)}}` : 'NULL');
  const choices = arr('choice_t', e.choices.map((ch, i) => {
    const k = ch.check;
    return `{${cs(ch.label || '')}, ${cond(ch.condC)}, ${cond(ch.reqC)}, ${cs(ch.reqText)}, ${(ch.skill || []).length}, ${symList(ch.skill)}, ${eff(ch.effectsC)}, ` +
      `${k ? 1 : 0}, ${k && k.who && k.who !== 'hero' ? sym(k.who) : 'NONE16'}, ${k ? STATS.indexOf(k.stat) : -1}, ${k ? x100(k.dc) : 0}, ${k ? x100(k.bonus) : 0}, ` +
      `${branch(ch.success, 'BR:' + e.id + ':' + i + 'ok')}, ${branch(ch.fail, 'BR:' + e.id + ':' + i + 'ko')}, ${txt(ch.text, 'CH:' + e.id + ':' + i)}, ${sym(ch.expr)}, ${sym(ch.speaker)}, ${(ch.tags || []).length}, ${symList(ch.tags)}}`;
  }), 'ch');
  const pages = arr('txt_t', e.text.map((t, k) => txt(t, 'EV:' + e.id + ':' + k)), 'pg');
  return `{${cs(e.id)}, ${sym(e.id)}, ${cs(e.title)}, ${cs(e.cat)}, ${cs(e.bg)}, ${cs(e.sfx)}, ${e.prio}, ${e.weight}, ${e.once ? 1 : 0}, ${e.scheduledOnly ? 1 : 0}, ${e.fallback ? 1 : 0}, ${e.cooldown || 0}, ${e.dayMin || 0}, ${e.dayMax || 0}, ${e.arc ? arcIdx[e.arc] : -1}, ${cond(e.condC)}, ${e.expireC ? eff(e.expireC) : 'NONE16'}, ${sym(e.speaker)}, ${sym(e.expr)}, ${(e.tags || []).length}, ${symList(e.tags)}, ${e.text.length}, ${pages}, ${e.roleList.length}, ${roles}, ${e.choices.length}, ${choices}}`;
});

const reactDefs = C.reactions.map((r) => `{${cs(r.key)}, ${r.who ? ci(r.who) : -1}, ${(r.on || []).length}, ${symList(r.on)}, ${r.prio}, ${r.cooldown ?? 2}, ${cond(r.condC)}, ${eff(r.effectsC)}, ${txt(r.line, 'R:' + r.key)}, ${sym(r.expr)}}`);
const initDefs = C.initiatives.map((r) => `{${cs(r.key)}, ${ci(r.who)}, ${r.prio}, ${r.cooldown || 0}, ${cond(r.condC)}, ${eff(r.effectsC)}, ${txt(r.text, 'I:' + r.key)}, ${sym(r.expr)}, ${(r.states || []).length}, ${symList(r.states)}, ${r.anonymous ? 1 : 0}}`);
const talkDefs = C.talk.map((r) => `{${cs(r.key)}, ${r.who ? ci(r.who) : -1}, ${r.prio}, ${cond(r.condC)}, ${eff(r.effectsC)}, ${txt(r.text, 'T:' + r.key)}, ${sym(r.expr)}, ${r.once ? 1 : 0}}`);
const endDefs = C.endings.map((e) => `{${cs(e.id)}, ${sym(e.id)}, ${e.prio}, ${e.early ? 1 : 0}, ${e.defeat ? 1 : 0}, ${cond(e.condC)}, ${cs(e.title)}, ${cs(e.reason || '')}, ${e.text.length}, ${arr('char *const', e.text.map(cs), 'et')}}`);
const epiDefs = C.epilogues.map((e) => `{${cs(e.key)}, ${cond(e.condC)}, ${txt(e.text, 'E:' + e.key)}}`);
const arcDefs = C.arcs.map((a) => `{${cs(a.id)}, ${sym(a.id)}, ${cs(a.titre)}, ${a.always ? 1 : 0}, ${a.locked ? 1 : 0}, ${a.expressKeep ? 1 : 0}, ${a.etapes.length}, ${arr('char *const', a.etapes.map(cs), 'es')}}`);
const secretDefs = C.secrets.map((s) => `{${cs(s.id)}, ${sym(s.id)}, ${cs(s.titre)}, ${cs(s.indice || '')}}`);
const introDefs = C.intro.map((p) => `{${cs(p.time)}, ${cs(p.text)}, ${cs(p.bg)}}`);
// Musique : « NOTE+octave/durée » → numéro MIDI + durée en croches (même conversion que web/main.js)
const NOTE = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const midi = (n) => { const m = /^([A-G]#?)(\d)$/.exec(n); return m ? NOTE[m[1]] + (+m[2] + 1) * 12 : 0; };
const TRACKS = Object.keys(C.music || {});
const musicDefs = TRACKS.map((id) => {
  const t = C.music[id];
  const vs = t.voices.slice(0, 2).map((v) => {
    const seq = v.notes.trim().split(/\s+/).map((x) => { const [n, d] = x.split('/'); return [n === '-' ? 0 : midi(n), +d || 1]; });
    return `{${WAVE[v.wave] || 'WAVE_SQUARE'}, ${Math.round((v.vol ?? 0.5) * 100)}, ${seq.length}, ${arr('uint8_t', seq.map((s) => s[0]), 'mn')}, ${arr('uint8_t', seq.map((s) => s[1]), 'md')}}`;
  });
  return `{${cs(id)}, ${t.bpm}, ${t.loop ? 1 : 0}, ${vs.length}, {${vs.join(', ')}}}`;
});
const AMB = { room: 'AMB_ROOM', hum: 'AMB_HUM', drip: 'AMB_DRIP', static: 'AMB_STATIC', wind: 'AMB_WIND' };
const ambDefs = Object.entries(C.ambiances || {}).map(([bg, a]) => `{${cs(bg)}, ${AMB[a.type] || 'AMB_ROOM'}, ${a.freq || 300}, ${Math.round((a.vol ?? 0.3) * 100)}}`);
const famIds = C.characters.filter((c) => !c.kind).map((c) => c.id);

// ── Équilibrage ──
const B = C.balance;
const diffIds = Object.keys(B.difficulty || {}).filter((k) => !k.startsWith('_'));
const balance = `{
  {${RES.map((r) => B.start[r]).join(',')}}, {${RES.map((r) => B.upkeep[r]).join(',')}}, {${RES.map((r) => B.crisis[r]).join(',')}},
  ${B.maxEventsPerDay}, ${B.maxInitiatives}, ${B.maxReactions},
  {${B.arcsSecondary.join(',')}}, {${(B.expressArcsSecondary || B.arcsSecondary).join(',')}}, ${B.expressAlwaysArcs || 0},
  ${B.secondaryChance || 0}, ${B.secondaryDayMin || 3}, ${B.expressSecondary || 90},
  ${x100(B.expressUpkeep || 1.5)},
  ${B.pacing?.stalePct ?? 0}, ${B.pacing?.staleCap ?? 0}, ${B.pacing?.finaleDays ?? 0}, ${B.pacing?.finaleMul ?? 1},
  ${(B.variety?.arcPenalty || []).length}, {${(B.variety?.arcPenalty || [0]).join(',')}}, ${(B.variety?.eventWeightPct || []).length}, {${(B.variety?.eventWeightPct || [0]).join(',')}},
  ${B.mutiny?.morale ?? 0}, ${(B.mutiny?.fatigue || []).length}, {${(B.mutiny?.fatigue || [[0, 0]]).map((p) => `{${p[0]},${p[1]}}`).join(',')}},
  ${diffIds.length}, {${diffIds.map((d) => cs(d)).join(',')}}, {${diffIds.map((d) => cs(B.difficulty[d].label || d)).join(',')}},
  {${diffIds.map((d) => { const D = B.difficulty[d]; return `{${Math.round((D.lossMul ?? 1) * 100)}, ${Math.round((D.gainMul ?? 1) * 100)}, ${x100(D.dc)}, ${D.start || 0}}`; }).join(',')}},
  ${diffIds.indexOf(B.defaultDifficulty)}
}`;

// ── Contrôles : toutes les fonctions sont connues, attributs connus ──
if (funcs.list.length !== FUNCS.length) throw new Error('Fonctions inconnues du moteur C : ' + funcs.list.slice(FUNCS.length).join(', '));
const symIdent = (s) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(s);
const NS = syms.list.length;
const map = (fn, def = -1) => syms.list.map((s) => fn(s) ?? def).join(',');
const evIdx = Object.fromEntries(C.events.map((e, i) => [e.id, i]));
const endIdx = Object.fromEntries(C.endings.map((e, i) => [e.id, i]));
const secIdx = Object.fromEntries(C.secrets.map((e, i) => [e.id, i]));

// ── En-tête ──
let h = `// GÉNÉRÉ par tools/export_engine_c.mjs — NE PAS ÉDITER — contient les textes de la famille : PRIVÉ\n#pragma once\n#include "bf_types.h"\n\n`;
h += `#define NSYM ${NS}\n#define NFUNC ${FUNCS.length}\n#define NCHAR ${C.characters.length}\n#define NFAM ${C.characters.filter((c) => !c.kind).length}\n`;
h += `#define NEV ${C.events.length}\n#define NARC ${C.arcs.length}\n#define NSECRET ${C.secrets.length}\n#define NREACT ${C.reactions.length}\n#define NINIT ${C.initiatives.length}\n`;
h += `#define NTALK ${C.talk.length}\n#define NEND ${C.endings.length}\n#define NEPI ${C.epilogues.length}\n#define NVSLOT ${vslots.length}\n#define NVCOUNT ${cbase}\n#define NCODE ${codes.length}\n`;
h += `#define CONTENT_HASH 0x${(C.hash >>> 0).toString(16)}u\n\n`;
h += FUNCS.map((f, i) => `#define F_${f} ${i}`).join('\n') + '\n\n';
h += ATTRS.map((a, i) => `#define A_${a} ${i}`).join('\n') + `\n#define NATTR ${ATTRS.length}\n\n`;
h += syms.list.map((s, i) => (symIdent(s) ? `#define S_${s} ${i}` : null)).filter(Boolean).join('\n') + '\n#define S_EMPTY 0\n\n';
h += `extern const char *const bf_sym[NSYM];\nextern const int8_t bf_sym2char[NSYM];\nextern const int16_t bf_sym2ev[NSYM];\nextern const int8_t bf_sym2arc[NSYM];\nextern const int8_t bf_sym2stat[NSYM];\nextern const int8_t bf_sym2attr[NSYM];\nextern const int8_t bf_sym2end[NSYM];\nextern const int8_t bf_sym2secret[NSYM];\n`;
h += `extern const uint8_t bf_code[];\nextern const uint32_t bf_code_off[NCODE];\n`;
h += `extern const vslot_t bf_vslot[NVSLOT];\nextern const char *const bf_vstr[];\n`;
h += `extern const character_t bf_chars[NCHAR];\nextern const event_t bf_events[NEV];\nextern const reaction_t bf_reactions[NREACT];\nextern const initiative_t bf_inits[NINIT];\n`;
h += `extern const talk_t bf_talk[NTALK];\nextern const ending_t bf_endings[NEND];\nextern const epilogue_t bf_epilogues[NEPI];\nextern const arc_t bf_arcs[NARC];\nextern const secret_t bf_secrets[NSECRET];\nextern const balance_t bf_balance;\n`;
h += `#define NINTRO ${C.intro.length}\n#define NTRACK ${TRACKS.length}\n#define NAMB ${ambDefs.length}\n`;
h += TRACKS.map((t, i) => `#define TRACK_${t.toUpperCase()} ${i}`).join('\n') + '\n';
h += `extern const intro_page_t bf_intro[NINTRO];\nextern const music_track_t bf_music[NTRACK];\nextern const ambience_t bf_ambiences[NAMB];\n`;
h += `// Destinataire du cadeau (data/config/cadeau.json) : index de personnage ou -1\n#define BF_GIFT_CHAR (${C.cadeau.destinataire ? ci(C.cadeau.destinataire) : -1})\n#define BF_GIFT_MESSAGE ${cs(C.cadeau.message || '')}\n`;

// ── Définitions ──
let c = `// GÉNÉRÉ par tools/export_engine_c.mjs — NE PAS ÉDITER — PRIVÉ\n#include <stddef.h>\n#include "bf_data.h"\n\n`;
c += out + '\n';
c += `const character_t bf_chars[NCHAR] = {\n  ${charDefs.join(',\n  ')}\n};\n`;
c += `const event_t bf_events[NEV] = {\n  ${evDefs.join(',\n  ')}\n};\n`;
c += `const reaction_t bf_reactions[NREACT] = {\n  ${reactDefs.join(',\n  ')}\n};\n`;
c += `const initiative_t bf_inits[NINIT] = {\n  ${initDefs.join(',\n  ')}\n};\n`;
c += `const talk_t bf_talk[NTALK] = {\n  ${talkDefs.join(',\n  ')}\n};\n`;
c += `const ending_t bf_endings[NEND] = {\n  ${endDefs.join(',\n  ')}\n};\n`;
c += `const epilogue_t bf_epilogues[NEPI] = {\n  ${epiDefs.join(',\n  ')}\n};\n`;
c += `const arc_t bf_arcs[NARC] = {\n  ${arcDefs.join(',\n  ')}\n};\n`;
c += `const secret_t bf_secrets[NSECRET] = {\n  ${secretDefs.join(',\n  ')}\n};\n`;
c += `const balance_t bf_balance = ${balance};\n`;
c += `const intro_page_t bf_intro[NINTRO] = {\n  ${introDefs.join(',\n  ')}\n};\n`;
c += `const music_track_t bf_music[NTRACK] = {\n  ${musicDefs.join(',\n  ')}\n};\n`;
c += `const ambience_t bf_ambiences[NAMB] = {\n  ${ambDefs.join(',\n  ')}\n};\n`;
// (les symboles doivent être complets AVANT d'écrire leur table : tout est compilé ci-dessus)
c += `const char *const bf_sym[NSYM] = {${syms.list.map(cs).join(',')}};\n`;
c += `const int8_t bf_sym2char[NSYM] = {${map((s) => charIdx[s])}};\n`;
c += `const int16_t bf_sym2ev[NSYM] = {${map((s) => evIdx[s])}};\n`;
c += `const int8_t bf_sym2arc[NSYM] = {${map((s) => arcIdx[s])}};\n`;
c += `const int8_t bf_sym2stat[NSYM] = {${map((s) => (STATS.includes(s) ? STATS.indexOf(s) : undefined))}};\n`;
c += `const int8_t bf_sym2attr[NSYM] = {${map((s) => (ATTRS.includes(s) ? ATTRS.indexOf(s) : undefined))}};\n`;
c += `const int8_t bf_sym2end[NSYM] = {${map((s) => endIdx[s])}};\n`;
c += `const int8_t bf_sym2secret[NSYM] = {${map((s) => secIdx[s])}};\n`;
let off = 0; const offs = codes.map((b) => { const o = off; off += b.length; return o; });
c += `const uint8_t bf_code[${off}] = {${codes.map((b) => [...b].join(',')).join(',')}};\n`;
c += `const uint32_t bf_code_off[NCODE] = {${offs.join(',')}};\n`;
c += `const vslot_t bf_vslot[NVSLOT] = {${vslots.map((v) => `{${cs(v.key)}, ${v.cbase}, ${v.n}, ${v.sbase}}`).join(',')}};\n`;
c += `const char *const bf_vstr[${vstr.length}] = {${vstr.map(cs).join(',')}};\n`;

// Le nombre de symboles a pu croître pendant la génération des définitions : on régénère l'en-tête si besoin
if (syms.list.length !== NS) throw new Error('symboles ajoutés après l\'en-tête');

const outDir = path.join(ROOT, 'firmware/bunker_fw/main/generated');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'bf_data.h'), h);
fs.writeFileSync(path.join(outDir, 'bf_data.c'), c);

// attributs utilisés par status()/attr() : tous connus du moteur C ?
const unknownAttrs = new Set();
const walk = (n) => { if (!Array.isArray(n)) return; if (n[0] === 'call' && (n[1] === 'status' || n[1] === 'attr') && n[2][1] && n[2][1][0] === 'str' && !ATTRS.includes(n[2][1][1])) unknownAttrs.add(n[2][1][1]); n.forEach(walk); };
for (const e of C.events) { walk(e.condC); e.choices.forEach((ch) => { walk(ch.condC); walk(ch.reqC); walk(ch.effectsC); walk(ch.success?.effectsC); walk(ch.fail?.effectsC); }); }
for (const r of [...C.reactions, ...C.initiatives, ...C.talk, ...C.endings, ...C.epilogues]) { walk(r.condC); walk(r.effectsC); }
if (unknownAttrs.size) throw new Error('Attributs inconnus du moteur C : ' + [...unknownAttrs].join(', '));

console.log(`bf_data : ${C.events.length} événements, ${NS} symboles, ${codes.length} blocs de bytecode (${off} o), ${vslots.length} textes à variantes (${cbase} compteurs), ${(c.length / 1024).toFixed(0)} Ko de source C`);
