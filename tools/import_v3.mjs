// Import des fiches V3 depuis le PowerPoint de Info/ (source de vérité fiches + photos).
// Les fiches de RETIRES (personnages sortis du jeu) sont ignorées, ainsi que les liens qui pointent vers elles ;
// les numéros sont recalculés pour rester contigus.
// Produit : data/family/characters.json, docs/CASTING_IMPORT_REPORT.md,
//           assets/source/private/photos/<id>.jpg (privé, gitignoré).
import fs from 'node:fs';
import path from 'node:path';
import { readZip } from './lib/zip.mjs';

import { ROOT } from './lib/root.mjs';
const INFO = path.join(ROOT, 'Info');
const OUT_JSON = path.join(ROOT, 'data/family/characters.json');
const OUT_REPORT = path.join(ROOT, 'docs/CASTING_IMPORT_REPORT.md');
const PHOTO_DIR = path.join(ROOT, 'assets/source/private/photos');

const log = [];
const conflicts = [];

// 1. Découverte des documents
const files = fs.readdirSync(INFO);
const pptxName = files.find((f) => /\.pptx$/i.test(f));
const pdfName = files.find((f) => /\.pdf$/i.test(f));
if (!pptxName) {
  console.error('ERREUR : aucun PowerPoint trouvé dans Info/. Import impossible (aucun casting fictif substitué).');
  process.exit(1);
}
log.push(`PowerPoint détecté : Info/${pptxName}`);
log.push(pdfName ? `PDF détecté : Info/${pdfName}` : 'PDF absent');

const zip = readZip(fs.readFileSync(path.join(INFO, pptxName)));
const slideNames = zip.names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
  .sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]);
log.push(`Diapositives : ${slideNames.length}`);

const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&amp;/g, '&');

function slideTexts(n) {
  const xml = zip.read(n).toString('utf8');
  // un paragraphe = concat des runs <a:t>
  const paras = [];
  for (const p of xml.split('</a:p>')) {
    const runs = [...p.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => decode(m[1]));
    if (runs.length) paras.push(runs.join('').trim());
  }
  return paras.filter(Boolean);
}
function slideImage(n) {
  const rels = zip.read(n.replace('slides/', 'slides/_rels/') + '.rels');
  if (!rels) return null;
  const m = rels.toString('utf8').match(/Target="\.\.\/media\/([^"]+)"/);
  return m ? 'ppt/media/' + m[1] : null;
}

const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

// 2. Lecture des fiches
const STAT_MAP = { BRI: 'bricolage', SOC: 'social', CHA: 'chance', INT: 'intelligence', PHY: 'physique', 'S-F': 'sang_froid' };
const raw = [];
slideNames.forEach((n, idx) => {
  const t = slideTexts(n);
  const head = t.find((x) => /^SURVIVANT \d+ \/ 18$/.test(x));
  if (!head) return;
  const slideNo = idx + 1;
  const num = +head.match(/\d+/)[0];
  const i0 = t.indexOf(head);
  const fullName = t[i0 + 1];
  const surnom = t[i0 + 2];
  const description = t[i0 + 3];
  const plus = t.filter((x) => /^\+ /.test(x)).map((x) => x.slice(2).trim());
  const moins = t.filter((x) => /^[−-] /.test(x)).map((x) => x.slice(2).trim());
  const pIdx = t.findIndex((x) => /^POUVOIR\s*:/.test(x));
  const aIdx = t.indexOf('COMPORTEMENT AUTO');
  const dIdx = t.findIndex((x) => /^DÉCLENCHEUR D/.test(x));
  const liens = (t.find((x) => /^LIENS\s*:/.test(x)) || '').replace(/^LIENS\s*:\s*/, '');
  const stats = {};
  for (const x of t) {
    const m = x.match(/^(BRI|SOC|CHA|INT|PHY|S-F)\s+(\d+)$/);
    if (m) stats[STAT_MAP[m[1]]] = +m[2];
  }
  const total = (t.find((x) => /PT$/.test(x)) || '');
  const quote = (t.filter((x) => /^«.*»$/.test(x)).pop() || '').replace(/^«\s*|\s*»$/g, '');
  raw.push({
    slideNo, num, fullName, surnom, description, plus, moins,
    pouvoirNom: pIdx >= 0 ? t[pIdx].replace(/^POUVOIR\s*:\s*/, '') : null,
    pouvoirDesc: pIdx >= 0 ? t[pIdx + 1] : null,
    auto: aIdx >= 0 ? t[aIdx + 1] : null,
    intrigue: dIdx >= 0 ? t[dIdx + 1] : null,
    liens, stats, totalText: total, quote, image: slideImage(n),
  });
});
log.push(`Fiches survivants trouvées : ${raw.length}/18 (avant retrait des fiches sorties du jeu)`);

