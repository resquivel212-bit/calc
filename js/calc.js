/* Núcleo de cálculo: analizador de expresiones, porcentajes al estilo
 * Calculadora de Google y formato numérico con separadores locales. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CalcCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const isDigit = (c) => c >= '0' && c <= '9';
  const OPS = '+−×÷';

  function fail(msg) { const e = new Error(msg); e.code = msg; throw e; }

  function tokenize(src) {
    const out = [];
    let i = 0;
    while (i < src.length) {
      const c = src[i];
      if (isDigit(c) || c === '.') {
        let j = i;
        while (j < src.length && (isDigit(src[j]) || src[j] === '.')) j++;
        out.push({ k: 'num', v: src.slice(i, j) });
        i = j;
      } else if (OPS.indexOf(c) >= 0) { out.push({ k: 'op', v: c }); i++; }
      else if (c === '(') { out.push({ k: 'lp' }); i++; }
      else if (c === ')') { out.push({ k: 'rp' }); i++; }
      else if (c === '%') { out.push({ k: 'pct' }); i++; }
      else fail('format');
    }
    return out;
  }

  function parse(tokens) {
    let p = 0;
    const peek = () => tokens[p];

    function expr() {
      let node = term();
      while (peek() && peek().k === 'op' && (peek().v === '+' || peek().v === '−')) {
        const op = tokens[p++].v;
        node = { t: 'add', op, l: node, r: term() };
      }
      return node;
    }
    function term() {
      let node = unary();
      for (;;) {
        const tk = peek();
        if (tk && tk.k === 'op' && (tk.v === '×' || tk.v === '÷')) {
          p++;
          node = { t: 'mul', op: tk.v, l: node, r: unary() };
        } else if (tk && (tk.k === 'lp' || tk.k === 'num')) {
          node = { t: 'mul', op: '×', l: node, r: unary() }; // multiplicación implícita
        } else break;
      }
      return node;
    }
    function unary() {
      const tk = peek();
      if (tk && tk.k === 'op' && (tk.v === '−' || tk.v === '+')) {
        p++;
        const v = unary();
        return tk.v === '−' ? { t: 'neg', v } : v;
      }
      return postfix();
    }
    function postfix() {
      let n = primary();
      while (peek() && peek().k === 'pct') { p++; n = { t: 'pct', v: n }; }
      return n;
    }
    function primary() {
      const tk = tokens[p++];
      if (!tk) fail('format');
      if (tk.k === 'num') {
        const v = parseFloat(tk.v);
        if (isNaN(v)) fail('format');
        return { t: 'num', v };
      }
      if (tk.k === 'lp') {
        const n = expr();
        if (!peek() || peek().k !== 'rp') fail('format');
        p++;
        return { t: 'grp', v: n };
      }
      fail('format');
    }
    const n = expr();
    if (p !== tokens.length) fail('format');
    return n;
  }

  function ev(n) {
    switch (n.t) {
      case 'num': return n.v;
      case 'grp': return ev(n.v);
      case 'neg': return -ev(n.v);
      case 'pct': return ev(n.v) / 100;
      case 'mul': {
        const a = ev(n.l), b = ev(n.r);
        if (n.op === '×') return a * b;
        if (b === 0) fail('div0');
        return a / b;
      }
      case 'add': {
        const a = ev(n.l);
        // "100+10%" = 110 (el porcentaje se aplica sobre el operando izquierdo)
        const b = n.r.t === 'pct' ? (a * ev(n.r.v)) / 100 : ev(n.r);
        return n.op === '+' ? a + b : a - b;
      }
    }
    fail('format');
  }

  /* Quita operadores/paréntesis abiertos finales y cierra los paréntesis. */
  function prepare(src) {
    let s = src;
    for (;;) {
      const c = s[s.length - 1];
      if (c && (OPS.indexOf(c) >= 0 || c === '(')) s = s.slice(0, -1); else break;
    }
    let open = 0;
    for (const c of s) { if (c === '(') open++; else if (c === ')') open--; }
    if (open < 0) fail('format');
    return s + ')'.repeat(open);
  }

  const clean = (x) => (x === 0 ? 0 : Number(x.toPrecision(12)));

  /* Devuelve un número, o null si la expresión está vacía. Lanza 'format' / 'div0'. */
  function evaluate(src) {
    const s = prepare(src);
    if (!s) return null;
    const x = ev(parse(tokenize(s)));
    if (!isFinite(x) || isNaN(x)) fail('format');
    return clean(x);
  }

  /* Cadena "canónica" (sin agrupación, '.' decimal, signo −) para seguir operando. */
  function plain(x) {
    let s = String(x);
    if (s.indexOf('e') >= 0) {
      s = Math.abs(x) >= 1 ? BigInt(Math.round(x)).toString() : x.toFixed(20).replace(/0+$/, '');
    }
    return s.replace('-', '−');
  }

  function separators(lang) {
    try {
      const parts = new Intl.NumberFormat(lang || 'es-ES').formatToParts(1234567.5);
      const g = parts.find((p) => p.type === 'group');
      const d = parts.find((p) => p.type === 'decimal');
      return { group: g ? g.value : '.', dec: d ? d.value : ',' };
    } catch (e) { return { group: '.', dec: ',' }; }
  }

  function groupInt(i, group) { return i.replace(/\B(?=(\d{3})+(?!\d))/g, group); }

  function formatExpr(src, sep) {
    return src.replace(/\d+(?:\.\d*)?|\.\d+/g, (m) => {
      const k = m.indexOf('.');
      if (k < 0) return groupInt(m, sep.group);
      return groupInt(m.slice(0, k), sep.group) + sep.dec + m.slice(k + 1);
    });
  }

  function formatResult(x, sep) {
    if (x === 0) return '0';
    const a = Math.abs(x);
    if (a >= 1e15 || a < 1e-9) {
      let [m, e] = x.toExponential(8).split('e');
      m = m.replace(/\.?0+$/, '');
      return m.replace('.', sep.dec).replace('-', '−') + 'E' + e.replace('+', '');
    }
    const s = plain(x);
    const neg = s[0] === '−';
    const body = neg ? s.slice(1) : s;
    const k = body.indexOf('.');
    const out = k < 0 ? groupInt(body, sep.group) : groupInt(body.slice(0, k), sep.group) + sep.dec + body.slice(k + 1);
    return (neg ? '−' : '') + out;
  }

  return { evaluate, prepare, plain, separators, formatExpr, formatResult, OPS };
});
