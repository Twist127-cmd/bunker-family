# Décors des salles — prompts pour les images manquantes

Les salles **commune, couloir, sas, dortoir, dehors et toit** utilisent déjà les images de l'ouverture.
Il manque **5 salles** : générateur, réserve, radio, cuisine, pièce interdite. Elles restent en pixel art
tant que leur image n'existe pas.

## Où les mettre

- Dossier : `assets/cine/salles/`
- Nom du fichier = nom de la salle : `generateur.png`, `reserve.png`, `radio.png`, `cuisine.png`, `piece.png`
- Facultatif, variante abîmée (affichée quand sécurité, énergie ou moral passent sous 25-30) : `generateur_abime.png`, etc.
- Une image mise ici remplace aussi celle de l'ouverture : `dortoir.png`, `commune.png`, etc.
- Puis lancer `npm run rooms`.

## Format

- **Horizontal 16:9**, par exemple 1536×864 ou 1792×1024.
- Pas de personnage, pas de texte lisible.
- Composition : le portrait du personnage cache le **coin bas-gauche** (environ 40 % de la largeur), et le titre
  le **coin bas-droit**. Les éléments importants doivent donc être **au centre et en haut**.

## Bloc de style commun (à coller à la fin de chaque prompt)

> Photorealistic cinematic still, underground Cold War family bunker on Christmas Eve, rusty riveted steel and
> raw concrete walls, red-painted pipes along the ceiling, warm tungsten caged lamps, a few strings of Christmas
> fairy lights and pine garlands, cozy but worn, volumetric dust in the light, shallow depth of field, 35mm lens,
> eye-level, rich amber and deep red tones with cold blue shadows, film grain, highly detailed, no people, no text,
> 16:9 wide shot.

## Les 5 salles

### generateur.png — la salle du générateur
> A cramped bunker generator room: a big old diesel generator in the center, oil-stained, with a small control panel
> of analog gauges and one blinking red light, thick cables snaking across the floor to a rusty fuse box on the wall,
> jerrycans of fuel stacked in a corner, a tiny Christmas bauble hanging from a valve. [style commun]

Variante `generateur_abime.png` : *same room, the generator coughing black smoke, a gauge cracked, sparks from the
fuse box, cables patched with tape, puddle of oil on the floor, lights dimmed.*

### reserve.png — la réserve
> A bunker storage room lined with tall metal shelves full of canned food, water jugs, rice sacks, first aid kits and
> batteries, neatly labelled crates, a clipboard inventory list hanging on a nail, a padlocked cabinet, a tin of
> Christmas cookies on a shelf. [style commun]

Variante `reserve_abime.png` : *same room, shelves half empty, a few crushed cans and torn sacks on the floor,
an empty water jug lying on its side, the padlock forced open.*

### radio.png — le poste radio
> A small bunker radio corner: a vintage shortwave radio station with glowing dials and VU meters on a wooden desk,
> a microphone, headphones, frequency logbooks and a map of the region pinned to the wall with red strings, a mug of
> coffee, a little Christmas tree made of wire next to the radio. [style commun]

Variante `radio_abime.png` : *same desk, radio casing opened with tubes exposed, static on a small oscilloscope
screen, the map torn, papers scattered.*

### cuisine.png — la cuisine
> A tiny bunker kitchen: a two-burner camping stove with a steaming pot, enamel mugs and tin plates on a rack,
> a small sink with a hand pump, canned food and spices on a shelf, a handwritten Christmas menu taped to the wall,
> a paper star garland above the stove. [style commun]

Variante `cuisine_abime.png` : *same kitchen, dirty dishes piled up, an empty pot, the stove out, a cracked plate,
crumbs and spilled rice.*

### piece.png — la pièce interdite
> A forgotten sealed room deep in the bunker: a heavy old wooden door with a rusty padlock and chains in the center,
> cobwebs in the corners, dust-covered boxes, a single bare bulb swinging, faint cold light leaking under the door,
> mysterious and slightly eerie. [style commun, with darker, colder tones]

(Pas de variante abîmée nécessaire : elle l'est déjà.)
