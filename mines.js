/* confetti_ — mines.js (games4)
   The mines page (mines.html, mines.css, games.css, games2.css): twenty-five tiles, some of them mines, and one
   decision that gets harder with every press.

   THE GAME is the contract's (GAMES_SPEC_ADDENDA.md J.5, gamesmath2.js): the stake and the number of mines (1 to 24)
   are chosen before the start; the two seeds place the mines; every safe tile turned raises what a cash-out pays
   (0.99 x C(25, k) / C(25 - m, k) of the stake after k safe tiles with m mines); a mine ends the game and the stake is
   lost. A cash-out may be taken after the first safe tile, at any time.

   THE PAGE: the board fills the width, every tile a key. Two figures are always in sight over it: what the next safe
   tile makes of the stake, and what a cash-out pays now. A safe tile turns with its gain on it. The keys under the
   thumb: Pick for me (one tile nobody chose, picked by the browser's own dice) and Cash out, which carries its amount
   from the moment it can be pressed. A mine ends the game with the whole board shown: where every mine lay, as the
   game server tells it, and Fair? lays them again from the two seeds. A player who walks away is cashed out by the
   clock (or gets the stake back when no tile was turned): the last twenty seconds say so.

   The socket is gamesession.js's (live: the game server; demo: gamesdemo2.js). Everything above it is the same code. */
