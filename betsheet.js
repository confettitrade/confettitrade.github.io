/* confetti games: the Place bet key (the owner, 2026-12-01: "make it so on plink and any game where the bet settings dont
   fit on the screen there is a button that they click that says "place bet" that brings up the bet settings").
   Where a game's bet settings do not fit on the screen with the game, they move into a sheet that rises from the
   bottom, and the bar's key reads Place bet: it opens the sheet, and the sheet's own key is the game's key (the same
   words, the same press). Plinko on a phone always has the sheet: its board takes the screen. Where everything fits,
   nothing changes. While a game is being played (cash out, stop, hit or stand, a key that is busy) or the table asks for
   something first (connect a wallet, a table that is closed), the bar shows the game's own key, as always.
   Fit is measured on the page as it is, on the visible screen, again on a turn or a resize; never while a box has the
   keyboard. Roulette sizes its table itself and keeps its chips in the bar: it is not touched. Plain script. */
(function () {
  'use strict';
  var SETS = [
    { root: '.gm-root', form: '.gm-table .gm-form', cta: '.gm-cta', go: '.gm-go' },
    { root: '.cr-root', form: '.cr-table .cr-form', cta: '.cr-cta', go: '.cr-go' },
    { root: '.fl-root', form: '.fl-form', cta: '.fl-cta', go: '.fl-go' }
  ];
  var BET = 'button, input, select, [role="button"], [role="switch"]';
  /* the game's key while a game is under way, or while the table asks for something first: it stays in the bar */
  var OWN = /^(cash|stop|cancel|hit|stand|double|split|surrender|insurance|call|fold|check|raise|take|waiting|starting|dropping|rolling|spinning|dealing|drawing|pulling|flipping|reconnecting|one moment|connect|approve|allow|turn on|sign|switch|set up|this table|you cashed|not this time|sending|confirm)/i;
  var Q = null, on = false, open = false, T = 0, lastW = 0, lastH = 0, place = null, sheet, veil, body, foot, proxy, openKey, mo, self = false, pushed = false;

  function vh() { return window.visualViewport ? window.visualViewport.height : window.innerHeight; }
  function typing() { var a = document.activeElement; return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && a.type !== 'range' && a.type !== 'checkbox'; }
  function shown(n) {
    if (n.closest('[hidden]')) return false;
    var r = n.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false;
    var cs = getComputedStyle(n); return cs.visibility !== 'hidden' && cs.display !== 'none';
  }
  function scroller() {
    var l = [Q.root.querySelector('.gm-main, .cr-main, .fl-main'), Q.form.closest('.gm-table, .cr-table')];
    for (var i = 0; i < l.length; i++) if (l[i] && l[i].scrollHeight > l[i].clientHeight + 1) { var o = getComputedStyle(l[i]).overflowY; if (o === 'auto' || o === 'scroll') return l[i]; }
    return null;
  }
  /* does every bet setting end over the bar (or over the screen's bottom), as the page lies at its top? */
  function fits() {
    var sc = scroller(), st = sc ? sc.scrollTop : 0, cr = Q.cta.getBoundingClientRect(), h = vh();
    var limit = (cr.top < h - 1 && !Q.form.contains(Q.cta) ? cr.top : h) - 4, low = -Infinity, list = Q.form.querySelectorAll(BET);
    for (var i = 0; i < list.length; i++) if (shown(list[i])) low = Math.max(low, list[i].getBoundingClientRect().bottom + st);
    if (low === -Infinity) return true;
    /* (a form laid beside the game, on a wide screen, scrolls on its own: there it fits) */
    return low <= limit;
  }
  function plinkoPhone() { return Q.root.classList.contains('pl-root') && window.innerWidth < 768; }

  function build() {
    veil = document.createElement('div'); veil.className = 'bs-veil'; veil.hidden = true;
    sheet = document.createElement('div'); sheet.className = 'bs-sheet'; sheet.hidden = true;
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', 'Your bet');
    sheet.innerHTML = '<div class="bs-grab" aria-hidden="true"><i></i></div>' +
      '<div class="bs-head"><h2 class="sm-label">Your bet</h2><button type="button" class="sm-chip bs-close"><span>Close</span></button></div>' +
      '<div class="bs-body"></div><div class="bs-foot"><button type="button" class="sm-btn is-primary bs-go">Place bet</button></div>';
    body = sheet.querySelector('.bs-body'); foot = sheet.querySelector('.bs-foot'); proxy = sheet.querySelector('.bs-go');
    Q.root.appendChild(veil); Q.root.appendChild(sheet);
    openKey = document.createElement('button'); openKey.type = 'button';
    openKey.className = 'sm-btn is-primary bs-open ' + (Q.go.classList.contains('gm-go') ? 'gm-go' : '');
    openKey.textContent = 'Place bet';
    Q.go.parentNode.insertBefore(openKey, Q.go);
    Q.go.setAttribute('data-bs-go', '');
    openKey.addEventListener('click', function () { show(true); });
    veil.addEventListener('click', function () { show(false); });
    sheet.querySelector('.bs-close').addEventListener('click', function () { show(false); });
    proxy.addEventListener('click', function () {
      if (proxy.disabled) return;
      Q.go.click();
      setTimeout(function () { show(false); }, 0);
    });
    document.addEventListener('keydown', function (e) { if (open && e.key === 'Escape') { e.preventDefault(); show(false); } });
    window.addEventListener('popstate', function () { if (open) { pushed = false; show(false); } });
    /* (a pull down on the sheet's top closes it) */
    var y0 = null, grab = sheet.querySelector('.bs-grab'), head = sheet.querySelector('.bs-head');
    [grab, head].forEach(function (n) {
      n.addEventListener('touchstart', function (e) { y0 = e.touches[0].clientY; }, { passive: true });
      n.addEventListener('touchmove', function (e) { if (y0 == null) return; var d = e.touches[0].clientY - y0; sheet.style.transform = d > 0 ? 'translateY(' + d + 'px)' : ''; }, { passive: true });
      n.addEventListener('touchend', function (e) { var d = y0 == null ? 0 : e.changedTouches[0].clientY - y0; y0 = null; sheet.style.transform = ''; if (d > 70) show(false); });
    });
    mo = new MutationObserver(mirror);
    mo.observe(Q.go, { attributes: true, childList: true, characterData: true, subtree: true });
    mirror();
  }
  /* the bar: Place bet while the game waits for a bet; the game's own key while it is being played or asks first */
  function mirror() {
    if (!proxy) return;
    var t = (Q.go.textContent || '').replace(/\s+/g, ' ').trim(), busy = Q.go.getAttribute('aria-busy') === 'true' || Q.go.classList.contains('is-busy');
    var own = busy || OWN.test(t.replace(/^\[\s*/, ''));
    Q.root.classList.toggle('bs-idle', !own);
    proxy.textContent = t || 'Place bet';
    proxy.disabled = Q.go.disabled || busy;
    proxy.className = 'sm-btn bs-go ' + (Q.go.classList.contains('is-ghost') ? 'is-ghost' : 'is-primary') + (busy ? ' is-busy' : '') + (t.length > 22 ? ' is-long' : '');
    if (open && own && !Q.go.disabled && !busy) show(false);       /* (the game began, or asks for something: the sheet makes way) */
  }
  function show(v) {
    if (!sheet || v === open || (v && !on)) return;
    open = v;
    Q.root.classList.toggle('bs-shown', v);
    sheet.hidden = !v; veil.hidden = !v;
    if (v) {
      sizeSheet();
      if (!pushed) { try { history.pushState({ bs: 1 }, ''); pushed = true; } catch (e) {} }
      var f = sheet.querySelector('.bs-close'); if (f) f.focus({ preventScroll: true });
    } else {
      if (pushed) { pushed = false; try { history.back(); } catch (e) {} }
      if (typing() && sheet.contains(document.activeElement)) document.activeElement.blur();
      if (openKey && on) openKey.focus({ preventScroll: true });
    }
    nudge();
  }
  function sizeSheet() { if (sheet) sheet.style.setProperty('--bs-vh', Math.round(vh()) + 'px'); }
  /* tell the page its room changed (the board and the picture size themselves on a resize) */
  function nudge() { self = true; try { window.dispatchEvent(new Event('resize')); } catch (e) {} self = false; if (window.ConfettiFit) window.ConfettiFit.now(); }

  function into() {
    if (on) return;
    place = document.createComment('bet settings');
    Q.form.parentNode.insertBefore(place, Q.form);
    body.appendChild(Q.form);
    on = true; Q.root.classList.add('bs-on');
    mirror(); nudge();
  }
  function back() {
    if (!on) return;
    show(false);
    place.parentNode.insertBefore(Q.form, place); place.parentNode.removeChild(place); place = null;
    on = false; Q.root.classList.remove('bs-on', 'bs-idle');
    nudge();
  }
  /* decide: on a phone plinko always; else the page as it is, without the sheet, measured once it has laid itself out */
  function decide() {
    if (!Q || typing() || open) return;
    var w = window.innerWidth, h = Math.round(vh());
    if (on && w === lastW && h <= lastH + 40) { sizeSheet(); return; }
    lastW = w; lastH = h;
    if (plinkoPhone()) { into(); return; }
    var was = on;
    if (was) back();
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      if (window.ConfettiFit) window.ConfettiFit.now();
      if (!fits()) into();
    }); });
  }
  function soon() { if (self) return; clearTimeout(T); T = setTimeout(decide, 180); }
  function start() {
    for (var i = 0; i < SETS.length && !Q; i++) {
      var s = SETS[i], root = document.querySelector(s.root);
      if (!root || root.classList.contains('rl-root')) continue;
      var q = { root: root, form: root.querySelector(s.form), cta: root.querySelector(s.cta) };
      q.go = q.cta && (q.cta.querySelector('[id$="Go"]') || q.cta.querySelector(s.go));      /* (the game's own key: mines also has its Pick for me in the bar) */
      if (q.form && q.cta && q.go) Q = q;
    }
    if (!Q) return;
    build();
    decide();
    window.addEventListener('resize', soon);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { if (open) sizeSheet(); soon(); });
    window.addEventListener('orientationchange', soon);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { lastW = 0; soon(); });
    setTimeout(function () { if (!on) { lastW = 0; soon(); } }, 700);
    setTimeout(function () { if (!on) { lastW = 0; soon(); } }, 1800);
    window.ConfettiBetSheet = { open: function () { show(true); }, close: function () { show(false); }, state: function () { return { on: on, open: open }; } };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
