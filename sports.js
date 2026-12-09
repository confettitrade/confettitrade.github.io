/* confetti_ — sports.js
   The sportsbook page (sports.html), in the approved mockup's look (confetti_games/out/SPORTSBOOK/mockup.html).

   - the config: config.json contracts.sportsbook and games.api (the casino's host; the sportsbook service answers on
     /sports/*). Either empty, or ?demo=1: a labelled demo with sample games, run by a pretend book in this page that
     answers the same frames as the real one, so everything above the socket is the same code for both.
   - the service and the frames: INTERFACE.md (confetti_games/out/SPORTSBOOK), version 1: hello, ping, quote, bet,
     mybets, watch in; board, book, odds, score, quote, accepted, placed, refused, settled, mybets, status out.
   - the money: every amount is USDC micro-units as a string; a bet is taken only when the book can pay it in full (the
     owner's rule: "once its out its done and you shut it off"), so a closed book says so and takes nothing.
   - the wallet (gamewallet.js) and the set-up, once per wallet, as the casino does: allow USDC, then let a key kept in
     this browser place bets (setSession); every bet is then signed here by that key (EIP-712, "ConfettiSportsbook"), no
     wallet window, and the book's operator puts it on chain. */
(function () {
  'use strict';

  var E = window.ethers, GW = window.ConfettiGameWallet || null;
  var DEMO_ME = '0xDE00000000000000000000000000000000000001', DEMO_BOOK = '0xDE000000000000000000000000000000000000C9';
  var BUDGETS = [100, 500, 2500, 10000], SESSION_DAYS = 30;
  var ABI = [
    'function sessions(address player) view returns (address key, uint64 expiry, uint256 stakeLeft)',
    'function setSession(address key, uint64 expiry, uint256 maxStakeTotal)', 'function revokeSession()'
  ];
  var ERC20 = ['function balanceOf(address) view returns (uint256)', 'function allowance(address owner, address spender) view returns (uint256)', 'function approve(address spender, uint256 amount) returns (bool)'];
  var LS = { key: 'confetti.sports.session.', nonce: 'confetti.sports.nonce.', fmt: 'confetti.sports.fmt', stake: 'confetti.sports.stake' };
  var M = { ML: 0, RES: 1, SP: 2, TOT: 3 }, SD = { HOME: 0, AWAY: 1, DRAW: 2, OVER: 3, UNDER: 4 };
  var GAMES = [
    ['Coin flip', 'flip.html'], ['Crash', 'crash.html'], ['Plinko', 'plinko.html'], ['Blackjack', 'blackjack.html'], ['Hold’em', 'holdem.html'],
    ['Roulette', 'roulette.html'], ['Baccarat', 'baccarat.html'], ['Slots', 'slots.html'], ['Mines', 'mines.html'], ['Craps', 'craps.html']
  ];

  /* ---- small things ---- */
  function $(id) { return document.getElementById(id); }
  function add(n, kids) { (Array.isArray(kids) ? kids : [kids]).forEach(function (k) { if (k == null || k === false) return; n.appendChild(typeof k === 'object' ? k : document.createTextNode(String(k))); }); return n; }
  function h(tag, cls, kids) { var n = document.createElement(tag); if (cls) n.className = cls; if (kids != null) add(n, kids); return n; }
  function btn(cls, kids, fn) { var b = h('button', cls, kids); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
  function txt(n, s) { if (n && n.textContent !== s) n.textContent = s; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function isAddr(a) { return typeof a === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a) && !/^0x0{40}$/.test(a); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  var NF2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function usd(n) { return '$' + NF2.format(Math.abs(n)); }
  /* what a win pays is never shown more than it is: down to the cent */
  function usdDown(n) { return usd(Math.floor(n * 100 + 1e-7) / 100); }
  function usdShort(n) { return Math.abs(n - Math.round(n)) < 0.005 ? '$' + Math.round(n).toLocaleString('en-US') : usd(n); }
  function from6(v) { return Number(v) / 1e6; }
  function to6(n) { return String(Math.round(n * 1e6)); }
  function short(a) { return a ? a.slice(0, 6) + '…' + a.slice(-4) : ''; }

  /* ---- odds ---- */
  function decOf(oddsE6) { return Number(oddsE6) / 1e6; }
  function amOf(oddsE6) { var d = decOf(oddsE6); return d >= 2 ? Math.round((d - 1) * 100) : -Math.round(100 / (d - 1)); }
  function oddsText(oddsE6) { if (S.fmt === 'dec') return decOf(oddsE6).toFixed(2); var a = amOf(oddsE6); return a > 0 ? '+' + a : '−' + (-a); }
  function lineText(line, signed) { var v = Number(line) / 10, s = (Math.abs(v) % 1 ? Math.abs(v).toFixed(1) : String(Math.abs(v))); return signed ? (v > 0 ? '+' : v < 0 ? '-' : '') + s : s; }
  /* what a win pays, the stake included, exactly as the contract works it out (INTERFACE 5.3) */
  function payout6(stake6, legs) { var p = BigInt(stake6); legs.forEach(function (l) { p = p * BigInt(l.oddsE6) / 1000000n; }); return p; }

  /* ---- state ---- */
  var S = {
    cfg: null, demo: true, soon: false, addr: '', api: '', host: '', ready: false, netDown: false,
    account: null, eth: null, walletName: '', chainOk: true, bal: null, allowance: 0, sess: null, key: null, hype: null, readErr: false,
    board: null, events: {}, sports: [], book: null, feedOk: true, bets: [], betsFor: '', pending: [],
    tab: 'today', sport: 'all', fmt: lsGet(LS.fmt) === 'dec' ? 'dec' : 'us', view: 'list', game: null,
    picks: [], kind: 'single', stake: lsGet(LS.stake) || '10', quotes: {}, qseq: 0, busy: '', say: null, slipOn: false
  };
  var NET = null, el = {};

  /* ==== the events ==== */
  function ev(id) { return S.events[String(id).toLowerCase()] || null; }
  function teamName(e, side) { return side === SD.HOME ? e.home.name : e.away.name; }
  /* the books' own order: soccer and fights home first ("Real Madrid vs Bayern"), the American leagues away at home */
  function homeFirst(e) { return isSoccer(e) || isFight(e); }
  function title(e) { return e.home && e.away ? (homeFirst(e) ? e.home.name + ' vs ' + e.away.name : e.away.name + ' at ' + e.home.name) : 'A game'; }
  /* soccer: a three-way result on the board, or (a finished game whose markets are gone) its sport */
  var SOCCER = /^(epl|ucl|uel|laliga|la_liga|seriea|serie_a|bundesliga|ligue1|ligue_1|mls|soccer|football_.*)$/i;
  function isSoccer(e) { return (e.markets || []).some(function (m) { return m.market === M.RES; }) || SOCCER.test(String(e.sport || '')); }
  function isFight(e) { var k = String(e.sport || '').toLowerCase(); return k === 'ufc' || k === 'mma' || k === 'boxing'; }
  function mkt(e, m) { var r = null; (e.markets || []).forEach(function (x) { if (x.market === m) r = x; }); return r; }
  function pickOf(e, m, side) { var x = mkt(e, m), r = null; if (x) (x.picks || []).forEach(function (p) { if (p.side === side) r = p; }); return r; }
  function sportName(key) { var r = key; S.sports.forEach(function (s) { if (s.key === key) r = s.name; }); return String(r || '').toUpperCase() === String(r) ? r : r; }
  function legLabel(l) {
    var e = ev(l.eventId), m = Number(l.market), s = Number(l.side);
    if (!e) return m === M.TOT ? (s === SD.OVER ? 'Over ' : 'Under ') + lineText(l.line) : 'A pick';
    if (m === M.TOT) return (s === SD.OVER ? 'Over ' : 'Under ') + lineText(l.line) + (isSoccer(e) ? ' goals' : '');
    if (s === SD.DRAW) return 'Draw';
    if (m === M.SP) return teamName(e, s) + ' ' + lineText(l.line, true);
    return teamName(e, s) + ' to win';
  }
  function whenWords(e) {
    if (e.status === 'live') return null;
    var d = new Date(Number(e.startsAt) * 1000), now = new Date(), t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    var day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(), dd = Math.floor((d.getTime() - day0) / 86400000);
    if (e.status === 'final') return 'Final';
    if (e.status === 'postponed') return 'Postponed';
    if (e.status === 'cancelled') return 'Called off';
    return dd === 0 ? 'Today ' + t : dd === 1 ? 'Tomorrow ' + t : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ', ' + t;
  }
  function dayOf(e) {
    if (e.status === 'live') return 'live';
    var d = new Date(Number(e.startsAt) * 1000), now = new Date(), day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var dd = Math.floor((d.getTime() - day0) / 86400000);
    return dd <= 0 ? 'today' : dd === 1 ? 'tomorrow' : 'later';
  }
  function takeBoard(m) {
    S.board = m; S.sports = (m.sports || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    (m.events || []).forEach(function (e) { S.events[String(e.eventId).toLowerCase()] = e; });
    if (m.book) S.book = m.book;
    S.ready = true;
    prune();
  }
  /* a pick whose game closed or whose price is gone leaves the slip, said once */
  function prune() {
    var gone = 0;
    S.picks = S.picks.filter(function (p) {
      var e = ev(p.eventId), x = e && pickOf(e, p.market, p.side);
      if (!e || !e.open || !x || !openMarket(e, p.market)) { gone++; return false; }
      if (x.oddsE6 !== p.oddsE6 || x.line !== p.line) { p.oddsE6 = x.oddsE6; p.line = x.line; p.moved = true; }
      return true;
    });
    if (gone) say(gone === 1 ? 'A pick left your slip: its game is closed for betting.' : gone + ' picks left your slip: their games are closed for betting.');
  }
  function openMarket(e, m) { var x = mkt(e, m); return !!(x && x.open !== false); }

  /* ==== the socket (live) ==== */
  function liveNet() {
    var ws = null, tries = 0, timer = 0;
    function open() {
      try { ws = new WebSocket('wss://' + S.host + '/sports/ws'); } catch (e) { retry(); return; }
      ws.onopen = function () { tries = 0; S.netDown = false; hello(); if (PLACE.left > 0) { PLACE.lost = true; setTimeout(askMine, 3000); setTimeout(askMine, 9000); } clearInterval(timer); timer = setInterval(function () { if (!document.hidden) send({ t: 'ping', id: Date.now() }); }, 15000); paint(); };
      ws.onmessage = function (m) { var f = null; try { f = JSON.parse(m.data); } catch (e) { f = null; } if (f && f.t) frame(f); };
      ws.onclose = function () { retry(); };
      ws.onerror = function () { try { ws.close(); } catch (e) { /* closing */ } };
    }
    function retry() { S.netDown = true; paint(); setTimeout(open, Math.min(8000, 500 * Math.pow(2, tries++))); }
    function send(m) { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(m)); return true; } return false; }
    function hello() { send(S.account ? { t: 'hello', player: S.account.toLowerCase() } : { t: 'hello' }); }
    fetch('https://' + S.host + '/sports/board', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (m) { if (m && !S.ready) frame(Object.assign({ t: 'board' }, m)); }).catch(function () { /* the socket brings it */ });
    open();
    return { send: send, hello: hello };
  }
  /* false only when the live socket is not open (the demo book always takes a frame) */
  function send(m) { return !!NET && NET.send(m) !== false; }

  /* ==== every frame, from either book ==== */
  function frame(m) {
    /* the book's clock against this device's (board, status and pong frames carry serverMs): a quote's deadline is on
       the book's clock, and a device whose own clock runs fast or slow must not find every quote too old */
    if (m.serverMs != null && isFinite(Number(m.serverMs))) S.clockMs = Number(m.serverMs) - Date.now();
    if (m.t === 'board') { takeBoard(m); }
    else if (m.t === 'book') { S.book = m; }
    else if (m.t === 'odds') { var e = ev(m.eventId); if (e) { e.markets = m.markets || e.markets; e.open = !!m.open; prune(); requote(); } }
    else if (m.t === 'score') { var e2 = ev(m.eventId); if (e2) { e2.status = m.status || e2.status; e2.score = m.score || e2.score; } }
    else if (m.t === 'status') { S.feedOk = m.feedOk !== false; }
    else if (m.t === 'mybets') { if (!S.account || String(m.player).toLowerCase() === S.account.toLowerCase() || S.demo) { S.bets = m.bets || []; S.betsFor = m.player; fetchUnknown(); reconcile(); seePending(m.pending); } }
    else if (m.t === 'quote') { takeQuote(m); }
    else if (m.t === 'accepted') { if (flightOf(m) != null) { S.busy = 'Placing your bet…'; armWatch(); } }
    else if (m.t === 'placed') { placed(m); }
    else if (m.t === 'refused') { refused(m); }
    else if (m.t === 'settled') { settled(m); }
    else if (m.t === 'error') { /* a frame the server could not read: nothing a player did */ }
    paint();
  }
  /* a bet names a game this page has not seen (an old bet): its names come from /sports/event */
  var asked = {};
  function fetchUnknown() {
    if (S.demo) return;
    S.bets.forEach(function (b) {
      (b.legs || []).forEach(function (l) {
        var id = String(l.eventId).toLowerCase();
        if (S.events[id] || asked[id]) return;
        asked[id] = 1;
        fetch('https://' + S.host + '/sports/event/' + id, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (m) { if (m && m.event) { S.events[id] = m.event; paint(); } }).catch(function () { /* the label stays plain */ });
      });
    });
  }

  /* ==== the slip: quotes ==== */
  function stakeNum() { var n = parseFloat(S.stake); return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0; }
  function legOf(p) { var e = ev(p.eventId); return { eventId: p.eventId, startsAt: Number(e ? e.startsAt : p.startsAt), market: p.market, side: p.side, line: p.line, oddsE6: p.oddsE6 }; }
  function parlayOk() { var seen = {}, ok = true; S.picks.forEach(function (p) { var k = String(p.eventId).toLowerCase(); if (seen[k]) ok = false; seen[k] = 1; }); return ok; }
  function isParlay() { return S.kind === 'parlay' && S.picks.length > 1; }
  /* the bets this slip makes: one parlay, or one single per pick */
  function slipBets() { return isParlay() ? [S.picks.slice()] : S.picks.map(function (p) { return [p]; }); }
  function betKey(picks) { return picks.map(function (p) { return p.eventId + ':' + p.market + ':' + p.side + ':' + p.line; }).join('|'); }
  var QT = 0;
  function requote() { clearTimeout(QT); QT = setTimeout(quoteAll, 250); }
  function quoteAll() {
    var st = stakeNum(); if (!st || !S.picks.length) return;
    if (isParlay() && !parlayOk()) return;
    slipBets().forEach(function (picks) {
      var qid = 'q' + (++S.qseq), k = betKey(picks);
      S.quotes[k] = Object.assign({}, S.quotes[k] || {}, { qid: qid, asked: to6(st), waiting: true });
      send({ t: 'quote', qid: qid, legs: picks.map(function (p) { return { eventId: p.eventId, market: p.market, side: p.side, line: p.line }; }), stake: to6(st) });
    });
  }
  function quoteFor(picks) { var q = S.quotes[betKey(picks)]; return q && q.asked === to6(stakeNum()) ? q : null; }
  function takeQuote(m) {
    Object.keys(S.quotes).forEach(function (k) {
      var q = S.quotes[k]; if (q.qid !== m.qid) return;
      q.waiting = false; q.legs = m.legs; q.payout = m.payout; q.deadline = Number(m.deadline); q.maxStake = m.maxStake; q.stake = m.stake; q.got = Date.now(); q.why = '';
      /* the price the book gives now: the slip shows it */
      (m.legs || []).forEach(function (l) { S.picks.forEach(function (p) { if (String(p.eventId).toLowerCase() === String(l.eventId).toLowerCase() && p.market === l.market && p.side === l.side) { if (p.oddsE6 !== l.oddsE6 || p.line !== l.line) p.moved = true; p.oddsE6 = l.oddsE6; p.line = l.line; } }); });
    });
    /* a press that is waiting for this price goes on as soon as every bet of the slip has its own */
    if (S.busy === 'Getting the price…' && S.picks.length && slipBets().every(function (picks) { var q = quoteFor(picks); return !!q && !q.waiting && q.payout != null; })) setTimeout(afterPrice, 0);
  }
  function quoteRefused(m) {
    var hit = false;
    Object.keys(S.quotes).forEach(function (k) { var q = S.quotes[k]; if (q.qid === m.qid) { hit = true; q.waiting = false; q.why = m.why; q.code = m.code; q.maxStake = m.maxStake; q.payout = null; } });
    return hit;
  }
  /* what the slip pays in all, the book's figure when every bet has its quote, else worked out here */
  function paysNow() {
    var st = stakeNum(); if (!st || !S.picks.length) return 0;
    var all = 0;
    slipBets().forEach(function (picks) { var q = quoteFor(picks); all += q && q.payout != null ? from6(q.payout) : from6(payout6(to6(st), picks.map(legOf))); });
    return all;
  }
  function stakeAll() { var st = stakeNum(); return isParlay() ? st : st * S.picks.length; }
  /* the one line under the picks: why this slip cannot go now, or nothing */
  function slipWhy() {
    var st = stakeNum(), b = S.book;
    if (b && b.closed) return { why: 'This book is closed for now.', key: 'This book is closed for now', closed: true };
    if (!S.feedOk) return { why: 'Prices are paused for a moment. Bets open again when they come back.', key: 'Prices paused' };
    if (isParlay() && !parlayOk()) return { why: 'A parlay can’t have two picks from the same game. Remove one, or bet them as singles.', key: 'Two picks from one game' };
    if (!st) return { why: '', key: 'Type a stake', quiet: true };
    if (b && b.minStake && st < from6(b.minStake) - 1e-9) return { why: 'The least a bet may be is ' + usd(from6(b.minStake)) + '.', key: 'The least is ' + usdShort(from6(b.minStake)) };
    var cap = null, refusedWhy = '';
    slipBets().forEach(function (picks) {
      var q = quoteFor(picks);
      if (q && q.maxStake != null && from6(q.maxStake) + 1e-9 < st) cap = cap == null ? from6(q.maxStake) : Math.min(cap, from6(q.maxStake));
      if (q && q.why && !refusedWhy) refusedWhy = q.why;
    });
    if (cap != null) return cap > 0 ? { why: 'The book can take up to ' + usd(cap) + (isParlay() || S.picks.length < 2 ? ' on this bet' : ' on each of these') + ' right now.', key: 'Bet ' + usdShort(Math.floor(cap * 100) / 100), cap: Math.floor(cap * 100) / 100 } : { why: 'The book can’t take this bet right now: it’s at its limit on this game.', key: 'Not right now' };
    if (refusedWhy) return { why: capital(refusedWhy) + '.', key: 'Not right now' };
    if (S.bal != null && !(S.demo) && stakeAll() > S.bal + 1e-9) return { why: (S.walletName || 'Your wallet') + ' holds ' + usd(S.bal) + ' of USDC on HyperEVM.', key: 'Not enough USDC' };
    return null;
  }
  function capital(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }

  /* ==== placing ==== */
  var PLACE = { q: {}, left: 0, okN: 0 }, DONE = {};
  /* THE BET ON ITS WAY THAT A FRAME IS ABOUT: BY THE BET'S NONCE when the frame carries one. Two tabs of one wallet
     count the same q1, q2, ..., and after a dropped connection the book hands each of them the wallet's kept answers:
     a qid is then no proof that an answer is this page's; a nonce is one bet's alone. Only a frame with no nonce is
     matched by this page's own qid. Returns the key of PLACE.q, or null: not a bet this page has on its way. */
  function hasNonce(m) { return !!m && m.nonce != null && m.nonce !== ''; }
  /* a nonce is a number, whatever its text ("01" is 1): one name for it here */
  function nk(x) { var s = String(x).trim(); return /^\d+$/.test(s) ? s.replace(/^0+(?=\d)/, '') : s; }
  function flightOf(m) {
    if (hasNonce(m)) { var n = nk(m.nonce), hit = null; Object.keys(PLACE.q).forEach(function (k) { if (PLACE.q[k].nonce === n) hit = k; }); return hit; }
    return m && m.qid != null && PLACE.q[m.qid] ? String(m.qid) : null;
  }
  function nextNonce() { var who = (me() || '').toLowerCase(), last = Number(lsGet(LS.nonce + who) || 0), n = Math.max(Date.now(), last + 1); lsSet(LS.nonce + who, String(n)); return String(n); }
  function me() { return S.demo && !S.account ? DEMO_ME : S.account; }
  var TYPES = {
    Leg: [{ name: 'eventId', type: 'bytes32' }, { name: 'startsAt', type: 'uint64' }, { name: 'market', type: 'uint8' }, { name: 'side', type: 'uint8' }, { name: 'line', type: 'int32' }, { name: 'oddsE6', type: 'uint32' }],
    Bet: [{ name: 'player', type: 'address' }, { name: 'stake', type: 'uint256' }, { name: 'legs', type: 'Leg[]' }, { name: 'deadline', type: 'uint64' }, { name: 'nonce', type: 'uint64' }]
  };
  function signBet(v) {
    if (S.demo || !S.key || !E) return '0x';
    var dom = { name: 'ConfettiSportsbook', version: '1', chainId: Number(S.cfg.chainId || 999), verifyingContract: S.addr };
    var d = E.TypedDataEncoder.hash(dom, TYPES, v);
    return S.key.signingKey.sign(d).serialized;
  }
  /* `again`: the same press going on by itself with the price it asked for (afterPrice); never a second asking */
  function place(again) {
    var why = slipWhy();
    if (why && why.cap && !again) { S.stake = String(why.cap); lsSet(LS.stake, S.stake); requote(); paint(); return; }
    if (why) { if (again) paint(); return; }
    var g = gate(); if (g) { press(g.act); return; }
    var bets = slipBets(), now = Math.floor((Date.now() + (S.clockMs || 0)) / 1000), stale = false;
    /* a price is asked again when it is older here than the book honours one less two seconds (the book frame's
       quoteTtlS when it carries it; else 8 s: the book honours 10), or when fewer than `margin` seconds are left on its
       deadline by the book's own clock: the book turns away a bet with less than 3 s left (its sendMarginS, read from
       the frame when it is there) and counts in whole seconds, so one more second is kept for the way there */
    var ageMs = quoteAgeMs(), margin = sendMargin() + 1;
    bets.forEach(function (picks) { var q = quoteFor(picks); if (!q || q.payout == null || q.deadline - margin < now || Date.now() - (q.got || 0) > ageMs) stale = true; });
    if (stale) {
      if (again) { S.busy = ''; say('The book did not answer with a price. Try again in a moment.'); paint(); return; }
      S.picks.forEach(function (x) { x.moved = false; });
      S.busy = 'Getting the price…'; quoteAll(); paint();
      /* the fresh price, then the same press goes on by itself: as soon as every bet of the slip has its price
         (takeQuote), 1.5 s at most; unless the price moved: then the player sees it first */
      clearTimeout(PLACE.gt); PLACE.gt = setTimeout(afterPrice, 1500);
      return;
    }
    S.busy = 'Placing your bet…'; say('');
    PLACE.q = {}; PLACE.left = bets.length; PLACE.okN = 0; PLACE.picks = S.picks.slice(); PLACE.payTotal = 0; PLACE.lost = false;
    var known = {}; S.bets.forEach(function (b) { known[String(b.betId)] = 1; });
    bets.forEach(function (picks) {
      var q = quoteFor(picks), nonce = nextNonce(), player = (me() || '').toLowerCase();
      var v = { player: player, stake: q.stake, legs: q.legs.map(function (l) { return { eventId: l.eventId, startsAt: String(l.startsAt), market: l.market, side: l.side, line: l.line, oddsE6: l.oddsE6 }; }), deadline: String(q.deadline), nonce: nonce };
      PLACE.q[q.qid] = { picks: picks, payout: q.payout, nonce: nk(nonce), sent: { stake: String(q.stake), legs: q.legs, at: now, known: known } };
      /* the player rides in the frame too: the service reads it there (INTERFACE.md 4.1 leaves it out of the list) */
      if (!send({ t: 'bet', qid: q.qid, nonce: nonce, player: player, stake: q.stake, legs: q.legs, deadline: q.deadline, sig: signBet(v) })) { delete PLACE.q[q.qid]; PLACE.left--; }
    });
    /* the connection was down at the press: nothing went, and the key says so at once */
    if (PLACE.left <= 0) { S.busy = ''; say('The book is out of reach for a moment. Nothing was sent. Try again.'); }
    else armWatch();
    paint();
  }
  /* A bet whose answer never comes (the connection dropped while it was on its way) must not leave the key on
     "Placing your bet…" for good. After 25 s the key comes back with a word to look in My bets first (a bet is dead
     by then if it is not on the chain: its price lasts 10 s). From then on, or from the moment the connection came
     back, a bet found in the player's own list (reconcile, on every list the book sends: same stake, same picks at the
     same prices, placed after it was sent, not one already listed) leaves the slip exactly as a placed one does. */
  var WATCH = 0;
  function armWatch() { clearTimeout(WATCH); WATCH = setTimeout(unstick, 25000); }
  function askList() { return (S.account || S.demo) ? send({ t: 'mybets', player: (me() || '').toLowerCase() }) : false; }
  function askMine() { return PLACE.left > 0 && askList(); }
  /* 25 s with no answer: the book is asked for the player's list first (a bet found there is placed; one the book
     says is still on its way keeps the key and starts the watch again: seePending). Only when neither comes back in
     2.5 s, or the book is out of reach, does the key come back with the word to look in My bets. */
  function unstick() {
    if (PLACE.left <= 0 || S.busy !== 'Placing your bet…') return;
    PLACE.lost = true;
    if (askMine()) { clearTimeout(WATCH); WATCH = setTimeout(giveUp, 2500); } else giveUp();
  }
  function giveUp() {
    if (PLACE.left <= 0 || S.busy !== 'Placing your bet…') return;
    S.busy = ''; say('The book has not confirmed that bet. Look in My bets before you place it again.');
    paint();
  }
  function sameLegs(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (String(a[i].eventId).toLowerCase() !== String(b[i].eventId).toLowerCase() || Number(a[i].market) !== Number(b[i].market) || Number(a[i].side) !== Number(b[i].side) || Number(a[i].line) !== Number(b[i].line) || Number(a[i].oddsE6) !== Number(b[i].oddsE6)) return false;
    }
    return true;
  }
  function reconcile() {
    if (PLACE.left <= 0) return;
    Object.keys(PLACE.q).forEach(function (qid) {
      var p = PLACE.q[qid], hit = null; if (!p || !p.sent) return;
      S.bets.forEach(function (b) {
        if (hit) return;
        if (hasNonce(b)) { if (nk(b.nonce) === p.nonce) hit = b; return; }     /* the list names each bet's nonce: exact, at any time */
        /* a list without nonces: only for a bet whose answer is overdue or whose connection dropped, and by what the bet is */
        if (!PLACE.lost || p.sent.known[String(b.betId)] || String(b.stake) !== p.sent.stake || Number(b.placedAt) < p.sent.at - 3) return;
        if (sameLegs(b.legs, p.sent.legs)) hit = b;
      });
      if (!hit) return;
      if (S.say && /has not confirmed/.test(S.say.text)) say('');
      placed({ qid: qid, stake: hit.stake, payout: hit.payout });
    });
  }
  function afterPrice() {
    clearTimeout(PLACE.gt);
    if (S.busy !== 'Getting the price…') return;
    S.busy = '';
    if (S.picks.some(function (x) { return x.moved; })) { say('The price moved. Check the new price and place it again.'); paint(); return; }
    place(true);
  }
  function quoteAgeMs() { var t = S.book ? Number(S.book.quoteTtlS) : NaN; return isFinite(t) && t > 2 ? (t - 2) * 1000 : 8000; }
  function sendMargin() { var t = S.book ? Number(S.book.sendMarginS) : NaN; return isFinite(t) && t >= 0 && t <= 30 ? t : 3; }
  /* the wallet's bets still on their way, by the book's own word (the new service's list carries `pending`): one this
     page sent (matched by its nonce) keeps the key on "Placing your bet…" and the watch starts again; none of them is
     ever a new bet here (My bets shows them as on their way) */
  function seePending(list) {
    var mine = false, all = [];
    (Array.isArray(list) ? list : []).forEach(function (x) { if (!x || typeof x !== 'object' || !hasNonce(x)) return; all.push(x); if (flightOf({ nonce: x.nonce }) != null) mine = true; });
    S.pending = all;
    if (mine) { S.busy = 'Placing your bet…'; if (S.say && /has not confirmed/.test(S.say.text)) say(''); armWatch(); }
  }
  function dropPending(nonce) { if (nonce != null && S.pending && S.pending.length) S.pending = S.pending.filter(function (x) { return nk(x.nonce) !== nk(nonce); }); }
  function placed(m) {
    var k = flightOf(m);
    if (k == null) {
      /* not a bet this page has on its way: another page's bet of this wallet, or an answer said a second time. Nothing
         changes here; another page's bet shows in My bets (the list is asked once for it) */
      if (!hasNonce(m)) return;
      var n = nk(m.nonce), was = DONE[n];
      if (!was) { DONE[n] = 1; dropPending(n); askList(); return; }
      /* the one answer that is not the same answer again: a bet of this page the book called not placed, and now
         says is on the book after all. The player is told, and its picks leave the slip when they are still in it
         and no other bet of this page is on its way with them */
      if (was !== 1 && was.picks) {
        DONE[n] = 1; dropPending(n);
        if (PLACE.left <= 0 && S.busy !== 'Placing your bet…') { S.picks = S.picks.filter(function (x) { return was.picks.indexOf(x) < 0; }); say(''); if (!S.picks.length) openSlip(false); }
        spent(from6(m.stake)); toast('Bet placed'); askList(); readSoon();
      }
      return;
    }
    var p = PLACE.q[k];
    delete PLACE.q[k]; if (p.nonce) { DONE[p.nonce] = 1; dropPending(p.nonce); } PLACE.left--; PLACE.okN++; PLACE.payTotal += from6(m.payout || 0);
    /* only the very picks that went into this bet leave the slip: the "placed" word can come after the player has
       tapped the same price again for a new bet, and that new pick (a new object, same id) must stay */
    S.picks = S.picks.filter(function (x) { return p.picks.indexOf(x) < 0; });
    spent(from6(m.stake));
    if (PLACE.left <= 0) {
      S.busy = ''; clearTimeout(WATCH); if (!S.picks.length) openSlip(false);
      toast(PLACE.okN > 1 ? PLACE.okN + ' bets placed' : 'Bet placed');
      askList();
      readSoon();
    }
  }
  function refused(m) {
    var k = flightOf(m);
    if (k != null) {
      var p = PLACE.q[k];
      delete PLACE.q[k]; if (p.nonce) { DONE[p.nonce] = { picks: p.picks }; dropPending(p.nonce); } PLACE.left--;
      if (Number(m.code) === 3 && m.legs) { takeQuote({ qid: k, legs: m.legs, payout: null }); say('The price moved. Check the new price and place it again.'); requote(); }
      else if (Number(m.code) === 12) { say('That price was a moment old. Here it is again: place it once more.'); requote(); }
      else if (Number(m.code) === 5 || Number(m.code) === 8) { S.sess = null; say('This device’s set-up has run out. One sheet sets it up again.'); }
      else say(capital(m.why || 'that bet was not taken') + '.' + (m.maxStake != null && (Number(m.code) === 2 || Number(m.code) === 9 || Number(m.code) === 10) ? ' The most it can take now is ' + usd(from6(m.maxStake)) + '.' : ''));
      if (PLACE.left <= 0) { S.busy = ''; clearTimeout(WATCH); if (PLACE.okN) { toast(PLACE.okN > 1 ? PLACE.okN + ' bets placed' : 'Bet placed'); askList(); } }
      return;
    }
    /* a refusal that names a nonce is about a BET, and not one this page has on its way (another page's bet of this
       wallet, or an answer said a second time): it is no word about the price on this slip, and nothing changes here */
    if (hasNonce(m)) { var n = nk(m.nonce); if (!DONE[n]) { DONE[n] = 1; if (S.pending && S.pending.length) { dropPending(n); askList(); } } return; }
    quoteRefused(m);
  }
  function settled(m) {
    var found = false;
    S.bets.forEach(function (b) { if (String(b.betId) === String(m.betId)) { found = true; b.state = m.result; b.paid = m.paid; b.legs = m.legs || b.legs; b.settleTx = m.txHash; } });
    if (!found && (S.account || S.demo)) send({ t: 'mybets', player: (me() || '').toLowerCase() });
    if (m.result === 'won') { toast('A bet won: ' + usdDown(from6(m.paid)) + ' paid'); winConfetti(m); }
    readSoon();
  }
  /* a bet of yours paid: the win's confetti (confetti-fx.js), sized by what it paid over its stake */
  function winConfetti(m) {
    var b = S.bets.filter(function (x) { return String(x.betId) === String(m.betId); })[0], paid = from6(m.paid || 0), stake = b ? from6(b.stake || 0) : 0;
    try { if (window.ConfettiFX) window.ConfettiFX.win({ net: stake > 0 ? paid - stake : paid, stake: stake, at: el.toast }); } catch (e) { /* the page goes on */ }
  }

  /* ==== the wallet and the set-up (live) ==== */
  var RPC = null;
  function rpc() { return RPC || (RPC = new E.JsonRpcProvider(S.cfg.rpcUrl, Number(S.cfg.chainId || 999), { staticNetwork: true, batchMaxCount: Number(S.cfg.rpcBatchMaxCount) || 1 })); }
  function bookC(runner) { return new E.Contract(S.addr, ABI, runner || rpc()); }
  function usdcC(runner) { return new E.Contract(S.cfg.contracts.usdc, ERC20, runner || rpc()); }
  function loadKey() {
    S.key = null; if (!S.account || !E) return;
    var pk = lsGet(LS.key + S.account.toLowerCase());
    if (pk && /^0x[0-9a-fA-F]{64}$/.test(pk)) { try { S.key = new E.Wallet(pk); } catch (e) { S.key = null; } }
  }
  function readWallet() {
    if (!S.account || S.demo) return Promise.resolve();
    var a = S.account, cap = function (v) { return Number(v > 9007199254740991n ? 9007199254740991n : v); };
    return Promise.all([usdcC().balanceOf(a), usdcC().allowance(a, S.addr), bookC().sessions(a), rpc().getBalance(a)]).then(function (v) {
      if (a !== S.account) return;
      S.bal = from6(v[0]); S.allowance = cap(v[1]); S.hype = cap(v[3]);
      S.sess = /^0x0{40}$/.test(String(v[2].key)) ? null : { key: String(v[2].key), expiry: Number(v[2].expiry), left6: cap(v[2].stakeLeft) };
      if (S.fresh && Date.now() - S.fresh.t < 20000) { S.allowance = Math.max(S.allowance, S.fresh.allow || 0); if (S.fresh.sess) S.sess = S.fresh.sess; }
      S.readErr = false;
    }, function () { S.readErr = true; });
  }
  var RS = 0;
  function readSoon() { clearTimeout(RS); RS = setTimeout(function () { readWallet().then(paint); }, 1500); }
  function spent(amount) {
    if (S.demo) { if (S.bal != null) S.bal = Math.max(0, S.bal - amount); return; }
    var a6 = Math.round(amount * 1e6);
    if (S.bal != null) S.bal = Math.max(0, S.bal - amount);
    S.allowance = Math.max(0, S.allowance - a6);
    if (S.sess) S.sess.left6 = Math.max(0, S.sess.left6 - a6);
  }
  function sessionOk(need) {
    if (S.demo) return true;
    if (!S.sess || !S.key || S.sess.key.toLowerCase() !== S.key.address.toLowerCase()) return false;
    if (S.sess.expiry <= Date.now() / 1000 + 60) return false;
    var n6 = Math.round((need || 0) * 1e6);
    return S.sess.left6 >= n6 && S.allowance >= n6;
  }
  function gate() {
    if (S.demo) return null;
    if (!S.account) return { label: 'Connect wallet', act: 'connect' };
    if (!S.chainOk) return { label: 'Switch to HyperEVM', act: 'chain' };
    if (!sessionOk(stakeAll())) return { label: 'Set up to bet', act: 'setup' };
    return null;
  }
  function press(act) { if (act === 'connect') connect(false); else if (act === 'chain') toChain(); else if (act === 'setup') openSetup(); }
  function describe(e) {
    var m = String((e && (e.shortMessage || e.message)) || e || '');
    if (GW && GW.rejected(e)) return 'Cancelled in your wallet. Nothing was sent.';
    if (/insufficient funds/i.test(m)) return 'Your wallet needs a little HYPE for the network (about 0.001). Nothing was sent.';
    if (e && e.code === -32002) return 'Your wallet is already asking you something. Open it and answer there.';
    return 'That did not go through. Nothing was taken. Try again in a moment.';
  }
  var subscribed = [];
  function setAccount(eth, account) {
    S.eth = eth; S.account = E ? E.getAddress(account) : String(account); S.walletName = GW.nameOf(eth); S.bal = null; S.allowance = 0; S.sess = null; S.hype = null; S.bets = []; S.pending = []; S.fresh = null;
    if (subscribed.indexOf(eth) < 0 && typeof eth.on === 'function') {
      subscribed.push(eth);
      eth.on('accountsChanged', function (a) { if (eth !== S.eth) return; if (!a || !a.length) disconnect(); else setAccount(eth, a[0]); });
      eth.on('chainChanged', function (hex) { if (eth !== S.eth) return; S.chainOk = parseInt(hex, 16) === Number(S.cfg.chainId || 999); paint(); });
    }
    loadKey();
    if (NET) NET.hello();
    return GW.chainOf(eth).then(function (id) { S.chainOk = id === Number(S.cfg.chainId || 999); }, function () { S.chainOk = true; }).then(function () { paint(); return readWallet(); }).then(paint);
  }
  function connect(always) {
    if (!GW) { say('The wallet part of this page did not load. Reload the page.'); paint(); return; }
    say('');
    GW.connect({ always: !!always, note: 'Pick the wallet to bet from. Bets come straight from its USDC on HyperEVM: no deposit first.', onStep: function (st, name) { S.busy = st === 'chain' ? 'Switching to HyperEVM…' : 'Confirm in ' + name + '…'; paint(); } })
      .then(function (r) { if (r) return setAccount(r.eth, r.account).then(function () { if (r.say && !S.chainOk) say(r.say); }); }, function (e) { say(e && e.plain ? e.message : describe(e)); })
      .then(function () { S.busy = ''; paint(); });
  }
  function disconnect() { S.account = null; S.eth = null; S.bal = null; S.sess = null; S.key = null; S.bets = []; S.pending = []; S.busy = ''; if (NET) NET.hello(); paint(); }
  function toChain() { S.busy = 'Switching to HyperEVM…'; paint(); GW.toChain(S.eth).then(function () { S.chainOk = true; }, function (e) { say(e && e.plain ? e.message : describe(e)); }).then(function () { S.busy = ''; paint(); }); }

  /* the sheets (gamewallet.js's own, as the casino pages draw them) */
  function sheet(name) { return GW.sheet(name, 'gs-sheet'); }
  var SET = { sh: null, budget: 500, busy: '', err: '', R: null };
  function step(box) { var s = { n: h('div', 'sm-st'), m: h('span', 'sm-m', '✓'), b: h('b'), i: h('i') }; add(s.n, [s.m, h('span', null, [s.b, s.i])]); box.appendChild(s.n); return s; }
  function setStep(s, state, b, i) { s.n.className = 'sm-st is-' + state; txt(s.b, b); txt(s.i, i); }
  function openSetup() {
    var sh = SET.sh || (SET.sh = sheet('Setup')), r = SET.R = {}, w = S.walletName || 'your wallet', box = h('div', 'sm-steps is-tight');
    SET.busy = ''; SET.err = '';
    txt(sh.title, 'Set up to bet'); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', ['Once, in ' + w + ': two confirmations. After that every bet is yours with ', h('b', null, 'no wallet window'), '. Your USDC stays in your wallet until a bet is placed, and a win comes straight back to it.']));
    add(sh.body, h('div', 'sm-label gs-budget', 'The most this device may bet in all'));
    r.chips = h('div', 'sm-chips gs-budget-chips');
    BUDGETS.forEach(function (v) { var b = btn(null, usdShort(v), function () { if (SET.busy) return; SET.budget = v; fillSetup(); }); b._v = v; r.chips.appendChild(b); });
    add(sh.body, r.chips);
    r.s = [step(box), step(box)]; add(sh.body, box);
    r.fine = h('p', 'sm-fine', ''); add(sh.body, r.fine);
    r.say = h('p', 'sm-say gs-setsay', ''); r.say.setAttribute('role', 'status');
    r.go = btn('sm-btn is-primary', '', setupGo);
    add(sh.foot, [r.say, r.go]);
    fillSetup(); sh.open();
    readWallet().then(function () { if (sh.isOpen) fillSetup(); });
  }
  function allowOk() { return S.allowance >= SET.budget * 1e6; }
  function fillSetup() {
    var r = SET.R; if (!r || !r.go) return;
    var w = S.walletName || 'Your wallet', b = usdShort(SET.budget), a = allowOk(), busy = SET.busy;
    Array.prototype.forEach.call(r.chips.children, function (c) { c.setAttribute('aria-pressed', c._v === SET.budget ? 'true' : 'false'); c.disabled = !!busy; });
    setStep(r.s[0], a ? 'done' : 'now', a ? 'The book may take USDC for your bets' : 'Let the book take USDC for your bets', a ? 'Allowed already. Only what you bet ever leaves.' : w + ' asks you to allow up to ' + b + ' of USDC. Only what you bet ever leaves, and a win comes straight back to the wallet.');
    setStep(r.s[1], a ? 'now' : 'later', 'Let this device bet for you', w + ' asks once more. This browser gets a key that can only place your bets in confetti sports, up to ' + b + ' in all, for ' + SESSION_DAYS + ' days. It cannot send your money anywhere.');
    txt(r.fine, 'End it any time: Menu, Stop betting on this device.' + (S.hype != null && S.hype < 300000000000000 ? ' The two confirmations need a little HYPE for the network (about 0.001); your wallet has next to none. Betting itself needs none.' : ' Betting itself needs no HYPE: the book pays for every bet.'));
    txt(r.go, busy === 'wallet' ? 'Confirm in ' + (S.walletName || 'your wallet') + '…' : busy === 'allow' ? 'Allowing USDC…' : busy === 'session' ? 'Setting up…' : a ? 'Let this device bet' : 'Allow ' + b + ' of USDC');
    r.go.classList.toggle('is-busy', !!busy);
    txt(r.say, SET.err); r.say.classList.toggle('is-bad', !!SET.err);
  }
  function setupGo() {
    if (SET.busy) return;
    var cap6 = SET.budget * 1e6, acct = S.account, signer = GW.signer(S.eth, S.account);
    SET.err = ''; SET.busy = 'wallet'; fillSetup();
    var p;
    if (allowOk()) {
      var fresh = E.Wallet.createRandom(), a = acct.toLowerCase(), expiry = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
      lsSet(LS.key + a + '.next', fresh.privateKey);
      if (lsGet(LS.key + a + '.next') !== fresh.privateKey) { SET.busy = ''; SET.err = 'This browser keeps no storage for this site, and the set-up needs it. Leave private mode and try again.'; fillSetup(); return; }
      p = bookC(signer).setSession(fresh.address, expiry, BigInt(cap6)).then(function (tx) { SET.busy = 'session'; fillSetup(); return tx.wait(); }).then(function () {
        lsSet(LS.key + a, fresh.privateKey); lsSet(LS.key + a + '.next', null); loadKey();
        S.sess = { key: fresh.address, expiry: expiry, left6: cap6 }; S.fresh = { t: Date.now(), sess: S.sess, allow: S.allowance };
        SET.busy = ''; if (SET.sh.isOpen) SET.sh.close();
        say('Set up. From here a bet needs no wallet window.', true, 7000);
        return readWallet();
      });
    } else {
      p = usdcC(signer).approve(S.addr, BigInt(cap6)).then(function (tx) { SET.busy = 'allow'; fillSetup(); return tx.wait(); }).then(function () { S.allowance = Math.max(S.allowance, cap6); S.fresh = { t: Date.now(), allow: cap6 }; SET.busy = ''; return readWallet(); });
    }
    p.then(function () { if (acct === S.account) { fillSetup(); paint(); } }, function (e) { SET.busy = ''; SET.err = describe(e); fillSetup(); });
  }
  var STOP = { sh: null, busy: false };
  function openStop() {
    var sh = STOP.sh || (STOP.sh = sheet('Stop')), sayP = h('p', 'sm-say gs-setsay', ''), go;
    STOP.busy = false;
    txt(sh.title, 'Stop betting on this device'); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', ['This ends the set-up: the key kept in this browser can no longer bet for ', h('b', null, short(S.account)), '. ' + (S.walletName || 'Your wallet') + ' asks you to confirm it once. Your USDC is where it always was, in your wallet. A bet already placed still settles and pays.']));
    go = btn('sm-btn is-primary', 'Stop betting on this device', function () {
      if (STOP.busy) return;
      STOP.busy = true; txt(go, 'Confirm in ' + (S.walletName || 'your wallet') + '…'); go.classList.add('is-busy'); txt(sayP, '');
      bookC(GW.signer(S.eth, S.account)).revokeSession().then(function (tx) { txt(go, 'Stopping…'); return tx.wait(); }).then(function () {
        lsSet(LS.key + S.account.toLowerCase(), null); S.key = null; S.sess = null;
        sh.close(); say('This device can no longer bet for you. Set up again any time.', true, 7000); paint();
        return readWallet();
      }).then(paint, function (e) { STOP.busy = false; txt(go, 'Stop betting on this device'); go.classList.remove('is-busy'); txt(sayP, describe(e)); sayP.classList.add('is-bad'); });
    });
    add(sh.foot, [sayP, go]);
    sh.open();
  }
  var MENU = null;
  function openMenu() {
    if (!GW) return;
    var sh = MENU || (MENU = sheet('Menu'));
    function item(label, hint, fn, href, now) {
      var n = href ? h('a', now ? 'gs-menu-now' : null, [label, h('i', null, hint || '›')]) : btn(null, [label, h('i', null, hint || '›')], function () { sh.close(); setTimeout(fn, 200); });
      if (href) n.href = href;
      if (now) { n.setAttribute('aria-current', 'page'); n.setAttribute('aria-pressed', 'true'); }
      return n;
    }
    txt(sh.title, 'Menu'); sh.body.textContent = ''; sh.foot.textContent = '';
    if (S.demo) add(sh.body, h('div', 'sm-who', [h('b', null, 'Demo'), h('i', null, 'Sample games and odds. Nothing here is real.')]));
    else if (S.account) add(sh.body, h('div', 'sm-who', [h('b', null, (S.walletName || 'Wallet') + ' connected'), h('i', null, S.account),
      h('div', 'sm-links', [btn('sm-link', 'Switch wallet', function () { sh.close(); setTimeout(function () { connect(true); }, 200); }), btn('sm-link', 'Disconnect', function () { sh.close(); setTimeout(disconnect, 200); })])]));
    var list = h('div', 'sm-menu');
    if (!S.demo && !S.account) add(list, item('Connect wallet', 'MetaMask, Phantom, any wallet', function () { connect(false); }));
    if (!S.demo && S.account && S.sess && S.sess.expiry > Date.now() / 1000) add(list, item('Stop betting on this device', 'ends the set-up', openStop));
    add(list, item('My bets', '', function () { S.tab = 'mine'; S.view = 'list'; paint(); }));
    add(list, item('Trade', 'coins, up or down', null, 'trade.html'));
    add(list, item('Sports', 'here', null, 'sports.html' + (S.demo && !S.soon ? '?demo=1' : ''), true));
    var games = h('div', 'sm-menu-games');
    games.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:8px';
    GAMES.forEach(function (g) { add(games, item(g[0], '', null, g[1])); });
    add(list, games);
    add(list, item('Portfolio', 'your trades', null, 'portfolio.html'));
    var sub = h('div', 'sm-menu-sub');
    add(sub, item('Docs', '', null, 'docs.html'));
    add(sub, item('Contracts', '', null, 'contracts.html'));
    add(list, sub);
    if (S.demo && !S.soon) add(list, item('Bet for real', 'leave the demo', null, 'sports.html'));
    add(sh.body, list);
    sh.open();
  }

  /* ==== drawing ==== */
  var C_DEF = '#5f564b';
  function nm(t) { return String(t).split(' ').map(function (w) { return '<span class="sb-w">' + esc(w) + '</span>'; }).join(' '); }
  /* a name never breaks inside a word: when its longest word does not fit, its type steps down a size (to 12 px at least) */
  function fitNames() {
    var bs = el.view.querySelectorAll('.sb-tn b, .sb-vs b');
    for (var i = 0; i < bs.length; i++) {
      var b = bs[i]; b.style.fontSize = '';
      var size = parseFloat(getComputedStyle(b).fontSize), ws = b.querySelectorAll('.sb-w');
      for (var g = 0; g < 8; g++) {
        var widest = 0; for (var j = 0; j < ws.length; j++) widest = Math.max(widest, ws[j].getBoundingClientRect().width);
        if (widest <= b.clientWidth + 0.5 || size <= 12) break;
        size -= 1; b.style.fontSize = size + 'px';
      }
    }
  }
  function badge(t) { return '<span class="sb-badge" style="background:' + esc(/^#[0-9a-fA-F]{3,8}$/.test(String(t.color || '')) ? t.color : C_DEF) + '">' + esc(t.abbr || String(t.name || '').slice(0, 3).toUpperCase()) + '</span>'; }
  function pickId(e, m, side) { return String(e.eventId).toLowerCase() + ':' + m + ':' + side; }
  function key(e, m, side, sub) {
    var p = pickOf(e, m, side), id = pickId(e, m, side);
    var on = S.picks.some(function (x) { return x.id === id; });
    var can = !!(p && e.open && openMarket(e, m) && S.feedOk && !(S.book && S.book.closed));
    return '<button class="sb-k sb-o" type="button" data-pick="' + esc(id) + '" aria-pressed="' + on + '"' + (can ? '' : ' disabled') + '>' +
      (sub ? '<i>' + esc(sub) + '</i>' : '') + '<span>' + (p ? oddsText(p.oddsE6) : '—') + '</span></button>';
  }
  function whenLine(e) {
    if (e.status === 'live') return '<span class="sb-live"><span class="sb-livedot"></span>LIVE</span>' + (e.score && e.score.clock ? '<span class="sb-clock">' + esc(e.score.clock) + '</span>' : '');
    return '<span>' + esc(whenWords(e)) + '</span>';
  }
  function sc(e, side) { return e.score && (e.status === 'live' || e.status === 'final') ? (side ? e.score.away : e.score.home) : null; }
  function card(e) {
    var hd = '<article class="sb-card"><button class="sb-card-top" type="button" data-game="' + esc(String(e.eventId).toLowerCase()) + '"><span class="sb-lg"><b>' + esc(e.league || sportName(e.sport)) + '</b>' + whenLine(e) + (!S.feedOk ? '<span>Prices paused</span>' : !e.open && e.status === 'scheduled' ? '<span>Closed for betting</span>' : '') + '</span><span class="sb-more">More &rsaquo;</span></button>';
    var a = e.away, hm = e.home, sp = mkt(e, M.SP), tot = mkt(e, M.TOT), h2 = hd;
    /* the visiting side first, as the books list it */
    if (isSoccer(e)) {
      [[hm, 0], [a, 1]].forEach(function (t) { var s = sc(e, t[1]); h2 += '<div class="sb-soctm"><div class="sb-team">' + badge(t[0]) + '<div class="sb-tn"><b>' + nm(t[0].name) + '</b></div></div>' + (s != null ? '<span class="sb-score">' + esc(s) + '</span>' : '') + '</div>'; });
      h2 += '<div class="sb-socrow">' + key(e, M.RES, SD.HOME, hm.abbr || hm.name) + key(e, M.RES, SD.DRAW, 'Draw') + key(e, M.RES, SD.AWAY, a.abbr || a.name) + '</div>';
      if (tot) h2 += '<div class="sb-socrow is-two">' + key(e, M.TOT, SD.OVER, 'Over ' + lineText(tot.line)) + key(e, M.TOT, SD.UNDER, 'Under ' + lineText(tot.line)) + '</div>';
    } else if (isFight(e)) {
      h2 += '<div class="sb-cols is-fight">';
      [[hm, SD.HOME], [a, SD.AWAY]].forEach(function (t) { h2 += '<div class="sb-team">' + badge(t[0]) + '<div class="sb-tn"><b>' + nm(t[0].name) + '</b>' + (t[0].short && t[0].short !== t[0].name ? '<small>' + esc(t[0].short) + '</small>' : '') + '</div></div>' + key(e, M.ML, t[1], 'To win'); });
      h2 += '</div>';
    } else {
      h2 += '<div class="sb-cols"><span></span><span class="sb-colh">Spread</span><span class="sb-colh">Total</span><span class="sb-colh">Money</span>';
      [[a, SD.AWAY, SD.OVER], [hm, SD.HOME, SD.UNDER]].forEach(function (t) {
        var s = sc(e, t[1] === SD.AWAY ? 1 : 0), spP = pickOf(e, M.SP, t[1]);
        h2 += '<div class="sb-team">' + badge(t[0]) + '<div class="sb-tn"><b>' + nm(t[0].name) + '</b>' + (s != null ? '<em class="sb-sc">' + esc(s) + '</em>' : '') + '</div></div>';
        h2 += key(e, M.SP, t[1], spP ? lineText(spP.line, true) : (sp ? '' : 'Spread'));
        h2 += key(e, M.TOT, t[2], tot ? (t[2] === SD.OVER ? 'O ' : 'U ') + lineText(tot.line) : 'Total');
        h2 += key(e, M.ML, t[1], 'To win');
      });
      h2 += '</div>';
    }
    return h2 + '</article>';
  }
  function fmtKeys() { return '<div class="sb-fmt" role="group" aria-label="Odds"><button type="button" data-fmt="us" aria-pressed="' + (S.fmt === 'us') + '">+120</button><button type="button" data-fmt="dec" aria-pressed="' + (S.fmt === 'dec') + '">2.20</button></div>'; }
  function listView() {
    var hh = '<div class="sb-head"><h1>Sports</h1>' + fmtKeys() + '</div>';
    hh += '<div class="sb-seg">' +
      '<button class="sb-k" type="button" data-tab="live" aria-pressed="' + (S.tab === 'live') + '"><span class="sb-livedot"></span>Live</button>' +
      '<button class="sb-k" type="button" data-tab="today" aria-pressed="' + (S.tab === 'today') + '">Today</button>' +
      '<button class="sb-k" type="button" data-tab="later" aria-pressed="' + (S.tab === 'later') + '">Upcoming</button>' +
      '<button class="sb-k" type="button" data-tab="mine" aria-pressed="' + (S.tab === 'mine') + '">My bets</button></div>';
    if (S.tab === 'mine') return hh + betsView();
    if (!S.ready) return hh + '<p class="sb-empty">' + (S.netDown ? 'Reaching the book…' : 'One moment…') + '</p>';
    var all = Object.keys(S.events).map(function (k) { return S.events[k]; }).filter(function (e) { return e.status !== 'cancelled'; });
    var present = {}; all.forEach(function (e) { if (e.status === 'scheduled' || e.status === 'live') present[e.sport] = 1; });
    hh += '<div class="sb-chips"><button class="sb-k" type="button" data-sport="all" aria-pressed="' + (S.sport === 'all') + '">All</button>' +
      S.sports.filter(function (s) { return present[s.key]; }).map(function (s) { return '<button class="sb-k" type="button" data-sport="' + esc(s.key) + '" aria-pressed="' + (S.sport === s.key) + '">' + esc(s.name) + '</button>'; }).join('') + '</div>';
    if (S.book && S.book.closed) hh += '<p class="sb-note">This book is closed for now.</p>';
    else if (!S.feedOk) hh += '<p class="sb-note">Prices paused for a moment. Bets open again when they come back.</p>';
    var byStart = function (x, y) { return Number(x.startsAt) - Number(y.startsAt); }, inSport = function (e) { return S.sport === 'all' || e.sport === S.sport; };
    var live = all.filter(function (e) { return e.status === 'live' && inSport(e); }).sort(byStart);
    var list = all.filter(function (e) { return e.status === 'scheduled' && inSport(e) && (S.tab === 'later' ? dayOf(e) !== 'today' : dayOf(e) === 'today'); }).sort(byStart);
    var sn = S.sport === 'all' ? '' : sportName(S.sport) + ' ';
    if (S.tab === 'live') return hh + (live.length ? live.map(card).join('') : '<p class="sb-empty">No ' + esc(sn) + 'games live right now.</p>');
    /* upcoming: tomorrow and the days after it, each under its own day (the book lists games days ahead) */
    if (S.tab === 'later') {
      if (!list.length) return hh + '<p class="sb-empty">No ' + esc(sn) + 'games coming up yet.</p>';
      var last = '';
      list.forEach(function (e) {
        var d = new Date(Number(e.startsAt) * 1000), day = dayOf(e) === 'tomorrow' ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
        if (day !== last) { hh += '<div class="sb-day">' + esc(day) + '</div>'; last = day; }
        hh += card(e);
      });
      return hh;
    }
    if (S.tab === 'today' && live.length) hh += '<div class="sb-day">Live now</div>' + live.map(card).join('') + (list.length ? '<div class="sb-day">Later today</div>' : '');
    return hh + (list.length ? list.map(card).join('') : live.length ? '' : '<p class="sb-empty">No ' + esc(sn) + 'games today. <button class="sb-k sb-inline" type="button" data-tab="later">Upcoming</button> has the next ones.</p>');
  }
  function gameView(e) {
    var hh = '<div class="sb-head"><button class="sb-k sb-back" type="button" data-back="1">&larr; All games</button>' + fmtKeys() + '</div>';
    var a = e.away, hm = e.home, s0 = sc(e, 0), s1 = sc(e, 1), L0 = homeFirst(e) ? [hm, 'Home', s0] : [a, 'Away', s1], R0 = homeFirst(e) ? [a, 'Away', s1] : [hm, 'Home', s0];
    hh += '<div class="sb-hero"><div class="sb-hero-l"><b>' + esc(e.league || sportName(e.sport)) + '</b><span>' + whenLine(e) + '</span></div><div class="sb-vs">' +
      '<div>' + badge(L0[0]) + '<b>' + nm(L0[0].name) + '</b><small>' + esc(L0[0].short && L0[0].short !== L0[0].name ? L0[0].short : L0[1]) + '</small></div>' +
      '<div class="sb-mid">' + (s0 != null ? esc(L0[2]) + ' &ndash; ' + esc(R0[2]) : (homeFirst(e) ? 'vs' : 'at')) + '</div>' +
      '<div>' + badge(R0[0]) + '<b>' + nm(R0[0].name) + '</b><small>' + esc(R0[0].short && R0[0].short !== R0[0].name ? R0[0].short : R0[1]) + '</small></div></div></div>';
    if (!e.open) hh += '<p class="sb-note">' + (e.status === 'live' ? 'This game has started: betting on it is closed.' : e.status === 'final' ? 'This game is over.' : 'This game is closed for betting.') + '</p>';
    function mk(name, cls, keys) { return '<section class="sb-mk"><h3>' + esc(name) + '</h3><div class="' + cls + '">' + keys.join('') + '</div></section>'; }
    var sp = mkt(e, M.SP), tot = mkt(e, M.TOT);
    if (isSoccer(e)) hh += mk('Result', 'sb-grid3', [key(e, M.RES, SD.HOME, hm.name), key(e, M.RES, SD.DRAW, 'Draw'), key(e, M.RES, SD.AWAY, a.name)]);
    if (mkt(e, M.ML)) hh += mk(isFight(e) ? 'To win' : 'Money line', 'sb-grid2', homeFirst(e) ? [key(e, M.ML, SD.HOME, hm.name), key(e, M.ML, SD.AWAY, a.name)] : [key(e, M.ML, SD.AWAY, a.name), key(e, M.ML, SD.HOME, hm.name)]);
    if (sp) { var pa = pickOf(e, M.SP, SD.AWAY), ph = pickOf(e, M.SP, SD.HOME); hh += mk('Spread', 'sb-grid2', [key(e, M.SP, SD.AWAY, a.name + (pa ? ' ' + lineText(pa.line, true) : '')), key(e, M.SP, SD.HOME, hm.name + (ph ? ' ' + lineText(ph.line, true) : ''))]); }
    if (tot) hh += mk(isSoccer(e) ? 'Total goals' : 'Total points', 'sb-grid2', [key(e, M.TOT, SD.OVER, 'Over ' + lineText(tot.line)), key(e, M.TOT, SD.UNDER, 'Under ' + lineText(tot.line))]);
    return hh;
  }
  function betsView() {
    if (!S.demo && !S.account) return '<p class="sb-empty">Connect a wallet to see its bets.</p><div style="max-width:320px;margin:0 auto"><button class="sb-k is-black sb-go" type="button" data-act="connect">Connect wallet</button></div>';
    var open = S.bets.filter(function (b) { return b.state === 'open'; }), done = S.bets.filter(function (b) { return b.state !== 'open'; });
    /* bets the book says are still on their way (its list's `pending`): shown as that, never as a bet to place */
    var way = (S.pending || []).map(function (x) { return { state: 'pending', stake: x.stake, legs: x.legs || [], payout: null }; });
    if (!S.bets.length && !way.length) return '<p class="sb-empty">No bets yet. Tap any price to start one.</p>';
    var ex = String((S.cfg && S.cfg.explorerUrl) || 'https://hyperevmscan.io').replace(/\/$/, '');
    function one(b) {
      /* the state comes from the game server: a word it sends that is not one of these is shown as text, never as markup */
      var TAGS = { pending: ['is-open', 'On its way'], open: ['is-open', 'Open'], won: ['is-won', 'Won'], lost: ['is-lost', 'Lost'], push: ['is-back', 'Money back'], void: ['is-back', 'Money back'] };
      var tag = Object.prototype.hasOwnProperty.call(TAGS, b.state) ? TAGS[b.state] : ['is-open', esc(String(b.state == null ? '' : b.state).slice(0, 40))];
      var legs = b.legs || [], st = from6(b.stake), kind = legs.length > 1 ? 'Parlay, ' + legs.length + ' picks' : 'Single';
      var lis = legs.map(function (l) {
        var e = ev(l.eventId), sub = e ? title(e) : '';
        if (e && l.score && (b.state !== 'open')) sub += ' · final ' + (homeFirst(e) ? l.score.home + ' to ' + l.score.away : l.score.away + ' to ' + l.score.home);
        else if (e) { var ww = String(whenWords(e) || ''); sub += ' · ' + (e.status === 'live' ? 'live' + (e.score && e.score.clock ? ', ' + e.score.clock : '') : /^(Today|Tomorrow|Final|Postponed|Called off)/.test(ww) ? ww.charAt(0).toLowerCase() + ww.slice(1) : ww); }
        var oc = l.outcome && b.state !== 'open' ? { win: ' ✓', lose: '', push: ' (push)', void: ' (not played)' }[l.outcome] || '' : '';
        return '<li>' + esc(legLabel(l)) + ' <small>' + oddsText(l.oddsE6) + '</small>' + esc(oc) + '<br><small>' + esc(sub) + '</small></li>';
      }).join('');
      var res;
      if (b.state === 'pending') res = '<div class="sb-res">On its way to the book. It shows under Open once it is in.</div>';
      else if (b.state === 'open') res = '<div class="sb-res">Pays ' + usdDown(from6(b.payout)) + ' if it wins.</div>';
      else if (b.state === 'won') res = '<div class="sb-res is-won">Won. Paid ' + usdDown(from6(b.paid)) + '.' + (b.settleTx && !S.demo ? ' <a href="' + ex + '/tx/' + esc(b.settleTx) + '" target="_blank" rel="noopener">On chain</a>' : '') + '</div>';
      else if (b.state === 'lost') res = '<div class="sb-res is-lost">Lost.' + (b.settleTx && !S.demo ? ' <a href="' + ex + '/tx/' + esc(b.settleTx) + '" target="_blank" rel="noopener">On chain</a>' : '') + '</div>';
      else if (b.state === 'void') res = '<div class="sb-res is-lost">Game not played. Your ' + usd(from6(b.paid || b.stake)) + ' came back.</div>';
      else res = '<div class="sb-res is-lost">A push. Your ' + usd(from6(b.paid || b.stake)) + ' came back.</div>';
      return '<article class="sb-bet"><div class="sb-bet-h"><b>' + kind + ' · ' + usd(st) + '</b><span class="sb-tag ' + tag[0] + '">' + tag[1] + '</span></div><ul>' + lis + '</ul>' + res + '</article>';
    }
    return (way.length ? '<div class="sb-day">On its way</div>' + way.map(one).join('') : '') + (open.length ? '<div class="sb-day">Open</div>' + open.map(one).join('') : '') + (done.length ? '<div class="sb-day">Settled</div>' + done.map(one).join('') : '');
  }

  /* the slip */
  function drawSlip() {
    var body = el.slipBody, foot = el.slipFoot;
    if (!S.picks.length) {
      body.innerHTML = '<p class="sb-empty">Tap any price to add it here.</p>'; foot.innerHTML = '';
    } else {
      var two = S.picks.length > 1, focusIn = document.activeElement && document.activeElement.id === 'sbStake';
      if (!two) S.kind = 'single';
      var parlayDec = S.picks.reduce(function (m, p) { return m * decOf(p.oddsE6); }, 1);
      var bodyHtml = (two ? '<div class="sb-kind"><button class="sb-k" type="button" data-kind="single" aria-pressed="' + (S.kind === 'single') + '">Singles</button><button class="sb-k" type="button" data-kind="parlay" aria-pressed="' + (S.kind === 'parlay') + '">Parlay · ' + oddsText(Math.round(parlayDec * 1e6)) + '</button></div>' : '') +
        S.picks.map(function (p) {
          var e = ev(p.eventId);
          return '<div class="sb-pick"><div class="sb-pick-t"><b>' + esc(legLabel(p)) + '</b><small>' + esc(e ? title(e) : '') + '</small>' + (p.moved ? '<em>The price moved</em>' : '') + '</div><span class="sb-pick-o">' + oddsText(p.oddsE6) + '</span><button class="sb-k sb-x" type="button" data-drop="' + esc(p.id) + '" aria-label="Remove">&times;</button></div>';
        }).join('') +
        '<div class="sb-stake-l"><span>' + (S.kind === 'single' && two ? 'Stake on each' : 'Stake') + '</span></div>' +
        '<label class="sb-stake"><span>$</span><input id="sbStake" inputmode="decimal" enterkeyhint="done" autocomplete="off" maxlength="9" aria-label="Stake"></label>' +
        '<div class="sb-quick">' + [5, 10, 25, 50].map(function (q) { return '<button class="sb-k" type="button" data-q="' + q + '" aria-pressed="' + (stakeNum() === q) + '">$' + q + '</button>'; }).join('') + '</div>';
      if (!focusIn || !$('sbStake')) { body.innerHTML = bodyHtml; $('sbStake').value = S.stake; }
      else { /* typing: only the parts around the box are drawn again */
        var keep = $('sbStake'), tmp = h('div'); tmp.innerHTML = bodyHtml; var slot = tmp.querySelector('#sbStake'); slot.parentNode.replaceChild(keep, slot);
        body.textContent = ''; while (tmp.firstChild) body.appendChild(tmp.firstChild);
      }
      var why = slipWhy(), g = gate(), label;
      if (S.busy) label = S.busy;
      else if (why && !why.quiet) label = why.key;
      else if (g && stakeNum()) label = g.label;
      else label = 'Place bet';
      var dis = !!S.busy || (why && !why.cap) || !stakeNum();
      /* (while this page's own bet is on its way the book may say it is closed for a moment: it is that very bet's
         transaction it waits for, and the slip does not call the book closed under "Placing your bet…") */
      var sayTxt = S.say ? S.say.text : why && !(why.closed && S.busy === 'Placing your bet…') ? why.why : '';
      foot.innerHTML = '<p class="sb-note' + (S.say && !S.say.ok ? ' is-bad' : '') + '" role="status">' + esc(sayTxt) + '</p>' +
        '<div class="sb-pays"><small>Pays</small><b id="sbPays">' + usdDown(paysNow()) + '</b></div><button class="sb-k is-black sb-go" type="button" id="sbPlace"' + (dis ? ' disabled' : '') + '>' + esc(label) + '</button>';
    }
    txt(el.barCnt, String(S.picks.length));
    txt(el.barPays, S.picks.length && stakeNum() ? 'Pays ' + usdDown(paysNow()) : '');
    el.bar.hidden = !S.picks.length;
  }
  function paintTop() {
    var out = !S.demo && !S.account && !S.soon;
    el.who.hidden = !(S.demo || S.account || out);
    el.who.classList.toggle('sb-connect', out);
    if (out) { txt(el.whoAddr, 'Connect wallet'); el.who.setAttribute('aria-label', 'Connect wallet'); }
    else if (S.demo) { txt(el.whoAddr, 'Demo'); el.who.setAttribute('aria-label', 'Demo. Menu'); }
    else if (S.account) { txt(el.whoAddr, S.account.slice(0, 4) + '…' + S.account.slice(-4)); el.who.setAttribute('aria-label', 'Wallet ' + S.account + '. Menu'); }
    el.mode.hidden = !S.demo;
    txt(el.mode, S.soon ? 'Sample games and odds. Nothing here is real.' : 'Demo: sample games and pretend money. Nothing here is real.');
  }
  var DRAWN = '';
  /* a game a bet can go on now: not started, open, and priced (live games carry no prices) */
  function priced(e) { return e.status === 'scheduled' && e.open !== false && (e.markets || []).some(function (m) { return m.open !== false && (m.picks || []).length; }); }
  /* the page opens where the games are: until the player picks a tab, a thin Today (fewer than 3 games with prices)
     gives way to Upcoming when Upcoming has some (late at night Today is empty and nothing could be tapped) */
  function pickTab() {
    if (S.tabChosen || S.tabAuto || !S.ready) return;
    S.tabAuto = true;                 /* once: the tab never changes by itself under someone reading it */
    if (S.tab !== 'today') return;
    var t = 0, l = 0;
    Object.keys(S.events).forEach(function (k) { var e = S.events[k]; if (!priced(e)) return; if (dayOf(e) === 'today') t++; else l++; });
    if (t < 3 && l > 0) S.tab = 'later';
  }
  function paint() {
    if (!el.view) return;
    pickTab();
    paintTop();
    el.root.classList.toggle('sb-closed', !!(S.book && S.book.closed));
    var e = S.view === 'game' ? ev(S.game) : null;
    if (S.view === 'game' && !e) S.view = 'list';
    var html = S.view === 'game' ? gameView(e) : listView();
    if (html !== DRAWN) { DRAWN = html; el.view.innerHTML = html; fitNames(); }
    drawSlip();
  }
  function openSlip(on) { S.slipOn = !!on; el.slip.classList.toggle('is-on', S.slipOn); el.scrim.classList.toggle('is-on', S.slipOn); }
  var TT = 0;
  function toast(t) { txt(el.toast, t); el.toast.classList.add('is-on'); clearTimeout(TT); TT = setTimeout(function () { el.toast.classList.remove('is-on'); }, 2200); }
  function say(text, ok, ttl) {
    S.say = text ? { text: text, ok: !!ok, id: (S.sayId = (S.sayId || 0) + 1) } : null;
    if (text && ttl) { var id = S.sayId; setTimeout(function () { if (S.say && S.say.id === id) { S.say = null; paint(); } }, ttl); }
  }

  /* ==== presses ==== */
  function onClick(ev0) {
    var b = ev0.target.closest('button'); if (!b || !el.root.contains(b)) return;
    var d = b.dataset;
    if (d.tab) { S.tab = d.tab; S.tabChosen = true; S.view = 'list'; if (d.tab === 'mine' && (S.account || S.demo)) send({ t: 'mybets', player: (me() || '').toLowerCase() }); paint(); el.main.scrollTop = 0; return; }
    if (d.sport) { S.sport = d.sport; paint(); return; }
    if (d.fmt) { S.fmt = d.fmt; lsSet(LS.fmt, S.fmt); DRAWN = ''; paint(); return; }
    if (d.game) { S.view = 'game'; S.game = d.game; send({ t: 'watch', eventIds: [d.game] }); paint(); el.main.scrollTop = 0; return; }
    if (d.back) { S.view = 'list'; paint(); return; }
    if (d.act) { press(d.act); return; }
    if (d.pick) { togglePick(d.pick); return; }
    if (d.drop) { S.picks = S.picks.filter(function (p) { return p.id !== d.drop; }); say(''); if (!S.picks.length) openSlip(false); DRAWN = ''; paint(); requote(); return; }
    if (d.kind) { S.kind = d.kind; say(''); paint(); requote(); return; }
    if (d.q) { S.stake = d.q; lsSet(LS.stake, S.stake); say(''); paint(); requote(); return; }
    if (b.id === 'sbOpenSlip') { openSlip(true); return; }
    if (b.id === 'sbSlipClose') { openSlip(false); return; }
    if (b.id === 'sbPlace') { place(); return; }
  }
  function togglePick(id) {
    var parts = id.split(':'), eid = parts[0], m = Number(parts[1]), side = Number(parts[2]), e = ev(eid), p = e && pickOf(e, m, side);
    var i = -1; S.picks.forEach(function (x, j) { if (x.id === id) i = j; });
    if (i >= 0) S.picks.splice(i, 1);
    else if (p) {
      /* one side of a market at a time: the other side of the same market leaves */
      S.picks = S.picks.filter(function (x) { return !(String(x.eventId).toLowerCase() === eid && x.market === m); });
      if (S.picks.length >= 8) { say('A slip holds at most 8 picks.'); paint(); return; }
      S.picks.push({ id: id, eventId: e.eventId, market: m, side: side, line: p.line, oddsE6: p.oddsE6, startsAt: e.startsAt });
      if (S.picks.length === 2) S.kind = 'parlay';
    }
    say(''); DRAWN = ''; paint(); requote();
  }
  function onInput(e0) {
    if (e0.target.id !== 'sbStake') return;
    var v = e0.target.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1').replace(/^(\d*\.\d{0,2}).*$/, '$1');
    if (v !== e0.target.value) e0.target.value = v;
    S.stake = v; lsSet(LS.stake, v); say('');
    drawSlip(); requote();
  }

  /* ==== the demo: a pretend book in this page, the same frames as the real one ==== */
  function demoBook() {
    var now = Math.floor(Date.now() / 1000), day0 = new Date(); day0.setHours(0, 0, 0, 0); var d0 = Math.floor(day0.getTime() / 1000);
    function at(day, hh, mm) { return d0 + day * 86400 + hh * 3600 + (mm || 0) * 60; }
    function o(am) { return Math.round((am > 0 ? 1 + am / 100 : 1 + 100 / -am) * 1e6); }
    function id(n) { return '0x' + ('de' + String(n).padStart(4, '0')).padEnd(64, '0'); }
    function T(name, abbr, color, short) { return { name: name, short: short || name, abbr: abbr, color: color }; }
    function two(sp, spH, spA, tot, ov, un, mlH, mlA) {
      var r = [];
      if (mlH) r.push({ market: 0, line: 0, open: true, picks: [{ side: 0, line: 0, oddsE6: o(mlH) }, { side: 1, line: 0, oddsE6: o(mlA) }] });
      if (sp != null) r.push({ market: 2, line: sp, open: true, picks: [{ side: 0, line: sp, oddsE6: o(spH) }, { side: 1, line: -sp, oddsE6: o(spA) }] });
      if (tot != null) r.push({ market: 3, line: tot, open: true, picks: [{ side: 3, line: tot, oddsE6: o(ov) }, { side: 4, line: tot, oddsE6: o(un) }] });
      return r;
    }
    function soc(h1, d, a1, tot, ov, un) { return [{ market: 1, line: 0, open: true, picks: [{ side: 0, line: 0, oddsE6: o(h1) }, { side: 2, line: 0, oddsE6: o(d) }, { side: 1, line: 0, oddsE6: o(a1) }] }, { market: 3, line: tot, open: true, picks: [{ side: 3, line: tot, oddsE6: o(ov) }, { side: 4, line: tot, oddsE6: o(un) }] }]; }
    var half = Math.ceil(now / 1800) * 1800, later = function (k) { return Math.min(half + 1800 * k, at(0, 23, 30)); };
    var EV = [
      { eventId: id(1), sport: 'nba', league: 'NBA', startsAt: now - 5400, status: 'live', home: T('Celtics', 'BOS', '#007a33', 'Boston'), away: T('Lakers', 'LAL', '#552583', 'Los Angeles'), score: { home: 78, away: 72, clock: 'Q3 4:12', period: 3 }, markets: two(-45, -110, -110, 2215, -110, -110, -195, 165), open: false },
      { eventId: id(2), sport: 'epl', league: 'Premier League', startsAt: now - 4000, status: 'live', home: T('Arsenal', 'ARS', '#ef0107'), away: T('Liverpool', 'LIV', '#c8102e'), score: { home: 1, away: 1, clock: "63'", period: 2 }, markets: soc(190, 175, 230, 25, -130, 105), open: false },
      { eventId: id(3), sport: 'nfl', league: 'NFL', startsAt: later(2), status: 'scheduled', home: T('Bills', 'BUF', '#00338d', 'Buffalo'), away: T('Chiefs', 'KC', '#c8102e', 'Kansas City'), markets: two(-25, -112, -108, 475, -110, -110, -140, 120), open: true },
      { eventId: id(4), sport: 'nhl', league: 'NHL', startsAt: later(3), status: 'scheduled', home: T('Maple Leafs', 'TOR', '#00205b', 'Toronto'), away: T('Rangers', 'NYR', '#0038a8', 'New York'), markets: two(-15, 160, -190, 65, -105, -115, -145, 125), open: true },
      { eventId: id(5), sport: 'nba', league: 'NBA', startsAt: later(4), status: 'scheduled', home: T('Knicks', 'NYK', '#f58426', 'New York'), away: T('Nuggets', 'DEN', '#0e2240', 'Denver'), markets: two(20, -110, -110, 2290, -110, -110, 110, -130), open: true },
      { eventId: id(6), sport: 'ucl', league: 'Champions League', startsAt: later(1), status: 'scheduled', home: T('Real Madrid', 'RMA', '#3d195b'), away: T('Bayern', 'BAY', '#dc052d'), markets: soc(140, 260, 185, 25, -150, 125), open: true },
      { eventId: id(7), sport: 'nfl', league: 'NFL', startsAt: at(1, 13), status: 'scheduled', home: T('Eagles', 'PHI', '#004c54', 'Philadelphia'), away: T('Cowboys', 'DAL', '#041e42', 'Dallas'), markets: two(-65, -110, -110, 445, -112, -108, -280, 230), open: true },
      { eventId: id(8), sport: 'ncaaf', league: 'College FB', startsAt: at(1, 16), status: 'scheduled', home: T('Ohio State', 'OSU', '#bb0000', 'Buckeyes'), away: T('Georgia', 'UGA', '#ba0c2f', 'Bulldogs'), markets: two(-30, -105, -115, 515, -110, -110, -150, 130), open: true },
      { eventId: id(9), sport: 'epl', league: 'Premier League', startsAt: at(1, 10), status: 'scheduled', home: T('Man City', 'MCI', '#6cabdd'), away: T('Chelsea', 'CHE', '#034694'), markets: soc(-125, 290, 320, 35, 115, -140), open: true },
      { eventId: id(10), sport: 'ufc', league: 'UFC', startsAt: at(1, 21), status: 'scheduled', home: T('Pereira', 'PER', '#7a3b2e', 'Light heavyweight'), away: T('Adesanya', 'ADE', '#2a2520', 'Light heavyweight'), markets: two(null, 0, 0, null, 0, 0, -155, 130), open: true }
    ];
    var q = null; try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
    var closed = !!(q && q.get('closed') === '1'), feedOff = !!(q && q.get('feed') === '0');
    if (feedOff) EV.forEach(function (e) { e.open = false; });
    var BOOK = { t: 'book', paused: false, closed: closed, closedWhy: closed ? 'bank' : '', freeBank: closed ? '20000000' : '20000000000', minStake: '1000000', maxStake: '500000000', maxPayout: '5000000000', eventCap: '5000000000', marketCap: '2500000000', marginBps: 450 };
    var SPORTS = [{ key: 'nfl', name: 'NFL', order: 1 }, { key: 'nba', name: 'NBA', order: 2 }, { key: 'nhl', name: 'NHL', order: 3 }, { key: 'ncaaf', name: 'College FB', order: 4 }, { key: 'epl', name: 'Premier League', order: 5 }, { key: 'ucl', name: 'Champions League', order: 6 }, { key: 'ufc', name: 'UFC', order: 7 }];
    function L(e, m, side) { var x = null; e.markets.forEach(function (mm) { if (mm.market === m) mm.picks.forEach(function (p) { if (p.side === side) x = p; }); }); return { eventId: e.eventId, startsAt: e.startsAt, market: m, side: side, line: x ? x.line : 0, oddsE6: x ? x.oddsE6 : 2000000 }; }
    var past = function (dd) { return now - dd * 86400; };
    var oldEv = { eventId: id(20), sport: 'nfl', league: 'NFL', startsAt: past(2), status: 'final', home: T('Eagles', 'PHI', '#004c54'), away: T('Commanders', 'WAS', '#5a1414'), score: { home: 27, away: 17, clock: '' }, markets: two(-35, -110, -110, 445, -110, -110, -180, 155), open: false };
    var oldEv2 = { eventId: id(21), sport: 'nhl', league: 'NHL', startsAt: past(1), status: 'final', home: T('Bruins', 'BOS', '#fcb514'), away: T('Rangers', 'NYR', '#0038a8'), score: { home: 3, away: 2, clock: '' }, markets: two(-15, 150, -175, 55, -110, -110, -120, 110), open: false };
    var oldEv3 = { eventId: id(22), sport: 'epl', league: 'Serie A', startsAt: past(1), status: 'postponed', home: T('Roma', 'ROM', '#8e1f2f'), away: T('Napoli', 'NAP', '#12a0d7'), score: null, markets: soc(150, 220, 180, 25, -110, -110), open: false };
    var BETS = [
      { betId: '5', player: DEMO_ME.toLowerCase(), placedAt: now - 1800, stake: '25000000', payout: '0', legs: [L(EV[0], 2, 0)], state: 'open', paid: '0' },
      { betId: '4', player: DEMO_ME.toLowerCase(), placedAt: now - 3600, stake: '10000000', payout: '0', legs: [L(EV[6], 2, 0), L(EV[5], 1, 0)], state: 'open', paid: '0' },
      { betId: '3', player: DEMO_ME.toLowerCase(), placedAt: past(2), stake: '25000000', payout: '47727272', legs: [Object.assign(L(oldEv, 2, 0), { outcome: 'win', score: { home: 27, away: 17 } })], state: 'won', paid: '47727272' },
      { betId: '2', player: DEMO_ME.toLowerCase(), placedAt: past(1), stake: '10000000', payout: '21000000', legs: [Object.assign(L(oldEv2, 0, 1), { outcome: 'lose', score: { home: 3, away: 2 } })], state: 'lost', paid: '0' },
      { betId: '1', player: DEMO_ME.toLowerCase(), placedAt: past(1), stake: '10000000', payout: '19090909', legs: [Object.assign(L(oldEv3, 3, 4), { outcome: 'void' })], state: 'void', paid: '10000000' }
    ];
    BETS.forEach(function (b) { b.payout = b.payout !== '0' ? b.payout : String(payout6(b.stake, b.legs)); });
    var nextId = 6;
    function emit(f, ms) { setTimeout(function () { frame(JSON.parse(JSON.stringify(f))); }, ms || 30); }
    function find(id0) { var r = null; EV.forEach(function (e) { if (e.eventId.toLowerCase() === String(id0).toLowerCase()) r = e; }); return r; }
    function legsOf(picks) { return picks.map(function (p) { var e = find(p.eventId); return e ? L(e, p.market, p.side) : null; }); }
    function maxStakeFor(legs) { var dec = legs.reduce(function (m, l) { return m * l.oddsE6 / 1e6; }, 1), free = Number(BOOK.freeBank) / 1e6, byBank = dec > 1 ? free / (dec - 1) : 1e9, byPay = Number(BOOK.maxPayout) / 1e6 / dec; return Math.floor(Math.min(Number(BOOK.maxStake) / 1e6, byBank, byPay) * 100) / 100; }
    return {
      send: function (m) {
        if (m.t === 'hello') { emit({ t: 'board', serverMs: Date.now(), chainId: 999, contract: DEMO_BOOK, book: BOOK, sports: SPORTS, events: EV.concat([oldEv, oldEv2, oldEv3]) }); emit(BOOK, 40); emit({ t: 'status', serverMs: Date.now(), feedOk: !feedOff, chainOk: true }, 45); emit({ t: 'mybets', player: DEMO_ME.toLowerCase(), bets: BETS }, 60); }
        else if (m.t === 'mybets') emit({ t: 'mybets', player: DEMO_ME.toLowerCase(), bets: BETS }, 80);
        else if (m.t === 'quote') {
          var legs = legsOf(m.legs || []);
          if (BOOK.closed) return emit({ t: 'refused', qid: m.qid, code: 1, why: 'the book is closed for now' }, 120);
          if (legs.some(function (l, i) { var e = find(m.legs[i].eventId); return !l || !e || !e.open; })) return emit({ t: 'refused', qid: m.qid, code: 4, why: 'this game is closed for betting' }, 120);
          var mx = maxStakeFor(legs);
          emit({ t: 'quote', qid: m.qid, legs: legs, stake: m.stake, payout: String(payout6(m.stake, legs)), deadline: Math.floor(Date.now() / 1000) + 20, maxStake: to6(mx), quoteSig: '0x' }, 140);
        } else if (m.t === 'bet') {
          emit({ t: 'accepted', qid: m.qid, nonce: m.nonce }, 200);
          var b = { betId: String(nextId++), player: DEMO_ME.toLowerCase(), placedAt: Math.floor(Date.now() / 1000), stake: m.stake, payout: String(payout6(m.stake, m.legs)), legs: m.legs, state: 'open', paid: '0', txHash: '' };
          BETS.unshift(b);
          emit({ t: 'placed', qid: m.qid, nonce: m.nonce, betId: b.betId, txHash: '0x', block: 0, stake: m.stake, payout: b.payout, legs: m.legs }, 900);
        }
      },
      hello: function () { this.send({ t: 'hello' }); }
    };
  }

  /* ==== start ==== */
  function start(cfg) {
    var q = null; try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
    S.cfg = cfg || {};
    var c = S.cfg.contracts || {};
    S.addr = isAddr(c.sportsbook) ? c.sportsbook : '';
    if (S.addr && E) { try { S.addr = E.getAddress(S.addr.toLowerCase()); } catch (e) { S.addr = ''; } }
    S.api = S.cfg.sports && typeof S.cfg.sports.api === 'string' ? S.cfg.sports.api.trim() : S.cfg.games && typeof S.cfg.games.api === 'string' ? S.cfg.games.api.trim() : '';
    S.host = String(S.api).replace(/^[a-z]+:\/\//i, '').replace(/\/+$/, '');
    S.soon = !S.addr || !S.host;
    S.demo = !!(S.soon || !E || (q && q.get('demo') === '1'));
    if (GW) GW.init(S.cfg);
    if (S.demo) { S.bal = 1000; NET = demoBook(); NET.send({ t: 'hello' }); }
    else {
      NET = liveNet();
      setTimeout(function () { GW.restore().then(function (r) { if (r && !S.account) return setAccount(r.eth, r.account); }).catch(function () { /* stay disconnected */ }); }, 250);
      setInterval(function () { if (!document.hidden && S.account) readWallet().then(paint); }, 30000);
      document.addEventListener('visibilitychange', function () { if (!document.hidden && S.account) readWallet().then(paint); });
    }
    paint();
  }
  function fitViewport() {
    var vv = window.visualViewport, r = el.root; if (!vv) return;
    var kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)), f = document.activeElement;
    if (kb > 80) { r.style.bottom = 'auto'; r.style.top = vv.offsetTop + 'px'; r.style.height = vv.height + 'px'; if (f && f.tagName === 'INPUT' && f.scrollIntoView) f.scrollIntoView({ block: 'center' }); }
    else { r.style.removeProperty('bottom'); r.style.removeProperty('top'); r.style.removeProperty('height'); }
  }
  function boot() {
    el = { root: $('sbRoot'), main: $('sbMain'), view: $('sbView'), who: $('sbWho'), whoAddr: $('sbWhoAddr'), menu: $('sbMenu'), mode: $('sbMode'),
      slip: $('sbSlip'), slipBody: $('sbSlipBody'), slipFoot: $('sbSlipFoot'), bar: $('sbBar'), barCnt: $('sbBarCnt'), barPays: $('sbBarPays'), scrim: $('sbScrim'), toast: $('sbToast') };
    el.root.addEventListener('click', onClick);
    el.root.addEventListener('input', onInput);
    el.root.addEventListener('keydown', function (e) { if (e.target.id === 'sbStake' && e.key === 'Enter') e.target.blur(); });
    el.scrim.addEventListener('click', function () { openSlip(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.slipOn) openSlip(false); });
    el.menu.addEventListener('click', openMenu);
    el.who.addEventListener('click', function () { if (!S.demo && !S.account && !S.soon) connect(false); else openMenu(); });
    window.addEventListener('resize', fitNames);
    if (window.visualViewport) { window.visualViewport.addEventListener('resize', fitViewport); window.visualViewport.addEventListener('scroll', fitViewport); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (el.view) fitNames(); });
    /* live scores and clocks: a light redraw every few seconds keeps the times right */
    setInterval(function () { if (!document.hidden) { if (S.pending && S.pending.length) askList(); DRAWN = ''; paint(); } }, 30000);
    fetch('config.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('config'); return r.json(); }).then(start, function () { start(null); });
  }
  window.__sb = { S: S, paint: paint, openSlip: openSlip, frame: frame };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
