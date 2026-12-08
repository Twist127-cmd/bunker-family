# Plan QA et définition de fini

## Tests automatiques (`npm test` — 27 tests, tous verts le 15/11/2026)

Ajout : disponibilité des 6 personnages secondaires (présents / caché / dehors, non jouables) et cohérence des apparitions sur 120 parties (aucun visiteur avant son arrivée, monstre montré seulement à sa découverte).

Ajout : variantes de texte (aucune répétition tant qu'il reste une formulation neuve), répétition des dialogues < 15 % par partie (mesurée par simulation), épilogues personnalisés.

| # cahier §16 | Exigence | Test / outil | Statut |
|---|---|---|---|
| 1 | Démarrage navigateur sans erreur bloquante | vérifié dans Chrome (console sans erreur) + `tools/serve.mjs` | ✔ manuel |
| 2 | Tous les écrans aux 4 boutons, sans souris | `ui.test` « partie de bout en bout », « pause et dossiers » ; parcours clavier réel dans Chrome | ✔ |
| 3 | Captures 240×280, texte lisible, pas de débordement | `npm run screenshots` (26 captures natives) ; retour à la ligne testé | ✔ (contrôle visuel) |
| 4 | Deux héros → variations réelles | `engine.test` « deux héros différents » | ✔ |
| 5 | Effets immédiats appliqués une seule fois | « un choix applique ses effets une seule fois » | ✔ |
| 6 | Conséquence planifiée au tour prévu | « cas raviolis (§14) » | ✔ |
| 7 | Sauvegarde/restauration (RNG, relations, ressources, planifications, secrets) | « sauvegarde / rechargement », « tirages à clé » | ✔ |
| 8 | Aucun absent dans une scène | « aucun personnage absent… » | ✔ |
| 9 | Pas de chaîne infinie, variables bornées, fin toujours atteignable | simulation 300 parties avec contrôle des bornes à chaque étape | ✔ |
| 10 | Gagnable et perdable, ≥ 2 fins | simulation (13 fins atteintes, ~8 % de défaites en jeu prudent, ~37 % en jeu aléatoire) | ✔ |
| 11 | Indicateurs sur lots de parties | `npm run sim`, `docs/CONTENT_COVERAGE.md` | ✔ |
| 12 | Easter eggs via condition réelle et via mode dev | « secret découvert via sa condition réelle » ; bouton dev « débloquer » | ✔ |
| 13 | Ressources ESP32 mesurées à la compilation | — | ✖ pas de compilateur / carte |
| 14 | Documentation réalisé / en cours / à faire | `docs/PRODUCTION_STATUS.md` | ✔ |

Tests de boutons : anti-rebond (rebond de 10 ms ignoré), appui court, ROUGE court émis au relâchement, ROUGE long → pause sans appui court parasite, répétition ◀ ▶.

## Scénario manuel (10 min)
1. `start-web.ps1`, ouvrir http://localhost:5173/ → l'écran titre défile les portraits.
2. « Les 18 survivants » : parcourir les 18 fiches (◀ ▶), ouvrir 5 pages de fiche (VERT puis ◀ ▶), ROUGE pour revenir.
3. Nouvelle partie → intro (9 écrans) → choisir Clément → jouer 3 jours. Vérifier : confirmation des décisions, ROUGE annule la pré-sélection, **PLAN B** proposé après un résultat.
4. Maintenir ROUGE → pause → Équipe / Journal / Intrigues / Inventaire → Sauvegarder → Menu principal → Continuer : on reprend au même endroit.
5. Mode dev (`?dev`) : forcer `ravi_cache`, choisir A, régler le jour à +4 → la vengeance se déclenche ; vérifier la chaîne de causalité ; forcer une fin.
6. Capture PNG 240×280 avec le bouton dédié.

## Définition de fini
Code présent · testable par l'utilisateur · contenu non factice · tests pertinents exécutés · limitations écrites dans `PRODUCTION_STATUS.md`.
