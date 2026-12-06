/* confetti_ — docs-page.js: docs.html's three small scripts (were inline): keep ?ref=, the night look, the relay
   address and the fill times from config.json. Moved so the page's policy needs no 'unsafe-inline'. */
try {
  (function () {
    /* ?ref=CODE on any page: kept for the trade page, which passes the referrer on the first fill. */
    try {
      var code = new URLSearchParams(location.search).get('ref');
      if (code && /^[a-z0-9_]{3,16}$/.test(code.trim().toLowerCase())) localStorage.setItem('confetti.ref', code.trim().toLowerCase());
    } catch (e) { /* storage blocked */ }
    document.documentElement.setAttribute('data-theme', 'night');
  })();
} catch (e) { /* as when these were three scripts: one failing does not stop the next */ }

try {
  (function () {
    /* the relay address, once config.json names one */
    var el = document.getElementById('relayAddr');
    if (!el || !window.fetch) return;
    fetch('config.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (c) {
      var a = (c.pointsRelay || '').trim();
      if (!/^0x[0-9a-fA-F]{40}$/.test(a)) return;
      var link = document.createElement('a');
      link.href = (c.explorerUrl || 'https://hyperevmscan.io') + '/address/' + a + '#code';
      link.target = '_blank'; link.rel = 'noopener';
      link.textContent = a;
      el.textContent = '';
      el.appendChild(link);
    }).catch(function () { /* leave the placeholder */ });
  })();
} catch (e) { /* as when these were three scripts: one failing does not stop the next */ }

try {
  (function () {
    /* FILL TIMES PER COIN: how long a fill takes is each coin's own (its wait, set on the exchange, and a block). config.json
       restates each market's wait (fastDelay); this writes them into "Each coin's wait" and the range into the sentence
       above it. Without them the page keeps its general words: no time is typed into this page. */
    var list = document.getElementById('fillWaits'), spans = document.querySelectorAll('.js-fill-range');
    if (!window.fetch || (!list && !spans.length)) return;
    function names(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
    function secs(n) { return n + (n === 1 ? ' second' : ' seconds'); }
    fetch('config.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (c) {
      var by = {}, all = [];
      (c.markets || []).forEach(function (m) {
        var d = Math.round(Number(m.fastDelay));
        if (!m.launch || !(d >= 1 && d <= 10)) return;
        (by[d] = by[d] || []).push(m.symbol); all.push(d);
      });
      if (!all.length) return;
      var lo = Math.min.apply(null, all) + 1, hi = Math.max.apply(null, all) + 1;
      Array.prototype.forEach.call(spans, function (s) { s.textContent = 'about ' + (lo === hi ? secs(lo) : lo + ' to ' + secs(hi)); });
      if (list) list.textContent = 'From the request to the fill: ' + Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).map(function (d) { return names(by[d]) + ' about ' + secs(d + 1); }).join('; ') + '.';
    }).catch(function () { /* the general words stay */ });
  })();
} catch (e) { /* as when these were three scripts: one failing does not stop the next */ }
