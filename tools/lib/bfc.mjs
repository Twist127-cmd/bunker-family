// Format binaire « BFC1 » (version 2) du contenu narratif (cible ESP32) : encodeur + décodeur de référence.
//
//  En-tête  : "BFC1" + u16 version
//  Sections : dictionnaire de mots, longueurs de codes Huffman, chaînes compressées, symboles (bytecode),
//             fonctions (bytecode), clés d'objets, blocs de bytecode, puis l'objet racine.
//  Chaînes : codage de Huffman canonique sur un alphabet = 256 octets UTF-8 + N mots du dictionnaire.
//            Table : longueur de code (1 octet) par symbole. Chaque chaîne : varint nb de symboles,
//            varint nb d'octets, bits (alignés sur l'octet) → accès direct à n'importe quelle phrase.
//  Objet racine : arbre typé — 0x00 null, 0x01 faux, 0x02 vrai, 0x03 entier (varint zigzag),
//  0x04 chaîne (varint id), 0x05 tableau (varint n), 0x06 objet (varint n, puis [varint clé, valeur]),
//  0x07 bytecode (varint id), 0x08 nombre décimal (×1000, varint zigzag),
//  0x09 objet à schéma (varint schéma, puis les valeurs dans l'ordre des clés du schéma).
//  Table des schémas (avant l'arbre) : varint n, puis pour chacun varint nb clés + ids de clés.
import { parseCond, parseEffects } from '../../core/expr.js';
import { compileBytecode, Symbols } from '../../core/bytecode.js';

