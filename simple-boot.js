(function () {
  'use strict';
  var root = document.documentElement, MODE = 'confetti.trade.mode', FLAG_PH = 'confetti.trade.simpleFlag2', FLAG_DK = 'confetti.trade.simpleDesktopFlag';
  var FIRST_PH = 'simple', FIRST_DK = 'simple', NO_PRO = true;
  window.ConfettiSimpleBoot = { hash: location.hash || '', title: document.title };
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  var phone = false, desktop = false;
  try { phone = window.matchMedia('(max-width: 640px)').matches; desktop = !phone && window.matchMedia('(pointer: fine)').matches; } catch (e) { phone = false; desktop = false; }
  var param = null;
  try { param = new URLSearchParams(location.search).get('mode'); } catch (e) { param = null; }
  if (param === 'simple' || param === 'pro') set(MODE, param); else param = null;
  if (!phone && !desktop) return;
  var saved = param || get(MODE), flagKey = phone ? FLAG_PH : FLAG_DK, first = phone ? FIRST_PH : FIRST_DK;
  var flag = get(flagKey), mode;
  if (flag === 'off') mode = 'pro';
  else if (NO_PRO) mode = 'simple';
  else if (saved === 'simple' || saved === 'pro') mode = saved;
  else mode = flag === 'default' || (flag == null && first === 'simple') ? 'simple' : 'pro';
  if (mode !== 'simple') return;
  root.setAttribute('data-mode', 'simple');
  var bar = document.querySelector('meta[name="theme-color"]');
  if (bar) bar.setAttribute('content', '#f4ecd8');
})();

(function () {
  var root = document.documentElement, p, full = {};
  try {
    p = document.createElement('div');
    p.setAttribute('aria-hidden', 'true');
    p.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none;' +
      'padding:env(safe-area-inset-top, 0px) 0 env(safe-area-inset-bottom, 0px)';
    root.appendChild(p);
  } catch (e) { return; }
  function check() {
    var cs = getComputedStyle(p), t = parseFloat(cs.paddingTop) || 0, b = parseFloat(cs.paddingBottom) || 0;
    var vw = window.innerWidth, vh = window.innerHeight, s1 = screen.width || 0, s2 = screen.height || 0;
    var o = screen.orientation && screen.orientation.type || '', up = o ? o.indexOf('portrait') === 0 : typeof window.orientation === 'number' ? window.orientation % 180 === 0 : vh >= vw;
    var sh = up ? Math.max(s1, s2) : Math.min(s1, s2), key = (up ? 'p' : 'l') + vw;
    if (vh > 0 && vh >= sh - 2) full[key] = 1;
    var own = t > 0 && b > 0 && vh > 0 && !full[key] && sh - vh >= t + b + 88;
    if (root.classList.contains('sm-bars-own') !== own) root.classList.toggle('sm-bars-own', own);
  }
  check();
  try { new ResizeObserver(check).observe(p, { box: 'border-box' }); } catch (e) { }
  window.addEventListener('resize', check);
})();