// 3. Noms affichés + corrections validées (cf. prompt §0)
const RETIRES = new Set(['hatim']);
function splitName(full) {
  const parts = full.split(' ');
  return { prenom: parts.slice(0, -1).join(' '), nom: parts.slice(-1)[0] };
}
const byFirst = {};
for (const r of raw) {
  const { prenom, nom } = splitName(r.fullName);
  r.prenom = prenom; r.nom = nom; r.id = slug(prenom);
  byFirst[slug(prenom)] = r.id;
}
for (let k = raw.length - 1; k >= 0; k--) if (RETIRES.has(raw[k].id) || RETIRES.has(slug(raw[k].fullName.split(' ')[0]))) raw.splice(k, 1);
for (const id of Object.keys(byFirst)) if (RETIRES.has(byFirst[id])) delete byFirst[id];
raw.forEach((r, i) => { r.num = i + 1; });

// 4. Liens familiaux
const TYPE = [
  [/partenaire/, 'partenaire'], [/enfants?/, 'enfant'], [/parents?/, 'parent'],
  [/fratrie|fr[eè]res?|s(?:œ|oe)urs?/, 'fratrie'], [/p[eè]re|m[eè]re/, 'parent'],
];
function parseLinks(r) {
  const out = [];
  const body = r.liens.split('.')[0]; // texte avant la première note
  const notes = r.liens.slice(body.length + 1).trim();
  for (const seg of body.split(';')) {
    const m = seg.split(':');
    if (m.length < 2) continue;
    const names = m[0].split(/,| et /).map((s) => s.trim()).filter(Boolean);
    const typeText = m.slice(1).join(':').trim();
    let type = null;
    for (const [re, ty] of TYPE) if (re.test(typeText)) { type = ty; break; }
    let certitude = 'certaine';
    if (/probable|à confirmer/.test(typeText)) certitude = 'probable';
    if (/selon source/.test(seg) ) certitude = certitude === 'certaine' ? 'selon_source' : certitude;
    if (/selon sa fiche/.test(typeText)) certitude = 'certaine';
    for (const nm of names) {
      const id = byFirst[slug(nm)];
      if (!id && RETIRES.has(slug(nm))) continue; // personnage retiré du jeu
      if (!id) { conflicts.push(`Lien vers « ${nm} » non résolu (fiche ${r.fullName}).`); continue; }
      out.push({ id, type, certitude, source: `diapositive ${r.slideNo}` });
    }
  }
  return { links: out, notes };
}

// corrections validées
const CORRECTIONS = [
  'Diapositive 15 : la fiche anciennement « Xavier » est Nathalie Marceau, partenaire de Didier (V3 corrigée, aucun doublon Xavier).',
  'Salomé Vyt : partenaire de Louis ; liens copiés depuis Xavier écartés.',
  'Sacha Marceau : frère de Louis (et non de lui-même).',
];

// 5. Overlay gameplay
const overlay = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/family/gameplay_overlay.json'), 'utf8')).characters;

