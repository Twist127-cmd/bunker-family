// Tableau de couverture contenu / conditions / branches → docs/CONTENT_COVERAGE.md
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/root.mjs';
import { compileContent } from '../core/content.js';
import { loadRawContent } from './build_content.mjs';
import { simulate } from './simulate.mjs';

const C = compileContent(loadRawContent());
const L = ['# Couverture du contenu', '', `Généré par \`node tools/coverage.mjs\` le ${new Date().toISOString().slice(0, 10)}.`, ''];
const byArc = {};
for (const e of C.events) (byArc[e.arc || '(famille / quotidien / crises)'] ||= []).push(e);
let links = 0;
const linkList = [];
for (const e of C.events) {
  const js = JSON.stringify(e.choices) + JSON.stringify(e.expire || '');
  for (const m of js.matchAll(/schedule\(\\"(\w+)\\"/g)) { links++; const t = C.eventsById[m[1]]; if ((t?.arc || '') !== (e.arc || '')) linkList.push(`${e.id} (${e.arc || '—'}) → ${m[1]} (${t?.arc || '—'})`); }
  for (const m of js.matchAll(/unlockArc\(\\"(\w+)\\"/g)) linkList.push(`${e.id} (${e.arc || '—'}) ⇒ débloque l'intrigue ${m[1]}`);
}
L.push('## Totaux', '', `- Événements : **${C.events.length}** (${C.events.filter((e) => e.scheduledOnly).length} conséquences différées, ${C.events.filter((e) => e.prio >= 3).length} crises, ${C.events.filter((e) => e.fallback).length} journées de secours)`);
L.push(`- Choix : **${C.events.reduce((a, e) => a + e.choices.length, 0)}** dont ${C.events.reduce((a, e) => a + e.choices.filter((c) => c.skill).length, 0)} options de compétence et ${C.events.reduce((a, e) => a + e.choices.filter((c) => c.check).length, 0)} tests de caractéristique`);
L.push(`- Liaisons causales (schedule) : **${links}** ; liaisons inter-intrigues : **${linkList.length}**`);
const nv = (list, k) => list.reduce((a, r) => a + (Array.isArray(r[k]) ? r[k].length : 1), 0);
const vr = nv(C.reactions, 'line'), vi = nv(C.initiatives, 'text'), vt = nv(C.talk, 'text'), ve = nv(C.epilogues, 'text');
L.push(`- Répliques contextuelles : ${C.reactions.length} réactions (${vr} formulations) + ${C.initiatives.length} comportements auto (${vi}) + ${C.talk.length} répliques de dialogue (${vt}) + ${C.epilogues.length} variantes d'épilogue (${ve}) = **${vr + vi + vt + ve} formulations**`);
L.push(`- Fins : **${C.endings.length}** · Secrets : **${C.secrets.length}** · Intrigues : **${C.arcs.length}/19**`, '');
L.push('## Par intrigue', '', '| Intrigue | Événements | Choix | Différés | IDs |', '|---|---|---|---|---|');
for (const [a, evs] of Object.entries(byArc)) L.push(`| ${C.arcsById[a]?.titre || a} | ${evs.length} | ${evs.reduce((x, e) => x + e.choices.length, 0)} | ${evs.filter((e) => e.scheduledOnly).length} | ${evs.map((e) => e.id).join(', ')} |`);
L.push('', '## Liaisons entre intrigues (conséquences croisées)', '');
for (const l of linkList) L.push('- ' + l);
const cats = {};
for (const e of C.events) for (const c of e.choices) for (const s of c.skill || []) cats[s] = (cats[s] || 0) + 1;
L.push('', '## Compétences utilisables en événement', '', '| Catégorie | Personnage(s) | Nb d\'options |', '|---|---|---|');
for (const c of [...new Set(C.characters.map((x) => x.competence_speciale.categorie))]) L.push(`| ${c} | ${C.characters.filter((x) => x.competence_speciale.categorie === c).map((x) => x.prenom_affiche).join(', ')} | ${cats[c] || 0} (+ action libre) |`);
const r = simulate(360, 'mix');
L.push('', `## Simulation (${r.n} parties, stratégie mixte)`, '', `- Erreurs : ${r.errors.length} · Défaites : ${(100 * r.defeats / r.n).toFixed(0)} % · Durée moyenne : ${r.avgDays.toFixed(1)} j · Décisions moyennes : ${r.avgChoices.toFixed(1)}`, `- Répliques affichées par partie : ${r.linesPerGame.toFixed(0)} · répétition : ${r.lineRepeatPct.toFixed(1)} % · pire réplique : ${r.worstDup}× dans une partie`);
L.push(`- Événements jamais vus : ${r.never.length ? r.never.join(', ') : 'aucun'}`, '', '| Fin | Part |', '|---|---|');
for (const [k, v] of Object.entries(r.endings).sort((a, b) => b[1] - a[1])) L.push(`| ${C.endingsById[k].title} | ${(100 * v / r.n).toFixed(1)} % |`);
fs.writeFileSync(path.join(ROOT, 'docs/CONTENT_COVERAGE.md'), L.join('\n') + '\n');
console.log(L.slice(4, 10).join('\n'));
