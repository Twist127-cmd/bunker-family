// Liste, intrigue par intrigue, les événements tirables (hors planifiés) avec priorité, fenêtre de jours et condition.
// Usage : node tools/arc_events.mjs [id_intrigue]
import { loadRawContent } from './build_content.mjs';

const only = process.argv[2];
const raw = loadRawContent();
for (const a of (raw.arcs.arcs || raw.arcs)) {
  if (only && a.id !== only) continue;
  const evs = raw.events.filter((e) => e.arc === a.id);
  console.log(`\n## ${a.id} — ${a.titre}${a.always ? ' (fondatrice)' : ''}${a.expressKeep ? ' (gardée en express)' : ''}${a.locked ? ' (verrouillée)' : ''} — étapes : ${a.etapes.map((t, i) => i + ' ' + t).join(' › ')}`);
  for (const e of evs) console.log(`  ${(e.id + (e.scheduledOnly ? '*' : '')).padEnd(24)} prio ${e.prio ?? '-'} jours ${e.dayMin ?? 1}-${e.dayMax ?? 30} ${e.once ? 'once' : '    '} | ${e.scheduledOnly ? '(planifié seulement) ' : ''}${e.cond || 'true'}`);
}
