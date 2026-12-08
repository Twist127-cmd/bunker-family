# Game Design Document — BUNKER FAMILY (document vivant)

## Promesse
Survie narrative humoristique en pixel art, 240×280, 4 boutons. On incarne **un** des 18 survivants V3 ; les 17 autres vivent leur vie, réagissent, se vexent, s'allient. 30 jours = 30 tours enchaînables, 20 à 40 minutes. Environ 70 % comédie familiale, 20 % survie, 10 % mystère.

## Boucle d'une journée (implémentée)
1. **Bilan** : entretien quotidien (nourriture −4, eau −4, énergie −4, moral −1, sécurité −2 ; ajusté par drapeaux : rationnement, potager, ordinateur), pénuries (faim/soif blessent), retours d'absence, humeur qui suit le moral.
2. **Comportements automatiques** (fiches V3) : jusqu'à 2 proches agissent seuls si leur condition est réunie (Éric répare si énergie < 40, Martine nourrit si nourriture < 40…).
3. **Événement principal** (+ secondaire possible), choisi par l'ordonnanceur. Le jour 1 tire une **scène d'ouverture parmi 5** (café disparu, rationnement des biscuits, générateur « que je sais réparer », papier toilette, première nuit), chacune avec ses conséquences.
4. **2 à 5 décisions** ; options spéciales selon la compétence du héros (★) ; tests de caractéristique affichés en %.
5. **Résolution** : texte, réussite/échec, variations de ressources et de relations, puis **réactions** conditionnelles de 0 à 2 proches.
6. **Action libre** (une par jour).
7. Jour suivant immédiat.

## Ressources
Nourriture, Eau, Énergie, Moral, Sécurité (0–100). Seuils de crise à 20 : faim → `crise_faim`, soif → `crise_soif`, énergie → `gen_panne`, moral → `crise_mutinerie`, sécurité → `crise_intrusion`. Objets narratifs : piles, médicaments, pièces détachées, chocolat, café, clé « P.I. », bûche, objets inutiles (fauteuil, trophée, nain de jardin, bibelot) revendables par Sacha.

## Personnages
18 fiches V3 importées (`data/family/characters.json`) : 6 stats (total 30), 3 forces, 3 faiblesses, compétence, comportement auto, graine d'intrigue, phrase culte, liens. Couche de jeu documentée (`gameplay_overlay.json`) : tags, mécanique de compétence, allié naturel, rival, objet, peur, manie. **Le genre grammatical** (accords français) est tiré du texte des fiches V3 (source citée par personnage).

État en partie : santé, humeur, blessé, malade, absent, recharge de compétence. **Relations directionnelles** 18×18 (−10…+10), initialisées par les liens V3 (partenaire 7, parent/enfant 5, fratrie 4 ; −1 si « à confirmer »), allié (4), rival (−1). **Mémoire** : accusation, confiscation, humiliation, rumeur, trahison, vexation, rancune… utilisée par les votes, les répliques et les réactions.

## Compétences (18, toutes exécutables)
| Personnage | Compétence V3 | Mécanique |
|---|---|---|
| Éric | Ça doit marcher | énergie +22, annule une panne ; 1/4 : bruit inquiétant → incident à J+2 |
| Valérie | Les mains magiques | réconfort (Chance) : humeur +3, santé +1 ; sinon « un vrai médecin » |
| Clément | Plan B, puis plan C | annule une décision après son résultat, 1×/partie |
| Marie | Bobo ou zombie ? | soin +4 sans médicament, recharge 4 j |
| Pierre | Un coup de clé… | énergie +14 ; 30 % casse autre chose |
| Hatim | MY BOY ! | moral +8, humeur des 2 plus déprimés +3 ; sécurité −8 |
| Maëlle | On m'a dit que… | +3 confiance de 2 proches ; démasquée : moral −10 |
| Xavier | Je m'en occupe ! | sauve un blessé ou +15 provisions ; 35 % blessé |
| Caroline | Les comptes sont pas bons | révèle le voleur, protège le stock, +6 |
| Louis | J'y vais en courant | +16 nourriture/eau ; 40 % oublie la moitié + objet absurde |
| Sacha | C'est vintage, ça vaut cher | objet inutile → +12 ressource la plus basse |
| Salomé | Douce, pas docile | pire relation +3 dans les deux sens ; 2 jours de suite → colère |
| Didier | Ça fuit ? Plus maintenant | énergie +18, eau +12 ; blague |
| Nathalie | Fou rire général | moral +14, humeur +1 ; sécurité −10 |
| Antonin | Soudure express | sécurité +18 ; 30 % malade |
| Lise | Même pas peur | +10 ressource la plus basse ; chef −2 |
| Jean-Pierre | On trinque et on oublie | pire relation +4, moral +5 ; nourriture −5 |
| Martine | La soupe miracle | nourriture −5 → moral +14, humeur +1 |

