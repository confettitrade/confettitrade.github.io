/* confetti_ — crash_vectors.js: crash_vectors.html's checks (was an inline script; moved so the page's policy needs no 'unsafe-inline'). */
(function () {
  'use strict';
  var M = window.ConfettiCrashMath, out = document.getElementById('cvOut'), pass = 0, fail = 0, list = null;
  function read(id) { try { return JSON.parse(document.getElementById(id).textContent); } catch (e) { return null; } }
  function section(title) { var h = document.createElement('h2'); h.textContent = title; out.appendChild(h); list = document.createElement('ul'); list.className = 'cv-rows'; out.appendChild(list); }
  function same(a, b) { return String(a).toLowerCase() === String(b).toLowerCase(); }
  function row(ok, text) {
    var li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span');
    b.textContent = ok ? 'PASS' : 'FAIL'; s.textContent = text; li.appendChild(b); li.appendChild(s); if (!ok) li.className = 'is-fail';
    list.appendChild(li); if (ok) pass++; else fail++;
  }
  function x(v) { return (Number(v) / 100).toFixed(2) + 'x'; }
  function sh(hx) { return String(hx).slice(0, 10) + '…' + String(hx).slice(-6); }
  var K = read('cvKit'), O = read('cvOwn');
  if (K) {
    section('The contract\'s and the round server\'s vectors (ops/crash/vectors.json): crash points');
    (K.crash || []).forEach(function (r, i) { var got = M.crashX100(r.seed, r.salt, r.edgeBps); row(same(got, r.crashX100), 'crash ' + (i + 1) + '  seed ' + sh(r.seed) + '  salt ' + sh(r.salt) + '  edge ' + (r.edgeBps / 100) + '%  ->  ' + x(got) + (same(got, r.crashX100) ? '' : '  (wanted ' + x(r.crashX100) + ')')); });
    section('Their vectors: what a bet is paid');
    (K.bets || []).forEach(function (r, i) {
      var cap = M.capX100(r.stake, r.maxWin), prof = M.maxProfit(r.stake, r.autoX100, r.maxWin), pm = M.payMult(r.manualX100, r.autoX100, cap, r.crashX100), pay = pm ? M.payout(r.stake, pm, r.maxWin) : 0n;
      var ok = same(cap, r.capX100) && same(prof, r.maxProfit) && same(pm, r.payMult) && same(pay, r.payout);
      row(ok, 'bet ' + (i + 1) + '  $' + (Number(r.stake) / 1e6) + '  auto ' + (r.autoX100 ? x(r.autoX100) : 'none') + '  by hand ' + (r.manualX100 ? x(r.manualX100) : 'none') + '  crash ' + x(r.crashX100) + '  ->  cap ' + x(cap) + ', set aside $' + (Number(prof) / 1e6) + ', paid at ' + (pm ? x(pm) : 'nothing') + ': $' + (Number(pay) / 1e6) + (ok ? '' : '  (wanted cap ' + r.capX100 + ', aside ' + r.maxProfit + ', mult ' + r.payMult + ', pay ' + r.payout + ')'));
    });
    if (K.chain) {
      section('Their vectors: the chain');
      var prev = K.chain.first;
      (K.chain.links || []).forEach(function (l, i) { var got = M.keccakHex(prev); row(same(got, l) && M.chainOk(prev, l, 1), 'link ' + (i + 1) + '  keccak256(' + sh(prev) + ')  ->  ' + sh(got)); prev = l; });
      if (K.chain.links && K.chain.links.length) row(M.chainOk(K.chain.first, K.chain.links[K.chain.links.length - 1], K.chain.links.length), 'the first number, hashed ' + K.chain.links.length + ' times, is the last link');
    }
    if (K.eip712) {
      section('Their vectors: the messages a session key signs (EIP-712)');
      var e = K.eip712, dom = M.domainSeparator(e.chainId, e.contract);
      row(same(dom, e.domainSeparator), 'domain  ConfettiCrash / 1 / chain ' + e.chainId + '  ->  ' + sh(dom));
      row(same(M.betDigest(dom, e.bet), e.betDigest), 'bet      round ' + e.bet.round + ', $' + (Number(e.bet.stake) / 1e6) + ', auto ' + x(e.bet.autoX100) + '  ->  ' + sh(M.betDigest(dom, e.bet)));
      row(same(M.cashOutDigest(dom, e.cashOut), e.cashOutDigest), 'cash-out round ' + e.cashOut.round + ' at ' + x(e.cashOut.multX100) + '  ->  ' + sh(M.cashOutDigest(dom, e.cashOut)));
      if (e.cancelBet) row(same(M.cancelBetDigest(dom, e.cancelBet), e.cancelBetDigest), 'cancel   round ' + e.cancelBet.round + '  ->  ' + sh(M.cancelBetDigest(dom, e.cancelBet)));
    }
  }
  if (O) {
    section('A second set, worked from the spec with another keccak: the hash itself');
    (O.keccak || []).forEach(function (r, i) { var got = M.keccakHex(r['in']); row(same(got, r.out), 'keccak256 of ' + ((r['in'].length - 2) / 2) + ' bytes  ->  ' + sh(got)); });
    section('Second set: crash points, with the hash and its first 52 bits');
    (O.rounds || []).forEach(function (r, i) { var hh = M.roundHash(r.seed, r.salt), rr = M.r52(hh), got = M.crashFromR(rr, r.edgeBps); row(same(hh, r.hash) && same(rr, r.r) && same(got, r.crashX100), 'crash ' + (i + 1) + '  seed ' + sh(r.seed) + '  edge ' + (r.edgeBps / 100) + '%  r ' + rr + '  ->  ' + x(got)); });
    section('Second set: the ends of the range');
    (O.byR || []).forEach(function (r) { var got = M.crashFromR(BigInt(r.r), r.edgeBps); row(same(got, r.crashX100), 'r = ' + r.r + '  edge ' + (r.edgeBps / 100) + '%  ->  ' + x(got)); });
    section('Second set: the curve, m(t) = e^(0.00006 t)');
    (O.curve || []).forEach(function (r) { var got = M.x100At(r.ms); row(same(got, r.x100), (r.ms / 1000).toFixed(3) + ' s of flight  ->  ' + x(got)); });
    (O.times || []).forEach(function (r) { var got = M.msFor(r.x100); row(same(got, r.ms), x(r.x100) + ' is first on show at ' + got + ' ms'); });
    if (O.chain) { section('Second set: a chain revealed backwards'); var p = O.chain.terminal; O.chain.reveals.forEach(function (s, i) { row(M.chainOk(s, p, 1), 'round ' + (i + 1) + '  ' + sh(s) + '  hashes to the one before it'); p = s; }); row(!M.chainOk(O.chain.reveals[2], O.chain.terminal, 1), 'a number from the wrong place in the chain is refused'); }
  }
  var sum = document.getElementById('cvSum');
  sum.textContent = fail ? fail + ' of ' + (pass + fail) + ' rows FAIL' : 'All ' + pass + ' rows PASS' + (K ? '' : ' (own vectors only: the kit\'s file is not here yet)');
  if (fail) sum.className = 'cv-sum is-bad';
  document.title = (fail ? 'FAIL ' + fail : 'PASS ' + pass) + ' · crash vectors';
})();
