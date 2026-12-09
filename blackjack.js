/* confetti_ — blackjack.js
   The blackjack page (blackjack.html, blackjack.css, games.css, cards.js): the dealer's hand above, yours below, on the
   page's paper. One key under the thumb: Deal; then Hit and Stand side by side, with Double and Split as a smaller row
   when the rules allow them; then the result, said on the key; then Deal again, in the same place.

   The game is the game server's (GAMES_SPEC 3): every card is a draw of the two seeds, dealt in a fixed order (yours, the
   dealer's up card, yours; then the cards your decisions ask for, first hand to the end; then the dealer's). The page
   keeps the cards it is sent and works out from them, with gamesmath.js's BJGame, what a hand totals and what it may do
   next: it decides nothing. Every decision is a message the session key signs: no wallet window between Deal and the
   result. The decision clock is the server's (90 seconds); it shows only in its last 20, with what happens at zero.

   The socket is gamesession.js's (live: the game server; demo: gamesdemo.js). Everything above it is the same code. */
(function () {
  'use strict';

  var G = window.ConfettiGamesMath, GSM = window.ConfettiGameSession, U = GSM.util, W = G.WIRE.blackjack, CARDS = window.ConfettiCards;
  var h = U.h, add = U.add, btn = U.btn, txt = U.txt, show = U.show, usd = U.usd, usdShort = U.usdShort, perf = U.perf, lsGet = U.lsGet, lsSet = U.lsSet, reduced = U.reduced;
  var LS = { amt: 'confetti.blackjack.amount' };
  var SAID_MS = 2000, CLOCK_SHOW = 20000, BEAT = 680;
  var WAIT = {};

  var el = {}, GS = null, T = null;
  var P = { text: '10', usd: 10, touched: false, last: null, why: '' };
  var GAME = null, history = [], tags = {}, money = [], CLK = { t: 0 };

  function from6(v) { return Number(v) / 1e6; }
  function cents(n) { return Math.round(n * 100) / 100; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* ==== the table: where each card lies ====
     One block, centred in the table's height (games2: no empty band between the hands): the dealer's hand; a band where
     the result is said; the row where a split's two totals sit; your hand; your stakes. The cards are as big as the table
     lets them be (a split's two hands side by side set the most), so the block fills it. */
  function split() { return !!(GAME && GAME.split); }
  /* the band between the hands holds only the result (the rules printed in it while a hand is dealt, as a table has them);
     the row for a split's two totals opens only when a split happens: the dealer stays where he is, your hands step down */
  function bands(Hd) { var s = Hd < 330; return { top: 8, band: Hd >= 520 ? 64 : s ? 38 : 46, tags: s ? 28 : 32, stakes: s ? 36 : 42 }; }
  function Y(g) {
    var b = bands(g.H), block = b.top + 2 * g.h + b.band + b.tags + b.stakes, y0 = Math.max(0, Math.round((g.H - block) / 2)), d = y0 + b.top, p = d + g.h + b.band + (split() ? b.tags : 0);
    return { d: d, p: p, mid: d + g.h + b.band / 2, tags: p - b.tags + 1, stakes: p + g.h + 12, band: b.band };
  }
  function handBox(spot, n, g) {
    var w = g.w, step = Math.round(w * 0.42), cx, maxW, y, yy = Y(g);
    if (spot === 'd') { y = yy.d; cx = g.W / 2; maxW = g.W - 2 * Math.round(w * 0.86); }
    else { y = yy.p; cx = split() ? (spot === 'p0' ? g.W * 0.27 : g.W * 0.73) : g.W / 2; maxW = split() ? g.W * 0.45 : g.W - 24; }
    var width = w + Math.max(0, n - 1) * step;
    if (width > maxW && n > 1) { step = (maxW - w) / (n - 1); width = maxW; }
    return { x: cx - width / 2, y: y, w: width, step: step, cx: cx };
  }
  function place(spot, i, n, g, c) {
    var b = handBox(spot, n, g), p = { x: b.x + i * b.step, y: b.y + (spot === 'd' ? 0 : i * 1.5) };
    if (c && c.side) p.x += (g.h - g.w) / 2;          /* a doubled card lies across the hand, its edge where a card's would be */
    return p;
  }
  /* a card as big as the table lets it be: by its height (the block above), by its width (a split's two hands side by side,
     each up to 45% of the table; the dealer's hand clear of the shoe), 124 px at most */
  function cardSize(Wd, Hd) {
    var b = bands(Hd), byH = (Hd - b.top - b.band - b.tags - b.stakes) / 2 / 1.4;
    return Math.round(Math.max(44, Math.min(124, Wd * 0.25, byH)));
  }

  /* ---- the tags on the table: a hand's total beside it, the stakes under yours ---- */
  function tag(key, cls) {
    var t = tags[key];
    if (!t) { t = tags[key] = h('div', 'gm-tag'); t.setAttribute('aria-hidden', 'true'); el.stage.appendChild(t); }
    if (cls != null) t.className = 'gm-tag ' + cls;
    return t;
  }
  function dropTag(key) { var t = tags[key]; if (t) { t.remove(); delete tags[key]; } }
  function moveTag(t, x, y, anim) {
    var to = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
    if (anim && t._at && t._at !== to && !reduced()) t.animate([{ transform: t._at }, { transform: to }], { duration: 260, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)' });
    t.style.transform = to; t._at = to; t.style.setProperty('--tag-at', to);
  }
  function totalWord(cards, isSplit) {
    if (!cards.length) return '';
    var t = G.bjTotal(cards);
    if (cards.length === 2 && t.total === 21 && !isSplit) return 'Blackjack';
    if (t.total > 21) return 'Bust ' + t.total;
    if (t.soft && t.total < 21) return 'Soft ' + t.total;
    return String(t.total);
  }
  /* every tag to where its hand is now */
  function paintTags(anim) {
    var g = T.geom, spots = ['d', 'p0', 'p1'];
    spots.forEach(function (sp) {
      /* the total counts the cards that have landed (a card in the air is not in it yet); the tag sits by the whole hand */
      var all = T.spotCards(sp), cs = all.filter(function (c) { return c.landed !== false; }), key = 't' + sp;
      if (!GAME || !cs.length || (sp === 'p1' && !split())) { dropTag(key); return; }
      var cards = cs.map(function (c) { return c.card; }), word = totalWord(cards, split() && sp !== 'd'), b = handBox(sp, all.length, g);
      var inPlay = GAME.phase === 'player' && split() && ((sp === 'p0' && GAME.cur === 0) || (sp === 'p1' && GAME.cur === 1));
      var t = tag(key, (word === 'Blackjack' ? 'is-win' : /^Bust/.test(word) ? 'is-bust' : inPlay ? 'is-ink' : ''));
      if (t.textContent !== word) { t.textContent = word; if (anim && !reduced()) t.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 160 }); }
      var tw = t.offsetWidth || 40, x, y;
      /* beside the hand, never in the band between the hands (the result is said there): the right side, else the left;
         when even the left is a little short, the tag rests on the first card's bare left strip (its corner stays clear) */
      var side = function (blockR) {
        x = b.x + b.w + 10; y = b.y + g.h / 2 - 13;
        if (x + tw > blockR) { x = b.x - tw - 10; if (x < 2) x = x > -Math.round(b.step * 0.8) ? 2 : null; }
      };
      if (sp === 'd') {
        var shoeL = g.W - Math.round(g.w * 0.74) - 14;
        side(shoeL);
        if (x == null) { x = b.x + b.w / 2 - tw / 2; y = Math.max(0, b.y - 30); }      /* (seven cards and more: over the hand) */
      }
      else if (split()) { x = b.cx - tw / 2; y = Y(g).tags; }
      else { side(g.W - 2); if (x == null) { x = 2; y = b.y + 6; } }
      moveTag(t, x, y, anim);
    });
    paintStakes(anim);
    /* two hands: the one in play stands off the paper as well as its tag being inked */
    T.raise(GAME && split() && GAME.phase === 'player' ? T.spotCards(GAME.cur === 1 ? 'p1' : 'p0') : null);
  }
  function stakeOf(i) { return GAME ? GAME.usd * (GAME.doubled && GAME.doubled[i] ? 2 : 1) : 0; }
  function paintStakes(anim) {
    var g = T.geom;
    ['p0', 'p1'].forEach(function (sp, i) {
      var key = 's' + sp;
      if (!GAME || GAME.over || (sp === 'p1' && !split())) { if (!(GAME && GAME.over)) dropTag(key); return; }
      var t = tag(key, 'is-money' + (tags[key] ? '' : ' is-new')), b = handBox(sp, Math.max(1, T.spotCards(sp).length), g);
      t.textContent = usdShort(stakeOf(i));
      var tw = t.offsetWidth || 44;
      moveTag(t, b.cx - tw / 2, Y(g).stakes, anim);
    });
  }
  /* the band between the hands: the result, said in the page's own type, once a hand ends (the rules are printed in the
     table's drawing at rest) */
  function paintMid() {
    var m = el.mid, g = T.geom, yy = Y(g), roomy = yy.band >= 56, k;
    m.style.transform = 'translateY(' + Math.round(yy.mid) + 'px) translateY(-50%)';
    if (GAME && GAME.over && GAME.res) {
      var r = GAME.res;
      k = 'r:' + r.big + ':' + roomy;
      if (m._k === k) return;
      m._k = k; m.className = 'bj-mid is-res ' + (r.net > 0 ? 'is-won' : r.net < 0 ? 'is-lost' : 'is-even') + (roomy ? '' : ' is-tight');
      m.textContent = '';
      add(m, [h('b', null, r.big), r.small && roomy ? h('i', null, r.small) : null]);      /* (a narrow band: the word alone; the line over the keys says the rest) */
    } else if (GAME || P.dealing) {
      if (m._k === 'p') return;
      m._k = 'p'; m.className = 'bj-mid is-print'; m.textContent = '';
      add(m, h('i', null, 'Blackjack pays 3 to 2 · dealer stands on 17'));
    } else if (m._k !== '') { m._k = ''; m.className = 'bj-mid'; m.textContent = ''; }
  }

  /* ==== a game ==== */
  function deal() {
    var S = GS.S, stake6 = BigInt(Math.round(P.usd * 1e6)), nonce = GS.nextNonce(), seed = GS.playerSeed(), commit = S.commit;
    if (!commit || P.dealing) return;
    var bet = { player: GS.me(), stake: stake6, commit: commit, playerSeed: seed, nonce: nonce }, cv = cover(P.usd);
    bet.sig = GS.sign('bet', bet);
    P.dealing = true; S.commit = null;
    GS.showTable();
    var go = function () {
      P.dealing = false;
      GAME = { nonce: String(nonce), gameId: '', stake6: stake6, usd: P.usd, commit: commit, playerSeed: seed, phase: 'sent', cards: {}, queue: [], kinds: [], pend: '', turn: null, lastTurn: null, deadline: 0,
        units: 1, held6: stake6, paid: false, result: null, settled: null, split: false, doubled: [false, false], cur: 0, over: false, landedAt: 0, cover: cv };
      if (!GS.send(W.bet(bet))) { GAME = null; GS.say('The connection dropped. Nothing was dealt.', false, 5000); paintAll(); return; }
      paintAll(); paintTags(false);
    };
    P.last = null; GS.say('');
    if (T.cards.length) { clearTable(); T.sweep().then(go); } else go();
    paintAll();
  }
  function clearTable() { money.forEach(function (n) { n.remove(); }); money = []; Object.keys(tags).forEach(dropTag); GAME = null; paintMid(); }
  /* the cards as they come: one at a time, a dealer's pace (a beat for each of the dealer's own) */
  function pump() {
    var g = GAME;
    if (!g || g.anim || !g.queue.length) return;
    var d = g.queue.shift(), now = perf(), gap = 0;
    if (d.i <= 2) gap = d.i === 0 ? 60 : 110;
    else if (d.to === 'd') gap = BEAT;
    else gap = 40;
    var since = now - g.landedAt;
    g.anim = true;
    wait(Math.max(0, gap - since)).then(function () {
      if (GAME !== g) return;
      if (g.pendSplit && d.to !== 'd') { g.pendSplit = false; var second = T.spotCards('p0')[1]; g.split = true; if (second) T.move(second, 'p1', 0); paintTags(true); }
      if (d.to === 'd' && d.i > 2 && !g.dealerStarted) { g.dealerStarted = g.dealerTurn = true; paintKey(); paintSay(); }
      var sideways = d.to !== 'd' && g.pendDouble;
      if (sideways) g.pendDouble = false;
      return T.deal(d.card, d.to || 'p0', true, sideways ? 470 : 430, { side: sideways }).then(function () {
        g.cards[d.i] = d.card; g.landedAt = perf(); g.anim = false;
        sync(); paintTags(true); paintAll();
        live(G.cardName(d.card) + (d.to === 'd' ? ' for the dealer' : ' for you') + '.');
        pump();
      });
    });
  }
  /* the game as the cards on the table and the decisions sent make it (gamesmath.js BJGame, the contract's replay) */
  function engine() {
    var g = GAME, e = new G.BJGame(g.stake6, function (i) { if (g.cards[i] == null) throw WAIT; return g.cards[i]; }, g.units);
    try {
      e.start(); g.kinds.forEach(function (k) { if (!e.playerDone()) e.act(k); });
      if (g.result && g.result.abandoned) e.standTheRest();       /* the clock ran out: every hand still to play stood */
      return e;
    } catch (x) { if (x === WAIT) return null; throw x; }
  }
  function sync() {
    var g = GAME; if (!g || g.over) return;
    var e = null;
    try { e = engine(); } catch (x) { e = null; }
    g.eng = e;
    if (e) { g.cur = e.cur; g.doubled = e.hands.map(function (hd) { return hd.doubled; }); }
    var idle = !g.queue.length && !g.anim, any = Object.keys(g.cards).length > 0;
    if (g.result && idle && ((e && e.phase === 'done') || !any)) { finish(); return; }
    /* a result whose last cards have not come yet (a frame lost on a reconnect): a moment for them, then it is said as it stands */
    if (g.result && idle && !g.lateT) g.lateT = setTimeout(function () { g.lateT = 0; if (GAME === g && !g.over && !g.queue.length && !g.anim) finish(); }, 1200);
    if (g.turn && g.turn.step === g.kinds.length && idle && !g.pend && e) { g.phase = 'player'; g.wait = ''; return; }      /* (every card of the hand on the table first: the keys never come before what they act on) */
    g.phase = g.pend ? 'acting' : g.dealerTurn ? 'dealer' : g.gameId ? 'deal' : 'sent';
  }
  function act(kind) {
    var g = GAME, e = g && g.eng;
    if (!g || g.phase !== 'player' || !e || !e.rules()[kind]) return;
    if (g.turn.can.indexOf(kind) < 0) { GS.say(heldWords(kind), false, 8000); paintSay(); return; }
    var step = g.turn.step, a = { player: GS.me(), gameId: g.gameId, step: step, kind: kind };
    a.sig = GS.sign('act', { gameId: g.gameId, step: step, kind: G.KINDS.blackjack[kind] });
    if (!GS.send(W.act(a))) { GS.say('The connection dropped before that could be sent. Press again.', false, 5000); paintAll(); return; }
    g.kinds.push(kind); g.pend = kind; g.wait = kind; g.phase = 'acting'; g.lastTurn = g.turn; g.turn = null; g.deadline = 0;
    if (kind === 'split') g.pendSplit = true;
    if (kind === 'double') g.pendDouble = true;
    try { if (navigator.vibrate && !reduced()) navigator.vibrate(8); } catch (x) { /* no buzz here */ }
    paintAll();
  }
  /* a double or a split the rules allow but the stakes held at the deal do not (ADDENDA F): said with what held fewer,
     the wallet or the table (what each covered when the hand was dealt) */
  function heldWords(kind) {
    var g = GAME, held = usdShort(cents(from6(g.held6))), byTable = g.cover && g.cover.by === 'table' && g.units <= g.cover.u;
    return (kind === 'double' ? 'Doubling' : 'Splitting') + ' needs one more ' + usdShort(g.usd) + ', held at the deal. ' + (g.units <= 1 ? 'This hand holds ' + held + ': ' + (byTable ? 'all the table covered then.' : 'all your wallet covered then.') : 'It has used all ' + held + ' it holds.');
  }
  /* the hand is over and every card is on the table: the result, said; the money moves */
  function finish() {
    var g = GAME;
    if (!g || g.over) return;
    var e = g.eng, s = e && e.phase === 'done' ? e.settle() : null, pay = from6(g.result.payout), held = from6(g.held6), net = cents(pay - held);
    g.over = true; g.phase = 'over';
    g.res = words(e, s, net);
    GS.demoMove(pay);
    if (GS.S.demo && GS.demoRefill(P.usd)) GS.say(GS.refillWords(), true, 6000);
    if (s && g.result.payout != null && s.payout !== g.result.payout) GS.say('The server pays ' + usd(pay) + ' for that hand: Fair? shows the check.', false, 9000);
    P.last = { at: perf(), net: net, pay: pay, bj: s && s.results[0] === 'blackjack', gameId: g.gameId, res: g.res, usd: g.usd };
    record(g, s, pay, held);
    slideMoney(g, s);
    /* a win: the win's confetti (confetti-fx.js), sized by what came back over what was risked (a blackjack pays 2.5x) */
    if (net > 0 && window.ConfettiFX) window.ConfettiFX.win({ net: net, stake: cents(from6(g.stake6) * (s && s.used || 1)), at: el.stage });
    live(g.res.say);
    paintAll();
    setTimeout(function () { if (GAME === g) paintAll(); }, SAID_MS + 40);
    clearTimeout(P.collectT);
    P.collectT = setTimeout(function () { if (GAME === g && TF.mode === 'away') collect(); }, HOLD_MS);
  }
  /* the result in plain words: the big word in the middle of the table, the line over the key */
  function words(e, s, net) {
    var d = s ? s.dealerTotal : 0, dBJ = s && s.dealerBJ, res = s ? s.results : [], first = usdShort(GAME.usd), risk = s ? usdShort(cents(from6(GAME.stake6) * (s.used || 1))) : first;
    var you = e ? e.hands.map(function (hd) { return G.bjTotal(hd.cards).total; }) : [];
    var big = net > 0 ? '+' + usd(net) : net < 0 ? (res.length && res.every(function (r) { return r === 'bust'; }) ? 'Bust' : 'Dealer wins') : 'Push', small = '', say;
    if (res[0] === 'blackjack') { big = 'Blackjack'; small = '+' + usd(net); say = 'Blackjack pays 3 to 2: you win ' + usd(net) + '.'; }
    else if (dBJ && res[0] === 'push') { big = 'Push'; small = 'both have blackjack'; say = 'You both have blackjack. Push: your ' + first + ' is back.'; }
    else if (dBJ) { big = 'Dealer blackjack'; small = (s.used > 1 ? 'only your first ' + first + ' is lost' : ''); say = 'The dealer has blackjack. ' + (s.used > 1 ? 'Only your first ' + first + ' is lost: what you doubled or split comes back.' : 'Your ' + first + ' stays with the dealer.'); }
    else if (res.length === 1) {
      var t = you[0];
      if (res[0] === 'bust') { big = 'Bust'; small = t + ': over 21'; say = 'Bust with ' + t + ': the ' + risk + ' stays with the dealer.'; }
      else if (res[0] === 'win') { small = d > 21 ? 'the dealer busts' : t + ' beats ' + d; say = d > 21 ? 'The dealer busts with ' + d + '. You win ' + usd(net) + '.' : 'Your ' + t + ' beats the dealer\'s ' + d + '. You win ' + usd(net) + '.'; }
      else if (res[0] === 'push') { small = t + ' and ' + d; say = 'Push: your ' + risk + ' is back.'; }
      else { small = d + ' beats ' + t; say = 'The dealer\'s ' + d + ' beats your ' + t + '.'; }
    } else if (res.length) {
      var parts = res.map(function (r, i) { return 'Hand ' + (i + 1) + (r === 'win' ? ' wins' : r === 'push' ? ' pushes' : r === 'bust' ? ' busts' : ' loses'); });
      say = parts.join('. ') + '. ' + (net > 0 ? 'You win ' + usd(net) + '.' : net < 0 ? usd(-net) + ' stays with the dealer.' : 'Even: your stakes are back.');
      small = d > 21 ? 'the dealer busts' : 'dealer ' + d;
    } else say = net > 0 ? 'You win ' + usd(net) + '.' : net < 0 ? usd(-net) + ' stays with the dealer.' : 'Even: your stakes are back.';
    if (GAME.result && GAME.result.abandoned) say = 'The clock ran out, so the rest stood for you. ' + say;
    var line = res[0] === 'blackjack' ? 'Blackjack: you won ' + usd(net) + '.' : net > 0 ? 'You won ' + usd(net) + '.' : net < 0 ? 'The dealer took ' + usd(-net) + '.' : 'Push: your ' + risk + ' came back.';
    return { big: big, small: small, say: say, line: line, net: net, key: res[0] === 'blackjack' ? 'Blackjack: +' + usd(net) : net > 0 ? 'You win ' + usd(net) : net < 0 ? 'Not this time' : 'Push: your ' + risk + ' is back' };
  }
  /* the stakes go where the result sends them: to the player (down) with the win beside them, or to the dealer (up) */
  function slideMoney(g, s) {
    var geo = T.geom;
    ['p0', 'p1'].forEach(function (sp, i) {
      var st = tags['s' + sp]; if (!st) return;
      var r = s ? s.results[i] : '', x0 = st._at, toYou = r === 'push' || (r === 'dealer blackjack' && (i > 0 || (g.doubled && g.doubled[0])));
      if (reduced()) { st.style.opacity = '0'; return; }
      if (r === 'win' || r === 'blackjack') {
        var won = r === 'blackjack' ? g.stake6 * 3n / 2n : g.stake6 * (g.doubled[i] ? 2n : 1n);
        var win = h('div', 'gm-tag is-money is-win', '+' + usdShort(cents(from6(won)))), b = handBox(sp, T.spotCards(sp).length, geo);
        el.stage.appendChild(win); money.push(win);
        var ww = win.offsetWidth, sw = st.offsetWidth, y = Y(geo).stakes, xs = b.cx - (sw + ww + 6) / 2;
        win.animate([{ transform: 'translate(' + Math.round(geo.W / 2 - ww / 2) + 'px,' + Math.round(Y(geo).d + geo.h * 0.6) + 'px)', opacity: 0 }, { transform: 'translate(' + Math.round(xs + sw + 6) + 'px,' + y + 'px)', opacity: 1 }],
          { duration: 420, delay: 120, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)', fill: 'forwards' });
        st.animate([{ transform: x0 }, { transform: 'translate(' + Math.round(xs) + 'px,' + y + 'px)' }], { duration: 300, delay: 120, easing: 'ease-out', fill: 'forwards' });
        setTimeout(function () {
          [st, win].forEach(function (n) { n.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 46px' }], { duration: 420, easing: 'cubic-bezier(0.5, 0, 0.75, 0.4)', fill: 'forwards' }); });
        }, 1250);
      } else if (toYou) {
        st.animate([{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 46px' }], { duration: 480, delay: 700, easing: 'cubic-bezier(0.5, 0, 0.75, 0.4)', fill: 'forwards' });
      } else {
        st.animate([{ opacity: 1, translate: '0 0' }, { opacity: 1, translate: '0 -40px', offset: 0.5 }, { opacity: 0, translate: '0 ' + Math.round(-(Y(geo).p - Y(geo).d)) + 'px' }], { duration: 760, delay: 500, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' });
      }
    });
  }
  function record(g, s, pay, held) {
    history.unshift({ gameId: g.gameId, commit: g.commit, playerSeed: g.playerSeed, serverSeed: g.settled ? g.settled.serverSeed : '', stake6: g.stake6, usd: g.usd, units: g.units, held: held, kinds: g.kinds.slice(),
      cards: Object.keys(g.cards).map(Number).sort(function (a, b) { return a - b; }).map(function (i) { return g.cards[i]; }), pay: pay, net: g.res.net, res: g.res, results: s ? s.results : [], isNew: true });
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
      g.gameId = m.gameId; g.phase = 'deal'; g.units = m.units || 1; g.held6 = m.held != null ? m.held : g.stake6 * BigInt(g.units);
      if (!g.paid) { g.paid = true; GS.demoMove(-from6(g.held6)); GS.spent(from6(g.held6)); }
      paintAll();
      var early = g.early || []; g.early = null;
      early.forEach(function (x) { var id = x[0].gameId || String(x[1] && x[1].gameId); if (GAME === g && id === g.gameId) onFrame(x[0], x[1]); });
      return;
    }
    if (m.t === 'draw') {
      var d = W.draw(raw);
      if (!g || !g.gameId || d.gameId !== g.gameId || !(d.card >= 0 && d.card < 52)) return;
      g.pend = '';
      /* (the dealer's turn is said when his first card leaves the shoe (pump), after yours has landed: in the order seen) */
      g.queue.push(d); pump(); paintKey(); paintSay();
      return;
    }
    if (m.t === 'turn') {
      if (!g || m.gameId !== g.gameId) return;
      g.turn = { step: m.step, hand: m.hand, can: m.can, deadline: m.deadline }; g.deadline = m.deadline; g.pend = '';      /* (g.wait stays until the card has landed and the keys are live again: they never fold to one in between) */
      sync(); paintTags(true); paintAll();
      return;
    }
    if (m.t === 'result') {
      if (!g || m.gameId !== g.gameId) return;
      g.result = { payout: m.payout, outcome: m.outcome, abandoned: m.abandoned }; g.pend = ''; g.turn = null;
      sync(); paintAll();
      return;
    }
    if (m.t === 'refused') {
      if (!g) return;
      if (!g.gameId && (!m.nonce || m.nonce === g.nonce)) { GAME = null; if (!GS.S.demo) GS.readSoon(); GS.say(refusedWords(m.why), false, 9000); paintAll(); paintMid(); paintTags(false); return; }
      if (m.gameId === g.gameId && (g.pend || g.wait)) { g.kinds.pop(); g.pend = ''; g.wait = ''; g.pendSplit = false; g.pendDouble = false; g.turn = g.lastTurn; sync(); GS.say(refusedWords(m.why), false, 8000); paintAll(); }
      return;
    }
    if (m.t === 'settled') {
      if (g && m.gameId === g.gameId) { g.settled = { payout: m.payout, serverSeed: m.serverSeed, tx: m.tx }; if (!g.result) { g.result = { payout: m.payout }; sync(); } }
      history.forEach(function (r) { if (r.gameId === m.gameId) { r.serverSeed = m.serverSeed; r.tx = m.tx; if (FAIR.sh && FAIR.sh.isOpen && FAIR.id === r.gameId) fillFair(); } });
      if (!GS.S.demo) GS.readSoon();
      return;
    }
    if (m.t === 'game') resume(m);
  }
  /* a page loaded again while a hand of this wallet is open (live): the table as the server has it, laid at once */
  function resume(m) {
    if (GAME || m.result || !m.gameId) return;
    var g = GAME = { nonce: '', gameId: m.gameId, stake6: m.stake || 0n, usd: from6(m.stake || 0n), commit: '', playerSeed: '', phase: 'deal', cards: {}, queue: [], kinds: [], pend: '', turn: null, lastTurn: null, deadline: 0,
      units: m.units || 1, held6: m.held != null ? m.held : m.stake || 0n, paid: true, result: null, settled: null, split: false, doubled: [false, false], cur: 0, over: false, landedAt: 0 };
    m.actions.forEach(function (a) { var k = G.kindName('blackjack', a.kind); if (k) g.kinds.push(k); });
    g.split = g.kinds.indexOf('split') >= 0;
    m.cards.forEach(function (c) { g.queue.push(W.draw({ gameId: m.gameId, i: c.i, card: c.card, to: c.to, hand: c.hand })); });
    if (m.turn) { var t = G.COMMON.read('blackjack', Object.assign({ t: 'turn', game: 'blackjack' }, m.turn)); if (t) { g.turn = { step: t.step, hand: t.hand, can: t.can, deadline: t.deadline }; g.deadline = t.deadline; } }
    GS.say('Your hand is still open: here it is.', true, 6000);
    pump(); paintAll();
  }
  /* the game server's reasons (GAMES_SPEC_ADDENDA.md H), in the page's words */
  function refusedWords(why) {
    var w = String(why || '').toLowerCase();
    var L = limits(1);
    if (w === 'stake under the minimum') return 'That is under the least a hand may be. Nothing was taken.';
    if (w === 'stake over the maximum') return (L && L.why === 'bet' ? limitWords(L) : 'That is over the most a hand may be right now.') + ' Nothing was taken.';
    if (w === 'stake over the largest win') return (L ? limitWords(L) : 'That hand could win more than one hand may.') + ' Nothing was taken.';
    if (w === 'the house cannot cover this game now: try a smaller stake') return (L && L.why !== 'bet' ? limitWords(L) : 'The house cannot cover that hand right now: try a smaller amount.') + ' Nothing was taken.';
    if (w.indexOf('unknown commit') === 0 || w === 'commit already used') return 'That deal crossed another message on its way. Nothing was taken: press again.';
    if (w === 'you already have a game open') return 'A hand of yours is still open. It finishes by itself; press again in a moment.';
    if (w === 'wrong step' || w === 'not allowed now' || w === 'no such game' || w === 'not your turn') return 'That decision could not be taken just now. Press again.';
    if (w === 'too late') return 'Too late: the clock had run out for that decision.';
    if (w === 'no session key' || w === 'session expired' || w === 'signature does not match your session key') return 'This device\'s set-up has ended. Set up to play again. Nothing was taken.';
    if (w === 'session budget used up') return 'This device has staked all it was set up for. Set up to play again. Nothing was taken.';
    if (w === 'not enough usdc') return 'Your wallet does not hold enough USDC for that hand. Nothing was taken.';
    if (w === 'usdc approval too low') return 'The game may no longer take that much USDC from your wallet. Set up to play again. Nothing was taken.';
    if (w === 'the game is paused') return 'This table is closed for now. Nothing was taken.';
    return 'The game server did not take that. Nothing left your wallet.';
  }

  /* ==== what may be dealt, and why not ==== */
  /* the most a hand may be right now with u stakes held (1: the hand alone; 4: a split and two doubles covered), and what
     sets it: the server's largest that fits now (gamesmath.js readFit), else the sum from maxBet and maxWin. null: the
     table's cover of u stakes is not known (a server that sends the hand's limit alone) */
  function limits(u) {
    var S = GS.S, f = S.fit, fit6 = null;
    var maxBet6 = S.maxBet != null ? BigInt(Math.round(S.maxBet * 1e6)) : null, maxWin6 = S.maxWin != null ? BigInt(Math.round(S.maxWin * 1e6)) : null;
    if (f && f.units && f.units[u - 1] != null) fit6 = f.units[u - 1];
    else if (f && f.one != null && u === 1) fit6 = f.one;
    else if (!f || u === 1) fit6 = G.fitFor('blackjack', maxBet6, maxWin6, null, 0, 0, u);
    if (fit6 == null) return null;
    var win6 = maxWin6 != null ? G.profitBound6('blackjack', maxWin6, 0, 0, u) : null;
    return { most: U.floorCents(from6(fit6)), why: G.limitWhy(fit6, BigInt(Math.round(S.minBet * 1e6)), maxBet6, win6) };
  }
  /* (short: they are said over the key, where two lines is the most) */
  function limitWords(L) {
    var S = GS.S;
    /* (two lines over the key at most, on a 390 phone too) */
    if (L.why === 'none') return 'Right now the house cannot cover even a ' + usdShort(S.minBet) + ' hand.';
    if (L.why === 'bet') return 'A hand may be ' + usd(L.most) + ' at most.';
    if (L.why === 'win') return 'A hand may be ' + usd(L.most) + ' at most: one hand may win ' + usdShort(S.maxWin) + '.';
    return 'Right now the house covers a hand of ' + usd(L.most) + ' at most.';
  }
  /* how many stakes a hand of s would hold (the contract's own count at the open: what the wallet covers up to four,
     fewer while the table cannot cover them), and which of the two stops it */
  function cover(s) {
    var w = s > 0 ? Math.min(4, Math.floor((GS.room() + 1e-9) / s)) : 0, t = 4, u, L;
    for (u = 4; u >= 1; u--) { L = limits(u); if (!L || L.most + 1e-9 >= s) { t = u; break; } if (u === 1) t = 0; }
    return { u: Math.max(0, Math.min(w, t)), by: w < 4 && w <= t ? 'wallet' : t < 4 ? 'table' : '' };
  }
  var COVERS = ['', 'the hand, not a double or a split', 'a double or a split, not both', 'a split and one double'];
  function problem() { return GS.problem(P.usd, 0); }
  function limitProblem(amount) {
    var L = limits(1);
    if (!L) return null;
    if (L.why === 'none') return { key: 'The table is full now', why: limitWords(L), table: true };
    if (amount > L.most + 1e-9) return { key: 'The most is ' + usd(L.most), why: limitWords(L), field: true };
    return null;
  }
  function chipWhy(v) {
    var L = limits(1), left = GS.S.bal;
    if (L && (L.why === 'none' || v > L.most + 1e-9)) return limitWords(L);
    if (left != null && v > left + 1e-9) return (GS.isDemoMoney() ? 'Your demo wallet holds ' : (GS.S.walletName || 'Your wallet') + ' holds ') + usd(left) + ': not enough for a ' + usdShort(v) + ' hand.';
    return '';
  }

  /* ==== painting ==== */
  function keyState() {
    var S = GS.S, g = GAME, gt, pr;
    if (!S.booted) return { label: 'One moment…', busy: true };
    if (S.busy) return { label: S.busy, busy: true };
    if (P.dealing) return { label: 'Dealing…', busy: true };
    if (g && !g.over) {
      if (g.phase === 'player') return { two: true };
      /* the player's turn goes on until the next turn, the dealer's or the result: the two keys stay where they are */
      if (g.wait && !g.dealerTurn) return { two: true, pending: g.wait };
      if ((g.dealerTurn && (g.kinds.length || g.dealerStarted)) || g.phase === 'done') return { label: 'The dealer plays…', busy: true };
      return { label: g.pend === 'double' ? 'Doubling…' : g.pend === 'split' ? 'Splitting…' : 'Dealing…', busy: true };
    }
    if (g && g.over && perf() - P.last.at < SAID_MS) return { label: g.res.key, said: g.res.net > 0 ? 'won' : g.res.net < 0 ? 'lost' : 'even' };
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
      txt(b, k.pending === 'hit' ? 'Hit…' : 'Hit'); txt(b2, k.pending === 'stand' ? 'Stand…' : 'Stand');
      b.className = 'sm-btn gm-go is-primary' + (k.pending === 'hit' ? ' is-busy' : ''); b2.className = 'sm-btn gm-go is-primary' + (k.pending === 'stand' ? ' is-busy' : '');
      b.disabled = !!k.pending && k.pending !== 'hit'; b2.disabled = !!k.pending && k.pending !== 'stand';
      b.removeAttribute('aria-busy');
    } else {
      txt(b, k.label);
      b.className = 'sm-btn gm-go ' + (k.said ? 'is-primary is-said is-' + k.said : 'is-primary') + (k.busy ? ' is-busy' : '') + (k.label.length > 22 ? ' is-long' : '');
      b.disabled = !!k.dis;
      if (k.busy) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
    }
    /* Double and Split: a smaller row over the keys, only while the rules allow them; quiet (and saying why on a press)
       when the stakes held at the deal do not cover them: the server's turn says what is held (turn.can) */
    var e = g && g.eng, rl = g && g.phase === 'player' && e && g.turn ? e.rules() : null, can = g && g.turn ? g.turn.can : [];
    var showRow = !!(rl && (rl.double || rl.split)), dOk = !!(rl && rl.double && can.indexOf('double') >= 0), sOk = !!(rl && rl.split && can.indexOf('split') >= 0);
    show(el.keys2, showRow);
    if (showRow) {
      txt(el.dbl, 'Double · +' + usdShort(g.usd)); txt(el.spl, 'Split · +' + usdShort(g.usd));
      el.dbl.className = 'sm-btn is-ghost' + (rl.double ? '' : ' is-none') + (rl.double && !dOk ? ' is-quiet' : '');
      el.spl.className = 'sm-btn is-ghost' + (rl.split ? '' : ' is-none') + (rl.split && !sOk ? ' is-quiet' : '');
      el.dbl.setAttribute('aria-disabled', dOk ? 'false' : 'true'); el.spl.setAttribute('aria-disabled', sOk ? 'false' : 'true');
    }
  }
  function paintSay() {
    var S = GS.S, s = S.say, g = GAME, text = '', cls = '', share = false, clock = false, cv;
    if (s) { text = s.text; cls = s.ok ? 'is-ok' : 'is-bad'; }
    else if (g && g.over && g.res) { text = g.res.say; cls = g.res.net > 0 ? 'is-won' : 'is-ok'; share = !!(P.last && P.last.bj); }
    else if (g && g.phase === 'player' && g.deadline && g.deadline - GS.serverNow() < CLOCK_SHOW) clock = true;
    else if (g && (g.dealerTurn || g.phase === 'done')) { text = 'The dealer draws to 17.'; cls = 'is-ok'; }
    else if (g && g.phase === 'player' && split()) { text = 'Playing hand ' + (g.cur + 1) + ' of 2.'; cls = 'is-ok'; }
    else if (P.why) { text = P.why; cls = 'is-bad'; }
    else if (!g && P.last && P.last.res) { text = P.last.res.line; cls = P.last.net > 0 ? 'is-won' : 'is-ok'; share = !!P.last.bj; }      /* (the cards collected: the result in one line until the next deal) */
    else if ((text = GS.setupWords())) cls = 'is-ok';
    else if (!g && !GS.gate() && !problem() && (cv = cover(P.usd)).u === 1) { text = cv.by === 'table' ? 'Right now the table covers this hand, not a double or a split of it.' : 'You can play this hand but not double or split it: that takes ' + usdShort(2 * P.usd) + ' in all.'; cls = 'is-ok'; }
    else if (S.notice) { text = S.notice; cls = 'is-ok'; }
    show(el.clock, clock); show(el.say, !clock);
    if (clock) paintClock();
    txt(el.say, text); el.say.className = 'sm-say gm-say ' + cls;
    show(el.share, share && !!window.ConfettiShare);
  }
  function paintClock() {
    var g = GAME, left = g && g.deadline ? Math.max(0, g.deadline - GS.serverNow()) : 0;
    el.clockBar.style.transform = 'scaleX(' + Math.min(1, left / CLOCK_SHOW).toFixed(3) + ')';
    txt(el.clockWord, 'Stands for you at 0 · ' + Math.ceil(left / 1000));
  }
  function tick() {
    var g = GAME;
    var near = !!(g && g.phase === 'player' && g.deadline && g.deadline - GS.serverNow() < CLOCK_SHOW);
    if (near || P.clockShown) paintSay();
    P.clockShown = near;
  }
  function paintForm() {
    var S = GS.S, playing = !!(GAME && !GAME.over), pr = problem(), L = limits(1);
    el.root.classList.toggle('is-playing', playing);
    U.paintChips(el.chips, P.usd, playing, chipWhy);
    var most = L && L.why !== 'none' ? L.most : null;
    if (most != null && S.bal != null && S.bal < most) most = U.floorCents(Math.max(0, S.bal));
    U.paintMost(el.most, most != null && most >= S.minBet ? most : null, playing);
    el.amount.disabled = playing;
    el.amt.classList.toggle('is-bad', !!(pr && pr.field && !pr.quiet && P.touched && !playing));      /* (not while a game is in play: the box is shut then) */
    /* before the deal: what a hand of this amount may need in all, and what of it the wallet and the table cover now */
    var lt = el.line.textContent, wl = el.wallet.textContent.length;
    el.line.textContent = '';
    var a = P.usd > 0 ? P.usd : 10, c = cover(a);
    add(el.line, ['A ', h('b', null, usdShort(a)), ' hand can need ', h('b', null, usdShort(4 * a)), ' if you split and double']);
    var roomy = L && L.why === 'room' && !pr;
    /* (two lines on a 390 phone: the house's own most, when it sets the most, takes the place of the hold's words) */
    if (c.u >= 4 || !c.by || pr) { add(el.line, roomy ? ['. Right now the house covers ', h('b', null, usd(L.most)), ' a hand at most.'] : '; what it does not use comes back with the result.'); roomy = false; }
    else if (c.by === 'wallet') add(el.line, ['. ', GS.isDemoMoney() ? 'Your demo wallet' : 'Your wallet', ' covers ', h('b', null, COVERS[Math.max(1, c.u)]), '.']);
    else { add(el.line, ['. Right now the table covers ', h('b', null, COVERS[Math.max(1, c.u)]), roomy ? ', and takes ' : '.']); if (roomy) { add(el.line, [h('b', null, usd(L.most)), ' a hand at most.']); roomy = false; } }
    /* the most a hand may be, when the house's room sets it (the most itself is on the key beside the label) */
    if (roomy) add(el.line, [' Right now the house covers ', h('b', null, usd(L.most)), ' a hand at most.']);
    else if (L && L.why === 'none') add(el.line, [' Right now the house cannot cover even a ', h('b', null, usdShort(S.minBet)), ' hand.']);
    GS.walletLine(el.wallet, '', GAME && GAME.paid && !GAME.over ? from6(GAME.held6) : 0);
    if (el.line.textContent !== lt || Math.abs(el.wallet.textContent.length - wl) > 6) placeLines();      /* (a line more or less: placed again) */
  }
  /* the lines under the keys: each wholly over the bar or wholly under it (gamesession.js placeLines), where the form
     will be once the table has eased to its height */
  function placeLines() {
    var h = parseFloat(el.stage.style.height);
    U.placeLines([el.line, el.wallet], { cta: el.cta, say: el.say, scrollers: [el.main, el.stage.closest('.gm-table')], shift: h > 0 ? h - el.stage.getBoundingClientRect().height : 0 });
  }
  function paintList() {
    var f = el.list;
    show(el.liveDot, GS.S.booted); el.liveDot.classList.toggle('is-demo', GS.S.demo); el.liveDot.classList.toggle('is-off', GS.S.netDown);
    txt(el.liveWord, GS.S.netDown ? 'Reconnecting' : GS.S.demo ? 'Demo' : 'Live');
    f.textContent = '';
    if (!history.length) { add(f, h('div', 'gm-list-say', 'Your hands show here, each with its check.')); return; }
    history.slice(0, 12).forEach(function (r) {
      var sub = /^[+]/.test(r.res.small) || !r.res.small ? r.res.big : r.res.small.charAt(0).toUpperCase() + r.res.small.slice(1);
      var n = btn('gm-row' + (r.isNew ? ' is-new' : ''), [h('span', 'gm-row-t', [h('b', null, 'You · ' + usd(r.usd)), h('i', null, sub)]),
        h('span', 'gm-row-r', [h('b', r.net > 0 ? 'sm-up' : 'sm-mute', r.net > 0 ? '+' + usd(r.net) : r.net < 0 ? 'Lost ' + usd(-r.net) : 'Push'), h('i', null, 'hand ' + r.gameId)]), h('span', 'gm-row-go', '›')], function () { openFair(r.gameId); });
      n.setAttribute('aria-label', 'Hand ' + r.gameId + '. Check it');
      r.isNew = false;
      add(f, n);
    });
  }
  function live(s) { txt(el.live, s); }
  function paintAll() {
    if (!GS.S.booted) { paintKey(); return; }
    GS.paintTop(); GS.paintMode(); paintForm(); paintKey(); paintSay();
    /* the table's size follows a hand coming onto it and leaving it (and the shut amount's lines while it is dealt) */
    var st = tableUp() + ':' + !!(P.dealing || (GAME && !GAME.over));
    if (st !== P.upSt) { P.upSt = st; fitTable(); } else { paintMid(); placeRest(); }
    GS.gameLink(el.gameLink); more();
  }
  function more() { var m = el.main; el.root.classList.toggle('is-more', m.scrollHeight - m.clientHeight - m.scrollTop > 6); }

  /* ==== Fair?: the hand dealt again here, from the two seeds and your decisions ==== */
  var FAIR = { sh: null, id: '' };
  function openFair(id) {
    var sh = FAIR.sh || (FAIR.sh = GS.sheet('Fair'));
    var done = history.filter(function (r) { return !!r.serverSeed; });
    FAIR.id = id && done.some(function (r) { return r.gameId === id; }) ? id : done.length ? done[0].gameId : '';
    fillFair(); sh.open();
  }
  function cardsText(list) { return list.map(G.cardShort).join(' '); }
  function fillFair() {
    var sh = FAIR.sh, i = -1, k, r, done = history.filter(function (x) { return !!x.serverSeed; });
    for (k = 0; k < done.length; k++) if (done[k].gameId === FAIR.id) i = k;
    r = i >= 0 ? done[i] : null;
    txt(sh.title, 'Is it fair?'); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', 'Every card of a hand is fixed before you bet. Before each hand the game server picks a secret number and shows you its fingerprint (the commit). Your browser adds a secret number of its own, and the two together decide every card, one after another, in a fixed order. When the hand ends the server shows its number, and your browser deals the hand again, here:'));
    if (!r) add(sh.body, h('div', 'gm-fairbox', h('div', 'gm-fairrow', [h('span', null, 'No hand to check yet'), h('i', null, 'A hand\'s numbers are shown the moment it ends. Play one and its check shows here.')])));
    else {
      var commitOk = G.commitOf(r.serverSeed) === String(r.commit).toLowerCase(), rp = G.bjReplay(r.serverSeed, r.playerSeed, r.gameId, r.stake6, r.kinds, r.units), again = rp.events.map(function (e) { return e.card; });
      var same = cardsText(again) === cardsText(r.cards), payOk = rp.result && from6(rp.result.payout) === r.pay, all = commitOk && same && payOk;
      var box = h('div', 'gm-fairbox');
      add(box, h('div', 'gm-fairrow', [h('span', null, 'Hand ' + r.gameId + ' · ' + usd(r.usd)), h('div', 'gm-fairbig', [h('b', null, r.net > 0 ? '+' + usd(r.net) : r.net < 0 ? '−' + usd(-r.net) : 'Push'), h('span', all ? 'is-yes' : 'is-no', all ? '✓ dealt again, the same' : '✗ not the same')])]));
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The commit, shown before you bet'), h('code', null, r.commit), h('i', commitOk ? 'is-yes' : 'is-no', commitOk ? '✓ It is the fingerprint (keccak256) of the server\'s number below.' : '✗ It is not the fingerprint of the server\'s number.')]));
      add(box, h('div', 'gm-fairrow', [h('span', null, 'Your browser\'s number'), h('code', null, r.playerSeed)]));
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The server\'s number'), h('code', null, r.serverSeed)]));
      var cmp = h('dl', 'gm-cmp', [h('dt', null, 'You saw'), h('dd', null, cardsText(r.cards)), h('dt', null, 'Dealt again'), h('dd', null, cardsText(again)), h('dt', null, 'Your decisions'), h('dd', null, r.kinds.length ? r.kinds.join(', ') : 'none'),
        h('dt', null, ''), h('dd', same && payOk ? 'is-yes' : 'is-no', same ? (payOk ? '✓ the same cards, and the same ' + usd(r.pay) + ' paid' : '✗ the same cards, but the sum pays ' + usd(from6(rp.result.payout))) : '✗ not the same cards')]);
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The cards'), h('i', null, 'Card i is keccak256(the server\'s number, yours, the hand\'s number ' + r.gameId + ', i), as a number, modulo 52: every card is a fresh one from an endless shoe, so counting cards does nothing here. In order: yours, the dealer\'s, yours, then the ones your decisions asked for, then the dealer\'s.'), cmp]));
      add(sh.body, box);
      var nav = h('div', 'gm-fairnav'), older = btn(null, '‹ Older hand', function () { FAIR.id = done[i + 1].gameId; fillFair(); sh.body.scrollTop = 0; }), newer = btn(null, 'Newer hand ›', function () { FAIR.id = done[i - 1].gameId; fillFair(); sh.body.scrollTop = 0; });
      older.disabled = !done[i + 1]; newer.disabled = i <= 0;
      add(nav, [older, newer]); add(sh.body, nav);
    }
    var rules = h('div', 'gm-rules');
    add(rules, [h('h3', null, 'The rules, as the contract has them'), h('ul', null, [
      h('li', null, 'One hand against the dealer. Blackjack pays 3 to 2. A tie gives the stake back.'),
      h('li', null, 'The dealer draws to 17 and stands on every 17, soft 17 too. He takes his second card only after you finish: against his blackjack you lose your first stake only, and what you doubled or split comes back.'),
      h('li', null, 'Double on any first two cards, after a split too. Split once, any pair of the same rank; a split ace gets one card. A 21 after a split is 21, not a blackjack.'),
      h('li', null, 'No insurance, no surrender, no side bets.'),
      h('li', null, 'What these rules give the house, played well: ' + EDGE.blackjack + '.')
    ])]);
    add(sh.body, rules);
    add(sh.body, chart());
    add(sh.body, h('p', 'sm-fine gm-limit', 'The honest limit: nobody can change a hand\'s cards after you bet, and anyone can check every hand. The game server knows the cards before they are shown, as a dealer\'s shoe does; the dealer\'s play follows the fixed rules above, so that knowledge decides nothing.'));
    var links = h('p', 'sm-fine gm-how-links');
    if (GS.isLive() && U.isAddr(GS.S.addr)) { var a = h('a', null, 'The contract'); a.href = GS.S.cfg.explorerUrl + '/address/' + GS.S.addr; a.target = '_blank'; a.rel = 'noopener'; add(links, a); }
    var v = h('a', null, 'Test the sums'); v.href = 'games_vectors.html'; v.target = '_blank'; v.rel = 'noopener'; add(links, v);
    add(sh.body, links);
  }
  /* the house edge of these rules and the best play for every hand: the kit's own exact count (ops/games/
     blackjack_basic.json, copied beside this page as it is), read when the sheet first opens. Until it is read, the kit's REPORT.md
     figure (the same 0.57%). */
  var EDGE = { blackjack: '0.57% of the first stake' }, CHART = null, UPS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'A'];
  function loadChart() {
    if (loadChart.p) return loadChart.p;
    return (loadChart.p = fetch('blackjack_basic.json?v=games1', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('chart'); return r.json(); }).then(function (c) {
      CHART = c;
      if (c.houseEdge && c.houseEdge.percent > 0) EDGE.blackjack = c.houseEdge.percent.toFixed(2) + '% of the first stake';
      if (FAIR.sh && FAIR.sh.isOpen) fillFair();
    }, function () { loadChart.p = null; }));
  }
  function chart() {
    var box = h('div', 'gm-rules bj-chart');
    add(box, [h('h3', null, 'The best play for every hand'), h('p', 'sm-fine', 'Your hand down the side, the dealer\'s card along the top. H hit, S stand, D double (hit when you cannot), Ds double (stand when you cannot), P split. Worked out exactly for these rules.')]);
    if (!CHART) { add(box, h('p', 'sm-fine', 'One moment…')); loadChart(); return box; }
    var C = CHART;
    function rows(sec) {
      var keys = Object.keys(C[sec]), out = [], k, line, prev = null;
      for (k = 0; k < keys.length; k++) {
        line = UPS.map(function (u) { return C[sec][keys[k]][u]; }).join(',');
        if (sec === 'soft' && keys[k] === '21') continue;
        if (sec === 'hard' && prev && prev.line === line && (Number(keys[k]) <= 8 || Number(keys[k]) >= 17)) { prev.to = keys[k]; continue; }
        prev = { from: keys[k], to: keys[k], line: line, codes: UPS.map(function (u) { return C[sec][keys[k]][u]; }) };
        out.push(prev);
      }
      return out.map(function (r) {
        var name = sec === 'pairs' ? r.from + ',' + r.from : sec === 'soft' ? 'A,' + (Number(r.from) - 11) : r.from === r.to ? r.from : Number(r.from) <= 8 ? r.to + ' or less' : r.from + ' or more';
        return { name: name, codes: r.codes };
      });
    }
    [['Hard', 'hard'], ['Soft', 'soft'], ['Pairs', 'pairs']].forEach(function (sec) {
      var tb = h('table', 'gm-tbl bj-tbl'), head = h('tr', null, [h('th', null, sec[0])].concat(UPS.map(function (u) { return h('th', 'n', u); })));
      add(tb, head);
      rows(sec[1]).forEach(function (r) { add(tb, h('tr', null, [h('td', null, r.name)].concat(r.codes.map(function (a) { return h('td', 'n bj-' + a.charAt(0), a); })))); });
      add(box, h('div', 'gm-scroll', tb));
    });
    return box;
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
    if (k.two) { if (!k.pending) act(which === 2 ? 'stand' : 'hit'); return; }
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
    if (!L || !L.bj || !window.ConfettiShare) return;
    window.ConfettiShare.open({ sym: 'BLACKJACK', side: 'long', sideWord: '21', lev: 2.5, margin: L.usd, pnl: L.net, account: GS.S.demo ? '' : GS.S.account,
      lines: ['Blackjack', 'Get to 21 before the dealer', 'Fully onchain on hyperliquid'] }, { key: 'blackjack:' + L.gameId + ':' + L.usd, title: 'Share your blackjack' });
  }

  function wire() {
    el.amount.addEventListener('input', function () { setAmount(el.amount.value, true); GS.say(''); paintAll(); });
    el.amount.addEventListener('blur', function () { P.touched = true; paintAll(); });
    el.amount.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); el.amount.blur(); } });
    el.amount.addEventListener('focus', function () { setTimeout(function () { try { el.amount.select(); } catch (e) { /* fine */ } }, 0); });
    el.amt.addEventListener('click', function (ev) { if (ev.target !== el.amount) el.amount.focus(); });
    /* a quick amount that fits is taken; one that does not says why, and the amount stays as it was */
    Array.prototype.forEach.call(el.chips.children, function (b) { b.addEventListener('click', function () { if (GAME && !GAME.over) return; if (b._why) { GS.say(b._why, true, 8000); paintSay(); return; } P.touched = true; setAmount(b.getAttribute('data-usd')); GS.say(''); paintAll(); }); });
    el.most.addEventListener('click', function () {
      if ((GAME && !GAME.over) || !(el.most._most > 0)) return;
      var L = limits(1);
      P.touched = true; setAmount(String(el.most._most));
      GS.say(L && L.why !== 'none' && el.most._most + 1e-9 >= L.most ? limitWords(L) : '', true, 8000);      /* (the most, and why it is the most) */
      paintAll();
    });
    el.go.addEventListener('click', function () { press(1); });
    el.go2.addEventListener('click', function () { press(2); });
    el.dbl.addEventListener('click', function () { act('double'); });
    el.spl.addEventListener('click', function () { act('split'); });
    el.share.addEventListener('click', shareWin);
    el.fair.addEventListener('click', function () { openFair(''); });
    el.fair2.addEventListener('click', function () { openFair(''); });
    el.main.addEventListener('scroll', more, { passive: true });
    window.addEventListener('resize', function () { fitTable(); more(); });
    if (window.ResizeObserver) new ResizeObserver(fitTable).observe(el.stage);
    setInterval(tick, 250);
  }
  /* ==== the table's size (games2): cards.js fitPhone decides, for this screen, whether the amount stays under the table
     or is put away while a hand is on it; on a wide screen the stage keeps its own size ==== */
  var TF = { mode: 'desk' }, HOLD_MS = 4500, FORMK = 0;
  /* a hand is on the table: from the deal until its cards are collected (the next deal, or on a short phone a few
     seconds after the result, when the amount comes back) */
  function tableUp() { return !!(P.dealing || GAME); }
  /* the amount's height to the foot of its keys, measured while it shows */
  function formK() {
    /* (with its own margin, not the one that puts it under the bar on a short screen) */
    if (el.form.offsetParent !== null) { var f = el.form.getBoundingClientRect(), k = el.chips.getBoundingClientRect(), mt = el.form.style.marginTop ? (P.mt0 || 8) : (P.mt0 = parseFloat(getComputedStyle(el.form).marginTop) || 0); if (k.height) FORMK = Math.ceil(k.bottom - f.top + mt + 4); }
    return FORMK || 200;
  }
  function minTable(w) { var hh = Math.round(w * 1.4), b = bands(400); return b.top + 2 * hh + b.band + b.tags + b.stakes; }
  /* the amount put away while a hand is on the table; once the cards are collected the table eases to its height at rest
     first, and the amount comes back whole in its place (never sliding up from under the bar) */
  function awayFor(away) {
    var on = el.root.classList.contains('is-away');
    if (away || !on || U.reduced()) { clearTimeout(P.backT); P.backT = 0; el.root.classList.toggle('is-away', away); return; }
    if (!P.backT) P.backT = setTimeout(function () { P.backT = 0; el.root.classList.remove('is-away'); fitTable(); }, 240);
  }
  function fitTable() {
    if (!T) return;
    var W = el.stage.clientWidth || T.geom.W, up = tableUp(), H;
    /* (one line of room kept under the table: a quiet Double's reason can take two lines over the keys) */
    TF = CARDS.fitPhone({ stage: el.stage, main: el.main, root: el.root, cta: el.cta, sayRow: el.say.parentNode, keys2: el.keys2, keys2H: 46, formK: formK(), minKeep: minTable(60), minRest: 100, sayExtra: 22 });
    if (TF.mode === 'desk') { if (el.stage.style.height) el.stage.style.height = ''; H = el.stage.clientHeight; }
    else { H = up ? TF.playH : TF.restH; if (el.stage.style.height !== H + 'px') el.stage.style.height = H + 'px'; }
    awayFor(TF.mode === 'away' && up);
    el.root.classList.toggle('is-dealt', TF.mode !== 'desk' && !!(P.dealing || (GAME && !GAME.over)));
    /* (a screen too short for both at rest: the amount begins wholly under the bar, never its label at the bar's edge) */
    var fm = TF.under && !up ? (TF.underBy + 8) + 'px' : '';
    if (el.form.style.marginTop !== fm) el.form.style.marginTop = fm;
    T.fit(W, H);
    paintTags(false); paintMid(); placeRest(); placeLines();
  }
  /* the table at rest (nothing dealt): the shoe, a hand face down fanned in the middle, the rules as a table prints them;
     while a hand is dealt, the seats' names */
  function placeRest() {
    var g = T.geom, empty = !T.cards.length && !GAME && !P.dealing, yy = Y(g);
    var seats = !empty || g.H >= 300;      /* (the seats' names frame the table at rest too, where it is tall enough) */
    show(el.rest, empty); show(el.seatD, seats); show(el.seatP, seats);
    if (empty) {
      /* (a very short table at rest: the fanned hand alone, as big as it fits; the rules are printed again during a hand) */
      var short = g.H < 130, w = Math.round(Math.max(30, Math.min(88, g.W * 0.19, (g.H - (short ? 18 : 64)) / 1.4 / 1.12)));
      el.rest.classList.toggle('is-short', short);
      if (w !== P.fanW) { CARDS.fan(el.fan, 5, w); P.fanW = w; }
    }
    el.seatD.style.transform = 'translate(2px,' + Math.max(0, yy.d - 2) + 'px)';
    el.seatP.style.transform = 'translate(2px,' + Math.round(yy.p + g.h - 16) + 'px)';
  }
  /* on a short phone, the hand over and looked at: the dealer collects the cards, as he would, and the amount comes back */
  function collect() {
    var g = GAME;
    if (!g || !g.over || P.dealing) return;
    clearTable();
    T.sweep().then(function () { if (!GAME) paintAll(); });
    paintAll();
  }
  function boot() {
    ['root:bjRoot', 'main:bjMain', 'stage:bjStage', 'mid:bjMid', 'live:bjLive', 'amt:bjAmt', 'amount:bjAmount', 'most:bjMost', 'chips:bjChips', 'line:bjLine', 'wallet:bjWallet', 'list:bjList', 'liveDot:bjLiveDot', 'liveWord:bjLiveWord',
      'gameLink:bjGameLink', 'fair:bjFair', 'fair2:bjFair2', 'say:bjSay', 'share:bjShare', 'keys:bjKeys', 'go:bjGo', 'go2:bjGo2', 'keys2:bjKeys2', 'dbl:bjDouble', 'spl:bjSplit', 'clock:bjClock', 'clockBar:bjClockBar',
      'clockWord:bjClockWord', 'seatD:bjSeatD', 'seatP:bjSeatP', 'rest:bjRest', 'fan:bjFan', 'form:bjForm', 'cta:bjCta']
      .forEach(function (p) { var kv = p.split(':'); el[kv[0]] = document.getElementById(kv[1]); });
    var a = lsGet(LS.amt);
    setAmount(a && Number(a) > 0 ? a : '10');
    GS = GSM.create({
      game: 'blackjack', prefix: 'bj', name: 'Blackjack', page: 'blackjack.html', unit: 'hand', units: 'hands', choice: 'decision',
      amount: function () { return P.usd; }, limit: limitProblem, onFrame: onFrame, onChange: paintAll, onStart: function () { paintAll(); paintList(); }, openFair: function () { openFair(''); }, onResize: fitTable,
      onAccount: function () { history = []; paintList(); },
      needWords: function (amount, need, holds) { return holds + '.'; },
      heldWords: 'A hand holds up to four times its stake while it is dealt, for a double or a split; what it does not use comes back with the result.'
    });
    T = new CARDS.Table(el.stage, place, { size: cardSize });
    T.shoeY = function (g) { return Y(g).d; };          /* (the shoe level with the dealer's cards) */
    loadChart();
    wire();
    fitTable();
    paintAll(); paintList();
    try { document.fonts.ready.then(fitTable); } catch (e) { /* fine */ }
    GS.boot();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
