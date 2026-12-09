/* confetti_ — holdem.js
   The hold'em page (holdem.html, holdem.css, games.css, cards.js): Texas hold'em heads-up against the dealer, on the
   page's paper. The dealer's two cards at the top, face down; the board of five in the middle; yours at the bottom.

   One moment of choice. The ante goes in, your two and the flop are dealt and turned; then "Call $20" and "Fold" side by
   side, with one line of what you hold right now in plain words. Then the turn, the river, the dealer's cards turned, both
   best hands named, and the five cards that make each lifted while the rest step back, so a player who does not know poker
   can see why the hand went the way it did. The result is said in one or two plain lines built from the settled game.

   The game is the game server's (GAMES_SPEC 4): one deck shuffled by the two seeds (gamesmath.js hmDeck), its first nine
   cards in a fixed order (yours, the dealer's, the flop, the turn, the river); the best five of seven, the dealer's pair of
   fours, the ante table, all worked out by gamesmath.js the same way the contract and the server do. The page decides
   nothing. The call is a message the session key signs. The socket is gamesession.js's; everything above it is shared. */
(function () {
  'use strict';

  var G = window.ConfettiGamesMath, GSM = window.ConfettiGameSession, U = GSM.util, W = G.WIRE.holdem, CARDS = window.ConfettiCards;
  var h = U.h, add = U.add, btn = U.btn, txt = U.txt, show = U.show, usd = U.usd, usdShort = U.usdShort, perf = U.perf, lsGet = U.lsGet, lsSet = U.lsSet, reduced = U.reduced;
  var LS = { amt: 'confetti.holdem.amount' };
  var SAID_MS = 2000, CLOCK_SHOW = 20000;
  var MULT_WORD = { 100: '100 to 1', 20: '20 to 1', 10: '10 to 1', 3: '3 to 1', 2: '2 to 1', 1: '1 to 1' };

  var el = {}, GS = null, T = null;
  var P = { text: '10', usd: 10, touched: false, last: null, why: '' };
  var GAME = null, history = [], tags = {}, money = [];

  /* ==== THE TABLE LIMIT (games3) ====
     The second hold'em contract pays at most its limit of PROFIT on one hand; a bigger win is real and owed, recorded on
     the chain, and paid by confetti directly. The game server's status frame says the limit ("tablePayCap"); without it
     (the first contract) every line here stays silent and the page is games2's, exactly. */
  var X_URL = 'https://x.com/confetti_trade', X_NAME = '@confetti_trade';
  function capNow() { var st = GS && GS.S.status; return st && st.tablePayCap != null && st.tablePayCap > 0n ? st.tablePayCap : null; }
  /* the third contract (holdem3): the whole bankroll is the limit; a win bigger than it is paid all of it and the table
     closes (the owner, 2026-11-30: "once its out its done and you shut it off"); nothing is ever owed */
  function wholeBank() { var st = GS && GS.S.status; return !!(st && st.wholeBank); }
  /* the fourth contract (holdem4: a capped win, the owner 2026-11-30 "make it so they cant win more than 5000", "i cant get
     drained"): a win's profit is paid up to the cap of the moment, min(winCap, a quarter of what is free); nothing owed */
  function cappedWin() { var st = GS && GS.S.status; return !!(st && st.cappedWin); }
  function bankNow() { var st = GS && GS.S.status; return st && st.limitNow != null ? st.limitNow : capNow(); }
  /* a hand's own limit: the one it opened with (the opened frame), else the one its bet was signed with */
  function capOf(g) { return g ? (g.capOpen6 != null ? g.capOpen6 : g.payCap6 != null ? g.payCap6 : null) : null; }
  var ROW_WORD = ['a royal flush', 'a straight flush', 'four of a kind', 'a full house', 'a flush', 'any win'];
  /* the rows a limit cuts at an ante, in plain words: "a royal flush"; "a straight flush or a royal flush"; "four of a
     kind or better" (worked out from the ante and the limit, never typed) */
  function overWords(rows) {
    if (!rows.length) return '';
    if (rows.length === 1) return ROW_WORD[rows[0].row];
    if (rows.length === 2) return ROW_WORD[rows[1].row] + ' or ' + ROW_WORD[rows[0].row];
    if (rows.length >= ROW_WORD.length) return 'any win';
    return ROW_WORD[rows[rows.length - 1].row] + ' or better';
  }
  function ante6Of(usdV) { return BigInt(Math.round((usdV > 0 ? usdV : 0) * 1e6)); }
  /* the table's limit at the ante in the box, said: '' when no win at this ante can be bigger than the limit */
  function capNodes() {
    if (cappedWin()) {
      var c6 = bankNow(); if (c6 == null || !(P.usd > 0)) return null;
      var ov = G.hmRowsOver(ante6Of(P.usd), c6); if (!ov.length) return null;
      /* (the cap of the moment to the cent below, never above what is paid; then what it means, in plain words) */
      var xK = U.floorCents(from6(c6));
      return ['Wins are paid up to ', h('b', null, usdShort(xK)), ' right now. A bigger win pays ', h('b', null, usd(xK)), '.'];
    }
    if (wholeBank()) { var b6w = bankNow(); if (b6w == null || !(P.usd > 0) || !G.hmRowsOver(ante6Of(P.usd), b6w).length) return null; return ['A win this big pays everything in the house and closes this table.']; }
    var cap6 = capNow(); if (cap6 == null || !(P.usd > 0)) return null;
    var over = G.hmRowsOver(ante6Of(P.usd), cap6); if (!over.length) return null;
    return ['This table pays up to ', h('b', null, usdShort(from6(cap6))), ' on one hand. A bigger win at this ante (' + overWords(over) + ') is paid by confetti directly.'];
  }
  /* a big screen: the amount, the line and the keys sit together beside the table (gamesession.js placeKeys) */
  function beside() { return !!(el.root && el.root.classList.contains('is-beside')); }
  /* how far the line over the key runs past the two lines the phone's fit keeps room for (cards.js fitPhone), at rest */
  function sayOver() {
    if (!el.say || el.say.hidden || beside() || GAME || P.dealing) return 0;
    var lh = parseFloat(getComputedStyle(el.say).lineHeight) || 21;
    return Math.max(0, Math.round(el.say.offsetHeight - 2 * lh));
  }

  function from6(v) { return Number(v) / 1e6; }
  function cents(n) { return Math.round(n * 100) / 100; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function lower(x) {
    var n = x.name, c = x.cat, C = G.CAT;
    var a = c === C.PAIR || c === C.FLUSH || c === C.STRAIGHT || c === C.FULL || c === C.SF || c === C.ROYAL ? 'a ' : '';
    return a + n.charAt(0).toLowerCase() + n.slice(1);
  }

  /* ==== the table ====
     three rows of cards, a band between each (the dealer's hand is named in the upper band, yours in the lower), as one
     block centred in the table's height (games2: no empty bands); the cards as big as the board's five across allow */
  function gapOf(Hd) { return Hd < 330 ? 44 : 50; }
  /* (spare height: a third of it widens the two bands, up to 76 px, the rest sits evenly above and below the block) */
  function rows(g) {
    var hh = g.h, min = gapOf(g.H), free = Math.max(0, g.H - 3 * hh - 2 * min - 8), gap = Math.min(76, min + Math.round(free / 3)), block = 3 * hh + 2 * gap, y0 = Math.max(4, Math.round((g.H - block) / 2));
    return { d: y0, b: y0 + hh + gap, p: y0 + 2 * (hh + gap), gap: gap };
  }
  function place(spot, i, n, g) {
    var y = rows(g), gap = spot === 'b' ? Math.round(g.w * 0.09) : Math.round(g.w * 0.14), cnt = spot === 'b' ? 5 : 2, wd = cnt * g.w + (cnt - 1) * gap, x0 = g.W / 2 - wd / 2;
    return { x: x0 + i * (g.w + gap), y: spot === 'd' ? y.d : spot === 'b' ? y.b : y.p };
  }
  function cardSize(Wd, Hd) { return Math.round(Math.max(44, Math.min(96, (Wd - 8 - 4 * Math.round(Wd * 0.018)) / 5.36, (Hd - 8 - 2 * gapOf(Hd)) / 3 / 1.4))); }

  function tag(key, cls) {
    var t = tags[key];
    if (!t) { t = tags[key] = h(key === 'np' || key === 'nd' ? 'button' : 'div', 'gm-tag'); if (t.tagName === 'BUTTON') t.type = 'button'; else t.setAttribute('aria-hidden', 'true'); el.stage.appendChild(t); }
    if (cls != null) t.className = 'gm-tag ' + cls;
    return t;
  }
  function dropTag(key) { var t = tags[key]; if (t) { t.remove(); delete tags[key]; } }
  function moveTag(t, x, y) {
    if (t.tagName === 'BUTTON') { t.style.translate = Math.round(x) + 'px ' + Math.round(y) + 'px'; return; }      /* a key: its press moves it by transform */
    var to = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'; t.style.transform = to; t._at = to; t.style.setProperty('--tag-at', to);
  }
  /* the names: what you hold beside your cards (from the flop on), the dealer's beside his once they are turned */
  function paintTags() {
    var g = T.geom, y = rows(g), G2 = GAME;
    if (!G2) { ['np', 'nd', 'sa', 'sc'].forEach(dropTag); return; }
    var mine = myCards(), seen = mine.length === 2 && boardCards().length >= 3;
    if (seen && !G2.folded) {
      var you = G.best(mine.concat(boardCards())), t = tag('np', 'is-name' + (G2.show === 'p' ? ' is-ink' : '') + (G2.over ? ' is-key' : ''));
      txt(t, (G2.over ? 'You · ' : '') + you.name);
      t.setAttribute('aria-label', 'Your hand: ' + you.name + (G2.over ? '. Show its five cards' : ''));
      t.disabled = !G2.over;
      var tw = t.offsetWidth || 90;
      moveTag(t, g.W / 2 - tw / 2, y.b + g.h + Math.round((y.gap - 28) / 2));
    } else dropTag('np');
    if (G2.dealerShown) {
      var dl = G.best(dealerCards().concat(boardCards())), td = tag('nd', 'is-name' + (G2.show === 'd' ? ' is-ink' : '') + ' is-key');
      txt(td, 'Dealer · ' + dl.name); td.setAttribute('aria-label', 'The dealer\'s hand: ' + dl.name + '. Show its five cards'); td.disabled = false;
      var tdw = td.offsetWidth || 90;
      moveTag(td, g.W / 2 - tdw / 2, y.d + g.h + Math.round((y.gap - 28) / 2));
    } else dropTag('nd');
    /* the stakes, left of your cards: the ante, and the call once it is in */
    var p0 = place('p', 0, 2, g);
    if (!G2.over) {
      var sa = tag('sa', 'is-money' + (tags.sa ? '' : ' is-new')); txt(sa, 'Ante ' + usdShort(G2.usd));
      moveTag(sa, Math.max(2, p0.x - (sa.offsetWidth || 70) - 10), p0.y + g.h / 2 - (G2.called ? 32 : 14));
      if (G2.called) { var sc = tag('sc', 'is-money' + (tags.sc ? '' : ' is-new')); txt(sc, 'Call ' + usdShort(2 * G2.usd)); moveTag(sc, Math.max(2, p0.x - (sc.offsetWidth || 70) - 10), p0.y + g.h / 2 + 4); }
    }
  }
  function myCards() { return GAME ? [GAME.cards[0], GAME.cards[1]].filter(function (c) { return c != null && GAME.landed[c]; }) : []; }
  function boardCards() { return GAME ? [4, 5, 6, 7, 8].map(function (p) { return GAME.cards[p]; }).filter(function (c) { return c != null && GAME.landed[c]; }) : []; }
  function dealerCards() { return GAME ? [GAME.cards[2], GAME.cards[3]].filter(function (c) { return c != null; }) : []; }

  /* ==== a game ==== */
  function deal() {
    var S = GS.S, ante6 = BigInt(Math.round(P.usd * 1e6)), nonce = GS.nextNonce(), seed = GS.playerSeed(), commit = S.commit, cap6 = capNow();
    if (!commit || P.dealing) return;
    var bet = { player: GS.me(), ante: ante6, commit: commit, playerSeed: seed, nonce: nonce };
    /* the capped table: the limit the page shows is signed into the bet (the contract will not open it under a lower one) */
    if (cap6 != null) bet.payCap = cap6;
    bet.sig = GS.sign('bet', bet);
    P.dealing = true; S.commit = null;
    GS.showTable();
    var go = function () {
      P.dealing = false;
      GAME = { nonce: String(nonce), gameId: '', ante6: ante6, usd: P.usd, commit: commit, playerSeed: seed, phase: 'sent', cards: {}, landed: {}, queue: [], seq: [], anim: false, deadline: 0, settled: null, result: null,
        held6: 3n * ante6, paid: false, called: false, folded: false, over: false, dealerShown: false, show: '', backs: [], turn: null, payCap6: cap6, capOpen6: null, cut: null,
        contract: GS.S.demo ? 'demo' : String(GS.S.addr || '') };
      if (!GS.send(W.bet(bet))) { GAME = null; GS.say('The connection dropped. Nothing was dealt.', false, 5000); paintAll(); return; }
      paintAll(); paintTags();
    };
    P.last = null; GS.say('');
    if (T.cards.length) { clear(); T.sweep().then(go); } else go();
    paintAll();
  }
  function clear() { money.forEach(function (n) { n.remove(); }); money = []; Object.keys(tags).forEach(dropTag); GAME = null; }
  /* the deal as a dealer does it: yours, his (face down), yours, his; then the flop. Later the turn, the river, his two turned. */
  function pump() {
    var g = GAME;
    if (!g || g.anim) return;
    var next = step(g);
    if (!next) { maybeFinish(); return; }
    g.anim = true;
    var gap = next.pos === 7 || next.pos === 8 ? 520 : next.pos >= 4 ? 150 : 90;
    wait(gap).then(function () {
      if (GAME !== g) return;
      if (next.back) return T.deal(null, 'd', false, 400).then(function (c) { g.backs.push(c); });
      if (next.turn) {
        return wait(260).then(function () { return T.turn(g.backs[0], g.cards[2]); }).then(function () { return wait(180); }).then(function () { return T.turn(g.backs[1], g.cards[3]); })
          .then(function () { g.dealerShown = true; live('The dealer has ' + G.cardName(g.cards[2]) + ' and ' + G.cardName(g.cards[3]) + '.'); });
      }
      var c = g.cards[next.pos], spot = next.pos <= 1 ? 'p' : 'b';
      return T.deal(c, spot, true, 420).then(function () { g.landed[c] = true; live(G.cardName(c) + (spot === 'p' ? ' for you.' : ' on the board.')); });
    }).then(function () {
      if (GAME !== g) return;
      g.anim = false;
      sync(); paintTags(); paintAll();
      pump();
    });
  }
  /* what comes next on the table: the opening (yours, his back, yours, his back, the flop), then after a call the turn,
     the river and his two turned; null when it waits for a card or all is done */
  function step(g) {
    var seq = [{ pos: 0 }, { back: 1 }, { pos: 1 }, { back: 2 }, { pos: 4 }, { pos: 5 }, { pos: 6 }], k, s, c;
    if (g.called) seq = seq.concat([{ pos: 7 }, { pos: 8 }, { turn: true }]);
    for (k = 0; k < seq.length; k++) {
      s = seq[k];
      if (s.pos != null) { c = g.cards[s.pos]; if (c == null) return null; if (!g.landed[c]) return s; }
      else if (s.back) { if (g.backs.length < s.back) return s; }
      else if (s.turn) { if (g.dealerShown) continue; if (g.cards[2] == null || g.cards[3] == null) return null; return s; }
    }
    return null;
  }
  function sync() {
    var g = GAME; if (!g) return;
    var flop = [4, 5, 6].every(function (p) { return g.cards[p] != null && g.landed[g.cards[p]]; });
    if (g.phase === 'sent' || g.phase === 'deal') { if (flop && g.turn && g.backs.length === 2 && g.landed[g.cards[0]] && g.landed[g.cards[1]]) g.phase = g.folded || g.called ? g.phase : 'choice'; else if (g.gameId) g.phase = 'deal'; }
  }
  function choose(kind) {
    var g = GAME;
    if (!g || g.phase !== 'choice') return;
    var a = { player: GS.me(), gameId: g.gameId, step: 0, kind: kind };
    a.sig = GS.sign('act', { gameId: g.gameId, step: 0, kind: G.KINDS.holdem[kind] });
    if (!GS.send(W.act(a))) { GS.say('The connection dropped before that could be sent. Press again.', false, 5000); paintAll(); return; }
    g.pend = kind; g.phase = 'acting'; g.deadline = 0;
    if (kind === 'call') g.called = true; else g.folded = true;      /* (the call was held at the open: nothing more leaves the wallet) */
    try { if (navigator.vibrate && !reduced()) navigator.vibrate(8); } catch (x) { /* no buzz here */ }
    paintTags(); paintAll();
  }
  function maybeFinish() {
    var g = GAME;
    if (!g || g.over || !g.result || g.anim) return;
    if (g.called && !(g.dealerShown && g.landed[g.cards[8]])) return;
    finish();
  }
  /* the game is settled and every card is shown: the hands named, the fives lifted, the result said, the money moved */
  function finish() {
    var g = GAME, pay = from6(g.result.payout), r = null;
    g.over = true; g.phase = 'over';
    if (g.called) r = G.hmSettle([0, 1, 2, 3, 4, 5, 6, 7, 8].map(function (p) { return g.cards[p]; }), g.ante6, true);
    /* the capped table: the rules' payout cut to the hand's own limit, worked out here too; a hand it cut is said with
       both numbers (what the table paid, what confetti owes by hand) */
    var cap6 = g.result.payCap != null ? g.result.payCap : capOf(g), c = r && cap6 != null ? G.hmCap(r.payout, g.ante6, cap6) : null;
    /* (what this page works out is paid, the hand's limit and all: the one sum the server's payout is held against) */
    var myPay = c ? c.payout : r ? r.payout : null;
    if (cappedWin()) { g.capCut = !!(c && c.cut) || g.result.cut === true || (r != null && from6(r.payout) > pay + 0.000001); c = null; }
    else if (wholeBank()) { g.closed = !!(c && c.cut) || g.result.emptied === true; c = c && c.cut ? c : null; }
    else if (c && c.cut) g.cut = { rule: from6(c.ruleProfit), paid: from6(c.paidProfit), owed: from6(c.shortfall), cap: from6(cap6) };
    g.capUsd = cap6 != null ? from6(cap6) : null;
    /* (a hand paid the cap: the cap of the moment can end in a part of a cent; its win is said to the cent below) */
    var net = g.capCut ? U.floorCents(Math.max(0, pay - from6(g.held6))) : cents(pay - from6(g.held6));
    g.res = say(r, pay, net);
    if (g.closed) { GS.S.paused = true; document.documentElement.classList.add('gm-closed'); }      /* (the house is empty: the table is closed) */
    GS.demoMove(pay);
    if (GS.S.demo && GS.demoRefill(3 * P.usd)) GS.say(GS.refillWords(), true, 6000);
    if (!GS.S.demo) GS.readSoon();
    if (r && g.result.payout != null && myPay !== g.result.payout) GS.say('The server pays ' + usd(pay) + ' for that hand: Fair? shows the check.', false, 9000);
    P.last = { at: perf(), net: net, pay: pay, usd: g.usd, gameId: g.gameId, res: g.res, row: r ? r.anteRow : -1, cat: r ? r.you.cat : -1, cut: g.cut };
    record(g, r, pay, net);
    if (r) showFive(r.outcome === 'lose' ? 'd' : 'p', true);
    slide(g, r, net);
    /* a win: the win's confetti (confetti-fx.js), sized by what came back over the ante and the call (a royal is the full show) */
    var won = cents(net + (g.cut ? g.cut.owed : 0));
    if (won > 0 && window.ConfettiFX) window.ConfettiFX.win({ net: won, stake: from6(g.held6), at: el.stage });
    live(g.res.say);
    paintTags(); paintAll();
    setTimeout(function () { if (GAME === g) paintAll(); }, SAID_MS + 40);
    clearTimeout(P.collectT);
    P.collectT = setTimeout(function () { if (GAME === g && TF.mode === 'away') collect(); }, HOLD_MS);
  }
  /* the five cards that make a hand lift, the rest step back; first the dealer's for a breath when it is the winner's turn */
  function showFive(who, first) {
    var g = GAME; if (!g || !g.called) return;
    var board = [4, 5, 6, 7, 8].map(function (p) { return g.cards[p]; }), hole = who === 'd' ? [g.cards[2], g.cards[3]] : [g.cards[0], g.cards[1]], seven = hole.concat(board), b = G.best(seven);
    var want = b.five.map(function (i) { return seven[i]; }), spots = who === 'd' ? ['d', 'b'] : ['p', 'b'];
    var list = T.cards.filter(function (c) { return !c.gone && spots.indexOf(c.spot) >= 0 && want.indexOf(c.card) >= 0; });
    g.show = who;
    if (first && who === 'p' && !reduced()) {
      showFive('d'); paintTags();
      setTimeout(function () { if (GAME === g && g.show === 'd') { T.mark(list); g.show = 'p'; paintTags(); } }, 1300);
      return;
    }
    T.mark(list);
  }
  function say(r, pay, net) {
    var g = GAME, ante = usdShort(g.usd), out, short, line = net > 0 ? 'You won ' + usd(net) + '.' : net < 0 ? 'The dealer took ' + usd(-net) + '.' : 'Push: your ' + usdShort(3 * g.usd) + ' came back.';
    /* the fourth table: a win above the cap of the moment is paid the cap; the table stays open; nothing is owed */
    if (r && g.capCut) {
      var nmk = r.you.name.split(',')[0], paidK = usd(U.floorCents(pay)), mostK = usd(net);
      return { say: nmk + '. Paid ' + paidK + ' (the ' + mostK + ' most a win pays right now).', short: nmk + '. Paid ' + paidK + ' (the ' + mostK + ' most a win pays right now).',
        line: nmk + ': paid ' + paidK + ' (the ' + mostK + ' most a win pays right now).', key: 'You win ' + usdShort(net), net: net, small: nmk, closed: false, capCut: true };
    }
    /* the third table: a win that took everything in the house, said with what was paid; the table is closed */
    if (r && g.closed) {
      var nmc = r.you.name.split(',')[0];
      return { say: nmc + '. You win ' + usd(net) + ': everything in the house. This table is closed.', short: nmc + '. You win ' + usd(net) + '. This table is closed.',
        line: nmc + ': won ' + usd(net) + ', everything in the house; the table closed.', key: 'You win ' + usdShort(net), net: net, small: nmc, closed: true };
    }
    /* a hand the table's limit cut: the whole win, what the table paid, what confetti owes and what to do, never less */
    if (r && g.cut) {
      var nm = r.you.name.split(',')[0], owed = usdShort(g.cut.owed), paidW = usdShort(g.cut.paid);
      return { say: nm + '. The table paid ' + paidW + '. confetti owes you ' + owed + ' more: message ' + X_NAME + ' with hand #' + g.gameId + '.',
        short: nm + '. The table paid ' + paidW + '; confetti owes you ' + owed + ' more: message ' + X_NAME + '.',
        line: nm + ': confetti owes you ' + owed + ' more (hand #' + g.gameId + ').', key: 'You win ' + usdShort(cents(net + g.cut.owed)), net: net, small: nm, owed: g.cut.owed };
    }
    if (!r) return { say: (g.result && g.result.abandoned ? 'The clock ran out, so the hand was folded for you: ' : 'You folded: ') + 'the ' + ante + ' ante stays with the dealer, your ' + usdShort(2 * g.usd) + ' call comes back.',
      short: 'Folded: the ' + ante + ' ante stays, the call comes back.', line: 'You folded: the ' + ante + ' ante stayed.', key: 'Folded', net: net, small: 'folded' };
    var mult = G.ANTE_TABLE[Math.max(0, r.anteRow)][1], anteWins = 'your ante wins' + (mult > 1 ? ' ' + MULT_WORD[mult] : ''), you = cat(r.you), his = cat(r.dealer);
    if (r.outcome === 'noqual') { out = 'Dealer needs a pair of fours or better. He has ' + lower(r.dealer) + ': ' + anteWins + ', your call comes back.'; short = 'He has no pair of fours: ' + anteWins + ', your call comes back.'; }
    else if (r.outcome === 'win') { out = (r.you.name === r.dealer.name ? 'You both have ' + lower(r.you) + ', and your ' + kick(r.you, r.dealer, true) + ': ' : 'Your ' + lower(r.you).replace(/^a /, '') + beat(r.you) + 'his ' + lower(r.dealer).replace(/^a /, '') + ': ') + anteWins + ' and your call wins 1 to 1.'; short = (you === his ? 'Your ' + you + ' is the better: ' : 'Your ' + you + beat({ name: you }) + 'his ' + his + ': ') + 'ante ' + (mult > 1 ? MULT_WORD[mult] : '1 to 1') + ', call 1 to 1.'; }
    else if (r.outcome === 'tie') { out = 'You both have ' + lower(r.you) + ': your ante and your call come back.'; short = 'You both have ' + lower(r.you) + ': both come back.'; }
    else { out = (r.you.name === r.dealer.name ? 'You both have ' + lower(r.you) + ', and his ' + kick(r.dealer, r.you, false) : 'His ' + lower(r.dealer).replace(/^a /, '') + beat(r.dealer) + 'your ' + lower(r.you).replace(/^a /, '')) + ': the ante and the call stay with the dealer.'; short = (you === his ? 'His ' + his + ' is the better' : 'His ' + his + beat({ name: his }) + 'your ' + you) + ': both stay with him.'; }
    return { say: out, short: short, line: line, key: net > 0 ? 'You win ' + usd(net) : net < 0 ? 'Not this time' : 'Push: your ' + usdShort(3 * g.usd) + ' is back', net: net, small: r.outcome === 'noqual' ? 'dealer did not qualify' : r.you.name };
  }
  /* a hand's kind in a word or two (the part of its name before the kickers): "flush", "two pair", "three sevens" */
  function cat(x) { var n = x.name.split(',')[0]; return n.charAt(0).toLowerCase() + n.slice(1); }
  /* the narrowest phones say a result in its short form while the cards are on the table */
  function narrow() { return window.innerWidth < 375; }
  /* three aces beat, a flush beats */
  function beat(x) { return /^(three|four) /i.test(x.name) ? ' beat ' : ' beats '; }
  /* the same hand on both sides: the first card that differs decides ("his king beats your queen") */
  function kick(a, b, mine) {
    for (var i = 0; i < 5; i++) if (a.keys[i] !== b.keys[i]) return G.RANK_ONE[a.keys[i]] + ' beats ' + (mine ? 'his ' : 'your ') + G.RANK_ONE[b.keys[i]];
    return 'hand is the better one';
  }
  function slide(g, r, net) {
    if (reduced()) return;
    var geo = T.geom;
    ['sa', 'sc'].forEach(function (k) {
      var t = tags[k]; if (!t) return;
      var back = net >= 0 && r && (k === 'sa' ? r.outcome !== 'lose' : r.outcome !== 'lose');
      if (!r) back = false;
      t.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: back ? '0 40px' : '-12px -44px' }], { duration: back ? 480 : 620, delay: back ? 900 : 600, easing: 'cubic-bezier(0.45, 0, 0.6, 1)', fill: 'forwards' });
    });
    if (net > 0) {
      var win = h('div', 'gm-tag is-money is-win', '+' + usdShort(net)), p0 = place('p', 0, 2, geo);
      el.stage.appendChild(win); money.push(win);
      var ww = win.offsetWidth;
      win.animate([{ transform: 'translate(' + Math.round(geo.W / 2 - ww / 2) + 'px,' + Math.round(rows(geo).d + geo.h / 2) + 'px)', opacity: 0 },
        { transform: 'translate(' + Math.round(Math.max(2, p0.x - ww - 10)) + 'px,' + Math.round(p0.y + geo.h / 2 - 14) + 'px)', opacity: 1, offset: 0.55 },
        { transform: 'translate(' + Math.round(Math.max(2, p0.x - ww - 10)) + 'px,' + Math.round(p0.y + geo.h / 2 + 26) + 'px)', opacity: 0 }], { duration: 1700, delay: 250, easing: 'ease-in-out', fill: 'forwards' });
    }
  }
  function record(g, r, pay, net) {
    var rec = { gameId: g.gameId, commit: g.commit, playerSeed: g.playerSeed, serverSeed: g.settled ? g.settled.serverSeed : '', ante6: g.ante6, usd: g.usd, called: g.called, cards: [0, 1, 2, 3, 4, 5, 6, 7, 8].map(function (p) { return g.cards[p]; }),
      pay: pay, net: net, res: g.res, anteRow: r ? r.anteRow : -1, isNew: true, capUsd: g.capUsd, cut: g.cut, contract: g.contract, at: Date.now() };
    history.unshift(rec);
    if (history.length > 40) history.length = 40;
    if (rec.cut) Owed.keep(rec);
    paintList();
  }

  /* ==== WHAT IS OWED BY HAND (games3) ====
     A hand the table's limit cut stays in "Your last hands" with its "owed by hand" mark for good: this page cannot see
     when confetti pays it, so it never says it is paid. The hands are kept in this browser (a convenience: the chain is
     the record, HandCapped on the contract) so that the hand's number is still here after a reload. */
  var Owed = {
    key: function () { return 'confetti.holdem.owed.' + String(GS.me() || 'none').toLowerCase(); },
    all: function () { try { var a = JSON.parse(lsGet(Owed.key()) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } },
    keep: function (rec) {
      var list = Owed.all().filter(function (x) { return !(x.gameId === rec.gameId && x.contract === rec.contract); });
      list.unshift({ gameId: rec.gameId, contract: rec.contract, commit: rec.commit, playerSeed: rec.playerSeed, serverSeed: rec.serverSeed, ante6: String(rec.ante6), usd: rec.usd, called: rec.called, cards: rec.cards,
        pay: rec.pay, net: rec.net, anteRow: rec.anteRow, capUsd: rec.capUsd, cut: rec.cut, at: rec.at, res: { small: rec.res.small, line: rec.res.line, say: rec.res.say, short: rec.res.short, key: rec.res.key, net: rec.res.net, owed: rec.res.owed } });
      if (list.length > 30) list.length = 30;
      lsSet(Owed.key(), JSON.stringify(list));
    },
    /* the kept hands back into the list after a reload (each once; the newest first, behind this visit's own) */
    restore: function () {
      Owed.all().forEach(function (x) {
        if (history.some(function (r) { return r.gameId === x.gameId && r.contract === x.contract; })) return;
        var r = Object.assign({}, x, { ante6: BigInt(x.ante6), isNew: false, kept: true });
        history.push(r);
      });
      history.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    },
    update: function (rec) { if (rec.cut) Owed.keep(rec); }
  };
  /* the ready message for @confetti_trade: the hand's number, the contract, the amounts; the wallet only when asked */
  function owedMessage(r, withAddr) {
    var live = r.contract && /^0x[0-9a-fA-F]{40}$/.test(r.contract), c = r.chainCut || r.cut;
    return 'Hello confetti: hold’em hand #' + r.gameId + (live ? ' (contract ' + r.contract + ')' : ' of the demo (pretend money)') + ' was cut by the table limit. The table paid ' + usdShort(c.paid) + ' of profit; confetti owes me ' + usdShort(c.owed) + ' more.'
      + (withAddr && GS.me() && !GS.S.demo ? ' My wallet: ' + GS.me() + '.' : '');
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
  var OWE = { sh: null, rec: null, addr: false };
  /* the sheet behind "Copy message": both numbers, the message (copied on the press that opened it), the wallet's address
     only when he asks for it, and the way to @confetti_trade */
  function openOwed(rec, copyNow) {
    var sh = OWE.sh || (OWE.sh = GS.sheet('Owed'));
    OWE.rec = rec; OWE.addr = false;
    fillOwed(copyNow ? 'copying' : '');
    sh.open();
    if (copyNow) copyText(owedMessage(rec, false)).then(function (ok) { fillOwed(ok ? 'copied' : 'nocopy'); });
  }
  function fillOwed(state) {
    var sh = OWE.sh, r = OWE.rec, msg = owedMessage(r, OWE.addr);
    txt(sh.title, 'confetti owes you ' + usdShort(r.cut.owed)); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', [r.res.small + ' at a ' + usdShort(r.usd) + ' ante, hand #' + r.gameId + '. The rules pay ', h('b', null, usdShort(r.cut.rule)), ' of profit. This table pays up to ',
      h('b', null, usdShort(r.cut.cap)), ' on one hand and paid that to your wallet; the other ', h('b', null, usdShort(r.cut.owed)), ' is owed to you, and confetti pays it directly.']));
    var box = h('div', 'gm-fairbox hm-msg');
    add(box, h('div', 'gm-fairrow', [h('span', null, 'Your message to ' + X_NAME), h('code', 'hm-msgtext', msg)]));
    add(sh.body, box);
    var addrKey = btn('sm-link hm-addr', OWE.addr ? 'Leave my wallet address out' : 'Add my wallet address', function () { OWE.addr = !OWE.addr; fillOwed(''); });
    if (GS.me() && !GS.S.demo) add(sh.body, h('p', 'sm-fine hm-addrrow', [addrKey, h('i', null, OWE.addr ? ' It is in the message now.' : ' It is not in the message unless you add it.')]));
    add(sh.body, h('p', 'sm-fine', (GS.S.demo ? 'In the demo nothing is on a chain; at the real table the contract keeps this record for good (Fair? shows it).' : 'The chain keeps the record for good: the contract wrote ' + usdShort(r.cut.owed) + ' owed for hand #' + r.gameId + ' (Fair? shows it).')
      + ' This page cannot see when confetti pays it, so the hand stays marked “owed by hand” in your last hands.'));
    var go = btn('sm-btn is-primary', state === 'copied' ? 'Copied' : state === 'copying' ? 'Copying…' : 'Copy the message', function () {
      copyText(owedMessage(r, OWE.addr)).then(function (ok) { fillOwed(ok ? 'copied' : 'nocopy'); });
    });
    var x = h('a', 'sm-btn hm-x', 'Open ' + X_NAME + ' on X'); x.href = X_URL; x.target = '_blank'; x.rel = 'noopener';
    var said = h('p', 'sm-say gs-setsay' + (state === 'nocopy' ? ' is-bad' : ''), state === 'copied' ? 'Copied. Paste it in a message to ' + X_NAME + '.' : state === 'nocopy' ? 'This browser would not copy: press and hold the message to copy it.' : '');
    add(sh.foot, [said, go, x]);
  }

  /* ==== the frames ==== */
  function onFrame(m, raw) {
    var g = GAME;
    if (m.t === 'next' || m.t === 'status') { paintAll(); return; }
    /* a frame of this hand that came before its "opened" (a socket keeps order, but a server may not send in it): kept, and read once the hand is opened */
    if (g && !g.gameId && (m.t === 'draw' || m.t === 'turn' || m.t === 'result')) { var gid = m.gameId || (raw && raw.gameId != null ? String(raw.gameId) : ''); if (gid) { (g.early || (g.early = [])).push([m, raw]); if (g.early.length > 40) g.early.shift(); return; } }
    if (m.t === 'opened') {
      if (!g || g.nonce !== m.nonce) return;
      g.gameId = m.gameId; g.phase = 'deal'; if (m.held != null) g.held6 = m.held;
      if (m.payCap != null) g.capOpen6 = m.payCap;          /* the hand's own limit, fixed at its open */
      if (!g.paid) { g.paid = true; GS.demoMove(-from6(g.held6)); GS.spent(from6(g.held6)); }
      paintAll();
      var early = g.early || []; g.early = null;
      early.forEach(function (x) { var id = x[0].gameId || String(x[1] && x[1].gameId); if (GAME === g && id === g.gameId) onFrame(x[0], x[1]); });
      return;
    }
    if (m.t === 'draw') {
      var d = W.draw(raw);
      if (!g || !g.gameId || d.gameId !== g.gameId || !(d.pos >= 0 && d.pos <= 8) || !(d.card >= 0 && d.card < 52)) return;
      g.cards[d.pos] = d.card;
      if (g.pend) g.pend = '';
      pump();
      return;
    }
    if (m.t === 'turn') { if (!g || m.gameId !== g.gameId) return; g.turn = m; g.deadline = m.deadline; sync(); paintAll(); return; }
    if (m.t === 'result') {
      if (!g || m.gameId !== g.gameId) return;
      g.result = { payout: m.payout, outcome: m.outcome, abandoned: m.abandoned, payCap: m.payCap, rulePayout: m.rulePayout, capped: m.capped };
      if (!g.called && !g.folded) g.folded = true;          /* the clock ran out: folded for you */
      g.pend = '';
      pump(); maybeFinish();
      return;
    }
    if (m.t === 'refused') {
      if (!g) return;
      if (!g.gameId && (!m.nonce || m.nonce === g.nonce)) { GAME = null; if (!GS.S.demo) GS.readSoon(); GS.say(refusedWords(m.why, m.maxStake), false, 9000); paintTags(); paintAll(); return; }
      if (m.gameId === g.gameId && g.pend) { if (g.pend === 'call') g.called = false; else g.folded = false; g.pend = ''; g.phase = 'choice'; GS.say(refusedWords(m.why), false, 8000); paintTags(); paintAll(); }
      return;
    }
    if (m.t === 'settled') {
      if (g && m.gameId === g.gameId) { g.settled = { payout: m.payout, serverSeed: m.serverSeed, tx: m.tx, capped: m.capped, payCap: m.payCap }; if (!g.result) { g.result = { payout: m.payout, payCap: m.payCap, capped: m.capped }; if (!g.called) g.folded = true; pump(); maybeFinish(); } }
      /* (the settle's own word on a cut hand is the chain's: HandCapped, read by the server from the settle) */
      history.forEach(function (r) { if (r.gameId === m.gameId && !r.kept) { r.serverSeed = m.serverSeed; r.tx = m.tx; if (m.capped) r.chainCut = { owed: from6(m.capped.shortfall), paid: from6(m.capped.paidProfit), rule: from6(m.capped.ruleProfit) }; Owed.update(r); if (FAIR.sh && FAIR.sh.isOpen && FAIR.id === r.gameId) fillFair(); } });
      if (!GS.S.demo) GS.readSoon();
      return;
    }
    if (m.t === 'game') resume(m);
  }
  /* a page loaded again while a hand of this wallet is open (live): the table as the server has it */
  function resume(m) {
    if (GAME || m.result || !m.gameId) return;
    var g = GAME = { nonce: '', gameId: m.gameId, ante6: m.stake || 0n, usd: from6(m.stake || 0n), commit: '', playerSeed: '', phase: 'deal', cards: {}, landed: {}, queue: [], seq: [], anim: false, deadline: 0, settled: null, result: null,
      held6: m.held != null ? m.held : 3n * (m.stake || 0n), paid: true, called: false, folded: false, over: false, dealerShown: false, show: '', backs: [], turn: null,
      payCap6: m.payCap != null ? m.payCap : null, capOpen6: m.payCap != null ? m.payCap : null, cut: null, contract: GS.S.demo ? 'demo' : String(GS.S.addr || '') };
    m.cards.forEach(function (c) { if (c.i >= 0 && c.i <= 8) g.cards[c.i] = Number(c.card); });
    m.actions.forEach(function (a) { var k = G.kindName('holdem', a.kind); if (k === 'call') g.called = true; if (k === 'fold') g.folded = true; });
    if (m.turn) { var t = G.COMMON.read('holdem', Object.assign({ t: 'turn', game: 'holdem' }, m.turn)); if (t) { g.turn = t; g.deadline = t.deadline; } }
    GS.say('Your hand is still open: here it is.', true, 6000);
    pump(); paintAll();
  }  /* the game server's reasons (GAMES_SPEC_ADDENDA.md H), in the page's words */
  function refusedWords(why, most) {
    var w = String(why || '').toLowerCase();
    if (w === 'stake under the minimum') return 'That is under the least an ante may be. Nothing was taken.';
    var L = limits();
    if (w === 'stake over the maximum') return (L && L.why === 'bet' ? limitWords(L) : 'That is over the most an ante may be right now.') + ' Nothing was taken.';
    if (w === 'stake over the largest win') return 'The most an ante may be is ' + (most != null ? usd(U.floorCents(from6(most))) : 'smaller') + ': a royal flush that beats the dealer pays 102 antes, and one hand may win ' + usdShort(GS.S.maxWin) + ' at most. Nothing was taken.';
    if (w === 'the house cannot cover this game now: try a smaller stake') return (L && L.why !== 'bet' ? limitWords(L) : 'The house cannot cover that hand right now: try a smaller ante.') + ' Nothing was taken.';
    if (w.indexOf('unknown commit') === 0 || w === 'commit already used') return 'That deal crossed another message on its way. Nothing was taken: press again.';
    if (w === 'you already have a game open') return 'A hand of yours is still open. It finishes by itself; press again in a moment.';
    if (w === 'wrong step' || w === 'not allowed now' || w === 'no such game' || w === 'not your turn') return 'That could not be taken just now. Press again.';
    if (w === 'too late') return 'Too late: the clock had run out, so the hand was folded.';
    if (w === 'no session key' || w === 'session expired' || w === 'signature does not match your session key') return 'This device\'s set-up has ended. Set up to play again. Nothing was taken.';
    if (w === 'session budget used up') return 'This device has staked all it was set up for. Set up to play again. Nothing was taken.';
    if (w === 'not enough usdc') return 'Your wallet does not hold enough USDC for the ante and the call. Nothing was taken.';
    if (w === 'usdc approval too low') return 'The game may no longer take that much USDC from your wallet. Set up to play again. Nothing was taken.';
    if (w === 'the game is paused') return 'This table is closed for now. Nothing was taken.';
    if (w === 'the table limit changed: look again') { var c6 = capNow(); return 'The table’s limit changed as you pressed' + (c6 != null ? ': it pays up to ' + usdShort(from6(c6)) + ' on one hand now' : '') + '. Nothing was taken: press again.'; }
    return 'The game server did not take that. Nothing left your wallet.';
  }

  /* ==== what may be dealt: a hand needs the ante and a call of twice it in the wallet ==== */
  function problem() { return GS.problem(P.usd, 3 * P.usd); }
  /* the most an ante may be right now, and what sets it: the server's largest that fits now (gamesmath.js readFit), else
     its largest ante (ADDENDA E), else the sum from maxBet and maxWin. A hand sets aside 102 antes: a royal flush that
     beats a qualifying dealer. */
  function limits() {
    var S = GS.S, st = S.status, f = S.fit, fit6 = null;
    var maxBet6 = S.maxBet != null ? BigInt(Math.round(S.maxBet * 1e6)) : null, maxWin6 = S.maxWin != null ? BigInt(Math.round(S.maxWin * 1e6)) : null;
    if (f && f.one != null) fit6 = f.one;
    else if (st && st.maxAnte != null) fit6 = st.maxAnte;
    else fit6 = G.fitFor('holdem', maxBet6, maxWin6, null);
    if (fit6 == null) return null;
    var win6 = maxWin6 != null ? G.profitBound6('holdem', maxWin6) : null;
    return { most: U.floorCents(from6(fit6)), why: G.limitWhy(fit6, BigInt(Math.round(S.minBet * 1e6)), maxBet6, win6) };
  }
  /* (short: they are said over the key, where two lines is the most; the line under the form says the rest) */
  function limitWords(L) {
    /* (two lines over the key at most, on a 390 phone too: the key beside the label already says "right now") */
    if (L.why === 'none') return 'Right now the house cannot cover a royal flush on even a ' + usdShort(GS.S.minBet) + ' ante.';
    if (L.why === 'bet') return 'An ante may be ' + usd(L.most) + ' at most.';
    /* the capped table: a hand sets aside up to the table's limit; the house's room is short of it just now */
    if (capNow() != null) return 'An ante may be ' + usd(L.most) + ' at most right now: the house is holding room for other hands.';
    return 'An ante may be ' + usd(L.most) + ' at most: a royal flush can win 102 antes.';
  }
  function limitProblem(amount) {
    var L = limits();
    if (!L) return null;
    if (L.why === 'none') return { key: 'The table is full now', why: limitWords(L), table: true };
    if (amount > L.most + 1e-9) return { key: 'The most is ' + usd(L.most), why: limitWords(L), field: true };
    return null;
  }
  /* a quick ante that does not fit now, in words; '' when it fits (a hand needs three antes in the wallet) */
  function chipWhy(v) {
    var L = limits(), left = GS.S.bal;
    if (L && (L.why === 'none' || v > L.most + 1e-9)) return limitWords(L);
    if (left != null && 3 * v > left + 1e-9) return 'A ' + usdShort(v) + ' ante needs ' + usdShort(3 * v) + ' in your wallet, the ante and a ' + usdShort(2 * v) + ' call: ' + (GS.isDemoMoney() ? 'your demo wallet holds ' : 'it holds ') + usd(left) + '.';
    return '';
  }

  /* ==== painting ==== */
  function keyState() {
    var S = GS.S, g = GAME, gt, pr;
    if (!S.booted) return { label: 'One moment…', busy: true };
    if (S.busy) return { label: S.busy, busy: true };
    if (P.dealing) return { label: 'Dealing…', busy: true };
    if (g && !g.over) {
      if (g.phase === 'choice') return { two: true };
      if (g.phase === 'acting' && g.pend) return { two: true, pending: g.pend };
      if (g.called) return { label: 'Showdown…', busy: true };
      if (g.folded) return { label: 'Folding…', busy: true };
      return { label: 'Dealing…', busy: true };
    }
    if (g && g.over && P.last && perf() - P.last.at < SAID_MS) return { label: g.res.key, said: g.res.net > 0 ? 'won' : g.res.net < 0 ? 'lost' : 'even' };
    if ((gt = GS.gate())) return { label: gt.label, act: gt.act, busy: !!gt.busy, why: gt.why || '' };
    if (S.netDown) return { label: 'Reconnecting…', busy: true };
    if ((pr = problem())) return { label: pr.key, dis: true, why: pr.why && (!pr.field || P.touched) ? pr.why : '' };
    if (!S.commit) return { label: 'One moment…', busy: true };
    return { label: ((g && g.over) || P.last ? 'Deal again ' : 'Deal ') + usdShort(P.usd), act: 'deal' };
  }
  function paintKey() {
    var k = keyState(), b = el.go, b2 = el.go2, g = GAME;
    P.key = k; P.why = k.why || '';
    el.keys.classList.toggle('is-two', !!k.two);
    show(b2, !!k.two);
    if (k.two) {
      txt(b, k.pending === 'call' ? 'Calling…' : 'Call ' + usdShort(2 * g.usd)); txt(b2, k.pending === 'fold' ? 'Folding…' : 'Fold');
      b.className = 'sm-btn gm-go is-primary' + (k.pending === 'call' ? ' is-busy' : ''); b2.className = 'sm-btn gm-go is-primary' + (k.pending === 'fold' ? ' is-busy' : '');
      b.disabled = !!k.pending && k.pending !== 'call'; b2.disabled = !!k.pending && k.pending !== 'fold';
      b.removeAttribute('aria-busy');
    } else {
      txt(b, k.label);
      b.className = 'sm-btn gm-go ' + (k.said ? 'is-primary is-said is-' + k.said : 'is-primary') + (k.busy ? ' is-busy' : '') + (k.label.length > 22 ? ' is-long' : '');
      b.disabled = !!k.dis;
      if (k.busy) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
    }
  }
  function paintSay() {
    var S = GS.S, s = S.say, g = GAME, text = '', cls = '', share = false, clock = false, owe = false;
    if (s) { text = s.text; cls = s.ok ? 'is-ok' : 'is-bad'; }
    else if (g && g.over && g.res) { text = narrow() ? g.res.short : g.res.say; cls = g.res.net > 0 ? 'is-won' : 'is-ok'; owe = !!g.cut; share = !owe && !narrow() && !!(P.last && P.last.net > 0 && P.last.row >= 0 && P.last.row <= 4); }
    else if (g && g.phase === 'choice' && g.deadline && g.deadline - GS.serverNow() < CLOCK_SHOW) clock = true;
    else if (g && (g.phase === 'choice' || (g.phase === 'acting' && g.pend))) { var you = G.best(myCards().concat(boardCards())); text = 'You have ' + lower(you) + '.'; cls = 'is-ok'; }
    else if (g && g.called) { text = 'The turn, the river, then the dealer\'s cards.'; cls = 'is-ok'; }
    else if (P.why) { text = P.why; cls = 'is-bad'; }
    else if (!g && P.last && P.last.res && P.last.res.capCut && perf() - P.last.at < 60000) { text = narrow() ? P.last.res.short : P.last.res.say; cls = 'is-won'; }      /* (a hand paid the cap: said a while after the hand) */
    else if (!g && P.last && P.last.res && P.last.cut) { text = narrow() ? P.last.res.short : P.last.res.say; cls = 'is-won'; owe = true; }      /* (a hand the limit cut: what is owed and what to do, with its key, until the next deal) */
    /* games3, on a phone: the table's limit at this ante, over the key the player presses (on a big screen it is under
       the ante, beside the key: hmCap) */
    else if (!g && !beside() && (text = capNodes())) cls = 'is-cap';
    else if (!g && P.last && P.last.res) { text = P.last.res.line; cls = P.last.net > 0 ? 'is-won' : 'is-ok'; owe = !!P.last.cut; share = !owe && !!(P.last.net > 0 && P.last.row >= 0 && P.last.row <= 4); }      /* (the cards collected: the result in one line until the next deal) */
    else if ((text = GS.setupWords())) cls = 'is-ok';
    else if (S.notice) { text = S.notice; cls = 'is-ok'; }
    show(el.clock, clock); show(el.say, !clock);
    if (clock) paintClock();
    el.say.textContent = '';
    add(el.say, text);
    el.say.className = 'sm-say gm-say ' + cls + (owe ? ' is-owed' : '');
    show(el.share, share && !!window.ConfettiShare);
    /* a hand the limit cut: one key beside the line, the ready message copied and its sheet opened */
    show(el.owe, owe);
  }
  function paintClock() {
    var g = GAME, left = g && g.deadline ? Math.max(0, g.deadline - GS.serverNow()) : 0;
    el.clockBar.style.transform = 'scaleX(' + Math.min(1, left / CLOCK_SHOW).toFixed(3) + ')';
    txt(el.clockWord, 'Folds for you at 0 · ' + Math.ceil(left / 1000));
  }
  function tick() {
    var g = GAME, near = !!(g && g.phase === 'choice' && g.deadline && g.deadline - GS.serverNow() < CLOCK_SHOW);
    if (near || P.clockShown) paintSay();
    P.clockShown = near;
  }
  function paintForm() {
    var S = GS.S, playing = !!(GAME && !GAME.over), pr = problem(), L = limits();
    el.root.classList.toggle('is-playing', playing);
    /* the seven quick antes: those over what fits now are quiet, and say why when pressed */
    U.paintChips(el.chips, P.usd, playing, chipWhy);
    var most = L && L.why !== 'none' ? L.most : null;
    if (most != null && S.bal != null && 3 * most > S.bal) most = U.floorCents(Math.max(0, S.bal / 3));
    U.paintMost(el.most, most != null && most >= S.minBet ? most : null, playing);
    el.amount.disabled = playing;
    el.amt.classList.toggle('is-bad', !!(pr && pr.field && !pr.quiet && P.touched && !playing));      /* (not while a game is in play: the box is shut then) */
    /* the table's limit, under the ante, only at an ante where a win can be bigger than it (the rows worked out); on a
       phone it is said over the key instead (paintSay), where the thumb is */
    var cn = beside() ? capNodes() : null, ct = el.cap.textContent;
    el.cap.textContent = '';
    if (cn) add(el.cap, cn);
    show(el.cap, !!cn);
    var capMoved = el.cap.textContent !== ct, lt = el.line.textContent, wl = el.wallet.textContent.length;
    el.line.textContent = '';
    var a = P.usd > 0 ? P.usd : 10;
    add(el.line, ['The call is ', h('b', null, usdShort(2 * a)), ': a hand needs ', h('b', null, usdShort(3 * a)), ' in all. ']);
    /* why the most is what it is, when it is under the game's own largest ante */
    if (L && L.why === 'win') add(el.line, ['An ante takes ', h('b', null, usd(L.most)), ' at most: a royal flush can win 102 antes, and one hand may win ', h('b', null, usdShort(S.maxWin)), '. ']);
    else if (L && L.why === 'room') add(el.line, ['Right now an ante takes ', h('b', null, usd(L.most)), ' at most: a royal flush can win 102 antes, and the house covers no more. ']);
    else if (L && L.why === 'none') add(el.line, ['Right now the table takes no hand: a royal flush can win 102 antes, more than the house can cover on even ', h('b', null, usdShort(S.minBet)), '. ']);
    add(el.line, P.tableKey);
    GS.walletLine(el.wallet, pr && pr.funds && P.touched ? 'A ' + usdShort(P.usd) + ' ante needs ' + usdShort(3 * P.usd) + '.' : '', GAME && GAME.paid && !GAME.over ? from6(GAME.held6) : 0);
    if (capMoved || el.line.textContent !== lt || Math.abs(el.wallet.textContent.length - wl) > 6) placeLines();      /* (a line more or less: placed again) */
  }
  /* the lines under the keys: each wholly over the bar or wholly under it (gamesession.js placeLines), where the form
     will be once the table has eased to its height (games3: the table's limit line first) */
  function placeLines() {
    var h = parseFloat(el.stage.style.height);
    U.placeLines([el.cap, el.line, el.wallet], { cta: el.cta, say: el.say, scrollers: [el.main, el.stage.closest('.gm-table')], shift: h > 0 ? h - el.stage.getBoundingClientRect().height : 0 });
  }
  function paintList() {
    var f = el.list;
    show(el.liveDot, GS.S.booted); el.liveDot.classList.toggle('is-demo', GS.S.demo); el.liveDot.classList.toggle('is-off', GS.S.netDown);
    txt(el.liveWord, GS.S.netDown ? 'Reconnecting' : GS.S.demo ? 'Demo' : 'Live');
    f.textContent = '';
    if (!history.length) { add(f, h('div', 'gm-list-say', 'Your hands show here, each with its check.')); return; }
    history.slice(0, 12).forEach(function (r) {
      /* a hand the table's limit cut: the whole win, and what confetti owes by hand, marked for good (games3) */
      var owed = r.cut ? (r.chainCut || r.cut).owed : 0;
      var n = btn('gm-row' + (r.isNew ? ' is-new' : '') + (owed ? ' is-owed' : ''), [h('span', 'gm-row-t', [h('b', null, 'You · ante ' + usd(r.usd)), h('i', null, r.res.small.charAt(0).toUpperCase() + r.res.small.slice(1) + (owed ? ' · hand ' + r.gameId : ''))]),
        h('span', 'gm-row-r', [h('b', r.net > 0 ? 'sm-up' : 'sm-mute', r.net > 0 ? '+' + usd(cents(r.net + owed)) : r.net < 0 ? 'Lost ' + usd(-r.net) : 'Push'), owed ? h('i', 'hm-owed', usd(owed) + ' owed by hand') : h('i', null, 'hand ' + r.gameId)]), h('span', 'gm-row-go', '›')], function () { openFair(r.gameId); });
      n.setAttribute('aria-label', 'Hand ' + r.gameId + (owed ? ': ' + usd(owed) + ' owed by hand' : '') + '. Check it');
      r.isNew = false;
      add(f, n);
    });
  }
  function live(s) { txt(el.live, s); }
  function paintAll() {
    if (!GS.S.booted) { paintKey(); return; }
    GS.paintTop(); GS.paintMode(); paintForm(); paintKey(); paintSay();
    /* the table's size follows a hand coming onto it and leaving it (and the shut ante's lines while it is dealt), and,
       at rest on a phone, a line over the key of more than two lines (games3: the table's limit), so no amount key is
       ever under the bar */
    var st = tableUp() + ':' + !!(P.dealing || (GAME && !GAME.over)) + ':' + sayOver();
    if (st !== P.upSt) { P.upSt = st; fitTable(); } else placeRest();
    GS.gameLink(el.gameLink); more();
  }
  function more() { var m = el.main; el.root.classList.toggle('is-more', m.scrollHeight - m.clientHeight - m.scrollTop > 6); }

  /* ==== What a win pays: the ante table, the row that just paid marked ==== */
  var PAYS = { sh: null };
  function openPays() {
    var sh = PAYS.sh || (PAYS.sh = GS.sheet('Pays')), row = P.last && P.last.net > 0 ? P.last.row : -1;
    txt(sh.title, 'What a win pays'); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', 'When your hand beats a dealer who qualifies, or the dealer does not qualify, your ante wins by your hand:'));
    /* the capped table (games3): a third column, the most each row wins at this ante (beating a dealer who qualifies:
       the ante by the table and the call 1 to 1), and the rows over the table's limit marked */
    /* (the table with a capped win: its limit is the most a win pays at the moment, and a row over it is shown as it
       is PAID: that much, marked) */
    var capK = cappedWin(), cap6 = capK ? bankNow() : capNow(), a6 = ante6Of(P.usd > 0 ? P.usd : 10), wins = cap6 != null ? G.hmRowWins(a6) : null, over = cap6 != null ? G.hmRowsOver(a6, cap6) : [];
    var tb = h('table', 'gm-tbl' + (wins ? ' hm-pays' : ''));
    add(tb, h('tr', null, [h('th', null, 'Your hand'), h('th', 'n', 'The ante wins'), wins ? h('th', 'n', 'At ' + usdShort(from6(a6))) : null]));
    G.ANTE_TABLE.forEach(function (r, i) {
      var isOver = wins && wins[i].beat > cap6, cell = null;
      if (wins) cell = h('td', 'n', isOver ? [h('b', null, usdShort(capK ? U.floorCents(from6(cap6)) : from6(wins[i].beat))), h('i', 'hm-over', capK ? 'the most now' : wholeBank() ? 'takes the house' : 'over the limit')] : usdShort(from6(wins[i].beat)));
      add(tb, h('tr', (i === row ? 'is-paid' : '') + (isOver ? ' is-over' : '') || null, [h('td', null, r[2] + (i === row ? ' · this hand' : '')), h('td', 'n', MULT_WORD[r[1]]), cell]));
    });
    add(sh.body, tb);
    if (cap6 != null && capK) add(sh.body, h('p', 'sm-fine hm-paysnote', over.length
      ? ['Wins are paid up to ', h('b', null, usdShort(U.floorCents(from6(cap6)))), ' right now. At a ' + usdShort(from6(a6)) + ' ante the rows marked win more by the rules: each is paid ' + usdShort(U.floorCents(from6(cap6))) + ' on top of your stakes, and that is its whole payout. The table stays open.']
      : ['Wins are paid up to ', h('b', null, usdShort(U.floorCents(from6(cap6)))), ' right now: at a ' + usdShort(from6(a6)) + ' ante every win is within it, paid in full.']));
    else if (cap6 != null && wholeBank()) add(sh.body, h('p', 'sm-fine hm-paysnote', over.length
      ? ['The house holds ', h('b', null, usdShort(from6(bankNow() != null ? bankNow() : cap6))), ' now. At a ' + usdShort(from6(a6)) + ' ante the rows marked can win more: such a win is paid everything in the house, and the table closes.']
      : ['The house holds ', h('b', null, usdShort(from6(bankNow() != null ? bankNow() : cap6))), ' now: at a ' + usdShort(from6(a6)) + ' ante every win is paid in full.']));
    else if (cap6 != null) {
      var capW = usdShort(from6(cap6));
      add(sh.body, h('p', 'sm-fine hm-paysnote', over.length
        ? ['This table pays up to ', h('b', null, capW), ' of profit on one hand. At a ' + usdShort(from6(a6)) + ' ante the rows marked can win more: the table pays ' + capW + ' of it, and confetti pays you the rest directly. Message ' + X_NAME + ' with your hand’s number; the contract records what is owed.']
        : ['This table pays up to ', h('b', null, capW), ' of profit on one hand: at a ' + usdShort(from6(a6)) + ' ante every win is within it, paid in full by the table.']));
    }
    add(sh.body, h('div', 'gm-rules', h('ul', null, [
      h('li', null, 'The call is twice the ante. It wins 1 to 1 when your hand beats a dealer who qualifies.'),
      h('li', null, 'The dealer qualifies with a pair of fours or better. When he does not, the ante wins by the table and the call comes back.'),
      h('li', null, 'A tie gives both back. A dealer who qualifies and wins takes both. A fold leaves the ante.')
    ])));
    sh.open();
  }

  /* ==== Fair?: the deck shuffled again here, from the two seeds ==== */
  var FAIR = { sh: null, id: '' };
  function openFair(id) {
    var sh = FAIR.sh || (FAIR.sh = GS.sheet('Fair'));
    var done = history.filter(function (r) { return !!r.serverSeed; });
    FAIR.id = id && done.some(function (r) { return r.gameId === id; }) ? id : done.length ? done[0].gameId : '';
    fillFair(); sh.open();
  }
  function cardsText(list) { return list.map(function (c) { return c == null ? '·' : G.cardShort(c); }).join(' '); }
  function fillFair() {
    var sh = FAIR.sh, i = -1, k, r, done = history.filter(function (x) { return !!x.serverSeed; });
    for (k = 0; k < done.length; k++) if (done[k].gameId === FAIR.id) i = k;
    r = i >= 0 ? done[i] : null;
    txt(sh.title, 'Is it fair?'); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', 'Every card of a hand is fixed before you put the ante in. Before each hand the game server picks a secret number and shows you its fingerprint (the commit). Your browser adds a secret number of its own, and the two together shuffle one deck of 52. When the hand ends the server shows its number, and your browser shuffles the deck again, here:'));
    if (!r) add(sh.body, h('div', 'gm-fairbox', h('div', 'gm-fairrow', [h('span', null, 'No hand to check yet'), h('i', null, 'A hand\'s numbers are shown the moment it ends. Play one and its check shows here.')])));
    else {
      var commitOk = G.commitOf(r.serverSeed) === String(r.commit).toLowerCase(), rp = G.hmReplay(r.serverSeed, r.playerSeed, r.gameId, r.ante6, r.called ? ['call'] : ['fold']), nine = rp.nine;
      /* the capped table: the rules' payout cut to the hand's own limit, worked out here (games3) */
      var cap6 = r.capUsd != null ? ante6Of(r.capUsd) : null, cc = cap6 != null ? G.hmCap(rp.result.payout, r.ante6, cap6) : null, paySum = cc ? cc.payout : rp.result.payout;
      var seen = r.cards, same = seen.every(function (c, p) { return c == null || c === nine[p]; }), payOk = from6(paySum) === r.pay, all = commitOk && same && payOk;
      var box = h('div', 'gm-fairbox'), owedNow = r.cut ? (r.chainCut || r.cut).owed : 0;
      add(box, h('div', 'gm-fairrow', [h('span', null, 'Hand ' + r.gameId + ' · ante ' + usd(r.usd)), h('div', 'gm-fairbig', [h('b', null, r.net > 0 ? '+' + usd(cents(r.net + owedNow)) : r.net < 0 ? '−' + usd(-r.net) : 'Push'), h('span', all ? 'is-yes' : 'is-no', all ? '✓ shuffled again, the same' : '✗ not the same')])]));
      if (cap6 != null) fairLimit(box, r, cc);
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The commit, shown before you bet'), h('code', null, r.commit), h('i', commitOk ? 'is-yes' : 'is-no', commitOk ? '✓ It is the fingerprint (keccak256) of the server\'s number below.' : '✗ It is not the fingerprint of the server\'s number.')]));
      add(box, h('div', 'gm-fairrow', [h('span', null, 'Your browser\'s number'), h('code', null, r.playerSeed)]));
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The server\'s number'), h('code', null, r.serverSeed)]));
      var cmp = h('dl', 'gm-cmp', [h('dt', null, 'Yours'), h('dd', null, cardsText(nine.slice(0, 2))), h('dt', null, 'The dealer\'s'), h('dd', null, cardsText(nine.slice(2, 4))), h('dt', null, 'The board'), h('dd', null, cardsText(nine.slice(4, 9))),
        h('dt', null, 'You saw'), h('dd', null, cardsText(seen.slice(0, 2)) + ' | ' + cardsText(seen.slice(2, 4)) + ' | ' + cardsText(seen.slice(4, 9))),
        h('dt', null, ''), h('dd', same && payOk ? 'is-yes' : 'is-no', same ? (payOk ? '✓ the same cards, and the same ' + usd(U.floorCents(r.pay)) + ' paid' + (cc && cc.cut && (r.chainCut || r.cut) ? ' by the table' : '') : '✗ the same cards, but the sum pays ' + usd(from6(paySum))) : '✗ not the same cards')]);
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The shuffle'), h('i', null, 'Draw k is keccak256(the server\'s number, yours, the hand\'s number ' + r.gameId + ', k). The deck is shuffled card by card (Fisher-Yates), one draw for each of its 51 swaps; then yours are its first two, the dealer\'s the next two, then the flop, the turn and the river.' + (r.called ? '' : ' You folded: the rest of the deal is here all the same.')), cmp]));
      add(sh.body, box);
      var nav = h('div', 'gm-fairnav'), older = btn(null, '‹ Older hand', function () { FAIR.id = done[i + 1].gameId; fillFair(); sh.body.scrollTop = 0; }), newer = btn(null, 'Newer hand ›', function () { FAIR.id = done[i - 1].gameId; fillFair(); sh.body.scrollTop = 0; });
      older.disabled = !done[i + 1]; newer.disabled = i <= 0;
      add(nav, [older, newer]); add(sh.body, nav);
    }
    var capT = capNow();
    add(sh.body, h('div', 'gm-rules', [h('h3', null, 'The rules, as the contract has them'), h('ul', null, [
      h('li', null, 'You against the dealer, one deck. You put up the ante and see your two cards and the flop. Then you fold (the ante stays) or call: a second stake of twice the ante.'),
      h('li', null, 'The turn and the river are dealt and the dealer\'s cards shown. Each side plays its best five of seven.'),
      h('li', null, 'The dealer qualifies with a pair of fours or better. If he does not, the ante wins by the ante table and the call comes back. If he does and you win, the ante wins by the table and the call 1 to 1. A tie gives both back; his win takes both.'),
      h('li', null, 'The ante table: royal flush 100 to 1, straight flush 20 to 1, four of a kind 10 to 1, full house 3 to 1, flush 2 to 1, anything else 1 to 1. No side bets.'),
      /* games3: the table's limit, and the game as it is with it */
      cappedWin() ? h('li', null, capRuleWords()) :
      capT != null && wholeBank() ? h('li', null, 'A win is paid in full while the house holds it (it holds ' + usdShort(from6(bankNow() != null ? bankNow() : capT)) + ' now); a win bigger than that is paid everything in the house, and the table closes. Nothing is cut from your stakes, a fold or a tie.') :
      capT != null ? h('li', null, 'The table’s limit: the contract pays up to ' + usdShort(from6(capT)) + ' of profit on one hand (a hand keeps the limit it was dealt with). A bigger win is owed in full: the contract records it for good, and confetti pays it directly. Nothing is cut from your stakes, a fold, a tie or a smaller win.') : null,
      h('li', null, capT != null && !wholeBank() && !cappedWin() ? edgeWords(capT) : 'What these rules give the house, played well: ' + EDGE.holdem + '.')
    ])]));
    add(sh.body, h('p', 'sm-fine gm-limit', 'The honest limit: nobody can change a hand\'s cards after you bet, and anyone can check every hand. The game server knows the cards before they are shown, as a dealer\'s deck does; the dealer makes no decisions at all, so that knowledge decides nothing.'));
    var links = h('p', 'sm-fine gm-how-links');
    if (GS.isLive() && U.isAddr(GS.S.addr)) { var a = h('a', null, 'The contract'); a.href = GS.S.cfg.explorerUrl + '/address/' + GS.S.addr; a.target = '_blank'; a.rel = 'noopener'; add(links, a); }
    var v = h('a', null, 'Test the sums'); v.href = 'games_vectors.html'; v.target = '_blank'; v.rel = 'noopener'; add(links, v);
    add(sh.body, links);
  }
  /* the rule of the table with a capped win, for "The rules, as the contract has them": the most a win pays at the
     moment, its two settings, and what a bigger win gets */
  function capRuleWords() {
    var st = GS && GS.S.status, now = bankNow(), top = st && st.winCap != null && st.winCap > 0n ? usdShort(from6(st.winCap)) : null;
    var share = st && st.shareBps ? (st.shareBps === 2500 ? 'a quarter' : st.shareBps === 5000 ? 'half' : (st.shareBps / 100) + '%') : null;
    return 'A win’s profit is paid up to the most a win pays at that moment' + (now != null ? ': ' + usd(U.floorCents(from6(now))) + ' right now' : '') + (top && share ? ' (' + top + ', or ' + share + ' of what the house holds when that is less)' : '')
      + '. A bigger win is paid that much on top of your stakes: that is its whole payout. The table stays open. Nothing is cut from your stakes, a fold, a tie or a smaller win.';
  }
  var EDGE = { holdem: '2.16% of the ante' };      /* the kit's REPORT.md: 2,000,000 simulated hands and 20,000 through the contract, best fold-or-call play */

  /* ---- Fair? on the capped table (games3) ---- */
  /* the hand's limit, and a hand it cut: the rules' profit, what the table paid, what is owed, and the chain's own record */
  function fairLimit(box, r, cc) {
    /* (a hand of the table with a capped win, or of the one that pays the whole house: no record of anything more
       exists for it. Its limit is said, and a win it cut is said as it was paid) */
    if (cc && cc.cut && !(r.chainCut || r.cut)) {
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The most this hand could be paid'), h('b', null, usdShort(U.floorCents(r.capUsd)) + ' of profit'),
        h('i', null, 'Fixed when the hand was dealt. By the rules this hand won ' + usdShort(from6(cc.ruleProfit)) + ' of profit: it was paid ' + usdShort(U.floorCents(from6(cc.paidProfit))) + ', the most a win paid then. That is its whole payout.')]));
      return;
    }
    add(box, h('div', 'gm-fairrow', [h('span', null, 'The table’s limit for this hand'), h('b', null, usdShort(r.capUsd) + ' of profit'),
      h('i', null, cc && cc.cut ? 'Fixed when the hand was dealt. This hand won more: the table paid the limit, and the rest is owed by hand.' : 'Fixed when the hand was dealt. This hand was within it: paid in full by the table.')]));
    if (!(cc && cc.cut)) return;
    var mine = { rule: from6(cc.ruleProfit), paid: from6(cc.paidProfit), owed: from6(cc.shortfall) }, said = r.chainCut || r.cut;
    var same = Math.abs(mine.owed - said.owed) < 0.000001 && Math.abs(mine.paid - said.paid) < 0.000001;
    var row = h('div', 'gm-fairrow', [h('span', null, 'Cut by the limit'), h('b', null, usdShort(mine.owed) + ' owed by hand'),
      h('i', null, 'The rules pay ' + usdShort(mine.rule) + ' of profit; the table paid ' + usdShort(mine.paid) + '; confetti owes the other ' + usdShort(mine.owed) + ' and pays it directly.'),
      h('i', same ? 'is-yes' : 'is-no', same ? '✓ the same as ' + (GS.S.demo ? 'the demo table said' : r.chainCut ? 'the game server said, from the contract’s record of the settle' : 'the game server said') : '✗ ' + (GS.S.demo ? 'the demo table' : 'the game server') + ' said ' + usdShort(said.owed) + ' owed')]);
    var chain = h('i', 'hm-chain', GS.S.demo ? 'The demo keeps its own record: pretend money, nothing on a chain.' : 'Reading the contract’s record…');
    add(row, chain);
    var owe = btn('sm-link hm-owekey', 'What you are owed: the message', function () { openOwed(r, false); });
    add(row, h('div', 'hm-oweline', owe));
    add(box, row);
    if (!GS.S.demo) GS.readCut(r.gameId).then(function (c) {
      if (!c) { txt(chain, 'The contract could not be read just now: its record (shortfallOf, hand ' + r.gameId + ') is on the chain all the same.'); return; }
      var ok = from6(c.shortfall) === mine.owed;
      chain.className = 'hm-chain ' + (ok ? 'is-yes' : 'is-no');
      txt(chain, (ok ? '✓ ' : '✗ ') + 'The contract’s own record (shortfallOf, hand ' + r.gameId + '): ' + usdShort(from6(c.shortfall)) + ' owed, under a limit of ' + usdShort(from6(c.payCap)) + '.');
    });
  }
  /* THE GAME AS IT IS WITH THE LIMIT. The kit measured it (ops/games/sim/holdcap.json: tools/holdcap-edge.js, 2,000,000
     hands played well with the limit, 100,000,000 deals): counting only what the table itself pays, a limit of 1,000
     raises what the house keeps by these many points of the ante at these antes. With every owed win paid by hand, the
     game is the rules' own. For another limit the rise is worked out from how often each hand comes (the kit's counts),
     an upper bound: a player who knows the limit folds a few more hands and loses a little less. */
  var CAP_MEASURED = { cap: 1000, antes: [10, 25, 50, 100, 250], rise: [0.0054, 0.1936, 0.2999, 0.8826, 4.0781] };
  var ROW_FREQ = { beat: [0.0000271, 0.0002245, 0.00148227, 0.02170543, 0.01934209, 0.24992141], noQual: [0.00000427, 0.00004018, 0.00003262, 0.00088368, 0.00638481, 0.23492391] };
  function riseAt(capUsd, ante) {
    if (capUsd === CAP_MEASURED.cap) { var k = CAP_MEASURED.antes.indexOf(ante); if (k >= 0) return CAP_MEASURED.rise[k]; }
    var lim = capUsd / ante, s = 0;
    G.ANTE_TABLE.forEach(function (r, i) { var t = r[1]; if (t + 2 > lim) s += ROW_FREQ.beat[i] * (t + 2 - lim); if (t > lim) s += ROW_FREQ.noQual[i] * (t - lim); });
    return s * 100;
  }
  function edgeWords(cap6) {
    var capUsd = from6(cap6), base = 2.155, parts = CAP_MEASURED.antes.map(function (a) { return 'at ' + usdShort(a) + ' ' + (base + riseAt(capUsd, a)).toFixed(2) + '%'; });
    return 'What these rules give the house, played well: ' + EDGE.holdem + ' when every win is paid in full, as confetti pays what this table’s limit owes. Counting only what the table itself pays, a bigger ante gives it more: '
      + parts.join(', ') + (capUsd === CAP_MEASURED.cap ? ' (measured: 2,000,000 hands played well with the limit).' : ' (at most: worked out from how often each hand comes).');
  }

  /* ==== the controls ==== */
  function setAmount(text, fromField) {
    var v = String(text).replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1').replace(/^(\d*\.\d{0,2}).*$/, '$1');
    P.text = v; P.usd = Number(v) || 0;
    if (!fromField || el.amount.value !== v) el.amount.value = v;
    lsSet(LS.amt, v);
  }
  function press(which) {
    var g = GAME, k = P.key || {};
    if (k.two) { if (!k.pending) choose(which === 2 ? 'fold' : 'call'); return; }
    if (which === 2) return;
    if (k.busy || k.said) return;
    P.touched = true;
    var gt = GS.gate();
    if (gt) { if (gt.act) GS.press(gt.act); paintAll(); return; }
    if (problem()) { paintAll(); return; }
    if (k.act === 'deal' && (!g || g.over)) deal();
  }
  function shareWin() {
    var L = P.last;
    if (!L || !(L.net > 0) || !window.ConfettiShare) return;
    var row = G.ANTE_TABLE[Math.max(0, L.row)];
    window.ConfettiShare.open({ sym: 'HOLDEM', side: 'long', sideWord: row[2].split(' ')[0].toUpperCase(), lev: Math.round(L.pay / L.usd * 100) / 100, margin: L.usd, pnl: L.net, account: GS.S.demo ? '' : GS.S.account,
      lines: ['Hold’em', 'You against the dealer', 'Fully onchain on hyperliquid'] }, { key: 'holdem:' + L.gameId + ':' + L.usd, title: 'Share your hand' });
  }
  /* the table at rest (games2): the board's five places as faint backs (the deck's own, waiting), the rules as a table
     prints them under the board, the shoe; while a hand is dealt, the turn's and the river's places stay faint backs
     until their cards land, and the seats are named */
  function placeRest() {
    if (!T) return;
    var g = T.geom, empty = !T.cards.length && !GAME && !P.dealing, y = rows(g);
    if (!P.ghosts) { P.ghosts = [0, 1, 2, 3, 4].map(function () { var gh = CARDS.ghost(); el.stage.insertBefore(gh, el.stage.firstChild); return gh; }); }
    /* (at rest the rules go under the board where the table has the room; on a shorter table the board and its rules are
       one block in the table's middle, the seats' rows being empty then; on one too short for both, the board alone) */
    var rh = el.rest.hidden ? (P.restRh || 40) : (P.restRh = el.rest.offsetHeight || P.restRh || 40), by = y.b, rules = false;
    if (empty) {
      if (y.b + g.h + 14 + rh <= g.H - 4) rules = true;
      else if (g.H - g.h - 14 - rh >= 8) { by = Math.round((g.H - g.h - 14 - rh) / 2); rules = true; }
    }
    P.ghosts.forEach(function (gh, k) {
      var pos = 4 + k, on = empty || (k >= 3 && !!GAME && !GAME.folded && !GAME.over && T.spotCards('b').length >= 3 && !(GAME.cards[pos] != null && GAME.landed[GAME.cards[pos]]));
      gh.hidden = !on;
      if (on) { var at = place('b', k, 5, g); gh.style.transform = 'translate(' + Math.round(at.x) + 'px,' + Math.round(empty ? by : at.y) + 'px)'; }
    });
    var seats = !empty || g.H >= 300;      /* (the seats' names frame the table at rest too, where it is tall enough) */
    show(el.rest, rules); show(el.seatD, seats); show(el.seatP, seats);
    if (rules) el.rest.style.transform = 'translateY(' + Math.round(by + g.h + 14) + 'px)';
    el.seatD.style.transform = 'translate(2px,' + Math.max(0, y.d - 2) + 'px)';
    el.seatP.style.transform = 'translate(2px,' + Math.round(y.p + g.h - 14) + 'px)';
  }
  /* ==== the table's size (games2): cards.js fitPhone, as on blackjack ==== */
  var TF = { mode: 'desk' }, HOLD_MS = 5200, FORMK = 0;
  function tableUp() { return !!(P.dealing || GAME); }
  function formK() {
    /* (with its own margin, not the one that puts it under the bar on a short screen) */
    if (el.form.offsetParent !== null) { var f = el.form.getBoundingClientRect(), k = el.chips.getBoundingClientRect(), mt = el.form.style.marginTop ? (P.mt0 || 8) : (P.mt0 = parseFloat(getComputedStyle(el.form).marginTop) || 0); if (k.height) FORMK = Math.ceil(k.bottom - f.top + mt + 4); }
    return FORMK || 200;
  }
  function minTable(w) { var hh = Math.round(w * 1.4); return 3 * hh + 2 * gapOf(400) + 8; }
  /* the amount put away while a hand is on the table; once the cards are collected the table eases to its height at rest
     first, and the amount comes back whole in its place (never sliding up from under the bar) */
  function awayFor(away) {
    var on = el.root.classList.contains('is-away');
    if (away || !on || U.reduced()) { clearTimeout(P.backT); P.backT = 0; el.root.classList.toggle('is-away', away); return; }
    if (!P.backT) P.backT = setTimeout(function () { P.backT = 0; el.root.classList.remove('is-away'); fitTable(); }, 240);
  }
  function collect() {
    var g = GAME;
    if (!g || !g.over || P.dealing) return;
    clear();
    T.sweep().then(function () { if (!GAME) paintAll(); });
    paintAll();
  }
  function wire() {
    el.amount.addEventListener('input', function () { setAmount(el.amount.value, true); GS.say(''); paintAll(); });
    el.amount.addEventListener('blur', function () { P.touched = true; paintAll(); });
    el.amount.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); el.amount.blur(); } });
    el.amount.addEventListener('focus', function () { setTimeout(function () { try { el.amount.select(); } catch (e) { /* fine */ } }, 0); });
    el.amt.addEventListener('click', function (ev) { if (ev.target !== el.amount) el.amount.focus(); });
    /* a quick ante that fits is taken; one that does not says why, and the ante stays as it was */
    el.chips.addEventListener('click', function (ev) { var b = ev.target.closest('button[data-usd]'); if (!b || b.disabled || (GAME && !GAME.over)) return; if (b._why) { GS.say(b._why, true, 8000); paintSay(); return; } P.touched = true; setAmount(b.getAttribute('data-usd')); GS.say(''); paintAll(); });
    el.most.addEventListener('click', function () {
      if ((GAME && !GAME.over) || !(el.most._most > 0)) return;
      var L = limits();
      P.touched = true; setAmount(String(el.most._most));
      GS.say(L && L.why !== 'none' && el.most._most + 1e-9 >= L.most ? limitWords(L) : '', true, 8000);      /* (the most, and why it is the most) */
      paintAll();
    });
    el.go.addEventListener('click', function () { press(1); });
    el.go2.addEventListener('click', function () { press(2); });
    el.stage.addEventListener('click', function (ev) {
      var t = ev.target.closest('.gm-tag.is-key'); if (!t || !GAME || !GAME.over) return;
      showFive(t === tags.nd ? 'd' : 'p'); paintTags();
    });
    el.share.addEventListener('click', shareWin);
    /* a hand the table's limit cut: the message copied, and its sheet (games3) */
    el.owe.addEventListener('click', function () {
      var g = GAME, rec = null;
      if (g && g.over && g.cut) rec = history.filter(function (r) { return r.gameId === g.gameId; })[0];
      else if (P.last && P.last.cut) rec = history.filter(function (r) { return r.gameId === P.last.gameId; })[0];
      if (rec) openOwed(rec, true);
    });
    el.fair.addEventListener('click', function () { openFair(''); });
    el.fair2.addEventListener('click', function () { openFair(''); });
    el.main.addEventListener('scroll', more, { passive: true });
    window.addEventListener('resize', function () { fitTable(); more(); });
    if (window.ResizeObserver) new ResizeObserver(fitTable).observe(el.stage);
    setInterval(tick, 250);
  }
  function fitTable() {
    if (!T) return;
    var W = el.stage.clientWidth || T.geom.W, up = tableUp(), H;
    /* (a hand on the table always has the screen on a phone: its showdown's plain lines need the room under it) */
    TF = CARDS.fitPhone({ stage: el.stage, main: el.main, root: el.root, cta: el.cta, sayRow: el.say.parentNode, keys2: null, keys2H: 0, formK: formK(), minKeep: minTable(60), minRest: 120,
      away: true, sayExtra: narrow() ? 22 : 46 });
    if (TF.mode === 'desk') { if (el.stage.style.height) el.stage.style.height = ''; H = el.stage.clientHeight; }
    else { H = up ? TF.playH : Math.max(120, TF.restH - sayOver()); if (el.stage.style.height !== H + 'px') el.stage.style.height = H + 'px'; }
    awayFor(TF.mode === 'away' && up);
    el.root.classList.toggle('is-dealt', TF.mode !== 'desk' && !!(P.dealing || (GAME && !GAME.over)));
    /* (a screen too short for both at rest: the amount begins wholly under the bar, never its label at the bar's edge) */
    var fm = TF.under && !up ? (TF.underBy + 8) + 'px' : '';
    if (el.form.style.marginTop !== fm) el.form.style.marginTop = fm;
    T.fit(W, H);
    paintTags(); placeRest(); placeLines();
  }
  function boot() {
    ['root:hmRoot', 'main:hmMain', 'stage:hmStage', 'live:hmLive', 'amt:hmAmt', 'amount:hmAmount', 'most:hmMost', 'chips:hmChips', 'line:hmLine', 'wallet:hmWallet', 'list:hmList', 'liveDot:hmLiveDot', 'liveWord:hmLiveWord',
      'gameLink:hmGameLink', 'fair:hmFair', 'fair2:hmFair2', 'say:hmSay', 'share:hmShare', 'keys:hmKeys', 'go:hmGo', 'go2:hmGo2', 'clock:hmClock', 'clockBar:hmClockBar', 'clockWord:hmClockWord',
      'seatD:hmSeatD', 'seatP:hmSeatP', 'rest:hmRest', 'form:hmForm', 'cta:hmCta', 'cap:hmCap', 'owe:hmOwe']
      .forEach(function (p) { var kv = p.split(':'); el[kv[0]] = document.getElementById(kv[1]); });
    P.tableKey = btn('gm-inkey', 'What a win pays', function () { openPays(); });
    var a = lsGet(LS.amt), q = null;
    setAmount(a && Number(a) > 0 ? a : '5');
    /* the demo's switch ?demo=1&royal=1 deals hands the table's limit cuts: at a $100 ante, as the owner's own example */
    try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
    if (q && q.get('demo') === '1' && q.get('royal') === '1') setAmount('100');
    GS = GSM.create({
      game: 'holdem', prefix: 'hm', name: 'Hold’em', page: 'holdem.html', unit: 'hand', units: 'hands', choice: 'call',
      /* games3: the capped contract (config.json contracts.holdem2) first, the first contract (contracts.holdem) else; the
         messages the capped table's own (with the limit in the bet) once the server says the table has a limit */
      addrKeys: ['holdem4', 'holdem3', 'holdem2', 'holdem'], msgGame: function () { return cappedWin() ? 'holdem4' : wholeBank() ? 'holdem3' : capNow() != null ? 'holdem2' : 'holdem'; },
      amount: function () { return P.usd * 3; }, limit: limitProblem, onFrame: onFrame, onChange: paintAll, onStart: function () { Owed.restore(); paintAll(); paintList(); }, openFair: function () { openFair(''); }, onResize: fitTable,
      onAccount: function () { history = []; Owed.restore(); paintList(); },
      needWords: function (amount, need, holds) { return 'A hand needs ' + usdShort(need) + ' in your wallet: the ' + usdShort(amount) + ' ante and a ' + usdShort(2 * amount) + ' call. ' + holds + '.'; },
      heldWords: 'A hand holds its ante and its call (three antes) while it is dealt; a fold gives the call back.'
    });
    T = new CARDS.Table(el.stage, place, { size: cardSize });
    T.shoeY = function (g) { return rows(g).d; };          /* (the shoe level with the dealer's cards) */
    wire();
    fitTable();
    paintAll(); paintList();
    try { document.fonts.ready.then(fitTable); } catch (e) { /* fine */ }
    GS.boot();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