## Actions libres
Parler (confiance, humeur, apaise une rancune, répliques à indices), Réparer (Bricolage), Fouiller (Chance : objets, secrets, clé), Se reposer, Distribuer des rations, Monter la garde (Physique), Soigner (médicaments), Compétence ★, Finir la journée.

## Intrigues (19, sélection par partie)
Fondatrices toujours actives : générateur, radio, guerre du pouvoir (élections = chapitre), pièce interdite. Puis 3 à 5 secondaires tirées par la graine + une dominante. Le tunnel et le secret de famille sont **débloqués** par la pièce interdite ou l'inconnu. Voir `docs/CONTENT_COVERAGE.md` pour la liste des liaisons croisées (ex. bouton rouge → ouvre la pièce interdite ; raviolis → coalition → élections ; marché noir → achat du pouvoir ; potager → champignons ; radio → faux convoi → pillage).

**Guerre du pouvoir / Élections** : la guerre du pouvoir est l'arc global (qui commande, règlement, résistance, coup d'État) ; les élections sont un chapitre (`pouvoir_elections`) que d'autres intrigues peuvent provoquer (coalition des rancuniers). Le vote suit les relations, la mémoire (accusations, trahisons) et la campagne.

## Dialogues et anti-répétition
* **Variantes** : chaque réaction, comportement automatique, réplique de conversation et épilogue peut avoir plusieurs formulations (436 au total). Le moteur choisit la formulation **la moins utilisée de la partie** (départage reproductible par la graine) : aucune phrase ne revient tant qu'il en reste une neuve.
* **Délai de réaction** : une même réaction ne revient pas avant 2 à 4 jours (`cooldown`), et les personnages qui ont déjà beaucoup réagi passent la main (usure).
* **Conversations** : 8 à 12 répliques par personnage selon la relation, l'humeur, les intrigues, les rancunes, le héros incarné et l'avancée de la partie ; les répliques déjà entendues perdent la priorité.
* **Comportements automatiques** : cooldown allongé pour les plus fréquents (Martine, Caroline, Didier, Éric) et usure pour laisser agir les autres.
* **Mesure** : la simulation compte les répliques affichées par partie (~120) et leur taux de répétition (~10 %, pire réplique 3×). Un test bloque toute régression au-delà de 15 %.

## Fins (18)
Nouvelles fins liées aux personnages secondaires : le gardien du bunker (monstre apprivoisé, gardien de 1987), les voisins d'en haut (alliance avec l'extérieur), le bunker du futur (expérience réussie de Léonie), la famille élargie (visiteurs adoptés).

**Durée** : partie complète (30 jours) ou **partie express (12 jours)** — même contenu, le moteur raisonne en « jours d'histoire » (1-30) accélérés ; délais des conséquences et consommation adaptés ; difficulté équivalente mesurée par simulation (~9 % de défaites en jeu prudent).

Défaites anticipées : mutinerie (moral 0), dernier ravioli (3 jours sans nourriture), exode raté (2 jours sans eau, sécurité 0, ou héros à bout de forces). Victoires anticipées : sauvetage radio, fuite par le tunnel. Fins du jour 30 par priorité : gouvernement du marché noir, ordinateur au pouvoir, dictature de Mémé, Noël malgré tout, famille parfaite, communauté autonome, grand mensonge, bunker sans café, les survivants. Chaque fin affiche **pourquoi**, les dernières décisions, le meilleur allié, le pire rival, le chef, les statistiques, et **jusqu'à 3 variantes d'épilogue** personnalisées (chef final, rancunes, secrets, chat adopté, potager, réveillon… — `data/endings/epilogues.json`).

## Choix de design
* **Aucune mort** de personnage réel (cadeau familial) : santé à 0 → repos forcé de 3 jours (absent des scènes). Le héros à 0 → défaite « exode raté ».
* Champignons : le jeu rappelle explicitement de ne jamais manger de champignon inconnu.
* Valérie : ses « soins énergétiques » sont du réconfort ; les vraies blessures exigent Marie ou des médicaments.
* Décision en deux appuis (sélection + confirmation), jamais annulable (sauf Plan B de Clément, compétence V3).
