/* confetti_ — confetti-names.js
   ONE DISPLAY NAME PER WALLET, FOR ALL OF CONFETTI: read the names of addresses, and set my own, from the names service
   (the first poker room's server: https://play.confetti.trade/poker/names). Self-contained: it needs fetch, and a
   wallet only to set a name. A page that mounts it needs `connect-src https://play.confetti.trade` in its CSP.
   Names are words to be drawn with textContent; a name is not proof of who someone is (the chain knows addresses only).
   Global: ConfettiNames.
     var names = ConfettiNames.create({ url: 'https://play.confetti.trade/poker', chainId: 999 });
     names.peek(address)            -> the name if it is known now, or ''
     names.want([address, ...])     -> asks for the ones not known (batched, cached for 5 minutes); then onChange
     names.onChange(fn)
     names.set(wallet, name, sign)  -> Promise { wallet, name } | rejects { code, message }
                                       sign(typedData) -> Promise<signature>  (eth_signTypedData_v4 by the wallet itself)
     ConfettiNames.RULE, ConfettiNames.problem(name) -> '' or a code */
(function () {
  'use strict';
  var TTL = 5 * 60 * 1000, KEY = 'confetti.names.v1';
  var RULE = '3 to 16 letters, digits or _. One a wallet; you can change it once a day.';
  var WORDS = {
    too_short: 'A name has at least 3 characters.', too_long: 'A name has at most 16 characters.', bad_characters: 'Letters, digits and _ only.',
    reserved: 'That name is reserved.', blocked: 'That name is not allowed.', taken: 'That name is taken.',
    wait: 'You can change your name once a day: try again tomorrow.', banned: 'This wallet cannot hold a name.',
    bad_signature: 'The signature is not this wallet’s.', stale: 'That took too long: try again.', replay: 'Try again.',
    too_many: 'Too many tries from here: try again later.', bad_message: 'That did not work: try again.', down: 'Names cannot be reached just now: try again later.'
  };
  function problem(n) {
    n = String(n || '');
    if (n.length < 3) return 'too_short';
    if (n.length > 16) return 'too_long';
    if (!/^[A-Za-z0-9_]+$/.test(n)) return 'bad_characters';
    return '';
  }
  function create(o) {
    var base = String(o.url || '').replace(/\/+$/, ''), chainId = Number(o.chainId), cache = {}, want = {}, timer = null, fns = [];
    try { var kept = JSON.parse(localStorage.getItem(KEY) || '{}'); Object.keys(kept).forEach(function (a) { var k = kept[a]; if (k && Date.now() - k.t < TTL && typeof k.n === 'string' && (k.n === '' || !problem(k.n))) cache[a] = { n: k.n, t: k.t }; }); } catch (e) { /* none kept */ }
    function keep() { try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch (e) { /* storage blocked */ } }
    function changed() { fns.forEach(function (f) { try { f(); } catch (e) { /* the page's own */ } }); }
    function valid(a) { return /^0x[0-9a-f]{40}$/.test(a); }
    function flush() {
      timer = null;
      var list = Object.keys(want); want = {};
      for (var i = 0; i < list.length; i += 100) (function (part) {
        fetch(base + '/names?a=' + part.join(','), { cache: 'default' }).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }).then(function (j) {
          var got = (j && j.names) || {}, now = Date.now();
          part.forEach(function (a) { var n = got[a]; cache[a] = { n: typeof n === 'string' && !problem(n) ? n : '', t: now }; });
          keep(); changed();
        }, function () { var now = Date.now(); part.forEach(function (a) { cache[a] = { n: (cache[a] && cache[a].n) || '', t: now - TTL + 30000 }; }); });
      })(list.slice(i, i + 100));
    }
    return {
      peek: function (a) { var c = cache[String(a || '').toLowerCase()]; return c ? c.n : ''; },
      want: function (addrs) {
        if (!base) return;
        (addrs || []).forEach(function (a) { a = String(a || '').toLowerCase(); if (valid(a) && !(cache[a] && Date.now() - cache[a].t < TTL)) want[a] = 1; });
        if (Object.keys(want).length && !timer) timer = setTimeout(flush, 60);
      },
      onChange: function (fn) { fns.push(fn); },
      set: function (wallet, name, sign) {
        var why = problem(name);
        if (why) return Promise.reject({ code: why, message: WORDS[why] });
        var m = { wallet: String(wallet).toLowerCase(), name: name, issuedAt: Math.floor(Date.now() / 1000) };
        var typed = {
          types: { EIP712Domain: [{ name: 'name', type: 'string' }, { name: 'version', type: 'string' }, { name: 'chainId', type: 'uint256' }],
            SetName: [{ name: 'wallet', type: 'address' }, { name: 'name', type: 'string' }, { name: 'issuedAt', type: 'uint256' }] },
          primaryType: 'SetName', domain: { name: 'confetti names', version: '1', chainId: chainId }, message: m
        };
        return Promise.resolve(sign(typed)).then(function (sig) {
          return fetch(base + '/names', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wallet: m.wallet, name: m.name, issuedAt: m.issuedAt, sig: sig }) })
            .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); }, function () { return { ok: false, j: { error: 'down' } }; });
        }).then(function (x) {
          if (!x.ok) { var c = (x.j && x.j.error) || 'bad_message'; throw { code: c, message: WORDS[c] || 'That did not work: try again.', retryAt: x.j && x.j.retryAt }; }
          cache[m.wallet] = { n: x.j.name, t: Date.now() }; keep(); changed();
          return x.j;
        });
      }
    };
  }
  window.ConfettiNames = { create: create, problem: problem, RULE: RULE, WORDS: WORDS };
})();
