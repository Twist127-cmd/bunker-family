// RNG déterministe 32 bits (mulberry32) + hachage FNV-1a.
// Arithmétique entière uniquement (portage C++ direct : uint32_t).

export function fnv1a(str, h = 0x811c9dc5) {
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function mix(a, b) {
  let h = (a ^ Math.imul(b, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

// Générateur à état (sauvegardable : un seul uint32)
export class Rng {
  constructor(seed) { this.s = seed >>> 0; }
  next() {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  }
  // entier dans [0, n)
  int(n) { return n <= 0 ? 0 : this.next() % n; }
  // pourcentage : true avec probabilité p/100
  chance(p) { return this.int(100) < p; }
}

// Tirage "à clé" : le résultat dépend uniquement de (seed, jour, clé).
// => recharger une sauvegarde et refaire le même choix donne le même résultat.
export function keyedRoll(seed, day, key, n) {
  const h = mix(mix(seed, day), fnv1a(key));
  return h % n;
}
