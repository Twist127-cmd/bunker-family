# Cinématique d'ouverture : images à générer

Ces images servent de plans fixes. Je les anime ensuite : mouvements de caméra, profondeur, neige, lumières qui vacillent, explosion, onde de choc, fumée, grain de film, et les visages de la famille ajoutés par-dessus.

## Comment faire

1. Utilise **ChatGPT** (génération d'images), **Gemini** ou **Midjourney**.
   - Fais **toutes les images dans la même conversation**, l'une après l'autre : le style restera cohérent.
   - Si une image ressemble trop à la précédente ou ne colle pas, régénère-la. Dis par exemple : « même maison que l'image 3 ».
2. **Format : vertical 2:3** (1024 × 1536). Dans ChatGPT, ajoute « format portrait 2:3 » si besoin.
3. **Aucun visage reconnaissable, aucun texte, aucun logo.** Les personnes doivent rester de dos, floues ou en silhouette, car j'ajoute nos propres visages.
4. Enregistre chaque image dans **`C:\DEV\BUNKER FAMILY\assets\cine\`** sous le nom indiqué (`01_ciel.png`, `02_village.png`, etc.). Le format JPG convient aussi.
   - Je les compresse moi-même pour le téléphone.
   - Pas besoin de toutes les avoir d'un coup : envoie-les au fur et à mesure.

## Le style commun

À coller au début de **chaque** demande :

> Cinematic film still, photorealistic, shot on 35mm film with an anamorphic lens, 1980s atmosphere inspired by 80s Spielberg movies and "Stranger Things", small French mountain village, Christmas Eve night, deep cold blue moonlight on snow contrasted with warm orange practical lights, volumetric haze, subtle film grain, shallow depth of field, moody and mysterious, highly detailed, vertical 2:3 composition, no text, no logo, no recognizable faces.

## Les 13 plans

| # | Fichier | À ajouter après le style commun |
|---|---|---|
| 1 | `01_ciel.png` | Wide night sky full of stars above snowy pine forest and mountains, a few warm village lights at the very bottom of the frame, quiet and peaceful, snow gently falling. |
| 2 | `02_village.png` | A narrow snowy street of a small French village at night, old stone houses with warm lit windows and Christmas lights, an old 1980s car covered with snow, a street lamp, at the end of the street one large two-storey stone family house glowing with Christmas lights. |
| 3 | `03_maison.png` | Exterior of that same two-storey stone family house at night, thick snow on the roof, colorful Christmas lights along the roof edge, a wreath on the wooden door, big ground-floor window glowing warm orange, footprints in the snow leading to the door, smoke from the chimney. |
| 4 | `04_fenetre.png` | View from outside through a frosted window of that house: a warm living room with a long Christmas Eve dinner table, many family members seen from behind or blurred out of focus, candles, plates, a decorated Christmas tree in the corner, snowflakes and frost on the glass in the foreground. |
| 5 | `05_tele.png` | Inside the living room: an old 1980s wood-panel CRT television on a cabinet in a dark corner, its screen glowing empty pale blue-grey (no image), Christmas tree lights reflecting on the glass, wrapped presents on the floor, eerie atmosphere. |
| 6 | `06_guirlande.png` | Extreme close-up of a string of colorful vintage Christmas bulbs hanging on a dark wooden window frame, snowy night outside the window, bokeh, mysterious mood. |
| 7 | `07_horizon.png` | The same village seen from a snowy hill at night, wide view, mountains on the horizon, the sky above the mountains starting to glow a strange deep red-orange, the village lights still on, ominous calm. |
| 8 | `08_onde.png` | The same village street just after a huge blast wave, sky burning red and orange, snow and debris blown through the air, broken windows, Christmas lights dead or hanging, ash falling like snow, apocalyptic but not gory, no people. |
| 9 | `09_jardin.png` | A snowy back garden at night under a red glowing sky, an old concrete Cold War bunker entrance built into the ground with a heavy steel hatch open, yellow and black hazard stripes, many footprints in the snow, flashlight beams cutting through the falling ash. |
| 10 | `10_escalier.png` | Looking down a steep narrow concrete staircase descending into an old Cold War bunker, caged industrial wall lamps with warm light, damp stained walls, red pipes along the ceiling, dust in the air, deep shadows at the bottom. |
| 11 | `11_porte.png` | Inside the bunker: a massive round steel vault door, about 2 meters wide, half open, with a big red locking wheel, hazard stripes around the frame, red light and ash coming from outside through the gap, dusty concrete corridor. |
| 12 | `12_noir.png` | The main room of the bunker in almost total darkness, lit only by a single flashlight beam crossing the room from the left, dust floating in the beam, metal bunk beds, shelves of canned food, old pipes, a long table. |
| 13 | `13_bunker.png` | The same bunker main room now lit by warm caged lamps: cosy but gritty, a long wooden table, mismatched chairs, Christmas garland hung on the pipes, shelves of canned goods, bunk beds in the back, wide composition with space at the top for a title. |

## Facultatif : deux éléments sur fond transparent

Ces deux images améliorent la profondeur. Dans ChatGPT, demande « fond transparent, PNG ».

| Fichier | Description |
|---|---|
| `14_neige_premier_plan.png` | Large blurry snowflakes in the foreground, out of focus, isolated on a transparent background. |
| `15_debris.png` | Flying debris, splinters and ash pieces, motion blur, isolated on a transparent background. |

## Plans de coupe (décembre 2026)
Images paysage 16:9 (1672 × 941) dans `assets/cine/`, la caméra n'en cadre qu'une bande verticale :
`a_horloge` (18 h 42), `b_table` (raclette vue du dessus), `c_vin` (le vin frissonne avant l'explosion),
`d_vitre` (la baie vitrée vole en éclats), `e_pieds` (pantoufles dans l'escalier), `f_volant` (on serre le volant
de la porte — CLANG), `g_dehors` (la trappe sous la neige), `h_papier` (le dernier rouleau).
Calques sur fond noir, fusionnés en « écran » : `14_neige_premier_plan`, `15_debris`.
Après un changement d'image : `npm run cine`.
