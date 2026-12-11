// Actions libres (une par jour) — chacune a un effet stratégique clair.
import { keyedRoll } from './rng.js';
import { SKILLS, skillAvailable } from './skills.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const roll = (g, k, n = 100) => keyedRoll(g.state.seed, g.state.day, 'free:' + k, n);
const add = (g, d, k, v) => g.ctx({}, d, 'action').assign(['id', k], '+=', v);
const rel = (g, d, a, b, v) => g.ctx({}, d, 'action').assign(['call', 'rel', [['num', a], ['num', b]]], '+=', v);
const st = (g, k) => g.chars[g.state.hero].statistiques[k];
const others = (g) => g.presentList().filter((i) => i !== g.state.hero);

const FIND_TABLE = [
  { item: 'cle_rouillee', w: 30, cond: (g) => g.state.arcs.piece >= 1 && !g.state.items.cle_rouillee && !g.state.flags.piece_ouverte, text: 'Sous une latte du dortoir : une clé rouillée, gravée « P.I. ».' },
  { item: 'cafe', w: 14, cond: (g) => g.state.flags.cafe_disparu && !g.state.flags.cafe_retrouve, text: 'Derrière le chauffe-eau : un paquet de café ! Quelqu\'un l\'avait planqué.', effects: (g, d) => g.ctx({}, d, 'action').doCall('set', ['cafe_retrouve']) },
  { item: 'chocolat', w: 10, cond: (g) => !g.state.secrets.derniere_tablette, text: 'Dans une boîte à chaussures : LA dernière tablette de chocolat.', effects: (g, d) => g.ctx({}, d, 'action').doCall('secret', ['derniere_tablette']) },
  { item: 'piles', w: 18, text: 'Un sachet de piles. Certaines marchent peut-être.' },
  { item: 'medicaments', w: 14, text: 'Une trousse de secours encore scellée. Précieux.' },
  { item: 'pieces', w: 16, text: 'Un carton de pièces détachées. Éric et Didier vont se battre pour.' },
  { item: 'bibelot', w: 12, text: 'Un bibelot en forme de chat qui salue. Inutile. Donc vendable.' },
  { item: 'dictaphone', w: 6, cond: (g) => !g.state.secrets.dictaphone, text: 'Un vieux dictaphone. Dessus, une voix enregistre un discours de chef… daté de 1987.', effects: (g, d) => g.ctx({}, d, 'action').doCall('secret', ['dictaphone']) },
];

