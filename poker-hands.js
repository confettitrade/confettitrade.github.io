/* confetti_ — poker-hands.js
   A HAND, TOLD IN FULL: who sat where with how much, the cards the record proves, every action street by street, the pot
   and who won it with what. The table page's Hand history (poker-table.js) and the full hand history page
   (poker-history.js) both draw a hand with this file. Global: ConfettiPokerHands.

   Three sources of the same hand, each read as it is:
   - this browser's own record of a hand it saw (poker-table.js S.hist, sessionStorage: this tab only): its own two cards,
     the board it saw opened, cards shown after the hand, and (from poker33) every action;
   - the game server's record (GET <server>/hand/<table>/<handId>, and the list GET <server>/hands): the last few hundred
     hands of a room;
   - the chain, which has every settled hand: PokerTable2's HandSettled event and the settle transaction's input.
   A card is drawn face up only when its source proves it: a showdown's (the settle names them), a player's own shown
   after the hand, or this browser's own two. Every other card is a back. The board of a hand nobody showed down is not
   in the settle, so only a browser that saw it can draw it.
   The deck, the hand names and the Verify sheet are the table page's own (poker-table.js hands them over as
   window.ConfettiPokerDeck): one drawing of a card, one way of naming a hand. */
(function () {
  'use strict';
  if (window.top !== window.self) return;      /* never inside another site's frame (poker-guard.js keeps the page blank) */
  var PK = window.ConfettiPokerPage, P = window.ConfettiPoker;
  if (!PK || !P) return;
  var h = PK.h, add = PK.add, btn = PK.btn, txt = PK.txt, usd = PK.usd, big = PK.big, short = PK.short, R = P.rules;
  var NO = 255;
  var deck = function () { return window.ConfettiPokerDeck || null; };
  var low = function (a) { return String(a || '').toLowerCase(); };
  var sumOf = function (a) { return a.reduce(function (x, y) { return x + y; }, 0n); };
  var STREET = ['Preflop', 'Flop', 'Turn', 'River'];
  /* what a player did, said of another player and of you */
  var VERB = {
    sb: ['posts the small blind', 'post the small blind'], bb: ['posts the big blind', 'post the big blind'], fold: ['folds', 'fold'], check: ['checks', 'check'],
    call: ['calls', 'call'], bet: ['bets', 'bet'], raise: ['raises to', 'raise to'], allin: ['is all in', 'are all in'],
    outCheck: ['runs out of time, checks', 'run out of time, check'], outFold: ['runs out of time, folds', 'run out of time, fold'], outAgain: ['folds, out of time', 'fold, out of time']
  };
  var FOLDED_ON = ['preflop', 'on the flop', 'on the turn', 'on the river'];
  var lc = function (s) { return s ? s.charAt(0).toLowerCase() + s.slice(1) : s; };
  /* a hand's words inside a sentence: "with a straight, ace high", "with two pair, aces and sevens" */
  var inWords = function (w) { var s = lc(w); return /^(straight|flush|full house|pair of|royal flush)/.test(s) ? 'a ' + s : s; };
  var RANK_WORD = { 14: 'ace', 13: 'king', 12: 'queen', 11: 'jack', 10: 'ten', 9: 'nine', 8: 'eight', 7: 'seven', 6: 'six', 5: 'five', 4: 'four', 3: 'three', 2: 'two' };

  /* ---- time, in words ---- */
  var two = function (n) { return ('0' + n).slice(-2); };
  function dayStart(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); }
  /* the day a hand was played: Today, Yesterday, or Mon, Dec 7 */
  function dayWord(ms) {
    if (!ms) return '';
    var d = new Date(ms), diff = Math.round((dayStart(new Date()) - dayStart(d)) / 86400000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    try { return d.toLocaleDateString('en-US', diff < 300 ? { weekday: 'short', month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' }); } catch (e) { return d.toDateString(); }
  }
  function clock(ms) { var d = new Date(ms); return two(d.getHours()) + ':' + two(d.getMinutes()); }
  function when(ms) { return ms ? dayWord(ms) + ' ' + clock(ms) : ''; }

  /* =====================================================================================================================
     THE SOURCES, each made into one shape:
     { src, table, handId, tx, at (ms), button (index in seats), seats: [{ seat, player, stack }], actions: [{ kind,
       amount }] or null, cards: [2n + 5] (255: not shown) or null, deltas or null, rake or null, rakeCfg or null, pot or
       null, shows: [{ seat, cards }] (shown after the hand) }
     ===================================================================================================================== */
  function blank(n) { var c = []; for (var i = 0; i < 2 * n + 5; i++) c.push(NO); return c; }
  /* the game server's record (GET /hand, and each of GET /hands) */
  function fromServer(r) {
    if (!r || !Array.isArray(r.seats) || !r.seats.length) return null;
    var seats = r.seats.map(function (s) { return { seat: Number(s.seat), player: low(s.player), stack: big(s.stack) }; });
    var n = seats.length, cards = Array.isArray(r.cards) && r.cards.length === 2 * n + 5 ? r.cards.map(Number) : blank(n);
    return {
      src: 'server', table: Number(r.table), handId: Number(r.handId), tx: String(r.tx || ''), at: Number(r.atMs) || 0,
      button: seats.map(function (s) { return s.seat; }).indexOf(Number(r.button)), seats: seats,
      actions: Array.isArray(r.actions) ? r.actions.map(function (a) { return { kind: Number(a.kind), amount: big(a.amount) }; }) : null,
      cards: cards, deltas: Array.isArray(r.deltas) && r.deltas.length === n ? r.deltas.map(big) : null,
      rake: r.rake != null ? big(r.rake) : null, rakeCfg: null, pot: r.pot != null ? big(r.pot) : null,
      shows: (r.shows || []).filter(function (x) { return x && Array.isArray(x.cards) && x.cards.length === 2; }).map(function (x) { return { seat: Number(x.seat), cards: x.cards.map(Number) }; })
    };
  }
  /* the chain: the HandSettled event (parsed), and when it was read, the settle's input (its actions and cards) */
  function fromChain(ev, input, at, tx) {
    var seats = ev.seats.map(function (seat, i) { return { seat: Number(seat), player: low(ev.players[i]), stack: big(ev.stacksBefore[i]) }; });
    var n = seats.length, cards;
    if (input && input.cards && input.cards.length === 2 * n + 5) cards = input.cards.map(Number);
    else {
      cards = blank(n);
      for (var p = 0; p < 2 * n; p++) if (ev.shown[p] !== undefined) cards[p] = Number(ev.shown[p]);
      (ev.board || []).forEach(function (c, k) { if (k < 5) cards[2 * n + k] = Number(c); });
    }
    return {
      src: 'chain', table: Number(ev.table), handId: Number(ev.handId), tx: String(tx || ''), at: at || 0,
      button: seats.map(function (s) { return s.seat; }).indexOf(Number(ev.button)), seats: seats,
      actions: input ? input.actions.map(function (a) { return { kind: Number(a.kind), amount: big(a.amount) }; }) : null,
      cards: cards, deltas: ev.deltas.map(big), rake: big(ev.rake), rakeCfg: null, pot: big(ev.pot), shows: []
    };
  }
  /* this browser's own record (poker-table.js S.hist). Only what was public goes in the cards: the board, and the hands a
     showdown turned over; this browser's own two are laid on top later, as its own */
  function fromLocal(L) {
    if (!L || !Array.isArray(L.seats) || !L.seats.length) return null;
    var n = L.seats.length, cards = blank(n), me = Number(L.me);
    Object.keys(L.known || {}).forEach(function (k) {
      var p = Number(k), c = Number(L.known[k]);
      if (p >= 2 * n + 5 || !(c >= 0 && c < 52)) return;
      if (p < 2 * n && (p >> 1) === me) return;
      cards[p] = c;
    });
    (L.board || []).forEach(function (c, k) { if (k < 5 && c != null) cards[2 * n + k] = Number(c); });
    return {
      src: 'local', table: Number(L.table), handId: Number(L.handId), tx: String(L.tx || ''), at: Number(L.at) || 0, button: Number(L.button),
      seats: L.seats.map(function (s) { return { seat: Number(s.seat), player: low(s.player), stack: big(s.stack) }; }),
      actions: Array.isArray(L.actions) ? L.actions.map(function (a) { return { kind: Number(a.kind), amount: big(a.amount) }; }) : null,
      cards: cards, deltas: Array.isArray(L.after) && L.after.length === n ? L.after.map(function (x, i) { return big(x) - big(L.seats[i].stack); }) : null,
      rake: null, rakeCfg: L.rakeBps != null ? { bps: big(L.rakeBps), cap: big(L.rakeCap) } : null, pot: L.pot != null ? big(L.pot) : null,
      shows: (L.vol || []).map(function (v) { return { seat: Number(v.seat), cards: v.cards.map(Number) }; })
    };
  }
  /* what this browser saw, laid on a server's or the chain's record of the same hand: the board (the settle has none when
     nobody showed down) and the cards shown after the hand (the chain never has those) */
  function withLocal(Pb, L) {
    var Lp = fromLocal(L);
    if (!Pb || !Lp || Lp.table !== Pb.table || Lp.handId !== Pb.handId || Lp.seats.length !== Pb.seats.length) return Pb;
    var n = Pb.seats.length;
    for (var p = 2 * n; p < 2 * n + 5; p++) if (Pb.cards[p] === NO && Lp.cards[p] !== NO) Pb.cards[p] = Lp.cards[p];
    Lp.shows.forEach(function (s) { if (!Pb.shows.some(function (x) { return x.seat === s.seat; })) Pb.shows.push(s); });
    if (!Pb.at && Lp.at) Pb.at = Lp.at;
    if (!Pb.tx && Lp.tx) Pb.tx = Lp.tx;
    return Pb;
  }

  /* the cards of every place for the rules: the known ones, and cards no place names for the others (they are never
     scored: the rules score only the hands of a showdown, and a showdown's are all known) */
  function fullCards(cards) {
    var used = {}, free = 0;
    cards.forEach(function (c) { if (c !== NO) used[c] = 1; });
    return cards.map(function (c) { if (c !== NO) return c; while (used[free]) free++; used[free] = 1; return free; });
  }
  /* the pot as it stands: what is in it, less a bet nobody has called yet */
  function potNow(s) {
    var top = 0n, second = 0n;
    s.committed.forEach(function (x) { if (x > top) { second = top; top = x; } else if (x > second) second = x; });
    return sumOf(s.committed) - (top - second);
  }

  /* =====================================================================================================================
     A HAND, READ: the betting played again by the rules, street by street, and the result
     o: { sb, bb, me (an address, or ''), local (this browser's record of the hand, or null) }
     ===================================================================================================================== */
  function read(Pb, o) {
    var D = deck(), n = Pb.seats.length, L = o.local || null;
    var V = { table: Pb.table, handId: Pb.handId, tx: Pb.tx, at: Pb.at, n: n, seats: [], streets: [], board: [], boardCount: 0, boardKnown: false,
      pot: Pb.pot, winners: [], pots: [], showdown: false, uncalled: null, full: false, src: Pb.src, local: L };
    /* who is "you": this browser's own seat in the hand, else the wallet's */
    var me = -1;
    if (L && L.seats && L.seats[L.me]) { var ms = Number(L.seats[L.me].seat); me = Pb.seats.map(function (s) { return s.seat; }).indexOf(ms); }
    if (me < 0 && o.me) me = Pb.seats.map(function (s) { return s.player; }).indexOf(low(o.me));
    V.me = me;
    var cards = Pb.cards.slice(), board = cards.slice(2 * n, 2 * n + 5);
    Pb.seats.forEach(function (s, i) {
      V.seats.push({ i: i, seat: s.seat, player: s.player, stack: s.stack, isMe: i === me, delta: Pb.deltas ? Pb.deltas[i] : null, got: null,
        cards: null, why: '', folded: false, foldStreet: -1, timedOut: false, name: '', pos: '' });
    });
    var bi = Pb.button;
    if (bi >= 0 && bi < n) {
      var sbI = n === 2 ? bi : (bi + 1) % n, bbI = (sbI + 1) % n;
      V.seats[bi].pos = 'button'; V.seats[sbI].pos = n === 2 ? 'button, small blind' : 'small blind'; V.seats[bbI].pos = 'big blind';
    }
    if (Pb.actions && bi >= 0 && bi < n) {
      var stacks = Pb.seats.map(function (s) { return s.stack; });
      var s = R.start({ smallBlind: o.sb, bigBlind: o.bb, rakeBps: 0n, rakeCap: 0n }, stacks, bi);
      var sb0 = n === 2 ? bi : (bi + 1) % n, bb0 = (sb0 + 1) % n;
      V.streets.push({ k: 0, pot: 0n, lines: [{ i: sb0, verb: 'sb', amount: o.sb }, { i: bb0, verb: 'bb', amount: o.bb }] });
      Pb.actions.forEach(function (a) {
        var k = s.street, i = s.next, toCall = s.currentBet - s.roundBet[i], before = s.committed[i], kind = Number(a.kind);
        R.act(s, kind, a.amount);
        var put = s.committed[i] - before, line = { i: i, verb: '', amount: null };
        if (kind === R.TIMEOUT) {
          V.seats[i].timedOut = true;
          if (toCall === 0n) line.verb = 'outCheck';
          else { line.verb = 'outFold'; V.seats[i].folded = true; V.seats[i].foldStreet = k; }
        } else if (kind === R.FOLD) { line.verb = 'fold'; V.seats[i].folded = true; V.seats[i].foldStreet = k; }
        else if (kind === R.CHECK) line.verb = 'check';
        else if (kind === R.CALL) { line.verb = 'call'; line.amount = put; }
        else if (kind === R.BET) { line.verb = 'bet'; line.amount = put; }
        else if (kind === R.RAISE) { line.verb = 'raise'; line.amount = s.roundBet[i]; }
        else if (kind === R.ALLIN) { line.verb = 'allin'; line.amount = put; }
        V.streets[k].lines.push(line);
        /* a seat that ran out of time on this street and is asked again is folded by the rules, with no action of its own */
        for (var q = 0; q < n; q++) {
          if (q === i || (s.folded & (1 << q)) === 0 || V.seats[q].folded) continue;
          V.seats[q].folded = true; V.seats[q].foldStreet = k; V.seats[q].timedOut = true;
          V.streets[k].lines.push({ i: q, verb: 'outAgain', amount: null });
        }
        while (V.streets.length - 1 < s.street) V.streets.push({ k: V.streets.length, pot: potNow(s), lines: [] });
      });
      if (!s.over) throw new Error('the record ends before the hand does');
      /* the result, by the rules: the rake as it was taken (the record names it: as a cap of a full share it is exact) */
      var cfg = Pb.rake != null ? { rakeBps: 10000n, rakeCap: Pb.rake } : Pb.rakeCfg ? { rakeBps: Pb.rakeCfg.bps, rakeCap: Pb.rakeCfg.cap } : null;
      var res = null;
      try { res = cfg ? R.finish(s, { smallBlind: o.sb, bigBlind: o.bb, rakeBps: cfg.rakeBps, rakeCap: cfg.rakeCap }, stacks, fullCards(cards)) : null; } catch (e) { res = null; }
      /* (a result the record's own numbers do not match is not shown: the record's are) */
      if (res && Pb.deltas && !res.deltas.every(function (d, i) { return d === Pb.deltas[i]; })) res = null;
      V.full = true;
      V.showdown = res ? res.showdown : (function () { var live = V.seats.filter(function (x) { return !x.folded; }).length; return live > 1; })();
      var fin = res ? res.street : V.showdown ? 3 : s.street;
      V.boardCount = fin === 0 ? 0 : fin + 2;
      while (V.streets.length - 1 < fin) V.streets.push({ k: V.streets.length, pot: res ? res.pot : potNow(s), lines: [], runout: true });
      /* a bet nobody called goes back to who made it */
      var top = 0n, topAt = -1, second = 0n;
      s.committed.forEach(function (x, i) { if (x > top) { second = top; top = x; topAt = i; } else if (x > second) second = x; });
      if (top > second && topAt >= 0) V.uncalled = { i: topAt, amount: top - second };
      if (V.pot == null) V.pot = res ? res.pot : potNow(s);
      V.seats.forEach(function (x, i) {
        x.put = s.committed[i] - (V.uncalled && V.uncalled.i === i ? V.uncalled.amount : 0n);
        if (x.delta == null && res) x.delta = res.deltas[i];
        if (x.delta != null) x.got = x.delta + x.put;
        x.allIn = (s.allIn & (1 << i)) !== 0;
      });
      if (res) {
        /* the pots: those with the same winners told as one */
        res.pots.forEach(function (pp) {
          var w = []; for (var q = 0; q < n; q++) if (pp.winners & (1 << q)) w.push(q);
          var same = V.pots.filter(function (x) { return x.winners.join() === w.join(); })[0];
          if (same) same.amount += pp.amount; else V.pots.push({ amount: pp.amount, winners: w });
        });
      }
    } else {
      /* no betting record (it could not be read): the result from the record's own numbers */
      V.boardCount = board.filter(function (c) { return c !== NO; }).length;
      V.showdown = V.seats.filter(function (x, i) { return cards[2 * i] !== NO; }).length > 1;
    }
    /* the board: what the record proves */
    V.board = board.slice(0, V.boardCount);
    V.boardKnown = V.boardCount > 0 && V.board.every(function (c) { return c !== NO; });
    /* each seat's two cards: a showdown's, shown after the hand, or this browser's own */
    V.seats.forEach(function (x, i) {
      var c0 = cards[2 * i], c1 = cards[2 * i + 1], shown = (Pb.shows || []).filter(function (z) { return z.seat === x.seat; })[0];
      if (c0 !== NO && c1 !== NO) { x.cards = [c0, c1]; x.why = 'showdown'; }
      else if (shown) { x.cards = shown.cards.slice(); x.why = 'shown'; }
      else if (i === me && L && Array.isArray(L.hole) && L.hole.length === 2 && L.hole[0] != null && L.hole[1] != null) { x.cards = [Number(L.hole[0]), Number(L.hole[1])]; x.why = 'mine'; }
    });
    /* the hands of a showdown, named as the table names them */
    if (V.showdown && V.boardKnown && V.board.length === 5 && D) {
      V.seats.forEach(function (x) {
        if (x.folded || !x.cards || x.why === 'shown') return;
        var bf = D.bestFive(x.cards.concat(V.board)); x.name = x.words = D.handWords(bf[0]); x.five = bf[1]; x.score = bf[0];
      });
      /* two hands of the same words told apart by a kicker: the first card that differs is named */
      V.seats.forEach(function (x) {
        var rivals = V.seats.filter(function (y) { return y !== x && y.score && x.score && y.words === x.words && y.score !== x.score; });
        if (!rivals.length) return;
        var a = P.handrank.describe(x.score);
        if ([0, 1, 2, 3, 5, 7].indexOf(a.category) < 0) return;
        for (var j = a.category === 2 ? 2 : 1; j < a.ranks.length; j++) {
          if (rivals.some(function (y) { return P.handrank.describe(y.score).ranks[j] !== a.ranks[j]; })) { x.name += ', ' + RANK_WORD[a.ranks[j]] + ' kicker'; return; }
        }
      });
    }
    /* who won: by the pots when the rules could tell them, else by the record's numbers */
    if (V.pots.length) {
      V.pots.forEach(function (pp) { pp.winners.forEach(function (q) { if (V.winners.indexOf(q) < 0) V.winners.push(q); }); });
    } else V.seats.forEach(function (x, i) { if (x.delta != null && x.delta > 0n) V.winners.push(i); });
    return V;
  }

  /* =====================================================================================================================
     DRAWING
     ===================================================================================================================== */
  function card(c, size, cls) {
    var D = deck(), n;
    if (!D) { n = h('span', 'pk-cd pk-back'); return n; }
    n = D.cardNode(c == null || c === NO ? -1 : c, { ph: size, dk: size });
    if (cls) n.classList.add(cls);
    return n;
  }
  function cardsBox(cls, list, size, dim) {
    var box = h('span', cls);
    list.forEach(function (c) { box.appendChild(card(c, size, dim && dim(c) ? 'pk-dim' : '')); });
    return box;
  }
  function moneyNode(d, tag) {
    if (d == null) return h(tag || 'em', 'is-flat', '');
    return h(tag || 'em', d > 0n ? 'is-up' : d < 0n ? 'is-dn' : 'is-flat', d > 0n ? '+' + usd(d) : d < 0n ? usd(d) : 'Even');
  }

  /* a hand as a row of a list: a key that opens it. r: { table, handId, at, pot, myDelta (or null: not dealt in), myCards
     ([c, c], or null: dealt in, cards not seen here), mine (dealt in), win: the winner's words, tname }, onOpen */
  function row(r, onOpen) {
    var kids = [];
    if (r.mine) kids.push(cardsBox('pk-hk-cards', r.myCards || [-1, -1], 'S'));
    /* (who won with what is the line's last part: on a narrow phone a row with cards leaves it to the hand itself) */
    kids.push(h('span', 'pk-hk-t', [h('b', null, r.pot != null ? 'Pot ' + usd(r.pot) : 'Hand ' + r.handId), h('i', null, [r.tname + ' · hand ' + r.handId, r.win ? h('u', 'pk-hk-w', ' · ' + r.win) : null])]));
    if (r.board && r.board.length) kids.push(cardsBox('pk-hk-board', r.board, 'S'));
    kids.push(h('span', 'pk-hk-r', [r.mine ? moneyNode(r.myDelta) : h('em', 'is-flat', r.right || ''), h('i', null, r.at ? clock(r.at) : '')]));
    var b = btn('pk-key pk-hk' + (r.mine ? '' : ' pk-hk-nc'), kids, onOpen);
    b.setAttribute('aria-label', 'Hand ' + r.handId + ' at ' + r.tname + (r.pot != null ? ', pot ' + usd(r.pot) : '') + (r.mine && r.myDelta != null ? ', you ' + (r.myDelta > 0n ? 'won ' + usd(r.myDelta) : r.myDelta < 0n ? 'lost ' + usd(-r.myDelta) : 'broke even') : '') + (r.at ? ', ' + when(r.at) : '') + '. Open the hand');
    return b;
  }
  /* a row's words from a server's or the chain's record (no betting needed) */
  function rowOf(Pb, o) {
    var n = Pb.seats.length, me = o.me ? Pb.seats.map(function (s) { return s.player; }).indexOf(low(o.me)) : -1;
    var L = o.local || null;
    if (me < 0 && L && L.seats && L.seats[L.me]) me = Pb.seats.map(function (s) { return s.seat; }).indexOf(Number(L.seats[L.me].seat));
    var cards = Pb.cards || blank(n), board = cards.slice(2 * n, 2 * n + 5).filter(function (c) { return c !== NO; });
    if (!board.length && L && Array.isArray(L.board) && L.table === Pb.table && L.handId === Pb.handId) board = L.board.slice(0, 5).map(Number);
    var best = -1, bestD = 0n, win = '', D = deck();
    (Pb.deltas || []).forEach(function (d, i) { if (d > bestD) { bestD = d; best = i; } });
    var shown = function (i) { return cards[2 * i] !== NO && cards[2 * i + 1] !== NO && board.length === 5 && D ? D.handWords(D.bestFive([cards[2 * i], cards[2 * i + 1]].concat(board))[0]).split(',')[0] : ''; };
    if (me >= 0) win = shown(me);
    else if (best >= 0) win = o.nameOf(Pb.seats[best].player) + (shown(best) ? ', ' + lc(shown(best)) : ' won');
    var myCards = null;
    if (me >= 0) {
      if (cards[2 * me] !== NO && cards[2 * me + 1] !== NO) myCards = [cards[2 * me], cards[2 * me + 1]];
      else if (L && Array.isArray(L.hole) && L.hole.length === 2 && L.hole[0] != null) myCards = L.hole.map(Number);
    }
    return { key: Pb.table + ':' + Pb.handId, table: Pb.table, handId: Pb.handId, at: Pb.at, pot: Pb.pot, mine: me >= 0, myDelta: me >= 0 && Pb.deltas ? Pb.deltas[me] : null,
      myCards: myCards, win: win, tname: o.tname(Pb.table), board: board.length >= 3 ? board : null };
  }

  /* ---- the details, drawn into a sheet. o: { sh, V, nameOf, tname(table), stakes, explorer, onVerify (or null),
     onBack (or null), note } ---- */
  function nameIn(V, i, nameOf) { var x = V.seats[i]; return x.isMe ? 'You' : nameOf(x.player); }
  function seatWord(seat) { return 'Seat ' + (Number(seat) + 1); }
  function backKey(sh, onBack) {
    var head = sh.title && sh.title.parentNode;
    if (!head) return;
    var old = head.querySelector('.pk-hd-back'); if (old) old.remove();
    if (sh.foot) sh.foot.classList.remove('pk-hd-two');
    if (!onBack) return;
    var b = btn('pk-key pk-hd-back', h('span', 'pk-arr', '←'), function () { onBack(); });
    b.setAttribute('aria-label', 'Back to the list of hands');
    head.insertBefore(b, sh.title);
  }
  function details(o) {
    var sh = o.sh, V = o.V, nameOf = o.nameOf, body = sh.body, foot = sh.foot;
    backKey(sh, o.onBack);
    var wrap = h('div', 'pk-hd');
    add(wrap, h('p', 'pk-sub pk-hd-sub', [o.tname(V.table), V.at ? ' · ' + when(V.at) : '', o.stakes ? ' · ' + o.stakes : '']));
    /* the top: the board, who won what with what, the pot */
    var top = h('div', 'pk-hd-top'), five = null;
    if (V.winners.length && V.seats[V.winners[0]].five) five = V.seats[V.winners[0]].five;
    if (V.boardCount > 0) {
      add(top, cardsBox('pk-hd-board' + (V.boardKnown ? '' : ' is-unknown'), V.board.map(function (c) { return V.boardKnown ? c : NO; }), V.boardKnown ? 'M' : 'S', function (c) { return !!five && c !== NO && five.indexOf(c) < 0; }));
      if (!V.boardKnown) add(top, h('p', 'pk-hd-note', 'No showdown, so the board isn’t on chain.'));
    } else if (V.full) add(top, h('p', 'pk-hd-note', 'Over before the flop.'));
    var won = h('div', 'pk-hd-won');
    if (V.pots.length > 1) {
      V.pots.forEach(function (pp, k) {
        var who = pp.winners.map(function (q) { return nameIn(V, q, nameOf); }).join(' and '), nm = V.seats[pp.winners[0]].name;
        add(won, h('p', null, [h('span', 'pk-hd-pw', k === 0 ? 'Main pot' : V.pots.length > 2 ? 'Side pot ' + k : 'Side pot'), h('b', null, who + (pp.winners.length > 1 ? ' split ' : ' won ') + usd(pp.amount)), nm ? h('i', null, 'with ' + inWords(nm)) : null]));
      });
    } else {
      V.winners.forEach(function (q) {
        var x = V.seats[q], got = x.got != null ? x.got : x.delta;
        add(won, h('p', null, [h('b', null, nameIn(V, q, nameOf) + (got != null ? ' won ' + usd(got) : ' won')), x.name ? h('i', null, 'with ' + inWords(x.name)) : !V.showdown && V.full ? h('i', null, 'when the others folded') : null]));
      });
    }
    add(top, won);
    if (V.pot != null) add(top, h('p', 'pk-hd-pot', ['Pot ', h('b', null, usd(V.pot))]));
    add(wrap, top);
    if (o.note) add(wrap, o.note);

    /* the players: the cards each is proven to have held, the seat, the stack the hand began with, the result */
    var pl = h('div', 'pk-hd-pl');
    add(pl, h('div', 'pk-hd-ph', [h('span', null, 'Players'), h('span', null, 'Stack'), h('span', null, 'Result')]));
    V.seats.forEach(function (x, i) {
      var dim = function () { return false; };
      var cardsN = x.cards ? cardsBox('pk-hd-hole', x.cards, 'S', function (c) { return !!x.five && V.winners.indexOf(i) >= 0 && x.five.indexOf(c) < 0; })
        : cardsBox('pk-hd-hole is-back' + (x.folded ? ' is-fold' : ''), [NO, NO], 'S', dim);
      var what = [seatWord(x.seat)];
      if (x.pos) what.push(x.pos);
      if (x.folded) what.push((x.timedOut ? 'ran out of time, folded ' : 'folded ') + FOLDED_ON[Math.max(0, x.foldStreet)]);
      else if (V.full && V.showdown) what.push(x.name ? ((x.got != null && x.got > 0n) || V.winners.indexOf(i) >= 0 ? 'won with ' : 'lost with ') + inWords(x.name) : V.winners.indexOf(i) >= 0 ? 'won' : 'lost at the showdown');
      else if (V.full && V.winners.indexOf(i) >= 0) what.push('won when the others folded');
      if (x.why === 'shown') what.push('showed after the hand');
      var nm = h('b', null, x.isMe ? 'You' : nameOf(x.player));
      if (!x.isMe && x.player) nm.title = short(x.player) + ' · ' + x.player;
      add(pl, h('div', 'pk-hd-p' + (x.isMe ? ' is-me' : '') + (x.folded ? ' is-fold' : ''), [cardsN, nm, h('span', 'pk-hd-stk', usd(x.stack)), moneyNode(x.delta), h('i', null, what.join(' · '))]));
    });
    add(wrap, pl);

    /* the action, street by street */
    if (V.full) {
      var act = h('div', 'pk-hd-act');
      V.streets.forEach(function (st) {
        var bc = st.k === 1 ? V.board.slice(0, 3) : st.k === 2 ? V.board.slice(3, 4) : st.k === 3 ? V.board.slice(4, 5) : [];
        var head = h('div', 'pk-hd-sh', [h('b', null, STREET[st.k]), st.k ? cardsBox('pk-hd-sc', bc.map(function (c) { return V.boardKnown ? c : NO; }), 'S') : null, st.k ? h('i', null, ['Pot ', h('span', null, usd(st.pot))]) : null]);
        var blk = h('div', 'pk-hd-st', head);
        st.lines.forEach(function (l) {
          var you = V.seats[l.i].isMe;
          add(blk, h('div', 'pk-hd-ln' + (you ? ' is-me' : ''), [h('b', null, nameIn(V, l.i, nameOf)), h('span', null, (VERB[l.verb] || [l.verb, l.verb])[you ? 1 : 0]), h('em', null, l.amount != null ? usd(l.amount) : '')]));
        });
        if (st.runout && !st.lines.length) add(blk, h('p', 'pk-hd-quiet', 'No more betting: a player is all in.'));
        add(act, blk);
      });
      var last = act.lastChild;
      if (V.uncalled && V.uncalled.amount > 0n) {
        var u = V.uncalled, at = null;
        V.streets.forEach(function (st, k) { if (st.lines.length) at = k; });
        var into = at != null ? act.children[at] : last;
        add(into, h('p', 'pk-hd-quiet', ['Uncalled ', h('b', null, usd(u.amount)), ' back to ' + (V.seats[u.i].isMe ? 'you' : nameOf(V.seats[u.i].player))]));
      }
      add(wrap, [h('h3', 'pk-label', 'Action'), act]);
    }
    add(body, wrap);
    body.scrollTop = 0;
    /* the keys, side by side: the Verify sheet (a hand this browser saw), the settle on the explorer */
    var keys = [];
    if (o.onVerify) { var vk = btn('sm-btn', 'Verify fairness', o.onVerify); vk.setAttribute('aria-label', 'Verify this hand’s fairness'); keys.push(vk); }
    if (o.explorer && V.tx) { var a = PK.link('sm-btn', 'See it on chain', o.explorer + '/tx/' + V.tx); a.target = '_blank'; a.rel = 'noopener'; keys.push(a); }
    foot.classList.toggle('pk-hd-two', keys.length === 2);
    add(foot, keys);
  }

  /* =====================================================================================================================
     READING A HAND: this browser's record when it holds the betting, else the game server, else the chain.
     c: { http (the room's server), rpc (P.rpcCaller), contract }, ref: { table, handId, tx, local, ev, at }
     ===================================================================================================================== */
  function load(c, ref) {
    var L = ref.local || null, mine = fromLocal(L);
    if (mine && mine.actions) return Promise.resolve(mine);
    var server = c.http ? PK.getJson(c.http + '/hand/' + Number(ref.table) + '/' + Number(ref.handId), 10000).then(function (r) { var x = fromServer(r); if (!x) throw new Error('no record'); return withLocal(x, L); }) : Promise.reject(new Error('no server'));
    return server.catch(function () { return fromTx(c, ref).then(function (x) { return withLocal(x, L); }); });
  }
  /* the chain: the settle transaction's input (the betting and the cards), its HandSettled event, its block's time */
  function fromTx(c, ref) {
    var tx = ref.tx || (ref.local && ref.local.tx);
    if (!c.rpc || !/^0x[0-9a-fA-F]{64}$/.test(String(tx || ''))) return Promise.reject(new Error('no transaction'));
    var E = P.chain.events.HandSettled;
    return c.rpc.rpc('eth_getTransactionByHash', [tx]).then(function (t) {
      if (!t || !t.input) throw new Error('no transaction');
      if (c.contract && low(t.to) !== low(c.contract)) throw new Error('not this table’s');
      var input = P.chain.decodeSettle2(t.input);
      if (Number(input.table) !== Number(ref.table) || Number(input.handId) !== Number(ref.handId)) throw new Error('another hand');
      if (ref.ev) return fromChain(ref.ev, input, ref.at || 0, tx);
      return c.rpc.rpc('eth_getTransactionReceipt', [tx]).then(function (rc) {
        var log = rc && (rc.logs || []).filter(function (l) { return l.topics && l.topics[0] === E.topic && low(l.address) === low(c.contract || l.address); })[0];
        if (!log) throw new Error('no event');
        var ev = E.parse(log), at = ref.at || (ref.local && ref.local.at) || 0;
        if (at || log.blockTimestamp) return fromChain(ev, input, at || parseInt(log.blockTimestamp, 16) * 1000, tx);
        return c.rpc.rpc('eth_getBlockByNumber', [rc.blockNumber, false]).then(function (b) { return fromChain(ev, input, b ? parseInt(b.timestamp, 16) * 1000 : 0, tx); }, function () { return fromChain(ev, input, 0, tx); });
      });
    });
  }

  window.ConfettiPokerHands = {
    fromServer: fromServer, fromChain: fromChain, fromLocal: fromLocal, withLocal: withLocal, read: read, load: load,
    row: row, rowOf: rowOf, details: details, backKey: backKey, card: card, cardsBox: cardsBox, moneyNode: moneyNode,
    when: when, dayWord: dayWord, clock: clock, NO: NO
  };
})();
