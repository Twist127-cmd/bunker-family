# Format binaire du contenu (BFC1) — cible ESP32

Produit par `npm run export:esp32` → `firmware/generated/bf_content.bin` + `bf_content.h` (tableau constant en Flash) + `CONTENT_BUDGET.md` (tailles mesurées). **La version web n'utilise pas ce format** : elle lit toujours `web/generated/content.js`.

## Résultat mesuré
Contenu complet (245 événements, 24 personnages, dialogues, fins, musique) : **≈ 198 Ko au lieu de ≈ 458 Ko de JSON** (43 %). Textes : 228 Ko → 120 Ko ; conditions et effets : 1 317 blocs de bytecode, ≈ 26 Ko.

## Structure du fichier
| Section | Contenu |
|---|---|
| En-tête | `"BFC1"` + version (u16, actuellement 3) |
| Dictionnaire | mots et séparateurs fréquents (UTF-8) |
| Table Huffman | 1 octet par symbole : longueur du code canonique (alphabet = 256 octets + mots du dictionnaire, longueur ≤ 24) |
| Chaînes | pour chacune : nombre de symboles (varint), nombre d'octets (varint), bits — **accès direct à une phrase sans décompresser le reste** |
| Symboles | noms utilisés par le bytecode (drapeaux, compteurs, intrigues, objets, personnages, rôles…) |
| Fonctions | noms des fonctions du mini-langage (`rel`, `flag`, `schedule`…) |
| Clés | noms des champs |
| Bytecode | blocs de conditions / effets |
| Schémas | listes de clés partagées par plusieurs objets |
| Arbre | valeurs typées : `00` null, `01` faux, `02` vrai, `03` entier, `04` chaîne, `05` tableau, `06` objet, `07` bytecode, `08` décimal ×1000, `09` objet à schéma |

Entiers : varint (7 bits par octet), zigzag pour les signés.

## Bytecode (machine à pile)
| Opcode | Opérandes | Effet |
|---|---|---|
| `01 INT` | varint zigzag | empile un entier |
| `02 SYM` | varint symbole | empile une chaîne |
| `03 ID` | varint symbole | empile la valeur d'un identifiant (ressource, jour, héros, personnage, rôle) |
| `04 BIN` | u8 opérateur | `+ - * / % < > <= >= == !=` |
| `05 NOT`, `06 NEG`, `0E BOOL` | — | non logique, négation, normalisation 0/1 |
| `07 JZ`, `08 JNZ` | u16 adresse | sauts conditionnels (évaluation paresseuse de `&&` / `||`) |
| `09 POP` | — | dépile |
| `0A CALL` | varint fonction, u8 argc | appel de fonction de condition |
| `0B DO` | varint fonction, u8 argc | effet (`set`, `schedule`…) |
| `0C SETID` | varint symbole, u8 op | `food += …` |
| `0D SETCALL` | varint fonction, u8 argc, u8 op | `rel(a, b) -= …` |
| `00 END` | — | fin du bloc |

L'interpréteur de référence est `core/bytecode.js` (`runBytecode`). **L'interpréteur C du firmware devra le reproduire à l'identique.** Le test `tests/content_bin.test.mjs` garantit que le bytecode donne exactement les mêmes résultats que le moteur sur des milliers de conditions et des centaines d'effets tirés de parties simulées. Il servira aussi d'oracle de conformité pour le port C.
