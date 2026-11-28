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

  function from6(v) { return Number(v) / 1e6; }
  function cents(n) { return Math.round(n * 100) / 100; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function lower(x) {
    var n = x.name, c = x.cat, C = G.CAT;
    var a = c === C.PAIR || c === C.FLUSH || c === C.STRAIGHT || c === C.FULL || c === C.SF || c === C.ROYAL ? 'a ' : '';
    return a + n.charAt(0).toLowerCase() + n.slice(1);
  }

  /* ==== the table ==== */
  /* three rows of cards with a band between each: the dealer's hand is named in the upper band, yours in the lower */
  function rows(g) {
    var hh = g.h, gap = Math.max(36, Math.round((g.H - 3 * hh - 8) / 2));
    return { d: 4, b: 4 + hh + gap, p: 4 + 2 * (hh + gap), gap: gap };
  }
  function place(spot, i, n, g) {
    var y = rows(g), gap = spot === 'b' ? Math.round(g.w * 0.09) : Math.round(g.w * 0.14), cnt = spot === 'b' ? 5 : 2, wd = cnt * g.w + (cnt - 1) * gap, x0 = g.W / 2 - wd / 2;
    return { x: x0 + i * (g.w + gap), y: spot === 'd' ? y.d : spot === 'b' ? y.b : y.p };
  }
  function cardSize(Wd, Hd) { return Math.round(Math.max(44, Math.min(78, (Wd - 8 - 4 * Math.round(Wd * 0.018)) / 5.36, (Hd - 80) / 3 / 1.4))); }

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
    var S = GS.S, ante6 = BigInt(Math.round(P.usd * 1e6)), nonce = GS.nextNonce(), seed = GS.playerSeed(), commit = S.commit;
    if (!commit || P.dealing) return;
    var bet = { player: GS.me(), ante: ante6, commit: commit, playerSeed: seed, nonce: nonce };
    bet.sig = GS.sign('bet', bet);
    P.dealing = true; S.commit = null;
    var go = function () {
      P.dealing = false;
      GAME = { nonce: String(nonce), gameId: '', ante6: ante6, usd: P.usd, commit: commit, playerSeed: seed, phase: 'sent', cards: {}, landed: {}, queue: [], seq: [], anim: false, deadline: 0, settled: null, result: null,
        held6: 3n * ante6, paid: false, called: false, folded: false, over: false, dealerShown: false, show: '', backs: [], turn: null };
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
    var net = cents(pay - from6(g.held6));
    g.res = say(r, pay, net);
    GS.demoMove(pay);
    if (GS.S.demo && GS.demoRefill(3 * P.usd)) GS.say('Your demo wallet ran dry, so it was filled again: $100.00 of pretend money.', true, 6000);
    if (!GS.S.demo) GS.readSoon();
    if (r && g.result.payout != null && r.payout !== g.result.payout) GS.say('The server pays ' + usd(pay) + ' for that hand: Fair? shows the check.', false, 9000);
    P.last = { at: perf(), net: net, pay: pay, usd: g.usd, gameId: g.gameId, res: g.res, row: r ? r.anteRow : -1, cat: r ? r.you.cat : -1 };
    record(g, r, pay, net);
    if (r) showFive(r.outcome === 'lose' ? 'd' : 'p', true);
    slide(g, r, net);
    live(g.res.say);
    paintTags(); paintAll();
    setTimeout(function () { if (GAME === g) paintAll(); }, SAID_MS + 40);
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
    var g = GAME, ante = usdShort(g.usd), out;
    if (!r) return { say: (g.result && g.result.abandoned ? 'The clock ran out, so the hand was folded for you: ' : 'You folded: ') + 'the ' + ante + ' ante stays with the dealer, your ' + usdShort(2 * g.usd) + ' call comes back.', key: 'Folded', net: net, small: 'folded' };
    var mult = G.ANTE_TABLE[Math.max(0, r.anteRow)][1], anteWins = 'your ante wins' + (mult > 1 ? ' ' + MULT_WORD[mult] : '');
    if (r.outcome === 'noqual') out = 'Dealer needs a pair of fours or better. He has ' + lower(r.dealer) + ': ' + anteWins + ', your call comes back.';
    else if (r.outcome === 'win') out = (r.you.name === r.dealer.name ? 'You both have ' + lower(r.you) + ', and your ' + kick(r.you, r.dealer, true) + ': ' : 'Your ' + lower(r.you).replace(/^a /, '') + beat(r.you) + 'his ' + lower(r.dealer).replace(/^a /, '') + ': ') + anteWins + ' and your call wins 1 to 1.';
    else if (r.outcome === 'tie') out = 'You both have ' + lower(r.you) + ': your ante and your call come back.';
    else out = (r.you.name === r.dealer.name ? 'You both have ' + lower(r.you) + ', and his ' + kick(r.dealer, r.you, false) : 'His ' + lower(r.dealer).replace(/^a /, '') + beat(r.dealer) + 'your ' + lower(r.you).replace(/^a /, '')) + ': the ante and the call stay with the dealer.';
    return { say: out, key: net > 0 ? 'You win ' + usd(net) : net < 0 ? 'Not this time' : 'Push: your ' + usdShort(3 * g.usd) + ' is back', net: net, small: r.outcome === 'noqual' ? 'dealer did not qualify' : r.you.name };
  }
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
    history.unshift({ gameId: g.gameId, commit: g.commit, playerSeed: g.playerSeed, serverSeed: g.settled ? g.settled.serverSeed : '', ante6: g.ante6, usd: g.usd, called: g.called, cards: [0, 1, 2, 3, 4, 5, 6, 7, 8].map(function (p) { return g.cards[p]; }),
      pay: pay, net: net, res: g.res, anteRow: r ? r.anteRow : -1, isNew: true });
    if (history.length > 40) history.length = 40;
    paintList();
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
      g.result = { payout: m.payout, outcome: m.outcome, abandoned: m.abandoned };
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
      if (g && m.gameId === g.gameId) { g.settled = { payout: m.payout, serverSeed: m.serverSeed, tx: m.tx }; if (!g.result) { g.result = { payout: m.payout }; if (!g.called) g.folded = true; pump(); maybeFinish(); } }
      history.forEach(function (r) { if (r.gameId === m.gameId) { r.serverSeed = m.serverSeed; r.tx = m.tx; if (FAIR.sh && FAIR.sh.isOpen && FAIR.id === r.gameId) fillFair(); } });
      if (!GS.S.demo) GS.readSoon();
      return;
    }
    if (m.t === 'game') resume(m);
  }
  /* a page loaded again while a hand of this wallet is open (live): the table as the server has it */
  function resume(m) {
    if (GAME || m.result || !m.gameId) return;
    var g = GAME = { nonce: '', gameId: m.gameId, ante6: m.stake || 0n, usd: from6(m.stake || 0n), commit: '', playerSeed: '', phase: 'deal', cards: {}, landed: {}, queue: [], seq: [], anim: false, deadline: 0, settled: null, result: null,
      held6: m.held != null ? m.held : 3n * (m.stake || 0n), paid: true, called: false, folded: false, over: false, dealerShown: false, show: '', backs: [], turn: null };
    m.cards.forEach(function (c) { if (c.i >= 0 && c.i <= 8) g.cards[c.i] = Number(c.card); });
    m.actions.forEach(function (a) { var k = G.kindName('holdem', a.kind); if (k === 'call') g.called = true; if (k === 'fold') g.folded = true; });
    if (m.turn) { var t = G.COMMON.read('holdem', Object.assign({ t: 'turn', game: 'holdem' }, m.turn)); if (t) { g.turn = t; g.deadline = t.deadline; } }
    GS.say('Your hand is still open: here it is.', true, 6000);
    pump(); paintAll();
  }  /* the game server's reasons (GAMES_SPEC_ADDENDA.md H), in the page's words */
  function refusedWords(why, most) {
    var w = String(why || '').toLowerCase();
    if (w === 'stake under the minimum') return 'That is under the least an ante may be. Nothing was taken.';
    if (w === 'stake over the maximum') return 'That is over the most an ante may be right now. Nothing was taken.';
    if (w === 'stake over the largest win') return 'An ante may be ' + (most != null ? usd(from6(most)) : 'smaller') + ' at most: a royal flush that beats the dealer pays 102 antes. Nothing was taken.';
    if (w.indexOf('unknown commit') === 0 || w === 'commit already used') return 'That deal crossed another message on its way. Nothing was taken: press again.';
    if (w === 'you already have a game open') return 'A hand of yours is still open. It finishes by itself; press again in a moment.';
    if (w === 'wrong step' || w === 'not allowed now' || w === 'no such game' || w === 'not your turn') return 'That could not be taken just now. Press again.';
    if (w === 'too late') return 'Too late: the clock had run out, so the hand was folded.';
    if (w === 'no session key' || w === 'session expired' || w === 'signature does not match your session key') return 'This device\'s set-up has ended. Set up to play again. Nothing was taken.';
    if (w === 'session budget used up') return 'This device has staked all it was set up for. Set up to play again. Nothing was taken.';
    if (w === 'not enough usdc') return 'Your wallet does not hold enough USDC for the ante and the call. Nothing was taken.';
    if (w === 'usdc approval too low') return 'The game may no longer take that much USDC from your wallet. Set up to play again. Nothing was taken.';
    if (w === 'the house cannot cover this game now: try a smaller stake') return 'The house cannot cover that hand right now: try a smaller ante. Nothing was taken.';
    if (w === 'the game is paused') return 'The table is paused for a moment. Nothing was taken.';
    return 'The game server did not take that. Nothing left your wallet.';
  }

  /* ==== what may be dealt: a hand needs the ante and a call of twice it in the wallet ==== */
  function problem() {
    var pr = GS.problem(P.usd, 3 * P.usd), st = GS.S.status, most = st && st.maxAnte != null ? from6(st.maxAnte) : null;
    if (pr) return pr;
    if (most != null && P.usd > most + 1e-9) return { key: 'The most is ' + usd(most), why: 'An ante may be ' + usd(most) + ' at most: a royal flush that beats the dealer pays 102 antes, and one game may win ' + usdShort(GS.S.maxWin) + '.', field: true };
    return null;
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
    return { label: (g && g.over ? 'Deal again ' : 'Deal ') + usdShort(P.usd), act: 'deal' };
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
    var S = GS.S, s = S.say, g = GAME, text = '', cls = '', share = false, clock = false;
    if (s) { text = s.text; cls = s.ok ? 'is-ok' : 'is-bad'; }
    else if (g && g.over && g.res) { text = g.res.say; cls = g.res.net > 0 ? 'is-won' : 'is-ok'; share = !!(P.last && P.last.net > 0 && P.last.row >= 0 && P.last.row <= 4); }
    else if (g && g.phase === 'choice' && g.deadline && g.deadline - GS.serverNow() < CLOCK_SHOW) clock = true;
    else if (g && (g.phase === 'choice' || (g.phase === 'acting' && g.pend))) { var you = G.best(myCards().concat(boardCards())); text = 'You have ' + lower(you) + '.'; cls = 'is-ok'; }
    else if (g && g.called) { text = 'The turn, the river, then the dealer\'s cards.'; cls = 'is-ok'; }
    else if (P.why) { text = P.why; cls = 'is-bad'; }
    else if ((text = GS.setupWords())) cls = 'is-ok';
    else if (S.notice) { text = S.notice; cls = 'is-ok'; }
    show(el.clock, clock); show(el.say, !clock);
    if (clock) paintClock();
    el.say.textContent = '';
    add(el.say, text);
    el.say.className = 'sm-say gm-say ' + cls;
    show(el.share, share && !!window.ConfettiShare);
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
  /* the quick antes: the round ones under the largest ante (the game's own limit, ADDENDA E), and that largest one */
  function chips() {
    var st = GS.S.status, most = st && st.maxAnte != null ? Math.floor(from6(st.maxAnte) * 100) / 100 : 200, list = [1, 2, 5, 10, 25, 50, 100, 200].filter(function (v) { return v <= most + 1e-9; }).slice(0, 7), sig;
    if (most < 200 && list.indexOf(most) < 0) list.push(most);
    sig = list.join(',');
    if (sig === P.chipSig) return;
    P.chipSig = sig; el.chips.textContent = '';
    list.forEach(function (v, i) { var b = btn(null, usdShort(v)); b.setAttribute('data-usd', String(v)); b.setAttribute('aria-pressed', 'false'); if (i === list.length - 1 && most < 200) b.setAttribute('aria-label', 'The most an ante may be: ' + usd(v)); el.chips.appendChild(b); });
  }
  function paintForm() {
    var S = GS.S, playing = !!(GAME && !GAME.over), pr = problem();
    el.root.classList.toggle('is-playing', playing);
    chips();
    Array.prototype.forEach.call(el.chips.children, function (b) { var v = Number(b.getAttribute('data-usd')); b.setAttribute('aria-pressed', Math.abs(v - P.usd) < 0.005 ? 'true' : 'false'); b.disabled = playing || (S.maxBet != null && v > S.maxBet + 1e-9) || (S.bal != null && 3 * v > S.bal + 1e-9); });
    el.amount.disabled = playing;
    el.amt.classList.toggle('is-bad', !!(pr && pr.field && !pr.quiet && P.touched && !playing));      /* (not while a game is in play: the box is shut then) */
    el.line.textContent = '';
    var a = P.usd > 0 ? P.usd : 10;
    add(el.line, ['The call is ', h('b', null, usdShort(2 * a)), ': a hand needs ', h('b', null, usdShort(3 * a)), ' in all. ', P.tableKey]);
    GS.walletLine(el.wallet, pr && pr.funds && P.touched ? 'A ' + usdShort(P.usd) + ' ante needs ' + usdShort(3 * P.usd) + '.' : '', GAME && GAME.paid && !GAME.over ? from6(GAME.held6) : 0);
  }
  function paintList() {
    var f = el.list;
    show(el.liveDot, GS.S.booted); el.liveDot.classList.toggle('is-demo', GS.S.demo); el.liveDot.classList.toggle('is-off', GS.S.netDown);
    txt(el.liveWord, GS.S.netDown ? 'Reconnecting' : GS.S.demo ? 'Demo' : 'Live');
    f.textContent = '';
    if (!history.length) { add(f, h('div', 'gm-list-say', 'Your hands show here, each with its check.')); return; }
    history.slice(0, 12).forEach(function (r) {
      var n = btn('gm-row' + (r.isNew ? ' is-new' : ''), [h('span', 'gm-row-t', [h('b', null, 'You · ante ' + usd(r.usd)), h('i', null, r.res.small.charAt(0).toUpperCase() + r.res.small.slice(1))]),
        h('span', 'gm-row-r', [h('b', r.net > 0 ? 'sm-up' : 'sm-mute', r.net > 0 ? '+' + usd(r.net) : r.net < 0 ? 'Lost ' + usd(-r.net) : 'Push'), h('i', null, 'hand ' + r.gameId)]), h('span', 'gm-row-go', '›')], function () { openFair(r.gameId); });
      n.setAttribute('aria-label', 'Hand ' + r.gameId + '. Check it');
      r.isNew = false;
      add(f, n);
    });
  }
  function live(s) { txt(el.live, s); }
  function paintAll() { if (!GS.S.booted) { paintKey(); return; } GS.paintTop(); GS.paintMode(); paintForm(); paintKey(); paintSay(); placeSpots(); GS.gameLink(el.gameLink); more(); }
  function more() { var m = el.main; el.root.classList.toggle('is-more', m.scrollHeight - m.clientHeight - m.scrollTop > 6); }

  /* ==== What a win pays: the ante table, the row that just paid marked ==== */
  var PAYS = { sh: null };
  function openPays() {
    var sh = PAYS.sh || (PAYS.sh = GS.sheet('Pays')), row = P.last && P.last.net > 0 ? P.last.row : -1;
    txt(sh.title, 'What a win pays'); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', 'When your hand beats a dealer who qualifies, or the dealer does not qualify, your ante wins by your hand:'));
    var tb = h('table', 'gm-tbl'); add(tb, h('tr', null, [h('th', null, 'Your hand'), h('th', 'n', 'The ante wins')]));
    G.ANTE_TABLE.forEach(function (r, i) { add(tb, h('tr', i === row ? 'is-paid' : null, [h('td', null, r[2] + (i === row ? ' · this hand' : '')), h('td', 'n', MULT_WORD[r[1]])])); });
    add(sh.body, tb);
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
      var seen = r.cards, same = seen.every(function (c, p) { return c == null || c === nine[p]; }), payOk = from6(rp.result.payout) === r.pay, all = commitOk && same && payOk;
      var box = h('div', 'gm-fairbox');
      add(box, h('div', 'gm-fairrow', [h('span', null, 'Hand ' + r.gameId + ' · ante ' + usd(r.usd)), h('div', 'gm-fairbig', [h('b', null, r.net > 0 ? '+' + usd(r.net) : r.net < 0 ? '−' + usd(-r.net) : 'Push'), h('span', all ? 'is-yes' : 'is-no', all ? '✓ shuffled again, the same' : '✗ not the same')])]));
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The commit, shown before you bet'), h('code', null, r.commit), h('i', commitOk ? 'is-yes' : 'is-no', commitOk ? '✓ It is the fingerprint (keccak256) of the server\'s number below.' : '✗ It is not the fingerprint of the server\'s number.')]));
      add(box, h('div', 'gm-fairrow', [h('span', null, 'Your browser\'s number'), h('code', null, r.playerSeed)]));
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The server\'s number'), h('code', null, r.serverSeed)]));
      var cmp = h('dl', 'gm-cmp', [h('dt', null, 'Yours'), h('dd', null, cardsText(nine.slice(0, 2))), h('dt', null, 'The dealer\'s'), h('dd', null, cardsText(nine.slice(2, 4))), h('dt', null, 'The board'), h('dd', null, cardsText(nine.slice(4, 9))),
        h('dt', null, 'You saw'), h('dd', null, cardsText(seen.slice(0, 2)) + ' | ' + cardsText(seen.slice(2, 4)) + ' | ' + cardsText(seen.slice(4, 9))),
        h('dt', null, ''), h('dd', same && payOk ? 'is-yes' : 'is-no', same ? (payOk ? '✓ the same cards, and the same ' + usd(r.pay) + ' paid' : '✗ the same cards, but the sum pays ' + usd(from6(rp.result.payout))) : '✗ not the same cards')]);
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The shuffle'), h('i', null, 'Draw k is keccak256(the server\'s number, yours, the hand\'s number ' + r.gameId + ', k). The deck is shuffled card by card (Fisher-Yates), one draw for each of its 51 swaps; then yours are its first two, the dealer\'s the next two, then the flop, the turn and the river.' + (r.called ? '' : ' You folded: the rest of the deal is here all the same.')), cmp]));
      add(sh.body, box);
      var nav = h('div', 'gm-fairnav'), older = btn(null, '‹ Older hand', function () { FAIR.id = done[i + 1].gameId; fillFair(); sh.body.scrollTop = 0; }), newer = btn(null, 'Newer hand ›', function () { FAIR.id = done[i - 1].gameId; fillFair(); sh.body.scrollTop = 0; });
      older.disabled = !done[i + 1]; newer.disabled = i <= 0;
      add(nav, [older, newer]); add(sh.body, nav);
    }
    add(sh.body, h('div', 'gm-rules', [h('h3', null, 'The rules, as the contract has them'), h('ul', null, [
      h('li', null, 'You against the dealer, one deck. You put up the ante and see your two cards and the flop. Then you fold (the ante stays) or call: a second stake of twice the ante.'),
      h('li', null, 'The turn and the river are dealt and the dealer\'s cards shown. Each side plays its best five of seven.'),
      h('li', null, 'The dealer qualifies with a pair of fours or better. If he does not, the ante wins by the ante table and the call comes back. If he does and you win, the ante wins by the table and the call 1 to 1. A tie gives both back; his win takes both.'),
      h('li', null, 'The ante table: royal flush 100 to 1, straight flush 20 to 1, four of a kind 10 to 1, full house 3 to 1, flush 2 to 1, anything else 1 to 1. No side bets.'),
      h('li', null, 'What these rules give the house, played well: ' + EDGE.holdem + '.')
    ])]));
    add(sh.body, h('p', 'sm-fine gm-limit', 'The honest limit: nobody can change a hand\'s cards after you bet, and anyone can check every hand. The game server knows the cards before they are shown, as a dealer\'s deck does; the dealer makes no decisions at all, so that knowledge decides nothing.'));
    var links = h('p', 'sm-fine gm-how-links');
    if (GS.isLive() && U.isAddr(GS.S.addr)) { var a = h('a', null, 'The contract'); a.href = GS.S.cfg.explorerUrl + '/address/' + GS.S.addr; a.target = '_blank'; a.rel = 'noopener'; add(links, a); }
    var v = h('a', null, 'Test the sums'); v.href = 'games_vectors.html'; v.target = '_blank'; v.rel = 'noopener'; add(links, v);
    add(sh.body, links);
  }
  var EDGE = { holdem: '2.16% of the ante' };      /* the kit's REPORT.md: 2,000,000 simulated hands and 20,000 through the contract, best fold-or-call play */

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
  /* the empty table: faint spots where the cards go */
  function placeSpots() {
    if (!T) return;
    var g = T.geom, empty = !T.cards.length;
    [['d', el.spotD, 2], ['b', el.spotB, 5], ['p', el.spotP, 2]].forEach(function (s) {
      var a = place(s[0], 0, s[2], g), z = place(s[0], s[2] - 1, s[2], g);
      s[1].style.transform = 'translate(' + Math.round(a.x) + 'px,' + Math.round(a.y) + 'px)'; s[1].style.width = Math.round(z.x - a.x + g.w) + 'px';
      s[1].hidden = !empty;
    });
    /* the board's turn and river still to come: their places stay drawn until the cards land in them */
    if (!P.tspots) { P.tspots = [0, 1].map(function () { var i = h('i', 'gm-spot'); i.setAttribute('aria-hidden', 'true'); el.stage.insertBefore(i, el.stage.firstChild); return i; }); }
    [7, 8].forEach(function (pos, k) {
      var sp = P.tspots[k], wait = !!GAME && !GAME.folded && !GAME.over && T.spotCards('b').length >= 3 && !(GAME.cards[pos] != null && GAME.landed[GAME.cards[pos]]);
      sp.hidden = !wait;
      if (wait) { var at = place('b', 3 + k, 5, g); sp.style.transform = 'translate(' + Math.round(at.x) + 'px,' + Math.round(at.y) + 'px)'; sp.style.width = g.w + 'px'; }
    });
    var y = rows(g);
    el.seatD.style.transform = 'translate(2px,' + Math.max(0, y.d - 2) + 'px)';
    el.seatP.style.transform = 'translate(2px,' + Math.round(y.p + g.h - 14) + 'px)';
  }
  function wire() {
    el.amount.addEventListener('input', function () { setAmount(el.amount.value, true); paintAll(); });
    el.amount.addEventListener('blur', function () { P.touched = true; paintAll(); });
    el.amount.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); el.amount.blur(); } });
    el.amount.addEventListener('focus', function () { setTimeout(function () { try { el.amount.select(); } catch (e) { /* fine */ } }, 0); });
    el.amt.addEventListener('click', function (ev) { if (ev.target !== el.amount) el.amount.focus(); });
    el.chips.addEventListener('click', function (ev) { var b = ev.target.closest('button[data-usd]'); if (!b || b.disabled || (GAME && !GAME.over)) return; P.touched = true; setAmount(b.getAttribute('data-usd')); paintAll(); });
    el.go.addEventListener('click', function () { press(1); });
    el.go2.addEventListener('click', function () { press(2); });
    el.stage.addEventListener('click', function (ev) {
      var t = ev.target.closest('.gm-tag.is-key'); if (!t || !GAME || !GAME.over) return;
      showFive(t === tags.nd ? 'd' : 'p'); paintTags();
    });
    el.share.addEventListener('click', shareWin);
    el.fair.addEventListener('click', function () { openFair(''); });
    el.fair2.addEventListener('click', function () { openFair(''); });
    el.main.addEventListener('scroll', more, { passive: true });
    window.addEventListener('resize', function () { fitTable(); more(); });
    if (window.ResizeObserver) new ResizeObserver(fitTable).observe(el.stage);
    setInterval(tick, 250);
  }
  function fitTable() { if (!T) return; T.fit(); paintTags(); placeSpots(); }
  function boot() {
    ['root:hmRoot', 'main:hmMain', 'stage:hmStage', 'live:hmLive', 'amt:hmAmt', 'amount:hmAmount', 'chips:hmChips', 'line:hmLine', 'wallet:hmWallet', 'list:hmList', 'liveDot:hmLiveDot', 'liveWord:hmLiveWord',
      'gameLink:hmGameLink', 'fair:hmFair', 'fair2:hmFair2', 'say:hmSay', 'share:hmShare', 'keys:hmKeys', 'go:hmGo', 'go2:hmGo2', 'clock:hmClock', 'clockBar:hmClockBar', 'clockWord:hmClockWord',
      'spotD:hmSpotD', 'spotB:hmSpotB', 'spotP:hmSpotP', 'seatD:hmSeatD', 'seatP:hmSeatP']
      .forEach(function (p) { var kv = p.split(':'); el[kv[0]] = document.getElementById(kv[1]); });
    P.tableKey = btn('gm-inkey', 'What a win pays', function () { openPays(); });
    var a = lsGet(LS.amt);
    setAmount(a && Number(a) > 0 ? a : '5');
    GS = GSM.create({
      game: 'holdem', prefix: 'hm', name: 'Hold’em', page: 'holdem.html', unit: 'hand', units: 'hands', choice: 'call',
      amount: function () { return P.usd * 3; }, onFrame: onFrame, onChange: paintAll, onStart: function () { paintAll(); paintList(); }, openFair: function () { openFair(''); }, onResize: fitTable,
      onAccount: function () { history = []; paintList(); },
      needWords: function (amount, need, holds) { return 'A hand needs ' + usdShort(need) + ' in your wallet: the ' + usdShort(amount) + ' ante and a ' + usdShort(2 * amount) + ' call. ' + holds + '.'; },
      heldWords: 'A hand holds its ante and its call (three antes) while it is dealt; a fold gives the call back.'
    });
    T = new CARDS.Table(el.stage, place, { size: cardSize });
    wire();
    fitTable();
    paintAll(); paintList();
    try { document.fonts.ready.then(fitTable); } catch (e) { /* fine */ }
    GS.boot();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
