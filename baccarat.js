/* confetti_ — baccarat.js (games4)
   The baccarat page (baccarat.html, baccarat.css, games.css, games2.css, cards.js): punto banco on the page's paper, with
   the cards blackjack and hold'em are played with. One key under the thumb: Deal.

   Three bets, each a spot a thumb cannot miss: Player (pays 1 to 1), Tie (8 to 1), Banker (0.95 to 1, said on the spot).
   A press puts the amount in the box on a spot; any mix; the layout stays for the next round.

   The round is the game's (section J.3, gamesmath2.js): four cards from an endless shoe in a fixed order, then the third
   cards a printed rule calls for. Nobody decides anything after the bet, so the page has every card the moment the chain
   has taken the bet; it then DEALS them at a dealer's pace and says, in one plain line before each third card, why it is
   drawn or not ("Player has 5: draws."), so a newcomer can follow the rule. The winner's hand lifts. A press skips to
   the result.

   The socket is gamesession.js's (live: the game server; demo: gamesdemo2.js). Everything above it is the same code. */
(function () {
  'use strict';

  var G = window.ConfettiGamesMath, M = window.ConfettiGames2, GSM = window.ConfettiGameSession, U = GSM.util, K = window.ConfettiGames2Kit, W = G.WIRE.baccarat, CARDS = window.ConfettiCards;
  var h = U.h, add = U.add, btn = U.btn, txt = U.txt, show = U.show, usd = U.usd, usdShort = U.usdShort, perf = U.perf, lsGet = U.lsGet, lsSet = U.lsSet, reduced = U.reduced;
  var from6 = K.from6, cents = K.cents;
  var LS = { amt: 'confetti.baccarat.amount', last: 'confetti.baccarat.last' };
  var UNIT = { game: 'baccarat', name: 'baccarat', unit: 'round', Unit: 'Round', units: 'rounds', fixed: 'when the round was dealt', GS: null, capped: function () { return !!(ST && ST.capped); }, cap: function () { return ST ? ST.cap : null; } };
  var SIDES = ['player', 'tie', 'banker'], NAME = { player: 'Player', banker: 'Banker', tie: 'Tie' }, PAYS = { player: '1 to 1', banker: '0.95 to 1', tie: '8 to 1' };
  var SAID_MS = 1800;

  var el = {}, GS = null, OWED = null, ST = null, T = null, A = null;
  /* the bets, in cents */
  var P = { bets: { player: 0, banker: 0, tie: 0 }, last: null, res: null, why: '', key: null, dealt: false };
  var ROUND = null, history = [], usedCommits = {}, early = {}, tags = {}, ghosts = [];

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function b6(v) { return v == null ? null : BigInt(Math.round(v * 100)) * 10000n; }
  function bets6(b) { b = b || P.bets; return { playerBet: BigInt(b.player) * 10000n, bankerBet: BigInt(b.banker) * 10000n, tieBet: BigInt(b.tie) * 10000n }; }
  function totalC(b) { b = b || P.bets; return b.player + b.banker + b.tie; }
  function count(b) { b = b || P.bets; return SIDES.filter(function (s) { return b[s] > 0; }).length; }
  function st() { return { cap: ST ? ST.cap : null, room: ST ? ST.room : null, maxBet: ST && ST.maxBet != null ? ST.maxBet : b6(GS.S.maxBet) }; }
  /* the table that takes a big bet (config contracts.baccarat2): every bet up to the round's most is taken; a win above
     what the contract pays now is paid up to it and the rest is owed by the owner, by hand */
  function bigOn() { return !!(ST && ST.big); }
  function owedAbove() { return ST && ST.owedAbove != null ? ST.owedAbove : null; }
  /* the profit above which the bets down are owed by hand on the big table (null: none of them can win that much) */
  function overOwed() { var oa = bigOn() ? owedAbove() : null; return oa != null && totalC() > 0 && M.bcProfits(bets6(P.bets)).max > oa ? oa : null; }
  function minBet() { return GS.S.minBet > 0 ? GS.S.minBet : 0.1; }
  function busy() { return !!ROUND && ROUND.phase !== 'said'; }

  /* ==== the table: where each card lies ====
     The Player's hand on the left, the Banker's on the right: two cards side by side, the third laid across under them
     (as a third card is laid at a table). The shoe stands between the hands. */
  var Y0 = 26;
  /* a card as wide as two hands and the shoe between them let it be, and as the table's height does (a hand is two cards
     and a third laid across under them: 1.96 cards' widths tall); the table then needs no more height than that */
  function cardByWidth(Wd) { return Math.max(40, Math.min(Wd >= 500 ? 116 : 92, (Wd / 2 - 12) / 2.24)); }
  function cardSize(Wd, Hd) { return Math.round(Math.max(40, Math.min(cardByWidth(Wd), (Hd - Y0 - 44) / 1.96))); }
  function needHeight(Wd) { return Math.round(Y0 + cardByWidth(Wd) * 1.96 + 46); }
  function handX(spot, g) { return g.W * (spot === 'p' ? 0.25 : 0.75); }
  function place(spot, i, n, g) {
    var w = g.w, hh = g.h, step = Math.round(w * 0.5), cx = handX(spot, g);
    if (i < 2) return { x: cx - (w + step) / 2 + i * step, y: Y0 };
    return { x: cx - w / 2, y: Y0 + hh * 0.69 + w / 2 - hh / 2 };
  }
  /* the shoe between the hands, level with them; the seats' names over the hands; the hands' places at rest */
  function layoutStage() {
    var g = T.geom, sw = Math.round(g.w * 0.74), sx = Math.round(g.W / 2 - sw / 2);
    T.shoe.style.left = sx + 'px';
    T.shoeAt = { x: g.W / 2 - g.w / 2, y: Y0 - (g.h - sw * 1.4) / 2 };
    var half = (g.w + Math.round(g.w * 0.5)) / 2;
    el.seatP.style.transform = 'translate(' + Math.round(handX('p', g) - half) + 'px,2px)';
    el.seatB.style.transform = 'translate(' + Math.round(handX('b', g) - half) + 'px,2px)';
    var empty = !T.cards.length && !ROUND;
    ghosts.forEach(function (n, k) { var p = place(k < 2 ? 'p' : 'b', k % 2, 2, g); n.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px)'; show(n, empty); });
    paintTags(false);
  }
  /* a hand's total, a tag by its name, counting the cards that have landed */
  function tag(key) { var t = tags[key]; if (!t) { t = tags[key] = h('div', 'gm-tag is-total'); t.setAttribute('aria-hidden', 'true'); el.stage.appendChild(t); } return t; }
  function paintTags(anim) {
    var g = T.geom, R = P.res && P.dealt ? P.res : null;
    ['p', 'b'].forEach(function (sp) {
      var cs = T.spotCards(sp).filter(function (c) { return c.landed !== false; }), t = tags[sp];
      if (!cs.length) { if (t) { t.remove(); delete tags[sp]; } return; }
      t = tag(sp);
      var word = String(M.bcTotal(cs.map(function (c) { return c.card; }))), won = R && R.winner === (sp === 'p' ? 'player' : 'banker');
      if (t.textContent !== word) { t.textContent = word; if (anim && !reduced()) t.animate([{ transform: t.style.transform + ' scale(1.25)' }, { transform: t.style.transform }], { duration: 180, easing: 'ease-out' }); }
      t.className = 'gm-tag is-total' + (won || !R ? ' is-ink' : ' is-quiet');
      var half = (g.w + Math.round(g.w * 0.5)) / 2, seat = sp === 'p' ? el.seatP : el.seatB, x = handX(sp, g) - half + seat.offsetWidth + 8, to = 'translate(' + Math.round(x) + 'px,-3px)';
      t.style.transform = to; t.style.setProperty('--tag-at', to);
    });
  }
  /* under the hands: the rule at rest, the one plain line while the cards come, then who won */
  function paintMid(kind, a, b) {
    var m = el.mid, k = kind + '|' + (a || '') + '|' + (b || '');
    if (m._k === k) return;
    m._k = k; m.textContent = '';
    m.className = 'bc-mid' + (kind === 'why' ? ' is-why' : kind === 'res' ? ' is-res' : '');
    if (kind === 'res') add(m, [h('b', null, a), b ? h('i', null, b) : null]);
    else if (a) add(m, String(a).split('|').map(function (s) { return h('i', null, s); }));
  }
  var REST = 'Tens and pictures count 0|7 + 8 is 15: it counts 5';

  /* ==== the bets ==== */
  /* may c cents more go on a side now: '' or the reason, in the page's words */
  function canAdd(side, c) {
    var S = GS.S, s = st(), down = totalC(), nb = { player: P.bets.player, banker: P.bets.banker, tie: P.bets.tie };
    if (c < Math.round(minBet() * 100)) return 'The least a bet may be is ' + usd(minBet()) + '.';
    if (s.maxBet != null && BigInt(down + c) * 10000n > s.maxBet) return 'A round may stake ' + usdShort(from6(s.maxBet)) + ' in all at most' + (down ? ': ' + usdShort(down / 100) + ' is down.' : '.');
    nb[side] += c;
    /* (a round is never cut: the table's limit is the most these bets may win, so a bet that would take a side's win
       over it is not put down) */
    if (!bigOn() && !M.limitFor(M.bcProfits(bets6(nb)).max, s).ok) {
      /* the most that fits on this side now, with what is down: found by halving */
      var lo = 0, hi = c;
      while (lo < hi) { var mid = Math.ceil((lo + hi) / 2); nb[side] = P.bets[side] + mid; if (M.limitFor(M.bcProfits(bets6(nb)).max, s).ok) lo = mid; else hi = mid - 1; }
      var word = side === 'tie' ? 'a tie' : NAME[side], lim = M.limitNow(s), head = 'This table pays up to ' + (lim != null ? usdShort(U.floorCents(from6(lim))) : 'its limit') + ' on one round: ';
      return lo >= Math.round(minBet() * 100) ? head + usd(lo / 100) + (P.bets[side] ? ' more' : '') + ' at most on ' + word + ' (it pays ' + PAYS[side] + ').' : head + 'nothing ' + (down ? 'more ' : '') + 'fits on ' + word + ' (it pays ' + PAYS[side] + ').';
    }
    if (S.bal != null && (down + c) / 100 > S.bal + 1e-9) return GS.holds() + ': not enough for ' + usdShort(c / 100) + ' more.';
    return '';
  }
  function press(side) {
    if (busy()) return;
    A.touched = true;
    if (!(A.usd > 0)) { GS.say('Type an amount first: a press puts it on the spot.', false, 6000); paintAll(); return; }
    var c = Math.round(A.usd * 100), why = canAdd(side, c);
    if (why) { GS.say(why, false, 7000); paintAll(); return; }
    clearResult();
    P.bets[side] += c;
    GS.say('');
    K.buzz(0);
    var k = el.on[side];
    k.classList.remove('is-bump'); void k.offsetWidth; k.classList.add('is-bump');
    paintAll();
  }
  function clearBets() { if (busy()) return; clearResult(); P.bets = { player: 0, banker: 0, tie: 0 }; GS.say(''); paintAll(); }
  function repeat() { if (busy() || !P.last) return; clearResult(); P.bets = { player: P.last.player, banker: P.last.banker, tie: P.last.tie }; GS.say(''); paintAll(); }
  function clearResult() { P.res = null; }

  /* ==== a round ==== */
  function freeCommit() { var c = GS.S.commits || [], i; for (i = 0; i < c.length; i++) if (!usedCommits[c[i]]) return c[i]; return null; }
  function deal() {
    var b = bets6(), stake6 = M.bcStake(b), nonce = GS.nextNonce(), commit = freeCommit();
    if (!commit || !(stake6 > 0n) || P.dealing) return;
    var seed = GS.playerSeed({ bets: b }), cap6 = ST && ST.cap != null ? ST.cap : 0n;
    var bet = { player: GS.me(), playerBet: b.playerBet, bankerBet: b.bankerBet, tieBet: b.tieBet, payCap: cap6, commit: commit, playerSeed: seed, nonce: nonce };
    bet.sig = GS.sign('bet', bet);
    clearResult(); GS.say(''); P.dealing = true;
    GS.showTable();
    var go = function () {
      P.dealing = false;
      ROUND = { nonce: String(nonce), gameId: '', bets: { player: P.bets.player, banker: P.bets.banker, tie: P.bets.tie }, bets6: b, stake6: stake6, usd: totalC() / 100, commit: commit, playerSeed: seed, signed6: cap6, cap6: null,
        phase: 'sent', paid: false, skip: false, wake: null, contract: GS.S.demo ? 'demo' : String(GS.S.addr || '') };
      if (!GS.send(W.bet(bet))) { ROUND = null; GS.say('The connection dropped. Nothing was bet.', false, 5000); paintAll(); return; }
      usedCommits[commit] = true;
      P.last = ROUND.bets; lsSet(LS.last, JSON.stringify(P.last)); P.dealt = false;
      paintAll(); layoutStage();
    };
    Object.keys(tags).forEach(function (k) { tags[k].remove(); delete tags[k]; });
    T.mark(null); paintMid('print', 'Player pays 1 to 1 · Banker 0.95 to 1 · Tie 8 to 1');
    if (T.cards.length) T.sweep().then(go); else go();
    paintAll();
  }
  function onOpened(m) {
    var r = ROUND;
    if (!r || r.nonce !== m.nonce) return;
    r.gameId = m.gameId; r.phase = 'open';
    if (m.payCap != null) r.cap6 = m.payCap;
    if (!r.paid) { r.paid = true; GS.demoMove(-r.usd); GS.spent(r.usd); }
    paintForm();
    if (early[m.gameId]) { var raw = early[m.gameId]; delete early[m.gameId]; onDraw(raw); }
  }
  function onDraw(raw) {
    var d = W.draw(raw), r = ROUND;
    if (r && !r.gameId && d.gameId) { early[d.gameId] = raw; return; }
    if (!r || d.gameId !== r.gameId || r.cards) return;
    if (d.player.length < 2 || d.banker.length < 2) return;
    /* the cards in the order they left the shoe; the round worked out again here from them (the rule's own steps) */
    var seq = [d.player[0], d.banker[0], d.player[1], d.banker[1]];
    if (d.player[2] != null) seq.push(d.player[2]);
    if (d.banker[2] != null) seq.push(d.banker[2]);
    r.cards = seq;
    r.r = M.bcRound(function (i) { return seq[i]; });
    var cap6 = r.cap6 != null ? r.cap6 : r.signed6 > 0n ? r.signed6 : null, rp = M.bcPayout(r.bets6, r.r.winner), c = M.capCut(rp, r.stake6, cap6);
    r.rule6 = rp; r.pay6 = c.payout; r.closed = bigOn() && !!c.cut; r.cut = bigOn() ? null : K.cutOf(c, cap6); r.capUsd = cap6 != null ? from6(cap6) : null;
    r.phase = 'deal';
    paintAll();
    play(r);
  }
  /* a pause the Skip key ends at once */
  function pause(r, ms) { if (r.skip || reduced()) return Promise.resolve(); return new Promise(function (res) { var t = setTimeout(done, ms); function done() { clearTimeout(t); r.wake = null; res(); } r.wake = done; }); }
  function skip() { var r = ROUND; if (!r || r.phase !== 'deal') return; r.skip = true; if (r.wake) r.wake(); paintKey(); }
  function landCard(r, card, spot, side) {
    return T.deal(card, spot, true, r.skip ? 150 : side ? 430 : 380, { side: !!side }).then(function () { if (ROUND === r) { paintTags(true); live(G.cardName(card) + ' for the ' + (spot === 'p' ? 'Player' : 'Banker') + '.'); } });
  }
  /* why each side draws or stands, in one plain line */
  function whyWords(s) {
    var who = s.who === 'player' ? 'Player' : 'Banker';
    if (s.natural) return s.who === 'both' ? 'Both have a natural: no more cards.' : who + ' has a natural ' + s.total + ': no more cards.';
    if (s.who === 'player' || s.third == null || s.total <= 2 || s.total === 7) return who + ' has ' + s.total + ': ' + (s.draws ? 'draws.' : 'stands.');
    return 'Banker has ' + s.total + ', and the Player’s third card counts ' + s.third + ': ' + (s.draws ? 'draws.' : 'stands.');
  }
  /* the round, dealt: two cards each in the shoe's order, the totals as they land; then each third card, its reason said
     first; then the winner */
  function play(r) {
    var R = r.r, i = 0, q = Promise.resolve();
    layoutStage();
    [['p', 0], ['b', 0], ['p', 1], ['b', 1]].forEach(function (x) {
      q = q.then(function () { return ROUND === r ? landCard(r, (x[0] === 'p' ? R.player : R.banker)[x[1]], x[0]) : null; }).then(function () { return pause(r, 50); });
    });
    q = q.then(function () { return pause(r, 420); });
    R.steps.forEach(function (s) {
      q = q.then(function () { if (ROUND !== r) return null; paintMid('why', whyWords(s)); live(whyWords(s)); return pause(r, s.natural ? 1000 : s.draws ? 820 : 720); })
        .then(function () { if (ROUND !== r || !s.draws) return null; return landCard(r, s.who === 'player' ? R.player[2] : R.banker[2], s.who === 'player' ? 'p' : 'b', true); })
        .then(function () { return pause(r, s.draws ? 320 : 0); });
      i++;
    });
    q.then(function () { if (ROUND === r) finish(r); });
  }
  /* every card is on the table: the winner's hand lifts, the result is said, the money moves */
  function finish(r) {
    if (r.phase !== 'deal') return;
    r.phase = 'said';
    var R = r.r, pay = K.floor6(r.pay6), net = cents(pay - r.usd);      /* (said to the cent below what is paid: games2.js) */
    K.payDemo(GS, r.pay6);
    if (GS.S.demo && GS.demoRefill(Math.max(r.usd, minBet()))) GS.say(GS.refillWords(), true, 6000);
    var res = words(r, pay, net); if (r.closed && !(ST && ST.capped)) { GS.S.paused = true; document.documentElement.classList.add('gm-closed'); }      /* (the house is empty: the table is closed; the next status says so too) */
    P.res = { winner: R.winner, pt: R.playerTotal, bt: R.bankerTotal, pay: pay, net: net, words: res, cut: r.cut, gameId: r.gameId, usd: r.usd, bets: r.bets, at: perf(), mult: r.usd > 0 ? from6(r.rule6) / r.usd : 0, tie: R.winner === 'tie' && r.bets.tie > 0 };
    P.dealt = true;
    T.mark(R.winner === 'tie' ? null : T.spotCards(R.winner === 'player' ? 'p' : 'b'));
    paintMid('res', R.winner === 'tie' ? 'A tie' : NAME[R.winner] + ' wins', R.winner === 'tie' ? R.playerTotal + ' all' : Math.max(R.playerTotal, R.bankerTotal) + ' to ' + Math.min(R.playerTotal, R.bankerTotal));
    record(r, pay, net, res);
    if (!GS.S.demo) GS.readSoon();
    live(res.say);
    /* every win throws the win's confetti from the table (its size by the win: games2.js); a tie that was bet on is the
       big moment: the full show, and the win on a card */
    K.confetti({ net: cents(net + (r.cut ? r.cut.owed : 0)), stake: r.usd, mult: P.res.mult, big: P.res.tie && net > 0, at: el.stage });
    if (P.res.tie && net > 0) {
      var lv = K.bigLevel(Math.max(10, P.res.mult * 2));
      K.bigCard(el.stage, '+' + usd(cents(net + (r.cut ? r.cut.owed : 0))), r.closed ? (ST && ST.capped ? 'the most a win pays now' : 'everything in the house') : 'A tie pays 8 to 1', lv, 2600);
      K.buzz(Math.max(0.3, lv));
    }
    paintTags(true); paintAll();
    setTimeout(function () { if (ROUND === r) { ROUND = null; paintAll(); } }, SAID_MS);
    setTimeout(paintAll, 3450);      /* (the spots' marks of what won and lost go: the bets stand for the next round) */
  }
  /* the result in plain words */
  function words(r, pay, net) {
    var R = r.r, tie = R.winner === 'tie', hi = Math.max(R.playerTotal, R.bankerTotal), lo = Math.min(R.playerTotal, R.bankerTotal);
    var head = tie ? 'A tie, ' + R.playerTotal + ' all. ' : NAME[R.winner] + ' wins, ' + hi + ' to ' + lo + '. ', small = tie ? 'A tie, ' + R.playerTotal + ' all' : NAME[R.winner] + ' wins ' + hi + ' to ' + lo, stake = usdShort(r.usd);
    if (r.closed) return K.owedBig(UNIT, small, r.gameId, pay, null, net);
    if (r.cut) {
      var o = K.owedWords(UNIT, small, r.gameId, r.cut, net);
      o.net = net; o.small = small; o.owed = r.cut.owed;
      return o;
    }
    var say, key, line;
    if (net > 0) { say = head + (R.winner === 'banker' && !r.bets.tie ? 'Banker pays 0.95 to 1: you win ' : tie ? 'Tie pays 8 to 1: you win ' : 'You win ') + usd(net) + '.'; key = 'You win ' + usd(net); line = head + 'You won ' + usd(net) + '.'; }
    else if (pay > 0 && net === 0) { say = head + (tie ? 'Your ' + stake + ' comes back.' : 'Even: your ' + stake + ' is back.'); key = tie ? 'A tie: ' + stake + ' back' : 'Even: ' + stake + ' back'; line = head + 'Your ' + stake + ' came back.'; }
    else if (pay > 0) { say = head + usdShort(pay) + ' comes back of your ' + stake + '.'; key = usdShort(pay) + ' back'; line = head + usdShort(pay) + ' came back of your ' + stake + '.'; }
    else { say = head + 'Not this time: your ' + stake + ' stays with the house.'; key = 'Not this time'; line = head + 'The house took ' + usd(r.usd) + '.'; }
    return { say: say, short: say, key: key, line: line, net: net, small: small };
  }
  function record(r, pay, net, res) {
    var rec = { gameId: r.gameId, nonce: r.nonce, at: Date.now(), contract: r.contract, usd: r.usd, bets: r.bets, cards: r.cards.slice(), winner: r.r.winner, pt: r.r.playerTotal, bt: r.r.bankerTotal, pay: pay, pay6: String(r.pay6), net: net,
      commit: r.commit, playerSeed: r.playerSeed, serverSeed: r.serverSeed || '', capUsd: r.capUsd, cut: r.cut, chainCut: r.chainCut || null, what: r.cut ? res.small + ' on ' + usdShort(r.usd) + ' of bets' : '',
      res: { say: res.say, short: res.short, line: res.line, key: res.key, small: res.small, net: net }, isNew: true, v: 1 };
    history.unshift(rec);
    if (history.length > 40) history.length = 40;
    if (rec.cut) OWED.keep(rec);
    paintList();
  }
  function onSettled(m) {
    if (bigOn() && (K.emptied(GS, P, UNIT, m) || K.capSaid(GS, P, UNIT, m))) paintAll();      /* (the kit's own word: the house was emptied, or a win was paid the cap) */
    var r = ROUND && ROUND.gameId === m.gameId ? ROUND : null, rec = history.filter(function (x) { return x.gameId === m.gameId && !x.kept; })[0];
    var chain = m.capped ? { owed: from6(m.capped.shortfall), paid: from6(m.capped.paidProfit), rule: from6(m.capped.ruleProfit) } : null;
    if (r) { r.serverSeed = m.serverSeed; r.chainCut = chain; r.settledPay = m.payout; }
    if (rec) { rec.serverSeed = m.serverSeed; if (chain) rec.chainCut = chain; rec.v++; OWED.update(rec); if (FAIR.sh && FAIR.sh.isOpen && FAIR.id === rec.gameId) fillFair(); paintList(); }
    var mine = r && r.pay6 != null ? r.pay6 : rec && rec.pay6 != null ? BigInt(rec.pay6) : rec ? BigInt(Math.round(rec.pay * 100)) * 10000n : null;
    if (mine != null && m.payout != null && m.payout !== mine) GS.say('The server paid ' + usd(from6(m.payout)) + ' for that round: Fair? shows the check.', false, 9000);
  }
  function onRefused(m) {
    var r = ROUND;
    if (!r || r.gameId || (m.nonce && m.nonce !== r.nonce)) return;
    ROUND = null;
    if (r.paid) GS.demoMove(r.usd);
    if (!GS.S.demo) GS.readSoon();
    GS.say(refusedWords(m.why, m), false, 9000);
    paintMid('rest', REST); layoutStage(); paintAll();
  }
  function refusedWords(why, m) {
    var w = String(why || '').toLowerCase(), s = st(), c = K.refusedCommon(UNIT, why), most = m && m.maxStake != null ? U.floorCents(from6(M.big(m.maxStake))) : null;
    if (c) return c;
    if (w === 'stake over the maximum') return 'A round may stake ' + (s.maxBet != null ? usdShort(from6(s.maxBet)) : 'less') + ' in all at most. Nothing was taken.';
    if (w.indexOf('the house cannot cover') === 0) return 'The house cannot cover those bets right now: ' + (most > 0 ? 'the same bets fit up to ' + usd(most) + ' in all' : 'make one smaller') + '. Nothing was taken.';
    return 'The game server did not take that round. Nothing left your wallet.';
  }

  /* ==== what may be dealt, and why not ==== */
  function profits() { return M.bcProfits(bets6()); }
  function problem() {
    var S = GS.S, t = totalC() / 100, s = st();
    if (S.moved) return { key: 'Reload the page', why: S.notice };
    if (S.paused) return { key: 'This table is closed for now', why: 'This table is closed for now.', closed: true };
    if (!totalC()) return { key: 'Place a bet', why: '', empty: true };
    var pr = profits();
    if (s.maxBet != null && pr.stake > s.maxBet) return { key: 'The most is ' + usdShort(from6(s.maxBet)), why: 'A round may stake ' + usdShort(from6(s.maxBet)) + ' in all at most. Clear, and bet less.' };
    if (!bigOn() && !M.limitFor(pr.max, s).ok) { var lim6 = M.limitNow(s); return { key: 'Over the table’s limit', why: 'This table pays up to ' + usdShort(U.floorCents(from6(lim6))) + ' on one round; these bets can win ' + usd(from6(pr.max)) + '. Clear, and bet less.' }; }
    if (S.bal != null && t > S.bal + 1e-9) return { key: 'Not enough USDC', why: GS.holds() + '.', funds: true };
    if (!(S.demo && !S.walk) && S.account && GS.room() + 1e-9 < t && S.bal != null && S.bal >= t) return { key: 'Set up to play', why: 'This device\'s set-up does not cover ' + usdShort(t) + ' more. One sheet sets it up again.', act: 'setup' };
    return null;
  }
  /* (the table's limit: no line of its own. A round is never cut, so the bets on the table cannot win more than the
     limit: one that would is not put down, and says why: canAdd) */
  function beside() { return !!(el.root && el.root.classList.contains('is-beside')); }
  function chipWhy(v) {
    var S = GS.S, s = st(), down = totalC() / 100;
    if (v < minBet() - 1e-9) return 'The least a bet may be is ' + usd(minBet()) + '.';
    if (s.maxBet != null && v > from6(s.maxBet) + 1e-9) return 'A round may stake ' + usdShort(from6(s.maxBet)) + ' in all at most.';
    if (S.bal != null && v > S.bal - down + 1e-9) return (down ? GS.holds() + ', and ' + usdShort(down) + ' is down' : GS.holds()) + ': not enough for ' + usdShort(v) + ' more.';
    return '';
  }

  /* ==== painting ==== */
  function keyState() {
    var S = GS.S, r = ROUND, g, pr;
    if (!S.booted) return { label: 'One moment…', busy: true };
    if (S.busy) return { label: S.busy, busy: true };
    if (P.dealing || (r && (r.phase === 'sent' || r.phase === 'open'))) return { label: 'Dealing…', busy: true };
    if (r && r.phase === 'deal') return r.skip ? { label: 'Dealing…', busy: true } : { label: 'Skip', act: 'skip', ghost: true };
    if (r && r.phase === 'said') return { label: P.res.words.key, said: P.res.net > 0 || P.res.cut ? 'won' : P.res.pay > 0 ? 'even' : 'lost' };
    if ((g = GS.gate())) return { label: g.label, act: g.act, busy: !!g.busy, why: g.why || '' };
    if (S.netDown) return { label: 'Reconnecting…', busy: true };
    if ((pr = problem())) return { label: pr.key, dis: !pr.act, act: pr.act, why: pr.why || '', empty: !!pr.empty };
    if (!freeCommit()) return { label: 'One moment…', busy: true };
    return { label: (P.dealt ? 'Deal again ' : 'Deal ') + usdShort(totalC() / 100), act: 'deal' };
  }
  function paintKey() {
    var k = keyState(), b = el.go;
    P.key = k; P.why = k.why || '';
    txt(b, k.label);
    b.className = 'sm-btn gm-go ' + (k.ghost ? 'is-ghost' : k.said ? 'is-primary is-said is-' + k.said : 'is-primary') + (k.busy ? ' is-busy' : '') + (k.label.length > 22 ? ' is-long' : '');
    b.disabled = !!k.dis;
    if (k.busy) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
  }
  function paintSay() {
    var S = GS.S, s = S.say, r = ROUND, text = '', cls = '', share = false, owe = false, clear = false, oc, R = P.res, n = count();
    if (s) { text = s.text; cls = s.ok ? 'is-ok' : 'is-bad'; }
    else if (P.dealing || (r && r.phase !== 'said')) { text = r && r.phase === 'deal' ? '' : 'No more bets: the cards are coming.'; cls = 'is-ok'; }
    else if (R && R.cut) { text = window.innerWidth < 375 ? R.words.short : R.words.say; cls = 'is-won'; owe = true; }
    else if (R && (r || perf() - R.at < 60000)) { text = R.words.say; cls = R.net > 0 ? 'is-won' : 'is-ok'; share = R.net > 0 && R.tie; }
    else if (P.why) { text = P.why; cls = 'is-bad'; }
    else if (GS.gate() && (text = GS.setupWords())) cls = 'is-ok';      /* (the key asks for the set-up: the line says what that is) */
    /* (the big table, on a phone: the bets down could win more than the contract pays now: the one plain line, over the key) */
    /* (the Clear key stays beside it: the bets down must always be takable back) */
    else if (!beside() && (oc = overOwed()) != null) { text = K.owedAboveNodes(oc, { win6: M.bcProfits(bets6(P.bets)).max }, ST && ST.capped); cls = 'is-cap'; clear = true; }
    /* (no line of the limit here: the bets on the table cannot win more than it, canAdd saw to that) */
    else if (n) {
      /* (the big table: what the bets can win is never said above what the table pays now) */
      var pr = profits(), t = totalC() / 100, one = SIDES.filter(function (x) { return P.bets[x] > 0; })[0], oa = bigOn() ? owedAbove() : null, can6 = K.capped6(pr.max, oa), now = can6 !== pr.max ? ' right now.' : '.';
      text = n === 1 ? [h('b', null, usdShort(t)), ' on ' + (one === 'tie' ? 'a tie' : NAME[one]) + ' pays ' + PAYS[one] + ': it can win ', h('b', null, usdShort(U.floorCents(from6(can6)))), now]
        : [h('b', null, usdShort(t)), ' on ' + n + ' bets. The most it can win is ', h('b', null, usdShort(U.floorCents(from6(can6)))), now];
      cls = 'is-ok'; clear = true;
    }
    else if ((text = GS.setupWords())) cls = 'is-ok';
    else if (S.notice) { text = S.notice; cls = 'is-ok'; }
    else if (S.booted && !GS.gate()) { text = A.usd > 0 ? 'Press Player, Tie or Banker to put ' + usdShort(A.usd) + ' on it.' : 'Type an amount, then press Player, Tie or Banker.'; cls = 'is-ok'; }
    el.say.textContent = '';
    add(el.say, text);
    el.say.className = 'sm-say gm-say ' + cls + (owe ? ' is-owed' : '');
    show(el.share, share && !owe && !!window.ConfettiShare);
    show(el.owe, owe);
    /* the bets cleared with one key beside the line (or the last round's put down again) */
    var rep = !n && !!P.last && totalC(P.last) > 0 && !busy() && !s && !R;
    txt(el.clear, rep ? 'Repeat' : 'Clear');
    show(el.clear, (clear && !busy()) || rep);
    K.fitCapLine(el.say, R);      /* (a capped result: two lines at most, whatever the screen and the amounts) */
  }
  function paintSpots() {
    var R = P.res && (ROUND || perf() - P.res.at < 3400) ? P.res : null, lock = busy();
    SIDES.forEach(function (side) {
      var k = el.spot[side], c = P.bets[side], on = el.on[side], won = R && c > 0 && (R.winner === side), back = R && c > 0 && R.winner === 'tie' && side !== 'tie', lost = R && c > 0 && !won && !back;
      k.classList.toggle('has-bet', c > 0); k.classList.toggle('is-won', !!won); k.classList.toggle('is-lost', !!lost); k.classList.toggle('is-back', !!back);
      /* (a round the table's limit cut: the winning side shows the profit that was PAID, never the rules' own figure) */
      var word = c > 0 ? (won ? '+' + usdShort(K.wasCut(R) ? Math.max(0, R.net) : cents(from6(M.bcPayout(bets6({ player: side === 'player' ? c : 0, banker: side === 'banker' ? c : 0, tie: side === 'tie' ? c : 0 }), side)) - c / 100)) : usdShort(c / 100)) : 'press to bet';
      if (on.textContent !== word) on.textContent = word;
      var n = word.length, t = side === 'tie';
      on.className = 'bc-on' + (c > 0 ? (n >= (t ? 8 : 11) ? ' is-xlong' : n >= (t ? 6 : 8) ? ' is-long' : '') : ' is-none');
      k.disabled = lock;
      k.setAttribute('aria-label', NAME[side] + ': pays ' + PAYS[side] + '. ' + (c > 0 ? usdShort(c / 100) + ' is on it. ' : '') + 'Press to add ' + usdShort(A.usd || 0));
    });
  }
  /* the most that still fits on a side, in cents, up to maxC: by the table's limit, with what is down (found by halving) */
  function fitsOn(side, maxC) {
    var s = st(), nb = { player: P.bets.player, banker: P.bets.banker, tie: P.bets.tie }, lo = 0, hi = maxC, mid;
    if (!(hi > 0)) return 0;
    nb[side] = P.bets[side] + hi;
    if (M.limitFor(M.bcProfits(bets6(nb)).max, s).ok) return hi;
    while (lo < hi) { mid = Math.ceil((lo + hi) / 2); nb[side] = P.bets[side] + mid; if (M.limitFor(M.bcProfits(bets6(nb)).max, s).ok) lo = mid; else hi = mid - 1; }
    return lo;
  }
  function paintForm() {
    var S = GS.S, pr = problem(), s = st(), lock = busy();
    el.root.classList.toggle('is-playing', lock);
    /* the most a press may put down right now: what the round may still stake, what the wallet holds, and what the
       table's limit lets the side with the most room take */
    var top = s.maxBet != null ? from6(s.maxBet) - totalC() / 100 : null;
    if (top != null && S.bal != null) top = Math.min(top, S.bal - totalC() / 100);
    if (top != null && top > 0 && !bigOn() && M.limitNow(s) != null) { var best = 0, topC = Math.floor(top * 100 + 1e-6); SIDES.forEach(function (side) { best = Math.max(best, fitsOn(side, topC)); }); top = Math.min(top, best / 100); }
    A.paint(lock, top != null && top >= minBet() ? U.floorCents(top) : null);
    el.amt.classList.toggle('is-bad', !!(A.touched && !lock && !(A.usd > 0)));
    /* (the place of a limit's sentence beside the key: empty on the first table, where a round is never cut; on the big
       table one plain line when the bets down could win more than the contract pays now) */
    el.cap.textContent = '';
    var oc = beside() ? overOwed() : null;
    if (oc != null) add(el.cap, K.owedAboveNodes(oc, { win6: M.bcProfits(bets6(P.bets)).max }, ST && ST.capped));
    show(el.cap, oc != null);
    var lk = [s.maxBet, s.room, s.cap, S.minBet, bigOn()].join('|');
    if (lk !== P.lineKey) {
      P.lineKey = lk;
      el.line.textContent = '';
      add(el.line, ['A bet from ', h('b', null, usd(minBet())), '; a round stakes ', h('b', null, s.maxBet != null ? usdShort(from6(s.maxBet)) : '$1,000'), ' in all at most.']);
      var lim = bigOn() ? null : M.limitNow(s);
      if (lim != null) add(el.line, [' This table pays up to ', h('b', null, usdShort(U.floorCents(from6(lim)))), ' on one round: bets that could win more are not taken.']);
    }
    GS.walletLine(el.wallet, pr && pr.funds ? 'Not enough for ' + usdShort(totalC() / 100) + ' of bets.' : '');
  }
  var ROWS = new WeakMap();
  function paintList() {
    K.paintLive(GS, el.liveDot, el.liveWord);
    K.paintRows(el.list, history, rowFor, 'Your rounds show here, each with its check.', ROWS);
  }
  function betsWords(b) {
    var on = SIDES.filter(function (s) { return b[s] > 0; });
    return on.length === 1 ? usd(b[on[0]] / 100) + ' on ' + (on[0] === 'tie' ? 'a tie' : NAME[on[0]]) : usd(totalC(b) / 100) + ' on ' + on.length + ' bets';
  }
  function rowFor(r) {
    var owed = r.cut ? (r.chainCut || r.cut).owed : 0;
    var node = btn('gm-row' + (r.isNew ? ' is-new' : '') + (owed ? ' is-owed' : ''), [h('span', 'gm-row-t', [h('b', null, 'You · ' + betsWords(r.bets)), h('i', null, r.res.small + (owed ? ' · round ' + r.gameId : ''))]),
      h('span', 'gm-row-r', [h('b', r.net > 0 || owed ? 'sm-up' : 'sm-mute', r.net > 0 || owed ? '+' + usd(cents(r.net + owed)) : r.net < 0 ? (r.pay > 0 ? usdShort(r.pay) + ' back' : 'Lost ' + usd(-r.net)) : 'Even'), owed ? h('i', 'g4-owed', usd(owed) + ' owed by hand') : h('i', null, 'round ' + r.gameId)]), h('span', 'gm-row-go', '›')], function () { openFair(r.gameId); });
    node.setAttribute('aria-label', 'Round ' + r.gameId + ': ' + r.res.small + (owed ? ', ' + usd(owed) + ' owed by hand' : '') + '. Check it');
    return node;
  }
  function live(s) { txt(el.live, s); }
  function paintAll() {
    if (!GS.S.booted) { paintKey(); return; }
    GS.paintTop(); GS.paintMode(); paintSpots(); paintForm(); paintKey(); paintSay();
    GS.gameLink(el.gameLink); K.more(el.root, el.main);
  }

  /* ==== the table's size: the height the screen leaves over the three bets and the amount; on a phone too short for
     all of it the table keeps a good size and the amount begins wholly under the bar, a short scroll away ==== */
  var FM = {};
  function fit() {
    if (!T) return;
    var stage = el.stage, Wd = stage.clientWidth || T.geom.W, Hd;
    if (window.innerWidth >= 1280) { Hd = needHeight(Wd); if (stage.style.height !== Hd + 'px') stage.style.height = Hd + 'px'; if (el.form.style.marginTop) el.form.style.marginTop = ''; }
    else {
      var sayr = el.say.parentNode, minH = parseFloat(getComputedStyle(sayr).minHeight) || 0, sc = stage.closest('.gm-table');
      var top = stage.getBoundingClientRect().top + el.main.scrollTop + (sc ? sc.scrollTop : 0), bottom = el.cta.getBoundingClientRect().top + Math.max(0, sayr.offsetHeight - minH);
      var spots = el.spots.offsetHeight + 10, form = K.formHeight(el.form, el.chips, FM), avail = Math.floor(bottom - top - spots - 8), keep = avail - form >= 120;
      Hd = Math.round(Math.max(120, Math.min(needHeight(Wd), keep ? avail - form : avail)));
      if (stage.style.height !== Hd + 'px') stage.style.height = Hd + 'px';
      /* (not kept: the amount begins wholly under the bar, whatever height the table took) */
      var fm = keep ? '' : Math.max(30, avail - Hd + 14) + 'px';
      if (el.form.style.marginTop !== fm) el.form.style.marginTop = fm;
    }
    T.fit(Wd, Hd);
    layoutStage();
  }

  /* ==== Fair?: the round dealt again here, from the two seeds ==== */
  var FAIR = { sh: null, id: '' };
  function openFair(id) {
    var sh = FAIR.sh || (FAIR.sh = GS.sheet('Fair'));
    var done = history.filter(function (r) { return !!r.serverSeed; });
    FAIR.id = id && done.some(function (r) { return r.gameId === id; }) ? id : done.length ? done[0].gameId : '';
    fillFair(); sh.open();
  }
  function cardsText(list) { return list.map(G.cardShort).join(' '); }
  function fillFair() {
    var sh = FAIR.sh, done = history.filter(function (x) { return !!x.serverSeed; }), i = -1, k, r;
    for (k = 0; k < done.length; k++) if (done[k].gameId === FAIR.id) i = k;
    r = i >= 0 ? done[i] : null;
    txt(sh.title, 'Is it fair?'); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', 'Every card of a round is fixed before you bet. Before each round the game server picks a secret number and shows you its fingerprint (the commit). Your browser adds a secret number of its own, and the two together decide every card, one after another, in a fixed order. Nobody chooses anything after that: the third cards follow the rule below. When the round ends the server shows its number, and your browser deals the round again, here:'));
    if (!r) add(sh.body, h('div', 'gm-fairbox', h('div', 'gm-fairrow', [h('span', null, 'No round to check yet'), h('i', null, 'A round\'s numbers are shown the moment it ends. Play one and its check shows here.')])));
    else {
      var R = M.bcDeal(r.serverSeed, r.playerSeed), again = [R.player[0], R.banker[0], R.player[1], R.banker[1]];
      if (R.player[2] != null) again.push(R.player[2]);
      if (R.banker[2] != null) again.push(R.banker[2]);
      var b = bets6(r.bets), stake6 = M.bcStake(b), rp = M.bcPayout(b, R.winner), cap6 = r.capUsd != null ? b6(r.capUsd) : null, c = M.capCut(rp, stake6, cap6), mine = K.cutOf(c, cap6);
      var same = cardsText(again) === cardsText(r.cards), payOk = r.pay6 != null ? String(c.payout) === String(r.pay6) : Math.abs(from6(c.payout) - r.pay) < 0.005, commitOk = G.commitOf(r.serverSeed) === String(r.commit).toLowerCase(), all = commitOk && same && payOk;
      var box = h('div', 'gm-fairbox'), owedNow = r.cut ? (r.chainCut || r.cut).owed : 0;
      add(box, h('div', 'gm-fairrow', [h('span', null, 'Round ' + r.gameId + ' · ' + betsWords(r.bets)), h('div', 'gm-fairbig', [h('b', null, r.net > 0 || owedNow ? '+' + usd(cents(r.net + owedNow)) : r.net < 0 ? '−' + usd(-r.net) : 'Even'), h('span', all ? 'is-yes' : 'is-no', all ? '✓ dealt again, the same' : '✗ not the same')])]));
      K.fairCapRows(UNIT, box, r, mine, function (rec, now) { OWED.open(rec, now); });
      K.fairSeeds(G, box, r, 'bet');
      var cmp = h('dl', 'gm-cmp', [h('dt', null, 'You saw'), h('dd', null, cardsText(r.cards)), h('dt', null, 'Dealt again'), h('dd', null, cardsText(again)),
        h('dt', null, 'Player'), h('dd', null, cardsText(R.player) + ' = ' + R.playerTotal), h('dt', null, 'Banker'), h('dd', null, cardsText(R.banker) + ' = ' + R.bankerTotal)]);
      R.steps.forEach(function (s) { add(cmp, [h('dt', null, 'The rule'), h('dd', null, whyWords(s))]); });
      add(cmp, [h('dt', null, ''), h('dd', same && payOk ? 'is-yes' : 'is-no', same ? (payOk ? '✓ the same cards, and the same ' + K.usd6(c.payout) + ' paid' + (owedNow ? ', ' + usd(owedNow) + ' owed by hand' : '') : '✗ the same cards, but the sum pays ' + K.usd6(c.payout)) : '✗ not the same cards')]);
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The cards'), h('i', null, 'Card i is keccak256(the server\'s number, yours, 0, i), as a number, modulo 52: every card is a fresh one from an endless shoe. In order: Player, Banker, Player, Banker, then the Player\'s third card and the Banker\'s when the rule calls for them. The round\'s own number is no part of the sum: the order rounds are opened in changes nothing.'), cmp]));
      add(sh.body, box);
      add(sh.body, K.fairNav(sh, done, i, function (id) { FAIR.id = id; fillFair(); }, 'round'));
    }
    var o = M.bcOdds(), pc = function (x) { return (x * 100).toFixed(2) + '%'; };
    var rules = h('div', 'gm-rules');
    add(rules, [h('h3', null, 'The rules, as the contract has them'), h('ul', null, [
      h('li', null, 'Two hands, the Player\'s and the Banker\'s. An ace counts 1, two to nine their number, tens and pictures 0. A hand\'s total is the last figure of the sum: 7 + 8 is 15, which counts 5. The total nearer nine wins.'),
      h('li', null, 'Either hand on 8 or 9 with its first two cards is a natural: nobody draws. Otherwise the Player draws a third card on 0 to 5 and stands on 6 or 7.'),
      h('li', null, 'The Banker, when the Player stood: draws on 0 to 5. When the Player drew a card that counts v: draws on 0, 1, 2; on 3 unless v is 8; on 4 when v is 2 to 7; on 5 when v is 4 to 7; on 6 when v is 6 or 7; stands on 7.'),
      h('li', null, 'Player pays 1 to 1. Banker pays 0.95 to 1. Tie pays 8 to 1, and on a tie the Player and Banker bets come back.'),
      h('li', null, 'Counted exactly for an endless shoe: the Player wins ' + pc(o.player / o.parts) + ' of rounds, the Banker ' + pc(o.banker / o.parts) + ', and ' + pc(o.tie / o.parts) + ' are ties. So the house keeps ' + pc(o.edge.player) + ' of a Player bet, ' + pc(o.edge.banker) + ' of a Banker bet and ' + pc(o.edge.tie) + ' of a Tie bet.'),
      bigOn() && ST.capped ? h('li', null, K.capRule('A round takes any bets up to ' + (ST.maxBet != null ? usdShort(from6(ST.maxBet)) : 'the most') + ' in all, whatever they could win.', ST))
      : bigOn() && owedAbove() != null ? h('li', null, 'A round takes any bets up to ' + (ST.maxBet != null ? usdShort(from6(ST.maxBet)) : 'the most') + ' in all, whatever they could win. A win is paid at once in full while the house holds it (it holds ' + usdShort(U.floorCents(from6(owedAbove()))) + ' now); a win bigger than that is paid with everything in the house, and the table closes.')
      : ST && ST.cap != null ? h('li', null, 'The table’s limit: one round can win ' + usdShort(U.floorCents(from6(ST.cap))) + ' at most. Bets that could win more are not taken (a Tie bet takes up to ' + usd(U.floorCents(from6(ST.cap / 8n))) + '), so every win is paid in full, at once: nothing is ever cut, and nothing is owed afterwards.') : null
    ])]);
    add(sh.body, rules);
    add(sh.body, h('p', 'sm-fine gm-limit', 'The honest limit: baccarat needs no trust at all once the bet is in. Nobody can change a round\'s cards after you sign it, there is no decision after it, and anyone can check every round.'));
    add(sh.body, K.fairLinks(GS));
  }

  /* ==== the controls ==== */
  function go() {
    var k = P.key || {};
    if (k.act === 'skip') { skip(); return; }
    if (k.busy || k.said) return;
    A.touched = true;
    var g = GS.gate();
    if (g) { if (g.act) GS.press(g.act); paintAll(); return; }
    var pr = problem();
    if (pr) { if (pr.act) GS.press(pr.act); paintAll(); return; }
    if (!freeCommit() || GS.S.netDown || ROUND) return;
    deal();
  }
  function shareWin() {
    var R = P.res;
    if (!R || !(R.net > 0) || !window.ConfettiShare) return;
    window.ConfettiShare.open({ sym: 'BACCARAT', side: 'long', sideWord: R.tie ? 'TIE' : NAME[R.winner], lev: Math.round((K.wasCut(R) && R.usd > 0 ? R.pay / R.usd : R.mult) * 100) / 100, margin: R.usd, pnl: R.net, account: GS.S.demo ? '' : GS.S.account,
      lines: ['Baccarat', 'Player or Banker: nearer nine.', 'Fully onchain on hyperliquid'] }, { key: 'baccarat:' + R.gameId + ':' + R.usd, title: 'Share your win' });
  }
  function onFrame(m, raw) {
    if (m.t === 'next') { paintKey(); return; }
    if (m.t === 'status') { ST = M.readStatus2('baccarat', raw); P.lineKey = ''; paintAll(); return; }
    if (m.t === 'opened') { onOpened(m); return; }
    if (m.t === 'draw') { onDraw(raw); return; }
    if (m.t === 'refused') { onRefused(m); return; }
    if (m.t === 'settled') { onSettled(m); return; }
  }
  function wire() {
    SIDES.forEach(function (side) { el.spot[side].addEventListener('click', function () { press(side); }); });
    el.clear.addEventListener('click', function () { if (totalC()) clearBets(); else repeat(); });
    el.go.addEventListener('click', go);
    el.stage.addEventListener('click', skip);
    el.share.addEventListener('click', shareWin);
    el.owe.addEventListener('click', function () { var R = P.res, rec = R ? history.filter(function (r) { return r.gameId === R.gameId; })[0] : null; if (rec && rec.cut) OWED.open(rec, true); });
    el.fair.addEventListener('click', function () { openFair(''); });
    el.fair2.addEventListener('click', function () { openFair(''); });
    el.main.addEventListener('scroll', function () { K.more(el.root, el.main); }, { passive: true });
    window.addEventListener('resize', function () { fit(); K.more(el.root, el.main); });
    if (window.ResizeObserver) new ResizeObserver(function () { if (Math.abs((el.stage.clientWidth || 0) - T.geom.W) > 1) fit(); }).observe(el.stage);
  }
  function boot() {
    ['root:bcRoot', 'main:bcMain', 'stage:bcStage', 'mid:bcMid', 'live:bcLive', 'spots:bcSpots', 'form:bcForm', 'cta:bcCta', 'amt:bcAmt', 'amount:bcAmount', 'most:bcMost', 'chips:bcChips', 'cap:bcCap', 'line:bcLine', 'wallet:bcWallet',
      'list:bcList', 'liveDot:bcLiveDot', 'liveWord:bcLiveWord', 'gameLink:bcGameLink', 'fair:bcFair', 'fair2:bcFair2', 'say:bcSay', 'share:bcShare', 'owe:bcOwe', 'clear:bcClear', 'go:bcGo', 'seatP:bcSeatP', 'seatB:bcSeatB']
      .forEach(function (p) { var kv = p.split(':'); el[kv[0]] = document.getElementById(kv[1]); });
    el.spot = { player: document.getElementById('bcOnP'), tie: document.getElementById('bcOnT'), banker: document.getElementById('bcOnB') };
    el.on = { player: document.getElementById('bcOnPAmt'), tie: document.getElementById('bcOnTAmt'), banker: document.getElementById('bcOnBAmt') };
    try { var l = JSON.parse(lsGet(LS.last) || 'null'); if (l && SIDES.every(function (s) { return l[s] >= 0; })) P.last = { player: Math.round(l.player), banker: Math.round(l.banker), tie: Math.round(l.tie) }; } catch (e) { P.last = null; }
    GS = GSM.create({
      game: 'baccarat', cap: 'baccarat3', big: 'baccarat2', prefix: 'bc', name: 'Baccarat', page: 'baccarat.html', unit: 'round', units: 'rounds', choice: 'bet',
      amount: function () { return totalC() > 0 ? totalC() / 100 : A ? A.usd : 5; }, onFrame: onFrame, onChange: paintAll, onStart: function () { OWED.restore(history, revive); paintAll(); paintList(); fit(); }, openFair: function () { openFair(''); }, onResize: fit,
      onAccount: function () { history = []; OWED.restore(history, revive); paintList(); }
    });
    UNIT.GS = GS; OWED = new K.Owed(UNIT);
    A = new K.Amount({ box: el.amt, input: el.amount, chips: el.chips, most: el.most, store: LS.amt, def: 5, GS: GS, onChange: paintAll, why: chipWhy, busy: busy, mostWhy: function () { return 'The most one more bet may be right now.'; } });
    /* the demo's switches ?big=1 and ?cap=1 show a tie that was bet on (gamesdemo2.js finds the seed for the bets on the table) */
    var q = null; try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
    /* (?cap=1: the table's limit at work: $250 a press, so a second press on Tie is over what the limit takes) */
    if (q && q.get('demo') === '1' && q.get('cap') === '1') A.set('250');
    T = new CARDS.Table(el.stage, place, { size: cardSize });
    T.shoeY = function () { return Y0; };
    for (var i = 0; i < 4; i++) { var gh = CARDS.ghost(); el.stage.insertBefore(gh, T.shoe); ghosts.push(gh); }
    paintMid('rest', REST);
    wire();
    fit();
    paintAll(); paintList();
    try { document.fonts.ready.then(fit); } catch (e) { /* fine */ }
    GS.boot();
  }
  function revive(x) {
    if (!x || !x.gameId || !x.bets || !x.cut || !Array.isArray(x.cards)) return null;
    return { gameId: String(x.gameId), nonce: '', at: x.at || 0, contract: x.contract, usd: Number(x.usd) || 0, bets: x.bets, cards: x.cards, winner: x.winner, pt: x.pt, bt: x.bt, pay: Number(x.pay) || 0, net: Number(x.net) || 0, commit: x.commit || '',
      playerSeed: x.playerSeed || '', serverSeed: x.serverSeed || '', capUsd: x.capUsd, cut: x.cut, chainCut: x.chainCut || null, what: x.what || '', res: x.res || { say: '', line: '', key: '', small: '' }, v: 1 };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