(function () {
  'use strict';

  var G = window.ConfettiGamesMath, M = window.ConfettiGames2, GSM = window.ConfettiGameSession, U = GSM.util, K = window.ConfettiGames2Kit, W = G.WIRE.mines;
  var h = U.h, add = U.add, btn = U.btn, txt = U.txt, show = U.show, usd = U.usd, usdShort = U.usdShort, perf = U.perf, lsGet = U.lsGet, lsSet = U.lsSet, reduced = U.reduced;
  var from6 = K.from6, cents = K.cents;
  var LS = { amt: 'confetti.mines.amount', mines: 'confetti.mines.mines' };
  var UNIT = { game: 'mines', name: 'mines', unit: 'game', Unit: 'Game', units: 'games', fixed: 'when the game was started', GS: null, capped: function () { return !!(ST && ST.capped); }, cap: function () { return ST ? ST.cap : null; } };
  var CLOCK_SHOW = 20000, SAID_MS = 1500, BIG_X100 = 1000, TILES = 25;
  var MINE = '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><path d="M50 12V30M50 70V88M12 50H30M70 50H88M23 23L36 36M64 64L77 77M23 77L36 64M64 36L77 23" fill="none" stroke="currentColor" stroke-width="10" stroke-linecap="round"/><circle cx="50" cy="50" r="26" fill="currentColor"/><path d="M38 43Q41 36 49 35" fill="none" stroke="rgba(253,250,243,0.75)" stroke-width="5" stroke-linecap="round"/></svg>';

  var el = {}, GS = null, OWED = null, ST = null, A = null, tiles = [];
  var P = { m: 3, res: null, key: null, why: '', lineKey: '', clockShown: false };
  var GAME = null, history = [], usedCommits = {};

  function b6(v) { return v == null ? null : BigInt(Math.round(v * 100)) * 10000n; }
  function st() { return { cap: ST ? ST.cap : null, room: ST ? ST.room : null, maxBet: ST && ST.maxBet != null ? ST.maxBet : b6(GS.S.maxBet) }; }
  /* the table that takes a big bet (config contracts.mines2): any stake up to the most is taken with any mines, the
     game never cashes out by itself at a limit, and a cash-out's profit above what the contract pays now is paid up to
     it and the rest is owed by the owner, by hand */
  function bigOn() { return !!(ST && ST.big); }
  function owedAbove() { return ST && ST.owedAbove != null ? ST.owedAbove : null; }
  /* the profit above which this game (or the stake typed, at rest) is owed by hand, when its best run can win more */
  function fullPay6(oa) {
    var g = GAME, live = g && !g.over && g.stake6 != null, stake6 = live ? g.stake6 : A && A.usd > 0 ? b6(A.usd) : null, m = live ? g.m : P.m;
    if (oa == null || stake6 == null) return null;
    var mx = M.mnPay(stake6, m, TILES - m) - stake6; return mx > 0n ? stake6 * oa / mx : null;
  }
  function overOwed() {
    if (!bigOn()) return null;
    var g = GAME, live = g && !g.over && g.stake6 != null, oa = live && g.cap6 != null ? g.cap6 : owedAbove();
    var stake6 = live ? g.stake6 : A && A.usd > 0 ? b6(A.usd) : null, m = live ? g.m : P.m;
    if (oa == null || stake6 == null) return null;
    return M.mnPay(stake6, m, TILES - m) - stake6 > oa ? oa : null;
  }
  /* the big table: the most profit a game is paid (the limit a running game opened with; at rest, the one of the
     moment), and a cash-out as it is PAID: the stake and that much at most. No figure of a cash-out, running or still
     to come, is ever shown above it. On any other table: the rules' own. */
  function limitOf(g) {
    if (!bigOn()) return null;
    var c = g ? (g.cap6 != null ? g.cap6 : g.signed6 > 0n ? g.signed6 : null) : null;
    return c != null ? c : owedAbove();
  }
  function paidPay6(pay6, stake6, g) { var c = limitOf(g); return c != null && pay6 > stake6 + c ? stake6 + c : pay6; }
  /* ... and a multiple as it is paid: never above (the stake and the most a win pays) over the stake. The x's on the
     board, the next tile's and the cash-out's all go through it, so they still add up to what the cash-out pays. */
  function paidX100(x100, stake6, g) {
    var c = limitOf(g), top;
    if (c == null || stake6 == null || !(stake6 > 0n)) return x100;
    top = Number((stake6 + c) * 100n / stake6);
    return x100 > top ? top : x100;
  }
  function overLimit(pay6, stake6, g) { var c = limitOf(g); return c != null && pay6 > stake6 + c; }
  function s6now() { return A.usd > 0 ? b6(A.usd) : 0n; }
  function minBet() { return GS.S.minBet > 0 ? GS.S.minBet : 1; }
  function playing() { return !!GAME && !GAME.over; }
  function busy() { return playing(); }
  function minesWord(n) { return n + (n === 1 ? ' mine' : ' mines'); }
  /* a multiplier for a tile or a figure: 1.13x, 24.75x, 2,277x, 12.6kx, 5.1Mx */
  function xw(x100) {
    if (x100 >= 100000000) return (x100 / 100000000).toFixed(1) + 'Mx';
    if (x100 >= 1000000) return (x100 / 100000).toFixed(x100 >= 10000000 ? 0 : 1) + 'kx';
    if (x100 >= 10000) return Math.floor(x100 / 100).toLocaleString('en-US') + 'x';
    return (x100 / 100).toFixed(2) + 'x';
  }
  /* the largest stake that fits right now with these mines (the server's own figure; the page's sum until it speaks) */
  function maxStake6(m) {
    var s = st(), mm = m == null ? P.m : m, v = ST && ST.maxStakes && ST.maxStakes[mm - 1] != null ? ST.maxStakes[mm - 1] : M.mnMaxStake(mm, s);
    return v != null && s.maxBet != null && v > s.maxBet ? s.maxBet : v;
  }

  /* ==== the board ==== */
  function buildBoard() {
    el.board.textContent = ''; tiles = [];
    for (var i = 0; i < TILES; i++) {
      var b = btn('mn-tile', null, (function (k) { return function () { press(k); }; })(i));
      b.style.setProperty('--i', String(i));
      el.board.appendChild(b); tiles.push(b);
    }
    paintBoard();
  }
  function tileName(i) { return 'Row ' + (Math.floor(i / 5) + 1) + ', tile ' + (i % 5 + 1); }
  function setTile(i, cls, html, label) {
    var b = tiles[i], k = cls + '|' + (html || '');
    if (b._k === k) return;
    b._k = k; b.className = 'mn-tile' + (cls ? ' ' + cls : '');
    if (html != null) b.innerHTML = html; else b.textContent = '';
    b.setAttribute('aria-label', tileName(i) + ': ' + label);
  }
  function gainHtml(x100, plus) { var s = (plus ? '+' : '') + xw(x100); return '<b' + (s.length >= 7 ? ' class="is-xlong"' : s.length >= 6 ? ' class="is-long"' : '') + '>' + s + '</b>'; }
  /* what a safe tile shows: the first one turned, the board's multiple then; every later one, only what it added. So the
     x's on the board add up to the multiple the cash out pays (the owner, 2026-11-29: "add all those xs"). */
  function addedX100(g, i) {
    var k = g.picks.indexOf(i), now = paidX100(g.safeAt[i], g.stake6, g);
    return k <= 0 ? { x100: now, plus: false } : { x100: now - paidX100(g.safeAt[g.picks[k - 1]], g.stake6, g), plus: true };
  }
  /* every tile as the game has it now */
  function paintBoard() {
    var g = GAME, i;
    el.board.classList.toggle('is-rest', !g);
    for (i = 0; i < TILES; i++) {
      var t = tiles[i];
      if (!g) { setTile(i, '', null, 'not turned'); t.disabled = false; continue; }
      var safe = g.safeAt[i], anim = g.fresh[i] ? ' ' + g.fresh[i] : '';
      if (g.mineTile === i) setTile(i, 'is-hit' + anim, MINE, 'a mine: the game is over');
      else if (safe) { var add = addedX100(g, i); setTile(i, 'is-safe' + anim, gainHtml(add.x100, add.plus), 'safe, ' + (add.plus ? 'adds ' : '') + xw(add.x100)); }
      else if (g.over && g.shown && g.mines && g.mines.indexOf(i) >= 0) setTile(i, 'is-mine is-show', MINE, 'a mine');
      else if (g.over && g.shown) setTile(i, 'is-left is-show', null, 'safe, not turned');
      else if (g.pend && g.pend.kind === 1 && g.pend.tile === i) setTile(i, 'is-wait', null, 'turning');
      else setTile(i, '', null, 'not turned');
      t.disabled = false;
    }
  }
  /* a tile pressed */
  function press(i) {
    var g = GAME;
    if (!g || g.over) {
      if (GS.S.booted && !GS.gate()) { GS.say((P.res ? 'Press Play again' : 'Press Play') + ' first: then every tile is yours to turn.', true, 4500); paintSay(); }
      return;
    }
    if (g.seen[i]) return;
    if (g.phase === 'acting' && g.pend && g.pend.kind === 1) { g.queue = i; return; }       /* (a quick second press: sent when the first is answered) */
    if (g.phase !== 'play') return;
    pick(i);
  }
  function pick(i) {
    var g = GAME;
    if (!g || g.phase !== 'play' || g.seen[i] || !g.turn) return;
    var step = g.turn.step, a = { player: GS.me(), gameId: g.gameId, step: step, kind: 1, tile: i };
    a.sig = GS.sign('act', { gameId: g.gameId, step: step, kind: 1, tile: i });
    if (!GS.send(W.act(a))) { GS.say('The connection dropped before that could be sent. Press again.', false, 5000); paintAll(); return; }
    g.phase = 'acting'; g.pend = { kind: 1, tile: i, step: step }; g.lastTurn = g.turn; g.turn = null; g.deadline = 0;
    GS.say('');
    K.buzz(0);
    paintAll();
  }
  function pickForMe() {
    var g = GAME;
    if (!g || g.over || g.phase !== 'play') return;
    var free = [], i;
    for (i = 0; i < TILES; i++) if (!g.seen[i]) free.push(i);
    if (!free.length) return;
    var r = new Uint32Array(1);
    try { window.crypto.getRandomValues(r); } catch (e) { r[0] = Math.floor(Math.random() * 4294967296); }
    pick(free[r[0] % free.length]);
  }
  function cashOut() {
    var g = GAME;
    if (!g || g.phase !== 'play' || !g.picks.length || !g.turn) return;
    var step = g.turn.step, a = { player: GS.me(), gameId: g.gameId, step: step, kind: 2, tile: 0 };
    a.sig = GS.sign('act', { gameId: g.gameId, step: step, kind: 2, tile: 0 });
    if (!GS.send(W.act(a))) { GS.say('The connection dropped before that could be sent. Press again.', false, 5000); paintAll(); return; }
    g.phase = 'acting'; g.pend = { kind: 2, step: step }; g.lastTurn = g.turn; g.turn = null; g.deadline = 0; g.queue = null;
    GS.say('');
    paintAll();
  }

  /* ==== a game ==== */
  function freeCommit() { var c = GS.S.commits || [], i; for (i = 0; i < c.length; i++) if (!usedCommits[c[i]]) return c[i]; return null; }
  function start() {
    var stake6 = b6(A.usd), nonce = GS.nextNonce(), commit = freeCommit(), m = P.m;
    if (!commit || playing()) return;
    var seed = GS.playerSeed({ mines: m, stake: stake6 }), cap6 = ST && ST.cap != null ? ST.cap : 0n;
    var bet = { player: GS.me(), stake: stake6, mines: m, payCap: cap6, commit: commit, playerSeed: seed, nonce: nonce };
    bet.sig = GS.sign('bet', bet);
    var g = { nonce: String(nonce), gameId: '', stake6: stake6, usd: A.usd, m: m, commit: commit, playerSeed: seed, signed6: cap6, cap6: null, phase: 'sent', paid: false, over: false,
      picks: [], seen: {}, safeAt: {}, fresh: {}, acts: [], turn: null, lastTurn: null, pend: null, queue: null, deadline: 0, mineTile: null, mines: null, shown: false, early: [], contract: GS.S.demo ? 'demo' : String(GS.S.addr || '') };
    if (!GS.send(W.bet(bet))) { GS.say('The connection dropped. Nothing was staked.', false, 5000); paintAll(); return; }
    GAME = g; usedCommits[commit] = true;
    P.res = null; GS.say('');
    GS.showTable();
    paintAll();
  }
  function onOpened(m) {
    var g = GAME;
    if (!g || g.nonce !== m.nonce) return;
    g.gameId = m.gameId; g.phase = 'open';
    if (m.payCap != null) g.cap6 = m.payCap;
    if (!g.paid) { g.paid = true; GS.demoMove(-g.usd); GS.spent(g.usd); }
    /* the tiles rise: the board is live */
    if (!reduced()) { el.board.classList.remove('is-rise'); void el.board.offsetWidth; el.board.classList.add('is-rise'); setTimeout(function () { el.board.classList.remove('is-rise'); }, 700); }
    paintAll();
    var early = g.early; g.early = [];
    early.forEach(function (x) { if (GAME === g) onFrame(x[0], x[1]); });
  }
  function onTurn(m, raw) {
    var g = GAME, t = W.turn(raw);
    if (!g || m.gameId !== g.gameId || g.over) return;
    g.turn = { step: m.step, can: m.can, cashout6: t.cashout, next6: t.nextCashout, nextEnds: t.nextEnds }; g.deadline = m.deadline; g.phase = 'play'; g.pend = null;
    paintAll();
    if (g.queue != null) { var q = g.queue; g.queue = null; if (!g.seen[q]) pick(q); }
  }
  /* the answer to a pick */
  function onDraw(raw) {
    var d = W.draw(raw), g = GAME;
    if (!g || d.gameId !== g.gameId || g.over || g.seen[d.tile]) return;
    g.seen[d.tile] = true; g.acts.push({ kind: 1, tile: d.tile });
    if (d.safe) {
      g.picks.push(d.tile);
      g.safeAt[d.tile] = M.mnX100(g.m, g.picks.length); g.fresh[d.tile] = 'is-turn';
      live(tileName(d.tile) + ' is safe: ' + xw(paidX100(g.safeAt[d.tile], g.stake6, g)) + '.');
      K.buzz(0);
      bump(el.outV); bump(el.nextV);
    } else {
      g.mineTile = d.tile; g.fresh[d.tile] = 'is-turn'; g.queue = null;
      live(tileName(d.tile) + ' is a mine.');
      if (!reduced()) { el.board.classList.remove('is-shake'); void el.board.offsetWidth; el.board.classList.add('is-shake'); }
      K.buzz(0.7);
    }
    if (g.pend && g.pend.kind === 1 && g.pend.tile === d.tile) g.pend = null;
    paintAll();
    setTimeout(function () { if (g.fresh[d.tile]) { delete g.fresh[d.tile]; if (GAME === g) paintBoard(); } }, 320);
  }
  function bump(n) { if (reduced()) return; n.classList.remove('is-bump'); void n.offsetWidth; n.classList.add('is-bump'); }
  /* the game is over: the sum worked out here from what was turned, the whole board shown as the server tells it */
  function onResult(m, raw) {
    var g = GAME, r = W.result(raw);
    if (!g || m.gameId !== g.gameId || g.over) return;
    var outcome = m.outcome || r.outcome, mine = outcome === 'mine';
    if (mine && g.mineTile == null && r.mineTile != null) { g.mineTile = r.mineTile; g.seen[r.mineTile] = true; }
    if (outcome === 'cashout' && !(g.acts.length && g.acts[g.acts.length - 1].kind === 2)) g.acts.push({ kind: 2, tile: 0 });
    var k = g.picks.length, cap6 = g.cap6 != null ? g.cap6 : g.signed6 > 0n ? g.signed6 : null, rp = mine ? 0n : M.mnPay(g.stake6, g.m, k), c = M.capCut(rp, g.stake6, cap6);
    g.rule6 = rp; g.pay6 = c.payout; g.closed = bigOn() && (!!c.cut || m.emptied === true); g.cut = bigOn() ? null : K.cutOf(c, cap6); g.capUsd = cap6 != null ? from6(cap6) : null;
    g.mines = r.mines && r.mines.length ? r.mines.slice() : null; g.outcome = outcome; g.abandoned = !!m.abandoned;
    g.over = true; g.phase = 'over'; g.turn = null; g.pend = null; g.queue = null; g.deadline = 0; g.overAt = perf();
    /* (a cash-out is a fraction of the stake, counted to the millionth: what is said is it to the cent below, the
       wallet gets all of it, the record keeps it whole: games2.js) */
    /* (the big table, a cash-out its limit cut: said, kept and shared at the multiple that was PAID; the rules' own, rx100,
       only decides whether the win card comes up) */
    var pay = K.floor6(g.pay6), net = cents(pay - g.usd), rx100 = mine ? 0 : M.mnX100(g.m, k), x100 = bigOn() && c.cut ? paidX100(rx100, g.stake6, g) : rx100;
    K.payDemo(GS, g.pay6);
    if (GS.S.demo && GS.demoRefill(Math.max(A.usd, minBet()))) GS.say(GS.refillWords(), true, 6000);
    if (m.payout != null && m.payout !== g.pay6) GS.say('The server pays ' + usd(from6(m.payout)) + ' for that game: Fair? shows the check.', false, 9000);
    var res = words(g, pay, net, k, x100); if (g.closed && !(ST && ST.capped)) { GS.S.paused = true; document.documentElement.classList.add('gm-closed'); }      /* (the house is empty: the table is closed; the next status says so too) */
    P.res = { gameId: g.gameId, pay: pay, net: net, usd: g.usd, m: g.m, k: k, x100: x100, outcome: outcome, words: res, cut: g.cut, at: perf() };
    record(g, pay, net, res, k, x100);
    if (!GS.S.demo) GS.readSoon();
    live(res.say);
    /* the board: at once on a cash-out; a beat after a mine, so the mine is seen first */
    setTimeout(function () { if (GAME === g) { g.shown = true; paintBoard(); } }, mine && !reduced() ? 420 : 60);
    var owed = g.cut ? g.cut.owed : 0;
    if ((net > 0 || owed) && rx100 >= BIG_X100) {
      var lv = K.bigLevel(rx100 / 100), sr = el.board.getBoundingClientRect();
      K.burst(sr.left + sr.width / 2, sr.top + sr.height * 0.5, lv);
      K.bigCard(el.stage, '+' + usd(cents(net + owed)), g.closed ? (ST && ST.capped ? 'the most a win pays now' : 'everything in the house') : xw(x100) + ' your ' + usdShort(g.usd), lv, 2600);
      K.buzz(Math.max(0.3, lv));
    }
    paintAll();
    setTimeout(function () { if (GAME === g) paintAll(); }, SAID_MS + 30);
  }
  /* the result in plain words */
  function words(g, pay, net, k, x100) {
    var stake = usdShort(g.usd), tilesW = k + (k === 1 ? ' safe tile' : ' safe tiles'), head, small, say, key, line;
    if (g.outcome === 'mine') {
      small = 'A mine on pick ' + (k + 1);
      say = (k ? 'A mine, after ' + tilesW + ': ' : 'A mine on the first tile: ') + 'your ' + stake + ' stays with the house.';
      return { say: say, short: say, key: 'A mine', line: small + '. The house took ' + usd(g.usd) + '.', net: net, small: small };
    }
    if (g.outcome === 'left' && !k) { say = 'Time ran out before a tile was turned: your ' + stake + ' is back.'; return { say: say, short: say, key: stake + ' back', line: 'No tile turned. Your ' + stake + ' came back.', net: net, small: 'No tile turned' }; }
    /* ('limit': one more safe tile would have won more than the table pays on one game: it cashed out by itself, in full) */
    head = g.outcome === 'cleared' ? 'Every safe tile turned' : g.outcome === 'left' ? 'Time ran out: cashed out for you after ' + tilesW : g.outcome === 'limit' ? 'The table’s limit: cashed out for you after ' + tilesW : 'Cashed out after ' + tilesW;
    small = g.outcome === 'cleared' ? 'Board cleared, ' + xw(x100) : (g.outcome === 'left' ? 'Cashed out by the clock, ' : g.outcome === 'limit' ? 'Cashed out at the table’s limit, ' : 'Cashed out at ') + xw(x100);
    if (g.closed) { var ob = K.owedBig(UNIT, head + ', ' + xw(x100), g.gameId, pay, null, net); ob.small = small; return ob; }
    if (g.cut) { var o = K.owedWords(UNIT, head + ', ' + xw(x100), g.gameId, g.cut, net); o.net = net; o.small = small; o.owed = g.cut.owed; return o; }
    say = head + ', ' + xw(x100) + ': you win ' + usd(net) + '.'; key = 'You win ' + usd(net); line = small + '. You won ' + usd(net) + '.';
    return { say: say, short: say, key: key, line: line, net: net, small: small };
  }
  function record(g, pay, net, res, k, x100) {
    var rec = { gameId: g.gameId, nonce: g.nonce, at: Date.now(), contract: g.contract, usd: g.usd, m: g.m, acts: g.acts.slice(), picks: g.picks.slice(), mineTile: g.mineTile, mines: g.mines ? g.mines.slice() : null, outcome: g.outcome, k: k, x100: x100, pay: pay, pay6: String(g.pay6), net: net,
      commit: g.commit, playerSeed: g.playerSeed, serverSeed: g.serverSeed || '', capUsd: g.capUsd, cut: g.cut, chainCut: g.chainCut || null, what: g.cut ? res.small + ' on ' + usdShort(g.usd) + ' with ' + minesWord(g.m) : '',
      res: { say: res.say, short: res.short, line: res.line, key: res.key, small: res.small, net: net }, isNew: true, v: 1 };
    history.unshift(rec);
    if (history.length > 40) history.length = 40;
    if (rec.cut) OWED.keep(rec);
    paintList();
  }
  function onSettled(m) {
    if (bigOn() && (K.emptied(GS, P, UNIT, m) || K.capSaid(GS, P, UNIT, m))) paintAll();      /* (the kit's own word: the house was emptied, or a win was paid the cap) */
    var g = GAME && GAME.gameId === m.gameId ? GAME : null, rec = history.filter(function (x) { return x.gameId === m.gameId && !x.kept; })[0];
    var chain = m.capped ? { owed: from6(m.capped.shortfall), paid: from6(m.capped.paidProfit), rule: from6(m.capped.ruleProfit) } : null;
    if (g) { g.serverSeed = m.serverSeed; g.chainCut = chain; }
    if (rec) { rec.serverSeed = m.serverSeed; if (chain) rec.chainCut = chain; rec.v++; OWED.update(rec); if (FAIR.sh && FAIR.sh.isOpen && FAIR.id === rec.gameId) fillFair(); paintList(); }
  }
  function onRefused(m) {
    var g = GAME;
    if (!g) return;
    if (!g.gameId && (!m.nonce || m.nonce === g.nonce)) {
      GAME = null;
      if (g.paid) GS.demoMove(g.usd);
      if (!GS.S.demo) GS.readSoon();
      GS.say(refusedWords(m.why, m), false, 9000);
      paintAll();
      return;
    }
    if (m.gameId === g.gameId && g.pend) {
      g.pend = null; g.queue = null; g.turn = g.lastTurn; g.phase = g.turn ? 'play' : g.phase;
      if (g.turn && !g.deadline) g.deadline = 0;
      GS.say(K.refusedActCommon(m.why) || 'That could not be taken just now. Press again.', false, 8000);
      paintAll();
    }
  }
  function refusedWords(why, m) {
    var w = String(why || '').toLowerCase(), s = st(), c = K.refusedCommon(UNIT, why), most = m && m.maxStake != null ? U.floorCents(from6(m.maxStake)) : null;
    if (c) return c;
    if (w === 'stake over the maximum') return 'A game\'s stake is ' + (s.maxBet != null ? usdShort(from6(s.maxBet)) : 'less') + ' at most. Nothing was taken.';
    if (w.indexOf('the house cannot cover') === 0) return 'The table cannot take that game right now' + (most > 0 ? ': with ' + minesWord(P.m) + ' the most is ' + usd(most) : '') + '. Nothing was taken.';
    if (w === 'no such mine count') return 'A board has 1 to 24 mines. Nothing was taken.';
    if (w === 'you already have a game open') return 'A game of yours is still open. It finishes first.';
    return 'The game server did not take that game. Nothing left your wallet.';
  }
  /* a page loaded again while a game of this wallet is open (live): the board as the server has it */
  function resume(m, raw) {
    if (GAME && !GAME.over) return;
    if (m.result || !m.gameId || !raw) return;
    var mm = Number(raw.mines) || 0, picks = Array.isArray(raw.picks) ? raw.picks.map(Number) : [];
    if (!(mm >= 1 && mm <= 24)) return;
    var g = GAME = { nonce: '', gameId: m.gameId, stake6: m.stake || 0n, usd: from6(m.stake || 0n), m: mm, commit: '', playerSeed: '', signed6: 0n, cap6: m.payCap != null ? m.payCap : null, phase: 'open', paid: true, over: false,
      picks: [], seen: {}, safeAt: {}, fresh: {}, acts: [], turn: null, lastTurn: null, pend: null, queue: null, deadline: 0, mineTile: null, mines: null, shown: false, early: [], contract: GS.S.demo ? 'demo' : String(GS.S.addr || '') };
    picks.forEach(function (t) { g.seen[t] = true; g.picks.push(t); g.safeAt[t] = M.mnX100(mm, g.picks.length); g.acts.push({ kind: 1, tile: t }); });
    P.m = mm; P.res = null;
    if (m.turn) { var t = G.COMMON.read('mines', Object.assign({ t: 'turn', game: 'mines', gameId: m.gameId }, m.turn)), tw = W.turn(m.turn); if (t) { g.turn = { step: t.step, can: t.can, cashout6: tw.cashout, next6: tw.nextCashout }; g.deadline = t.deadline; g.phase = 'play'; } }
    GS.say('Your game is still open: here it is.', true, 6000);
    paintAll();
  }

  /* ==== what may be started, and why not ==== */
  function problem() {
    var S = GS.S, a = A.usd, s = st(), most = maxStake6();
    if (S.moved) return { key: 'Reload the page', why: S.notice };
    if (S.paused) return { key: 'This table is closed for now', why: 'This table is closed for now.', closed: true };
    if (!(a > 0)) return { key: 'Type a stake', why: '', empty: true };
    if (a < minBet() - 1e-9) return { key: 'The least is ' + usdShort(minBet()), why: 'A game\'s stake is ' + usdShort(minBet()) + ' at least.' };
    if (s.maxBet != null && b6(a) > s.maxBet) return { key: 'The most is ' + usdShort(from6(s.maxBet)), why: 'A game\'s stake is ' + usdShort(from6(s.maxBet)) + ' at most.' };
    /* (a largest stake of 0: not even the smallest fits right now; said as closed for the moment, never as "the most is $0") */
    if (most != null && most <= 0n) return { key: 'Closed for a moment', why: mostWords(most) };
    if (most != null && b6(a) > most) return { key: 'The most is ' + usdShort(U.floorCents(from6(most))) + ' now', why: mostWords(most) };
    if (S.bal != null && a > S.bal + 1e-9) return { key: 'Not enough USDC', why: GS.holds() + '.', funds: true };
    if (!(S.demo && !S.walk) && S.account && GS.room() + 1e-9 < a && S.bal != null && S.bal >= a) return { key: 'Set up to play', why: 'This device\'s set-up does not cover ' + usdShort(a) + ' more. One sheet sets it up again.', act: 'setup' };
    return null;
  }
  /* THE TABLE'S LIMIT ON A GAME (the kit's 23:45 line): the table pays at most its limit over the stake on one game, and
     a game cashes out by itself, in full, when the next safe tile would go over it: nothing is ever cut. For this stake
     and these mines: how far the game can go (null: it can clear the board). The limit the page shows and signs is
     the least the game gets, so this is the least it can reach. */
  function reachNow(usdV, mm) {
    if (bigOn()) return null;      /* (the big table never cashes out by itself at a limit) */
    var cap6 = ST ? ST.cap : null, a = usdV == null ? A.usd : usdV, m = mm == null ? P.m : mm;
    if (cap6 == null || !(a > 0)) return null;
    var r = M.mnReach(b6(a), m, cap6);
    if (r.cleared || r.picks < 1) return null;
    return { cap6: cap6, k: r.picks, x100: r.x100, pay6: r.cashout };
  }
  function reachNodes(o) {
    return ['This table pays up to ', h('b', null, usdShort(from6(o.cap6))), ' over your stake: the game cashes out by itself after ', h('b', null, o.k + (o.k === 1 ? ' safe tile' : ' safe tiles')), '.'];
  }
  /* why a stake is over what the table takes with these mines: the first safe tile must fit the limit */
  function mostWords(most) {
    var m6 = U.floorCents(from6(most));
    return m6 >= minBet() ? 'With ' + minesWord(P.m) + ' the table takes ' + usd(m6) + ' at most right now: the first safe tile has to fit its limit.' : 'The table cannot take a game with ' + minesWord(P.m) + ' right now: its first safe tile would not fit the limit.';
  }
  function beside() { return !!(el.root && el.root.classList.contains('is-beside')); }
  function chipWhy(v) {
    var S = GS.S, s = st(), most = maxStake6();
    if (v < minBet() - 1e-9) return 'A game\'s stake is ' + usdShort(minBet()) + ' at least.';
    if (s.maxBet != null && b6(v) > s.maxBet) return 'A game\'s stake is ' + usdShort(from6(s.maxBet)) + ' at most.';
    if (most != null && b6(v) > most) return mostWords(most);
    if (S.bal != null && v > S.bal + 1e-9) return GS.holds() + ': not enough for a ' + usdShort(v) + ' game.';
    return '';
  }
  function setMines(n) {
    n = Math.max(1, Math.min(24, Math.round(Number(n) || 3)));
    if (playing()) return;
    P.m = n; lsSet(LS.mines, String(n)); P.lineKey = '';
    if (GAME && GAME.over) { GAME = null; P.res = null; }
    GS.say(''); paintAll();
  }

  /* ==== painting ==== */
  function keyState() {
    var S = GS.S, g = GAME, gt, pr, R = P.res;
    if (!S.booted) return { label: 'One moment…', busy: true };
    if (S.busy) return { label: S.busy, busy: true };
    if (g && (g.phase === 'sent' || g.phase === 'open')) return { label: 'Starting…', busy: true };
    if (g && !g.over) {
      if (g.pend && g.pend.kind === 2) return { label: 'Cashing out…', busy: true, two: true };
      if (!g.picks.length) return { label: 'Cash out', quiet: true, two: true, act: 'early' };
      return { label: 'Cash out ' + usd(K.floor6(paidPay6(M.mnPay(g.stake6, g.m, g.picks.length), g.stake6, g))), act: 'cash', cash: true, two: true, wait: g.phase !== 'play' };
    }
    if (g && g.over && R && perf() - R.at < SAID_MS) return { label: R.words.key, said: R.net > 0 || R.cut ? 'won' : R.pay > 0 ? 'even' : 'lost' };
    if ((gt = GS.gate())) return { label: gt.label, act: gt.act, busy: !!gt.busy, why: gt.why || '' };
    if (S.netDown) return { label: 'Reconnecting…', busy: true };
    if ((pr = problem())) return { label: pr.key, dis: !pr.act, act: pr.act, why: pr.why || '', empty: !!pr.empty };
    if (!freeCommit()) return { label: 'One moment…', busy: true };
    return { label: (R ? 'Play again ' : 'Play ') + usdShort(A.usd), act: 'start' };
  }
  function paintKey() {
    var k = keyState(), b = el.go, g = GAME;
    P.key = k; P.why = k.why || '';
    txt(b, k.label);
    b.className = 'sm-btn gm-go ' + (k.quiet ? 'is-primary is-quiet' : k.said ? 'is-primary is-said is-' + k.said : 'is-primary') + (k.cash ? ' is-cash' : '') + (k.busy ? ' is-busy' : '') + (k.label.length > (k.two ? 15 : 22) ? ' is-long' : '');
    b.disabled = !!k.dis;
    if (k.busy) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
    el.keys.classList.toggle('is-two', !!k.two);
    show(el.pick, !!k.two);
    el.pick.disabled = !(g && !g.over && g.phase === 'play');
  }
  function paintSay() {
    var S = GS.S, s = S.say, g = GAME, text = '', cls = '', share = false, owe = false, clock = false, oc, R = P.res;
    if (s) { text = s.text; cls = s.ok ? 'is-ok' : 'is-bad'; }
    else if (g && !g.over && g.phase === 'play' && g.deadline && g.deadline - GS.serverNow() < CLOCK_SHOW) clock = true;
    else if (g && !g.over) {
      var k = g.picks.length, capNow = bigOn() ? null : g.cap6 != null ? g.cap6 : ST ? ST.cap : null, left = TILES - g.m - k;
      /* (one more safe tile and the game cashes out by itself: the board's last, or the one after it would go over the table's limit) */
      var ends = left > 1 && (g.turn && g.turn.nextEnds != null ? g.turn.nextEnds : M.mnNextEnds(g.stake6, g.m, k, capNow));
      /* (the instant after the safe tile that reached the limit, before the result is in: the game is cashing out by itself) */
      var stopping = k > 0 && !g.turn && capNow != null && M.mnStops(g.stake6, g.m, k, capNow);
      if (g.phase === 'sent' || g.phase === 'open') { text = 'The mines are being laid.'; cls = 'is-ok'; }
      else if (stopping) { text = [h('b', null, String(k)), ' safe: the table’s limit cashes you out, at ', h('b', null, xw(M.mnX100(g.m, k))), '.']; cls = 'is-cap'; }
      else if (ends) { text = [k ? h('b', null, String(k)) : '', k ? ' safe. ' : '', 'One ' + (k ? 'more ' : '') + 'safe tile and the table’s limit cashes you out, at ', h('b', null, xw(M.mnX100(g.m, k + 1))), '.']; cls = 'is-cap'; }
      /* (the big table, a game at the most a win pays or one safe tile from it: the cash-out shows what is PAID, and the
         one line says why, before the next tile is risked) */
      else if (left > 0 && overLimit(M.mnPay(g.stake6, g.m, k + 1), g.stake6, g)) { text = (k ? [h('b', null, String(k)), ' safe. '] : ['Turn a tile. ']).concat(K.owedAboveNodes(limitOf(g), null, !!(ST && ST.capped))); cls = 'is-cap'; }
      else if (!k) { text = 'Turn a tile. ' + (TILES - g.m) + ' of the 25 are safe.'; cls = 'is-ok'; }
      else { text = [h('b', null, String(k)), ' safe. The next tile is safe ', h('b', null, left + (left === 1 ? ' time in ' : ' times in ') + (TILES - k)), '.']; cls = 'is-ok'; }
    }
    else if (R && R.cut && perf() - R.at < 120000) { text = window.innerWidth < 375 ? R.words.short : R.words.say; cls = 'is-won'; owe = true; }
    else if (R && perf() - R.at < 60000) { text = R.words.say; cls = R.net > 0 ? 'is-won' : 'is-ok'; share = R.net > 0 && R.x100 >= 300; }
    else if (P.why) { text = P.why; cls = 'is-bad'; }
    else if (GS.gate() && (text = GS.setupWords())) cls = 'is-ok';      /* (the key asks for the set-up: the line says what that is) */
    else if (!beside() && (oc = reachNow())) { text = reachNodes(oc); cls = 'is-cap'; }
    /* (the big table, on a phone: this stake's best run can win more than the contract pays now: the one plain line) */
    else if (!beside() && !playing() && (oc = overOwed()) != null) { text = K.owedAboveNodes(oc, fullPay6(oc), ST && ST.capped); cls = 'is-cap'; }
    else if ((text = GS.setupWords())) cls = 'is-ok';
    else if (S.notice) { text = S.notice; cls = 'is-ok'; }
    else if (S.booted && !GS.gate() && A.usd > 0) { text = [h('b', null, usdShort(A.usd)), ' with ', h('b', null, minesWord(P.m)), ': a first safe tile pays ' + xw(paidX100(M.mnX100(P.m, 1), s6now(), null)) + '.']; cls = 'is-ok'; }
    el.say.textContent = '';
    add(el.say, text);
    el.say.className = 'sm-say gm-say ' + cls + (owe ? ' is-owed' : '');
    show(el.say, !clock); show(el.clock, clock);
    if (clock) paintClock();
    show(el.share, share && !owe && !!window.ConfettiShare);
    show(el.owe, owe);
    K.fitCapLine(el.say, R);      /* (a capped result: two lines at most, whatever the screen and the amounts) */
  }
  function paintClock() {
    var g = GAME, left = g && g.deadline ? Math.max(0, g.deadline - GS.serverNow()) : 0;
    el.clockBar.style.transform = 'scaleX(' + Math.min(1, left / CLOCK_SHOW).toFixed(3) + ')';
    txt(el.clockWord, (g && g.picks.length ? 'Cashes out for you at 0 · ' : 'Your stake comes back at 0 · ') + Math.ceil(left / 1000));
  }
  function tick() {
    var g = GAME, near = !!(g && !g.over && g.phase === 'play' && g.deadline && g.deadline - GS.serverNow() < CLOCK_SHOW);
    if (near || P.clockShown) paintSay();
    P.clockShown = near;
  }
  /* the two figures over the board */
  function fig(box, lab, val, sub, cls) {
    txt(box.l, lab); txt(box.v, val); txt(box.s, sub);
    box.n.className = 'mn-fig' + (box.out ? ' is-out' : '') + (cls ? ' ' + cls : '');
  }
  function paintStrip() {
    var g = GAME, a = A.usd > 0 ? A.usd : 0, m = g ? g.m : P.m, safe = TILES - m, R = P.res, narrow = window.innerWidth < 375;
    /* (beside a long figure, 10x and up, the short way of saying it: the box is small) */
    function odds(n, of, figure) { return figure && figure.length > 5 ? n + ' in ' + of : narrow ? n + '/' + of + ' safe' : n + ' of ' + of + ' safe'; }
    if (g && !g.over) {
      var k = g.picks.length, left = safe - k;
      if (left > 0 && k > 0 && !g.turn && !bigOn() && g.cap6 != null && M.mnStops(g.stake6, m, k, g.cap6)) fig(el.next, 'The table’s limit', xw(M.mnX100(m, k)), k + ' safe');      /* (the game is cashing out by itself: no next tile) */
      else if (left > 0) { var nx = xw(paidX100(M.mnX100(m, k + 1), g.stake6, g)); fig(el.next, 'Next safe tile', nx, odds(left, TILES - k, nx)); }
      else fig(el.next, 'Next safe tile', '·', 'none left');
      if (k) { var outW = usd(K.floor6(paidPay6(M.mnPay(g.stake6, m, k), g.stake6, g))), outS = xw(paidX100(M.mnX100(m, k), g.stake6, g)); fig(el.out, 'Cash out now', outW, outW.length + outS.length > 14 ? '' : outS, 'is-live'); }      /* (a four-figure sum stands alone: the tile itself says the multiple) */
      else fig(el.out, 'Cash out', usdShort(g.usd), narrow ? 'after 1 safe' : 'after a safe tile');
      return;
    }
    if (g && g.over && R) {
      if (R.outcome === 'mine') { fig(el.next, 'A mine on pick ' + (R.k + 1), '0x', R.k ? 'after ' + R.k + ' safe' : 'the first tile', 'is-lost'); fig(el.out, 'Paid', usd(0), 'stake lost', 'is-lost'); }
      else {
        /* (a word beside the figure only where there is room for both: a four-figure payout stands alone) */
        var paidW = usd(cents(R.pay + (R.cut ? R.cut.owed : 0))), paidS = R.cut ? usdShort(R.cut.owed) + ' owed' : R.net > 0 ? '+' + usd(R.net) : 'your stake';
        fig(el.next, R.outcome === 'cleared' ? 'Board cleared' : R.outcome === 'limit' ? 'The table’s limit' : 'Cashed out', xw(R.x100), R.k + ' safe', R.net > 0 ? 'is-won' : '');
        fig(el.out, R.cut ? 'Won' : 'Paid', paidW, paidW.length + paidS.length > 15 ? '' : paidS, R.net > 0 ? 'is-won' : '');
      }
      return;
    }
    /* at rest: what the first safe tile makes of the stake, and how far this game can go: every safe tile, or as far as
       the table's limit lets it (it cashes out by itself there) */
    var rc = a ? reachNow(a, m) : null, s6 = a ? b6(a) : 0n, allPay = a ? M.mnPay(s6, m, safe) : 0n, capd = a > 0 && overLimit(allPay, s6, null);
    var fx = xw(paidX100(M.mnX100(m, 1), s6, null));
    fig(el.next, 'First safe tile', fx, odds(safe, TILES, fx));
    function whole(v) { return v >= 1000 ? '$' + Math.floor(v).toLocaleString('en-US') : usdShort(v); }      /* (whole dollars from a thousand up: the figure has a small box) */
    if (rc) fig(el.out, 'Up to ' + rc.k + (rc.k === 1 ? ' safe tile' : ' safe tiles'), xw(rc.x100), whole(K.floor6(rc.pay6)));
    /* (the big table, a stake whose best run would win more than a win is paid: the figure is what is paid, said so) */
    else if (capd) fig(el.out, 'Pays up to', xw(paidX100(M.mnX100(m, safe), s6, null)), whole(K.floor6(paidPay6(allPay, s6, null))));
    else fig(el.out, safe === 1 ? 'The one safe tile' : 'All ' + safe + ' safe tiles', xw(M.mnX100(m, safe)), a ? whole(K.floor6(allPay)) : '');
  }
  function paintForm() {
    var S = GS.S, pr = problem(), oc = beside() ? reachNow() : null, s = st(), lock = playing(), most = maxStake6();
    el.root.classList.toggle('is-playing', lock);
    var top = most != null ? from6(most) : null;
    if (top != null && S.bal != null) top = Math.min(top, S.bal);
    A.paint(lock, top != null && top >= minBet() ? U.floorCents(top) : null);
    el.amt.classList.toggle('is-bad', !!(A.touched && !lock && !(A.usd > 0)));
    txt(el.countV, String(P.m)); el.count.disabled = lock;
    Array.prototype.forEach.call(el.mineChips.children, function (b) { b.setAttribute('aria-pressed', Number(b.getAttribute('data-n')) === P.m ? 'true' : 'false'); b.disabled = lock; });
    el.cap.textContent = '';
    if (oc) add(el.cap, reachNodes(oc));
    var oo = beside() && !oc ? overOwed() : null;
    if (oo != null) add(el.cap, K.owedAboveNodes(oo, fullPay6(oo), ST && ST.capped));
    show(el.cap, !!oc || oo != null);
    /* (while a game runs the form is that game's: its own limit, the one it opened with) */
    var gl = GAME && !GAME.over ? GAME : null, rc = A.usd > 0 ? reachNow() : null, s6 = s6now(), lim = limitOf(gl), capd = !rc && s6 > 0n && overLimit(M.mnPay(s6, P.m, TILES - P.m), s6, gl);
    var lk = [s.maxBet, most, S.minBet, P.m, rc ? rc.k : '', rc ? A.usd : '', lim != null ? String(lim) + ':' + A.usd : ''].join('|');
    if (lk !== P.lineKey) {
      P.lineKey = lk;
      el.line.textContent = '';
      add(el.line, ['With ', h('b', null, minesWord(P.m)), ' a first safe tile pays ', h('b', null, xw(paidX100(M.mnX100(P.m, 1), s6, gl)))]);
      if (rc) add(el.line, [', and a game of ' + usdShort(A.usd) + ' goes up to ', h('b', null, xw(rc.x100)), ' (' + rc.k + ' safe).']);
      else if (capd) add(el.line, [', and a game of ' + usdShort(A.usd) + ' pays up to ', h('b', null, xw(paidX100(M.mnX100(P.m, TILES - P.m), s6, gl))), '.']);
      else add(el.line, [' and the last of ' + (TILES - P.m) + ' ', h('b', null, xw(M.mnX100(P.m, TILES - P.m))), '.']);
      if (most != null && most <= 0n) add(el.line, [' Right now the table cannot take a game with ' + minesWord(P.m) + '.']);
      else add(el.line, [' A stake from ', h('b', null, usdShort(minBet())), ' to ', h('b', null, most != null ? usd(U.floorCents(from6(most))) : s.maxBet != null ? usdShort(from6(s.maxBet)) : '$500'), most != null && s.maxBet != null && most < s.maxBet ? ' right now.' : '.']);
    }
    GS.walletLine(el.wallet, pr && pr.funds ? 'Not enough for a ' + usdShort(A.usd) + ' game.' : '');
  }
  var ROWS = new WeakMap();
  function paintList() {
    K.paintLive(GS, el.liveDot, el.liveWord);
    K.paintRows(el.list, history, rowFor, 'Your games show here, each with its check.', ROWS);
  }
  function rowFor(r) {
    var owed = r.cut ? (r.chainCut || r.cut).owed : 0;
    var node = btn('gm-row' + (r.isNew ? ' is-new' : '') + (owed ? ' is-owed' : ''), [h('span', 'gm-row-t', [h('b', null, 'You · ' + usd(r.usd) + ' · ' + minesWord(r.m)), h('i', null, r.res.small + (owed ? ' · game ' + r.gameId : ''))]),
      h('span', 'gm-row-r', [h('b', r.net > 0 || owed ? 'sm-up' : 'sm-mute', r.net > 0 || owed ? '+' + usd(cents(r.net + owed)) : r.net < 0 ? 'Lost ' + usd(-r.net) : 'Even'), owed ? h('i', 'g4-owed', usd(owed) + ' owed by hand') : h('i', null, 'game ' + r.gameId)]), h('span', 'gm-row-go', '›')], function () { openFair(r.gameId); });
    node.setAttribute('aria-label', 'Game ' + r.gameId + ': ' + r.res.small + (owed ? ', ' + usd(owed) + ' owed by hand' : '') + '. Check it');
    return node;
  }
  function live(s) { txt(el.live, s); }
  function paintAll() {
    if (!GS.S.booted) { paintKey(); return; }
    sizeTiles();
    GS.paintTop(); GS.paintMode(); paintBoard(); paintStrip(); paintForm(); paintKey(); paintSay();
    GS.gameLink(el.gameLink); K.more(el.root, el.main);
  }

  /* ==== the board's size: the width, or what the height leaves over the bar on a short phone. In a game a tile is never
     under 44. At a fresh table (nothing on the board to press yet) on a narrow phone, where the limit's sentence runs
     to three rows over the key, the tiles are a little smaller so that the whole board stays in sight; the board's
     place keeps the height it has in a game, so nothing under it moves when a game begins. The stake's boxes show over
     the bar where a full board leaves them the room, else the stake begins under the bar, a short scroll away. The
     bar is taken as it always stands (two rows of words over its keys, their room is always there): the board is
     sized when the screen changes, never because the line over the keys changed. ==== */
  var FM = { tPlay: 0, tRest: 0, fresh: null };
  function sizeTiles() {
    var fr = !GAME;
    if (FM.fresh === fr || !FM.tPlay) return;
    FM.fresh = fr;
    el.board.style.setProperty('--t', (fr ? FM.tRest : FM.tPlay) + 'px');
  }
  function fit() {
    var board = el.board, Wd = el.stage.clientWidth, gap = window.innerWidth < 375 ? 5 : 6, byW = Math.floor((Wd - 4 * gap) / 5), t = byW, f = el.form;
    if (f.style.marginTop) f.style.marginTop = '';
    board.style.setProperty('--g', gap + 'px');
    if (window.innerWidth >= 1280) {
      t = Math.min(byW, 96, Math.max(56, Math.floor((window.innerHeight - 250 - 4 * gap) / 5)));
      FM.tPlay = FM.tRest = t; FM.fresh = null; el.stage.style.minHeight = '';
      sizeTiles();
      return;
    }
    var sayH = el.say.parentNode.offsetHeight, top = el.stage.getBoundingClientRect().top + el.main.scrollTop, cta = el.cta.getBoundingClientRect().top;
    var bar = Math.round(cta + sayH - 42), barRest = Math.round(cta + sayH - (window.innerWidth < 385 ? 63 : 42)), room = Math.floor(Math.min(bar, barRest) - top - 8);
    /* (the whole stake, its quick keys too, over the bar: every betting place on the screen at once, the owner 2026-11-30;
       the board gives way down to 32 px tiles for it) */
    var fr0 = f.getBoundingClientRect(), boxes = Math.ceil(el.chips.getBoundingClientRect().bottom - fr0.top + (parseFloat(getComputedStyle(f).marginTop) || 0) + 6) || 96;
    var withBoxes = Math.floor((room - boxes - 4 * gap) / 5), alone = Math.floor((room - 4 * gap) / 5), full = withBoxes >= 32;
    t = Math.min(84, full ? Math.min(byW, withBoxes) : Math.max(44, Math.min(byW, alone)));
    FM.tPlay = t;
    /* (a tile at rest answers a press with what to do first: it is a key, never under 44 px) */
    FM.tRest = full ? t : Math.max(44, Math.min(t, Math.floor((barRest - top - 4 - 4 * gap) / 5)));
    FM.fresh = null; el.stage.style.minHeight = (5 * t + 4 * gap) + 'px';
    sizeTiles();
    /* the stake: its boxes over the bar and its quick keys under it (their first row over the bar too where it fits
       whole), or all of it under the bar: never cut through (against the bar as it stands at a fresh table, which is
       when the stake is chosen) */
    var sc = el.main.scrollTop, ft = f.getBoundingClientRect().top + sc, boxB = el.amt.getBoundingClientRect().bottom + sc, chipsT = el.chips.getBoundingClientRect().top + sc, chipsB = el.chips.getBoundingClientRect().bottom + sc;
    var k1 = el.chips.firstElementChild, row1B = k1 ? k1.getBoundingClientRect().bottom + sc : chipsB;
    /* (whole: over the bar even when its line runs to three rows, barRest; away: under it even when the line is two, bar) */
    if (chipsB > barRest - 4) {
      if (boxB <= barRest - 6 && row1B <= barRest - 6 && row1B < chipsB - 8) el.chips.style.rowGap = el.mineChips.style.rowGap = Math.ceil(bar + 4 - row1B) + 'px';
      else if (boxB <= barRest - 6 && chipsT < bar + 2) el.chips.style.marginTop = el.mineChips.style.marginTop = Math.round(bar - chipsT + 16) + 'px';
      else if (boxB > barRest - 6 && ft < bar - 2) f.style.marginTop = Math.round(bar - ft + 14 + (parseFloat(getComputedStyle(f).marginTop) || 0)) + 'px';
    }
  }
  function refit() { el.chips.style.marginTop = ''; el.mineChips.style.marginTop = ''; el.chips.style.rowGap = ''; el.mineChips.style.rowGap = ''; fit(); }

  /* ==== the sheet of mine counts ==== */
  var COUNTS = { sh: null };
  function openCounts() {
    if (playing()) return;
    var sh = COUNTS.sh || (COUNTS.sh = GS.sheet('Mines'));
    fillCounts(); sh.open();
  }
  function fillCounts() {
    var sh = COUNTS.sh, a = A.usd > 0 ? A.usd : 0, cap6 = ST ? ST.cap : null, anyStops = false, s6 = a ? b6(a) : 0n, anyOver = false;
    txt(sh.title, 'How many mines'); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', 'More mines: every safe tile pays more, and fewer tiles are safe. What each number pays' + (a ? ' on ' + usdShort(a) : '') + ' at the first safe tile, and how far a game can go:'));
    var box = h('div', 'mn-counts');
    add(box, h('div', 'mn-counts-head', [h('span', null, 'Mines'), h('span', null, 'First safe tile'), h('span', null, 'Goes up to')]));
    for (var n = 1; n <= 24; n++) (function (mm) {
      var first = paidX100(M.mnX100(mm, 1), s6, null), ruleLast = M.mnX100(mm, TILES - mm), last = paidX100(ruleLast, s6, null), most = maxStake6(mm), fits = !(a > 0) || most == null || b6(a) <= most, rc = a > 0 && fits ? reachNow(a, mm) : null;
      if (rc) anyStops = true;
      if (last < ruleLast) anyOver = true;      /* (the big table: this board's best run would win more than a win is paid) */
      /* (as far as the table's limit lets this stake go, marked; else every safe tile) */
      var top = rc ? rc.x100 : last, topW = (top >= 10000 ? Math.floor(top / 100).toLocaleString('en-US') + 'x' : xw(top)) + (rc ? ' · ' + rc.k : '');
      var b = btn(null, [h('b', null, minesWord(mm)), h('span', null, xw(first) + (a ? ' · ' + usd(K.floor6(paidPay6(M.mnPay(s6, mm, 1), s6, null))) : '')), h('span', rc ? 'is-over' : null, topW)], function () { setMines(mm); sh.close(); });
      b.setAttribute('aria-pressed', mm === P.m ? 'true' : 'false');
      if (!fits) { b.classList.add('is-over'); b.title = 'With ' + minesWord(mm) + ' the table takes ' + usd(U.floorCents(from6(most))) + ' at most right now.'; }
      box.appendChild(b);
    })(n);
    add(sh.body, box);
    if (anyStops && cap6 != null) add(sh.body, h('p', 'sm-fine gm-line g4-cap', ['This table pays up to ', h('b', null, usdShort(from6(cap6))), ' over your stake on one game. On the marked boards a game' + (a ? ' of ' + usdShort(a) : '') + ' cashes out by itself, in full, after that many safe tiles: the next would go over it. Nothing is ever cut.']));
    if (anyOver) add(sh.body, h('p', 'sm-fine gm-line g4-cap', K.owedAboveNodes(limitOf(null), null, !!(ST && ST.capped))));
    add(sh.body, h('p', 'sm-fine gm-limit', 'Every cash-out pays the fair odds of the tiles you turned, less 1%: whatever the mines and wherever you stop, the game returns 99% over many games.'));
  }

  /* ==== Fair?: the mines laid again here, from the two seeds ==== */
  var FAIR = { sh: null, id: '' };
  function openFair(id) {
    var sh = FAIR.sh || (FAIR.sh = GS.sheet('Fair'));
    var done = history.filter(function (r) { return !!r.serverSeed; });
    FAIR.id = id && done.some(function (r) { return r.gameId === id; }) ? id : done.length ? done[0].gameId : '';
    fillFair(); sh.open();
  }
  function tilesText(list) { return list.length ? list.map(function (t) { return t + 1; }).join(', ') : 'none'; }
  function miniBoard(R) {
    var box = h('div', 'mn-mini'), i, order = {};
    R.picks.forEach(function (t, k) { order[t] = k + 1; });
    for (i = 0; i < TILES; i++) {
      var s = h('span', R.mineTile === i ? 'is-h' : R.mines.indexOf(i) >= 0 ? 'is-m' : order[i] ? 'is-s' : null);
      if (R.mines.indexOf(i) >= 0) s.innerHTML = MINE; else if (order[i]) s.textContent = String(order[i]);
      box.appendChild(s);
    }
    box.setAttribute('role', 'img'); box.setAttribute('aria-label', 'The board: mines at tiles ' + tilesText(R.mines.slice().sort(function (x, y) { return x - y; })));
    return box;
  }
  function fillFair() {
    var sh = FAIR.sh, done = history.filter(function (x) { return !!x.serverSeed; }), i = -1, k, r;
    for (k = 0; k < done.length; k++) if (done[k].gameId === FAIR.id) i = k;
    r = i >= 0 ? done[i] : null;
    txt(sh.title, 'Is it fair?'); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', 'Where the mines lie is fixed before you start. Before each game the game server picks a secret number and shows you its fingerprint (the commit). Your browser adds a secret number of its own, and the two together place every mine. The server cannot change its number after seeing yours, and it cannot know yours before it commits. When the game ends it shows its number, and your browser lays the mines again, here:'));
    if (!r) add(sh.body, h('div', 'gm-fairbox', h('div', 'gm-fairrow', [h('span', null, 'No game to check yet'), h('i', null, 'A game\'s numbers are shown the moment it ends. Play one and its check shows here.')])));
    else {
      var stake6 = BigInt(Math.round(r.usd * 100)) * 10000n, cap6 = r.capUsd != null ? b6(r.capUsd) : null, R = M.mnReplay(r.serverSeed, r.playerSeed, stake6, r.m, r.acts, cap6), mine = K.cutOf(R.cut, cap6);
      var sorted = function (l) { return l.slice().sort(function (x, y) { return x - y; }); };
      var sameM = !r.mines || sorted(r.mines).join(',') === sorted(R.mines).join(','), sameO = (R.outcome === 'mine') === (r.outcome === 'mine') && R.mineTile === r.mineTile, payOk = r.pay6 != null ? String(R.payout) === String(r.pay6) : Math.abs(from6(R.payout) - r.pay) < 0.005;
      var commitOk = G.commitOf(r.serverSeed) === String(r.commit).toLowerCase(), all = commitOk && sameM && sameO && payOk, owedNow = r.cut ? (r.chainCut || r.cut).owed : 0;
      var box = h('div', 'gm-fairbox');
      add(box, h('div', 'gm-fairrow', [h('span', null, 'Game ' + r.gameId + ' · ' + usd(r.usd) + ' · ' + minesWord(r.m)), h('div', 'gm-fairbig', [h('b', null, r.net > 0 || owedNow ? '+' + usd(cents(r.net + owedNow)) : r.net < 0 ? '−' + usd(-r.net) : 'Even'), h('span', all ? 'is-yes' : 'is-no', all ? '✓ laid again, the same' : '✗ not the same')])]));
      K.fairCapRows(UNIT, box, r, mine, function (rec, now) { OWED.open(rec, now); });
      K.fairSeeds(G, box, r, 'start');
      var f = M.mnFrac(r.m, R.safe), cmp = h('dl', 'gm-cmp', [h('dt', null, 'You saw'), h('dd', null, r.mines ? 'mines at tiles ' + tilesText(sorted(r.mines)) : 'the board was not shown'), h('dt', null, 'Laid again'), h('dd', null, 'mines at tiles ' + tilesText(sorted(R.mines))),
        h('dt', null, 'The board'), h('dd', null, miniBoard(R)), h('dt', null, 'You turned'), h('dd', null, R.picks.length ? 'tiles ' + tilesText(R.picks) + (R.outcome === 'mine' ? ' (the last a mine)' : '') : 'no tile')]);
      if (R.outcome !== 'mine') add(cmp, [h('dt', null, 'The sum'), h('dd', null, usd(r.usd) + ' × 0.99 × C(25, ' + R.safe + ') / C(' + (TILES - r.m) + ', ' + R.safe + ') = ' + usd(r.usd) + ' × ' + String(f.num) + ' / ' + String(f.den) + ' = ' + K.usd6(R.rulePayout))]);
      add(cmp, [h('dt', null, ''), h('dd', sameM && sameO && payOk ? 'is-yes' : 'is-no', sameM && sameO ? (payOk ? '✓ the same board, and the same ' + K.usd6(R.payout) + ' paid' + (owedNow ? ', ' + usd(owedNow) + ' owed by hand' : '') : '✗ the same board, but the sum pays ' + K.usd6(R.payout)) : '✗ not the same board')]);
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The mines'), h('i', null, 'The 25 tiles (1 to 25, row by row) are shuffled by the two numbers: for p = 0, 1, … the tile at place p changes places with the one at p + keccak256(the server\'s number, yours, 0, p) modulo (25 − p). The first ' + r.m + ' are the mines. The game\'s own number is no part of the sum: the order games are opened in changes nothing.'), cmp]));
      add(sh.body, box);
      add(sh.body, K.fairNav(sh, done, i, function (id) { FAIR.id = id; fillFair(); }, 'game'));
    }
    var rules = h('div', 'gm-rules'), list = h('ul');
    add(list, h('li', null, 'Twenty-five tiles; you choose how many are mines (1 to 24) and your stake before the game starts. The mines are placed at once and never move.'));
    add(list, h('li', null, 'Every safe tile you turn raises the cash-out. After k safe tiles with m mines it pays 0.99 × C(25, k) / C(25 − m, k) of the stake: the fair odds of those k tiles, less 1% for the house.'));
    add(list, h('li', null, 'A cash-out may be taken after the first safe tile, at any time. A mine ends the game and the stake is lost. Turning every safe tile cashes out by itself.'));
    add(list, h('li', null, 'A game left alone for 90 seconds is cashed out for you at what you had turned, or the stake comes back if you had turned nothing.'));
    if (bigOn() && ST.capped) add(list, h('li', null, K.capRule('Any stake up to ' + (ST.maxBet != null ? usdShort(from6(ST.maxBet)) : 'the most') + ' is taken with any number of mines, and a game never cashes out by itself at a limit.', ST)));
    else if (bigOn() && owedAbove() != null) add(list, h('li', null, 'Any stake up to ' + (ST.maxBet != null ? usdShort(from6(ST.maxBet)) : 'the most') + ' is taken with any number of mines, and a game never cashes out by itself at a limit. A cash-out is paid at once in full while the house holds it (it holds ' + usdShort(from6(owedAbove())) + ' now); a win bigger than that is paid with everything in the house, and the table closes.'));
    else if (ST && ST.cap != null) add(list, h('li', null, 'The table’s limit: the contract pays up to ' + usdShort(from6(ST.cap)) + ' over the stake on one game (a game keeps the limit it started with). A game is taken when its first safe tile fits that, and it cashes out by itself, in full, when one more safe tile would go over it. Nothing of a win is ever cut, and nothing is owed afterwards.'));
    add(rules, [h('h3', null, 'The rules, as the contract has them'), list]);
    add(sh.body, rules);
    add(sh.body, h('p', 'sm-fine gm-limit', 'The honest limit: the game server knows where the mines are while you play (it must answer each tile at once), but it cannot move them: they follow from the commit it showed before your stake, and the contract lays them again from the two numbers before it pays.'));
    add(sh.body, K.fairLinks(GS));
  }

  /* ==== the controls ==== */
  function go() {
    var k = P.key || {};
    if (k.act === 'cash') { if (!k.wait) cashOut(); return; }
    if (k.act === 'early') { GS.say('Turn a tile first: a cash-out needs one safe tile.', true, 4500); paintSay(); return; }
    if (k.busy || k.said) return;
    A.touched = true;
    var g = GS.gate();
    if (g) { if (g.act) GS.press(g.act); paintAll(); return; }
    var pr = problem();
    if (pr) { if (pr.act) GS.press(pr.act); paintAll(); return; }
    if (!freeCommit() || GS.S.netDown || playing()) return;
    GAME = null;
    start();
  }
  function shareWin() {
    var R = P.res;
    if (!R || !(R.net > 0) || !window.ConfettiShare) return;
    window.ConfettiShare.open({ sym: 'MINES', side: 'long', sideWord: minesWord(R.m).toUpperCase(), lev: Math.round(R.x100) / 100, margin: R.usd, pnl: R.net, account: GS.S.demo ? '' : GS.S.account,
      lines: ['Mines', R.k + ' safe ' + (R.k === 1 ? 'tile' : 'tiles') + ' with ' + minesWord(R.m) + '.', 'Fully onchain on hyperliquid'] }, { key: 'mines:' + R.gameId + ':' + R.usd, title: 'Share your win' });
  }
  function onFrame(m, raw) {
    var g = GAME;
    if (m.t === 'next') { paintKey(); return; }
    if (m.t === 'status') { ST = M.readStatus2('mines', raw); P.lineKey = ''; paintAll(); return; }
    /* a frame of this game that came before its "opened": kept, and read once the game is opened */
    if (g && !g.gameId && (m.t === 'draw' || m.t === 'turn' || m.t === 'result')) { g.early.push([m, raw]); if (g.early.length > 40) g.early.shift(); return; }
    if (m.t === 'opened') { onOpened(m); return; }
    if (m.t === 'turn') { onTurn(m, raw); return; }
    if (m.t === 'draw') { onDraw(raw); return; }
    if (m.t === 'result') { onResult(m, raw); return; }
    if (m.t === 'refused') { onRefused(m); return; }
    if (m.t === 'settled') { onSettled(m); return; }
    if (m.t === 'game') { resume(m, raw); return; }
  }
  function wire() {
    el.go.addEventListener('click', go);
    el.pick.addEventListener('click', pickForMe);
    el.count.addEventListener('click', openCounts);
    Array.prototype.forEach.call(el.mineChips.children, function (b) { b.addEventListener('click', function () { setMines(b.getAttribute('data-n')); }); });
    el.share.addEventListener('click', shareWin);
    el.owe.addEventListener('click', function () { var R = P.res, rec = R ? history.filter(function (r) { return r.gameId === R.gameId; })[0] : null; if (rec && rec.cut) OWED.open(rec, true); });
    el.fair.addEventListener('click', function () { openFair(''); });
    el.fair2.addEventListener('click', function () { openFair(''); });
    el.main.addEventListener('scroll', function () { K.more(el.root, el.main); }, { passive: true });
    window.addEventListener('resize', function () { refit(); K.more(el.root, el.main); });
    setInterval(tick, 250);
  }
  function boot() {
    ['root:mnRoot', 'main:mnMain', 'stage:mnStage', 'board:mnBoard', 'live:mnLive', 'form:mnForm', 'cta:mnCta', 'amt:mnAmt', 'amount:mnAmount', 'most:mnMost', 'chips:mnChips', 'count:mnCount', 'countV:mnCountV', 'mineChips:mnMineChips',
      'cap:mnCap', 'line:mnLine', 'wallet:mnWallet', 'list:mnList', 'liveDot:mnLiveDot', 'liveWord:mnLiveWord', 'gameLink:mnGameLink', 'fair:mnFair', 'fair2:mnFair2', 'say:mnSay', 'clock:mnClock', 'clockBar:mnClockBar', 'clockWord:mnClockWord',
      'share:mnShare', 'owe:mnOwe', 'keys:mnKeys', 'pick:mnPick', 'go:mnGo', 'outV:mnOutV', 'nextV:mnNextV']
      .forEach(function (p) { var kv = p.split(':'); el[kv[0]] = document.getElementById(kv[1]); });
    el.next = { n: document.getElementById('mnNext'), l: document.getElementById('mnNextL'), v: el.nextV, s: document.getElementById('mnNextS') };
    el.out = { n: document.getElementById('mnOut'), l: document.getElementById('mnOutL'), v: el.outV, s: document.getElementById('mnOutS'), out: true };
    var q = null; try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
    var m0 = q && q.get('mines') ? Number(q.get('mines')) : Number(lsGet(LS.mines) || 3);
    P.m = m0 >= 1 && m0 <= 24 ? Math.round(m0) : 3;
    GS = GSM.create({
      game: 'mines', cap: 'mines3', big: 'mines2', prefix: 'mn', name: 'Mines', page: 'mines.html', unit: 'game', units: 'games', choice: 'tile',
      amount: function () { return A ? A.usd : 5; }, onFrame: onFrame, onChange: paintAll, onStart: function () { OWED.restore(history, revive); paintAll(); paintList(); refit(); }, openFair: function () { openFair(''); }, onResize: refit,
      onAccount: function () { history = []; OWED.restore(history, revive); paintList(); }, heldWord: 'game'
    });
    UNIT.GS = GS; OWED = new K.Owed(UNIT);
    A = new K.Amount({ box: el.amt, input: el.amount, chips: el.chips, most: el.most, store: LS.amt, def: 5, GS: GS, onChange: function () { if (GAME && GAME.over) { GAME = null; P.res = null; } paintAll(); }, why: chipWhy, busy: busy, mostWhy: function () { return 'The most a stake may be with ' + minesWord(P.m) + ' right now.'; } });
    /* the demo's switch ?cap=1 shows the table's limit at work: a stake and a board where a short run reaches it, and the game cashes out by itself */
    if (q && q.get('demo') === '1' && q.get('cap') === '1') { A.set('100'); if (!q.get('mines')) P.m = 5; }
    buildBoard();
    wire();
    refit();
    paintAll(); paintList();
    try { document.fonts.ready.then(refit); } catch (e) { /* fine */ }
    GS.boot();
  }
  function revive(x) {
    if (!x || !x.gameId || !x.cut || !Array.isArray(x.acts)) return null;
    return { gameId: String(x.gameId), nonce: '', at: x.at || 0, contract: x.contract, usd: Number(x.usd) || 0, m: Number(x.m) || 1, acts: x.acts, picks: x.picks || [], mineTile: x.mineTile == null ? null : Number(x.mineTile), mines: x.mines || null, outcome: x.outcome || '', k: Number(x.k) || 0, x100: Number(x.x100) || 0,
      pay: Number(x.pay) || 0, net: Number(x.net) || 0, commit: x.commit || '', playerSeed: x.playerSeed || '', serverSeed: x.serverSeed || '', capUsd: x.capUsd, cut: x.cut, chainCut: x.chainCut || null, what: x.what || '', res: x.res || { say: '', line: '', key: '', small: '' }, v: 1 };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
