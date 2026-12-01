/* confetti_ — games2.js (games4)
   What roulette, baccarat, slots, mines and craps share on the page, written once for the five (roulette.js,
   baccarat.js, slots.js, mines.js, craps.js) beside gamesession.js (the set-up sheet, the session, the socket, the menu)
   and games2.css. The first three pages keep their own copies of these paths, untouched.

   - THE TABLE LIMIT, worded as hold'em words it (games3): before the press, where the player presses ("This table pays up
     to $2,500 on one spin. A bigger win on these bets (17 wins $3,500) is paid by confetti directly."); on a game the
     limit cut, the whole win, what the table paid, what confetti owes and what to do ("The table paid $2,500. confetti
     owes you $1,000 more: message @confetti_trade with spin #1234."), the "Copy message" key and its sheet, and the game
     kept in "Your last ..." with its "owed by hand" mark for good (this page cannot see when it is paid);
   - the big win: the flip's paper thrown up over the page, and a paper card with the win (plinko's);
   - a win counted up; the amount box and its quick keys (each fits now, or is quiet and says why when pressed);
   - Fair?'s rows that every check has (the commit, the two seeds, older and newer) in the first three's words;
   - a table's size on a phone (cards.js fitPhone, for a stage that is not a card table);
   - the game server's reasons every page says the same way. */
