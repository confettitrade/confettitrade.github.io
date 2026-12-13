(function () {
  'use strict';
  var MIN = 0.45;
  var SETS = [
    { root: '.gm-root', table: '.gm-table', stage: '.gm-table .gm-stage', form: '.gm-table .gm-form', cta: '.gm-cta', main: '.gm-main' },
    { root: '.cr-root', table: '.cr-table', stage: '.cr-table .cr-stage', form: '.cr-table .cr-form', cta: '.cr-cta', main: '.cr-main' }
  ];
  var BET = 'button, input, select, [data-kind], [role="button"], [role="switch"]';
  var Q = null, T = 0, busy = false;

  function pick() {
    for (var i = 0; i < SETS.length; i++) {
      var s = SETS[i], root = document.querySelector(s.root);
      if (!root || root.classList.contains('rl-root')) continue;
      var q = { root: root, table: root.querySelector(s.table), stage: root.querySelector(s.stage), form: root.querySelector(s.form), cta: root.querySelector(s.cta), main: root.querySelector(s.main) };
      var named = q.table && q.table.querySelector('[data-gamefit]');
      if (named) q.stage = named;
      else while (q.stage && q.table && q.stage.parentElement && q.stage.parentElement !== q.table && q.table.contains(q.stage.parentElement) && !keysBeside(q.stage.parentElement, q.stage)) q.stage = q.stage.parentElement;
      if (q.table && q.stage && q.form && q.cta) return q;
    }
    return null;
  }
  function keysBeside(box, inner) { var l = box.querySelectorAll(BET); for (var i = 0; i < l.length; i++) if (!inner.contains(l[i])) return true; return false; }
  function scrolls(n) { if (!n) return false; var o = getComputedStyle(n).overflowY; return o === 'auto' || o === 'scroll'; }
  function shown(n) {
    if (n.closest('[hidden]')) return false;
    var r = n.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
    var cs = getComputedStyle(n); return cs.visibility !== 'hidden' && cs.display !== 'none';
  }
  function lowest(box, st) {
    var b = -Infinity, list = box.querySelectorAll(BET);
    for (var i = 0; i < list.length; i++) if (shown(list[i])) b = Math.max(b, list[i].getBoundingClientRect().bottom + st);
    return b;
  }
  function fit() {
    if (busy || !Q) return;
    busy = true;
    try {
      var s = Q.stage, vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      s.style.scale = ''; s.style.marginBottom = ''; s.style.transformOrigin = '';
      var sc = scrolls(Q.table) ? Q.table : scrolls(Q.main) ? Q.main : null, st = sc ? sc.scrollTop : 0;
      var inForm = Q.form.contains(Q.cta), cr = Q.cta.getBoundingClientRect();
      var ctaFixed = !inForm && cr.top < vh - 1 && cr.bottom >= vh - 2 && cr.top > (sc ? sc.getBoundingClientRect().top : 0);
      var limit = (ctaFixed ? cr.top : vh) - 6;
      var sr = s.getBoundingClientRect(), fr = Q.form.getBoundingClientRect();
      var beside = fr.top < sr.bottom - 4 && fr.left >= sr.right - 4;
      var inSheet = !!Q.form.closest('.bs-sheet');
      var bottom = Math.max(lowest(s, st), beside || inSheet ? (inSheet ? -Infinity : sr.bottom + st) : lowest(Q.form, st));
      var over = bottom - limit, H = s.offsetHeight;
      if (over > 0.5 && H > 40) {
        var kl = s.querySelectorAll(BET), kmin = Infinity;
        for (var i = 0; i < kl.length; i++) if (shown(kl[i]) && kl[i].offsetHeight > 0) kmin = Math.min(kmin, kl[i].offsetHeight);
        var floor = Math.max(MIN, kmin < Infinity ? 32 / kmin : 0);
        var z = Math.max(floor, (H - over) / H);
        if (beside) z = Math.max(floor, Math.min(z, (limit - (sr.top + st)) / H));
        z = Math.floor(z * 1000) / 1000;
        if (z < 0.999) {
          var mb = parseFloat(getComputedStyle(s).marginBottom) || 0;
          s.style.transformOrigin = '50% 0';
          s.style.scale = String(z);
          s.style.marginBottom = (mb - H * (1 - z)) + 'px';
        }
      }
      Q.root.setAttribute('data-fit', s.style.scale || '1');
    } finally { busy = false; }
  }
  function soon() { clearTimeout(T); T = setTimeout(fit, 60); }
  function start() {
    Q = pick();
    if (!Q) return;
    fit();
    window.addEventListener('resize', soon);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', soon);
    if (window.ResizeObserver) { var ro = new ResizeObserver(soon); ro.observe(Q.cta); ro.observe(Q.form); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon);
    setTimeout(soon, 400); setTimeout(soon, 1500);
    window.ConfettiFit = { now: fit };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
