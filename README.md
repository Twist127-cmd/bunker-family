# BUNKER FAMILY

Jeu de survie narrative familiale, humoristique, à choix et conséquences croisées — écran **240 × 280**, **4 boutons**, 18 survivants réels (casting V3), simulateur web d'abord, ESP32-C6-LCD-1.69 ensuite.

**Jouer en ligne (téléphone ou PC) : https://twist127-cmd.github.io/bunker-family/web/** — liens des porte-clés NFC : [docs/LIENS_NFC.md](docs/LIENS_NFC.md)

**Démarrage local : voir [README_DÉMARRAGE.md](README_DÉMARRAGE.md)** — `powershell -ExecutionPolicy Bypass -File .\start-web.ps1` puis http://localhost:5173/

## Arborescence

```text
Info/                 Sources privées (PPTX V3, PDF V3, Pixelart.png, Expression Sheet 1-3.png) — jamais servies ni publiées
data/family/          characters.json (18 fiches V3 importées, tracées par diapositive),
                      gameplay_overlay.json (extrapolations de jeu documentées), expression_sheets.json
data/events/          245 événements déclaratifs (conditions, rôles, choix, effets, effets différés)
data/arcs/            23 intrigues        data/endings/  18 fins
data/dialogues/       réactions, comportements automatiques, répliques
data/config/          équilibrage, secrets, intro
core/                 MOTEUR portable (aucune dépendance plateforme) : engine, expr (mini-langage),
                      content (compilation/validation), rng, skills (18 compétences), actions
ui/                   Interface portable 240×280 : app (écrans), gfx (framebuffer RGB565), font (police
                      pixel à accents), backgrounds (décors en primitives), input (4 boutons, anti-rebond)
web/                  Plateforme navigateur : index.html, main.js (canvas, clavier + tactile, WebAudio, localStorage),
                      manifest + icônes (installation sur l'écran d'accueil) ; dist/ = version publiée (générée)
tools/                import_v3, build_sprites, build_content, simulate, screenshots, coverage,
                      export_c_assets, serve, run_tests ; diagnostic d'équilibrage : tune_balance,
                      arc_deadends, arc_stages, arc_events, draw_competition, difficulty_report, morale_report
tests/                node --test : moteur + UI + boutons + simulation
firmware/             Lot E : en-têtes C générés + plan de portage (non compilé, matériel non testé)
docs/                 GDD, ARCHITECTURE, ART_DIRECTION, ESP32_PINOUT_VERIFICATION, CONTENT_GUIDE,
                      QA_PLAN, PRODUCTION_STATUS, CASTING_IMPORT_REPORT, CONTENT_COVERAGE
```

## Scripts npm

| Commande | Effet |
|---|---|
| `npm run setup` | import V3 + sprites + contenu (1re installation) |
| `npm run dev` | construit le contenu et lance le serveur local (port 5173) |
| `npm test` | tests automatiques |
| `npm run sim` | simulation de 400 parties |
| `npm run screenshots` | captures 240×280 de tous les écrans |
| `npm run import` / `npm run sprites` / `npm run build` | étapes individuelles |
| `npm run preview:web` | prépare la version en ligne dans `dist/` et la sert en local (http://localhost:5173/) |
| `npm run deploy` | publie la version en ligne sur GitHub Pages (branche `gh-pages`) |
| `npm run nfc` | régénère `docs/LIENS_NFC.md` (un lien par porte-clé) |
| `npm run icons` | régénère les icônes de l'appli (`web/icons/`) |

État détaillé : [docs/PRODUCTION_STATUS.md](docs/PRODUCTION_STATUS.md).
