/* creators.html: the application form. One POST to the inbox on play.confetti.trade; nothing else leaves the page. */
(function () {
  'use strict';
  var API = 'https://play.confetti.trade/apply';
  var $ = function (id) { return document.getElementById(id); };
  var form = $('krForm'), say = $('krSay'), send = $('krSend'), done = $('krDone');
  if (!form) return;

  function tell(text, bad) { say.textContent = text || ''; say.classList.toggle('is-bad', !!bad); }
  function mark(id, bad) { var f = $(id) && $(id).closest('.kr-field'); if (f) f.classList.toggle('is-bad', !!bad); }
  function handle(v) {
    return String(v || '').trim().replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0];
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    ['krX', 'krPump', 'krWallet'].forEach(function (id) { mark(id, false); });
    var x = handle($('krX').value), pump = $('krPump').value.trim(), wallet = $('krWallet').value.trim();
    if (pump && !/^https?:\/\//i.test(pump)) pump = 'https://' + pump.replace(/^\/+/, '');
    pump = pump.replace(/^http:\/\//i, 'https://');
    if (!/^[A-Za-z0-9_]{1,15}$/.test(x)) { mark('krX', true); tell('Enter your X handle, like @name.', true); $('krX').focus(); return; }
    if (pump && !/^https:\/\/(www\.)?pump\.fun\/\S+$/i.test(pump)) { mark('krPump', true); tell('The pump.fun link should look like https://pump.fun/profile/yourname. Or leave it empty.', true); $('krPump').focus(); return; }
    if (wallet && !/^0x[0-9a-fA-F]{40}$/.test(wallet)) { mark('krWallet', true); tell('The wallet should be a 0x address. Or leave it empty and send it later.', true); $('krWallet').focus(); return; }
    var body = { x: x, pump: pump, wallet: wallet, followers: $('krFollowers').value, rate: $('krRate').value, make: $('krMake').value, other: $('krOther').value, site: $('krSite').value };
    send.disabled = true; send.textContent = 'Sending'; tell('');
    fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }).then(function (j) { return { status: r.status, j: j }; }); })
      .then(function (res) {
        if (res.j && res.j.ok) { form.hidden = true; done.hidden = false; done.scrollIntoView({ block: 'center' }); return; }
        throw new Error((res.j && res.j.why) || 'That did not go through. Try again in a minute.');
      })
      .catch(function (e) {
        var m = e && e.message && !/Failed to fetch|NetworkError|Load failed/i.test(e.message) ? e.message : 'Could not reach us. Check your connection and press Send again. Nothing was lost.';
        tell(m, true); send.disabled = false; send.textContent = 'Send application';
      });
  });
})();
