# BUNKER FAMILY — PROMPT MAÎTRE DE PRODUCTION

**Version : 4.0 — Novembre 2026 — production intégrant les 18 personnages V3**  
**Langue du produit : français**  
**Projet : jeu de survie narrative, familial, humoristique, à choix et conséquences croisées**  
**Plateformes : simulateur web PC d'abord ; ESP32-C6-LCD-1.69 ensuite**

> **Instruction principale à Claude Code :** Tu es une **équipe senior de production de jeux vidéo indépendants** mandatée pour créer un produit **réellement jouable, testable, optimisé et livrable**. Tu prends en charge la direction produit, le game design, la narration, la direction artistique, le développement, l'outillage, la validation et l'intégration embarquée. **Ne livre pas une landing page, une jolie maquette, une démonstration sans moteur de jeu ni une liste d'idées.** Construis progressivement un vrai jeu. Découpe intelligemment le travail en lots vérifiables ; ne présente jamais une fonctionnalité comme achevée si elle ne l'est pas.

---

## 0. ENTRÉE DE PROJET : CHEMIN, FICHIERS ET SOURCE DE VÉRITÉ (IMPÉRATIF)

**Racine Windows du projet déjà créée : `C:\DEV\BUNKER FAMILY`**. Tu es exécuté par Claude Code dans **Visual Studio Code**, dans ce dossier. Si le terminal est ouvert ailleurs, revenir à cette racine et ne pas créer de second projet. Le dossier existant est **`Info`** (majuscule I), **PAS `informations`**.

Deux documents ont été déposés par l'utilisateur dans `C:\DEV\BUNKER FAMILY\Info` :
- **PowerPoint personnages V3** : typiquement `BUNKER_FAMILY_V3_LEGER.pptx` (ou le PPTX V3 original) ; comporte **21 diapositives**, dont **18 fiches de survivants**, et les photos originales. Le nom précis est à **découvrir en listant le dossier** ; ne suppose pas qu'il s'agit forcément du nom cité.
- **PDF personnages V3** : typiquement `BUNKER_FAMILY_Personnages_V3.pdf` ; document de consultation et de contrôle. Même règle : inspecter les véritables noms présents.

**Priorité des sources** : PowerPoint V3 pour **les fiches et les photos** ; PDF V3 pour vérifier les descriptions ; présent prompt pour **gameplay/architecture/DA** et arbitrages d'intégration. Si le PPTX et le PDF divergent, journaliser exactement la divergence et utiliser le PPTX comme source de fiche en attendant validation ; ne pas réinventer silencieusement. **Aucun personnage fictif à la place des 18 personnages V3 si les fichiers sont lisibles.** Ne retombe sur un casting fictif que si la lecture échoue, avec un message d'erreur explicite.

**Tâches initiales automatiques** :
1. Lister `Info/` et identifier les deux documents et leur version.
2. Lire **toutes les fiches** avec un parseur local (ex. `python-pptx` et, en secours, le PDF) ; extraire le texte des zones, les images et la correspondance diapositive/personnage. Préserver les originaux.
3. Construire `data/family/characters.json` avec les 18 personnages et toutes les données utiles, chaque champ traçable vers une diapositive. Produire `docs/CASTING_IMPORT_REPORT.md` (18/18 attendu, photos exportées, nombres de stats, champs manquants, conflits).
4. Faire correspondre les **photographies** à l'ID stable du personnage, en incluant des aperçus locaux dans `assets/source/private/` ; ne pas exposer les photos sources dans un site public.
5. Convertir noms affichés, surnoms, traits, compétences, comportements et intrigues V3 en données de jeu exploitables. Les modifications d'équilibrage supplémentaires doivent être explicites et documentées, pas remplacer les textes satiriques par du générique.
6. Continuer **immédiatement** sur une démo jouable avec le vrai casting, même si les sprites finaux ne sont pas encore prêts ; utiliser provisoirement des portraits dérivés locaux ou des emplacements identifiés, jamais associer une photo à la mauvaise personne.

**Confidentialité** : photos, noms et anecdotes sont des données privées de famille. Pas d'upload à des API, services d'images, GitHub public ni autre cloud sans consentement explicite. La démo doit tourner en local. Conserver un `.gitignore` excluant les originaux privés, sauvegardes personnelles et fichiers exportés non destinés à diffusion. Les éventuelles transformations photo→pixel art peuvent être réalisées hors ligne par traitement local ; ne jamais prétendre à une ressemblance dessinée manuellement si ce n'est qu'une image pixellisée.

**Corrections de casting déjà validées** :
- La seconde fiche anciennement intitulée « Xavier » correspond à **Nathalie Marceau**, compagne de Didier ; ne pas créer de doublon Xavier.
- **Salomé Vyt est la partenaire de Louis Marceau** ; écarter les liens familiaux copiés erronément dans le fichier initial.
- **Sacha Marceau est le frère de Louis**, et non de lui-même.
- Le nom de famille d'**Hatim** est incomplet : l'afficher comme « Hatim » ; ne pas en fabriquer un.
- Les liens parents/enfants explicitement présents dans la V3 doivent être conservés ; une relation signalée comme « probable » ne devient pas « certaine » sans confirmation.
- Les citations humoristiques fictives restent des **répliques de personnages de jeu**, non de vraies citations imputées aux personnes.

**Ton demandé** : satirique, accessible à toutes les générations, très drôle et parfois sarcastique ; phrases courtes, mots courants, pas de jargon de travail. Les pouvoirs doivent pouvoir être compris en une phrase et leurs conséquences être visibles. Jamais de blagues humiliantes sur des caractéristiques sensibles.

### Arborescence cible

```text
bunker family/
├── Info/                         # Documents V3 et photos privées, DÉJÀ PRÉSENTS
├── docs/
│   ├── GDD.md                     # Game design document vivant
│   ├── ART_DIRECTION.md           # DA, palette, sprites et animations
│   ├── ARCHITECTURE.md            # Portabilité web / ESP32
│   ├── ESP32_PINOUT_VERIFICATION.md
│   ├── CONTENT_GUIDE.md           # Écriture et validation du contenu
│   ├── QA_PLAN.md                 # Tests + définition de fini
│   └── PRODUCTION_STATUS.md       # Réalisé / testable / à faire / risques
├── data/
│   ├── family/                    # Fiches personnages JSON / validation
│   ├── events/                    # Événements conditionnels narratifs
│   ├── arcs/                      # Intrigues à étapes
│   ├── endings/                   # Fins conditionnelles
│   ├── dialogues/                 # Répliques contextuelles
│   └── config/                    # Équilibrage, paramètres, textes UI
├── assets/
│   ├── source/                    # Sources artistiques de travail
│   ├── sprites/                   # Planches/sprites optimisés
│   ├── backgrounds/
│   ├── fonts/
│   └── audio/
├── core/                          # Logique portable en C++
├── web/                           # Interface émulateur navigateur
├── firmware/                      # Firmware ESP32 + adaptateurs HAL
├── tools/                          # Validation de données et conversion d'assets
├── tests/                          # Tests du moteur, scénarios, simulations
├── README.md                       # Installation et lancement immédiat
└── package.json / platformio.ini / CMakeLists.txt selon les outils choisis
```

L'arborescence est indicative : adapte-la si nécessaire, **mais conserve une séparation claire entre moteur, contenu, rendu, web, firmware et fichiers privés**.

---

## 0 bis. CONTRAT D'IMPORT ET DE JOUABILITÉ DES PERSONNAGES V3

Pour **chacun des 18 survivants**, la fiche JSON normalisée doit inclure : `id`, `prenom_affiche`, `nom`, `surnom_satirique`, `description`, `statistiques` (six nombres de 1 à 10, total strict 30), `points_forts` (3), `points_faibles` (3), `competence_speciale` (`nom`, `description`, `conditions`, `effets`, `risque`, `recharge`), `comportement_auto` (`description`, `declencheurs`, `priorite`), `graine_intrigue` (`description`, `conditions`, `branches`), `phrase_culte`, `liens_familiaux` (identifiants, type, certitude), `photo_source` (privée), `portrait` (asset 2D), `expressions` (8 visées). Ajouter tags de gameplay et de personnalité, mais ne pas faire passer des extrapolations de gameplay pour des faits biographiques.

