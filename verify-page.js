/* confetti_ — verify-page.js: verify.html's form (was an inline script; moved so the page's policy needs no 'unsafe-inline'). */
(function () {
  var out = document.getElementById('out'), inp = document.getElementById('tx'), ex = null;
  var cfgP = fetch('config.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (c) { ex = c && c.contracts && c.contracts.exchange; }, function () {});
  function run(tx) {
    tx = String(tx || '').trim();
    if (!/^0x[0-9a-fA-F]{64}$/.test(tx)) { out.textContent = ''; var p = document.createElement('p'); p.className = 'cv-verdict is-wait'; p.textContent = 'That is not a transaction: it starts with 0x and has 64 letters and digits after it.'; out.appendChild(p); return; }
    out.textContent = ''; var w = document.createElement('p'); w.className = 'cv-verdict is-wait'; w.textContent = 'Checking this trade with Blockfront and a second node…'; out.appendChild(w);
    var sym = new URLSearchParams(location.search).get('sym') || '';
    cfgP.then(function () { return window.ConfettiVerify.check(tx, { exchange: ex, sym: sym }); })
      .then(function (res) { window.ConfettiVerify.render(out, res); }, function (e) { w.textContent = 'The check could not run: ' + (e && e.message ? e.message : 'no answer') + '.'; });
    try { var u = new URL(location.href); u.searchParams.set('tx', tx); history.replaceState(null, '', u); } catch (e) {}
  }
  document.getElementById('f').addEventListener('submit', function (e) { e.preventDefault(); run(inp.value); });
  var q = new URLSearchParams(location.search).get('tx');
  if (q) { inp.value = q; run(q); }
})();
