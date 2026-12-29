/* Interfaz: teclado, pantalla, historial, tema y ajustes secretos. */
(function () {
  'use strict';

  const LS = { settings: 'calc.v1.settings', history: 'calc.v1.history', runs: 'calc.v1.runs', theme: 'calc.v1.theme' };
  const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const $ = (id) => document.getElementById(id);

  const sep = CalcCore.separators(navigator.language || 'es-ES');
  let cueTimer = null;
  let ready = false;

  const engine = new Engine.Engine({
    settings: load(LS.settings, {}),
    sep,
    history: load(LS.history, []),
    runs: load(LS.runs, []),
    onChange: () => { if (ready) render(); },
    onPersist: () => { save(LS.settings, engine.settings); save(LS.history, engine.history); save(LS.runs, engine.runs); },
    onNoMagic: () => { if (navigator.vibrate) navigator.vibrate([40, 60, 40]); },  // aviso discreto: el producto supera a la fecha, no hay truco
    onCue: (targetMs) => {
      clearTimeout(cueTimer); cueTimer = null;
      if (targetMs == null || !engine.settings.safe || !navigator.vibrate) return;
      const wait = targetMs - engine.now();
      if (wait <= 0) navigator.vibrate(70);
      else cueTimer = setTimeout(() => navigator.vibrate(70), wait);
    }
  });

  /* ---------- teclado ---------- */
  const BACKSPACE = '<svg viewBox="0 0 24 24" width="34" height="34"><path fill="currentColor" d="M22 3H7c-.69 0-1.23.35-1.59.88L0 12l5.41 8.11c.36.53.9.89 1.59.89h15c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H7.07L2.4 12l4.66-7H22v14zm-11.59-2L14 13.41 17.59 17 19 15.59 15.41 12 19 8.41 17.59 7 14 10.59 10.41 7 9 8.41 12.59 12 9 15.59z"/></svg>';
  const LAYOUT = [
    ['clear', 'AC', 'fn'], ['paren', '( )', 'fn'], ['%', '%', 'fn'], ['÷', '÷', 'op'],
    ['7', '7'], ['8', '8'], ['9', '9'], ['×', '×', 'op'],
    ['4', '4'], ['5', '5'], ['6', '6'], ['−', '−', 'op'],
    ['1', '1'], ['2', '2'], ['3', '3'], ['+', '+', 'op'],
    ['0', '0'], ['.', sep.dec], ['back', BACKSPACE, 'fn'], ['eq', '=', 'eq']
  ];
  const keypad = $('keypad');
  LAYOUT.forEach(([k, label, cls]) => {
    const b = document.createElement('button');
    b.className = 'key ' + (cls || '');
    b.dataset.key = k;
    if (k === 'back') { b.innerHTML = label; b.setAttribute('aria-label', 'Borrar'); } else b.textContent = label;
    keypad.appendChild(b);
  });
  keypad.addEventListener('click', (ev) => {
    const b = ev.target.closest('.key');
    if (b) engine.press(b.dataset.key);
  });

  /* ---------- pantalla ---------- */
  const display = $('display'), l1 = $('l1'), l2 = $('l2');
  const SIZES = { edit: { l1: [56, 30], l2: [34, 22] }, result: { l1: [30, 22], l2: [64, 34] } };

  function fit(box, range) {
    const span = box.firstElementChild;
    let size = range[0];
    box.style.fontSize = size + 'px';
    const avail = box.clientWidth;
    while (span.offsetWidth > avail && size > range[1]) { size -= 2; box.style.fontSize = size + 'px'; }
    box.scrollLeft = box.scrollWidth;
  }

  function render() {
    const v = engine.view();
    display.dataset.mode = v.mode;
    l1.firstElementChild.textContent = v.line1;
    l2.firstElementChild.textContent = v.line2;
    l2.classList.toggle('error', !!v.error);
    const s = SIZES[v.mode];
    fit(l1, s.l1);
    if (v.error) { l2.style.fontSize = ''; } else fit(l2, s.l2);
    const clearKey = keypad.querySelector('[data-key="clear"]');
    clearKey.textContent = 'AC';
  }
  window.addEventListener('resize', render);

  /* ---------- historial ---------- */
  function openHistory() {
    const list = $('histList');
    list.innerHTML = '';
    if (!engine.history.length) {
      const d = document.createElement('div'); d.className = 'hist-empty'; d.textContent = 'No hay historial'; list.appendChild(d);
    } else {
      engine.history.slice().reverse().forEach((h) => {
        const d = document.createElement('div'); d.className = 'hist-item';
        const a = document.createElement('div'); a.className = 'e'; a.textContent = h.expr;
        const b = document.createElement('div'); b.className = 'r'; b.textContent = h.res;
        d.append(a, b); list.appendChild(d);
      });
    }
    $('history').hidden = false;
  }
  $('btnHistory').addEventListener('click', openHistory);
  $('histBack').addEventListener('click', () => { $('history').hidden = true; });
  function clearHistory() { engine.history.length = 0; save(LS.history, engine.history); if (!$('history').hidden) openHistory(); }
  $('histClear').addEventListener('click', clearHistory);

  /* ---------- menú y tema ---------- */
  const menu = $('menu');
  $('btnMore').addEventListener('click', (ev) => { ev.stopPropagation(); menu.hidden = !menu.hidden; });
  document.addEventListener('click', (ev) => { if (!menu.hidden && !menu.contains(ev.target)) menu.hidden = true; });
  menu.addEventListener('click', (ev) => {
    const a = ev.target.dataset.act;
    menu.hidden = true;
    if (a === 'theme') openThemeDialog();
    if (a === 'clearHistory') { clearHistory(); toast('Historial borrado'); }
  });

  function applyTheme(t) {
    const root = document.documentElement;
    if (t === 'light' || t === 'dark') root.dataset.theme = t; else delete root.dataset.theme;
    const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', bg));
  }
  const themeDlg = $('themeDlg');
  function openThemeDialog() {
    const cur = load(LS.theme, 'auto');
    themeDlg.querySelectorAll('input').forEach((i) => { i.checked = i.value === cur; });
    themeDlg.hidden = false;
  }
  themeDlg.addEventListener('change', (ev) => { save(LS.theme, ev.target.value); applyTheme(ev.target.value); themeDlg.hidden = true; });
  $('themeCancel').addEventListener('click', () => { themeDlg.hidden = true; });
  applyTheme(load(LS.theme, 'auto'));
  if (window.matchMedia) window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme(load(LS.theme, 'auto')));

  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.h); toast.h = setTimeout(() => { t.hidden = true; }, 2200);
  }

  /* ---------- acceso secreto: 5 toques seguidos sobre la pantalla de cálculo ---------- */
  let taps = [];
  display.addEventListener('pointerdown', () => {
    const t = Date.now();
    taps = taps.filter((x) => t - x < 2500);
    if (taps.length && t - taps[taps.length - 1] > 800) taps = [];
    taps.push(t);
    if (taps.length >= 5) { taps = []; openSecret(); }
  });

  /* ---------- ajustes secretos ---------- */
  const secret = $('secret');
  const fmtTime = (ms) => new Date(ms).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const fmtStamp = (ms) => { const s = Magic.stamp(ms); return s.slice(0, 2) + '/' + s.slice(2, 4) + '/20' + s.slice(4, 6) + ' ' + s.slice(6, 8) + ':' + s.slice(8, 10); };
  const grp = (n) => CalcCore.formatResult(n, sep);
  const persistSettings = () => save(LS.settings, engine.settings);

  function openSecret() {
    syncSecret();
    // El último toque que abre los ajustes no debe "pulsar" nada de la pantalla de ajustes:
    // se bloquean los toques durante 0,8 s tras abrirla.
    secret.style.pointerEvents = 'none';
    setTimeout(() => { secret.style.pointerEvents = ''; }, 800);
    secret.hidden = false; refreshLive(); secret._timer = setInterval(refreshLive, 1000);
  }
  function closeSecret() { secret.hidden = true; clearInterval(secret._timer); render(); }
  $('secClose').addEventListener('click', closeSecret);

  function syncSecret() {
    const s = engine.settings;
    $('sEnabled').checked = s.enabled; $('sPlan').value = s.planSec; $('vPlan').textContent = s.planSec + ' s';
    $('sAdjust').checked = s.adjust; $('sAfter').value = s.planAfterSec; $('vAfter').textContent = s.planAfterSec + ' s';
    $('sSafe').checked = s.safe; $('sPresses').value = String(s.presses); $('sPreview').checked = s.showPreview;
    renderRuns();
  }
  function bind(id, key, conv) {
    $(id).addEventListener('input', () => {
      const el = $(id);
      engine.settings[key] = conv(el);
      if (id === 'sPlan') $('vPlan').textContent = el.value + ' s';
      if (id === 'sAfter') $('vAfter').textContent = el.value + ' s';
      persistSettings(); refreshLive();
    });
  }
  const chk = (el) => el.checked, num = (el) => Number(el.value);
  bind('sEnabled', 'enabled', chk); bind('sPlan', 'planSec', num); bind('sAdjust', 'adjust', chk); bind('sAfter', 'planAfterSec', num);
  bind('sSafe', 'safe', chk); bind('sPresses', 'presses', num); bind('sPreview', 'showPreview', chk);

  function refreshLive() {
    const s = engine.settings;
    const now = Date.now();
    const exp = now + (s.planSec + (s.safe ? 30 : 0)) * 1000;
    const m = Magic.minuteStart(exp);
    let txt = 'Si pulsaras “+” ahora (' + fmtTime(now) + '):\n' +
      '  objetivo  ' + fmtStamp(m) + '  (' + Magic.stamp(m) + ')\n' +
      '  margen    ' + Math.round((exp - (s.safe ? 30000 : 0) - m) / 1000) + ' s tras el inicio del minuto / ' +
      Math.round((m + 60000 - exp + (s.safe ? 30000 : 0)) / 1000) + ' s hasta su final';
    if (engine.lastPlan) {
      const p = engine.lastPlan;
      txt += '\n\nÚltimo plan (' + fmtTime(p.tPlus) + '):\n  ' + p.nums.join(' × ') + ' = ' + grp(p.P) + '\n  objetivo ' + fmtStamp(p.target) +
        '\n  sumando  ' + grp(Number(p.S)) + '\n  reparto  ' + p.sizes.join('-');
    }
    $('liveInfo').textContent = txt;
  }

  $('btnTry').addEventListener('click', () => {
    const nums = [0, 0, 0, 0].map(() => 10 + Math.floor(Math.random() * 90));
    const P = nums.reduce((a, b) => a * b, 1);
    const pl = Magic.plan({ nowMs: Date.now(), P, planSec: engine.settings.planSec, presses: engine.settings.presses, bias: engine.settings.safe ? 30 : 0 });
    let t = nums.join(' × ') + ' = ' + grp(P) + '\n';
    if (!pl) t += 'Sin sumando válido.';
    else {
      let pos = 0; const parts = pl.sizes.map((z) => { const c = pl.S0.slice(pos, pos + z); pos += z; return c; });
      t += 'objetivo ' + fmtStamp(pl.target0) + '\nsumando  ' + grp(Number(pl.S0)) + '\npulsaciones  ' + parts.join(' · ') +
        '\ncomprobación  ' + grp(P) + ' + ' + grp(Number(pl.S0)) + ' = ' + grp(P + Number(pl.S0));
    }
    $('tryOut').textContent = t;
  });

  function renderRuns() {
    const r = engine.runs;
    if (!r.length) { $('runsInfo').textContent = 'Aún no hay trucos registrados. Cada vez que completes uno (hasta “=”), se guardará aquí.'; return; }
    const lines = r.slice(0, 8).map((x) => fmtTime(x.at) + '  +→=' + x.d1.toFixed(0).padStart(3) + ' s  tecla→=' + x.d2.toFixed(0).padStart(3) + ' s  ' +
      (x.hit ? 'ACIERTO' : 'FALLO') + ' (' + (x.secIntoMinute >= 0 ? '+' : '') + x.secIntoMinute.toFixed(0) + ' s)');
    const avg = (f) => r.reduce((a, x) => a + f(x), 0) / r.length;
    lines.push('\nMedias de ' + r.length + ': +→= ' + avg((x) => x.d1).toFixed(0) + ' s, tecla→= ' + avg((x) => x.d2).toFixed(0) + ' s');
    $('runsInfo').textContent = lines.join('\n');
  }
  $('btnUseAvg').addEventListener('click', () => {
    const r = engine.runs;
    if (!r.length) { toast('No hay ensayos todavía'); return; }
    const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    engine.settings.planSec = Math.min(90, Math.max(10, Math.round(med(r.map((x) => x.d1)))));
    engine.settings.planAfterSec = Math.min(60, Math.max(5, Math.round(med(r.map((x) => x.d2)))));
    persistSettings(); syncSecret(); refreshLive(); toast('Tiempos actualizados');
  });
  $('btnClearRuns').addEventListener('click', () => { engine.runs.length = 0; save(LS.runs, engine.runs); renderRuns(); });

  $('btnSelf').addEventListener('click', () => {
    $('selfOut').textContent = 'Ejecutando…';
    setTimeout(() => {
      const t0 = performance.now();
      const r = Engine.selfTest(2000, Object.assign({}, engine.settings, { enabled: true }));
      const ok = r.ok === r.total;
      $('selfOut').innerHTML = '';
      const span = document.createElement('span'); span.className = ok ? 'ok' : 'bad';
      span.textContent = r.ok + ' / ' + r.total + ' correctos' + (ok ? '' : '  → ' + r.fails.join('; '));
      $('selfOut').append(span, document.createTextNode('  (' + Math.round(performance.now() - t0) + ' ms)'));
    }, 30);
  });
  $('btnReset').addEventListener('click', () => { engine.reset(); toast('Truco reiniciado'); });

  /* ---------- arranque ---------- */
  ready = true;
  render();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  window.__engine = engine; // útil para depurar desde la consola del navegador
})();
