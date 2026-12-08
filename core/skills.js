// Compétences spéciales des 18 survivants V3, traduites en effets exécutables.
// Chaque compétence : coût (recharge), limite, risque, rétroaction visible (texte + deltas).
import { keyedRoll } from './rng.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function roll(g, key, n = 100) { const s = g.state; return keyedRoll(s.seed, s.day, 'skill:' + key + ':' + s.stats.skills, n); }
function res(g, deltas, k, d) { const ctx = g.ctx({}, deltas, 'skill'); ctx.assign(['id', k], '+=', d); }
function lowestRes(g, keys = ['food', 'water']) { return keys.reduce((a, b) => (g.state.res[b] < g.state.res[a] ? b : a)); }
function relAdd(g, deltas, a, b, d) { g.ctx({}, deltas, 'skill').assign(['call', 'rel', [['num', a], ['num', b]]], '+=', d); }
function worstPair(g) {
  const L = g.presentList(); let best = null, bv = 99;
  for (const a of L) for (const b of L) if (a < b) { const v = g.getRel(a, b) + g.getRel(b, a); if (v < bv) { bv = v; best = [a, b]; } }
  return best;
}
function lowestMood(g, n, exclude) {
  return g.presentList().filter((i) => i !== exclude).sort((a, b) => g.state.chars[a].mood - g.state.chars[b].mood || a - b).slice(0, n);
}
const N = (g, i) => g.name(i);

