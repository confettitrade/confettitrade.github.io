/* confetti_ — gamesession.js
   What plinko, blackjack and hold'em share with crash, written once for the three pages (plinko.js, blackjack.js,
   holdem.js). crash.js keeps its own copy of these paths untouched; this file follows it line for line where they are
   the same (the set-up sheet, the session key, the socket and its reconnect, the clock, the wallet's reads).

   - the config: config.json contracts.<game> and games.api. Either empty, or ?demo=1: the demo (the page says "Coming
     soon" once when the game is not deployed). The demo's socket is gamesdemo.js: a game server in the page, the same
     frames, the same engines (gamesmath.js), pretend money. Everything above the socket is the same code for both.
   - the wallet (gamewallet.js: every wallet the browser offers, the move to HyperEVM, "Open in MetaMask / Phantom" on a
     phone with none) and what the page reads of it: the USDC, the allowance, the session, a little HYPE.
   - set up once per game contract: allow USDC, then let a key kept in this browser play (setSession), each said in plain
     words before its press. Then every bet and every decision is a message that key signs: no wallet window in a game.
   - the socket: wss://<games.api>/games/ws, hello, the commit for the next game, reconnect with a growing wait;
     the clock (ping / pong, the shortest round trip wins) for a decision's deadline.
   - the balance line, the menu (with "Stop playing on this device"), the sheets (gamewallet.js's own). */