fs.mkdirSync(PHOTO_DIR, { recursive: true });
const characters = [];
for (const r of raw) {
  const { links, notes } = parseLinks(r);
  // Salomé : correction validée — ne garder que Louis
  let L = links;
  if (r.id === 'marie') r.liens = r.liens.replace(/^[^;]*:\s*partenaire\s*;\s*/, ''); // lien vers un personnage retiré
  if (r.id === 'salome') L = links.filter((l) => l.id === 'louis').map((l) => ({ ...l, certitude: 'certaine', note: 'correction validée' }));
  const sum = Object.values(r.stats).reduce((a, b) => a + b, 0);
  if (sum !== 30) conflicts.push(`${r.fullName} : total des stats = ${sum} (attendu 30).`);
  if (Object.keys(r.stats).length !== 6) conflicts.push(`${r.fullName} : ${Object.keys(r.stats).length} stats lues.`);
  if (r.plus.length !== 3 || r.moins.length !== 3) conflicts.push(`${r.fullName} : ${r.plus.length} points forts / ${r.moins.length} faibles.`);
  const ov = overlay[r.id];
  if (!ov) conflicts.push(`${r.fullName} : pas d'overlay gameplay.`);
  let photo = null;
  if (r.image) {
    photo = `assets/source/private/photos/${r.id}${path.extname(r.image)}`;
    fs.writeFileSync(path.join(ROOT, photo), zip.read(r.image));
  } else conflicts.push(`${r.fullName} : aucune photo sur la diapositive.`);

  characters.push({
    id: r.id,
    numero: r.num,
    prenom_affiche: r.prenom,
    nom: r.nom,
    surnom_satirique: r.surnom,
    description: r.description,
    statistiques: r.stats,
    points_forts: r.plus,
    points_faibles: r.moins,
    competence_speciale: {
      nom: r.pouvoirNom,
      description: r.pouvoirDesc,
      categorie: ov?.skill.cat,
      conditions: ov?.skill.conditions,
      effets: ov?.skill.effets,
      risque: ov?.skill.risque,
      recharge: ov?.skill.recharge,
      cooldown_jours: ov?.skill.cooldown,
      utilisations_max: ov?.skill.uses ?? null,
    },
    comportement_auto: { description: r.auto, declencheurs: ov?.auto.declencheurs ?? [], priorite: ov?.auto.priorite ?? 1 },
    graine_intrigue: { description: r.intrigue, arc: ov?.intrigue.arc, conditions: ov?.intrigue.conditions, branches: ov?.intrigue.branches ?? [] },
    phrase_culte: r.quote,
    liens_familiaux: L,
    liens_texte_source: r.liens,
    liens_notes_source: notes || null,
    objet_indispensable: ov?.objet, peur: ov?.peur, manie: ov?.manie,
    allie_naturel: ov?.allie, rival_potentiel: ov?.rival,
    genre: ov?.genre, genre_source: ov?.genre_source,
    tags: ov?.tags ?? [],
    photo_source: photo,
    portrait: `sprite:portrait/${r.id}`,
    expressions: ['neutre', 'heureux', 'rire', 'colere', 'surpris', 'suspicieux', 'triste', 'fatigue'],
    _trace: {
      source: `Info/${pptxName}`, diapositive: r.slideNo,
      champs_v3: ['prenom_affiche', 'nom', 'surnom_satirique', 'description', 'statistiques', 'points_forts', 'points_faibles', 'competence_speciale.nom', 'competence_speciale.description', 'comportement_auto.description', 'graine_intrigue.description', 'phrase_culte', 'liens_familiaux', 'photo_source'],
      champs_extrapoles_gameplay: ['competence_speciale.categorie/conditions/effets/risque/recharge', 'comportement_auto.declencheurs/priorite', 'graine_intrigue.arc/conditions/branches', 'objet_indispensable', 'peur', 'manie', 'allie_naturel', 'rival_potentiel', 'tags'],
    },
  });
}

// Symétrie des liens : signaler les asymétries (ne pas inventer)
const idx = Object.fromEntries(characters.map((c) => [c.id, c]));
const inverse = { partenaire: 'partenaire', enfant: 'parent', parent: 'enfant', fratrie: 'fratrie' };
for (const c of characters) for (const l of c.liens_familiaux) {
  const o = idx[l.id];
  if (!o.liens_familiaux.some((x) => x.id === c.id && x.type === inverse[l.type])) {
    conflicts.push(`Asymétrie : ${c.prenom_affiche} → ${o.prenom_affiche} (${l.type}, ${l.certitude}) non réciproque sur la fiche de ${o.prenom_affiche}.`);
  }
}

