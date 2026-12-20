/* Matemáticas del truco (funciones puras, sin DOM).
 *
 *   OBJETIVO  = DDMMAAHHMM de un minuto concreto (hora local del teléfono)
 *   SUMANDO   = OBJETIVO − P          (P = producto de los cuatro números)
 *
 * El sumando tiene entre 7 y 10 cifras y se reparte en "pulsaciones":
 * cada pulsación de tecla numérica revela 1 cifra (o 2 en las pulsaciones
 * que sea necesario) hasta completar el sumando.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Magic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const pad2 = (n) => (n < 10 ? '0' : '') + n;
  const minuteStart = (ms) => Math.floor(ms / 60000) * 60000;

  /* DDMMAAHHMM como texto de 10 cifras, con la hora local. */
  function stamp(ms) {
    const d = new Date(ms);
    return pad2(d.getDate()) + pad2(d.getMonth() + 1) + pad2(d.getFullYear() % 100) +
      pad2(d.getHours()) + pad2(d.getMinutes());
  }
  const stampNum = (ms) => Number(stamp(ms));

  /* Reparte `len` cifras en `presses` pulsaciones. Las pulsaciones dobles se
   * colocan al final y en el medio; la primera pulsación es siempre de 1 cifra. */
  function chunkSizes(len, presses) {
    if (len <= presses) return new Array(len).fill(1);
    const extra = len - presses;
    if (extra > presses) throw new Error('demasiadas cifras');
    const order = [];
    for (let i = presses - 1; i >= 1; i -= 2) order.push(i);
    for (let i = presses - 2; i >= 1; i -= 2) order.push(i);
    order.push(0);
    const sizes = new Array(presses).fill(1);
    for (let k = 0; k < extra; k++) sizes[order[k]] = 2;
    return sizes;
  }

  /* Plan inicial al pulsar "+": minuto que contiene (ahora + tiempo previsto [+ sesgo]). */
  function plan(o) {
    const target0 = minuteStart(o.nowMs + (o.planSec + (o.bias || 0)) * 1000);
    const S = stampNum(target0) - o.P;
    if (!(S > 0)) return null;
    const S0 = String(S);
    return { target0, S0, len: S0.length, sizes: chunkSizes(S0.length, o.presses) };
  }

  /* Reajuste en la última pulsación: busca el minuto objetivo mejor colocado
   * respecto al instante previsto de finalización, con la condición de que el
   * sumando conserve las cifras que ya se han mostrado (prefix) y su longitud. */
  function adjustTarget(o) {
    const tExp = o.nowMs + (o.afterSec + (o.bias || 0)) * 1000;
    const base = minuteStart(tExp);
    let best = null;
    for (let k = -3; k <= 3; k++) {
      const m = base + k * 60000;
      const S = stampNum(m) - o.P;
      if (!(S > 0)) continue;
      const s = String(S);
      if (s.length !== o.len || !s.startsWith(o.prefix)) continue;
      const score = tExp >= m && tExp < m + 60000
        ? Math.min(tExp - m, m + 60000 - tExp)
        : -(tExp < m ? m - tExp : tExp - (m + 60000));
      if (!best || score > best.score) best = { minuteMs: m, S: s, score };
    }
    return best;
  }

  return { pad2, minuteStart, stamp, stampNum, chunkSizes, plan, adjustTarget };
});
