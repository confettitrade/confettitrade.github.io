(function () {
  'use strict';

  var GSM = window.ConfettiGameSession, U = GSM.util;
  var h = U.h, add = U.add, btn = U.btn, txt = U.txt, usd = U.usd, usdShort = U.usdShort, lsGet = U.lsGet, lsSet = U.lsSet, reduced = U.reduced;
  var X_URL = 'https://x.com/confetti_trade', X_NAME = '@confetti_trade';
  function from6(v) { return Number(v) / 1e6; }
  function cents(n) { return Math.round(n * 100) / 100; }
  function to6(n) { return BigInt(Math.round(n * 100)) * 10000n; }
  function floor6(v6) { var v = BigInt(v6); return Number((v < 0n ? 0n : v) / 10000n) / 100; }
  function usd6(v6) {
    var v = typeof v6 === 'number' ? BigInt(Math.round(v6 * 1e6)) : BigInt(v6), neg = v < 0n;
    if (neg) v = -v;
    var f = String(v % 1000000n).padStart(6, '0');
    return (neg ? '\u2212' : '') + '$' + Number(v / 1000000n).toLocaleString('en-US') + '.' + f.slice(0, 2) + f.slice(2).replace(/0+$/, '');
  }
  var FRAC6 = 0n;
  function payDemo(GS, pay6) { var t = FRAC6 + BigInt(pay6), whole = t / 10000n; FRAC6 = t % 10000n; GS.demoMove(Number(whole) / 100); }

  function Owed(o) {
    var self = this;
    this.o = o; this.sh = null; this.rec = null; this.addr = false;
    this.key = function () { return 'confetti.' + o.game + '.owed.' + String(o.GS.me() || 'none').toLowerCase(); };
    this.all = function () { try { var a = JSON.parse(lsGet(self.key()) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  }
  function plain(rec) {
    return JSON.parse(JSON.stringify(rec, function (k, v) { return typeof v === 'bigint' ? String(v) : k === 'isNew' || k === 'node' || k === 'kept' ? undefined : v; }));
  }
  Owed.prototype.keep = function (rec) {
    if (!rec.cut) return;
    var list = this.all().filter(function (x) { return !(x.gameId === rec.gameId && x.contract === rec.contract); });
    list.unshift(plain(rec));
    if (list.length > 30) list.length = 30;
    lsSet(this.key(), JSON.stringify(list));
  };
  Owed.prototype.update = function (rec) { if (rec.cut && this.all().some(function (x) { return x.gameId === rec.gameId && x.contract === rec.contract; })) this.keep(rec); };
  Owed.prototype.restore = function (history, revive) {
    this.all().forEach(function (x) {
      if (history.some(function (r) { return r.gameId === x.gameId && r.contract === x.contract; })) return;
      var r = revive ? revive(x) : x;
      if (!r) return;
      r.isNew = false; r.kept = true;
      history.push(r);
    });
    history.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
  };
  Owed.prototype.message = function (r, withAddr) {
    var o = this.o, live = r.contract && /^0x[0-9a-fA-F]{40}$/.test(r.contract), c = r.chainCut || r.cut;
    return 'Hello confetti: ' + o.name + ' ' + o.unit + ' #' + r.gameId + (live ? ' (contract ' + r.contract + ')' : ' of the demo (pretend money)') + ' was cut by the table limit. The table paid ' + usdShort(c.paid) + ' of profit; confetti owes me ' + usdShort(c.owed) + ' more.'
      + (withAddr && o.GS.me() && !o.GS.S.demo ? ' My wallet: ' + o.GS.me() + '.' : '');
  };
  Owed.prototype.open = function (rec, copyNow) {
    var self = this;
    this.sh = this.sh || this.o.GS.sheet('Owed');
    this.rec = rec; this.addr = false;
    this.fill(copyNow ? 'copying' : '');
    this.sh.open();
    if (copyNow) copyText(this.message(rec, false)).then(function (ok) { self.fill(ok ? 'copied' : 'nocopy'); });
  };
  Owed.prototype.fill = function (state) {
    var self = this, sh = this.sh, r = this.rec, o = this.o, GS = o.GS, c = r.cut, msg = this.message(r, this.addr);
    txt(sh.title, 'confetti owes you ' + usdShort(c.owed)); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', [(r.what ? r.what + ', ' + o.unit : o.Unit) + ' #' + r.gameId + '. The rules pay ', h('b', null, usdShort(c.rule)), ' of profit. This table pays up to ',
      h('b', null, usdShort(c.cap)), ' on one ' + o.unit + ' and paid that to your wallet; the other ', h('b', null, usdShort(c.owed)), ' is owed to you, and confetti pays it directly.']));
    var box = h('div', 'gm-fairbox g4-msg');
    add(box, h('div', 'gm-fairrow', [h('span', null, 'Your message to ' + X_NAME), h('code', 'g4-msgtext', msg)]));
    add(sh.body, box);
    var addrKey = btn('sm-link g4-addr', this.addr ? 'Leave my wallet address out' : 'Add my wallet address', function () { self.addr = !self.addr; self.fill(''); });
    if (GS.me() && !GS.S.demo) add(sh.body, h('p', 'sm-fine g4-addrrow', [addrKey, h('i', null, this.addr ? ' It is in the message now.' : ' It is not in the message unless you add it.')]));
    add(sh.body, h('p', 'sm-fine', (GS.S.demo ? 'In the demo nothing is on a chain; at the real table the contract keeps this record for good (Fair? shows it).' : 'The chain keeps the record for good: the contract wrote ' + usdShort(c.owed) + ' owed for ' + o.unit + ' #' + r.gameId + ' (Fair? shows it).')
      + ' This page cannot see when confetti pays it, so the ' + o.unit + ' stays marked “owed by hand” in your last ' + o.units + '.'));
    var go = btn('sm-btn is-primary', state === 'copied' ? 'Copied' : state === 'copying' ? 'Copying…' : 'Copy the message', function () {
      copyText(self.message(r, self.addr)).then(function (ok) { self.fill(ok ? 'copied' : 'nocopy'); });
    });
    var x = h('a', 'sm-btn g4-x', 'Open ' + X_NAME + ' on X'); x.href = X_URL; x.target = '_blank'; x.rel = 'noopener';
    var said = h('p', 'sm-say gs-setsay' + (state === 'nocopy' ? ' is-bad' : ''), state === 'copied' ? 'Copied. Paste it in a message to ' + X_NAME + '.' : state === 'nocopy' ? 'This browser would not copy: press and hold the message to copy it.' : '');
    add(sh.foot, [said, go, x]);
  };
  function cutOf(c, cap6) { return c && c.cut ? { rule: from6(c.ruleProfit), paid: from6(c.paidProfit), owed: from6(c.shortfall), cap: from6(cap6) } : null; }
  function owedWords(o, what, gameId, cut, net) {
    var owed = usdShort(cut.owed), paid = usdShort(cut.paid), w = what ? what + '. ' : '';
    return {
      say: w + 'The table paid ' + paid + '. confetti owes you ' + owed + ' more: message ' + X_NAME + ' with ' + o.unit + ' #' + gameId + '.',
      short: w + 'The table paid ' + paid + '; confetti owes you ' + owed + ' more: message ' + X_NAME + '.',
      line: (what ? what + ': ' : '') + 'confetti owes you ' + owed + ' more (' + o.unit + ' #' + gameId + ').',
      key: 'You win ' + usdShort(cents(net + cut.owed))
    };
  }
  function money2(v) { return '$' + (Math.floor(v * 100 + 1e-6) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function emptied(GS, P, o, m) {
    if (!m || m.emptied !== true) return false;
    GS.S.paused = true; document.documentElement.classList.add('gm-closed');
    var R = P && P.res;
    if (R && String(R.gameId) === String(m.gameId) && R.words && !R.words.closed) { var w = owedBig(o, R.words.small || '', m.gameId, R.pay, null, R.net); w.small = R.words.small; R.words = w; }
    return true;
  }
  function capSaid(GS, P, o, m) {
    if (!m || m.cut !== true || !(o && typeof o.capped === 'function' && o.capped())) return false;
    var R = P && P.res;
    if (R && String(R.gameId) === String(m.gameId) && R.words && !R.words.capCut) {
      var pay = m.payout != null ? Number(m.payout) / 1e6 : R.pay, net = Math.floor((pay - (R.usd || 0)) * 100 + 1e-6) / 100;
      var w = owedBig(o, R.words.small || '', m.gameId, pay, null, net); w.small = R.words.small; R.words = w; R.pay = pay; R.net = net;
    }
    return true;
  }
  function owedBig(o, what, gameId, pay, cut, net) {
    void gameId; void cut;
    var stc = o && o.GS && o.GS.S && o.GS.S.status;
    if ((stc && stc.cappedWin) || (o && typeof o.capped === 'function' && o.capped())) {
      var paid = money2(pay), most = money2(net), w0 = what ? what + '. ' : '';
      return { say: w0 + 'Paid ' + paid + ' (the ' + most + ' most a win pays right now).', short: 'Paid ' + paid + ' (the ' + most + ' most a win pays right now).',
        line: (what ? what + ': ' : '') + 'paid ' + paid + ' (the ' + most + ' most a win pays right now).', key: 'You win ' + usdShort(net), net: net, small: what || '', owed: 0, closed: false, capCut: true };
    }
    var w = what ? what + '. ' : '', a = money2(net);
    return { say: w + 'You win ' + a + ': everything in the house. This table is closed.', short: 'You win ' + a + '. This table is closed.',
      line: (what ? what + ': ' : '') + 'won ' + a + ', everything in the house; the table closed.', key: 'You win ' + usdShort(net), net: net, small: what || '', owed: 0, closed: true };
  }
  function wasCut(R) { return !!(R && R.words && (R.words.capCut || R.words.closed)); }
  function paidShares(list, net) {
    var tot = 0, out = {}, n = Math.max(0, Math.round(net * 100)), given = 0, top = null;
    list.forEach(function (x) { if (x.w > 0) { tot += x.w; if (!top || x.w > top.w) top = x; } });
    list.forEach(function (x) { var v = tot > 0 && x.w > 0 ? Math.floor(n * x.w / tot) : 0; out[x.k] = v; given += v; });
    if (top) out[top.k] += n - given;
    return out;
  }
  function capped6(v6, cap6) { return cap6 != null && v6 > cap6 ? cap6 : v6; }
  function sayLines(node) {
    var r = document.createRange(), tops = {}, q, i;
    r.selectNodeContents(node); q = r.getClientRects();
    for (i = 0; i < q.length; i++) if (q[i].width > 0.5) tops[Math.round(q[i].top / 4)] = 1;
    return Object.keys(tops).length;
  }
  var SAY_STEPS = ['14px', '13px', '12px', '11px'];
  function fitCapLine(node, R) {
    if (!node) return;
    var res = wasCut(R) && !node.hidden && !!R.words.short && node.textContent === R.words.say;
    var lim = !res && !node.hidden && node.classList.contains('is-cap') && !!node.textContent;
    if (!res && !lim) { if (node.style.fontSize) node.style.fontSize = ''; return; }
    var key = node.textContent + '|' + window.innerWidth + '|' + node.clientWidth, c = node._capFit, short = false, size = '', i;
    node.style.fontSize = '';
    if (c && c.key === key) { short = c.short; size = c.size; }
    else {
      if (res && sayLines(node) > 2) { short = true; node.textContent = R.words.short; }
      for (i = 0; i < SAY_STEPS.length && sayLines(node) > 2; i++) { size = SAY_STEPS[i]; node.style.fontSize = size; }
      node._capFit = { key: key, short: short, size: size };
    }
    if (short && node.textContent !== R.words.short) node.textContent = R.words.short;
    node.style.fontSize = size;
  }
  function capRule(lead, st, stakeWord) {
    var now = st && st.owedAbove != null ? money2(from6(st.owedAbove)) : null, top = st && st.winCap != null && st.winCap > 0n ? usdShort(from6(st.winCap)) : null;
    var share = st && st.shareBps ? (st.shareBps === 2500 ? 'a quarter' : st.shareBps === 5000 ? 'half' : (st.shareBps / 100) + '%') : null;
    return (lead ? lead + ' ' : '') + 'A win’s profit is paid up to the most a win pays at that moment' + (now ? ': ' + now + ' right now' : '')
      + (top && share ? ' (' + top + ', or ' + share + ' of what the house holds when that is less)' : '') + '. A bigger win is paid that much on top of your ' + (stakeWord || 'stake') + ': that is its whole payout. The table stays open.';
  }

  function owedAboveNodes(oa6, more, capped) {
    if (!capped) return ['A win this big pays everything in the house and closes this table.'];
    var x = U.floorCents(from6(oa6)), out = ['Wins are paid up to ', h('b', null, usdShort(x)), ' right now.'];
    if (more && more.win6 != null) out.push(' This bet could win ', h('b', null, money2(from6(more.win6))), ': it would pay ', h('b', null, money2(x)), '.');
    else if (more && more.word) out.push(' A bigger ' + more.word + ' pays ', h('b', null, money2(x)), '.');
    return out;
  }
  function capNodes(o, cap6, what) {
    return ['This table pays up to ', h('b', null, usdShort(from6(cap6))), ' on one ' + o.unit + '. A bigger win' + (what ? ' ' + what : '') + ' is paid by confetti directly.'];
  }
  function capText(o, cap6, what) { return 'This table pays up to ' + usdShort(from6(cap6)) + ' on one ' + o.unit + '. A bigger win' + (what ? ' ' + what : '') + ' is paid by confetti directly.'; }
  function fairCapRows(o, box, r, mine, openOwed) {
    if (r.capUsd == null) return;
    var GS = o.GS;
    var owedRec = !!(r.cut || r.chainCut);
    if (mine && !owedRec) {
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The most this ' + o.unit + ' could be paid'), h('b', null, usdShort(U.floorCents(r.capUsd)) + ' of profit'),
        h('i', null, 'Fixed ' + o.fixed + '. By the rules this ' + o.unit + ' won ' + usdShort(U.floorCents(mine.rule)) + ' of profit: it was paid ' + usdShort(U.floorCents(mine.paid)) + ', the most a win paid then. That is its whole payout.')]));
      return;
    }
    add(box, h('div', 'gm-fairrow', [h('span', null, 'The table’s limit for this ' + o.unit), h('b', null, usdShort(r.capUsd) + ' of profit'),
      h('i', null, mine ? 'Fixed ' + o.fixed + '. This ' + o.unit + ' won more: the table paid the limit, and the rest is owed by hand.' : 'Fixed ' + o.fixed + '. This ' + o.unit + ' was within it: paid in full by the table.')]));
    if (!mine) return;
    var said = r.chainCut || r.cut || mine, same = Math.abs(mine.owed - said.owed) < 0.000001 && Math.abs(mine.paid - said.paid) < 0.000001;
    var row = h('div', 'gm-fairrow', [h('span', null, 'Cut by the limit'), h('b', null, usdShort(mine.owed) + ' owed by hand'),
      h('i', null, 'The rules pay ' + usdShort(mine.rule) + ' of profit; the table paid ' + usdShort(mine.paid) + '; confetti owes the other ' + usdShort(mine.owed) + ' and pays it directly.'),
      h('i', same ? 'is-yes' : 'is-no', same ? '✓ the same as ' + (GS.S.demo ? 'the demo table said' : r.chainCut ? 'the game server said, from the contract’s record of the settle' : 'the game server said') : '✗ ' + (GS.S.demo ? 'the demo table' : 'the game server') + ' said ' + usdShort(said.owed) + ' owed')]);
    var chain = h('i', 'g4-chain', GS.S.demo ? 'The demo keeps its own record: pretend money, nothing on a chain.' : 'Reading the contract’s record…');
    add(row, chain);
    add(row, h('div', 'g4-oweline', btn('sm-link g4-owekey', 'What you are owed: the message', function () { openOwed(r, false); })));
    add(box, row);
    if (!GS.S.demo) GS.readOwed(r.gameId).then(function (c) {
      if (!c) { txt(chain, 'The contract could not be read just now: its record (shortfallOf, ' + o.unit + ' ' + r.gameId + ') is on the chain all the same.'); return; }
      var ok = from6(c.shortfall) === mine.owed;
      chain.className = 'g4-chain ' + (ok ? 'is-yes' : 'is-no');
      txt(chain, (ok ? '✓ ' : '✗ ') + 'The contract’s own record (shortfallOf, ' + o.unit + ' ' + r.gameId + '): ' + usdShort(from6(c.shortfall)) + ' owed.');
    });
  }
  function copyText(text) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return copyOld(text); }); } catch (e) { }
    return Promise.resolve(copyOld(text));
  }
  function copyOld(text) {
    var ta = h('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.left = '-9999px';
    document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove(); return ok;
  }

  function confetti(o) { try { if (window.ConfettiFX) window.ConfettiFX.win(o); } catch (e) { } }
  function bigLevel(x) { return Math.max(0, Math.min(1, Math.log(Math.max(1, x) / 10) / Math.log(50))); }
  function fitCard(c) {
    var vw = document.documentElement.clientWidth || window.innerWidth, pad = 14, r = c.getBoundingClientRect();
    if (!(r.width > 0) || !(vw > 0)) return;
    if (r.width > vw - 2 * pad) {
      var k = (vw - 2 * pad) / r.width * 0.97;
      Array.prototype.forEach.call(c.children, function (n) { n.style.fontSize = (parseFloat(getComputedStyle(n).fontSize) * k).toFixed(2) + 'px'; });
      c.style.paddingLeft = c.style.paddingRight = Math.max(10, Math.round(22 * k)) + 'px';
      r = c.getBoundingClientRect();
    }
    var dx = r.left < pad ? pad - r.left : r.right > vw - pad ? vw - pad - r.right : 0;
    if (dx) c.style.left = 'calc(50% + ' + Math.round(dx) + 'px)';
  }
  function bigCard(host, top, under, lv, ms) {
    var c = h('div', 'g4-big', [h('b', null, top), under ? h('i', null, under) : null]);
    c.style.setProperty('--g4-lv', String(lv || 0));
    c.setAttribute('aria-hidden', 'true');
    host.appendChild(c);
    fitCard(c);
    var life = ms || 2800;
    if (reduced()) { setTimeout(function () { c.remove(); }, life); return c; }
    c.animate([{ transform: 'translate(-50%, -38%) scale(0.55)', opacity: 0 }, { transform: 'translate(-50%, -52%) scale(1.06)', opacity: 1, offset: 0.16 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.24 },
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.86 }, { transform: 'translate(-50%, -56%) scale(0.96)', opacity: 0 }], { duration: life, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)', fill: 'forwards' });
    setTimeout(function () { c.remove(); }, life + 30);
    return c;
  }
  function countUp(node, from, to, ms, fmt, done) {
    fmt = fmt || function (v) { return '+' + usd(v); };
    if (reduced() || !(ms > 0) || to === from) { txt(node, fmt(to)); if (done) done(); return function () { }; }
    var t0 = performance.now(), off = false;
    (function f(nowT) {
      if (off) return;
      var p = Math.min(1, (nowT - t0) / ms), e = 1 - Math.pow(1 - p, 3);
      txt(node, fmt(from + (to - from) * e));
      if (p < 1) requestAnimationFrame(f); else { txt(node, fmt(to)); if (done) done(); }
    })(t0);
    return function () { off = true; txt(node, fmt(to)); };
  }
  function buzz(lv) { if (navigator.vibrate && !reduced()) { try { navigator.vibrate(lv > 0.6 ? [16, 60, 22] : lv > 0 ? 14 : 8); } catch (e) { } } }

  function Amount(o) {
    var A = this;
    this.o = o; this.text = ''; this.usd = 0; this.touched = false;
    o.input.addEventListener('input', function () { A.set(o.input.value, true); o.GS.say(''); o.onChange(); });
    o.input.addEventListener('blur', function () { A.touched = true; o.onChange(); });
    o.input.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); o.input.blur(); } });
    o.input.addEventListener('focus', function () { setTimeout(function () { try { o.input.select(); } catch (e) { } }, 0); });
    if (o.box) o.box.addEventListener('click', function (ev) { if (ev.target !== o.input) o.input.focus(); });
    Array.prototype.forEach.call(o.chips ? o.chips.children : [], function (b) {
      b.addEventListener('click', function () {
        if (o.busy && o.busy()) return;
        if (b._why) { o.GS.say(b._why, true, 8000); o.onChange(); return; }
        A.touched = true; A.set(b.getAttribute('data-usd')); o.GS.say(''); o.onChange();
      });
    });
    if (o.most) o.most.addEventListener('click', function () {
      if ((o.busy && o.busy()) || !(o.most._most > 0)) return;
      A.touched = true; A.set(String(o.most._most));
      o.GS.say(o.mostWhy ? o.mostWhy(o.most._most) : '', true, 8000);
      o.onChange();
    });
    var saved = o.store ? lsGet(o.store) : null;
    this.set(saved && Number(saved) > 0 ? saved : String(o.def));
  }
  Amount.prototype.set = function (text, fromField) {
    var v = String(text).replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1').replace(/^(\d*\.\d{0,2}).*$/, '$1');
    this.text = v; this.usd = Number(v) || 0;
    if (!fromField || this.o.input.value !== v) this.o.input.value = v;
    if (this.o.store) lsSet(this.o.store, v);
  };
  Amount.prototype.paint = function (busy, most) {
    var o = this.o;
    if (o.chips) U.paintChips(o.chips, this.usd, busy, o.why);
    if (o.most) U.paintMost(o.most, most, busy);
    o.input.disabled = !!busy;
  };

  function fairSeeds(G, box, r, before) {
    var commitOk = G.commitOf(r.serverSeed) === String(r.commit).toLowerCase();
    add(box, h('div', 'gm-fairrow', [h('span', null, 'The commit, shown before you ' + (before || 'bet')), h('code', null, r.commit), h('i', commitOk ? 'is-yes' : 'is-no', commitOk ? '✓ It is the fingerprint (keccak256) of the server\'s number below.' : '✗ It is not the fingerprint of the server\'s number.')]));
    add(box, h('div', 'gm-fairrow', [h('span', null, 'Your browser\'s number'), h('code', null, r.playerSeed)]));
    add(box, h('div', 'gm-fairrow', [h('span', null, 'The server\'s number'), h('code', null, r.serverSeed)]));
    return commitOk;
  }
  function fairNav(sh, done, i, show, word) {
    var nav = h('div', 'gm-fairnav'), older = btn(null, '‹ Older ' + word, function () { show(done[i + 1].gameId); sh.body.scrollTop = 0; }), newer = btn(null, 'Newer ' + word + ' ›', function () { show(done[i - 1].gameId); sh.body.scrollTop = 0; });
    older.disabled = !done[i + 1]; newer.disabled = i <= 0;
    add(nav, [older, newer]);
    return nav;
  }
  function fairLinks(GS) {
    var links = h('p', 'sm-fine gm-how-links');
    if (GS.isLive() && U.isAddr(GS.S.addr)) { var a = h('a', null, 'The contract'); a.href = GS.S.cfg.explorerUrl + '/address/' + GS.S.addr; a.target = '_blank'; a.rel = 'noopener'; add(links, a); }
    var v = h('a', null, 'Test the sums'); v.href = 'games2_vectors.html'; v.target = '_blank'; v.rel = 'noopener'; add(links, v);
    return links;
  }
  function chance(p) { return p >= 0.01 ? (p * 100).toFixed(p >= 0.1 ? 0 : 1) + '%' : '1 in ' + Math.round(1 / p).toLocaleString('en-US'); }
  function paintRows(list, history, rowFor, emptyWords, ROWS) {
    if (!history.length) { list.textContent = ''; add(list, h('div', 'gm-list-say', emptyWords)); return; }
    var want = history.slice(0, 12);
    Array.prototype.slice.call(list.children).forEach(function (n) { if (!n._rec || want.indexOf(n._rec) < 0) list.removeChild(n); });
    want.forEach(function (r, i) {
      var n = ROWS.get(r);
      if (!n || n._v !== r.v) { if (n && n.parentNode) n.remove(); n = rowFor(r); n._rec = r; n._v = r.v; ROWS.set(r, n); }
      else if (!r.isNew) n.classList.remove('is-new');
      r.isNew = false;
      if (list.children[i] !== n) list.insertBefore(n, list.children[i] || null);
    });
  }
  function paintLive(GS, dot, word) {
    U.show(dot, GS.S.booted); dot.classList.toggle('is-demo', GS.S.demo); dot.classList.toggle('is-off', GS.S.netDown);
    txt(word, GS.S.netDown ? 'Reconnecting' : GS.S.demo ? 'Demo' : 'Live');
  }
  function chipWord(v) {
    if (v >= 1000) { var k = v / 1000; return (Math.abs(k - Math.round(k)) < 0.001 ? String(Math.round(k)) : k.toFixed(k >= 10 ? 0 : 1)) + 'k'; }
    if (v < 1) return Math.round(v * 100) + '¢';
    if (Math.abs(v - Math.round(v)) < 0.001) return String(Math.round(v));
    return v.toFixed(2).replace(/0$/, '');
  }
  function xs(x100) { return (x100 % 100 === 0 ? String(x100 / 100) : x100 % 10 === 0 ? (x100 / 100).toFixed(1) : (x100 / 100).toFixed(2)) + 'x'; }
  function xsBig(x100) { return x100 >= 100000 ? Math.round(x100 / 100).toLocaleString('en-US') + 'x' : xs(x100); }

  function refusedCommon(o, why) {
    var w = String(why || '').toLowerCase(), u = o.unit;
    if (w === 'stake under the minimum' || w === 'chip under the minimum') return 'That is under the least a ' + u + ' may be. Nothing was taken.';
    if (w.indexOf('unknown commit') === 0 || w === 'commit already used') return 'That ' + u + ' crossed another message on its way. Nothing was taken: press again.';
    if (w === 'you already have a game open') return 'A game of yours is still open. It finishes by itself; press again in a moment.';
    if (w === 'the game is paused') return 'This table is closed for now. Nothing was taken.';
    if (w === 'no session key' || w === 'session expired' || w === 'signature does not match your session key') return 'This device\'s set-up has ended. Set up to play again. Nothing was taken.';
    if (w === 'session budget used up') return 'This device has staked all it was set up for. Set up to play again. Nothing was taken.';
    if (w === 'not enough usdc') return 'Your wallet does not hold enough USDC for that ' + u + '. Nothing was taken.';
    if (w === 'usdc approval too low') return 'The game may no longer take that much USDC from your wallet. Set up to play again. Nothing was taken.';
    if (w === 'too many at once' || w === 'too many messages') return 'Too many at once. Wait for these to finish. Nothing was taken.';
    if (w === 'the chain refused the bet' || w === 'try again') return 'That ' + u + ' could not go in just now. Nothing was taken: press again.';
    if (w.indexOf('the server is restarting') === 0) return 'The game server is starting again. Nothing was taken: press again in a moment.';
    if (w === 'the game is not running') return 'The table is closed for a moment. Nothing was taken.';
    if (w === 'the table limit changed: look again') { var c6 = o.cap ? o.cap() : null; return 'The table’s limit changed as you pressed' + (c6 != null ? ': it pays up to ' + usdShort(from6(c6)) + ' on one ' + u + ' now' : '') + '. Nothing was taken: press again.'; }
    return '';
  }
  function refusedActCommon(why) {
    var w = String(why || '').toLowerCase();
    if (w === 'wrong step' || w === 'not allowed now' || w === 'no such game' || w === 'not your turn') return 'That could not be taken just now. Press again.';
    if (w === 'too late') return 'Too late: the clock had run out.';
    if (w === 'already decided' || w === 'already revealed') return 'That one was taken already.';
    if (w === 'signature does not match your session key') return 'This device\'s set-up has ended. The game finishes by itself.';
    return '';
  }

  function fitPhone(o) {
    if (window.innerWidth >= 1280) return { mode: 'desk' };
    var sc = o.stage.closest('.gm-table'), sr = o.stage.getBoundingClientRect(), top = sr.top + o.main.scrollTop + (sc ? sc.scrollTop : 0), bottom = o.root.getBoundingClientRect().bottom;
    var minSay = parseFloat(getComputedStyle(o.sayRow).minHeight) || 0;
    var ctaRest = o.cta.offsetHeight - Math.max(0, o.sayRow.offsetHeight - minSay) - (o.extraNow || 0), ctaPlay = ctaRest + (o.extra || 0);
    var below = o.below || 0;
    var availPlay = Math.floor(bottom - ctaPlay - top - 6 - (o.sayExtra || 0) - below), availRest = Math.floor(bottom - ctaRest - top - 6 - 22 - below);
    if (!o.away && availPlay - o.formK >= o.minKeep) return { mode: 'keep', playH: availPlay - o.formK, restH: availPlay - o.formK };
    var restH = availRest - o.formK;
    if (restH >= o.minRest) return { mode: 'away', playH: availPlay, restH: restH };
    return { mode: 'away', playH: availPlay, restH: availPlay, under: true, underBy: Math.max(0, Math.round(bottom - ctaRest - top - availPlay - below)) };
  }
  function formHeight(form, chips, memo) {
    if (form.offsetParent !== null) {
      var f = form.getBoundingClientRect(), k = chips.getBoundingClientRect(), mt = form.style.marginTop ? (memo.mt0 || 8) : (memo.mt0 = parseFloat(getComputedStyle(form).marginTop) || 0);
      if (k.height) memo.h = Math.ceil(k.bottom - f.top + mt + 4);
    }
    return memo.h || 200;
  }
  function more(root, main) { root.classList.toggle('is-more', main.scrollHeight - main.clientHeight - main.scrollTop > 6); }
  function tokens(root) {
    var cs = getComputedStyle(root);
    function v(n, d) { var s = cs.getPropertyValue(n).trim(); return s || d; }
    return { ink: v('--ink', '#2a2520'), muted: v('--ink-muted', '#5f564b'), faint: v('--ink-faint', '#7a7060'), rule: v('--rule', '#d4cbba'), ruleS: v('--rule-strong', '#b8ad92'),
      pos: v('--pos', '#2e7a4c'), neg: v('--neg', '#b44855'), posT: v('--sm-pos-t', '#27693f'), negT: v('--sm-neg-t', '#a33d4a'), warn: v('--warn', '#9a6400'), page: v('--page', '#f4ecd8'), raised: v('--raised', '#faf6ed'),
      sunken: v('--sunken', '#e8dec8'), rim: '#8a7f66', card: '#fdfaf3', font: v('--font-ui', 'sans-serif'), fontB: v('--font-brand', 'sans-serif'), fontM: v('--font-mono', 'monospace') };
  }

  window.ConfettiGames2Kit = {
    X_URL: X_URL, X_NAME: X_NAME, from6: from6, to6: to6, cents: cents, floor6: floor6, usd6: usd6, payDemo: payDemo,
    Owed: Owed, cutOf: cutOf, owedWords: owedWords, owedBig: owedBig, emptied: emptied, capSaid: capSaid, wasCut: wasCut, fitCapLine: fitCapLine, paidShares: paidShares, capped6: capped6, capRule: capRule, owedAboveNodes: owedAboveNodes, money2: money2, capNodes: capNodes, capText: capText, fairCapRows: fairCapRows, copyText: copyText,
    confetti: confetti, bigLevel: bigLevel, bigCard: bigCard, countUp: countUp, buzz: buzz, Amount: Amount,
    fairSeeds: fairSeeds, fairNav: fairNav, fairLinks: fairLinks, chance: chance, paintRows: paintRows, paintLive: paintLive, chipWord: chipWord, xs: xs, xsBig: xsBig,
    refusedCommon: refusedCommon, refusedActCommon: refusedActCommon, fitPhone: fitPhone, formHeight: formHeight, more: more, tokens: tokens
  };
})();