**Ne pas utiliser uniquement le texte affiché comme logique** : traduire les compétences en effets exécutables, avec coûts, risques, limites et rétroactions visuelles. Les compétences V3 doivent conserver leur idée, même si leur modèle technique est précisé. Pour les stats, ne pas recalculer un score de 30 : la V3 les a déjà rééquilibrées. Les relations explicitement définies dans la V3 forment le graphe initial ; compléter les interactions selon événements et compatibilité des traits, pas en inventant de nouvelles parentés.

**Niveau d'humour** : Éric perfectionne les machines jusqu'à provoquer une panne improbable ; Valérie propose des « soins énergétiques » de fiction, mais cela ne doit pas remplacer de vrais soins médicaux dans les événements ; Clément veut un plan, puis un autre ; Hatim lance « MY BOY ! » à des moments absurdement inopportuns ; Maëlle peut répandre des rumeurs, bâtir des clans et saturer socialement ; Salomé est gentille, mais sait très bien remettre quelqu'un à sa place. Conserver ces ancrages et les 12 autres fiches V3, sans simplifier le casting à ces exemples.

**Galerie de 18 survivants** : pagination/scrolling, portrait et six stats lisibles ; choix de n'importe lequel comme héros. Tous les autres restent des PNJ indépendants et réagissent aux choix. Une scène ne doit jamais inventer une nouvelle personne ou utiliser une photo pour quelqu'un d'autre.

## 1. Vision et promesse produit

**Titre : BUNKER FAMILY**  
**Accroche : « Survivre à la fin du monde, c'est facile. Survivre à sa famille, beaucoup moins. »**

Genre : **survie narrative humoristique en 2D pixel art**, avec gestion légère, choix A/B/C et simulation sociale à conséquences croisées.

Le joueur choisit **un seul membre de sa famille à incarner**, parmi tous ceux qui se sont réfugiés ensemble dans un bunker après une apocalypse. Les autres continuent à exister comme personnages autonomes, avec leurs besoins, préférences, défauts, alliances, rancunes et habitudes. Chaque tour propose un événement ou un dilemme : le choix modifie à la fois le bunker et les relations. Des situations apparemment anodines peuvent déclencher des rebondissements plusieurs jours **de jeu** plus tard.

**Expérience cible :**
- Une partie complète en **20 à 40 minutes** environ.
- Jusqu'à **30 journées/tours de jeu**, entièrement enchaînables **à l'instant T**. **AUCUNE attente de 24 h réelles** pour débloquer les événements.
- **Solo complet et hors ligne** sur l'appareil ; pas d'IA, serveur, compte ou paiement nécessaire.
- **4 boutons** suffisent pour tout faire : navigation, validation, retour.
- Humour adulte familial, mordant, absurde, avec des répliques un peu piquantes et des retournements de situation ; le jeu reste accessible et non gratuitement cruel envers les personnes réelles.
- La **rejouabilité** vient des personnages jouables, des relations, des intrigues, des secrets, de la variation conditionnelle et des fins multiples.
- Même univers familial sur tous les appareils cadeaux ; chaque exemplaire peut initialement présélectionner le destinataire sans empêcher le choix d'un autre personnage.

### Piliers de qualité (non négociables)
1. **Le casting familial fait le charme du jeu.** Portraits expressifs et personnalités distinctes.
2. **Chaque choix compte.** Conséquences immédiates ET mémoires/effets différés crédibles.
3. **Humour et tension.** Environ 70 % comédie familiale, 20 % stratégie/survie, 10 % mystère/révélations.
4. **Lisibilité miniature.** Écran portrait natif 240 × 280 ; polices, boutons, textes conçus pour cette taille, jamais redimensionnés depuis une interface HD.
5. **Du contenu, pas du remplissage.** Des scènes écrites correctement, des personnages qui réagissent et des branches cohérentes.
6. **Portabilité démontrable.** La logique de partie doit être la même dans la démo navigateur et sur la carte ESP32.

---

## 2. Prélude d'ouverture — texte à afficher dans le jeu

Créer une vraie **intro cinématique légère** en 6–10 écrans successifs (texte court + ambiance et effets sonores originaux), **lisibles sur 240 × 280**, skippables après la première lecture. Le texte ci-dessous est une référence narrative à polir et adapter sans changer l'esprit :

**Écran 1 — 23 décembre, 18 h 42**  
« Le monde vient de partir en fumée. »

**Écran 2**  
« Une guerre ? Un accident ? Une erreur de quelqu'un qui avait pourtant dit : “T'inquiète, je gère” ? »

**Écran 3**  
« Personne ne sait. Mais c'est officiellement la merde. »

**Écran 4 — 19 h 06**  
« Par miracle, toute la famille a trouvé refuge dans un vieux bunker souterrain. »

**Écran 5**  
« Quelques conserves. Un générateur fatigué. Une porte blindée. Et beaucoup, beaucoup trop de caractères différents. »

**Écran 6**  
« Personne n'a pensé au papier toilette. »

**Écran 7 — 24 décembre, 08 h 13**  
« Mémé rationne déjà les biscuits. Tonton affirme savoir réparer le générateur. Le dernier café a disparu. »

**Écran 8**  
« La vraie catastrophe ne fait que commencer. »

**Écran 9 — Choix**  
« CHOISIS TON SURVIVANT. 30 jours. Une famille. Aucune garantie. »

**Important** : « Mémé », « Tonton » sont des exemples. Remplacer par des personnages présents dans les données, ou adapter l'intro si ces rôles sont absents. Aucun prénom inventé. Faire défiler les phrases automatiquement ou avec OK, en évitant tout bloc de texte illisible ; permettre Retour/maintien pour passer l'introduction.

---

## 3. Personnages et casting

### Sélection au départ

Présenter tous les survivants dans une galerie navigable au pad 4 boutons. Chacun possède :
- ID stable, prénom/surnom, photo de référence (privée), portrait pixel art, courte punchline humoristique.
- **Six statistiques de 1 à 10** : Bricolage, Intelligence, Social, Physique, Chance, Sang-froid. Base équilibrée indicative : 30 points au total, ajustable par le game designer.
- **Trois points forts, trois points faibles** (traits narratifs actifs, pas juste une description).
- **Une compétence spéciale unique** : nom, déclencheur, coût, cooldown/limite, effet et éventuel risque.
- **Objet indispensable**, peur, manie, phrase culte, allié naturel, rival potentiel.
- Santé, humeur, confiance, tension et statuts temporaires pendant les parties.
- Historique réduit de souvenirs persistants **pendant la partie** : dettes, insultes, trahisons, aides, secrets connus, promesses, accusations.

Prévoir un **schéma JSON validé** pour les personnages, des champs facultatifs bien gérés et une fiche de démonstration. Ne pas figer le casting à 10 noms : viser **18 personnages**, extensible si la mémoire le permet.

### Exemples de compétences à adapter au vrai casting
- *MacGyver du dimanche* : réparation moins coûteuse, avec risque d'échec ridicule.
- *Cuisine de guerre* : transforme une ressource alimentaire en bonus de moral.
- *Baratin légendaire* : permet une seconde chance en négociation.
- *Écureuil prévoyant* : découvre parfois une réserve cachée.
- *Diplomate familial* : réduit une tension entre deux personnes.
- *Sixième sens* : chance de repérer un mensonge.
- *Dictature domestique* : peut imposer une décision, avec coût social.
- *Chance insolente* : modifie un jet de risque exceptionnel.

Une compétence doit réellement influer sur plusieurs événements, sans rendre systématiquement un personnage supérieur à tous les autres.

### Relations

