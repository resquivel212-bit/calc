/* Motor de la calculadora (sin DOM): teclas -> estado -> vista.
 * Incluye el modo mágico. Se puede probar entero desde Node con un reloj falso. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./calc.js'), require('./magic.js'));
  else root.Engine = factory(root.CalcCore, root.Magic);
})(typeof self !== 'undefined' ? self : this, function (CalcCore, Magic) {
  'use strict';

  const DEFAULTS = {
    enabled: true,      // modo mágico activado
    planSec: 30,        // tiempo previsto desde que se pulsa "+" hasta que se pulsa "="
    adjust: true,       // reajustar el minuto en la última pulsación aleatoria
    planAfterSec: 20,   // tiempo previsto desde la última pulsación aleatoria hasta "="
    safe: false,        // modo seguro: sesgo de +30 s y vibración al empezar el minuto
    showPreview: false, // mostrar la vista previa del resultado durante el truco
    presses: 7          // nº de pulsaciones aleatorias (6 ó 7)
  };
  const SAFE_BIAS = 30;
  const EQ_GUARD_MS = 3000;   // tras la última cifra, "=" se ignora durante 3 s (por si el espectador pulsa de más)
  /* Patrón que activa el modo mágico: de 3 a 6 números unidos por "×", cada uno de 1 a 3 cifras
   * (sin cero a la izquierda) y entre 7 y 12 cifras en total. Ej.: 37×42×58×91, 123×456×789, 3×7×42×58×911. */
  function isMagicExpr(expr) {
    if (!/^[1-9]\d{0,2}(×[1-9]\d{0,2}){2,5}$/.test(expr)) return false;
    const digits = expr.replace(/×/g, '').length;
    return digits >= 7 && digits <= 12;
  }
  const noop = () => {};
  const isDigitKey = (k) => k.length === 1 && k >= '0' && k <= '9';
  const isOpKey = (k) => k === '+' || k === '−' || k === '×' || k === '÷';

  class Engine {
    constructor(o) {
      o = o || {};
      this.now = o.now || Date.now;
      this.settings = Object.assign({}, DEFAULTS, o.settings || {});
      this.sep = o.sep || CalcCore.separators('es-ES');
      this.history = o.history || [];
      this.runs = o.runs || [];
      this.onChange = o.onChange || noop;
      this.onPersist = o.onPersist || noop;
      this.onCue = o.onCue || noop;
      this.onNoMagic = o.onNoMagic || noop;   // el patrón era válido pero el producto supera a la fecha objetivo
      this.lastPlan = null;
      this.reset();
    }

    reset() {
      this.expr = '';
      this.mode = 'edit';        // 'edit' | 'result'
      this.lastExpr = '';
      this.resultText = '';
      this.resultCanon = '';
      this.error = '';
      this._endMagic();
      this.onChange();
    }

    get bias() { return this.settings.safe ? SAFE_BIAS : 0; }

    _endMagic() {
      if (this.magic) this.onCue(null);
      this.magic = null;
    }

    /* ---------- entrada de teclas ---------- */
    press(k) {
      this.error = '';
      if (this.magic) {
        if (isDigitKey(k)) { this._magicDigit(); this.onChange(); return; }
        // Protección: durante la fase aleatoria, solo cuentan las teclas numéricas ("=", AC y ⌫ no hacen nada); "=" tampoco justo al terminar.
        if (k === 'eq' && (!this.magic.complete || this.now() - this.magic.tLast < EQ_GUARD_MS)) return;
        if (k === 'clear' || k === 'back') return;   // nunca durante el truco: se sale con "=" o con "Reiniciar" (ajustes secretos)
        if (k === 'back') {
          if (this.magic.revealed > 0) { this._magicUnreveal(); this.onChange(); return; }
          this._endMagic();                       // borra el "+" y sale del modo mágico
        } else if (k === 'eq') {
          this._recordRun();
        } else if (k === 'clear') {
          this._endMagic();
        } else { return; }                        // resto de teclas: se ignoran durante el truco
      }
      this._normal(k);
      if (this.magic && k === 'eq') this._endMagic();
      this.onChange();
    }

    _normal(k) {
      if (this.mode === 'result') {
        if (k === 'eq') return;
        if (k === 'clear') { this.expr = ''; this.mode = 'edit'; return; }
        if (isDigitKey(k) || k === '.' || k === 'paren') { this.expr = ''; this.mode = 'edit'; }
        else { this.expr = this.resultCanon; this.mode = 'edit'; }
      }
      const e = this.expr;
      const last = e[e.length - 1];
      const endsNum = last !== undefined && ((last >= '0' && last <= '9') || last === '.');
      const endsClose = last === ')' || last === '%';

      if (isDigitKey(k)) {
        if (endsClose) this.expr += '×';
        const m = /(\d*\.?\d*)$/.exec(this.expr)[1];
        if (m === '0') this.expr = this.expr.slice(0, -1);
        if (this.expr.length < 120) this.expr += k;
      } else if (k === '.') {
        if (endsClose) this.expr += '×';
        const m = /(\d*\.?\d*)$/.exec(this.expr)[1];
        if (m.indexOf('.') >= 0) return;
        this.expr += endsNum && !endsClose ? '.' : '0.';
      } else if (isOpKey(k)) {
        this._operator(k);
      } else if (k === 'paren') {
        let open = 0;
        for (const c of e) { if (c === '(') open++; else if (c === ')') open--; }
        this.expr += open > 0 && (endsNum || endsClose) ? ')' : '(';
      } else if (k === '%') {
        if ((endsNum && last !== '.') || endsClose) this.expr += '%';
      } else if (k === 'back') {
        this.expr = e.slice(0, -1);
      } else if (k === 'clear') {
        this.expr = '';
      } else if (k === 'eq') {
        this._equals();
      }
    }

    _operator(o) {
      const e = this.expr;
      if (!e) { if (o === '−') this.expr = '−'; return; }
      const last = e[e.length - 1];
      if (last === '(') { if (o === '−') this.expr += '−'; return; }
      if (CalcCore.OPS.indexOf(last) >= 0) {
        if (e.length === 1) return;                       // "−" inicial: no se cambia
        if (o === '−' && (last === '×' || last === '÷')) { this.expr += '−'; return; }
        const prev = e[e.length - 2];
        const prevIsOp = CalcCore.OPS.indexOf(prev) >= 0;
        const keep = prevIsOp ? e.slice(0, -2) : e.slice(0, -1);   // sustituye el operador anterior
        if (keep === '' || keep.endsWith('(')) return;
        this.expr = keep + o;
        return;
      }
      if (o === '+' && this._tryStartMagic()) return;
      this.expr += o;
    }

    _equals() {
      if (!this.expr) return;
      try {
        const x = CalcCore.evaluate(this.expr);
        if (x === null) return;
        this.lastExpr = this.expr;
        this.resultCanon = CalcCore.plain(x);
        this.resultText = CalcCore.formatResult(x, this.sep);
        this.mode = 'result';
        this.history.push({ expr: CalcCore.formatExpr(this.expr, this.sep), res: this.resultText });
        if (this.history.length > 60) this.history.shift();
        this.onPersist();
      } catch (err) {
        this.error = err.code === 'div0' ? 'No se puede dividir entre cero' : 'Error de formato';
      }
    }

    /* ---------- modo mágico ---------- */
    _tryStartMagic() {
      if (!this.settings.enabled || !isMagicExpr(this.expr)) return false;
      const nums = this.expr.split('×').map(Number);
      const P = nums.reduce((a, b) => a * b, 1);
      const nowMs = this.now();
      const pl = Magic.plan({ nowMs, P, planSec: this.settings.planSec, presses: this.settings.presses, bias: this.bias });
      if (!pl) { this.onNoMagic(); return false; }
      this.expr += '+';
      this.magic = {
        nums, P, tPlus: nowMs, tLast: null,
        target0: pl.target0, target: pl.target0,
        S0: pl.S0, S: pl.S0, len: pl.len, sizes: pl.sizes,
        shown: [], revealed: 0, complete: false
      };
      this._savePlan();
      return true;
    }

    _savePlan() {
      const m = this.magic;
      this.lastPlan = {
        nums: m.nums, P: m.P, tPlus: m.tPlus,
        target0: m.target0, target: m.target, S: m.S, sizes: m.sizes, chunks: null
      };
    }

    _magicDigit() {
      const m = this.magic;
      const i = m.revealed;
      if (i >= m.sizes.length) return;               // ya completo: se ignora
      const pos = m.sizes.slice(0, i).reduce((a, b) => a + b, 0);
      if (i === m.sizes.length - 1 && this.settings.adjust) {
        const best = Magic.adjustTarget({
          nowMs: this.now(), afterSec: this.settings.planAfterSec, bias: this.bias,
          P: m.P, prefix: m.shown.join(''), len: m.len
        });
        if (best) { m.target = best.minuteMs; m.S = best.S; }
        else { m.target = m.target0; m.S = m.S0; }
      }
      const chunk = m.S.slice(pos, pos + m.sizes[i]);
      m.shown.push(chunk);
      m.revealed++;
      this.expr += chunk;
      if (m.revealed === m.sizes.length) {
        m.complete = true;
        m.tLast = this.now();
        this._savePlan();
        this.onCue(m.target);
      }
    }

    _magicUnreveal() {
      const m = this.magic;
      const chunk = m.shown.pop();
      m.revealed--;
      this.expr = this.expr.slice(0, this.expr.length - chunk.length);
      if (m.complete) { m.complete = false; m.tLast = null; this.onCue(null); }
    }

    _recordRun() {
      const m = this.magic;
      if (!m || !m.complete) return;
      const t = this.now();
      const entry = {
        at: t,
        target: m.target,
        targetStamp: Magic.stamp(m.target),
        d1: Math.round((t - m.tPlus) / 100) / 10,
        d2: Math.round((t - m.tLast) / 100) / 10,
        hit: Magic.minuteStart(t) === m.target,
        secIntoMinute: Math.round((t - m.target) / 100) / 10,
        adjusted: m.target !== m.target0,
        safe: !!this.settings.safe
      };
      this.runs.unshift(entry);
      if (this.runs.length > 30) this.runs.length = 30;
      this.lastRun = entry;
      this.onPersist();
    }

    /* ---------- vista ---------- */
    view() {
      const sep = this.sep;
      if (this.mode === 'result') {
        return { mode: 'result', line1: CalcCore.formatExpr(this.lastExpr, sep), line2: this.resultText, error: false };
      }
      let line2 = '';
      let error = false;
      if (this.error) { line2 = this.error; error = true; }
      else if (!(this.magic && !this.settings.showPreview)) {
        try {
          const prepared = CalcCore.prepare(this.expr);
          if (prepared && !/^−?[\d.]+$/.test(prepared)) {
            const x = CalcCore.evaluate(this.expr);
            if (x !== null) line2 = CalcCore.formatResult(x, sep);
          }
        } catch (e) { line2 = ''; }
      }
      return { mode: 'edit', line1: CalcCore.formatExpr(this.expr, sep), line2, error };
    }
  }

  /* Autocomprobación: simula `n` trucos completos con un reloj falso. */
  const PATTERNS = [[2, 2, 2, 2], [3, 3, 3], [1, 2, 2, 2, 2], [1, 1, 2, 2, 3], [1, 1, 1, 2, 2, 2], [2, 2, 3, 1, 1]];
  function selfTest(n, settings) {
    const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const t0 = Date.UTC(2026, 0, 1), t1 = Date.UTC(2036, 0, 1);
    let ok = 0;
    const fails = [];
    for (let r = 0; r < n; r++) {
      const clock = { t: rnd(0, 1) ? t0 + Math.random() * (t1 - t0) : Date.now() + rnd(0, 86400000) };
      const e = new Engine({ now: () => clock.t, settings, sep: { group: '.', dec: ',' } });
      const pattern = PATTERNS[rnd(0, PATTERNS.length - 1)];
      const nums = pattern.map((d) => rnd(Math.pow(10, d - 1), Math.pow(10, d) - 1));
      const Pprod = nums.reduce((x, y) => x * y, 1);
      const type = (s) => { for (const c of s) e.press(c === '*' ? '×' : c); };
      type(nums.join('*'));
      e.press('+');
      let problem = '';
      if (!e.magic) {
        // Es correcto que no se active si el producto supera a la fecha objetivo (días 1-9 con números grandes).
        const tgt = Magic.stampNum(Magic.minuteStart(clock.t + ((settings && settings.planSec) || 30) * 1000 + e.bias * 1000));
        if (Pprod >= tgt) { ok++; continue; }
        problem = 'no se activó el modo mágico';
      }
      if (!problem) {
        const n0 = e.settings.presses;
        const pressesDone = e.magic.sizes.length;
        for (let i = 0; i < n0 + 2; i++) {          // 2 pulsaciones de más: deben ignorarse
          clock.t += rnd(500, 6000);
          e.press(String(rnd(0, 9)));
        }
        const shown = e.expr.split('+')[1];
        if (shown !== e.magic.S) problem = 'cifras mostradas distintas del sumando';
        if (!problem && e.magic.revealed !== pressesDone) problem = 'nº de pulsaciones inesperado';
        const P = e.magic.P, S = Number(e.magic.S), target = e.magic.target;
        if (!problem && P + S !== Number(Magic.stamp(target))) problem = 'P + sumando ≠ objetivo';
        clock.t += rnd(8000, 25000);
        e.press('eq');
        const res = e.resultText.replace(/\./g, '');
        if (!problem && res !== String(Number(Magic.stamp(target)))) problem = 'resultado ≠ objetivo';
      }
      if (!problem) ok++; else if (fails.length < 5) fails.push(problem);
    }
    return { total: n, ok, fails };
  }

  return { Engine, DEFAULTS, selfTest, isMagicExpr };
});
