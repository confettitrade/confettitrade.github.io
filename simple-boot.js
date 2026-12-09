/* confetti_ — simple-boot.js
   Decides, before the first paint, whether this screen opens in Simple (simple.js / simple.css) or in Pro, so the
   page never shows one and then jumps to the other. It only sets <html data-mode="simple"> (and with it the browser
   bar's colour, since Simple is always the cream paper look), or leaves the page exactly as it was. It asks nothing
   of the network and holds nothing back: it reads the address, the saved choice and the flag simple.js cached on the
   last visit. simple.js takes over from there.
   The rule:
   - Phones (config.json ui.simplePhones): "off" never; "optin" (or absent) only with ?mode=simple or a saved choice;
     "default" phones open in Simple unless the visitor chose Pro. ?mode=simple / ?mode=pro force it and are remembered.
   - Desktop (config.json ui.simpleDesktop): same rule, separate flag and cache key. Desktop defaults to Pro. */
(function () {
  'use strict';
  var root = document.documentElement, MODE = 'confetti.trade.mode', FLAG_PH = 'confetti.trade.simpleFlag2', FLAG_DK = 'confetti.trade.simpleDesktopFlag';
  /* What a first visit gets (no flag cached yet, no choice). Phones: 'simple' since config.json's ui.simplePhones became "default".
     Desktop: 'simple' since config.json's ui.simpleDesktop became "default" (owner, 2026-11-12).
     Put it back to 'pro' on the day the phone flag goes back to "optin" or "off". */
  var FIRST_PH = 'simple', FIRST_DK = 'simple', NO_PRO = true;
  /* The address and the title as they came, before trade.js writes its coin into both: a shared trade.html#BTC opens BTC
     in Simple, and Simple's Home goes back to the page's own title. */
  window.ConfettiSimpleBoot = { hash: location.hash || '', title: document.title };
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked: the choice lasts this visit */ } }
  var phone = false, desktop = false;
  /* desktop = wider than a phone AND a mouse or trackpad; a phone on its side or a tablet is neither and stays Pro */
  try { phone = window.matchMedia('(max-width: 640px)').matches; desktop = !phone && window.matchMedia('(pointer: fine)').matches; } catch (e) { phone = false; desktop = false; }
  var param = null;
  try { param = new URLSearchParams(location.search).get('mode'); } catch (e) { param = null; }
  if (param === 'simple' || param === 'pro') set(MODE, param); else param = null;
  if (!phone && !desktop) return;
  var saved = param || get(MODE), flagKey = phone ? FLAG_PH : FLAG_DK, first = phone ? FIRST_PH : FIRST_DK;
  var flag = get(flagKey), mode;
  if (flag === 'off') mode = 'pro';
  else if (NO_PRO) mode = 'simple';   /* owner 2026-11-12: "no more pro", "for now": every phone and desktop opens in Simple; flag "off" is still the way back */
  else if (saved === 'simple' || saved === 'pro') mode = saved;
  else mode = flag === 'default' || (flag == null && first === 'simple') ? 'simple' : 'pro';
  if (mode !== 'simple') return;
  root.setAttribute('data-mode', 'simple');
  /* Simple's one look is the cream paper (simple.css sets it under data-mode="simple"); the browser bar goes with it */
  var bar = document.querySelector('meta[name="theme-color"]');
  if (bar) bar.setAttribute('content', '#f4ecd8');
})();

/* (cf_TRADE_FIT) The browser's own bars (the owner, 2026-11-21: a phone screenshot of the trade screen in an app's own browser,
   with two empty bands drawn over in red, one under the browser's address bar and one under the Up / Down keys).
   simple.css pads Simple's top bar by the safe-area inset at the top and its Up / Down bar by the one at the bottom, so the page
   clears an iPhone's notch and home bar, and an Android phone's status and navigation bars, wherever it is drawn under them.
   Some in-app browsers (an Android WebView in an app with its own address bar and its own bottom bar) report the phone's status
   and navigation bars as the page's insets although their own bars already keep the page clear of both. Measured on his
   phone: 37 px at the top and 48 px at the bottom, given to a page 586 px tall on an 800 px screen, so the page drew both again
   as empty bands, 37 px over its top bar and 48 px under its Up / Down keys.
   A page is under both of those bars only when it is as tall as the screen. So when both insets are reported and the page is
   shorter than the screen by both of them and two bars of 44 px of the browser's own (a page that touches neither of the
   phone's bars), they are not the page's: <html class="sm-bars-own">, and simple.css pads by 0 there. Every other case keeps
   them: a full-screen web app or a home-screen app (as tall as the screen; still so with its keyboard open, once seen full at
   this width), an iPhone in Safari (no inset at the top), Chrome drawing under the navigation bar (no inset at the top).
   Looked at again whenever the insets change (a probe padded by them, watched before the next paint) or the window does. */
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
    /* the screen along the page's height (an iPhone gives its upright size whichever way it is held); upright from the screen's
       own orientation, not the page's shape (a keyboard can leave a page wider than tall on an upright phone) */
    var o = screen.orientation && screen.orientation.type || '', up = o ? o.indexOf('portrait') === 0 : typeof window.orientation === 'number' ? window.orientation % 180 === 0 : vh >= vw;
    var sh = up ? Math.max(s1, s2) : Math.min(s1, s2), key = (up ? 'p' : 'l') + vw;
    if (vh > 0 && vh >= sh - 2) full[key] = 1;
    var own = t > 0 && b > 0 && vh > 0 && !full[key] && sh - vh >= t + b + 88;
    if (root.classList.contains('sm-bars-own') !== own) root.classList.toggle('sm-bars-own', own);
  }
  check();
  try { new ResizeObserver(check).observe(p, { box: 'border-box' }); } catch (e) { /* the window's own changes, below */ }
  window.addEventListener('resize', check);
})();