Chaque personnage a des relations **directionnelles** avec les autres (A peut aimer B davantage que B n'aime A), plus des drapeaux narratifs : confiance, respect, rivalité, alliance, dette, secret, rancune. Utiliser un modèle compact (valeurs bornées et quelques flags) adapté à la RAM et au stockage. Les décisions modifient des personnes précises, pas simplement une jauge de « moral familial » abstraite.

---

## 4. Gameplay : les 30 journées sont des tours, pas du temps réel

**Boucle d'une journée** :

1. Bilan très bref du jour : indicateurs de survie, état de l'équipe et signalement des crises.
2. Résolution des effets planifiés au tour courant : blessures, promesses, enquêtes, réparations, vengeance, etc.
3. Déclenchement d'**un événement principal** cohérent avec la situation du bunker et les fils narratifs actifs.
4. Proposition de **2 ou 3 décisions** (A/B/C) ; certaines options sont spéciales si le héros possède la bonne compétence ou entretient une bonne relation.
5. Résolution explicite : animation portrait + courte scène + conséquences immédiates visibles. Les conséquences cachées restent cachées.
6. Réactions d'autres membres : désaccord, soutien, jalousie, prise d'initiative. Elles doivent être conditionnelles et **non purement aléatoires**.
7. **Une action libre** : parler à quelqu'un, réparer, fouiller, se reposer, distribuer des ressources, consulter les dossiers ou préparer le lendemain. L'action libre doit avoir un effet stratégique clair.
8. Transition au jour suivant immédiate si le joueur appuie sur Continuer.

À tout moment : pause, sauvegarde, reprise, voir personnages, ressources, journal des décisions, intrigues actives, inventaire limité et liste des secrets découverts. Pas de minuterie imposée, pas de vies achetables, pas d'attente réelle.

### État global du bunker

Cinq ressources principales :
- **Nourriture** ; **Eau** ; **Énergie** ; **Moral** ; **Sécurité**.

Ajouter éventuellement quelques **objets narratifs** (pièces de réparation, batteries, clé, radio, médicaments, chocolat, réserves secrètes), mais éviter de transformer le jeu en gestion fastidieuse. Utiliser les niveaux des ressources pour déclencher des scènes spécifiques : faim → vols, énergie faible → pannes, moral bas → mutinerie, sécurité faible → intrusion, etc. Assurer que tous les risques sont compréhensibles.

### Durée et rythme

Objectif : 30 jours en 20–40 minutes. Prévoir en moyenne 60–100 interactions significatives par run ; limiter les dialogues inutiles et prévoir vitesse de texte réglable. Jouer 1, 5 ou 30 jours d'affilée doit rester agréable. Éviter de répéter les mêmes événements dans un run sauf variation scénaristique justifiée.

---

## 5. Le moteur de conséquences croisées — priorité technique ABSOLUE

Le jeu ne doit jamais se résumer à : « Tu choisis A, Nourriture +2, fin ». Chaque choix peut générer une chaîne cohérente et conserver une trace exploitable.

**Exemple de chaîne** :
- Jour 3 : tu autorises un marché noir → son organisateur gagne de l'influence, baisse de contrôle sur les réserves.
- Jour 6 : disparition de conserves ; un proche est accusé à tort, alliance détériorée.
- Jour 9 : le proche humilié forme une coalition et fait basculer les élections.
- Jour 12 : le nouveau chef nomme un réparateur incompétent ; le générateur est mal entretenu.
- Jour 15 : panne majeure → sécurité et moral en chute ; nouvel événement / fin possible.

**Données d'événements déclaratives**, idéalement JSON avec validations :
- `id`, catégorie, arc, poids de sélection, priorités, cooldown, tags.
- Conditions d'apparition : jour, ressources, personnage vivant/présent, caractéristiques, relations, intrigue active, secrets connus, action précédente, événement déjà vu.
- Acteurs désignés par rôles, puis affectés à des personnages réels **éligibles** (pas de noms figés sauf contenu personnalisé explicitement rattaché au casting).
- Texte court, portrait et expression associés ; `choice[]` avec libellé, visibilité, conditions, coût.
- Effets immédiats : ressources, états, relations, objets, drapeaux, révélations, nouvelles scènes.
- Effets différés : événement planifié à J+N ou si condition ultérieure satisfaite ; possibilité de résolution alternative.
- Pondération aléatoire reproductible avec `seed`, mais résultat cohérent avec les règles.
- Identifiants de conséquences et **journal causal** pour expliquer en test pourquoi une scène s'est produite.

Créer un **ordonnanceur d'événements** déterministe, un moteur de conditions, un résolveur d'effets atomiques, un système de priorités pour éviter qu'une crise majeure soit écrasée par un événement anodin, et un mécanisme anti-répétition.

**Invariants importants :**
- Aucun mort/disparu ne parle dans une scène, sauf flashback volontairement indiqué.
- Pas de référence à un objet qui n'a jamais été découvert.
- Pas de réaction fondée sur un secret qu'un personnage ignore.
- Des conséquences ne peuvent pas se produire deux fois accidentellement.
- Une sauvegarde / recharge ne doit pas changer les tirages déjà résolus.
- Une action ne doit pas rendre le jeu impossible à terminer à cause d'une erreur de script.
- Les stats ne sortent jamais des limites ; événements en cascade bornés pour prévenir les boucles infinies.
- Les intrigues actives avancent ; ne pas laisser une histoire bloquée sans condition de résolution ou issue de secours.

---

## 6. Les 19 intrigues scénarisées de référence

**Quatre intrigues fondatrices :**
1. **Le générateur mourant** — pannes, bricoleurs rivaux, fausses réparations, sabotage et sacrifices.
2. **La radio mystérieuse** — messages contradictoires, faux secours, informations sur l'extérieur.
3. **La guerre du pouvoir** — élections, alliances, campagne, coup d'État familial et nouvelles règles absurdes.
4. **La pièce interdite** — porte verrouillée, indices, contenu secret qui recontextualise l'histoire.

**Quinze intrigues supplémentaires :**
5. **Le voleur de provisions** — enquête, accusations, vrai motif de la disparition.
6. **Les élections du bunker** — candidatures, votes liés aux relations, chef inattendu.
7. **Le marché noir** — commerce de café, conserves, piles, papier toilette ; enrichissement et injustice.
8. **La guerre des chambres** — cohabitations forcées, amitiés inattendues, rivalités.
9. **Le dernier réveillon** — sacrifices pour organiser une fête ; réconciliation ou catastrophe.
10. **L'air devient irrespirable** — ventilation défaillante, conduit à ouvrir, réparation risquée.
11. **Quelqu'un frappe à la porte** — inconnu, décision morale, vérités et mensonges.
12. **Le potager clandestin** — autonomie alimentaire contre dépenses d'eau et d'énergie.
13. **L'expédition de la dernière chance** — constitution d'une équipe, risques, découvertes extérieures.
14. **Le tunnel sous le bunker** — passage caché, danger, second refuge, fuite possible.
15. **Le bunker est surveillé** — caméra oubliée, archives compromettantes, maître-chanteur potentiel.
16. **Le réfrigérateur interdit** — serrure, mystère absurde, vérité décevante ou heureuse.
17. **L'ordinateur du bunker** — algorithme de gestion efficace mais socialement insupportable.
18. **Le secret de famille** — ancien carnet, existence du bunker connue avant l'apocalypse.
19. **Les champignons mystérieux** — apparition dans l'humidité, panique, potentiel usage technique ; ne pas encourager la consommation de champignons non identifiés.

**Règle de conception des intrigues :** chaque intrigue importante doit comporter plusieurs étapes (accroche, complication, révélations, choix, conséquences, issue), au moins deux branches et des points de jonction avec une autre intrigue. Ne déclencher qu'une **sélection** d'intrigues par partie (par exemple 1 dominante, 3–5 secondaires, plusieurs conflits et secrets). Le joueur doit découvrir de nouveaux arcs en recommençant.

**Éviter le doublon** entre « Guerre du pouvoir » et « Élections » : la guerre du pouvoir est l'arc global et les élections sont un chapitre possible, mais peuvent aussi avoir une autonomie dans le contenu. Documenter ce lien.

---

## 7. Écriture et ton

Écrire en français naturel, mordant et rythmé : humour de famille, dialogues vivants, mauvaise foi, petites piques et conséquences absurdes. Le contraste entre **catastrophe mondiale** et **petites querelles domestiques** est le principal ressort comique.

Exemples de situations : une cache de raviolis sous le matelas ; le café pris en otage ; des conserves revendues par le marché noir ; une course pour les toilettes ; un chef qui impose des réunions interminables ; quelqu'un qui se proclame responsable du moral ; une radio qui ne capte qu'une émission ridicule.

**Variabilité obligatoire** : un personnage gourmand s'intéresse aux réserves ; un bricoleur se propose pendant une panne ; une personne autoritaire s'engage dans les élections ; un diplomate intervient lors des disputes. L'humour ne doit pas simplement remplacer les noms dans une scène générique : il doit exploiter les traits et les relations.

Contenu V1 visé, **par étapes mesurables** :
- **100 événements principaux**, **60 secondaires**, **40 rares/secrets** = **200 événements scénarisés** à terme.
- Au moins **200 répliques contextuelles** additionnelles.
- **10 à 15 fins** conditionnelles distinctes, chacune avec variantes de survie et d'épilogue.
- Plusieurs dizaines de liaisons de causalité entre arcs.

**Ce sont des objectifs du produit complet, pas une permission de générer 200 événements vides.** Livrer d'abord un ensemble réduit mais excellent, puis augmenter la diversité avec contrôle qualité et tests automatisés. Prévoir un tableau de couverture contenu/conditions/branches.

### Easter eggs

Ajouter 20–40 secrets (objectif de V1), par exemple : « la dernière tablette de chocolat », une constitution du bunker rédigée par Mémé, une campagne électorale absurde, un faux message d'aide de la radio, une recette secrète, un discours enregistré dans le dictaphone, une révélation de Noël. Certains secrets dépendront de combinaisons d'actions, d'un personnage choisi, d'une relation, d'une compétence, d'un objet ou de plusieurs intrigues. Prévoir une collection de secrets et des succès, mais **jamais d'attente réelle obligatoire**.

---

## 8. Conditions de victoire, de défaite et variété des fins

Objectif de base : survivre aux 30 jours ; victoire anticipée possible par sauvetage ou évacuation. Défaite anticipée possible en cas de crise majeure, mais prévoir plusieurs occasions de récupération et éviter la frustration injuste.

Exemples de fins à implémenter et enrichir :
- Les survivants ; Le sauvetage par radio ; La dictature de Mémé ; La mutinerie ; Le dernier ravioli ; Le bunker de luxe ; La fuite par le tunnel ; La famille parfaite ; Le grand mensonge ; Noël malgré tout ; Le gouvernement du marché noir ; L'ordinateur a pris le pouvoir ; Le bunker sans café ; La communauté autonome ; L'exode raté.

**Toute fin doit être explicable par les choix précédents** et accompagnée de scènes et d'un épilogue personnalisés : état des membres, nouveau chef, sacrifices, personnages réconciliés, secrets révélés, statistiques de run et raison de la fin. Permettre une nouvelle partie immédiatement avec un autre survivant et une nouvelle seed.

---

## 9. Direction artistique — PIXEL ART EXPRESSIF DE PRODUCTION

**Référence retenue : « pixel 8-bit enrichi » / low-res expressive**, avec esthétique 16-bit soignée, **pas** de simple emoji, rectangles de couleur, avatars génériques ou têtes trop lisses. Les joueurs doivent reconnaître les membres de la famille à leur coiffure, lunettes, barbe, silhouette, peau, vêtements et expressions visibles, **sans photoréalisme**.

### Character art
- Portraits **grosses têtes caricaturales**, épaules visibles, contours propres, palette contrôlée ; expressions volontairement exagérées façon dessin animé/manga : sourcils, bouche, yeux, mouvements de tête, sueur de stress, colère, surprise, méfiance, fatigue, fou rire.
- Pour chaque personnage : objectif **8 expressions** (`neutre`, `heureux`, `rire`, `colere`, `surpris`, `suspicieux`, `triste`, `fatigue`) + une version clignement des yeux + 2–5 frames utiles par réaction.
- Préférer **sprites modulaires** (base + yeux/bouche/sourcils + overlays + bras/FX ponctuels) et animations courtes expressives plutôt que centaines de grands écrans bitmap.
- La cohérence d'un portrait entre ses expressions est obligatoire ; même coiffure, accessoires, proportions et palette.
- Prévoir de vraies fiches de production d'assets et des exemples exportables, pas seulement des descriptions de style.

### Monde du bunker
- Décors 2D fixes et réutilisables : salle commune, générateur, réserve, dortoir, sas, radio, cuisine, couloir, pièce interdite, sortie.
- Palette : vert kaki/acier, brun rouille, orange des voyants, écrans phosphore, rouge alarme, touches de jaune sépia.
- UI : typographie pixel lisible, encadrements industriels, pictogrammes cohérents, effets de lampe/sirène sobres. Les portraits restent la priorité visuelle.

### Animation
- Fonctionnement à **frames discrètes** et poses expressives, style animation japonaise économique : idle 2–4 frames, clignement, bouche parlant, sursaut, rage, soupir, joie, honte, bras levé, tremblement ; variations d'expression et transitions.
- Viser **15–30 FPS affichage UI** selon scènes et performances réelles, en distinguant fréquence du rendu et cadence d'animation de sprite (souvent 4–12 images/s suffisent). Ne jamais promettre un framerate sans mesure sur matériel.
- Prévoir atlas/spritesheets, transparence indexée, palette, compression et caches raisonnables. Calculer les tailles d'assets et les besoins mémoire.
- Textes rendus avec une police compatible accents français et césure/retour ligne gérés proprement.

### Pixels réellement atteignables

**Contrat impératif : la surface de jeu native est 240 × 280 pixels, portrait.** La version web doit afficher exactement cette surface, agrandie en `nearest-neighbor` (pixels nets), sans changer la mise en page. Aucun graphisme HD généré puis réduit de façon arbitraire. Prévoir capture PNG **exactement 240 × 280** à chaque jalon visuel. Vérifier la taille des bulles, le wrapping, les portraits et les jauges sur une capture native, pas seulement sur grand écran.

---

## 10. Interface et quatre boutons

Commandes de référence (reconfigurables) :
- `B1` / Gauche : option précédente, déplacer vers le haut ou la gauche selon écran.
- `B2` / Droite : option suivante, déplacer vers le bas ou la droite.
- `B3` / OK : confirmer, faire défiler la boîte de dialogue, utiliser la compétence.
- `B4` / Retour : revenir, annuler quand c'est possible, ouvrir la pause via appui long.

Ne jamais exiger un cinquième bouton. Fournir contrôles clavier web (`←`, `→`, `Entrée`, `Échap`) et **quatre boutons cliquables** visibles autour d'une maquette du terminal. Boutons gérés de manière déterministe, avec anti-rebond sur la carte et répétition d'appui si nécessaire.

### Écrans indispensables
1. Logo + intro et menus nouvelle partie / continuer / options.
2. Galerie des survivants + fiche individuelle et compétence spéciale.
3. Tableau de bord du bunker (jour, ressources, crises).
4. Scène narrative : portrait, nom, dialogue paginé, choix A/B/C visibles.
5. Résolution : conséquence immédiate, portraits secondaires, FX.
6. Action libre et liens sociaux.
7. Journal : derniers événements, promesses, intrigues.
8. Inventaire narratif et compétences.
9. Fin de partie illustrée, épilogue et statistiques.
10. Galerie des succès/secrets (facultative dans la première vertical slice, obligatoire dans V1 enrichie).

Concevoir un système d'interface réutilisable : navigation clavier/boutons, focus, dialog text, icon bar, transitions, menu. Le jeu doit être utilisable avec **uniquement les quatre boutons**, sur tous les écrans.

---

## 11. Audio et ambiance

Utiliser l'audio fourni par la carte lorsqu'il est fonctionnel et validé : clics, sirène, porte métallique, bips radio, coupure électrique, éclats de rire stylisés, alarmes, petits thèmes originaux. **Pas de bandes-son commerciales ou d'extraits protégés non autorisés.** Les voix humaines ne sont pas indispensables à la V1 : prioriser une expérience lisible et réactive, puis ajouter si la place le permet des interjections enregistrées avec autorisation. Prévoir mute, volume et mode silencieux. Estimer le coût Flash de l'audio.

---

## 12. Matériel cible, mémoire et portabilité

**Carte de référence initiale : Waveshare ESP32-C6-LCD-1.69 NON tactile**, écran couleur **240 × 280**, ESP32-C6, carte audio et haut-parleur selon la variante/documentation, batterie LiPo externe 3,7 V, **quatre boutons physiques** via expandeur GPIO I²C **PCF8574** sous réserve de validation du câblage réel.

**Ne pas recopier aveuglément des GPIO issus de conversations précédentes.** Vérifier en premier la **référence exacte**, le **schéma constructeur officiel**, le **routage des périphériques intégrés**, les **broches accessibles**, l'adresse I²C disponible, le connecteur et la polarité de batterie avant de fixer les numéros de GPIO ou de câbler. Consigner les résultats dans `docs/ESP32_PINOUT_VERIFICATION.md`. Aucune connexion matérielle incertaine ne doit être décrite comme vérifiée. Contrôler que PCF8574 et bus I²C fonctionnent à **3,3 V** ; `A0`, `A1`, `A2` déterminent l'adresse et ne sont pas des entrées de boutons. Les boutons relient chacun un port P0–P3 à GND commun.

### Contraintes de ressources
- Pas de processus lourd ni d'IA générative embarquée.
- Pas d'hypothèse implicite de carte SD / PSRAM / autre mémoire additionnelle : vérifier la variante réelle.
- Tenir un budget de RAM et Flash. Un framebuffer complet RGB565 240 × 280 pèse **134 400 octets**, donc il n'est pas toujours judicieux d'en utiliser plusieurs. Favoriser la mise à jour de rectangles, les petits buffers, la lecture de sprites à la demande et la compression/palette.
- Les portraits 18 × plusieurs expressions imposent une stratégie d'assets sérieuse : conversion optimisée, partage de bases communes, vérification du poids total.
- Lecture et sauvegarde robustes via stockage non volatil, avec version de schéma et stratégie d'écriture limitant l'usure ; préserver une partie en cas de coupure d'alimentation.
- Écran éteint et mise en veille lorsque inutilisé. Mesurer la consommation, ne pas promettre d'autonomie sans test.
- Le jeu reste **100 % jouable sans Wi-Fi et sans autre appareil**.

### Moteur partagé web / appareil

**Architecture préférée :** `core/` en **C++ portable**, sans dépendances Arduino dans les règles, compilé pour ESP32 avec PlatformIO / ESP-IDF ou Arduino selon choix argumenté, et compilé pour le navigateur avec **WebAssembly/Emscripten** si l'outillage est disponible. Séparer :
- `GameCore` : état, RNG seedée, événements, relations, choix, sauvegardes, fins.
- `Content` : chargement/validation de contenus et conversion en format compact.
- `Renderer` : scènes/sprites en grille native.
- `Input` : événements normalisés B1/B2/B3/B4.
- `Audio` : file d'événements sonores vers adaptateur web / embarqué.
- `Storage` : encodeur/décodeur de sauvegarde partagé ; persistance propre à la plateforme.
- `Platform` : horloge, boutons, écran, audio, alimentation.

Si un partage de code C++/WASM s'avère impossible dans le contexte local, **ne pas maquiller une réécriture JS séparée comme un moteur partagé** : documenter précisément l'écart, fournir les mêmes scénarios de tests, et revenir vers une architecture portable avant le portage réel.

---

## 13. Démo navigateur : vraie préproduction, pas mockup

Livrer une version web localement lançable sur PC. **L'utilisateur doit pouvoir jouer sans brancher de carte ESP32.**

Exigences du simulateur :
- **Surface de jeu 240 × 280** en canvas/pixel-grid, zoomée sans flou. Cadre de console esthétique facultatif autour, mais ne modifie jamais les pixels du jeu.
- Quatre boutons cliquables + clavier. Audio du jeu, volume/mute.
- Parties complètes : choisir un survivant, vivre des événements, prendre des décisions, consulter l'état, sauvegarder/reprendre, atteindre une fin, recommencer.
- Stockage local de sauvegarde côté navigateur, versionné.
- **Mode développeur séparé** (non visible en jeu normal) : modifier jour/ressources/relations, forcer scène/arc/fin, basculer expression, simuler sauvegarde/rechargement, afficher la seed et la chaîne de causalité.
- **Scénarios de test automatiques** reproductibles et possibilité d'exécuter des simulations accélérées de centaines de parties sans rendu, pour les incohérences et équilibrages.
- Export de captures **240 × 280 natifs**, vidéos de test facultatives, liste des scénarios testés.
- Intégration des 18 personnages V3 dès le premier lot et remplacement progressif des portraits provisoires par des sprites validés à partir du PowerPoint.

Le rendu du navigateur doit utiliser **les mêmes sprites et mêmes données narratives** que le firmware, pas des illustrations de meilleure définition réservées au web.

### Démarrage simple

Prévoir un `README.md` donnant des commandes exactes vérifiées pour Windows / PowerShell. Idéalement `npm install` puis `npm run dev` pour la partie web, avec le processus de compilation C++/WASM intégré au script ou expliqué. Les commandes doivent **réellement fonctionner dans le repo créé**. Si une dépendance manque, expliquer son installation. Ne pas annoncer des tests comme réussis s'ils n'ont pas été exécutés.

---

## 14. Système d'events : exemple minimal à implémenter

**Cas « Mémé cache douze boîtes de raviolis »** :
- A : confisquer les réserves → Nourriture +3, moral −2, confiance de Mémé −4 ; possible coalition / vengeance plus tard.
- B : négocier → Nourriture +1, moral +1, confiance de Mémé +2 ; éventuelle cache révélée plus tard.
- C : ne rien dire → secret découvert, manque possible dans les stocks, accusation injustifiée future.

Ce cas ne doit pas être juste un texte figé : montrer au moins **un effet différé que le jeu réactive ultérieurement**, et des variations selon les personnages / relations. Utiliser un ID de personnage fourni par les données, pas le littéral « Mémé » si absent.

---

## 15. Plan de production à exécuter

### Lot 0 — Audit et stratégie
- Inspecter `C:\DEV\BUNKER FAMILY\Info`, importer le PowerPoint V3 et vérifier le PDF, puis les outils installés et la doc du hardware lorsque disponible.
- Rédiger `docs/ARCHITECTURE.md`, `docs/GDD.md`, le schéma de données et `docs/PRODUCTION_STATUS.md`.
- Préciser risques, compromis, dépendances manquantes et budget mémoire prévisionnel.
- Créer le projet et scripts de lancement web dès ce lot. Ne pas passer des jours à n'écrire que de la documentation.

### Lot A — **Vertical slice jouable dans le navigateur (priorité absolue)**
- Intro + sélection d'un personnage réel importé de la V3 ; UI 240 × 280 au clavier et boutons.
- 5 ressources, relations entre au moins 4 des 18 survivants V3, compétences de base.
- **15–25 événements de qualité impliquant le casting V3** couvrant plusieurs catégories, au moins **3 intrigues avec conséquences différées**, 1–2 fins.
- 8 expressions d'un portrait de démonstration réellement dessinées et animations d'interface ; audio simple.
- Sauvegarde/reprise, graine déterministe, test d'un run complet.
- À la fin, fournir la commande de lancement et la liste vérifiée de ce qui fonctionne.

### Lot B — Moteur social et scénarios riches
- Relations directionnelles, mémoire, secrets, décisions contextualisées, actions libres, compétences, arbitrage des crises.
- Étendre les intrigues, les 18 personnages V3 et les fins ; simulations automatiques et outils développeur.
- Valider et fiabiliser l’import des 18 fiches V3 du PowerPoint et leurs correspondances image/texte.

### Lot C — Direction artistique et vraie famille
- Les sources sont déjà présentes dans `Info/` : créer les portraits locaux dérivés du PowerPoint, après vérification des correspondances personne/photo ; demander l’accord préalable uniquement si un service externe de génération doit recevoir des images.
- Cohérence des sprites, expressions et décors, optimisation, typographie et audio.
- Ne pas inventer de membres ; démo utilisable même si certaines illustrations restent provisoires.

### Lot D — Contenu V1 enrichi
- Porter progressivement le catalogue à **200 événements / 200 répliques contextuelles / 10–15 fins / 20–40 secrets**, tous reliés par des conditions et testés.
- Tests de diversité, répétition, progression, équilibrage et cohérence des chaînes causales.

### Lot E — Portage ESP32
- Vérifier brochage, protocole PCF8574, LCD, haut-parleur, recharge et mémoire sur matériel **réel**.
- Compiler firmware, adapter rendu et assets, sauvegardes et commandes.
- Mesurer RAM/Flash/FPS et autonomie ; corriger performances/ergonomie.
- **Ne jamais prétendre avoir validé le hardware sans carte réellement accessible**.

---

## 16. QA, tests et critères d'acceptation

Créer des tests automatisés et un scénario manuel. Couvrir au minimum :

1. Démarrage navigateur depuis projet propre, sans erreur console bloquante.
2. Tous les écrans navigables aux quatre boutons, sans souris.
3. Capture de référence exactement **240 × 280** et texte lisible ; pas de clipping ni d'UI débordante.
4. Choix de deux personnages différents produisant des variations réelles dans une même situation.
5. Chaque choix applique une seule fois ses effets immédiats.
6. Une conséquence planifiée se produit au tour prévu ou quand sa condition est satisfaite.
7. Une sauvegarde/restauration restitue RNG, relations, ressources, événements planifiés et secrets.
8. Aucun personnage absent ne prend part à une scène.
9. Pas de chaîne d'événements infinie ; variables bornées ; aucune fin impossible par erreur de logique.
10. Une partie est gagnable et perdable, et les décisions déterminent au moins deux fins différentes.
11. Sur un lot de runs simulés, vérifier répétitions, taux de survie, diversité d'arcs et fin atteignable ; publier indicateurs et réglages.
12. Accès aux Easter eggs via leur condition réelle et via le mode développeur, sans attente en temps réel.
13. Ressources estimées et mesurées à la compilation ESP32 quand elle sera possible.
14. Documentation de ce qui est **réellement réalisé** vs en cours vs non commencé.

**Definition of Done** : une fonctionnalité n'est « terminée » que si le code existe, l'utilisateur peut la tester, le contenu associé n'est pas un placeholder silencieux, les tests pertinents ont été exécutés, et les limitations sont documentées.

---

## 17. Instructions opérationnelles à Claude Code

- **Commence par inspecter les fichiers et coder**, pas par demander une longue série de validations. Fais des hypothèses raisonnables et note-les.
- Ne réécris pas tout le cahier des charges en réponse : produis les fichiers du dépôt.
- Réalise et vérifie le **Lot A** en priorité absolue, puis poursuis si les ressources et le temps le permettent.
- Fournis toujours une version navigateur **qui peut être lancée immédiatement** et reste fonctionnelle pendant les itérations.
- La qualité du moteur narratif, des interactions entre personnages et de l'interface miniature passe avant le volume brut de contenu.
- Utilise **la vraie architecture ESP32** dès le départ, mais distingue les validations simulées de celles du hardware.
- Prévois un mode démonstration avec personnages fictifs tant que `informations/` n'a pas été fourni.
- Les décisions ne sont jamais différées en temps réel : **30 jours = 30 tours enchaînables**.
- Développe les 19 arcs comme un ensemble **interconnecté**, non 19 mini-histoires complètement isolées.
- N'exige pas d'API payante, de cloud, d'authentification ou d'abonnement pour le fonctionnement du jeu.
- Si un point matériel ou un outil est incertain, vérifie/documente au lieu d'inventer.
- À chaque jalon : mets à jour `docs/PRODUCTION_STATUS.md` en trois colonnes **Terminé et testé / Implémenté mais non validé / À faire**, et affiche les commandes exactes.

## 17 bis. DÉMARRAGE DANS VISUAL STUDIO CODE (WINDOWS)

Ne demande pas à l'utilisateur de copier ses fichiers ailleurs ni de renommer le dossier contenant des espaces. Utilise `C:\DEV\BUNKER FAMILY` tel quel, avec chemins quotés en PowerShell. À la fin du premier lot, affiche **les vraies commandes vérifiées** pour lancer l'application web depuis VS Code, et un URL local (ex. `http://localhost:5173` **uniquement si le serveur l'utilise effectivement**). Fournis un script racine `start-web.ps1` si cela réduit les manipulations, et un `README_DÉMARRAGE.md` en français. Respecte l'absence de connexion à une carte ESP32 pour la phase PC : aucun pilote série, flash ou câble requis pour utiliser la démo.

**Le premier écran de la démo doit permettre de vérifier facilement les 18 personnes**, les statistiques, les portraits disponibles, puis d'entrer dans une vraie partie. L'absence de quelques sprites finaux ne justifie pas de bloquer la mécanique de jeu. Un appui sur une action doit réellement changer l'état ; aucun bouton « décoration ».

## 18. Le premier ordre à exécuter

> **Lis intégralement ce fichier. Inspecte `C:\DEV\BUNKER FAMILY\Info` et importe les 18 fiches V3 dès le départ. Mets en place un repo BUNKER FAMILY professionnel, un moteur narratif portable C++, une interface web 240 × 280 en pixel art et un mode test. Développe immédiatement une vertical slice jouable de 15–25 événements avec conséquences croisées et sauvegarde, utilisable aux quatre boutons, puis teste-la. Continue vers le produit complet conformément aux lots, en intégrant les documents V3 de `Info/` dès le Lot 0.**

---


---

## ANNEXE A — INDEX DE CONTRÔLE DES 18 FICHES V3 (extrait du PPTX fourni)

**Cette annexe est une copie textuelle de contrôle, utile si l’extraction automatique du PPTX est imparfaite. Le PPTX dans `Info/` demeure la source principale, notamment pour les photos et la mise en page. Les propositions de personnages sont de la fiction satirique.**

### Personnage 01 — Éric Pillon

- Éric Pillon

- LE ROI DU BOUTON QUI CLIGNOTE

- Quand tout le monde cherche à survivre, Éric cherche une prise électrique. Il peut fabriquer une fusée avec un grille-pain… mais veut absolument tester la V2.

- POINTS +

- POINTS −

- + Répare tout

- + Inventeur

- + Génie des machines

- − Accumule les câbles

- − Veut toujours améliorer

- − Explique pendant trois heures

- POUVOIR : ÇA DOIT MARCHER

- Répare une machine gratuitement. Mais une fois sur quatre, elle fait un bruit très inquiétant.

- COMPORTEMENT AUTO

- Si une machine tombe en panne, Éric part chercher ses outils sans demander son avis à personne.

- DÉCLENCHEUR D’INTRIGUE

- Éric installe un bouton rouge marqué « NE PAS TOUCHER ». Évidemment, quelqu’un appuie dessus.

- LIENS : Valérie : partenaire ; Clément, Marie, Pierre : enfants.

- BRI  9

- SOC  2

- CHA  3

- INT  8

- PHY  3

- S-F  5

- 30 / 30 PT

- « Attends, j’ai une idée ! »

### Personnage 02 — Valérie Pillon

- Valérie Pillon

- LA GUÉRISSEUSE DU SOURIRE

- Toujours prête à aider. Elle prétend aussi pouvoir faire disparaître une allergie ou un mal de dos avec la force du corps. Les médecins du bunker demandent des preuves.

- POINTS +

- POINTS −

- + Très sociable

- + Réconforte tout le monde

- + Négocie très bien

- − Veut sauver tout le monde

- − Fait confiance trop vite

- − Remèdes surprenants

- POUVOIR : LES MAINS MAGIQUES

- Tente de soulager un proche : parfois il va mieux, parfois il demande juste un vrai médecin.

- COMPORTEMENT AUTO

- Dès que quelqu’un se plaint, Valérie propose un câlin, un massage ou une mystérieuse technique.

- DÉCLENCHEUR D’INTRIGUE

- Une étrange épidémie de démangeaisons apparaît. Valérie veut ouvrir son cabinet de soins énergétiques.

- LIENS : Éric : partenaire ; Clément, Marie, Pierre : enfants ; Martine et Jean-Pierre : parents.

- BRI  2

- SOC  9

- CHA  6

- INT  6

- PHY  3

- S-F  4

- 30 / 30 PT

- « Laisse-moi essayer, tu vas voir ! »

### Personnage 03 — Clément Pillon

- Clément Pillon

- MONSIEUR J’AI UN PLAN

- Fan de technologie et de sport, Clément a une solution pour tout. Le problème : il change de solution trois fois avant que quelqu’un ait compris la première.

- POINTS +

- POINTS −

- + Trouve des idées

- + Sportif

- + Organise les secours

- − Veut tout optimiser

- − Impatient

- − A du mal à lâcher prise

- POUVOIR : PLAN B, PUIS PLAN C

- Peut changer une décision après avoir aperçu ses premières conséquences, une fois par partie.

- COMPORTEMENT AUTO

- Quand les choses vont mal, Clément sort immédiatement un nouveau plan, même si personne n’a demandé.

- DÉCLENCHEUR D’INTRIGUE

- Clément propose de réorganiser tout le bunker. La famille vote pour lui interdire les réunions.

- LIENS : Maëlle : partenaire ; Éric et Valérie : parents ; Marie et Pierre : fratrie.

- BRI  5

- SOC  4

- CHA  3

- INT  7

- PHY  7

- S-F  4

- 30 / 30 PT

- « Attends, j’ai une meilleure idée. »

### Personnage 04 — Marie Pillon

- Marie Pillon

- L’INFIRMIÈRE QUI A TOUT VU

- Infirmière solaire, grande fan de films d’horreur. Elle soigne les bobos, mais dès qu’une porte grince, elle annonce que tout le monde va mourir.

- POINTS +

- POINTS −

- + Soigne les blessés

- + Met l’ambiance

- + Très sociable

- − Voit des monstres partout

- − Adore dramatiser

- − Trop curieuse

- POUVOIR : BOBO OU ZOMBIE ?

- Soigne un proche sans utiliser de médicament, une fois tous les quatre tours.

- COMPORTEMENT AUTO

- Au moindre bruit bizarre, Marie lance une enquête digne d’un film d’horreur.

- DÉCLENCHEUR D’INTRIGUE

- Des bruits viennent du placard à balais. Marie veut l’ouvrir avec une lampe torche et une caméra.

- LIENS : Hatim : partenaire ; Éric et Valérie : parents ; Clément et Pierre : frères.

- BRI  2

- SOC  8

- CHA  6

- INT  6

- PHY  3

- S-F  5

- 30 / 30 PT

- « Dans les films, ils meurent tous ici. »

### Personnage 05 — Pierre Pillon

- Pierre Pillon

- LE MÉCANO DU CHAOS

- Il soulève des poids, répare des moteurs et fait des blagues nulles au pire moment. Pour lui, la fin du monde mérite quand même un apéro.

- POINTS +

- POINTS −

- + Costaud

- + Bon mécano

- + Fait rire

- − Blagues mal placées

- − Trop fêtard

- − Fonce sans réfléchir

- POUVOIR : UN COUP DE CLÉ, UN COUP DE CHANCE

- Répare une petite panne sans matériel. Parfois, il casse autre chose juste à côté.

- COMPORTEMENT AUTO

- Quand le moral baisse, Pierre tente une blague. Tout le monde ne rit pas.

- DÉCLENCHEUR D’INTRIGUE

- Pierre organise le premier apéro du bunker. Le problème : il a emprunté le liquide de refroidissement.

- LIENS : Éric et Valérie : parents ; Clément et Marie : fratrie.

- BRI  8

- SOC  5

- CHA  2

- INT  4

- PHY  8

- S-F  3

- 30 / 30 PT

- « Ça passe, tranquille ! »

### Personnage 06 — Hatim (nom à préciser)

- Hatim (nom à préciser)

- LE MÉGAPHONE DU BUNKER

- Informaticien immense, costaud et surtout impossible à mettre sur silencieux. Il appelle tout le monde « MY BOY », y compris quand il annonce une catastrophe.

- POINTS +

- POINTS −

- + Informatique

- + Force

- + Motivateur

- − Parle très fort

- − Parle très longtemps

- − Aucun mode discret

- POUVOIR : MY BOY !

- Remonte le moral de deux proches grâce à un discours énorme. Impossible de rester discret ensuite.

- COMPORTEMENT AUTO

- Hatim commente tout à voix haute. Lors d’une mission discrète, il peut attirer l’attention.

- DÉCLENCHEUR D’INTRIGUE

- Le bunker doit rester silencieux pour éviter une intrusion. Hatim prend la parole : « MY BOOOOY ! »

- LIENS : Marie : partenaire. Nom de famille incomplet dans la source.

- BRI  3

- SOC  7

- CHA  3

- INT  6

- PHY  8

- S-F  3

- 30 / 30 PT

- « MY BOY ! »

### Personnage 07 — Maëlle Riccoboni

- Maëlle Riccoboni

- LA REINE DES RUMEURS

- Elle peut convaincre tout le bunker qu’une mauvaise nouvelle est une excellente idée. Mais quand sa batterie sociale est vide, même un bonjour devient une agression.

- POINTS +

- POINTS −

- + Convaincante

- + Maligne

- + Sait rallier les gens

- − Se fatigue vite des autres

- − Monte des clans

- − Arrange parfois la vérité

- POUVOIR : ON M’A DIT QUE…

- Lance une rumeur pour rallier deux personnes à sa cause. Si elle est démasquée, énorme dispute.

- COMPORTEMENT AUTO

- Si elle manque de calme ou de temps seule, Maëlle devient moins patiente et cherche des alliés.

- DÉCLENCHEUR D’INTRIGUE

- Deux groupes s’accusent mutuellement de voler les desserts. Maëlle sait très bien d’où vient la rumeur.

- LIENS : Clément : partenaire.

- BRI  2

- SOC  9

- CHA  4

- INT  8

- PHY  4

- S-F  3

- 30 / 30 PT

- « Je dis ça, je dis rien… »

### Personnage 08 — Xavier Marceau

- Xavier Marceau

- LE POMPIER SANS FREIN

- Pompier, parapentiste, amoureux du danger : si quelqu’un dit « c’est trop risqué », Xavier a déjà mis ses chaussures.

- POINTS +

- POINTS −

- + Courageux

- + Très sportif

- + Bricole le bois

- − Casse-cou

- − Trop sûr de lui

- − Part sans prévenir

- POUVOIR : JE M’EN OCCUPE !

- Sauve un proche lors d’une sortie dangereuse. Risque de revenir lui-même blessé.

- COMPORTEMENT AUTO

- Xavier se porte volontaire pour toutes les sorties, y compris les plus mauvaises idées.

- DÉCLENCHEUR D’INTRIGUE

- Un objet brille sur le toit irradié. Xavier propose une petite excursion « sans danger ».

- LIENS : Caroline : partenaire ; Louis et Sacha : enfants ; Martine et Jean-Pierre : parents (selon source).

- BRI  6

- SOC  4

- CHA  2

- INT  4

- PHY  8

- S-F  6

- 30 / 30 PT

- « Mais si, ça passe ! »

### Personnage 09 — Caroline Marceau

- Caroline Marceau

- LA POLICE DES CONSERVES

- Elle connaît les stocks par cœur, même les biscuits cachés derrière les chaussettes. Impossible de lui faire croire que 2 + 2 font 5.

- POINTS +

- POINTS −

- + Mémoire incroyable

- + Bonne en calcul

- + Détecte les mensonges

- − Compte tout

- − Ne lâche pas une erreur

- − Déteste le désordre

- POUVOIR : LES COMPTES SONT PAS BONS

- Repère un voleur ou une erreur de stock avant que la famille accuse la mauvaise personne.

- COMPORTEMENT AUTO

- Caroline vérifie les réserves dès qu’un chiffre lui semble suspect.

- DÉCLENCHEUR D’INTRIGUE

- Trois boîtes ont disparu. Caroline ouvre un interrogatoire digne d’une série policière.

- LIENS : Xavier : partenaire ; Louis et Sacha : enfants.

- BRI  2

- SOC  5

- CHA  4

- INT  9

- PHY  3

- S-F  7

- 30 / 30 PT

- « Il manque exactement trois boîtes. »

### Personnage 10 — Louis Marceau

- Louis Marceau

- LE MULET SUPERSONIQUE

- Un sprinteur avec des muscles, un mulet et l’amour de l’apéro. Si le bunker manque de quelque chose, il court le chercher avant d’avoir demandé quoi.

- POINTS +

- POINTS −

- + Très rapide

- + Très fort

- + Endurant

- − Trop pressé

- − Tête en l’air

- − Partant pour la fête

- POUVOIR : J’Y VAIS EN COURANT

- Récupère vite des provisions dehors. Peut oublier la moitié de sa liste.

- COMPORTEMENT AUTO

- Louis se propose pour porter ou récupérer tout ce qui paraît lourd ou urgent.

- DÉCLENCHEUR D’INTRIGUE

- Louis part chercher de l’eau. Il revient avec un fauteuil, un trophée et aucune bouteille.

- LIENS : Salomé : partenaire ; Sacha : frère ; Xavier et Caroline : parents.

- BRI  3

- SOC  5

- CHA  3

- INT  3

- PHY  10

- S-F  6

- 30 / 30 PT

- « Deux minutes, je reviens ! »

### Personnage 11 — Sacha Marceau

- Sacha Marceau

- LE STYLISTE DU DÉSASTRE

- Le monde est détruit, mais Sacha refuse de mourir mal habillé. Un sac poubelle ? Oui, mais seulement si la coupe est jolie.

- POINTS +

- POINTS −

- + Bon vendeur

- + Créatif

- + Sens du style

- − Aime trop le confort

- − Peu bricoleur

- − Critique les tenues

- POUVOIR : C’EST VINTAGE, ÇA VAUT CHER

- Échange un objet inutile contre une provision grâce à son talent de vendeur.

- COMPORTEMENT AUTO

- Sacha transforme les vieux vêtements et objets en choses plus désirables.

- DÉCLENCHEUR D’INTRIGUE

- Sacha lance une boutique de luxe au fond du bunker. Les prix sont absolument scandaleux.

- LIENS : Louis : frère ; Xavier et Caroline : parents. Correction probable du « frère de Sacha » de la source.

- BRI  2

- SOC  8

- CHA  5

- INT  6

- PHY  3

- S-F  6

- 30 / 30 PT

- « Attends, ça peut être stylé. »

### Personnage 12 — Salomé Vyt

- Salomé Vyt

- L’ANGE QUI NE SE LAISSE PAS FAIRE

- Toujours souriante et adorable… jusqu’à ce qu’on la prenne pour une bonne poire. Là, elle peut remettre tout un bunker à sa place avec le sourire.

- POINTS +

- POINTS −

- + Gentille

- + À l’écoute

- + Du caractère

- − Dit oui trop vite

- − Peut être très têtue

- − Supporte mal l’injustice

- POUVOIR : DOUCE, PAS DOCILE

- Protège un proche injustement accusé et calme la dispute. Si on insiste, elle se fâche.

- COMPORTEMENT AUTO

- Salomé aide les personnages isolés, mais se rebelle face aux injustices.

- DÉCLENCHEUR D’INTRIGUE

- Quelqu’un tente de faire porter toutes les corvées à Louis. Salomé découvre le plan.

- LIENS : Louis : partenaire selon sa fiche. Les liens de cette diapositive semblent copiés de Xavier : à confirmer.

- BRI  2

- SOC  8

- CHA  5

- INT  6

- PHY  4

- S-F  5

- 30 / 30 PT

- « Je suis gentille, pas idiote. »

### Personnage 13 — Didier Marceau

- Didier Marceau

- LE ROI DE LA CLÉ DE 13

- Un tuyau fuit ? Didier répare. Une moto ne démarre pas ? Didier répare. Personne ne rit à sa blague ? Didier la raconte encore.

- POINTS +

- POINTS −

- + Répare tout

- + Débrouillard

- + Costaud

- − Blagues de tonton

- − Têtu

- − Démonte sans prévenir

- POUVOIR : ÇA FUIT ? PLUS MAINTENANT

- Répare une fuite ou une panne importante avec presque rien.

- COMPORTEMENT AUTO

- Didier se jette sur chaque machine en panne, parfois avant de lire le problème.

- DÉCLENCHEUR D’INTRIGUE

- Un tuyau explose. Didier affirme que du scotch et une clé de 13 suffiront.

- LIENS : Nathalie : partenaire ; Antonin et Lise : enfants ; Martine et Jean-Pierre : parents.

- BRI  9

- SOC  4

- CHA  2

- INT  5

- PHY  6

- S-F  4

- 30 / 30 PT

- « J’en ai une bonne, écoute ça ! »

### Personnage 14 — Nathalie Marceau

- Nathalie Marceau

- LA JARDINIÈRE QUI RIGOLE TROP

- Elle veut faire pousser des tomates sous terre et peut rire si fort que les survivants du dehors pensent entendre une sirène.

- POINTS +

- POINTS −

- + Jardinière

- + Bonne humeur

- + Motivée

- − Rit trop fort

- − Se disperse

- − Pas discrète

- POUVOIR : FOU RIRE GÉNÉRAL

- Remonte le moral du bunker d’un seul grand éclat de rire. Mauvais plan pour rester caché.

- COMPORTEMENT AUTO

- Nathalie tente de faire pousser quelque chose dès qu’elle trouve un pot et un peu de terre.

- DÉCLENCHEUR D’INTRIGUE

- Le bunker doit garder le silence. Nathalie découvre une blague de Didier et explose de rire.

- LIENS : Didier : partenaire. Diapositive 14 intitulée « Xavier Marceau » dans le fichier original, mais portrait décrit comme une femme et partenaire de Didier : prénom Nathalie à confirmer.

- BRI  3

- SOC  8

- CHA  5

- INT  5

- PHY  3

- S-F  6

- 30 / 30 PT

- « Ah non, mais attends ! Hahahaha ! »

### Personnage 15 — Antonin Marceau

- Antonin Marceau

- LE SOUDEUR AU VENTRE FRAGILE

- Toujours dans les bons coups, prêt à souder une porte blindée. Mais à la moindre odeur douteuse, c’est son estomac qui demande l’évacuation.

- POINTS +

- POINTS −

- + Travaille le métal

- + Partant pour aider

- + Énergique

- − Facile à entraîner

- − Estomac fragile

- − Aime trop faire la fête

- POUVOIR : SOUDURE EXPRESS

- Répare une porte ou renforce le bunker rapidement. Les odeurs peuvent le rendre malade.

- COMPORTEMENT AUTO

- Antonin suit presque toujours la personne qui propose la mission la plus drôle.

- DÉCLENCHEUR D’INTRIGUE

- Une odeur étrange envahit le bunker. Antonin doit choisir entre réparer la fuite et garder son repas.

- LIENS : Lise : sœur ; Didier : père ; Nathalie : mère probable à confirmer.

- BRI  8

- SOC  5

- CHA  2

- INT  4

- PHY  7

- S-F  4

- 30 / 30 PT

- « Vas-y, j’suis chaud ! »

### Personnage 16 — Lise Marceau

- Lise Marceau

- LA RÉVOLUTION EN SWEAT

- Ado pendant l’apocalypse : comme si l’absence d’Internet ne suffisait pas, les adultes veulent maintenant lui donner des ordres.

- POINTS +

- POINTS −

- + Énergique

- + Indépendante

- + Se débrouille

- − Répond aux adultes

- − Pas patiente

- − Fait à sa tête

- POUVOIR : MÊME PAS PEUR

- Refuse un ordre idiot et trouve parfois une solution plus simple que celle des adultes.

- COMPORTEMENT AUTO

- Plus on donne d’ordres à Lise, plus elle cherche une autre façon de faire.

- DÉCLENCHEUR D’INTRIGUE

- Le chef impose le couvre-feu. Lise monte une résistance avec des couvertures et des biscuits.

- LIENS : Antonin : frère ; Didier : père ; Nathalie : mère probable à confirmer.

- BRI  3

- SOC  6

- CHA  5

- INT  5

- PHY  7

- S-F  4

- 30 / 30 PT

- « Mais laissez-moi vivre ! »

### Personnage 17 — Jean-Pierre Marceau

- Jean-Pierre Marceau

- LE PAPI QUI N’ENTEND QUE L’APÉRO

- Il adore les gens, la peinture et le bon vin. Il rate parfois l’alarme d’évacuation, mais jamais l’heure de l’apéro.

- POINTS +

- POINTS −

- + Très sociable

- + Artiste

- + Rassemble les gens

- − Entend mal

- − Parle longtemps

- − Pas pressé

- POUVOIR : ON TRINQUE ET ON OUBLIE

- Réconcilie deux proches avec une discussion et une petite fête improvisée.

- COMPORTEMENT AUTO

- Jean-Pierre sympathise avec tout le monde, y compris les inconnus à la porte.

- DÉCLENCHEUR D’INTRIGUE

- La radio émet un message urgent. Jean-Pierre croit qu’on annonce un apéritif général.

- LIENS : Martine : partenaire ; Valérie, Didier et Xavier : enfants (selon source).

- BRI  5

- SOC  10

- CHA  2

- INT  5

- PHY  2

- S-F  6

- 30 / 30 PT

- « HEIN ? ON MANGE ? »

### Personnage 18 — Martine Marceau

- Martine Marceau

- MÉMÉ, CHEFFE SUPRÊME DES CASSEROLES

- Elle pourrait nourrir vingt personnes avec deux patates. Mais que personne n’ose toucher à ses casseroles ni critiquer la cuisson.

- POINTS +

- POINTS −

- + Cuisine incroyable

- + Protège sa famille

- + Ne gaspille rien

- − Décide de tout en cuisine

- − Trop protectrice

- − N’aime pas être contredite

- POUVOIR : LA SOUPE MIRACLE

- Transforme quelques provisions en bon repas qui redonne du moral à tout le bunker.

- COMPORTEMENT AUTO

- Quand quelqu’un a faim, Martine nourrit. Quand quelqu’un critique, Martine commande.

- DÉCLENCHEUR D’INTRIGUE

- Quelqu’un jette un reste de gratin. Martine réclame un procès immédiat.

- LIENS : Jean-Pierre : partenaire ; Valérie, Didier et Xavier : enfants (selon source).

- BRI  5

- SOC  7

- CHA  2

- INT  5

- PHY  5

- S-F  6

- 30 / 30 PT

- « Mange d’abord, discute après ! »

**Fin du prompt maître BUNKER FAMILY — V4.**
