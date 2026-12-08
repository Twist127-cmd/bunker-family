// Mini-langage de conditions et d'effets du contenu narratif.
//   Condition : food < 30 && rel(cook, hero) > 2 && !flag("raviolis_confisques")
//   Effets    : food += 15; rel(cook, hero) -= 4; set("raviolis_confisques"); schedule("ravi_vengeance", 4)
// Compilé une fois en AST (tableaux) ; à terme compilable en bytecode pour l'ESP32.

const TOKEN_RE = /\s*(?:(\d+)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|([A-Za-z_][A-Za-z0-9_]*)|(\+=|-=|==|!=|<=|>=|&&|\|\||[-+*/%<>=!(),;]))/y;

function tokenize(src) {
  const toks = [];
  TOKEN_RE.lastIndex = 0;
  let pos = 0;
  while (pos < src.length) {
    if (/^\s*$/.test(src.slice(pos))) break;
    TOKEN_RE.lastIndex = pos;
    const m = TOKEN_RE.exec(src);
    if (!m) throw new Error(`Syntaxe invalide près de « ${src.slice(pos, pos + 20)} » dans : ${src}`);
    pos = TOKEN_RE.lastIndex;
    if (m[1] !== undefined) toks.push({ t: 'num', v: parseInt(m[1], 10) });
    else if (m[2] !== undefined) toks.push({ t: 'str', v: m[2].slice(1, -1).replace(/\\(.)/g, '$1') });
    else if (m[3] !== undefined) toks.push({ t: 'id', v: m[3] });
    else toks.push({ t: 'op', v: m[4] });
  }
  return toks;
}

class Parser {
  constructor(src) { this.src = src; this.toks = tokenize(src); this.i = 0; }
  peek(v) { const t = this.toks[this.i]; return t && t.t === 'op' && (v === undefined || t.v === v) ? t : null; }
  eat(v) { if (this.peek(v)) { this.i++; return true; } return false; }
  expect(v) { if (!this.eat(v)) throw new Error(`« ${v} » attendu dans : ${this.src}`); }
  done() { return this.i >= this.toks.length; }
  expr() { return this.or(); }
  or() { let a = this.and(); while (this.eat('||')) a = ['bin', '||', a, this.and()]; return a; }
  and() { let a = this.not(); while (this.eat('&&')) a = ['bin', '&&', a, this.not()]; return a; }
  not() { if (this.eat('!')) return ['un', '!', this.not()]; return this.cmp(); }
  cmp() {
    const a = this.add();
    for (const op of ['<=', '>=', '==', '!=', '<', '>']) if (this.eat(op)) return ['bin', op, a, this.add()];
    return a;
  }
  add() {
    let a = this.mul();
    for (;;) {
      if (this.eat('+')) a = ['bin', '+', a, this.mul()];
      else if (this.eat('-')) a = ['bin', '-', a, this.mul()];
      else return a;
    }
  }
  mul() {
    let a = this.unary();
    for (;;) {
      if (this.eat('*')) a = ['bin', '*', a, this.unary()];
      else if (this.eat('/')) a = ['bin', '/', a, this.unary()];
      else if (this.eat('%')) a = ['bin', '%', a, this.unary()];
      else return a;
    }
  }
  unary() { if (this.eat('-')) return ['un', '-', this.unary()]; return this.primary(); }
  primary() {
    const t = this.toks[this.i];
    if (!t) throw new Error(`Expression incomplète : ${this.src}`);
    if (t.t === 'num') { this.i++; return ['num', t.v]; }
    if (t.t === 'str') { this.i++; return ['str', t.v]; }
    if (t.t === 'id') {
      this.i++;
      if (t.v === 'true') return ['num', 1];
      if (t.v === 'false') return ['num', 0];
      if (this.eat('(')) {
        const args = [];
        if (!this.eat(')')) {
          do args.push(this.expr()); while (this.eat(','));
          this.expect(')');
        }
        return ['call', t.v, args];
      }
      return ['id', t.v];
    }
    if (this.eat('(')) { const e = this.expr(); this.expect(')'); return e; }
    throw new Error(`Jeton inattendu « ${t.v} » dans : ${this.src}`);
  }
  statements() {
    const out = [];
    while (!this.done()) {
      if (this.eat(';')) continue;
      const lhs = this.expr();
      let st;
      if (this.eat('+=')) st = ['assign', lhs, '+=', this.expr()];
      else if (this.eat('-=')) st = ['assign', lhs, '-=', this.expr()];
      else if (this.eat('=')) st = ['assign', lhs, '=', this.expr()];
      else st = ['do', lhs];
      out.push(st);
      if (!this.done()) this.expect(';');
    }
    return out;
  }
}

export function parseCond(src) {
  if (src === undefined || src === null || src === '') return null;
  const p = new Parser(String(src));
  const e = p.expr();
  if (!p.done()) throw new Error(`Fin d'expression attendue : ${src}`);
  return e;
}

export function parseEffects(src) {
  if (!src) return [];
  if (Array.isArray(src)) src = src.join(';');
  return new Parser(String(src)).statements();
}

// Évaluation. `ctx` fournit : ident(name), call(name, args), assign(lhs, op, value), doCall(name, args)
export function evalExpr(node, ctx) {
  switch (node[0]) {
    case 'num': return node[1];
    case 'str': return node[1];
    case 'id': return ctx.ident(node[1]);
    case 'call': return ctx.call(node[1], node[2].map((a) => evalExpr(a, ctx)));
    case 'un': {
      const v = evalExpr(node[2], ctx);
      return node[1] === '!' ? (v ? 0 : 1) : -v;
    }
    case 'bin': {
      const op = node[1];
      if (op === '&&') return evalExpr(node[2], ctx) ? (evalExpr(node[3], ctx) ? 1 : 0) : 0;
      if (op === '||') return evalExpr(node[2], ctx) ? 1 : (evalExpr(node[3], ctx) ? 1 : 0);
      const a = evalExpr(node[2], ctx), b = evalExpr(node[3], ctx);
      switch (op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': return b === 0 ? 0 : Math.trunc(a / b);
        case '%': return b === 0 ? 0 : a % b;
        case '<': return a < b ? 1 : 0;
        case '>': return a > b ? 1 : 0;
        case '<=': return a <= b ? 1 : 0;
        case '>=': return a >= b ? 1 : 0;
        case '==': return a === b ? 1 : 0;
        case '!=': return a !== b ? 1 : 0;
      }
    }
  }
  throw new Error('Nœud inconnu ' + node[0]);
}

export function execStatements(stmts, ctx) {
  for (const st of stmts) {
    if (st[0] === 'do') {
      const n = st[1];
      if (n[0] !== 'call') throw new Error('Instruction sans effet');
      ctx.doCall(n[1], n[2].map((a) => evalExpr(a, ctx)));
    } else {
      ctx.assign(st[1], st[2], evalExpr(st[3], ctx));
    }
  }
}
