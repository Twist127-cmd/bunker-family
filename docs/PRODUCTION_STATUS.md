# État de production — BUNKER FAMILY

Dernière mise à jour : **01/12/2026** (lots 0, A, B terminés ; lots C/D bien avancés ; lot E préparé, aucun test matériel).

Commande de lancement : `powershell -ExecutionPolicy Bypass -File .\start-web.ps1` → http://localhost:5173/ (ou double-clic sur `web/Lancer BUNKER FAMILY.bat`). Les deux lanceurs trouvent Node.js même s'il n'est pas dans le PATH (`%LOCALAPPDATA%\Programs\nodejs`, `%ProgramFiles%\nodejs`).

## Chiffres vérifiés le 01/12/2026 (Node 22.23.5)

* **Tests** : `npm test` → **36/36 verts** (moteur, UI, boutons, simulation, rythme des intrigues, variété entre parties, lanceur web, format binaire ESP32, voix).
* **Contenu** (`npm run build`) : **245 événements, 618 choix, 23 intrigues, 18 fins, 28 secrets**, 58 réactions, 28 comportements automatiques, 92 groupes de répliques.
* **Simulation** (`npm run sim`, 400 parties enchaînées avec mémoire, stratégie mixte) : 0 erreur, 0 événement « once » répété, **18 fins atteintes sur 18**, « Les survivants » (fin par défaut) 32 %, défaites 27 %, répétition des répliques 7,5 %.
  * **Intrigues menées à leur conclusion : 39 %** des intrigues actives (avant : 14 %) ; chaque intrigue est conclue dans 23 à 82 % des parties où elle est active (avant : 1 à 36 %). Express : 28 %.
  * **Variété d'une partie à la suivante** : 8 % de scènes tirées communes (sans mémoire : 18 %), 3 % d'intrigues secondaires communes (sans mémoire : 14 %), même fin 14 %. `node tools/simulate.mjs 400 mix --sans-memoire` pour comparer.
  * Seuls événements jamais vus : les 6 `journee_*` (scènes de secours, normales quand il y a toujours mieux à jouer) et 1–2 événements à conditions très spécifiques selon les tirages.
* **Difficulté** (jeu prudent) : Tranquille 7 % / Normale 17 % / Survie 35 % de défaites (express 6 / 19 / 49 %).

## Rythme des intrigues et variété (01/12/2026)

Diagnostic : environ 59 événements candidats par jour au tirage, tous de même poids → une conclusion d'intrigue éligible n'avait que ~1,8 % de chances d'être tirée ; 37 événements étaient vus dans moins de 2 % des parties possibles, 5 fins quasi inatteignables, la mutinerie impossible (le moral ne descendait jamais sous 30).

