# BUNKER FAMILY — Démarrage rapide (Windows)

> « Survivre à la fin du monde, c'est facile. Survivre à sa famille, beaucoup moins. »

## Lancement en un clic

Dans l'Explorateur Windows, ouvrir `C:\DEV\BUNKER FAMILY\web` et **double-cliquer sur `Lancer BUNKER FAMILY.bat`**.

* Il reconstruit le contenu (vos modifications sont prises en compte), démarre le serveur et ouvre le navigateur sur http://localhost:5173/.
* Si le jeu tourne déjà, il ouvre simplement la page.
* **Fermer la fenêtre noire arrête le jeu.**
* Astuce : clic droit sur le fichier > *Envoyer vers* > *Bureau (créer un raccourci)* pour l'avoir sur le bureau.

## Lancer la démo en ligne de commande (vérifié le 15/11/2026)

Dans **VS Code**, ouvrir un terminal PowerShell dans `C:\DEV\BUNKER FAMILY`, puis :

```powershell
powershell -ExecutionPolicy Bypass -File .\start-web.ps1
```

ou, à la main :

```powershell
cd "C:\DEV\BUNKER FAMILY"
npm install
npm run setup      # 1re fois seulement : importe les fiches V3 + génère les sprites (100 % local)
npm run dev        # construit le contenu et démarre le serveur
```

Puis ouvrir **http://localhost:5173/** (le serveur l'affiche au démarrage). Arrêter : `Ctrl+C`.
Mode développeur : **http://localhost:5173/web/?dev** (ou bouton « Mode développeur »).

Prérequis : **Node.js 18+** (testé avec Node 22 et 26). S'il n'est pas dans le PATH, les lanceurs le cherchent dans `%LOCALAPPDATA%\Programs\nodejs` et `%ProgramFiles%\nodejs`. Aucune carte ESP32, aucun câble, aucun compte, aucune connexion Internet nécessaires pour jouer.

## Commandes de jeu (4 boutons)

| Bouton | Clavier | Rôle |
|---|---|---|
| ◀ Gauche | `←` (ou `↑`) | élément précédent |
| ▶ Droite | `→` (ou `↓`) | élément suivant |
| 🟢 Vert | `Entrée` (ou `Espace`) | valider, sélectionner, poursuivre un dialogue |
| 🔴 Rouge | `Échap` (ou `Retour arrière`) | revenir / annuler — **appui long : menu pause** |

Les quatre boutons sont aussi cliquables sous l'écran. Une décision se valide en deux appuis sur VERT (sélection puis confirmation) ; ROUGE annule la pré-sélection, mais **une décision confirmée n'est jamais annulable**. Seule exception volontaire : la compétence V3 de Clément « Plan B, puis plan C » (1 fois par partie).

## Options utiles

* **Partie complète (30 jours)** ou **partie express (12 jours)** : au moment d'incarner un survivant.
* **Version cadeau** : http://localhost:5173/web/?pour=marie (remplacer par l'identifiant du destinataire : eric, valerie, clement, marie, pierre, maelle, xavier, caroline, louis, sacha, salome, didier, nathalie, antonin, lise, jean_pierre, martine). L'écran titre affiche « POUR MARIE » et la galerie s'ouvre sur sa fiche. Réglage permanent : `data/config/cadeau.json`.
* **Options** (menu titre ou pause) : vitesse du texte, volume, musique & ambiances, voix des personnages.
* **Difficulté** (Options) : Tranquille, Normale (par défaut) ou Survie. S'applique à la prochaine partie.
* Les sons démarrent après le premier clic ou la première touche (règle des navigateurs).

## Une partie

1. Intro (9 écrans, passable avec ROUGE dès la 2e partie) → galerie des 17 survivants → fiche → « Incarner ».
2. Chaque jour : bilan (ressources, comportements automatiques des proches) → 1 ou 2 événements à choix A/B/C(/D) → conséquences + réactions → **une action libre** (parler, réparer, fouiller, se reposer, rations, garde, soigner, compétence ★) → jour suivant.
3. 30 jours enchaînables immédiatement. Fins multiples (18), secrets à collectionner (28).
4. Sauvegarde automatique à chaque étape ; « Continuer » sur l'écran titre.

## Autres commandes utiles