const TE = new TextEncoder(), TD = new TextDecoder();
const COND_KEYS = new Set(['cond', 'req']), EFF_KEYS = new Set(['effects', 'expire']);
const zig = (n) => (n >= 0 ? n * 2 : -n * 2 - 1), unzig = (n) => (n & 1 ? -(n + 1) / 2 : n / 2);
const WORD = /[\p{L}\p{N}’']{2,}|[ ,.!?:;«»…-]+/gu;
const blen = (s) => TE.encode(s).length;

class W {
  constructor() { this.b = []; }
  u8(v) { this.b.push(v & 255); }
  u16(v) { this.u8(v); this.u8(v >> 8); }
  vint(v) { do { let x = v & 127; v = Math.floor(v / 128); if (v) x |= 128; this.b.push(x); } while (v); }
  bytes(a) { this.vint(a.length); for (const x of a) this.b.push(x); }
  str(s) { this.bytes(TE.encode(s)); }
}
class BitWriter {
  constructor() { this.out = []; this.acc = 0; this.n = 0; }
  put(code, len) { for (let k = len - 1; k >= 0; k--) { this.acc = (this.acc << 1) | ((code >> k) & 1); if (++this.n === 8) { this.out.push(this.acc); this.acc = 0; this.n = 0; } } }
  done() { if (this.n) this.out.push(this.acc << (8 - this.n)); return this.out; }
}

// ── Huffman canonique, longueur maximale bornée ──
export function huffmanLengths(freq, maxLen) {
  let f = freq.slice();
  for (;;) {
    const lens = new Array(f.length).fill(0);
    const heap = [];
    f.forEach((w, i) => { if (w > 0) heap.push({ w, leaves: [i] }); });
    if (heap.length === 1) { lens[heap[0].leaves[0]] = 1; return lens; }
    heap.sort((a, b) => a.w - b.w);
    while (heap.length > 1) {
      const a = heap.shift(), b = heap.shift();
      for (const l of a.leaves) lens[l]++;
      for (const l of b.leaves) lens[l]++;
      const m = { w: a.w + b.w, leaves: a.leaves.concat(b.leaves) };
      let k = 0; while (k < heap.length && heap[k].w < m.w) k++;
      heap.splice(k, 0, m);
    }
    if (Math.max(...lens) <= maxLen) return lens;
    f = f.map((x) => (x > 0 ? Math.max(1, x >> 1) : 0)); // aplatit la distribution et recommence
  }
}
export function canonicalCodes(lens) {
  const order = lens.map((l, i) => [l, i]).filter((x) => x[0] > 0).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const codes = new Array(lens.length).fill(0);
  let code = 0, prev = order.length ? order[0][0] : 0;
  for (const [l, i] of order) { code <<= l - prev; prev = l; codes[i] = code; code++; }
  return codes;
}
export function huffmanDecoder(lens) {
  const codes = canonicalCodes(lens), map = new Map();
  lens.forEach((l, i) => { if (l) map.set(l * 16777216 + codes[i], i); });
  return (next) => { let c = 0, l = 0; for (;;) { c = (c << 1) | next(); l++; const v = map.get(l * 16777216 + c); if (v !== undefined) return v; if (l > 24) throw new Error('code Huffman invalide'); } };
}

// Nettoyage : retire la documentation (_clés) et les champs privés / de traçabilité
export function stripForDevice(raw) {
  const drop = new Set(['photo_source', 'liens_texte_source', 'liens_notes_source', 'genre_source']);
  const clean = (v) => {
    if (Array.isArray(v)) return v.map(clean);
    if (v && typeof v === 'object') { const o = {}; for (const k in v) { if (k.startsWith('_') || drop.has(k)) continue; o[k] = clean(v[k]); } return o; }
    return v;
  };
  return clean(raw);
}

export function encodeBFC(raw) {
  const content = stripForDevice(raw);
  const syms = new Symbols(), funcs = new Symbols(), keys = new Symbols(), strs = new Symbols();
  const codes = [], exprSources = [];
  // 1) expressions → bytecode ; collecte des chaînes
  const conv = (v, key) => {
    if (typeof v === 'string' && (COND_KEYS.has(key) || EFF_KEYS.has(key))) {
      const isEff = EFF_KEYS.has(key);
      codes.push(compileBytecode(isEff ? parseEffects(v) : parseCond(v), isEff, syms, funcs));
      exprSources.push({ src: v, isEff });
      return { __bc: codes.length - 1 };
    }
    if (Array.isArray(v)) return v.map((x) => conv(x, key));
    if (v && typeof v === 'object') { const o = {}; for (const k in v) o[k] = conv(v[k], k); return o; }
    if (typeof v === 'string') strs.id(v);
    return v;
  };
  const tree = conv(content, '');
  // 2) dictionnaire de mots + Huffman
  const freq = new Map();
  for (const s of strs.list) for (const m of s.matchAll(WORD)) freq.set(m[0], (freq.get(m[0]) || 0) + 1);
  const dict = [...freq.entries()].filter(([w, f]) => f >= 3 && blen(w) >= 2)
    .sort((a, b) => b[1] * blen(b[0]) - a[1] * blen(a[0])).slice(0, 6000).map((x) => x[0]);
  const dictIdx = new Map(dict.map((w, i) => [w, i]));
  const tokenize = (str) => {
    const out = []; let last = 0;
    for (const m of str.matchAll(WORD)) {
      const i = dictIdx.get(m[0]); if (i === undefined) continue;
      for (const b of TE.encode(str.slice(last, m.index))) out.push(b);
      out.push(256 + i); last = m.index + m[0].length;
    }
    for (const b of TE.encode(str.slice(last))) out.push(b);
    return out;
  };
  const toks = strs.list.map(tokenize);
  const nsym = 256 + dict.length, sf = new Array(nsym).fill(0);
  for (const t of toks) for (const x of t) sf[x]++;
  const lens = huffmanLengths(sf, 24), hcodes = canonicalCodes(lens);
  const comp = toks.map((t) => { const bw = new BitWriter(); for (const x of t) bw.put(hcodes[x], lens[x]); return { n: t.length, bytes: bw.done() }; });
  // 3) écriture
  const w = new W();
  for (const c of 'BFC1') w.u8(c.charCodeAt(0));
  w.u16(3);
  w.vint(dict.length); for (const d of dict) w.str(d);
  for (let i = 0; i < nsym; i++) w.u8(lens[i]);
  w.vint(comp.length); for (const c of comp) { w.vint(c.n); w.bytes(c.bytes); }
  w.vint(syms.list.length); for (const s of syms.list) w.str(s);
  w.vint(funcs.list.length); for (const s of funcs.list) w.str(s);
  // schémas : ensembles de clés répétés
  const sigCount = new Map();
  const scan = (v) => { if (Array.isArray(v)) return v.forEach(scan); if (v && typeof v === 'object' && v.__bc === undefined) { const sig = Object.keys(v).join(''); sigCount.set(sig, (sigCount.get(sig) || 0) + 1); Object.values(v).forEach(scan); } };
  scan(tree);
  const schemas = [...sigCount.entries()].filter(([sig, n]) => n >= 2 && sig.length).map(([sig]) => sig);
  const schemaIdx = new Map(schemas.map((sig, i) => [sig, i]));
  for (const sig of schemas) for (const k of sig.split('')) keys.id(k);
  const treeW = new W();
  const value = (v) => {
    const t = treeW;
    if (v === null || v === undefined) return t.u8(0);
    if (v === false) return t.u8(1);
    if (v === true) return t.u8(2);
    if (typeof v === 'number') { if (Number.isInteger(v)) { t.u8(3); t.vint(zig(v)); } else { t.u8(8); t.vint(zig(Math.round(v * 1000))); } return; }
    if (typeof v === 'string') { t.u8(4); t.vint(strs.id(v)); return; }
    if (Array.isArray(v)) { t.u8(5); t.vint(v.length); v.forEach(value); return; }
    if (v.__bc !== undefined) { t.u8(7); t.vint(v.__bc); return; }
    const ks = Object.keys(v), sc = schemaIdx.get(ks.join(''));
    if (sc !== undefined) { t.u8(9); t.vint(sc); for (const k of ks) value(v[k]); return; }
    t.u8(6); t.vint(ks.length);
    for (const k of ks) { t.vint(keys.id(k)); value(v[k]); }
  };
  value(tree);
  w.vint(keys.list.length); for (const k of keys.list) w.str(k);
  w.vint(codes.length); for (const c of codes) w.bytes(c);
  w.vint(schemas.length); for (const sig of schemas) { const ks = sig.split(''); w.vint(ks.length); for (const k of ks) w.vint(keys.id(k)); }
  for (const x of treeW.b) w.b.push(x);
  const rawStrBytes = strs.list.reduce((a, s) => a + blen(s), 0);
  const compStrBytes = comp.reduce((a, c) => a + c.bytes.length + 2, 0) + dict.reduce((a, d) => a + blen(d) + 1, 0) + nsym;
  return {
    buf: Uint8Array.from(w.b), content, exprSources,
    stats: { strings: strs.list.length, rawStrBytes, compStrBytes, dict: dict.length, bytecodes: codes.length, bytecodeBytes: codes.reduce((a, c) => a + c.length, 0), symbols: syms.list.length, funcs: funcs.list.length, keys: keys.list.length, treeBytes: treeW.b.length, maxCode: Math.max(...lens) },
  };
}

export function decodeBFC(buf) {
  let p = 0;
  const u8 = () => buf[p++], u16 = () => buf[p++] | (buf[p++] << 8);
  const vint = () => { let v = 0, m = 1, b; do { b = buf[p++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
  const bytes = () => { const n = vint(); const a = buf.subarray(p, p + n); p += n; return a; };
  const str = () => TD.decode(bytes());
  const magic = String.fromCharCode(u8(), u8(), u8(), u8());
  if (magic !== 'BFC1') throw new Error('Format inconnu : ' + magic);
  const version = u16();
  const dict = Array.from({ length: vint() }, str);
  const dictB = dict.map((d) => TE.encode(d));
  const lens = Array.from({ length: 256 + dict.length }, u8);
  const dec = huffmanDecoder(lens);
  const strings = Array.from({ length: vint() }, () => {
    const n = vint(), a = bytes(), out = [];
    let bit = 0;
    const next = () => (a[bit >> 3] >> (7 - (bit++ & 7))) & 1;
    for (let k = 0; k < n; k++) { const x = dec(next); if (x < 256) out.push(x); else for (const b of dictB[x - 256]) out.push(b); }
    return TD.decode(Uint8Array.from(out));
  });
  const symbols = Array.from({ length: vint() }, str);
  const funcs = Array.from({ length: vint() }, str);
  const keys = Array.from({ length: vint() }, str);
  const codes = Array.from({ length: vint() }, () => Uint8Array.from(bytes()));
  const schemas = Array.from({ length: vint() }, () => Array.from({ length: vint() }, () => keys[vint()]));
  const value = () => {
    const t = u8();
    switch (t) {
      case 0: return null; case 1: return false; case 2: return true;
      case 3: return unzig(vint()); case 8: return unzig(vint()) / 1000;
      case 4: return strings[vint()];
      case 5: { const n = vint(); return Array.from({ length: n }, value); }
      case 6: { const n = vint(), o = {}; for (let i = 0; i < n; i++) { const k = keys[vint()]; o[k] = value(); } return o; }
      case 7: return { __bc: vint() };
      case 9: { const ks = schemas[vint()], o = {}; for (const k of ks) o[k] = value(); return o; }
    }
    throw new Error('Tag inconnu ' + t + ' à ' + (p - 1));
  };
  const root = value();
  return { version, dict, strings, symbols, funcs, keys, codes, root };
}