(function () {
  'use strict';

  var GSM = window.ConfettiGameSession, U = GSM.util;
  var h = U.h, add = U.add, btn = U.btn, txt = U.txt, usd = U.usd, usdShort = U.usdShort, lsGet = U.lsGet, lsSet = U.lsSet, reduced = U.reduced;
  var X_URL = 'https://x.com/confetti_trade', X_NAME = '@confetti_trade';
  function from6(v) { return Number(v) / 1e6; }
  function cents(n) { return Math.round(n * 100) / 100; }
  /* dollars and cents to USDC units, with no float in between: 12.34 -> 12340000n */
  function to6(n) { return BigInt(Math.round(n * 100)) * 10000n; }
  /* ==== MONEY AS IT IS PAID. A payout is counted to the millionth of a dollar (a pull on ten lines of 1 cent can pay
     2.25 cents; a mines cash-out is a fraction of the stake), and a wallet shows whole cents. What a page SAYS is the
     payout rounded DOWN to the cent (floor6: never more than was paid); where the sum itself is shown (Fair?, a
     paytable) it is shown whole, to the fraction (usd6: $0.225, $7.392857). The demo's pretend wallet is paid the
     whole cents, and the part of a cent waits until it makes a whole one (payDemo): over many games it holds exactly
     what the rules paid, so a row of pulls and the wallet say the same. ==== */
  function floor6(v6) { var v = BigInt(v6); return Number((v < 0n ? 0n : v) / 10000n) / 100; }
  function usd6(v6) {
    var v = typeof v6 === 'number' ? BigInt(Math.round(v6 * 1e6)) : BigInt(v6), neg = v < 0n;
    if (neg) v = -v;
    var f = String(v % 1000000n).padStart(6, '0');
    return (neg ? '\u2212' : '') + '$' + Number(v / 1000000n).toLocaleString('en-US') + '.' + f.slice(0, 2) + f.slice(2).replace(/0+$/, '');
  }
  var FRAC6 = 0n;
  function payDemo(GS, pay6) { var t = FRAC6 + BigInt(pay6), whole = t / 10000n; FRAC6 = t % 10000n; GS.demoMove(Number(whole) / 100); }

  /* ==== WHAT IS OWED BY HAND (hold'em's way, for any game) ====
     o: { game: 'roulette', name: 'roulette', unit: 'spin', Unit: 'Spin', units: 'spins', fixed: 'when the spin was taken', GS }.
     A game the table's limit cut stays in the list with its mark for good, kept in this browser (a convenience: the
     chain is the record) so that its number is still here after a reload. A record: { gameId, contract, at, usd, net,
     what (what won, in a few words), capUsd, cut: { rule, paid, owed, cap }, chainCut (the settle's own word), ... } */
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
  /* the settle's word came after the record was kept: kept again with it */
  Owed.prototype.update = function (rec) { if (rec.cut && this.all().some(function (x) { return x.gameId === rec.gameId && x.contract === rec.contract; })) this.keep(rec); };
  /* the kept records back into a list after a reload (each once), newest first behind this visit's own */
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
  /* the ready message for @confetti_trade: the game's number, the contract, the amounts; the wallet only when asked */
  Owed.prototype.message = function (r, withAddr) {
    var o = this.o, live = r.contract && /^0x[0-9a-fA-F]{40}$/.test(r.contract), c = r.chainCut || r.cut;
    return 'Hello confetti: ' + o.name + ' ' + o.unit + ' #' + r.gameId + (live ? ' (contract ' + r.contract + ')' : ' of the demo (pretend money)') + ' was cut by the table limit. The table paid ' + usdShort(c.paid) + ' of profit; confetti owes me ' + usdShort(c.owed) + ' more.'
      + (withAddr && o.GS.me() && !o.GS.S.demo ? ' My wallet: ' + o.GS.me() + '.' : '');
  };
  /* the sheet behind "Copy message": both numbers, the message (copied on the press that opened it), the wallet's address
     only when he asks for it, and the way to @confetti_trade */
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
  /* a cut as the page keeps it, in dollars: from the sum's own cut (gamesmath2.js capCut) and the game's limit */
  function cutOf(c, cap6) { return c && c.cut ? { rule: from6(c.ruleProfit), paid: from6(c.paidProfit), owed: from6(c.shortfall), cap: from6(cap6) } : null; }
  /* a cut game's words: the whole win, what the table paid, what confetti owes and what to do, never less (and a short
     form for the narrowest phones; the key says the whole win) */
  function owedWords(o, what, gameId, cut, net) {
    var owed = usdShort(cut.owed), paid = usdShort(cut.paid), w = what ? what + '. ' : '';
    return {
      say: w + 'The table paid ' + paid + '. confetti owes you ' + owed + ' more: message ' + X_NAME + ' with ' + o.unit + ' #' + gameId + '.',
      short: w + 'The table paid ' + paid + '; confetti owes you ' + owed + ' more: message ' + X_NAME + '.',
      line: (what ? what + ': ' : '') + 'confetti owes you ' + owed + ' more (' + o.unit + ' #' + gameId + ').',
      key: 'You win ' + usdShort(cents(net + cut.owed))
    };
  }
  /* the three that take a big bet: a win above what the contract pays now, in plain words (paid: the whole payout the
     contract sent now, the stake back included; the game number is what the player tells the owner) */
  function money2(v) { return '$' + (Math.floor(v * 100 + 1e-6) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  /* a settle frame that says the house was emptied (the kit's `emptied`): the table is closed, and a result said here
     before it came is said again with the closing words (the page worked it out the same way when its numbers agree) */
  function emptied(GS, P, o, m) {
    if (!m || m.emptied !== true) return false;
    GS.S.paused = true; document.documentElement.classList.add('gm-closed');
    var R = P && P.res;
    if (R && String(R.gameId) === String(m.gameId) && R.words && !R.words.closed) { var w = owedBig(o, R.words.small || '', m.gameId, R.pay, null, R.net); w.small = R.words.small; R.words = w; }
    return true;
  }
  /* a settle frame that says a capped table's win was paid the cap (the kit's `cut`): a result said before it came, in
     other words, is said again in the capped ones (paid, and the most a win pays right now) */
  function capSaid(GS, P, o, m) {
    if (!m || m.cut !== true || !(o && typeof o.capped === 'function' && o.capped())) return false;
    var R = P && P.res;
    if (R && String(R.gameId) === String(m.gameId) && R.words && !R.words.capCut) {
      var pay = m.payout != null ? Number(m.payout) / 1e6 : R.pay, net = Math.floor((pay - (R.usd || 0)) * 100 + 1e-6) / 100;
      var w = owedBig(o, R.words.small || '', m.gameId, pay, null, net); w.small = R.words.small; R.words = w; R.pay = pay; R.net = net;
    }
    return true;
  }
  /* the big table: a win bigger than the house is paid with everything in the house, and the table closes (nothing owed) */
  function owedBig(o, what, gameId, pay, cut, net) {
    void gameId; void cut;
    /* the capped tables (the owner 2026-11-30: "make it so they cant win more than 5000", "i cant get drained"): a win above
       the cap of the moment is paid the cap; the table stays open; nothing is owed */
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
  /* a result the big table's limit cut (the cap of the moment, or everything in the house). From then on NOTHING on the
     page may show a bigger win than the one that was paid: not a chip, not a side's key, not a card's second line */
  function wasCut(R) { return !!(R && R.words && (R.words.capCut || R.words.closed)); }
  /* ... so its winners show the profit that was PAID, shared out by what each won in the rules (in cents; the largest
     takes the odd cent). list: [{ k, w }] with w the rules' own profit of that winner in cents; net: the profit paid, in
     dollars. One winner shows all of it. */
  function paidShares(list, net) {
    var tot = 0, out = {}, n = Math.max(0, Math.round(net * 100)), given = 0, top = null;
    list.forEach(function (x) { if (x.w > 0) { tot += x.w; if (!top || x.w > top.w) top = x; } });
    list.forEach(function (x) { var v = tot > 0 && x.w > 0 ? Math.floor(n * x.w / tot) : 0; out[x.k] = v; given += v; });
    if (top) out[top.k] += n - given;
    return out;
  }
  /* a figure that is still to be won on a capped table (a cash-out as it runs up, winnings set aside, "it can win"):
     never more than the cap pays. v6: the rules' own profit; cap6: the cap of the game (null: no cap, the figure as is) */
  function capped6(v6, cap6) { return cap6 != null && v6 > cap6 ? cap6 : v6; }
  /* THE CAPPED TABLES' LINES IN THE BAR: TWO LINES AT MOST. The capped result: the whole sentence where it takes two
     lines; else the short one (what happened is on the table already: the number, the tiles, the dice, the reels);
     else that, a size down. The limit's own line before a bet (class is-cap: "Wins are paid up to $X right now. This
     bet could win $W: it would pay $X."): as it is where it takes two lines, else a size or two down. So neither runs
     past the screen nor grows the bar over the table, on any screen, with any amounts. Called last in a page's
     paintSay, when the keys beside the line are shown or hidden: the line's own width is final then. */
  function sayLines(node) {
    var r = document.createRange(), tops = {}, q, i;
    r.selectNodeContents(node); q = r.getClientRects();
    for (i = 0; i < q.length; i++) if (q[i].width > 0.5) tops[Math.round(q[i].top / 4)] = 1;
    return Object.keys(tops).length;
  }
  var SAY_STEPS = ['14px', '13px', '12px', '11px'];      /* (the line a size down at a time: 11 is the smallest type the pages use) */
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
  /* the capped tables' rule, for "The rules, as the contract has them" (st: the page's limits: owedAbove is the cap of
     the moment, winCap and shareBps its two settings; lead: the page's own first sentence, what a bet may be) */
  function capRule(lead, st, stakeWord) {
    var now = st && st.owedAbove != null ? money2(from6(st.owedAbove)) : null, top = st && st.winCap != null && st.winCap > 0n ? usdShort(from6(st.winCap)) : null;
    var share = st && st.shareBps ? (st.shareBps === 2500 ? 'a quarter' : st.shareBps === 5000 ? 'half' : (st.shareBps / 100) + '%') : null;
    return (lead ? lead + ' ' : '') + 'A win’s profit is paid up to the most a win pays at that moment' + (now ? ': ' + now + ' right now' : '')
      + (top && share ? ' (' + top + ', or ' + share + ' of what the house holds when that is less)' : '') + '. A bigger win is paid that much on top of your ' + (stakeWord || 'stake') + ': that is its whole payout. The table stays open.';
  }

  /* the one line before the press on a big table, when the bets could win more than the contract pays now.
     The capped tables: the cap of the moment, to the cent below (never above what is paid), and then what it means
     for THIS bet in plain words (2026-12-01: "Paid in full up to $0.33 on this bet" read as "bet more than 33 cents
     and you are cut"). more:
       { win6 }  the bet's own largest win (roulette's layout, baccarat's sides): "This bet could win $W: it would pay $X."
       { word }  'prize' (slots) or 'win' (craps): "A bigger prize pays $X."
       nothing   the one sentence (mines, whose "Pays up to" box carries the rest; a game or round that is running) */
  function owedAboveNodes(oa6, more, capped) {
    if (!capped) return ['A win this big pays everything in the house and closes this table.'];
    var x = U.floorCents(from6(oa6)), out = ['Wins are paid up to ', h('b', null, usdShort(x)), ' right now.'];
    if (more && more.win6 != null) out.push(' This bet could win ', h('b', null, money2(from6(more.win6))), ': it would pay ', h('b', null, money2(x)), '.');
    else if (more && more.word) out.push(' A bigger ' + more.word + ' pays ', h('b', null, money2(x)), '.');
    return out;
  }
  /* the table's limit, said before the press, where a win can be bigger than it (what: the wins that can, in words) */
  function capNodes(o, cap6, what) {
    return ['This table pays up to ', h('b', null, usdShort(from6(cap6))), ' on one ' + o.unit + '. A bigger win' + (what ? ' ' + what : '') + ' is paid by confetti directly.'];
  }
  function capText(o, cap6, what) { return 'This table pays up to ' + usdShort(from6(cap6)) + ' on one ' + o.unit + '. A bigger win' + (what ? ' ' + what : '') + ' is paid by confetti directly.'; }
  /* the limit's rows in Fair? (the game's own limit; a cut: the rules' profit, what the table paid, what is owed, and the
     chain's own record), as hold'em's. r: a record; mine: the cut as this page's own sum gives it (or null) */
  function fairCapRows(o, box, r, mine, openOwed) {
    if (r.capUsd == null) return;
    var GS = o.GS;
    /* (a big table's record, the capped win or the whole house: nothing was ever owed for it. Its limit is said, and a
       win it cut is said as it was paid: no owed row, no message, no record to read on the chain) */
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
    try { if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return copyOld(text); }); } catch (e) { /* the old way */ }
    return Promise.resolve(copyOld(text));
  }
  function copyOld(text) {
    var ta = h('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.left = '-9999px';
    document.body.appendChild(ta); ta.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove(); return ok;
  }

  /* ==== the big win ==== */
  /* paper for a big win: the flip's own burst (its inks, its pieces, its fall), thrown up from a point over the page; the
     bigger the win (lv 0..1), the more paper and the higher it flies */
  function burst(x, y, lv) {
    if (reduced()) return;
    var cv = document.createElement('canvas'), dpr = Math.min(2, window.devicePixelRatio || 1), Wv = window.innerWidth, Hv = window.innerHeight;
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:60';
    cv.setAttribute('aria-hidden', 'true');
    cv.width = Math.round(Wv * dpr); cv.height = Math.round(Hv * dpr);
    document.body.appendChild(cv);
    var ctx = cv.getContext('2d'), t0 = performance.now(), bits = [], n = Math.round(42 + 110 * lv), life = 1.5 + 0.8 * lv, i;
    var inks = ['#2a2520', '#2e7a4c', '#b44855', '#8a7f66', '#9a6400', '#2e7a4c'];
    for (i = 0; i < n; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * (2.5 + 0.5 * lv), v = (220 + Math.random() * 380) * (1 + 0.5 * lv);
      bits.push({ x: x + (Math.random() - 0.5) * 24, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 5 + Math.random() * 6, hh: 3 + Math.random() * 4, r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 14, c: inks[i % inks.length] });
    }
    ctx.scale(dpr, dpr);
    (function frame(nowT) {
      var t = (nowT - t0) / 1000;
      ctx.clearRect(0, 0, Wv, Hv);
      if (t > life) { cv.remove(); return; }
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - (life - 0.6)) / 0.6);
      bits.forEach(function (b) {
        var bx = b.x + b.vx * t * (1 - 0.25 * Math.min(t, 1.8)), by = b.y + b.vy * t + 520 * t * t;
        if (by > Hv + 20) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.translate(bx, by); ctx.rotate(b.r + b.vr * t); ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2, -b.hh / 2, b.w, b.hh);
      });
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      requestAnimationFrame(frame);
    })(t0);
  }
  /* how big a win is, 0 (10 times the stake) to 1 (500 times and over): the paper and the card scale with it */
  function bigLevel(x) { return Math.max(0, Math.min(1, Math.log(Math.max(1, x) / 10) / Math.log(50))); }
  /* the big win's card: plinko's paper card (a raised face, an ink rim and lip, a soft shadow), the win in the site's broad
     type and a line under it, rising over the stage, staying while the paper falls, then going. host: the stage it rises
     over (positioned). */
  /* the card stays whole on the screen, whatever the amount and wherever its host sits (the roulette board is the left
     part of a phone's screen): wider than the screen less a margin, its type shrinks to fit; then it moves sideways,
     no more than it must, to keep a margin each side. Measured before it moves (its resting place: translate -50%). */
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
  /* a number counted up in place (the win), tabular so it never jitters; done() when it lands */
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
  function buzz(lv) { if (navigator.vibrate && !reduced()) { try { navigator.vibrate(lv > 0.6 ? [16, 60, 22] : lv > 0 ? 14 : 8); } catch (e) { /* no buzz here */ } } }

  /* ==== the amount: a box that takes a typed amount, and quick keys that fit now or say why ====
     o: { box, input, chips (the quick keys' group, each data-usd), most (the "Most right now" key, or null), store
          (localStorage key), def, onChange(), why(v) -> '' | words, mostWhy() -> words (said when Most is pressed), GS,
          busy() -> a game is in play (the keys are shut) } */
  function Amount(o) {
    var A = this;
    this.o = o; this.text = ''; this.usd = 0; this.touched = false;
    o.input.addEventListener('input', function () { A.set(o.input.value, true); o.GS.say(''); o.onChange(); });
    o.input.addEventListener('blur', function () { A.touched = true; o.onChange(); });
    o.input.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); o.input.blur(); } });
    o.input.addEventListener('focus', function () { setTimeout(function () { try { o.input.select(); } catch (e) { /* fine */ } }, 0); });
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
  /* the quick keys and the most key, painted for now (busy: a game in play, every key shut) */
  Amount.prototype.paint = function (busy, most) {
    var o = this.o;
    if (o.chips) U.paintChips(o.chips, this.usd, busy, o.why);
    if (o.most) U.paintMost(o.most, most, busy);
    o.input.disabled = !!busy;
  };

  /* ==== Fair?: the rows every check has ==== */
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
  /* the list of the player's own last games: a game's row never changes once made (v: its version, when it may); a
     new one is added on top */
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
  /* the Live / Demo mark over the list */
  function paintLive(GS, dot, word) {
    U.show(dot, GS.S.booted); dot.classList.toggle('is-demo', GS.S.demo); dot.classList.toggle('is-off', GS.S.netDown);
    txt(word, GS.S.netDown ? 'Reconnecting' : GS.S.demo ? 'Demo' : 'Live');
  }
  /* how a money figure reads on a chip: 10¢, 5, 25, 1.5k */
  function chipWord(v) {
    if (v >= 1000) { var k = v / 1000; return (Math.abs(k - Math.round(k)) < 0.001 ? String(Math.round(k)) : k.toFixed(k >= 10 ? 0 : 1)) + 'k'; }
    if (v < 1) return Math.round(v * 100) + '¢';
    if (Math.abs(v - Math.round(v)) < 0.001) return String(Math.round(v));
    return v.toFixed(2).replace(/0$/, '');
  }
  /* a multiplier in words: 1x, 2.5x, 12.75x (from whole hundredths) */
  function xs(x100) { return (x100 % 100 === 0 ? String(x100 / 100) : x100 % 10 === 0 ? (x100 / 100).toFixed(1) : (x100 / 100).toFixed(2)) + 'x'; }
  function xsBig(x100) { return x100 >= 100000 ? Math.round(x100 / 100).toLocaleString('en-US') + 'x' : xs(x100); }

  /* ==== the game server's reasons every game says the same way (GAMES_SPEC_ADDENDA.md H, J.7). Nothing was taken in any of
     them. o.unit: 'spin', 'pull', 'round', 'game'. '' when the reason is the game's own to say. ==== */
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

  /* ==== a table's size on a phone (cards.js fitPhone, for any stage): the table, the keys by the thumb and the amount's
     keys are each whole above the fold or away, never half under the bar ====
     'keep' (a tall phone): the amount stays under the table and the table takes the height left between them.
     'away' (a short phone): while a game is on the table the table takes the whole screen above the keys and the amount
       is away; when it is over the amount comes back whole under a smaller table (under: on the very smallest screens it
       begins wholly under the bar, a short scroll away).
     'desk' (1280 px and up): the stage's own size (the amount and the keys stand beside the table there).
     o: { stage, main, root, cta, sayRow, extra (the height of what the bar gains in a game: a second key row), formK (the
     amount to the foot of its keys, measured while it shows), minKeep (the table's least height in a game), minRest (at
     rest), sayExtra (room kept for the line over the keys to grow into), away (always away while a game is on) }
     -> { mode, playH, restH, under, underBy } */
  function fitPhone(o) {
    if (window.innerWidth >= 1280) return { mode: 'desk' };
    var sc = o.stage.closest('.gm-table'), sr = o.stage.getBoundingClientRect(), top = sr.top + o.main.scrollTop + (sc ? sc.scrollTop : 0), bottom = o.root.getBoundingClientRect().bottom;
    var minSay = parseFloat(getComputedStyle(o.sayRow).minHeight) || 0;
    var ctaRest = o.cta.offsetHeight - Math.max(0, o.sayRow.offsetHeight - minSay) - (o.extraNow || 0), ctaPlay = ctaRest + (o.extra || 0);
    var below = o.below || 0;      /* (what stands between the stage and the amount: a strip of the game's own) */
    var availPlay = Math.floor(bottom - ctaPlay - top - 6 - (o.sayExtra || 0) - below), availRest = Math.floor(bottom - ctaRest - top - 6 - 22 - below);
    if (!o.away && availPlay - o.formK >= o.minKeep) return { mode: 'keep', playH: availPlay - o.formK, restH: availPlay - o.formK };
    var restH = availRest - o.formK;
    if (restH >= o.minRest) return { mode: 'away', playH: availPlay, restH: restH };
    return { mode: 'away', playH: availPlay, restH: availPlay, under: true, underBy: Math.max(0, Math.round(bottom - ctaRest - top - availPlay - below)) };
  }
  /* the amount's height to the foot of its quick keys, measured while it shows (kept from the last time it did) */
  function formHeight(form, chips, memo) {
    if (form.offsetParent !== null) {
      var f = form.getBoundingClientRect(), k = chips.getBoundingClientRect(), mt = form.style.marginTop ? (memo.mt0 || 8) : (memo.mt0 = parseFloat(getComputedStyle(form).marginTop) || 0);
      if (k.height) memo.h = Math.ceil(k.bottom - f.top + mt + 4);
    }
    return memo.h || 200;
  }
  /* the page scrolled away from its foot: the bar shows a hair of shadow (games.css .is-more) */
  function more(root, main) { root.classList.toggle('is-more', main.scrollHeight - main.clientHeight - main.scrollTop > 6); }
  /* the theme's own colours and faces, read once for a canvas */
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
    burst: burst, bigLevel: bigLevel, bigCard: bigCard, countUp: countUp, buzz: buzz, Amount: Amount,
    fairSeeds: fairSeeds, fairNav: fairNav, fairLinks: fairLinks, chance: chance, paintRows: paintRows, paintLive: paintLive, chipWord: chipWord, xs: xs, xsBig: xsBig,
    refusedCommon: refusedCommon, refusedActCommon: refusedActCommon, fitPhone: fitPhone, formHeight: formHeight, more: more, tokens: tokens
  };
})();
