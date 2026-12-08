# Guide d'écriture et de validation du contenu

## Ton
Satirique, accessible à toutes les générations, très drôle, parfois piquant. Phrases courtes, mots courants, pas de jargon. Le comique naît du contraste entre la catastrophe mondiale et les petites querelles. **Jamais** de moquerie sur des caractéristiques sensibles. Les répliques sont des répliques de personnages de jeu, pas de vraies citations. Ne pas inventer de nouvelle personne de la famille (l'« inconnu » à la porte reste anonyme, sans portrait).

## Contraintes d'écran
Une page de dialogue ≈ 9 lignes de ~45 caractères. Viser 1 à 2 phrases par page, 2 pages maximum par événement. Libellé de choix ≤ 2 lignes. Le moteur pagine automatiquement, mais un texte court reste la règle.

## Format d'un événement (`data/events/*.json`)
```json
{
  "id": "ravi_cache", "title": "Douze boîtes de raviolis", "arc": "voleur", "prio": 1, "once": true,
  "dayMin": 2, "bg": "dortoir", "cond": "food < 80",
  "roles": { "cacheur": { "any": ["martine", "jean_pierre"] },
             "temoin": { "cond": "tag(x,'curieuse')", "pick": "random", "optional": true } },
  "speaker": "cacheur", "expr": "mefiant", "tags": ["nourriture", "secret"],
  "text": ["Sous le matelas de {cacheur} : douze boîtes…"],
  "choices": [
    { "label": "Confisquer", "effects": "food += 15; rel(cacheur, hero) -= 4; schedule(\"ravi_vengeance\", 4)",
      "text": "…", "expr": "furieux", "tags": ["confiscation"] },
    { "label": "Négocier", "check": { "who": "hero", "stat": "social", "dc": 5 },
      "success": { "text": "…", "effects": "food += 6" }, "fail": { "text": "…", "effects": "food += 3" } },
    { "label": "Réparer sans pièce", "skill": ["repair", "repair_big"], "effects": "energy += 20" }
  ]
}
```

### Variantes
Une page de `text`, un `text` de choix ou de `success`/`fail` peut être un **tableau de variantes** : le moteur choisit la moins utilisée de la partie (figée à l'ouverture de l'événement). À utiliser pour tout événement qui peut revenir (`cooldown`, crises, quotidien).

### Gabarits de texte
`{role}` → prénom · `{role?texte}` → prénom ou « texte » si le rôle optionnel est vide · `{role|forme masc|forme fém}` → accord selon le genre grammatical de la fiche V3 · `{hero}`, `{leader}`.

### Rôles
`id` (personnage fixe, jamais le héros sauf `allowHero`), `any` (premier présent de la liste), `cond` + `pick` (`random`, `max:stat`, `min:stat`, `maxrel[:role]`, `minrel[:role]`, `lowmood`), `hero: true`, `optional: true`. Variable `x` = candidat dans `cond`.

### Conditions (fonctions)
`flag, counter, arc, arcOn, dominant, seen, seenAgo, pending, rel, stat, hp, mood, present, bound, tag, is, isHero, heroIs, heroSkill, skillCat, item, secret, status, mem, relAvg, min, max, abs, char, chance` ; identifiants : `food water energy morale security day hero leader present_count`, noms de rôles, identifiants de personnages.

### Effets
`ressource += n` · `leader = role` · `rel(a,b) ±= n` · `relm(a,b) ±= n` (mutuel) · `hp(a)`, `mood(a)`, `counter("x")`, `arc("x")`, `item("x")`, `status(a,"blesse")` · `set/unset("x")` · `secret("x")` · `schedule("ev", jours)` · `cancel("ev")` · `memory(a,b,"accusation")` · `forget(a,b[,k])` · `injure(a,n)` · `heal(a,n)` · `sicken(a)` · `away(a,n)` · `allMood(n)` · `relAll(a,n)` · `unlockArc("x")` · `endGame("fin")` · `election(c1,c2,…)` · `journal("…")` · `sfx("id")`.

## Dialogues (réactions, comportements auto, conversations, épilogues)
Les champs `line` (réactions) et `text` (comportements auto, conversations, épilogues) acceptent **une chaîne ou un tableau de variantes**. Écrire au moins 3 formulations pour toute réplique susceptible de revenir. Options : `cooldown` (jours avant retour d'une réaction, défaut 2), `prio`, `once` (conversation unique), `cond` (`x` = la personne qui parle).
```json
{ "key": "pierre_fete", "who": "pierre", "on": ["fete"], "cooldown": 2, "expr": "hilare",
  "line": ["« Ça passe, tranquille ! »", "Pierre soulève une table pour faire de la place.", "…"] }
```
Contrôle : `npm run sim` affiche le taux de répétition des répliques ; objectif < 10 %, plafond testé 15 %.

## Validation
`npm run build` refuse tout contenu invalide (syntaxe, rôle inconnu, `schedule` vers un événement absent, secret non déclaré, conséquence jamais planifiée). Puis `npm run sim` (400 parties) doit afficher **0 erreur**, **0 répétition** et idéalement **0 événement jamais vu**. Enfin `node tools/coverage.mjs` met à jour le tableau de couverture.