(function () {
  'use strict';

  var E = window.ethers, GW = window.ConfettiGameWallet || null, G = window.ConfettiGamesMath;
  var DEMO_ME = '0xDE00000000000000000000000000000000000001';
  /* the demo's pretend wallet: enough to try the biggest stakes (a $500 blackjack hand holds up to $2,000 while it is
     dealt); ?demo=1&wallet=700 starts it smaller, ?demo=1&bank=5000 makes the demo house small (gamesdemo.js) */
  var DEMO_WALLET = 5000;
  var DEMO_GAME = { plinko: '0xDE000000000000000000000000000000000000A1', blackjack: '0xDE000000000000000000000000000000000000B2', holdem: '0xDE000000000000000000000000000000000000C3',
    /* (games4: roulette, baccarat, slots, mines and craps; their demo servers are gamesdemo2.js's) */
    roulette: '0xDE000000000000000000000000000000000000D4', baccarat: '0xDE000000000000000000000000000000000000E5', slots: '0xDE000000000000000000000000000000000000F6',
    mines: '0xDE000000000000000000000000000000000000A7', craps: '0xDE000000000000000000000000000000000000B8' };
  var BUDGETS = [1000, 5000, 25000, 100000], SESSION_DAYS = 30;      /* (a $500 hand holds up to $2,000 while it is dealt: ADDENDA F asks for 4x the largest stake) */
  /* the contract, as a page calls and reads it (STAND-IN until GAMES_SPEC_ADDENDA.md; GAMES_SPEC 1.1, 1.2) */
  var ABI = [
    'function minBet() view returns (uint256)', 'function maxBet() view returns (uint256)', 'function maxWinPerGame() view returns (uint256)', 'function paused() view returns (bool)',
    'function refundDelay() view returns (uint64)',
    'function sessions(address player) view returns (address key, uint64 expiry, uint256 stakeLeft)',
    'function setSession(address key, uint64 expiry, uint256 maxStakeTotal)', 'function revokeSession()', 'function refund(uint256 gameId)'
  ];
  var ERC20 = ['function balanceOf(address) view returns (uint256)', 'function allowance(address owner, address spender) view returns (uint256)', 'function approve(address spender, uint256 amount) returns (bool)'];
  /* the games, in the menu's order (the page's own is marked "you are here") */
  var GAMES = [
    { key: 'flip', name: 'Coin flip', hint: 'heads or tails', href: 'flip.html' },
    { key: 'crash', name: 'Crash', hint: 'cash out before it does', href: 'crash.html' },
    { key: 'plinko', name: 'Plinko', hint: 'drop a ball', href: 'plinko.html' },
    { key: 'blackjack', name: 'Blackjack', hint: 'get to 21', href: 'blackjack.html' },
    { key: 'holdem', name: 'Hold’em', hint: 'you against the dealer', href: 'holdem.html' },
    { key: 'roulette', name: 'Roulette', hint: 'one wheel, 0 and 00', href: 'roulette.html' },
    { key: 'baccarat', name: 'Baccarat', hint: 'player or banker', href: 'baccarat.html' },
    { key: 'slots', name: 'Slots', hint: 'three machines', href: 'slots.html' },
    { key: 'mines', name: 'Mines', hint: 'pick tiles, cash out', href: 'mines.html' },
    { key: 'craps', name: 'Craps', hint: 'roll the dice', href: 'craps.html' }
  ];

  /* ---- small things (as crash.js has them) ---- */
  function $(id) { return document.getElementById(id); }
  function add(n, kids) {
    (Array.isArray(kids) ? kids : [kids]).forEach(function (k) { if (k == null || k === false) return; n.appendChild(typeof k === 'object' ? k : document.createTextNode(String(k))); });
    return n;
  }
  function h(tag, cls, kids) { var n = document.createElement(tag); if (cls) n.className = cls; if (kids != null) add(n, kids); return n; }
  function btn(cls, kids, fn) { var b = h('button', cls, kids); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
  function txt(n, s) { if (n && n.textContent !== s) n.textContent = s; }
  function show(n, on) { if (n && n.hidden === !!on) n.hidden = !on; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
  var RM = null; try { RM = window.matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) { RM = null; }      /* (asked once: it follows the setting live) */
  function reduced() { return !!(RM && RM.matches); }
  function isAddr(a) { return typeof a === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a) && !/^0x0{40}$/.test(a); }
  function perf() { return performance.now(); }
  var NF2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), NF0 = new Intl.NumberFormat('en-US');      /* (made once: the same words as toLocaleString) */
  function usd(n) { return '$' + NF2.format(Math.abs(n)); }
  function usdShort(n) { return Math.abs(n - Math.round(n)) < 0.005 ? '$' + NF0.format(Math.round(n)) : usd(n); }
  function from6(v) { return Number(v) / 1e6; }
  function to6(n) { return BigInt(Math.round(n * 1e6)); }
  function short(a) { return a ? a.slice(0, 6) + '…' + a.slice(-4) : ''; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function cents(n) { return Math.round(n * 100) / 100; }
  /* a limit in dollars, never rounded up past itself ($6.2578 is $6.25: a key that says $6.26 would be refused) */
  function floorCents(n) { return Math.floor(n * 100 + 1e-7) / 100; }
  /* the quick amounts: each key either fits now, or is quiet and says why when pressed (it never just goes dead).
     why(v): '' when v fits, else the words. The press itself is the page's (amountKey below). */
  function paintChips(box, usdNow, busy, why) {
    Array.prototype.forEach.call(box.children, function (b) {
      var v = Number(b.getAttribute('data-usd')), w = busy ? '' : why(v) || '';
      b.setAttribute('aria-pressed', Math.abs(v - usdNow) < 0.005 && !w ? 'true' : 'false');
      b.disabled = !!busy;
      b._why = w;
      b.classList.toggle('is-over', !!w);
      if (w) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
    });
  }
  /* "Most right now $42.01", beside the amount's label (the flip's key): the largest amount that fits, filled in on a press */
  function paintMost(key, most, busy) {
    if (!key) return;
    if (most == null || !(most > 0)) { show(key, false); return; }
    key.textContent = '';
    add(key, [h('span', 'gm-most-w', 'Most right now '), h('span', 'gm-most-s', 'Most '), usdShort(most)]);
    key.setAttribute('aria-label', 'The most it may be right now: ' + usdShort(most) + '. Fill it in');
    key.disabled = !!busy; key._most = most;
    show(key, true);
  }
  /* the lines under a form's keys (what the table pays and why the most is the most; the wallet) are each wholly in
     sight over the bar or wholly under it, never cut by its edge: at rest the sight ends at the bar's top less the
     second line a reason over the key can take. One under the bar is a short scroll away (and the most key says the
     same when pressed). o: cta, say, scrollers (what scrolls the page), shift (what the form will still move by, while
     a table's height eases to its new size). Under 1280 px only: beside the table there is no bar to meet. */
  function placeLines(nodes, o) {
    var i, r, lift = o.shift || 0;
    for (i = 0; i < nodes.length; i++) if (nodes[i].style.marginTop) nodes[i].style.removeProperty('margin-top');
    if (window.innerWidth >= 1280) return;
    var sayr = o.say.parentNode, minH = parseFloat(getComputedStyle(sayr).minHeight) || 0;
    var barTop = o.cta.getBoundingClientRect().bottom - (o.cta.offsetHeight - Math.max(0, sayr.offsetHeight - minH));
    (o.scrollers || []).forEach(function (s) { if (s) lift += s.scrollTop; });
    for (i = 0; i < nodes.length; i++) {
      if (nodes[i].offsetParent === null) continue;
      r = nodes[i].getBoundingClientRect();
      if (r.bottom + lift <= barTop - 22) continue;
      if (r.top + lift < barTop) nodes[i].style.setProperty('margin-top', Math.ceil(parseFloat(getComputedStyle(nodes[i]).marginTop) + barTop - (r.top + lift) + 8) + 'px', 'important');      /* (over games.css's own !important margin) */
      break;
    }
  }

  function create(o) {
    var game = o.game, P = o.prefix;
    /* (o.big: the config key of a game's second contract that takes a big bet, e.g. "roulette2". When config.json names
       it, this page plays that contract: the socket knows it by that name, its messages are signed under it, and every
       frame is read and sent here under the page's own name, so the page above is the same code for both) */
    var NETG = game;
    var LS = { key: 'confetti.' + game + '.session.', nonce: 'confetti.' + game + '.nonce.', amt: 'confetti.' + game + '.amount' };
    var el = {};
    var S = {
      game: game, cfg: null, demo: true, soon: false, walk: false, addr: '', api: '', ready: false, netDown: false, booted: false,
      account: null, eth: null, walletName: '', chainOk: true, bal: null, allowance: 0, hype: null, readErr: false,
      sess: null, key: null, fresh: { allow: null, sess: null, gone: null },
      minBet: 1, maxBet: null, maxWin: null, paused: false, notice: '', refundDelay: 600,
      commit: null, commits: [], status: null, fit: null, busy: '', say: null, demoFill: DEMO_WALLET
    };
    var NET = null;

    /* ---- the clock: the server's time, from this device's steady clock and a measured offset (crash.js's own) ---- */
    var CLK = { off: null, samples: [], sent: {}, id: 0, timer: 0 };
    function ping() { if (!NET) return; var id = ++CLK.id; CLK.sent[id] = perf(); NET.send(G.COMMON.ping(id)); }
    function pong(m) {
      var t0 = CLK.sent[m.id], t1 = perf();
      if (t0 == null || !(m.serverMs > 0)) return;
      delete CLK.sent[m.id];
      CLK.samples.push({ rtt: t1 - t0, off: m.serverMs - (t0 + t1) / 2 });
      if (CLK.samples.length > 8) CLK.samples.shift();
      CLK.off = CLK.samples.reduce(function (a, b) { return b.rtt < a.rtt ? b : a; }).off;
    }
    function pings() {
      clearTimeout(CLK.timer);
      var n = 0;
      (function go() { if (!document.hidden) ping(); CLK.timer = setTimeout(go, ++n < 5 ? 300 : 15000); })();
    }
    /* the server's time now (this device's own until it is measured) */
    function serverNow() { return CLK.off != null ? perf() + CLK.off : Date.now(); }

    /* ==== the socket ==== */
    function liveNet(api) {
      var host = String(api).replace(/^[a-z]+:\/\//i, '').replace(/\/+$/, ''), ws = null, tries = 0, shut = false;
      function open() {
        try { ws = new WebSocket('wss://' + host + '/games/ws'); } catch (e) { retry(); return; }
        ws.onopen = function () { tries = 0; S.netDown = false; ws.send(JSON.stringify(G.COMMON.hello(NETG, me() || ''))); pings(); o.onChange(); };
        ws.onmessage = function (ev) { var m = null; try { m = JSON.parse(ev.data); } catch (e) { m = null; } if (m) frame(m); };
        ws.onclose = function () { if (!shut) retry(); };
        ws.onerror = function () { try { ws.close(); } catch (e) { /* closing */ } };
      }
      function retry() { S.netDown = true; S.commit = null; o.onChange(); setTimeout(open, Math.min(8000, 500 * Math.pow(2, tries++))); }
      fetch('https://' + host + '/games/state?game=' + NETG + '&player=' + encodeURIComponent(me() || ''), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (m) {      /* {status, next, game} (ADDENDA H): the same frames the socket sends on hello */
          if (!m) return;
          if (m.status && !S.ready) { m.status.t = 'status'; frame(m.status); }
          if (m.next && !S.commit) { m.next.t = 'next'; frame(m.next); }
          if (m.game) { m.game.t = 'game'; frame(m.game); }
        }).catch(function () { /* the socket brings it */ });
      open();
      return {
        send: function (m) { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; },
        hello: function () { if (ws && ws.readyState === 1) ws.send(JSON.stringify(G.COMMON.hello(NETG, me() || ''))); },
        close: function () { shut = true; try { ws.close(); } catch (e) { /* closed */ } }
      };
    }
    /* every frame from either socket: the shared ones are kept here, then the page has its say */
    function frame(raw) {
      if (NETG !== game && raw && raw.game === NETG) raw = Object.assign({}, raw, { game: game });
      var m = G.COMMON.read(game, raw);
      if (!m) return;
      if (m.t === 'pong') { pong(m); return; }
      if (m.t === 'next') { S.commit = m.commit || null; S.commits = m.commits || (m.commit ? [m.commit] : []); }
      if (m.t === 'status') {
        if (m.minBet > 0n) S.minBet = from6(m.minBet);
        if (m.maxBet > 0n) S.maxBet = from6(m.maxBet);
        if (m.maxWin > 0n) S.maxWin = from6(m.maxWin);
        S.paused = m.paused; S.notice = m.notice; document.documentElement.classList.toggle('gm-closed', !!S.paused); S.status = m; S.fit = m.fitNow || null; S.ready = true;
        if (m.refundDelayS > 0) S.refundDelay = m.refundDelayS;
        followContract(m.contract);
      }
      o.onFrame(m, raw);
    }
    /* games3, hold'em's two contracts (o.addrKeys: the config keys of a game's contracts, the one to use first): the
       page plays the contract the game server serves, when it is one of its own config's (never another address:
       a server cannot send a player's approval anywhere else). One that is not: the table has moved, said plainly.
       Without o.addrKeys (plinko, blackjack) nothing here runs. */
    function followContract(addr) {
      if (!o.addrKeys || S.demo || !isAddr(addr) || !S.addr || addr.toLowerCase() === S.addr.toLowerCase()) { S.moved = false; return; }
      if (S.addrs.indexOf(addr.toLowerCase()) < 0) { S.moved = true; S.notice = 'This table has moved. Reload the page to play.'; return; }
      S.moved = false;
      try { S.addr = E ? E.getAddress(addr.toLowerCase()) : addr; } catch (e) { S.addr = addr; }
      GAMEC = null; DOM.k = ''; S.sess = null; S.allowance = 0; S.fresh = { allow: null, sess: null, gone: null };
      if (S.account) readWallet().then(o.onChange);
    }
    /* ==== the player ==== */
    function me() { return S.demo && !S.account ? DEMO_ME : S.account; }
    function nextNonce() {
      var who = (me() || '').toLowerCase(), last = Number(lsGet(LS.nonce + who) || 0), n = Math.max(Date.now(), last + 1);
      lsSet(LS.nonce + who, String(n));
      return n;
    }
    /* signed here, at once, by the key kept in this browser: no wallet window, nothing to wait for (the demo signs nothing).
       o.msgGame (games3): the messages' own name when a game has two (hold'em on the capped table signs "holdem2") */
    var DOM = { k: '', sep: '' };
    function msgGame() { return NETG !== game ? NETG : o.msgGame ? o.msgGame() || game : game; }
    function domain() {
      var addr = S.demo ? DEMO_GAME[game] : S.addr, mg = msgGame(), k = mg + ':' + (S.cfg && S.cfg.chainId || 999) + ':' + addr;
      if (DOM.k !== k) { DOM.k = k; DOM.sep = G.domainSeparator(mg, Number(S.cfg && S.cfg.chainId || 999), addr); }
      return DOM.sep;
    }
    function sign(kind, v) {
      if (!S.key || !S.key.signingKey) return '0x';
      var dom = domain(), d = kind === 'bet' ? G.betDigest(msgGame(), dom, v) : G.actDigest(msgGame(), dom, v);
      return S.key.signingKey.sign(d).serialized;
    }
    function send(m) {
      if (NETG !== game && m && m.game === game) m = Object.assign({}, m, { game: NETG });
      return !!(NET && NET.send(m));
    }

    /* what stands between this visitor and a game that is not about the game itself: a wallet, the network, the set-up */
    function gate() {
      if (S.demo && !S.walk) return null;
      if (!S.account) return { label: 'Connect wallet', act: 'connect' };
      if (!S.chainOk) return { label: 'Switch to HyperEVM', act: 'chain' };
      if (S.readErr && !S.sess) return { label: 'One moment…', busy: true, why: 'Your wallet could not be read just now. The page keeps trying.' };
      if (!sessionOk(0)) return { label: 'Set up to play', act: 'setup' };
      return null;
    }
    function sessionLeft() { return S.sess ? S.sess.left6 / 1e6 : 0; }
    function sessionOk(need) {
      var s = S.sess;
      need = Math.max(S.minBet, need || 0);
      if (!s || !S.key || s.key.toLowerCase() !== S.key.address.toLowerCase()) return false;
      if (s.expiry <= Date.now() / 1000 + 120) return false;
      return sessionLeft() + 1e-9 >= need && S.allowance / 1e6 + 1e-9 >= need;
    }
    /* what the wallet can cover: its USDC, what the game may take, and what this device's set-up may still stake */
    function room() {
      var r = S.bal == null ? Infinity : S.bal;
      if (!(S.demo && !S.walk)) { r = Math.min(r, S.allowance / 1e6); if (S.sess) r = Math.min(r, sessionLeft()); }
      return r;
    }
    /* the amount on its own: the table's limits and the wallet. need: what a game may ask in all (blackjack's second stake,
       hold'em's call), said when the wallet cannot cover it. */
    function problem(amount, need) {
      if (S.moved) return { key: 'Reload the page', why: S.notice };
      if (S.paused) return { key: 'This table is closed for now', why: 'This table is closed for now. A game already dealt still finishes.', closed: true };
      if (!(amount > 0)) return { key: 'Type an amount', why: '', field: true, quiet: true };
      if (amount < S.minBet) return { key: 'The least is ' + usdShort(S.minBet), why: 'The least a game may be is ' + usd(S.minBet) + '.', field: true };
      /* the game's own limit right now (a plinko table's, a hand's), in the page's words: the same words a quiet key says */
      var lim = o.limit ? o.limit(amount) : null;
      if (lim) return lim;
      if (S.maxBet != null && amount > S.maxBet + 1e-9) return { key: 'The most is ' + usdShort(S.maxBet), why: 'The most a game may be right now is ' + usd(S.maxBet) + '.', field: true };
      if (S.bal != null && amount > S.bal + 1e-9) return { key: 'Not enough USDC', why: holds() + '.', field: true, funds: true };
      if (need && S.bal != null && need > S.bal + 1e-9) return { key: 'Not enough USDC', why: o.needWords ? o.needWords(amount, need, holds()) : holds() + '.', field: true, funds: true };
      return null;
    }
    function holds() { return S.demo && !S.walk ? 'Your demo wallet holds ' + usd(S.bal || 0) : (S.walletName || 'Your wallet') + ' holds ' + usd(S.bal || 0) + ' of USDC on HyperEVM'; }

    /* ---- the balance line: the wallet and what it holds, with the reason when a bet does not fit ---- */
    function walletLine(node, why, held) {
      node.textContent = '';
      if (held > 0 && S.bal != null) {      /* a hand in play holds its stakes: said, so the wallet's figure is never a surprise */
        add(node, [S.demo && !S.walk ? 'Your demo wallet holds ' : (S.walletName || 'Your wallet') + ' holds ', h('b', null, usd(S.bal)), ' now; ', h('b', null, usd(held)), ' is held for the ' + (o.heldWord || 'hand') + ' in play and what it does not use comes back.']);
        return;
      }
      if (S.demo && !S.walk) add(node, S.bal != null ? ['Your demo wallet holds ', h('b', null, usd(S.bal)), ' of pretend money.'] : 'Pretend money.');
      else if (!S.account) add(node, 'Connect MetaMask, Phantom or any wallet and play straight from its USDC. No deposit first.');
      else { add(node, h('b', null, S.walletName || 'Your wallet')); add(node, S.bal != null ? [' holds ', h('b', null, usd(S.bal)), ' of USDC on HyperEVM.'] : ' is connected. Games play straight from its USDC.'); }
      if (why) add(node, [' ', h('span', 'gs-why', why)]);
    }
    /* the demo's money (pretend): what a game takes and pays, and a refill when it runs dry */
    function demoMove(delta) {
      if (!(S.demo && !S.walk) || S.bal == null) return;
      S.bal = cents(S.bal + delta);
    }
    /* the demo's wallet is filled again when it cannot pay for what the player has chosen (need) any more */
    function demoRefill(need) {
      if (!(S.demo && !S.walk) || S.bal == null || S.bal >= Math.max(S.minBet, need || 0)) return false;
      S.bal = S.demoFill; return true;
    }
    function refillWords() { return 'Your demo wallet ran dry, so it was filled again: ' + usd(S.demoFill) + ' of pretend money.'; }

    /* ==== sheets ==== */
    function sheet(name) { if (!GW) throw new Error('gamewallet.js did not load'); return GW.sheet(name, 'gs-sheet'); }
    var MENU = null;
    function openMenu() {
      var sh = MENU || (MENU = sheet('Menu'));
      function item(label, hint, fn, href, now) {
        var n = href ? h('a', now ? 'gs-menu-now' : null, [label, h('i', null, hint || '›')]) : btn(null, [label, h('i', null, hint || '›')], function () { sh.close(); setTimeout(fn, 200); });
        if (href) n.href = href;
        if (now) { n.setAttribute('aria-current', 'page'); n.setAttribute('aria-pressed', 'true'); }
        return n;
      }
      txt(sh.title, 'Menu'); sh.body.textContent = ''; sh.foot.textContent = '';
      if (S.demo && !S.walk) add(sh.body, h('div', 'sm-who', [h('b', null, 'Demo wallet'), h('i', null, 'Pretend money. Nothing here is real.')]));
      else if (S.account) {
        add(sh.body, h('div', 'sm-who', [h('b', null, (S.walletName || 'Wallet') + ' connected'), h('i', null, S.account),
          h('div', 'sm-links', [btn('sm-link', 'Switch wallet', function () { sh.close(); setTimeout(function () { connect(true); }, 200); }), btn('sm-link', 'Disconnect', function () { sh.close(); setTimeout(disconnect, 200); })])]));
      }
      var list = h('div', 'sm-menu');
      if (!(S.demo && !S.walk) && !S.account) add(list, item('Connect wallet', 'MetaMask, Phantom, any wallet', function () { connect(false); }));
      if (S.account && S.sess && S.sess.expiry > Date.now() / 1000) add(list, item('Stop playing on this device', 'ends the set-up', function () { openStop(); }));
      if (o.openFair) add(list, item('Is it fair?', 'check any game', function () { o.openFair(); }));
      add(list, item('Trade', 'coins, up or down', null, 'trade.html'));
      /* the ten games: a block of keys two to a row (as rows of their own they pushed everything under them off the sheet) */
      var games = h('div', 'sm-menu-games');
      games.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:8px';
      GAMES.forEach(function (g) {
        var here = g.key === game;
        add(games, item(g.name, here ? 'here' : '', null, g.href + (here && S.demo && !S.soon ? '?demo=1' : ''), here));
      });
      /* the sportsbook, once config.json names its contract */
      if (S.cfg && S.cfg.contracts && isAddr(S.cfg.contracts.sportsbook)) add(games, item('Sports', '', null, 'sports.html'));
      add(list, games);
      add(list, item('Portfolio', 'your trades', null, 'portfolio.html'));
      add(list, item('Leaderboard', 'top traders', null, 'leaderboard.html'));
      add(list, item('House', 'LP and stats', null, 'house.html'));
      add(list, item('$FETTI', '', null, 'confetti.html'));
      var sub = h('div', 'sm-menu-sub');
      add(sub, item('Docs', '', null, 'docs.html'));
      add(sub, item('Contracts', '', null, 'contracts.html'));
      add(list, sub);
      if (S.demo && !S.soon) add(list, item('Play for real', 'leave the demo', null, o.page));
      if (S.demo && !S.walk) add(list, item('First-time steps', 'a pretend run', null, o.page + '?demo=1&first=1'));
      add(sh.body, list);
      sh.open();
    }

    /* ---- Set up to play: allow USDC, then let this device's key play. Two wallet presses, each said before it. ---- */
    var SET = { sh: null, budget: 5000, busy: '', err: '', R: null };
    function step(box) { var s = { n: h('div', 'sm-st'), m: h('span', 'sm-m', '✓'), b: h('b'), i: h('i') }; add(s.n, [s.m, h('span', null, [s.b, s.i])]); box.appendChild(s.n); return s; }
    function setStep(s, state, b, i) { s.n.className = 'sm-st is-' + state; txt(s.b, b); txt(s.i, i); }
    function openSetup() {
      var sh = SET.sh || (SET.sh = sheet('Setup')), r = SET.R = {}, w = S.walletName || 'your wallet', box = h('div', 'sm-steps is-tight');
      SET.busy = ''; SET.err = '';
      txt(sh.title, 'Set up to play ' + o.name); sh.body.textContent = ''; sh.foot.textContent = '';
      add(sh.body, h('p', 'sm-fine', ['Once, in ' + w + ': two confirmations. After that every ' + o.unit + ' and every ' + o.choice + ' is yours with ', h('b', null, 'no wallet window'), '. Your USDC stays in your wallet until a ' + o.unit + ' is placed.' + (o.heldWords ? ' ' + o.heldWords : '')]));
      add(sh.body, h('div', 'sm-label gs-budget', 'The most this device may stake in all'));
      r.chips = h('div', 'sm-chips gs-budget-chips');
      BUDGETS.forEach(function (v) { var b = btn(null, usdShort(v), function () { if (SET.busy) return; SET.budget = v; fillSetup(); }); b._v = v; r.chips.appendChild(b); });
      add(sh.body, r.chips);
      r.note = h('p', 'sm-fine', '');
      add(sh.body, r.note);
      r.s = [step(box), step(box)];
      add(sh.body, box);
      r.fine = h('p', 'sm-fine', '');
      add(sh.body, r.fine);
      r.say = h('p', 'sm-say gs-setsay', ''); r.say.setAttribute('role', 'status');
      r.go = btn('sm-btn is-primary', '', setupGo);
      add(sh.foot, [r.say, r.go]);
      fillSetup(); sh.open();
      readWallet().then(function () { if (sh.isOpen) fillSetup(); });
    }
    function allowOk() { return S.allowance >= SET.budget * 1e6; }
    function fillSetup() {
      var r = SET.R; if (!r || !r.go) return;
      var w = S.walletName || 'Your wallet', b = usdShort(SET.budget), a = allowOk(), busy = SET.busy, each = o.amount() >= S.minBet ? o.amount() : 10;
      Array.prototype.forEach.call(r.chips.children, function (c) { c.setAttribute('aria-pressed', c._v === SET.budget ? 'true' : 'false'); c.disabled = !!busy; });
      r.note.textContent = '';
      add(r.note, ['Every stake counts towards it, won or lost: ', h('b', null, b), ' is ' + Math.floor(SET.budget / each).toLocaleString('en-US') + ' ' + o.units + ' at ' + usdShort(each) + '. When it is used up, this sheet sets it up again.']);
      setStep(r.s[0], a ? 'done' : 'now', a ? 'The game may take USDC for your stakes' : 'Let the game take USDC for your stakes', a ? 'Allowed already. Only what you stake ever leaves.' : w + ' asks you to allow up to ' + b + ' of USDC. Only what you stake ever leaves, and a win comes straight back to the wallet.');
      setStep(r.s[1], a ? 'now' : 'later', 'Let this device play for you', w + ' asks once more. This browser gets a key that can only play your USDC in ' + o.name + ', up to ' + b + ' in all, for ' + SESSION_DAYS + ' days. It cannot send your money anywhere.');
      txt(r.fine, 'End it any time: Menu, Stop playing on this device.' + (S.hype != null && S.hype < 300000000000000 ? ' The two confirmations need a little HYPE for the network (about 0.001); your wallet has next to none. Playing itself needs none.' : ' Playing itself needs no HYPE: the game server pays for every game.'));
      var label = busy === 'wallet' ? 'Confirm in ' + (S.walletName || 'your wallet') + '…' : busy === 'allow' ? 'Allowing USDC…' : busy === 'session' ? 'Setting up…' : a ? 'Let this device play' : 'Allow ' + b + ' of USDC';
      txt(r.go, label); r.go.classList.toggle('is-busy', !!busy);
      txt(r.say, SET.err); r.say.classList.toggle('is-bad', !!SET.err);
    }
    function setupGo() {
      if (SET.busy) return;
      var cap6 = SET.budget * 1e6, acct = S.account;
      SET.err = ''; SET.busy = 'wallet'; fillSetup();
      var p = allowOk() ? CHAIN.setSession(cap6, function () { SET.busy = 'session'; fillSetup(); }).then(function () {
        SET.busy = ''; if (SET.sh.isOpen) SET.sh.close();
        say('Set up. From here a ' + o.unit + ' needs no wallet window.', true, 7000);
        return readWallet();
      }) : CHAIN.approve(cap6, function () { SET.busy = 'allow'; fillSetup(); }).then(function () { S.allowance = Math.max(S.allowance, cap6); S.fresh.allow = { v: cap6, t: Date.now() }; SET.busy = ''; return readWallet(); });
      p.then(function () { if (acct === S.account) { fillSetup(); o.onChange(); } }, function (e) { SET.busy = ''; SET.err = e && e.plain ? e.message : describe(e); fillSetup(); });
    }
    /* Stop playing on this device: the contract forgets the key (one wallet press), then this browser does */
    var STOP = { sh: null, busy: false };
    function openStop() {
      var sh = STOP.sh || (STOP.sh = sheet('Stop')), sayP = h('p', 'sm-say gs-setsay', ''), go;
      STOP.busy = false;
      txt(sh.title, 'Stop playing on this device'); sh.body.textContent = ''; sh.foot.textContent = '';
      add(sh.body, h('p', 'sm-fine', ['This ends the set-up for ' + o.name + ': the key kept in this browser can no longer play for ', h('b', null, short(S.account)), '. ' + (S.walletName || 'Your wallet') + ' asks you to confirm it once. Your USDC is where it always was, in your wallet. A game already dealt still plays out and pays.']));
      go = btn('sm-btn is-primary', 'Stop playing on this device', function () {
        if (STOP.busy) return;
        STOP.busy = true; txt(go, 'Confirm in ' + (S.walletName || 'your wallet') + '…'); go.classList.add('is-busy'); txt(sayP, '');
        CHAIN.revoke(function () { txt(go, 'Stopping…'); }).then(function () {
          lsSet(LS.key + S.account.toLowerCase(), null); S.key = null; S.sess = null;
          if (o.onStopped) o.onStopped();
          sh.close(); say('This device can no longer play for you. Set up again any time.', true, 7000);
          return readWallet();
        }).then(o.onChange, function (e) { STOP.busy = false; txt(go, 'Stop playing on this device'); go.classList.remove('is-busy'); txt(sayP, e && e.plain ? e.message : describe(e)); sayP.classList.add('is-bad'); });
      });
      add(sh.foot, [sayP, go]);
      sh.open();
    }

    /* ==== the wallet and the contract (live; the demo's first-time walk pretends the contract) ==== */
    var RPC = null, GAMEC = null, USDC = null;
    function rpc() { return RPC || (RPC = new E.JsonRpcProvider(S.cfg.rpcUrl, Number(S.cfg.chainId), { staticNetwork: true, batchMaxCount: Number(S.cfg.rpcBatchMaxCount) || 1 })); }
    function gameC() { return GAMEC || (GAMEC = new E.Contract(S.addr, ABI, rpc())); }
    function usdcC() { return USDC || (USDC = new E.Contract(S.cfg.contracts.usdc, ERC20, rpc())); }
    function describe(e) {
      var m = String((e && (e.shortMessage || e.message)) || e || '');
      if (GW && GW.rejected(e)) return 'Cancelled in your wallet. Nothing was sent.';
      if (/insufficient funds/i.test(m)) return 'Your wallet needs a little HYPE for the network (about 0.001). Nothing was sent.';
      if (e && e.code === -32002) return 'Your wallet is already asking you something. Open it and answer there.';
      return 'That did not go through. Nothing was taken. Try again in a moment.';
    }
    function loadKey() {
      S.key = null;
      if (!S.account || !E) return;
      var pk = lsGet(LS.key + S.account.toLowerCase());
      if (pk && /^0x[0-9a-fA-F]{64}$/.test(pk)) { try { S.key = new E.Wallet(pk); } catch (e) { S.key = null; } }
    }
    var CHAIN = {
      read: function () {
        var a = S.account, g = gameC(), capN = function (v) { return Number(v > 9007199254740991n ? 9007199254740991n : v); };
        return Promise.all([usdcC().balanceOf(a), usdcC().allowance(a, S.addr), g.sessions(a), rpc().getBalance(a)]).then(function (v) {
          if (a !== S.account) return;
          var f = S.fresh, now = Date.now();
          S.bal = from6(v[0]); S.allowance = capN(v[1]); S.hype = capN(v[3]);
          S.sess = /^0x0{40}$/.test(String(v[2].key)) ? null : { key: String(v[2].key), expiry: Number(v[2].expiry), left6: capN(v[2].stakeLeft) };
          if (f.allow && now - f.allow.t < 20000) S.allowance = Math.max(S.allowance, f.allow.v);
          if (f.sess && now - f.sess.t < 20000 && (!S.sess || S.sess.key.toLowerCase() !== f.sess.v.key.toLowerCase())) S.sess = f.sess.v;
          if (f.gone && now - f.gone.t < 20000) S.sess = null;
        });
      },
      readGame: function () {
        var g = gameC();
        return Promise.all([g.minBet(), g.maxBet(), g.maxWinPerGame(), g.paused(), g.refundDelay().catch(function () { return 600n; })]).then(function (v) {
          S.minBet = from6(v[0]) || 1; S.maxBet = from6(v[1]); S.maxWin = from6(v[2]); S.paused = !!v[3]; document.documentElement.classList.toggle('gm-closed', S.paused); S.refundDelay = Number(v[4]) || 600;
        });
      },
      approve: function (cap6, onSent) {
        var u = new E.Contract(S.cfg.contracts.usdc, ERC20, GW.signer(S.eth, S.account));
        return u.approve(S.addr, BigInt(cap6)).then(function (tx) { onSent(); return tx.wait(); });
      },
      setSession: function (cap6, onSent) {
        var a = S.account.toLowerCase(), fresh = E.Wallet.createRandom(), g = new E.Contract(S.addr, ABI, GW.signer(S.eth, S.account));
        var expiry = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
        /* the new key waits beside the old one until the contract has it: a refused confirmation changes nothing */
        lsSet(LS.key + a + '.next', fresh.privateKey);
        if (lsGet(LS.key + a + '.next') !== fresh.privateKey) return Promise.reject(Object.assign(new Error('This browser keeps no storage for this site, and the set-up needs it. Leave private mode and try again.'), { plain: true }));
        return g.setSession(fresh.address, expiry, BigInt(cap6)).then(function (tx) { onSent(); return tx.wait(); }).then(function () {
          lsSet(LS.key + a, fresh.privateKey); lsSet(LS.key + a + '.next', null); loadKey();
          S.sess = { key: fresh.address, expiry: expiry, left6: cap6 }; S.fresh.sess = { v: S.sess, t: Date.now() }; S.fresh.gone = null;
        });
      },
      revoke: function (onSent) {
        var g = new E.Contract(S.addr, ABI, GW.signer(S.eth, S.account));
        return g.revokeSession().then(function (tx) { onSent(); return tx.wait(); }).then(function () { S.fresh.gone = { t: Date.now() }; S.fresh.sess = null; });
      },
      refund: function (gameId, onSent) {
        var g = new E.Contract(S.addr, ABI, GW.signer(S.eth, S.account));
        return g.refund(BigInt(gameId)).then(function (tx) { onSent(); return tx.wait(); });
      }
    };
    /* the demo's first-time walk: the same sheets and words, a pretend contract. Nothing is sent, nothing is asked of a wallet. */
    var PRETEND = {
      read: function () { if (S.bal == null) S.bal = S.demoFill; S.hype = 1e16; return Promise.resolve(); },
      readGame: function () { return Promise.resolve(); },
      approve: function (cap6, onSent) { return wait(700).then(onSent).then(function () { return wait(900); }).then(function () { S.allowance = cap6; }); },
      setSession: function (cap6, onSent) { return wait(700).then(onSent).then(function () { return wait(900); }).then(function () { S.key = { address: DEMO_ME, signingKey: null }; S.sess = { key: DEMO_ME, expiry: Date.now() / 1000 + SESSION_DAYS * 86400, left6: cap6 }; }); },
      revoke: function (onSent) { return wait(700).then(onSent).then(function () { return wait(700); }); },
      refund: function (id, onSent) { return wait(500).then(onSent); }
    };
    function readWallet() {
      if (!S.account || (S.demo && !S.walk)) return Promise.resolve();
      return CHAIN.read().then(function () { S.readErr = false; }, function () {
        S.readErr = true;
        clearTimeout(S.readT); S.readT = setTimeout(function () { if (S.readErr && S.account) readWallet().then(o.onChange); }, 5000);
      });
    }
    /* a stake just went in (live): until the wallet is read again, what it took from the USDC, the allowance and the set-up */
    function spent(amount) {
      if (S.demo && !S.walk) return;
      var a6 = Math.round(amount * 1e6);
      if (S.bal != null) S.bal = Math.max(0, cents(S.bal - amount));
      S.allowance = Math.max(0, S.allowance - a6);
      if (S.sess) S.sess.left6 = Math.max(0, S.sess.left6 - a6);
    }
    var readSoonT = 0;
    function readSoon() { clearTimeout(readSoonT); readSoonT = setTimeout(function () { readWallet().then(o.onChange); }, 1200); }
    var subscribed = [];
    function subscribe(eth) {
      if (subscribed.indexOf(eth) >= 0 || typeof eth.on !== 'function') return;
      subscribed.push(eth);
      eth.on('accountsChanged', function (accounts) { if (eth !== S.eth) return; if (!accounts || !accounts.length) disconnect(); else setAccount(eth, accounts[0]); });
      eth.on('chainChanged', function (hex) { if (eth !== S.eth) return; S.chainOk = parseInt(hex, 16) === Number(S.cfg.chainId || 999); o.onChange(); });
    }
    function setAccount(eth, account) {
      S.eth = eth; S.account = E ? E.getAddress(account) : String(account); S.walletName = GW.nameOf(eth); S.bal = S.walk ? S.demoFill : null; S.allowance = 0; S.hype = null; S.sess = null;
      S.fresh = { allow: null, sess: null, gone: null };
      subscribe(eth);
      if (!S.walk) loadKey();
      if (NET && NET.hello) NET.hello();
      if (o.onAccount) o.onAccount();
      return GW.chainOf(eth).then(function (id) { S.chainOk = id === Number(S.cfg.chainId || 999); }, function () { S.chainOk = true; }).then(function () { o.onChange(); return readWallet(); }).then(o.onChange);
    }
    function connect(always) {
      if (!GW) { say('The wallet part of this page did not load. Reload the page.'); o.onChange(); return Promise.resolve(); }
      say('');
      return GW.connect({
        always: !!always, note: 'Pick the wallet to play from. Games play straight from its USDC on HyperEVM: no deposit first.',
        onStep: function (stepName, name) { S.busy = stepName === 'chain' ? 'Switching to HyperEVM…' : 'Confirm in ' + name + '…'; o.onChange(); }
      }).then(function (r) {
        if (!r) return null;
        return setAccount(r.eth, r.account).then(function () { if (r.say && !S.chainOk) say(r.say); });
      }, function (e) { say(e && e.plain ? e.message : describe(e)); }).then(function () { S.busy = ''; o.onChange(); });
    }
    function disconnect() {
      [SET.sh, STOP.sh].forEach(function (s) { if (s && s.isOpen) s.close(); });
      S.account = null; S.eth = null; S.bal = null; S.allowance = 0; S.hype = null; S.sess = null; S.key = null; S.busy = ''; say('');
      if (o.onAccount) o.onAccount();
      o.onChange();
    }
    function toChain() {
      S.busy = 'Switching to HyperEVM…'; say(''); o.onChange();
      GW.toChain(S.eth).then(function () { S.chainOk = true; }, function (e) { say(e && e.plain ? e.message : describe(e)); }).then(function () { S.busy = ''; o.onChange(); });
    }
    /* a game that was opened and never settled: its stake comes back with one wallet confirmation */
    function takeBack(gameId, amount) {
      S.busy = 'Confirm in ' + (S.walletName || 'your wallet') + '…'; say(''); o.onChange();
      return CHAIN.refund(gameId, function () { S.busy = 'Taking it back…'; o.onChange(); }).then(function () {
        say('Your ' + usd(amount) + ' is back in your wallet.', true, 9000);
        return readWallet().then(function () { return true; });
      }, function (e) { say(e && e.plain ? e.message : describe(e)); return false; }).then(function (ok) { S.busy = ''; o.onChange(); return ok; });
    }
    /* the pre-play presses every page shares */
    function press(act) {
      if (act === 'connect') connect(false);
      else if (act === 'chain') toChain();
      else if (act === 'setup') openSetup();
    }

    /* ---- the line over the key: one thing said at a time; a timed one goes by itself ---- */
    function say(text, ok, ttl) {
      S.say = text ? { text: text, ok: !!ok, id: (S.sayId = (S.sayId || 0) + 1) } : null;
      if (text && ttl) { var id = S.sayId; setTimeout(function () { if (S.say && S.say.id === id) { S.say = null; o.onChange(); } }, ttl); }
    }
    /* what the line over the key says about the set-up when nothing else is said */
    function setupWords() {
      if ((S.demo && !S.walk) || !S.account || !S.chainOk || sessionOk(0) || !S.ready) return '';
      return !S.sess || !S.key ? 'One sheet, two wallet confirmations, then no wallet window in a game.' : S.sess.expiry <= Date.now() / 1000 + 120 ? 'This device\'s set-up has run out. One sheet sets it up again.' : 'This device has staked all it was set up for. One sheet sets it up again.';
    }

    /* ---- the top bar and the mode line (crash.js's own) ---- */
    function paintTop() {
      var demoWho = S.demo && !S.walk;
      show(el.who, !!S.account || demoWho);
      if (demoWho) { txt(el.whoAddr, 'Demo'); el.who.setAttribute('aria-label', 'Demo wallet. Menu'); }
      else if (S.account) { txt(el.whoAddr, S.account.slice(0, 4) + '…' + S.account.slice(-4)); el.who.setAttribute('aria-label', 'Wallet ' + S.account + '. Menu'); }
    }
    function paintMode() {
      var m = el.mode;
      if (!m) return;
      if (S.soon) { m.textContent = ''; add(m, [h('b', null, 'Coming soon.'), ' A demo with pretend money.']); show(m, true); }
      else if (S.demo) { txt(m, 'Demo: pretend money. Nothing here is real.'); show(m, true); }
      else show(m, false);
    }
    function gameLink(a) {
      if (!a) return;
      if (!S.demo && isAddr(S.addr)) { a.href = S.cfg.explorerUrl + '/address/' + S.addr; show(a, true); } else show(a, false);
    }

    /* ==== start ==== */
    function fitViewport() {
      var vv = window.visualViewport, r = el.root;
      if (!vv) return;
      var kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)), f = document.activeElement;
      if (kb > 80) { r.style.bottom = 'auto'; r.style.top = vv.offsetTop + 'px'; r.style.height = vv.height + 'px'; if (f && f.tagName === 'INPUT' && f.scrollIntoView) f.scrollIntoView({ block: 'center' }); }
      else { r.style.removeProperty('bottom'); r.style.removeProperty('top'); r.style.removeProperty('height'); }
      if (o.onResize) o.onResize();
    }
    function start(cfg) {
      var q = null;
      try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
      S.cfg = cfg || {};
      /* the game's contract: config.json contracts.<game>; with o.addrKeys (hold'em, games3) the first of those keys that
         names one (contracts.holdem2, the capped contract, once the lead fills it in; else contracts.holdem), and the
         status frame's contract decides between them (followContract) */
      var keys = o.addrKeys || [game];
      if (o.cap && !(q && q.get('demo') === '1') && cfg && cfg.contracts && isAddr(cfg.contracts[o.cap])) { keys = [o.cap]; NETG = o.cap; }
      else if (o.big && !(q && q.get('demo') === '1') && cfg && cfg.contracts && isAddr(cfg.contracts[o.big])) { keys = [o.big]; NETG = o.big; }
      S.addrs = keys.map(function (k) { return cfg && cfg.contracts && isAddr(cfg.contracts[k]) ? cfg.contracts[k].toLowerCase() : ''; }).filter(Boolean);
      S.addr = S.addrs.length ? S.addrs[0] : '';
      if (S.addr && E) { try { S.addr = E.getAddress(S.addr.toLowerCase()); } catch (e) { S.addr = ''; } }
      S.api = cfg && cfg.games && typeof cfg.games.api === 'string' ? cfg.games.api.trim() : '';
      S.soon = !S.addr || !S.api;
      S.demo = !!(S.soon || !E || (q && q.get('demo') === '1'));
      S.walk = !!(S.demo && GW && q && q.get('first') === '1');
      if (GW) GW.init(cfg);
      if (S.demo) {
        var qw = q ? Number(q.get('wallet')) : 0, qb = q ? Number(q.get('bank')) : 0;
        S.demoFill = qw >= 1 && qw <= 1e7 ? Math.floor(qw * 100) / 100 : DEMO_WALLET;
        S.bal = S.walk ? 100 : S.demoFill; S.maxBet = game === 'holdem' ? 250 : 500; S.maxWin = 5000; S.minBet = 1;
        if (S.walk) CHAIN = PRETEND;
        NET = window.ConfettiGamesDemo.connect(game, frame, { me: DEMO_ME, bank: qb >= 100 && qb <= 1e9 ? qb : 0, royal: !!(q && q.get('royal') === '1'), wallet: function () { return S.bal == null ? 0 : S.bal; } });
        NET.send(G.COMMON.hello(game, DEMO_ME));
        pings();
      } else {
        NET = liveNet(S.api);
        CHAIN.readGame().catch(function () { /* the server's state brings them */ }).then(o.onChange);
        setTimeout(function () { GW.restore().then(function (r) { if (r && !S.account) return setAccount(r.eth, r.account); }).catch(function () { /* stay disconnected */ }); }, 250);
        setInterval(function () { if (!document.hidden && S.account) readWallet().then(o.onChange); }, 30000);
      }
      S.booted = true;
      o.onStart();
    }
    /* a game starts while the page is scrolled down to the amount (a small phone): the game comes back into view */
    function showTable() {
      var m = el.main, t = m && m.querySelector('.gm-table'), sc = t && t.scrollTop > 0 ? t : m && m.scrollTop > 0 ? m : null;
      if (!sc) return;
      try { sc.scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' }); } catch (e) { sc.scrollTop = 0; }
    }
    /* on a big screen the keys and the line over them sit under the amount, beside the table, so the table, the amount
       and the press are one look (games2); anywhere else at the foot of the screen, under the thumb */
    var WIDE = null;
    function placeKeys() {
      var cta = el.cta, form = el.form, beside = !!(WIDE && WIDE.matches);
      if (!cta || !form) return;
      if (beside && cta.parentNode !== form) form.appendChild(cta);
      else if (!beside && cta.parentNode !== el.root) el.root.appendChild(cta);
      el.root.classList.toggle('is-beside', beside);
    }
    function boot() {
      ['root:Root', 'main:Main', 'who:Who', 'whoAddr:WhoAddr', 'menu:Menu', 'mode:Mode', 'cta:Cta', 'form:Form'].forEach(function (p) { var kv = p.split(':'); el[kv[0]] = $(P + kv[1]); });
      try { WIDE = window.matchMedia('(min-width: 1280px)'); } catch (e) { WIDE = null; }
      placeKeys();
      if (WIDE) { var onWide = function () { placeKeys(); if (o.onResize) o.onResize(); }; if (WIDE.addEventListener) WIDE.addEventListener('change', onWide); else if (WIDE.addListener) WIDE.addListener(onWide); }
      el.menu.addEventListener('click', openMenu);
      el.who.addEventListener('click', openMenu);
      if (window.visualViewport) { window.visualViewport.addEventListener('resize', fitViewport); window.visualViewport.addEventListener('scroll', fitViewport); }
      document.addEventListener('visibilitychange', function () { if (!document.hidden && !S.demo) readWallet().then(o.onChange); });
      fetch('config.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('config'); return r.json(); }).then(start, function () { start(null); });
    }

    var GS = {
      S: S, el: el, me: me, nextNonce: nextNonce, sign: sign, send: send, gate: gate, problem: problem, room: room, holds: holds, sessionOk: sessionOk,
      walletLine: walletLine, demoMove: demoMove, demoRefill: demoRefill, refillWords: refillWords, spent: spent, readWallet: readWallet, readSoon: readSoon, takeBack: takeBack,
      connect: connect, press: press, openSetup: openSetup, openMenu: openMenu, sheet: sheet, say: say, setupWords: setupWords, serverNow: serverNow,
      paintTop: paintTop, paintMode: paintMode, gameLink: gameLink, boot: boot, describe: describe, showTable: showTable,
      /* (the demo's own switches may hand the page a seed: ?demo=1&royal=1 on hold'em, a hand the table's limit cuts;
         games4: ?big=1 and ?cap=1 on the five, worked out for what the page is about to bet, ctx) */
      playerSeed: function (ctx) { var f = S.demo && NET && NET.forcedSeed ? NET.forcedSeed(ctx) : null; return f || G.randomHex32(); },
      isLive: function () { return !S.demo; }, isDemoMoney: function () { return S.demo && !S.walk; },
      /* games3: what the chain records of a hand the table's limit cut (the capped hold'em's own views): {shortfall, payCap}
         as BigInt, or null in the demo or when the chain does not answer */
      readCut: function (gameId) {
        if (S.demo || !E || !isAddr(S.addr)) return Promise.resolve(null);
        var c = new E.Contract(S.addr, ['function shortfallOf(uint256) view returns (uint256)', 'function payCapOf(uint256) view returns (uint256)'], rpc());
        return Promise.all([c.shortfallOf(BigInt(gameId)), c.payCapOf(BigInt(gameId))]).then(function (v) { return { shortfall: BigInt(v[0]), payCap: BigInt(v[1]) }; }, function () { return null; });
      },
      /* games4: the same record on the five games' contracts (section J.0: shortfallOf), read alone: {shortfall} as BigInt,
         or null in the demo or when the chain does not answer */
      readOwed: function (gameId) {
        if (S.demo || !E || !isAddr(S.addr)) return Promise.resolve(null);
        var c = new E.Contract(S.addr, ['function shortfallOf(uint256) view returns (uint256)'], rpc());
        return c.shortfallOf(BigInt(gameId)).then(function (v) { return { shortfall: BigInt(v) }; }, function () { return null; });
      }
    };
    return GS;
  }

  window.ConfettiGameSession = {
    create: create, GAMES: GAMES,
    util: { $: $, add: add, h: h, btn: btn, txt: txt, show: show, lsGet: lsGet, lsSet: lsSet, reduced: reduced, isAddr: isAddr, usd: usd, usdShort: usdShort, from6: from6, to6: to6, short: short, wait: wait, cents: cents, perf: perf,
      floorCents: floorCents, paintChips: paintChips, paintMost: paintMost, placeLines: placeLines }
  };
})();