| Mécanisme | Où | Réglage |
|---|---|---|
| Rythme : une intrigue active non conclue pèse +60 % par jour sans avancer (plafond 15 j), ×6 dans les 12 derniers jours | `Game.drawWeight` | `balance.pacing` |
| Moins d'intrigues par partie, menées plus loin : 2–3 secondaires (+ dominante) ; express : 1 secondaire et 3 fondatrices sur 5 (dont toujours le générateur, `expressKeep`) | `newGame` | `arcsSecondary`, `expressArcsSecondary`, `expressAlwaysArcs` |
| Mémoire des 3 dernières parties (`meta.recent` côté web) : intrigues récentes tirées en dernier, scènes récentes à 25 / 50 / 75 % de leur poids | `Game.recentSummary`, `recentFrom`, `newGame(…, { recent })` | `balance.variety` |
| Mutinerie : 2 jours de suite avec un moral ≤ 30 ; usure de l'enfermement −1 moral/jour dès J18, −2 dès J25 ; crise « Ça gronde » à moral ≤ 32 | moteur + `endings.json` | `balance.mutiny` |
| Réveillon : la fête programme le lendemain et conclut l'intrigue | `rev_fete`, `rev_lendemain` | — |
| Monstre : la capture (réussie ou ratée) et la trêve ne sont plus des impasses (suite vers l'apprivoisement ou la vengeance) | `09_monstre_animaux.json` | — |
| Communauté autonome : seuils de fin abaissés (nourriture ≥ 30, eau ≥ 25 ; le potager consomme de l'eau) | `endings.json` | — |

## ✔ Terminé et testé

| Domaine | Détail |
|---|---|
| Import V3 | 17 fiches du PPTX (une fiche retirée du jeu, ignorée par l'import) (`tools/import_v3.mjs`, lecteur ZIP maison, sans Python), traçabilité par diapositive, contrôle croisé PDF (surnoms + pouvoirs identiques), corrections validées appliquées (Nathalie, Salomé–Louis, Sacha frère de Louis), rapport `docs/CASTING_IMPORT_REPORT.md` |
| Sprites | 17 × 8 **expressions dessinées** issues des planches officielles `Info/Expression Sheet 1-3.png` (neutre, heureux, hilare, surpris, méfiant, furieux, triste, paniqué), 56×56 4 bpp, base + patchs, ≈ 215 Ko, même format web/ESP32, mapping FR/EN `core/expressions.js`, expressions validées à la construction du contenu |
| Moteur | état, RNG à graine, tirages à clé, ordonnanceur à priorités, crises, anti-répétition, conditions/effets déclaratifs (mini-langage compilé), effets différés liés aux mêmes personnages, expiration de secours, journal causal, relations directionnelles + mémoire, élections par vote relationnel, 18 compétences exécutables, Plan B, 8 actions libres, comportements automatiques des PNJ, réactions conditionnelles, sauvegarde versionnée |
| Distribution des rôles | 97 rôles « any » tirés au sort avec **distribution par partie** (`state.cast`) : un rôle garde son titulaire d'une scène à l'autre et change d'une partie à l'autre ; rôles liés à une personne en priorité fixe. Premier orateur du J1 : max 12 % (avant : Martine 35 %). Contrôle : 4 584 affectations sur 300 parties, 7 écarts tous justifiés |
| Difficulté | 3 niveaux dans Options (`data/config/balance.json → difficulty`) : Tranquille, **Normale (défaut)**, Survie. Pertes de ressources ×1,1 / ×1,2 et tests +0,5 / +1. Défaites en jeu prudent : 5 % / 16 % / 34 % (express : 6 % / 23 % / 43 %). Niveau affiché à la confirmation du héros et sur l'écran de fin, conservé dans la sauvegarde |
| Personnages secondaires | **6 personnages** (Expression Sheet 4) : Abou et Jadis présents dès le début, le Monstre caché jusqu'à sa découverte, le Contaminé / Dr Léonie / le Brocanteur venus de l'extérieur selon le scénario (jamais imposés). Règles de disponibilité testées, écran Compagnons, 45 scènes, 5 chaînes croisées — voir `docs/PERSONNAGES_SECONDAIRES.md` |
| Contenu | 245 événements : 5 ouvertures tirées au hasard le jour 1, 23 scènes familiales en duo, 8 chapitres croisés entre intrigues, 9 scènes de fin de partie, une seconde scène personnelle pour chacun des 17 survivants, étapes et conclusions pour toutes les intrigues, 11 scènes parent-enfant et fratrie, galette des rois, lendemain de réveillon ; variantes de texte dans les événements récurrents ; cas des raviolis (§14) avec vengeance différée réactivée ; 2e scène d'une journée revalidée après la 1re (annulée si la situation ne s'y prête plus) |
| Fins | **18 fins** + variantes d'épilogue personnalisées (dont gardien du bunker, voisins d'en haut, bunker du futur, famille élargie) |
| Interface 240×280 | titre, intro 9 écrans, galerie des 17, fiche 5–6 pages, confirmation, bilan du jour, scène, choix défilants avec %, confirmation de décision, résultat + réactions, action libre, choix de cible, pause, équipe, journal, intrigues, inventaire, collection secrets/fins, options (vitesse de texte, volume, musique, voix, difficulté), fin illustrée + pourquoi + statistiques, rejouer |
| 4 boutons | ◀ ▶ VERT ROUGE, appui long ROUGE = pause, anti-rebond, répétition ; clavier ← → Entrée Échap + 4 boutons virtuels ; décisions confirmées non annulables |
| Web | canvas 240×280 *nearest-neighbor* ×1–×4, WebAudio, localStorage (partie + collection), capture PNG native, mode développeur séparé (jour, ressources, relations, forcer scène/intrigue/fin, expressions, test sauvegarde, graine, chaîne causale), serveur local restreint (Info/ inaccessible) |
| Finitions web | **partie express 12 jours** ; **présélection du destinataire** (`data/config/cadeau.json` ou `?pour=marie`) |
| Audio | **thème musical original** (titre, vie au bunker, tension en crise, victoire, défaite) dans `data/audio/music.json` (partagé avec l'ESP32) ; **voix synthétiques des 24 personnages** + sons de signature (`data/audio/voices.json`) ; **ambiances par lieu** (`data/audio/ambiances.json`) ; effets synthétisés |
| ESP32 (préparation) | contenu au format binaire **BFC1 : ≈ 198 Ko** au lieu de 458 Ko (textes Huffman + dictionnaire, conditions/effets en bytecode) ; relecture exacte et équivalence bytecode ≡ moteur testées ; en-têtes C des portraits et de la police ; `npm run export:esp32` ; voir `docs/FORMAT_CONTENU_BINAIRE.md` |
| Lanceurs | `web/Lancer BUNKER FAMILY.bat` (double-clic, testé à chaque `npm test`) et `start-web.ps1` ; recherche automatique de Node.js hors PATH |
| Outils | simulation de masse, captures headless, couverture de contenu, export C des assets, validation de contenu bloquante, `tools/run_tests.mjs` (lance `tests/*.test.mjs`, compatible Node 18 → 26) |

## ◐ Implémenté mais non validé (ou à améliorer)

* **Moteur en JavaScript, pas en C++/WASM** : faute de compilateur sur le PC. Conçu pour un portage ligne à ligne ; écart documenté dans `ARCHITECTURE.md`.
* Expressions : fidèles aux planches mais réduites de 92 à 56 px (détails fins simplifiés) ; pas de frame de clignement dessinée.
* Équilibrage : réglé par simulation de bots, pas encore par des parties humaines ; le sauvetage radio reste fréquent (14 %), la dictature de Mémé, le gouvernement du marché noir et le bunker sans café rares (≤ 0,5 %). En express, « Les survivants » reste la fin de près d'une partie sur deux en jeu prudent.
* Mémoire inter-parties : `meta.recent` (≈ 3 Ko) est stocké dans le navigateur ; à prévoir en NVS pour l'ESP32.
* Les relations « à confirmer » de la V3 (Nathalie mère d'Antonin et de Lise, enfants de Martine/Jean-Pierre « selon source ») sont prises en compte avec une relation initiale atténuée, sans être déclarées certaines.
* Le projet n'est pas sous contrôle de version (pas de dépôt Git).

## ✖ À faire

1. **Lot E** : **matériel monté et validé le 01/12/2026** (écran, son ES8311, I²C, boutons PCF8574 P4–P7, batterie). Portage `firmware/bunker_fw` (ESP-IDF 5.5.6) :
   * étape 1 **faite** (affichage, boutons, sons, écrans titre / galerie / fiches ; flashée, ≈ 20 img/s) ;
   * étape 2 **faite** : moteur C (`engine.c`) + tables générées (`tools/export_engine_c.mjs`) ; **120/120 parties identiques au moteur JS** au caractère près, sur PC (`node tools/engine_check.mjs 120`, émulateur RISC-V) **et sur la carte** (`-DBF_SELFTEST=1`, 54 s, 0,45 s de calcul par partie de 30 jours en moyenne, 165 Ko de RAM libre) ;
   * étape 3 **faite** : tous les écrans, sauvegarde NVS (partie + collection + réglages + `meta.recent`), musique / ambiances / voix (mélangeur entier, pas de FPU) ; partie complète jouée aux boutons sur PC (`node tools/fw_screens.mjs`, captures), reprise de sauvegarde identique ; flashée (≈ 19 img/s, 104 Ko de RAM libre). À valider sur la carte : son, partie réelle, reprise après coupure ;
   * étape 4 **faite** : 30 img/s (envoi des bandes modifiées), veille automatique, bouton PWR (court : écran, long : extinction), niveau de batterie, alerte batterie faible, journal de tension pour mesurer l'autonomie ; réglage « Taille du texte » (normale / grande en gras / très grande ×1,5) pour les textes et les menus ;
   * reste : mesurer l'autonomie réelle (session sur batterie puis lecture du journal), retours de jeu réels.
2. Contenu : relecture humaine des 245 événements, équilibrage par parties réelles (notamment rythme des intrigues et usure du moral réglés le 01/12 uniquement par bots).
3. Frames de clignement et 2–5 frames de réaction animées (à dessiner dans le style des planches).
4. ~~Mise sous Git~~ : fait le 08/12/2026, dépôt public https://github.com/Twist127-cmd/bunker-family, jeu en ligne sur GitHub Pages (version téléphone : tactile, plein écran, installable, hors ligne ; liens NFC `?pour=<id>`).

## Risques

* RAM ESP32-C6 sans PSRAM : framebuffer complet (134 Ko) + contenu ; prévoir rendu par bandes si nécessaire.
* Brochage et chaîne audio non vérifiés ; ne rien câbler avant contrôle du schéma officiel.
* Données familiales : dépôt et site publics depuis le 08/12/2026 (choix validé). Restent hors dépôt `assets/sprites/private/`, `assets/source/private/`, `firmware/generated/bf_portraits.h`, `captures/`, `Info/`.

## Journal

* **01/12/2026 (3)** : matériel validé ; firmware étape 1 (écrans titre/galerie/fiches) flashé ; moteur C porté et vérifié (120/120 parties identiques au JS, banc d'essai `tools/engine_check.mjs` + `tools/lib/rv32emu.mjs`) ; table de partitions 16 Mo (app 6 Mo, NVS 64 Ko).
* **01/12/2026 (2)** : rythme des intrigues, moins d'intrigues par partie, mémoire des 3 dernières parties, mutinerie atteignable (usure du moral), lendemain du réveillon programmé, impasses du monstre corrigées, seuils de la communauté autonome. Simulation enrichie (conclusions par intrigue, variété entre parties, `--sans-memoire`). Tests 36/36. Sauvegarde des sources avant modification : `C:\DEV\BUNKER FAMILY_backup_2026-12-01\`.
* **01/12/2026** : `npm test` échouait sous Node 22 (`node --test tests/` interprété comme un fichier) → remplacé par `tools/run_tests.mjs`. Lanceurs `.bat` et `.ps1` : recherche de Node.js dans les emplacements d'installation habituels s'il n'est pas dans le PATH. Ce document remis à jour (chiffres contradictoires corrigés).
* **16/11/2026** : correctif des ouvertures (rôles « any » toujours attribués au premier de la liste) ; distribution des rôles par partie ; 3 niveaux de difficulté ; revalidation de la 2e scène de la journée. Tests 34/34.
* **15/11/2026** : lots 0, A, B terminés ; lots C/D avancés ; lot E préparé.