```powershell
npm test                     # 34 tests automatiques (moteur, UI, boutons, simulation)
npm run sim                  # simulation de 400 parties sans rendu (fins, équilibre, erreurs)
npm run screenshots          # captures PNG natives 240×280 de tous les écrans → captures\
node tools/coverage.mjs      # tableau de couverture → docs\CONTENT_COVERAGE.md
npm run export:esp32         # portraits, police et contenu binaire (≈ 198 Ko) pour le firmware → firmware\generated\
```

## Outils d'équilibrage et de diagnostic

Après une modification du contenu ou de `data/config/balance.json` :

```powershell
node tools/simulate.mjs 400 mix              # bilan général (fins, intrigues conclues, variété entre parties)
node tools/simulate.mjs 400 mix --sans-memoire   # idem sans la mémoire des parties récentes
node tools/tune_balance.mjs tools/tune_variants.example.json   # compare des variantes de balance.json sans le modifier
node tools/arc_deadends.mjs                  # intrigues bloquées en route (impasses de contenu)
node tools/arc_stages.mjs                    # étape atteinte par intrigue + fréquence de chaque événement
node tools/arc_events.mjs porte              # événements d'une intrigue : priorité, jours, condition
node tools/draw_competition.mjs porte_ami    # chance d'un événement au tirage les jours où il est jouable
node tools/difficulty_report.mjs             # défaites par difficulté (Tranquille / Normale / Survie)
node tools/morale_report.mjs                 # moral au plus bas (réglage de la mutinerie)
```

## Version en ligne (téléphone)

* Adresse : **https://twist127-cmd.github.io/bunker-family/web/** (ajouter `?pour=marie` pour la version cadeau). Liens des porte-clés : `docs/LIENS_NFC.md`.
* **Sur téléphone**, le jeu s'ouvre automatiquement dans l'interface tactile (`web/tel.html`, `tel.js`, `tel.css`) : plein écran, on touche directement les choix, les visages et les menus ; ☰ en haut = pause (équipe, journal, intrigues, options) ; geste « retour » d'Android = ‹ ou pause. Taille du texte réglable dans Options. Même moteur et mêmes sauvegardes que la version console.
* **Décors HD et cinématiques** (téléphone uniquement ; la version console et l'ESP32 gardent `ui/backgrounds.js`) :
  * `web/hd.js` dessine les 11 salles en pixel art 2× plus fin, avec la lumière, les détails animés et la poussière. Le décor suit l'état du bunker : lumières qui faiblissent avec l'énergie, étagères qui se vident, calendrier barré, dessins d'enfants, porte abîmée, couleurs froides quand le moral baisse.
  * `web/cine.js` joue l'ouverture (à chaque nouvelle partie, « Passer » possible, « Revoir l'ouverture » dans Options) et le passage d'un jour à l'autre.
  * Options › Effets visuels « Réduits » retire le travelling, les tremblements, les flashs et les particules.
  * Page d'essai locale des salles : `http://localhost:5173/web/dev/decors.html` (`?etat=bas`, `?nuit`). Elle n'est pas publiée.
* Sur PC, l'adresse ouvre la version « console » (écran 240×280, clavier ou 4 boutons). `tel.html` marche aussi à la souris ; `?console` force la version console sur téléphone.
* **iPhone** : installer le jeu (Partager → « Sur l'écran d'accueil ») *avant* de commencer une partie : Safari peut effacer les données d'un site non installé, et l'appli installée a sa propre mémoire. Un conseil s'affiche à la première ouverture.
* **Android** : bouton « Installer » en haut à droite (Chrome).
* Une fois ouvert, le jeu fonctionne sans connexion.
* Publier une modification : `npm test` puis `npm run deploy` (le site est à jour en 1 à 2 minutes ; les téléphones prennent la nouvelle version au lancement suivant). Tester avant : `npm run preview:web`.

## Confidentialité

Le dépôt GitHub et le site sont **publics** (choix validé le 08/12/2026 : photos déjà publiques, noms retrouvables en ligne). Le site demande aux moteurs de recherche de ne pas l'indexer. Restent **uniquement sur ce PC** (`.gitignore`) : `Info/` (PPTX, PDF, photos d'origine), `assets/source/private/`, `assets/sprites/private/`, `captures/` et les fichiers générés du firmware.