// Contrôle PDF (texte) si pdftotext est disponible
let pdfCheck = 'non effectué';
if (pdfName) {
  try {
    const { execFileSync } = await import('node:child_process');
    const txt = execFileSync('pdftotext', ['-enc', 'UTF-8', path.join(INFO, pdfName), '-'], { encoding: 'utf8' });
    const norm = (s) => s.replace(/[’']/g, "'").replace(/\s+/g, ' ');
    const N = norm(txt);
    let miss = [];
    for (const c of characters) for (const f of [c.surnom_satirique, c.competence_speciale.nom]) {
      if (!N.includes(norm(f))) miss.push(`${c.prenom_affiche} : « ${f} »`);
    }
    pdfCheck = miss.length ? `${miss.length} écarts : ${miss.join(' ; ')}` : `surnoms et pouvoirs des ${characters.length} fiches retrouvés à l'identique dans le PDF`;
    if (miss.length) conflicts.push('PDF vs PPTX : ' + miss.join(' ; '));
  } catch (e) { pdfCheck = 'pdftotext indisponible — contrôle PDF non effectué'; }
}

fs.writeFileSync(OUT_JSON, JSON.stringify({ version: 3, source: `Info/${pptxName}`, genere_le: new Date().toISOString().slice(0, 10), characters }, null, 2) + '\n');

const rep = [];
rep.push('# Rapport d\'import du casting V3', '');
rep.push(`Généré par \`node tools/import_v3.mjs\` le ${new Date().toISOString().slice(0, 10)}.`, '');
rep.push('## Résumé', '');
for (const l of log) rep.push('- ' + l);
rep.push(`- Personnages importés : **${characters.length}** (fiches retirées du jeu : ${RETIRES.size})`);
rep.push(`- Photos exportées (privées) : **${characters.filter((c) => c.photo_source).length}/${characters.length}** → \`assets/source/private/photos/\``);
rep.push(`- Stats à 6 valeurs : ${characters.filter((c) => Object.keys(c.statistiques).length === 6).length}/${characters.length} ; total 30 : ${characters.filter((c) => Object.values(c.statistiques).reduce((a, b) => a + b, 0) === 30).length}/${characters.length}`);
rep.push(`- Contrôle PDF : ${pdfCheck}`, '');
rep.push('## Correspondance diapositive → personnage → photo', '', '| # | Diapo | ID | Nom affiché | Surnom | Photo PPTX | Stats (BRI/INT/SOC/PHY/CHA/S-F) |', '|---|---|---|---|---|---|---|');
for (const c of characters) {
  const s = c.statistiques;
  const r = raw.find((x) => x.id === c.id);
  rep.push(`| ${c.numero} | ${c._trace.diapositive} | \`${c.id}\` | ${c.prenom_affiche} ${c.nom} | ${c.surnom_satirique} | ${r.image?.split('/').pop()} | ${s.bricolage}/${s.intelligence}/${s.social}/${s.physique}/${s.chance}/${s.sang_froid} |`);
}
rep.push('', '## Corrections de casting appliquées (validées)', '');
for (const c of CORRECTIONS) rep.push('- ' + c);
rep.push('', '## Conflits, asymétries et champs à confirmer', '');
if (!conflicts.length) rep.push('- Aucun.');
for (const c of conflicts) rep.push('- ' + c);
rep.push('', '## Champs extrapolés (gameplay, non biographiques)', '');
rep.push('Les champs listés dans `_trace.champs_extrapoles_gameplay` de chaque fiche proviennent de `data/family/gameplay_overlay.json` : ce sont des règles de jeu, pas des faits sur les personnes.');
fs.writeFileSync(OUT_REPORT, rep.join('\n') + '\n');

console.log(log.join('\n'));
console.log(`Importés : ${characters.length} — conflits/notes : ${conflicts.length}`);
for (const c of conflicts) console.log('  • ' + c);