export const SKILLS = {
  // Éric — ÇA DOIT MARCHER
  repair: {
    target: null,
    run(g, h, t, d) {
      res(g, d, 'energy', 22);
      g.ctx({}, d, 'skill').doCall('unset', ['panne_active']);
      if (roll(g, 'repair') < 25) {
        g.ctx({}, d, 'skill').doCall('schedule', ['bruit_inquietant', 2]);
        return { text: 'Ça marche ! Énergie +22… mais la machine fait maintenant « blonk… blonk… fiiiiii ». Très inquiétant.', expr: 'surpris', sfx: 'weird' };
      }
      return { text: '« Ça doit marcher. » Et ça marche. Énergie +22, sans une seule pièce détachée.', expr: 'heureux', sfx: 'repair' };
    },
  },
  // Valérie — LES MAINS MAGIQUES
  comfort: {
    target: 'any',
    run(g, h, t, d) {
      const s = g.state; if (t < 0) t = lowestMood(g, 1, h)[0];
      const c = s.chars[t];
      const ok = roll(g, 'comfort') < 45 + g.chars[h].statistiques.chance * 3;
      if (ok) {
        c.mood = clamp(c.mood + 3, 0, 10); if (!c.blesse) c.hp = clamp(c.hp + 1, 0, 10);
        relAdd(g, d, t, h, 2);
        return { text: `Valérie pose ses mains sur ${N(g, t)}. Miracle ou effet placebo : ${N(g, t)} se sent mieux (humeur +3).`, expr: 'heureux', speaker: t };
      }
      c.mood = clamp(c.mood + 1, 0, 10);
      return { text: `${N(g, t)} sourit poliment… puis demande « un vrai médecin, s'il te plaît ». Humeur +1 quand même.`, expr: 'suspicieux', speaker: t };
    },
  },
  // Clément — PLAN B (passif, géré par le moteur après chaque choix)
  plan: {
    target: null,
    run(g, h, t, d) {
      res(g, d, 'morale', 3);
      return { text: 'Clément dessine un plan sur le mur. Puis un autre par-dessus. Personne n\'a compris, mais ça motive (moral +3).', expr: 'heureux' };
    },
  },
  // Marie — BOBO OU ZOMBIE ?
  heal: {
    target: 'any',
    run(g, h, t, d) {
      const s = g.state;
      if (t < 0) t = g.presentList().sort((a, b) => s.chars[a].hp - s.chars[b].hp)[0];
      g.ctx({}, d, 'skill').doCall('heal', [t, 4]);
      relAdd(g, d, t, h, 2);
      return { text: `Marie examine ${N(g, t)} : « Bobo, pas zombie. » Pansement, conseils, et santé +4. Sans médicament.`, expr: 'heureux', speaker: t };
    },
  },
  // Pierre — UN COUP DE CLÉ, UN COUP DE CHANCE
  repair_small: {
    target: null,
    run(g, h, t, d) {
      res(g, d, 'energy', 14);
      if (roll(g, 'small') < 30) {
        const k = roll(g, 'small2', 2) ? 'water' : 'security';
        res(g, d, k, k === 'water' ? -10 : -8);
        return { text: `Un coup de clé : énergie +14 ! Un coup de malchance : ${k === 'water' ? 'un tuyau voisin fuit (eau −10)' : 'la serrure du sas se décroche (sécurité −8)'}.`, expr: 'surpris', sfx: 'fail' };
      }
      return { text: '« Ça passe, tranquille ! » Un coup de clé bien placé, énergie +14.', expr: 'rire', sfx: 'repair' };
    },
  },
  // Hatim — MY BOY !
  morale_loud: {
    target: null,
    run(g, h, t, d) {
      const s = g.state; const L = lowestMood(g, 2, h);
      for (const i of L) { s.chars[i].mood = clamp(s.chars[i].mood + 3, 0, 10); relAdd(g, d, i, h, 1); }
      res(g, d, 'morale', 8); res(g, d, 'security', -8);
      g.ctx({}, d, 'skill').doCall('set', ['bruit']);
      return { text: `« MY BOOOOY ! » ${L.map((i) => N(g, i)).join(' et ')} retrouvent le sourire (moral +8). Les murs aussi ont entendu (sécurité −8).`, expr: 'rire', sfx: 'loud' };
    },
  },
  // Maëlle — ON M'A DIT QUE…
  rumor: {
    target: null,
    run(g, h, t, d) {
      const s = g.state;
      const L = g.presentList().filter((i) => i !== h).sort((a, b) => g.getRel(a, h) - g.getRel(b, h) || a - b).slice(0, 2);
      const sharp = L.some((i) => g.chars[i].statistiques.intelligence >= 8);
      const caught = sharp ? roll(g, 'rumor') < 50 : roll(g, 'rumor') < 25;
      if (caught) {
        res(g, d, 'morale', -10);
        for (const i of L) { relAdd(g, d, i, h, -5); g.ctx({}, d, 'skill').doCall('memory', [i, h, 'rumeur']); }
        return { text: `La rumeur est démasquée ! ${L.map((i) => N(g, i)).join(' et ')} sont furieux (confiance −5, moral −10).`, expr: 'surpris', speaker: L[0], sfx: 'fail' };
      }
      for (const i of L) relAdd(g, d, i, h, 3);
      return { text: `« Je dis ça, je dis rien… » ${L.map((i) => N(g, i)).join(' et ')} se rangent de ton côté (confiance +3).`, expr: 'suspicieux' };
    },
  },
  // Xavier — JE M'EN OCCUPE !
  rescue: {
    target: null,
    run(g, h, t, d) {
      const s = g.state;
      const hurt = g.presentList().find((i) => s.chars[i].blesse && i !== h);
      if (hurt !== undefined) { g.ctx({}, d, 'skill').doCall('heal', [hurt, 2]); relAdd(g, d, hurt, h, 3); }
      else res(g, d, lowestRes(g), 15);
      if (roll(g, 'rescue') < 35) {
        g.ctx({}, d, 'skill').doCall('injure', [h, 3]);
        return { text: `« Je m'en occupe ! » ${hurt !== undefined ? N(g, hurt) + ' est ' + g.gw(hurt, 'mis', 'mise') + ' à l\'abri' : 'Sortie éclair : +15 de provisions'}… mais Xavier revient avec une belle entaille (santé −3).`, expr: 'fatigue', sfx: 'hurt' };
      }
      return { text: `« Je m'en occupe ! » ${hurt !== undefined ? N(g, hurt) + ' est ' + g.gw(hurt, 'soigné et mis', 'soignée et mise') + ' à l\'abri' : 'Sortie éclair réussie : +15 de provisions'}. Sans une égratignure.`, expr: 'heureux' };
    },
  },
  // Caroline — LES COMPTES SONT PAS BONS
  audit: {
    target: null,
    run(g, h, t, d) {
      const s = g.state; const ctx = g.ctx({}, d, 'skill');
      ctx.doCall('set', ['stocks_audites']);
      res(g, d, 'food', 6);
      let extra = '';
      if (s.flags.raviolis_secret && !s.secrets.cache_raviolis) { ctx.doCall('secret', ['cache_raviolis']); extra = ' Et elle sait exactement qui cache des raviolis.'; }
      return { text: `Caroline recompte tout. « Il manque exactement… rien. Ah si : six boîtes oubliées derrière les chaussettes. » Nourriture +6.${extra}`, expr: 'suspicieux' };
    },
  },
  // Louis — J'Y VAIS EN COURANT
  scavenge: {
    target: null,
    run(g, h, t, d) {
      const k = lowestRes(g);
      if (roll(g, 'scav') < 40) {
        res(g, d, k, 8);
        const junk = ['fauteuil', 'trophee', 'nain_jardin'][roll(g, 'junk', 3)];
        g.ctx({}, d, 'skill').assign(['call', 'item', [['str', junk]]], '+=', 1);
        return { text: `« Deux minutes, je reviens ! » Louis revient avec la moitié de la liste (${k === 'food' ? 'nourriture' : 'eau'} +8)… et un ${junk === 'fauteuil' ? 'fauteuil' : junk === 'trophee' ? 'trophée de pétanque' : 'nain de jardin'}.`, expr: 'rire' };
      }
      res(g, d, k, 16);
      return { text: `Louis part en courant et revient avant que tu aies fini ta phrase : ${k === 'food' ? 'nourriture' : 'eau'} +16.`, expr: 'heureux' };
    },
  },
  // Sacha — C'EST VINTAGE, ÇA VAUT CHER
  trade: {
    target: null,
    run(g, h, t, d) {
      const s = g.state; const k = lowestRes(g, ['food', 'water', 'energy']);
      const junk = ['fauteuil', 'trophee', 'nain_jardin', 'cables', 'bibelot'].find((j) => s.items[j]);
      if (junk) g.ctx({}, d, 'skill').assign(['call', 'item', [['str', junk]]], '-=', 1);
      else s.chars[h].mood = clamp(s.chars[h].mood - 2, 0, 10);
      res(g, d, k, 12);
      return { text: junk ? `« C'est vintage, ça vaut cher. » Sacha échange un objet inutile contre +12 en ${k === 'food' ? 'nourriture' : k === 'water' ? 'eau' : 'énergie'}.` : `Rien à vendre… Sacha sacrifie sa plus belle écharpe (humeur −2) contre +12 en ${k === 'food' ? 'nourriture' : k === 'water' ? 'eau' : 'énergie'}.`, expr: junk ? 'heureux' : 'triste' };
    },
  },
  // Salomé — DOUCE, PAS DOCILE
  protect: {
    target: null,
    run(g, h, t, d) {
      const s = g.state;
      const insist = s.chars[h].lastSkill === s.day - 1;
      s.chars[h].lastSkill = s.day;
      const p = worstPair(g);
      if (insist) {
        for (const i of g.presentList()) if (i !== h) relAdd(g, d, i, h, -2);
        return { text: 'Deux jours de suite, c\'est trop. Salomé perd patience : « Je suis gentille, pas idiote. » Tout le monde baisse les yeux (confiance −2).', expr: 'colere', sfx: 'angry' };
      }
      if (p) { const ctx = g.ctx({}, d, 'skill'); ctx.assign(['call', 'relm', [['num', p[0]], ['num', p[1]]]], '+=', 3); ctx.doCall('forget', [p[0], p[1], 'accusation']); ctx.doCall('forget', [p[1], p[0], 'accusation']); }
      return { text: p ? `Salomé s'assoit entre ${N(g, p[0])} et ${N(g, p[1])}. Un sourire, deux phrases bien placées : la dispute retombe (+3 des deux côtés).` : 'Salomé fait le tour du bunker. Personne ne se dispute. Pour l\'instant.', expr: 'heureux' };
    },
  },
  // Didier — ÇA FUIT ? PLUS MAINTENANT
  repair_big: {
    target: null,
    run(g, h, t, d) {
      const s = g.state;
      res(g, d, 'energy', 18); res(g, d, 'water', 12);
      g.ctx({}, d, 'skill').doCall('unset', ['panne_active']);
      const victim = g.presentList().filter((i) => i !== h)[keyedRoll(s.seed, s.day, 'blague', 17) % Math.max(1, g.presentList().length - 1)];
      if (victim !== undefined) s.chars[victim].mood = clamp(s.chars[victim].mood - 1, 0, 10);
      return { text: `Scotch, clé de 13, et c'est réglé : énergie +18, eau +12. Puis Didier raconte sa blague. ${victim !== undefined ? N(g, victim) + ' soupire.' : ''}`, expr: 'rire', sfx: 'repair' };
    },
  },
  // Nathalie — FOU RIRE GÉNÉRAL
  morale_laugh: {
    target: null,
    run(g, h, t, d) {
      res(g, d, 'morale', 14); res(g, d, 'security', -10);
      g.ctx({}, d, 'skill').doCall('allMood', [1]);
      g.ctx({}, d, 'skill').doCall('set', ['bruit']);
      return { text: '« Ah non, mais attends ! HAHAHAHA ! » Le fou rire est contagieux (moral +14). Dehors, on croit entendre une sirène (sécurité −10).', expr: 'rire', sfx: 'laugh' };
    },
  },
  // Antonin — SOUDURE EXPRESS
  fortify: {
    target: null,
    run(g, h, t, d) {
      const s = g.state;
      res(g, d, 'security', 18);
      const p = 30 + (s.res.energy < 30 ? 20 : 0);
      if (roll(g, 'fortify') < p) {
        g.ctx({}, d, 'skill').doCall('sicken', [h]);
        return { text: 'Soudure express : sécurité +18 ! Mais l\'odeur du métal chaud… Antonin court vers les toilettes (malade).', expr: 'fatigue' };
      }
      return { text: '« Vas-y, j\'suis chaud ! » Trois étincelles plus tard, la porte est renforcée : sécurité +18.', expr: 'heureux', sfx: 'repair' };
    },
  },
  // Lise — MÊME PAS PEUR
  defy: {
    target: null,
    run(g, h, t, d) {
      const s = g.state; const k = lowestRes(g, ['food', 'water', 'energy', 'security']);
      res(g, d, k, 10);
      if (s.leader >= 0 && s.leader !== h) relAdd(g, d, s.leader, h, -2);
      return { text: `« Mais laissez-moi vivre ! » Lise ignore la consigne et trouve plus simple : +10 en ${({ food: 'nourriture', water: 'eau', energy: 'énergie', security: 'sécurité' })[k]}.${s.leader >= 0 && s.leader !== h ? ' Le chef grince des dents.' : ''}`, expr: 'suspicieux' };
    },
  },
  // Jean-Pierre — ON TRINQUE ET ON OUBLIE
  reconcile: {
    target: null,
    run(g, h, t, d) {
      const p = worstPair(g);
      res(g, d, 'food', -5); res(g, d, 'morale', 5);
      if (p) g.ctx({}, d, 'skill').assign(['call', 'relm', [['num', p[0]], ['num', p[1]]]], '+=', 4);
      return { text: p ? `« On trinque et on oublie ! » ${N(g, p[0])} et ${N(g, p[1])} finissent par rire ensemble (+4). Moral +5, nourriture −5.` : 'Petit apéro improvisé : moral +5, nourriture −5.', expr: 'rire', sfx: 'cheers' };
    },
  },
  // Martine — LA SOUPE MIRACLE
  cook: {
    target: null,
    run(g, h, t, d) {
      res(g, d, 'food', -5); res(g, d, 'morale', 14);
      g.ctx({}, d, 'skill').doCall('allMood', [1]);
      return { text: '« Mange d\'abord, discute après ! » Avec deux patates et un cube, Martine nourrit tout le bunker. Moral +14.', expr: 'heureux', sfx: 'cook' };
    },
  },
};

// Disponibilité de la compétence en action libre
export function skillAvailable(g) {
  const s = g.state, h = s.hero;
  const cat = g.heroCat();
  if (cat === 'plan') return g.chars[h].competence_speciale.utilisations_max && s.chars[h].uses >= g.chars[h].competence_speciale.utilisations_max ? 'Déjà utilisé' : 'S\'utilise après une décision';
  if (!g.skillReady(h)) return `Recharge : jour ${s.chars[h].cd}`;
  if (cat === 'cook' && s.res.food < 5) return 'Pas assez de nourriture';
  if (cat === 'reconcile' && s.res.food < 5) return 'Pas assez pour un apéro';
  return true;
}
