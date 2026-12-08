# Personnages secondaires (mise à jour CDC « 6 nouveaux personnages »)

Référence graphique : `Info/Expression Sheet 4.png` (8 expressions par personnage, même style que les planches 1-3). Fiches : `data/family/extras.json`. Non jouables : les 17 membres de la famille restent les seuls héros possibles.

## Règles de disponibilité (moteur)

| ID | Personnage | Type | État initial | Transitions possibles |
|---|---|---|---|---|
| `abou` | Abou, cocker spaniel zibeline de Clément et Maëlle | animal | `present` | — (toujours là) |
| `jadis` | Jadis, perruche de Jean-Pierre et Martine | animal | `present` | — |
| `monstre` | Le Monstre, « le locataire clandestin » | créature | `cache` | `present` (apprivoisé), `chasse`, `hostile`, `parti` |
| `contamine` | Le Contaminé, « le survivant qui brille » | extérieur | `dehors` | `invite`, `parti`, `chasse` |
| `leonie` | Dr Léonie Rivière, exobiologiste | extérieure | `dehors` | `invite`, `parti` |
| `brocanteur` | Le Brocanteur, marchand itinérant | extérieur | `dehors` | (récurrent à la porte), `chasse` |

* `present()` ne vaut vrai que pour `present` et `invite` : un visiteur dehors ou un monstre caché **ne participe jamais** à une scène ni aux réactions.
* Les rôles génériques, votes, réactions génériques et actions sur « quelqu'un » ne concernent **que la famille** (`presentList()`).
* Une scène peut lier explicitement un secondaire dans un autre état avec `"states": ["cache"]` (monstre invisible) ou `["dehors"]` (visiteur derrière la porte). Le portrait du monstre n'est montré qu'au moment de sa découverte (vérifié par test).
* Les intrigues des visiteurs (`contamine`, `leonie`, `brocanteur`) sont tirées au sort comme les autres intrigues secondaires : **leur apparition n'est jamais imposée**. Léonie peut aussi être débloquée par le secret du Contaminé. L'intrigue `monstre` est active dans toutes les parties (la créature vit déjà dans le bunker).
* Animaux : états simples `faim`, humeur, `fatigue`, `confiance` (0-10), visibles dans l'écran **Compagnons** (pause). Invités : consommation légère de vivres.
* Expressions du Monstre (libellés de sa planche) : neutre = Neutre, heureux = Curieux, hilare = Affamé, surpris = Surpris, méfiant = Méfiant, furieux = Furieux, triste = Blessé, paniqué = Paniqué.

## Contenu

| Personnage | Scènes | Comportements automatiques | Réactions / conversations |
|---|---|---|---|
| Monstre | 14 (bruits dans les murs, provisions disparues, traces, piège, détecteur d'Éric, sous le lit, apprivoisement, soin par Marie, protecteur, passage secret, vengeance, sabotage, gardien de 1987, dernier face-à-face) | vol nocturne anonyme, garde du sas | grognements, conversation une fois apprivoisé |
| Abou | 5 + poursuite avec Jadis | vol de nourriture (faim), câlins, flair, alerte monstre | gourmandise, peur, joie, monstre |
| Jadis | 4 + poursuite | répète une phrase d'un membre présent (`{echo}`), « HEIN ? » (appris de Jean-Pierre) | répète au pire moment, fête, peur |
| Contaminé | 7 (porte, quarantaine, rumeur, carte, mensonge, alarme, départ) | histoires invraisemblables | danger, espoir |
| Dr Léonie | 6 + crise du monstre échappé | observations, optimisations | « Fascinant. Un échantillon ? » |
| Brocanteur | 8 (arrivée, machine, effet, arnaque, clé, concurrence, retours récurrents, dernière affaire) | — | — |

## Chaînes croisées implémentées

1. **Le monstre, le chien et les raviolis** : `mon_provisions` (Abou accusé) → `mon_traces` (Jadis imite le grognement) → piège / garde / détecteur → `mon_sous_le_lit` (capturer, chasser, apprivoiser, appeler Léonie) → protecteur / sabotage / gardien.
2. **Le visiteur radioactif** : `cont_porte` → quarantaine (Marie) → `cont_rumeur` (Maëlle) → `cont_carte` (expédition, Xavier) → `cont_mensonge` (Caroline ; secret → débloque Léonie).
3. **L'affaire du siècle** : `broc_machine` (Éric veut, Valérie négocie, Caroline doute) → `broc_machine_effet` (réparation + carte de la pièce interdite, ou panne) → `broc_arnaque` (le Contaminé le reconnaît).
4. **La perruche sait tout** : clans / opposition → `jadis_temoin` → enquête, humiliation ou réconciliation (risque de mutinerie).
5. **L'expérience de trop** : `leo_traces` (matériel d'Éric) → `leo_experience` (pièce du Brocanteur) → panne → `crise_monstre_libre`.

Sons ajoutés (synthétisés, désactivables) : `growl`, `scratch`, `bark`, `whine`, `sniff`, `chirp`, `cough`, `beep`, `coins`.
