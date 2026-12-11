// Bytecode des conditions et effets — format destiné à l'ESP32, avec interpréteur de RÉFÉRENCE en JS.
// L'interpréteur C du firmware devra reproduire exactement `runBytecode` (testé par équivalence avec l'AST).
//
// Machine à pile, entiers signés + symboles (index dans la table de symboles).
// Opcodes (1 octet), opérandes en varint (zigzag pour les entiers) :
export const OP = {
  END: 0x00,
  INT: 0x01,      // varint zigzag            → pousse un entier
  SYM: 0x02,      // varint symbole           → pousse une chaîne (symbole)
  ID: 0x03,       // varint symbole           → pousse ident(nom) (ressource, day, hero, personnage…)
  BIN: 0x04,      // u8 code opérateur        → a op b
  NOT: 0x05, NEG: 0x06,
  JZ: 0x07,       // u16 saut si sommet == 0 (garde la valeur)   — pour &&
  JNZ: 0x08,      // u16 saut si sommet != 0 (garde la valeur)   — pour ||
  POP: 0x09,
  CALL: 0x0a,     // varint fonction, u8 argc → pousse le résultat
  DO: 0x0b,       // varint fonction, u8 argc → effet sans résultat
  SETID: 0x0c,    // varint symbole, u8 op    → affecte ident (valeur au sommet)
  SETCALL: 0x0d,  // varint fonction, u8 argc, u8 op → affecte fonction(args) (args puis valeur sur la pile)
  BOOL: 0x0e,     // normalise le sommet en 0/1
};
const BINOPS = ['+', '-', '*', '/', '%', '<', '>', '<=', '>=', '==', '!='];
const ASSIGN_OPS = ['=', '+=', '-='];

function zig(n) { return n >= 0 ? n * 2 : -n * 2 - 1; }
function unzig(n) { return n & 1 ? -(n + 1) / 2 : n / 2; }

export class Symbols {
  constructor() { this.list = []; this.map = new Map(); }
  id(s) { if (!this.map.has(s)) { this.map.set(s, this.list.length); this.list.push(s); } return this.map.get(s); }
}

export function compileBytecode(ast, isEffects, syms, funcs) {
  const out = [];
  const u8 = (v) => out.push(v & 255);
  const vint = (v) => { do { let b = v & 127; v = Math.floor(v / 128); if (v) b |= 128; out.push(b); } while (v); };
  const u16at = (pos, v) => { out[pos] = v & 255; out[pos + 1] = (v >> 8) & 255; };
  const expr = (n) => {
    switch (n[0]) {
      case 'num': u8(OP.INT); vint(zig(n[1])); return;
      case 'str': u8(OP.SYM); vint(syms.id(n[1])); return;
      case 'id': u8(OP.ID); vint(syms.id(n[1])); return;
      case 'call': for (const a of n[2]) expr(a); u8(OP.CALL); vint(funcs.id(n[1])); u8(n[2].length); return;
      case 'un': expr(n[2]); u8(n[1] === '!' ? OP.NOT : OP.NEG); return;
      case 'bin': {
        if (n[1] === '&&' || n[1] === '||') {
          expr(n[2]); u8(OP.BOOL);
          u8(n[1] === '&&' ? OP.JZ : OP.JNZ); const at = out.length; out.push(0, 0);
          u8(OP.POP); expr(n[3]); u8(OP.BOOL);
          u16at(at, out.length);
          return;
        }
        expr(n[2]); expr(n[3]); u8(OP.BIN); u8(BINOPS.indexOf(n[1])); return;
      }
    }
    throw new Error('nœud inconnu ' + n[0]);
  };
  if (!isEffects) { if (ast) expr(ast); else { u8(OP.INT); vint(zig(1)); } u8(OP.END); return Uint8Array.from(out); }
  for (const st of ast) {
    if (st[0] === 'do') { const c = st[1]; for (const a of c[2]) expr(a); u8(OP.DO); vint(funcs.id(c[1])); u8(c[2].length); continue; }
    const [, lhs, op, val] = st;
    if (lhs[0] === 'id') { expr(val); u8(OP.SETID); vint(syms.id(lhs[1])); u8(ASSIGN_OPS.indexOf(op)); }
    else { for (const a of lhs[2]) expr(a); expr(val); u8(OP.SETCALL); vint(funcs.id(lhs[1])); u8(lhs[2].length); u8(ASSIGN_OPS.indexOf(op)); }
  }
  u8(OP.END);
  return Uint8Array.from(out);
}

// Interpréteur de référence. `ctx` = même interface que le moteur (ident, call, assign, doCall).
export function runBytecode(code, symList, funcList, ctx) {
  const st = [];
  let pc = 0;
  const vint = () => { let v = 0, m = 1, b; do { b = code[pc++]; v += (b & 127) * m; m *= 128; } while (b & 128); return v; };
  for (;;) {
    const op = code[pc++];
    switch (op) {
      case OP.END: return st.length ? st[st.length - 1] : undefined;
      case OP.INT: st.push(unzig(vint())); break;
      case OP.SYM: st.push(symList[vint()]); break;
      case OP.ID: st.push(ctx.ident(symList[vint()])); break;
      case OP.BIN: {
        const o = BINOPS[code[pc++]], b = st.pop(), a = st.pop();
        let r;
        switch (o) {
          case '+': r = a + b; break; case '-': r = a - b; break; case '*': r = a * b; break;
          case '/': r = b === 0 ? 0 : Math.trunc(a / b); break; case '%': r = b === 0 ? 0 : a % b; break;
          case '<': r = a < b ? 1 : 0; break; case '>': r = a > b ? 1 : 0; break;
          case '<=': r = a <= b ? 1 : 0; break; case '>=': r = a >= b ? 1 : 0; break;
          case '==': r = a === b ? 1 : 0; break; case '!=': r = a !== b ? 1 : 0; break;
        }
        st.push(r); break;
      }
      case OP.NOT: st.push(st.pop() ? 0 : 1); break;
      case OP.NEG: st.push(-st.pop()); break;
      case OP.BOOL: st.push(st.pop() ? 1 : 0); break;
      case OP.JZ: { const t = code[pc] | (code[pc + 1] << 8); pc += 2; if (!st[st.length - 1]) pc = t; break; }
      case OP.JNZ: { const t = code[pc] | (code[pc + 1] << 8); pc += 2; if (st[st.length - 1]) pc = t; break; }
      case OP.POP: st.pop(); break;
      case OP.CALL: { const f = funcList[vint()], n = code[pc++]; const args = st.splice(st.length - n, n); st.push(ctx.call(f, args)); break; }
      case OP.DO: { const f = funcList[vint()], n = code[pc++]; const args = st.splice(st.length - n, n); ctx.doCall(f, args); break; }
      case OP.SETID: { const name = symList[vint()], o = ASSIGN_OPS[code[pc++]]; ctx.assign(['id', name], o, st.pop()); break; }
      case OP.SETCALL: {
        const f = funcList[vint()], n = code[pc++], o = ASSIGN_OPS[code[pc++]];
        const v = st.pop(); const args = st.splice(st.length - n, n);
        // le moteur attend un nœud d'appel : on lui passe des arguments déjà évalués
        ctx.assign(['call', f, args.map((a) => (typeof a === 'string' ? ['str', a] : ['num', a]))], o, v);
        break;
      }
      default: throw new Error(`Opcode inconnu 0x${(op ?? 0).toString(16)} à ${pc - 1}`);
    }
  }
}