export const FREE_ACTIONS = [
  {
    id: 'parler', label: 'Parler à quelqu\'un', target: 'npc', help: 'Confiance +, humeur +, indices.',
    available: (g) => (others(g).length ? true : 'Personne ici'),
    targets: (g) => others(g).concat(g.extrasPresent()),
    run(g, t, d) {
      const s = g.state, h = s.hero;
      const recent = s.chars[t].talked >= s.day - 2;
      if (g.chars[t].kind === 'animal') { s.chars[t].confiance = clamp((s.chars[t].confiance || 0) + 1, 0, 10); }
      rel(g, d, t, h, recent ? 1 : 2); rel(g, d, h, t, 1);
      s.chars[t].mood = clamp(s.chars[t].mood + 1, 0, 10);
      s.chars[t].talked = s.day;
      // apaisement d'une rancune
      const grudge = s.mem.find((m) => m.a === t && m.b === h && ['accusation', 'confiscation', 'insulte', 'rumeur'].includes(m.k));
      if (grudge && g.getRel(t, h) >= 2) { g.ctx({}, d, 'action').doCall('forget', [t, h, grudge.k]); }
      const line = g.talkLine(t);
      return { text: line.text, expr: line.expr, speaker: t, sfx: 'talk' };
    },
  },
  {
    id: 'reparer', label: 'Réparer le générateur', help: 'Énergie + selon ton Bricolage.',
    available: (g) => (g.state.res.energy >= 100 ? 'Déjà au maximum' : true),
    run(g, t, d) {
      const b = st(g, 'bricolage');
      if (b <= 3 && roll(g, 'rep') < 40) { add(g, d, 'energy', 2); return { text: 'Tu tournes une vis. Puis une autre. Puis tu remets la première. Énergie +2 (par politesse).', expr: 'fatigue', sfx: 'fail' }; }
      const v = 4 + b * 2;
      add(g, d, 'energy', v);
      if (b >= 6) g.ctx({}, d, 'action').doCall('unset', ['panne_active']);
      return { text: `Clé, graisse, patience : le générateur ronronne mieux. Énergie +${v}.`, expr: 'heureux', sfx: 'repair' };
    },
  },
  {
    id: 'fouiller', label: 'Fouiller le bunker', help: 'Objets, réserves, secrets (Chance).',
    available: () => true,
    run(g, t, d) {
      const s = g.state, c = st(g, 'chance');
      if (roll(g, 'f0') < 35 + c * 5) {
        const tab = FIND_TABLE.filter((x) => !x.cond || x.cond(g));
        let tot = tab.reduce((a, x) => a + x.w, 0), r = roll(g, 'f1', tot), pick = tab[0];
        for (const x of tab) { if (r < x.w) { pick = x; break; } r -= x.w; }
        g.ctx({}, d, 'action').assign(['call', 'item', [['str', pick.item]]], '+=', 1);
        if (pick.effects) pick.effects(g, d);
        return { text: pick.text, expr: 'surpris', sfx: 'item' };
      }
      const k = roll(g, 'f2', 2) ? 'food' : 'water';
      add(g, d, k, 5);
      return { text: k === 'food' ? 'Pas de trésor, mais trois conserves sans étiquette. Nourriture +5. Surprise au dîner.' : 'Pas de trésor, mais un bidon d\'eau oublié. Eau +5.', expr: 'neutre', sfx: 'item' };
    },
  },
  {
    id: 'repos', label: 'Se reposer', help: 'Ta santé +3, ton humeur +2.',
    available: () => true,
    run(g, t, d) {
      const s = g.state, h = s.hero;
      g.ctx({}, d, 'action').assign(['call', 'hp', [['num', h]]], '+=', 3);
      s.chars[h].mood = clamp(s.chars[h].mood + 2, 0, 10);
      if (s.chars[h].malade && roll(g, 'rest') < 60) s.chars[h].malade = 0;
      return { text: 'Tu t\'allonges sur un lit de camp qui grince. Le plafond est fascinant. Santé +3.', expr: 'fatigue', sfx: 'rest' };
    },
  },
  {
    id: 'distribuer', label: 'Distribuer des rations', help: 'Nourriture −6 → moral + et un proche ravi.',
    available: (g) => (g.state.res.food >= 10 ? true : 'Stocks trop bas'),
    run(g, t, d) {
      const s = g.state, h = s.hero;
      add(g, d, 'food', -6); add(g, d, 'morale', 6);
      const L = others(g).sort((a, b) => s.chars[a].mood - s.chars[b].mood || a - b);
      if (L.length) { s.chars[L[0]].mood = clamp(s.chars[L[0]].mood + 2, 0, 10); rel(g, d, L[0], h, 2); }
      return { text: L.length ? `Double ration pour tout le monde ! ${g.name(L[0])}, qui broyait du noir, te serre dans ses bras. Moral +6.` : 'Double ration ! Moral +6.', expr: 'heureux', speaker: L[0] ?? h, sfx: 'cheers' };
    },
  },
  {
    id: 'garde', label: 'Monter la garde', help: 'Sécurité + selon ton Physique.',
    available: (g) => (g.state.res.security >= 100 ? 'Déjà au maximum' : true),
    run(g, t, d) {
      const v = 3 + st(g, 'physique') + (st(g, 'sang_froid') >> 1);
      add(g, d, 'security', v);
      return { text: `Tu vérifies les verrous, la porte, les grilles. Deux fois. Sécurité +${v}.`, expr: 'suspicieux', sfx: 'door' };
    },
  },
  {
    id: 'soigner', label: 'Soigner (médicaments)', target: 'npc_hurt', help: 'Utilise 1 trousse : santé +5, guérit.',
    available: (g) => (!g.state.items.medicaments ? 'Pas de médicaments' : g.presentList().some((i) => g.state.chars[i].blesse || g.state.chars[i].malade || g.state.chars[i].hp < 7) ? true : 'Personne à soigner'),
    targets: (g) => g.presentList().filter((i) => g.state.chars[i].blesse || g.state.chars[i].malade || g.state.chars[i].hp < 7),
    run(g, t, d) {
      const ctx = g.ctx({}, d, 'action');
      ctx.assign(['call', 'item', [['str', 'medicaments']]], '-=', 1);
      ctx.doCall('heal', [t, 5]);
      if (t !== g.state.hero) rel(g, d, t, g.state.hero, 2);
      return { text: `Vrais médicaments, vrai pansement : ${g.name(t)} va beaucoup mieux (santé +5).`, expr: 'heureux', speaker: t, sfx: 'heal' };
    },
  },
  {
    id: 'competence', label: (g) => '★ ' + g.chars[g.state.hero].competence_speciale.nom, help: 'Ta compétence spéciale.',
    target: null,
    available: (g) => skillAvailable(g),
    targets: (g) => (SKILLS[g.heroCat()].target === 'any' ? g.presentList().filter((i) => i !== g.state.hero) : []),
    run(g, t, d) { return g.useSkill(t, d); },
  },
];

// La compétence a-t-elle besoin d'une cible ?
export function actionNeedsTarget(g, id) {
  const a = FREE_ACTIONS.find((x) => x.id === id);
  if (!a) return false;
  if (id === 'competence') return SKILLS[g.heroCat()].target === 'any';
  return !!a.target;
}
