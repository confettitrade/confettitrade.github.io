/* confetti_ — roulette.js (games4)
   The roulette page (roulette.html, roulette.css, games.css, games2.css): a European wheel, one zero. One key under the
   thumb: Spin.

   THE TABLE is made for a thumb, not shrunk from a casino's. The numbers stand in two columns as a paper prints them (1 to
   18, 19 to 36), three to a row as on any table, every one a key of 44 px and more; the row that joins the two columns is
   shown again, faint (19 20 21 under the first, 16 17 18 over the second), so that every spot between two rows has its
   place. "What to bet on" chooses the kind: one number, or two, three, four or six together; the table then shows that
   kind's own keys where its chip lies on a table (the rule between two numbers, the end of a row, the point where four
   meet, the rule between two rows), each a whole cell's size. The outside bets are full keys. A press puts the chosen chip
   down; every bet is a chip on the table with its amount and a tag by the thumb (a press on the tag takes it off); Undo,
   Clear, and the layout stays for the next spin (or comes back with Repeat). The total and the most the spin can win are
   always in sight over the key.

   THE WHEEL is ours: ink on paper, drawn on one canvas, a ball with weight. The number is the game's (h_0 mod 37,
   gamesmath2.js): the ball is rolling while the bet goes to the chain, and from the moment the number is known its path
   leads there, losing speed as a ball does, dropping from the track and settling in that pocket. A press skips to it.

   The socket is gamesession.js's (live: the game server; demo: gamesdemo2.js in the page): a signed bet carries the chips,
   the table's limit the page showed, the commit the server gave and a seed of the browser's own; the draw comes back;
   "settled" shows the server's seed, and Fair? does the sum again. */
(function () {
  'use strict';

  var G = window.ConfettiGamesMath, M = window.ConfettiGames2, GSM = window.ConfettiGameSession, U = GSM.util, K = window.ConfettiGames2Kit, W = G.WIRE.roulette;
  var h = U.h, add = U.add, btn = U.btn, txt = U.txt, show = U.show, usd = U.usd, usdShort = U.usdShort, perf = U.perf, lsGet = U.lsGet, lsSet = U.lsSet, reduced = U.reduced;
  var from6 = K.from6, cents = K.cents;
  var LS = { chip: 'confetti.roulette.chip', kind: 'confetti.roulette.kind', last: 'confetti.roulette.last' };
  var UNIT = { game: 'roulette', name: 'roulette', unit: 'spin', Unit: 'Spin', units: 'spins', fixed: 'when the spin was taken', GS: null, cap: function () { return ST ? ST.cap : null; } };
  var QUICK = [0.1, 1, 5, 25, 100], MORE = [0.1, 0.5, 1, 2, 5, 10, 25, 50, 100, 250, 500, 1000], SAID_MS = 1700, TAU = Math.PI * 2;
  var PAYS = M.RL.PAYS;

  var el = {}, GS = null, OWED = null, ST = null, COL = null;
  /* the bets on the table, in the order they were first made: { kind, spot, c (cents) } */
  var P = { chip: 5, kind: 1, bets: [], undo: [], last: null, res: null, why: '', key: null, said: 0, spun: false };
  var SPIN = null, history = [], usedCommits = {}, early = {};

  /* ==== the table's spots: where each is, what it is called ==== */
  var BLOCKS = [], CELLS = {}, OUT = {}, CHIPS = {};
  /* a street (a row of three: street r holds 3r + 1 .. 3r + 3) lies in the first column's sheet at rows 1..6 (and the
     seventh, shown again, in its last row), in the second's at rows 1..6 (and the sixth, again, in its first) */
  function rowOf(b, r) { return b === 0 ? r + 1 : r - 5; }
  function streetsIn(b) { return b === 0 ? [0, 1, 2, 3, 4, 5, 6] : [5, 6, 7, 8, 9, 10, 11]; }
  function blocksOf(r) { return r < 5 ? [0] : r > 6 ? [1] : [0, 1]; }
  /* the rule between street r and r + 1: in which sheets, at which height (in rows from the sheet's top) */
  function ruleOf(r) { var out = []; if (r <= 5) out.push({ b: 0, v: r + 2 }); if (r >= 5) out.push({ b: 1, v: r - 4 }); return out; }
  /* where a bet's chip lies: [{ b (the sheet), u (0..3 across), v (0..8 down) }], or the key it lies on. As on any table:
     a number's own on the number (under its figure), two on the rule between them, three at the row's outer end on the
     sheet's edge, four where they meet, six on the edge at the rule between the two rows */
  function places(kind, spot) {
    var out = [], n, r, c, k;
    if (kind === 1) {
      n = spot;
      if (n === 0) return [{ b: 0, u: 2.12, v: 0.5 }];
      r = Math.floor((n - 1) / 3); c = (n - 1) % 3;
      blocksOf(r).forEach(function (b) { out.push({ b: b, u: c + 0.5, v: rowOf(b, r) + 0.7, cell: true }); });
      return out;
    }
    if (kind === 2) {
      if (spot < 3) return [{ b: 0, u: spot + 0.5, v: 1 }];
      if (spot <= 26) { r = Math.floor((spot - 3) / 2); c = (spot - 3) % 2; blocksOf(r).forEach(function (b) { out.push({ b: b, u: c + 1, v: rowOf(b, r) + 0.5 }); }); return out; }
      k = spot - 26; r = Math.floor((k - 1) / 3); c = (k - 1) % 3;
      return ruleOf(r).map(function (p) { return { b: p.b, u: c + 0.5, v: p.v }; });
    }
    if (kind === 3) {
      if (spot === 12) return [{ b: 0, u: 1, v: 1 }];
      if (spot === 13) return [{ b: 0, u: 2, v: 1 }];
      blocksOf(spot).forEach(function (b) { out.push({ b: b, u: 0, v: rowOf(b, spot) + 0.5 }); });
      return out;
    }
    if (kind === 4) {
      if (spot === 22) return [{ b: 0, u: 0, v: 1 }];
      r = Math.floor(spot / 2); c = spot % 2;
      return ruleOf(r).map(function (p) { return { b: p.b, u: c + 1, v: p.v }; });
    }
    if (kind === 5) return ruleOf(spot).map(function (p) { return { b: p.b, u: 0, v: p.v }; });
    return [{ key: OUT[kind + ':' + spot] }];
  }
  /* a bet in words: on its tag (short), in a sentence, for a reader */
  var ORD = ['first', 'second', 'third'];
  function nums(kind, spot) { return M.rlNumbers(kind, spot); }
  function tagName(kind, spot) {
    var a = nums(kind, spot);
    if (kind === 1) return String(spot);
    if (kind === 2 || (kind === 3 && spot >= 12) || kind === 4) return a.join('·');
    if (kind === 3 || kind === 5 || kind === 7 || kind === 10) return a[0] + '–' + a[a.length - 1];
    if (kind === 6) return a[0] + '…' + a[11];
    if (kind === 8) return spot ? 'Black' : 'Red';
    return spot ? 'Odd' : 'Even';
  }
  function sayName(kind, spot) {
    var a = nums(kind, spot);
    if (kind === 1) return 'number ' + spot;
    if (kind === 2) return a[0] + ' and ' + a[1];
    if (kind === 3 && spot >= 12) return a[0] + ', ' + a[1] + ' and ' + a[2];
    if (kind === 4) return a[0] + ', ' + a[1] + ', ' + a[2] + ' and ' + a[3];
    if (kind === 3 || kind === 5 || kind === 7 || kind === 10) return a[0] + ' to ' + a[a.length - 1];
    if (kind === 6) return 'the ' + ORD[spot] + ' column (' + a[0] + ' to ' + a[11] + ')';
    if (kind === 8) return spot ? 'black' : 'red';
    return spot ? 'odd' : 'even';
  }
  var KIND_WORD = [null, 'One number', 'Two numbers', 'Three in a row', 'Four that meet', 'Six in two rows', 'A column', 'A dozen', 'Red or black', 'Even or odd', 'Low or high'];
  function colorCls(n) { var c = M.rlColor(n); return c === 'red' ? ' is-red' : c === 'green' ? ' is-green' : ''; }

  /* ---- the sheets of numbers, the spots' keys over them, the outside keys ---- */
  function numKey(n, cls) {
    var b = btn('rl-n' + (cls ? ' ' + cls : '') + (M.RL.isRed[n] ? ' is-red' : ''), h('span', 'rl-fig', String(n)), function () { press(1, n); });
    b.setAttribute('aria-label', 'Number ' + n + (n ? ', ' + M.rlColor(n) : '') + '. Pays 35 to 1');
    b._n = n;
    (CELLS[n] || (CELLS[n] = [])).push(b);
    return b;
  }
  function spotKey(kind, spot, cls, box, inner) {
    var b = btn('rl-spot ' + cls, inner || h('i'), function () { press(kind, spot); });
    b.style.left = (box.x / 3 * 100) + '%'; b.style.top = (box.y / 8 * 100) + '%'; b.style.width = (box.w / 3 * 100) + '%'; b.style.height = (box.h / 8 * 100) + '%';
    b.setAttribute('aria-label', KIND_WORD[kind] + ': ' + sayName(kind, spot) + '. Pays ' + PAYS[kind] + ' to 1');
    b._k = kind; b._s = spot;
    /* the numbers it covers light while it is pressed */
    b.addEventListener('pointerdown', function () { lit(kind, spot, true); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { b.addEventListener(ev, function () { lit(kind, spot, false); }); });
    return b;
  }
  /* a spot's ring, at a point of its key (in parts of a hundred across and down) */
  function ringAt(x, y) { var m = h('i'); m.style.position = 'absolute'; m.style.left = x + '%'; m.style.top = y + '%'; m.style.margin = '-7.5px 0 0 -7.5px'; return m; }
  function buildTable() {
    [0, 1].forEach(function (b) {
      var blk = h('div', 'rl-block'), i, c, layers = {}, chipl = h('div', 'rl-chipl');
      /* (the corners of a sheet are round: the keys that lie in them are rounded with it) */
      if (b === 0) add(blk, numKey(0, 'is-zero is-end is-tl is-tr'));
      else for (c = 0; c < 3; c++) add(blk, numKey(16 + c, 'is-again' + (c === 2 ? ' is-end is-tr' : c === 0 ? ' is-tl' : '')));
      for (i = 0; i < 6; i++) for (c = 0; c < 3; c++) add(blk, numKey(3 * ((b ? 6 : 0) + i) + c + 1, c === 2 ? 'is-end' : ''));
      if (b === 0) for (c = 0; c < 3; c++) add(blk, numKey(19 + c, 'is-again' + (c === 2 ? ' is-end is-br' : c === 0 ? ' is-bl' : '')));
      else for (c = 0; c < 3; c++) (function (c) {
        var k = btn('rl-n is-col' + (c === 2 ? ' is-end is-br' : c === 0 ? ' is-bl' : ''), '2 to 1', function () { press(6, c); });
        k.setAttribute('aria-label', 'Column ' + (c + 1) + ': ' + nums(6, c)[0] + ' to ' + nums(6, c)[11] + ', every third number. Pays 2 to 1');
        k.addEventListener('pointerdown', function () { lit(6, c, true); });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { k.addEventListener(ev, function () { lit(6, c, false); }); });
        OUT['6:' + c] = k; add(blk, k);
      })(c);
      /* the spots of two, three, four and six numbers: one layer each, shown when its kind is chosen */
      [2, 3, 4, 5].forEach(function (kind) { var l = h('div', 'rl-spots'); l.hidden = true; layers[kind] = l; });
      var streets = streetsIn(b);
      streets.forEach(function (r, j) {
        var row = rowOf(b, r), next = j < streets.length - 1, v = row + 1;
        /* two side by side in a row; the row itself */
        for (c = 0; c < 2; c++) add(layers[2], spotKey(2, 3 + 2 * r + c, 'is-split', { x: c + 0.5, y: row, w: 1, h: 1 }));
        add(layers[3], spotKey(3, r, 'is-street', { x: 0, y: row, w: 3, h: 1 }, ringAt(0, 50)));
        if (!next) return;
        /* across the rule to the next row: two (one over the other), four (where they meet), six (both rows) */
        for (c = 0; c < 3; c++) add(layers[2], spotKey(2, 26 + 3 * r + c + 1, 'is-split', { x: c, y: v - 0.5, w: 1, h: 1 }));
        for (c = 0; c < 2; c++) add(layers[4], spotKey(4, 2 * r + c, 'is-corner', { x: c * 1.5, y: v - 0.5, w: 1.5, h: 1 }, ringAt(c ? 33.333 : 66.667, 50)));
        /* (the first and the last rule's keys reach to the sheet's end, so no strip of it is dead) */
        var first = j === 0, lastRule = j === streets.length - 2, top = first ? row : v - 0.5, bot = lastRule ? v + 1 : v + 0.5, at = (v - top) / (bot - top) * 100;
        var lk = spotKey(5, r, 'is-line', { x: 0, y: top, w: 3, h: bot - top }, ringAt(0, at));
        lk.style.setProperty('--rl-at', at + '%'); lk.style.setProperty('--rl-rows', String(1 / (bot - top)));
        add(layers[5], lk);
      });
      if (b === 0) {
        /* the zero's own, where they lie on a table: with 1, with 2, with 3 on the rule under it (and the zero's bar over
           each is their key too); 0-1-2 and 0-2-3 where the zero meets two numbers; 0-1-2-3 at the sheet's edge */
        for (c = 0; c < 3; c++) { add(layers[2], spotKey(2, c, 'is-bar', { x: c, y: 0, w: 1, h: 1 }, h('span'))); add(layers[2], spotKey(2, c, 'is-split', { x: c, y: 0.5, w: 1, h: 1 })); }
        add(layers[3], spotKey(3, 12, 'is-bar', { x: 0, y: 0, w: 1.5, h: 1 }, ringAt(66.667, 100)));
        add(layers[3], spotKey(3, 13, 'is-bar', { x: 1.5, y: 0, w: 1.5, h: 1 }, ringAt(33.333, 100)));
        add(layers[4], spotKey(4, 22, 'is-bar', { x: 0, y: 0, w: 3, h: 1 }, ringAt(0, 100)));
      }
      [2, 3, 4, 5].forEach(function (kind) { add(blk, layers[kind]); });
      add(blk, chipl);
      add(el.table, blk);
      BLOCKS.push({ el: blk, layers: layers, chipl: chipl });
    });
    /* the outside bets: red, black, even, odd; then the two halves and the three dozens */
    function out(kind, spot, label, cls) {
      var k = btn(cls || '', label, function () { press(kind, spot); });
      k.setAttribute('aria-label', KIND_WORD[kind] + ': ' + sayName(kind, spot) + '. Pays ' + PAYS[kind] + ' to 1');
      k.addEventListener('pointerdown', function () { lit(kind, spot, true); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { k.addEventListener(ev, function () { lit(kind, spot, false); }); });
      OUT[kind + ':' + spot] = k; add(el.out, k);
    }
    out(8, 0, [h('span', 'rl-sw is-red'), 'Red'], 'is-even'); out(8, 1, [h('span', 'rl-sw'), 'Black'], 'is-even'); out(9, 0, 'Even', 'is-even'); out(9, 1, 'Odd', 'is-even');
    out(10, 0, '1–18'); out(10, 1, '19–36'); out(7, 0, '1–12'); out(7, 1, '13–24'); out(7, 2, '25–36');
  }
  /* what to bet on: each key is the bet's own shape (the squares it covers, the chip where it lies) over what it pays */
  var SHAPES = [null,
    { r: [[11, 3, 12, 12]], c: [17, 9] },
    { r: [[5, 3, 12, 12], [17, 3, 12, 12]], c: [17, 9] },
    { r: [[2, 4, 10, 10], [12, 4, 10, 10], [22, 4, 10, 10]], c: [2, 9] },
    { r: [[8, 0, 9, 9], [17, 0, 9, 9], [8, 9, 9, 9], [17, 9, 9, 9]], c: [17, 9] },
    { r: [[5, 0, 8, 9], [13, 0, 8, 9], [21, 0, 8, 9], [5, 9, 8, 9], [13, 9, 8, 9], [21, 9, 8, 9]], c: [5, 9] }];
  function shapeSvg(kind) {
    var s = SHAPES[kind];
    return '<svg viewBox="0 0 34 18" aria-hidden="true" focusable="false">' + s.r.map(function (r) { return '<rect x="' + r[0] + '" y="' + r[1] + '" width="' + r[2] + '" height="' + r[3] + '" rx="1.5"/>'; }).join('') + '<circle cx="' + s.c[0] + '" cy="' + s.c[1] + '" r="3.1"/></svg>';
  }
  function buildKinds() {
    [1, 2, 3, 4, 5].forEach(function (kind) {
      var k = btn(null, null, function () { setKind(kind); });
      k.innerHTML = shapeSvg(kind);
      add(k, h('i', null, PAYS[kind] + ' to 1'));
      k.setAttribute('aria-label', KIND_WORD[kind] + ': pays ' + PAYS[kind] + ' to 1');
      k._k = kind; add(el.kinds, k);
    });
  }
  function setKind(kind) {
    if (busy()) return;
    P.kind = kind; lsSet(LS.kind, String(kind));
    Array.prototype.forEach.call(el.kinds.children, function (k) { k.setAttribute('aria-pressed', k._k === kind ? 'true' : 'false'); });
    BLOCKS.forEach(function (B, b) {
      [2, 3, 4, 5].forEach(function (k) { B.layers[k].hidden = k !== kind; });
      B.el.classList.toggle('is-combo', kind !== 1);
      B.el.classList.toggle('no-zero', kind === 5 && b === 0);
    });
    paintSay();
  }
  /* the numbers a bet covers, lit (and its outside key) */
  var LIT = {};
  function lit(kind, spot, on) {
    var k = kind + ':' + spot;
    if (on) LIT[k] = [kind, spot]; else delete LIT[k];
    paintLit();
  }
  function paintLit() {
    var onN = {}, k, n;
    for (k in LIT) nums(LIT[k][0], LIT[k][1]).forEach(function (x) { onN[x] = true; });
    for (n = 0; n <= 36; n++) (CELLS[n] || []).forEach(function (c) { c.classList.toggle('is-lit', !!onN[n]); });
  }
  function flash(kind, spot) { lit(kind, spot, true); setTimeout(function () { lit(kind, spot, false); }, 420); }

  /* ==== the bets ==== */
  function betOf(kind, spot) { for (var i = 0; i < P.bets.length; i++) if (P.bets[i].kind === kind && P.bets[i].spot === spot) return P.bets[i]; return null; }
  function totalC(list) { return (list || P.bets).reduce(function (a, b) { return a + b.c; }, 0); }
  function chipsBig(list) { return (list || P.bets).map(function (b) { return { kind: b.kind, spot: b.spot, stake: BigInt(b.c) * 10000n }; }); }
  function b6(v) { return v == null ? null : BigInt(Math.round(v * 100)) * 10000n; }
  /* the table's limits now: the status frame's (the limit, the house's room, the most a spin may stake) */
  function st() { return { cap: ST ? ST.cap : null, room: ST ? ST.room : null, maxBet: ST && ST.maxBet != null ? ST.maxBet : b6(GS.S.maxBet), floorBps: 10000 }; }
  function minChip() { return GS.S.minBet > 0 ? GS.S.minBet : 0.1; }
  function busy() { return !!SPIN && SPIN.phase !== 'said'; }
  /* may c cents more go on this spot now: '' or the reason, in the page's words */
  function canAdd(kind, spot, c) {
    var S = GS.S, s = st(), down = totalC(), chips = chipsBig(), v6 = BigInt(c) * 10000n, name = sayName(kind, spot);
    if (c < Math.round(minChip() * 100)) return 'The least a chip may be is ' + usd(minChip()) + '.';
    if (!betOf(kind, spot) && P.bets.length >= (ST ? ST.maxChips : M.RL.MAX_CHIPS)) return 'A spin carries ' + (ST ? ST.maxChips : M.RL.MAX_CHIPS) + ' bets at most. Add to one that is down, or take one off.';
    if (s.maxBet != null && BigInt(down + c) * 10000n > s.maxBet) return 'A spin may stake ' + usdShort(from6(s.maxBet)) + ' in all at most' + (down ? ': ' + usdShort(down / 100) + ' is down.' : '.');
    /* (a spin is never cut: the table's limit is the most these bets may win together, so a chip that would take a
       number's win over it is not put down) */
    var most = M.rlRoomFor(chips, kind, spot, s);
    if (most != null && v6 > most) {
      var m = U.floorCents(from6(most)), has = betOf(kind, spot), lim = M.limitNow(s), head = 'This table pays up to ' + (lim != null ? usdShort(U.floorCents(from6(lim))) : 'its limit') + ' on one spin: ';
      return m >= minChip() ? head + usd(m) + (has ? ' more' : '') + ' at most on ' + name + ' (it pays ' + PAYS[kind] + ' to 1).' : head + 'nothing ' + (has || down ? 'more ' : '') + 'fits on ' + name + ' (it pays ' + PAYS[kind] + ' to 1).';
    }
    if (S.bal != null && (down + c) / 100 > S.bal + 1e-9) return GS.holds() + ': not enough for ' + usdShort(c / 100) + ' more.';
    return '';
  }
  /* a press on a spot: the chosen chip goes down on it (or the reason it cannot) */
  function press(kind, spot) {
    if (busy()) return;
    if (!nums(kind, spot)) return;
    var c = Math.round(P.chip * 100), why = canAdd(kind, spot, c);
    if (why) { GS.say(why, false, 7000); paintAll(); return; }
    clearResult();
    var b = betOf(kind, spot);
    if (b) b.c += c; else { b = { kind: kind, spot: spot, c: c, isNew: true }; P.bets.push(b); }
    P.undo.push({ op: 'add', kind: kind, spot: spot, c: c });
    if (P.undo.length > 200) P.undo.shift();
    GS.say('');
    flash(kind, spot);
    K.buzz(0);
    b.bump = perf();
    paintAll();
  }
  function takeOff(bet) {
    if (busy()) return;
    var i = P.bets.indexOf(bet); if (i < 0) return;
    clearResult();
    P.bets.splice(i, 1);
    P.undo.push({ op: 'off', bet: { kind: bet.kind, spot: bet.spot, c: bet.c }, at: i });
    GS.say('');
    paintAll();
  }
  function undo() {
    if (busy()) return;
    var u = P.undo.pop(); if (!u) return;
    clearResult();
    if (u.op === 'add') { var b = betOf(u.kind, u.spot); if (b) { b.c -= u.c; if (b.c <= 0) P.bets.splice(P.bets.indexOf(b), 1); } }
    else if (u.op === 'off') P.bets.splice(Math.min(u.at, P.bets.length), 0, u.bet);
    else if (u.op === 'set') P.bets = u.was;
    GS.say('');
    paintAll();
  }
  function clearAll() {
    if (busy() || !P.bets.length) return;
    clearResult();
    P.undo.push({ op: 'set', was: P.bets });
    P.bets = [];
    GS.say('');
    paintAll();
  }
  /* the last spin's bets, down again */
  function repeat() {
    if (busy() || !P.last || !P.last.length) return;
    clearResult();
    P.undo.push({ op: 'set', was: P.bets });
    P.bets = P.last.map(function (b) { return { kind: b.kind, spot: b.spot, c: b.c, isNew: true }; });
    GS.say('');
    paintAll();
  }
  function clearResult() { if (P.res) { P.res = null; } }

  /* ==== a spin ==== */
  function freeCommit() { var c = GS.S.commits || [], i; for (i = 0; i < c.length; i++) if (!usedCommits[c[i]]) return c[i]; return null; }
  function spin() {
    var chips = chipsBig(), stake6 = M.rlStake(chips), nonce = GS.nextNonce(), commit = freeCommit();
    if (!commit || !chips.length) return;
    var seed = GS.playerSeed({ chips: chips }), cap6 = ST && ST.cap != null ? ST.cap : 0n;
    var bet = { player: GS.me(), chips: chips, payCap: cap6, commit: commit, playerSeed: seed, nonce: nonce };
    bet.sig = GS.sign('bet', bet);
    clearResult(); GS.say('');
    SPIN = { nonce: String(nonce), gameId: '', chips: chips, bets: P.bets.map(function (b) { return { kind: b.kind, spot: b.spot, c: b.c }; }), stake6: stake6, usd: totalC() / 100, commit: commit, playerSeed: seed,
      signed6: cap6, cap6: null, phase: 'sent', number: null, paid: false, contract: GS.S.demo ? 'demo' : String(GS.S.addr || '') };
    if (!GS.send(W.bet(bet))) { SPIN = null; GS.say('The connection dropped. Nothing was bet.', false, 5000); paintAll(); return; }
    usedCommits[commit] = true;
    P.last = SPIN.bets; lsSet(LS.last, JSON.stringify(P.last));
    P.spun = true;
    GS.showTable();
    wheelStart();
    paintAll();
  }
  function onOpened(m) {
    var s = SPIN;
    if (!s || s.nonce !== m.nonce) return;
    s.gameId = m.gameId; s.phase = 'open';
    if (m.payCap != null) s.cap6 = m.payCap;
    if (!s.paid) { s.paid = true; GS.demoMove(-s.usd); GS.spent(s.usd); }
    paintForm();
    if (early[m.gameId]) { var r = early[m.gameId]; delete early[m.gameId]; onDraw(r); }
  }
  function onDraw(raw) {
    var d = W.draw(raw), s = SPIN;
    /* a spin's draw that came before its "opened": kept until the spin has its number (a server may not send in order) */
    if (s && !s.gameId && d.gameId) { early[d.gameId] = raw; return; }
    if (!s || d.gameId !== s.gameId || s.number != null || !(d.number >= 0 && d.number <= 36)) return;
    s.number = d.number;
    /* what the chips return on that number, and the table's limit on it: this page's own sum (the server's follows in "settled") */
    var cap6 = s.cap6 != null ? s.cap6 : s.signed6 > 0n ? s.signed6 : null, rp = M.rlReturns(s.chips, s.number), c = M.capCut(rp, s.stake6, cap6);
    s.rule6 = rp; s.pay6 = c.payout; s.cut = K.cutOf(c, cap6); s.capUsd = cap6 != null ? from6(cap6) : null;
    s.wins = {}; M.rlWins(s.chips, s.number).forEach(function (w) { s.wins[w.kind + ':' + w.spot] = from6(w.returns); });
    s.phase = 'known';
    wheelLand(s.number);
    paintKey(); paintSay();
  }
  /* the ball is in its pocket: the number is said, the money moves */
  function landed() {
    var s = SPIN;
    if (!s || s.phase !== 'known') return;
    s.phase = 'said';
    /* (said to the cent below what is paid; the record keeps the payout whole, to the millionth: games2.js) */
    var pay = K.floor6(s.pay6), net = cents(pay - s.usd), n = s.number;
    K.payDemo(GS, s.pay6);
    if (GS.S.demo && GS.demoRefill(Math.max(s.usd, minChip()))) GS.say(GS.refillWords(), true, 6000);
    var res = words(s, pay, net);
    var R = P.res = { number: n, wins: s.wins, pay: pay, net: net, words: res, cut: s.cut, gameId: s.gameId, usd: s.usd, at: perf(), mult: s.usd > 0 ? from6(s.rule6) / s.usd : 0, marks: true };
    setTimeout(function () { if (P.res === R && R.marks) { R.marks = false; paintAll(); } }, 3400);
    P.said = perf();
    record(s, pay, net, res);
    if (!GS.S.demo) GS.readSoon();
    live(res.say);
    /* the moment scales with the win: from ten times the stake the flip's paper flies and the win is said on a card */
    if (P.res.mult >= 10 && net > 0) {
      var lv = K.bigLevel(P.res.mult), r = el.stage.getBoundingClientRect(), wr = el.wheel.getBoundingClientRect();
      K.burst(wr.left + wr.width / 2, wr.top + wr.height * 0.45, lv);
      K.bigCard(el.wheel.hidden ? el.stage : el.wheel, '+' + usd(cents(net + (s.cut ? s.cut.owed : 0))), n + ' ' + M.rlColor(n) + (s.bets.length === 1 ? ' · ' + PAYS[s.bets[0].kind] + ' to 1' : ''), lv, 2600);
      K.buzz(Math.max(0.3, lv));
      WH.hold = 2700;
      void r;
    }
    paintAll();
    setTimeout(function () { if (SPIN === s) { SPIN = null; paintAll(); } }, SAID_MS);
  }
  /* the result in plain words: the line over the key, the key itself, the list */
  function words(s, pay, net) {
    var n = s.number, head = n + (n ? ' ' + M.rlColor(n) : '') + '. ', stake = usdShort(s.usd);
    if (s.cut) {
      var o = K.owedWords(UNIT, n + (n ? ' ' + M.rlColor(n) : ''), s.gameId, s.cut, net);
      o.net = net; o.small = n + (n ? ' ' + M.rlColor(n) : ''); o.owed = s.cut.owed;
      return o;
    }
    var say, key, line;
    if (net > 0) { say = head + 'You win ' + usd(net) + '.'; key = 'You win ' + usd(net); line = head + 'You won ' + usd(net) + '.'; }
    else if (pay > 0 && net === 0) { say = head + 'Even: your ' + stake + ' is back.'; key = 'Even: ' + stake + ' back'; line = head + 'Even: your ' + stake + ' came back.'; }
    else if (pay > 0) { say = head + usdShort(pay) + ' comes back of your ' + stake + '.'; key = usdShort(pay) + ' back'; line = head + usdShort(pay) + ' came back of your ' + stake + '.'; }
    else { say = head + 'Not this time: your ' + stake + ' stays with the house.'; key = 'Not this time'; line = head + 'The house took ' + usd(s.usd) + '.'; }
    return { say: say, short: say, key: key, line: line, net: net, small: n + (n ? ' ' + M.rlColor(n) : '') };
  }
  function record(s, pay, net, res) {
    var r = { gameId: s.gameId, nonce: s.nonce, at: Date.now(), contract: s.contract, usd: s.usd, bets: s.bets, number: s.number, pay: pay, pay6: String(s.pay6), net: net, commit: s.commit, playerSeed: s.playerSeed, serverSeed: s.serverSeed || '',
      capUsd: s.capUsd, cut: s.cut, chainCut: s.chainCut || null, what: s.cut ? s.number + ' ' + M.rlColor(s.number) + ' on ' + usdShort(s.usd) + ' of bets' : '', res: { say: res.say, short: res.short, line: res.line, key: res.key, small: res.small, net: net }, isNew: true, v: 1 };
    history.unshift(r);
    if (history.length > 40) history.length = 40;
    if (r.cut) OWED.keep(r);
    paintList(); paintLast();
  }
  function onSettled(m, raw) {
    var s = SPIN && SPIN.gameId === m.gameId ? SPIN : null, r = history.filter(function (x) { return x.gameId === m.gameId && !x.kept; })[0];
    var chain = m.capped ? { owed: from6(m.capped.shortfall), paid: from6(m.capped.paidProfit), rule: from6(m.capped.ruleProfit) } : null;
    if (s) { s.serverSeed = m.serverSeed; s.chainCut = chain; if (m.payCap != null && s.cap6 == null) s.cap6 = m.payCap; }
    if (r) { r.serverSeed = m.serverSeed; if (chain) r.chainCut = chain; r.v++; OWED.update(r); if (FAIR.sh && FAIR.sh.isOpen && FAIR.id === r.gameId) fillFair(); paintList(); }
    /* a payout the page did not work out the same way is said at once (it never happens when the seeds are honest) */
    var mine = s && s.pay6 != null ? s.pay6 : r && r.pay6 != null ? BigInt(r.pay6) : r ? BigInt(Math.round(r.pay * 100)) * 10000n : null;
    if (mine != null && m.payout != null && m.payout !== mine) GS.say('The server paid ' + usd(from6(m.payout)) + ' for that spin: Fair? shows the check.', false, 9000);
    void raw;
  }
  function onRefused(m) {
    var s = SPIN;
    if (!s || s.gameId || (m.nonce && m.nonce !== s.nonce)) return;
    SPIN = null;
    if (s.paid) GS.demoMove(s.usd);
    if (!GS.S.demo) GS.readSoon();
    wheelStop();
    GS.say(refusedWords(m.why, m), false, 9000);
    paintAll();
  }
  /* the game server's reasons (GAMES_SPEC_ADDENDA.md H, J.7), in the page's words. Nothing was taken in any of them. */
  function refusedWords(why, m) {
    var w = String(why || '').toLowerCase(), s = st(), c = K.refusedCommon(UNIT, why), most = m && m.maxStake != null ? U.floorCents(from6(M.big(m.maxStake))) : null;
    if (c) return c;
    if (w === 'stake over the maximum') return 'A spin may stake ' + (s.maxBet != null ? usdShort(from6(s.maxBet)) : 'less') + ' in all at most. Nothing was taken.';
    /* (the server names the largest whole stake of the same chips, each scaled alike, that fits now) */
    if (w.indexOf('the house cannot cover') === 0) return 'The house cannot cover those bets right now: ' + (most > 0 ? 'the same bets fit up to ' + usd(most) + ' in all' : 'make one smaller') + '. Nothing was taken.';
    if (w === 'no such bet') return 'One of those bets is not one the table has. Nothing was taken.';
    if (w === 'too many chips') return 'Too many bets for one spin. Nothing was taken.';
    return 'The game server did not take that spin. Nothing left your wallet.';
  }

  /* ==== what may be spun, and why not ==== */
  function profits() { return M.rlProfits(chipsBig()); }
  function problem() {
    var S = GS.S, t = totalC() / 100, s = st();
    if (S.moved) return { key: 'Reload the page', why: S.notice };
    if (S.paused) return { key: 'The table is paused', why: S.notice || 'The table is closed for a moment.' };
    if (!P.bets.length) return { key: 'Place a bet', why: '', empty: true };
    var pr = profits();
    if (s.maxBet != null && pr.stake > s.maxBet) return { key: 'The most is ' + usdShort(from6(s.maxBet)), why: 'A spin may stake ' + usdShort(from6(s.maxBet)) + ' in all at most. Take a bet off.' };
    if (!M.limitFor(pr.max, s).ok) { var lim6 = M.limitNow(s); return { key: 'Over the table’s limit', why: 'This table pays up to ' + usdShort(U.floorCents(from6(lim6))) + ' on one spin; these bets can win ' + usd(from6(pr.max)) + '. Take one off, or make one smaller.' }; }
    if (S.bal != null && t > S.bal + 1e-9) return { key: 'Not enough USDC', why: GS.holds() + '.', funds: true };
    if (!(S.demo && !S.walk) && S.account && GS.room() + 1e-9 < t && S.bal != null && S.bal >= t) return { key: 'Set up to play', why: 'This device\'s set-up does not cover ' + usdShort(t) + ' more. One sheet sets it up again.', act: 'setup' };
    return null;
  }
  /* (the table's limit: no line of its own. A spin is never cut, so no bets on the table can win more than the limit:
     a chip that would is not put down, and says why: canAdd) */
  function beside() { return !!(el.root && el.root.classList.contains('is-beside')); }
  /* a quick chip that does not fit now, in words (said when its quiet key is pressed); '' when it fits */
  function chipWhy(v) {
    var S = GS.S, s = st(), down = totalC() / 100;
    if (v < minChip() - 1e-9) return 'The least a chip may be is ' + usd(minChip()) + '.';
    if (s.maxBet != null && v > from6(s.maxBet) + 1e-9) return 'A spin may stake ' + usdShort(from6(s.maxBet)) + ' in all at most.';
    if (S.bal != null && v > S.bal - down + 1e-9) return (down ? GS.holds() + ', and ' + usdShort(down) + ' is down' : GS.holds()) + ': not enough for a ' + usdShort(v) + ' chip.';
    return '';
  }

  /* ==== painting ==== */
  function keyState() {
    var S = GS.S, s = SPIN, g, pr;
    if (!S.booted) return { label: 'One moment…', busy: true };
    if (S.busy) return { label: S.busy, busy: true };
    if (s && (s.phase === 'sent' || s.phase === 'open')) return { label: 'The ball is rolling…', busy: true };
    if (s && s.phase === 'known') return { label: 'Skip', act: 'skip', ghost: true };
    if (s && s.phase === 'said') return { label: P.res.words.key, said: P.res.net > 0 || P.res.cut ? 'won' : P.res.pay > 0 ? 'even' : 'lost' };
    if ((g = GS.gate())) return { label: g.label, act: g.act, busy: !!g.busy, why: g.why || '' };
    if (S.netDown) return { label: 'Reconnecting…', busy: true };
    if ((pr = problem())) return { label: pr.key, dis: !pr.act, act: pr.act, why: pr.why || '', empty: !!pr.empty };
    if (!freeCommit()) return { label: 'One moment…', busy: true };
    return { label: (P.spun ? 'Spin again ' : 'Spin ') + usdShort(totalC() / 100), act: 'spin' };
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
    var S = GS.S, s = S.say, sp = SPIN, text = '', cls = '', share = false, owe = false, oc, R = P.res, n = P.bets.length;
    if (s) { text = s.text; cls = s.ok ? 'is-ok' : 'is-bad'; }
    else if (sp && sp.phase !== 'said') { text = 'No more bets: the ball is rolling.'; cls = 'is-ok'; }
    else if (R && R.cut) { text = window.innerWidth < 375 ? R.words.short : R.words.say; cls = 'is-won'; owe = true; }
    else if (R && (sp || perf() - R.at < 60000)) {
      text = R.words.say; cls = R.net > 0 ? 'is-won' + (R.mult >= 10 ? ' is-big' : '') : 'is-ok'; share = R.net > 0 && R.mult >= 5;
      if (R.mult >= 10 && R.net > 0) text = R.number + ': you win ' + usd(R.net) + '.';
    }
    else if (P.why) { text = P.why; cls = 'is-bad'; }
    else if (GS.gate() && (text = GS.setupWords())) cls = 'is-ok';      /* (the key asks for the set-up: the line says what that is) */
    /* (no line of the limit here: nothing on the table can win more than it, canAdd saw to that) */
    else if (n) {
      var pr = profits(), t = totalC() / 100, b0 = P.bets[0];
      text = n === 1 ? [h('b', null, usdShort(t)), ' on ' + sayName(b0.kind, b0.spot) + ' pays ' + PAYS[b0.kind] + ' to 1: it can win ', h('b', null, usdShort(from6(pr.max))), '.']
        : [h('b', null, usdShort(t)), ' on ' + n + ' bets. The most it can win is ', h('b', null, usdShort(from6(pr.max))), '.'];
      cls = 'is-ok';
    }
    else if ((text = GS.setupWords())) cls = 'is-ok';
    else if (S.notice) { text = S.notice; cls = 'is-ok'; }
    else if (S.booted && !GS.gate()) { text = HINT[P.kind].replace('%s', usdShort(P.chip)); cls = 'is-ok'; }
    el.say.textContent = '';
    add(el.say, text);
    el.say.className = 'sm-say gm-say ' + cls + (owe ? ' is-owed' : '');
    show(el.share, share && !owe && !!window.ConfettiShare);
    show(el.owe, owe);
  }
  var HINT = [null, 'Press the table to put a %s chip down.', 'Press between two numbers: %s on both.', 'Press a row: %s on its three numbers.', 'Press where four numbers meet: %s on them.', 'Press between two rows: %s on all six.'];
  /* the chips on the table: one where each bet lies (twice when its place shows twice), with its amount. For a moment
     after the ball lands the chips that won are green and the others faint; then they are simply the bets that stand
     for the next spin */
  function marks() { return P.res && P.res.marks ? P.res : null; }
  function paintChipsOn() {
    var want = {}, R = marks(), list = P.bets, lifted = {};
    list.forEach(function (b) {
      var k = b.kind + ':' + b.spot, word = K.chipWord(b.c / 100), cls = 'g4-chip' + (word.length > 3 ? ' is-long' : '') + (R ? (R.wins[k] != null ? ' is-won' : ' is-lost') : '');
      if (b.kind === 1 && b.spot > 0) lifted[b.spot] = true;
      want[k] = true;
      var c = CHIPS[k];
      if (!c) {
        c = CHIPS[k] = places(b.kind, b.spot).map(function (p) {
          var n = h('span', 'g4-chip is-new', word);
          n.setAttribute('aria-hidden', 'true');
          if (p.key) p.key.appendChild(n);
          else { n.style.left = (p.u / 3 * 100) + '%'; n.style.top = (p.v / 8 * 100) + '%'; BLOCKS[p.b].chipl.appendChild(n); }
          return n;
        });
        cls += ' is-new';
      } else if (b.bump && b.bump !== c._bump && !reduced()) c.forEach(function (n) { n.animate([{ transform: 'translateY(-5px) scale(1.18)' }, { transform: 'none' }], { duration: 160, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.25)' }); });
      c._bump = b.bump;
      c.forEach(function (n) { if (n.textContent !== word) n.textContent = word; if (n.className !== cls) n.className = cls; });
    });
    Object.keys(CHIPS).forEach(function (k) { if (!want[k]) { CHIPS[k].forEach(function (n) { n.remove(); }); delete CHIPS[k]; } });
    /* a number with its own chip on it: its figure steps up to make room. The number the ball landed on: inked until the
       next press; the outside keys it is in, marked */
    var hit = P.res ? P.res.number : null, n2;
    for (n2 = 0; n2 <= 36; n2++) (CELLS[n2] || []).forEach(function (c) { c.classList.toggle('is-hit', n2 === hit); c.classList.toggle('has-chip', !!lifted[n2]); });
    Object.keys(OUT).forEach(function (k) { var p = k.split(':'); OUT[k].classList.toggle('is-hit', hit != null && M.rlCovers(Number(p[0]), Number(p[1]), hit)); });
  }
  /* your bets as tags by the thumb, the newest first: a press takes one off */
  var TAGS = new WeakMap();
  function paintSlip() {
    var box = el.tags, R = marks(), lock = busy(), list = P.bets.slice().reverse();
    if (!list.length) {
      box.textContent = '';
      add(box, h('span', null, P.last && P.last.length ? 'The table is clear.' : 'Your bets show here.'));
    } else {
      Array.prototype.slice.call(box.children).forEach(function (n) { if (!n._bet || list.indexOf(n._bet) < 0) box.removeChild(n); });
      list.forEach(function (b, i) {
        var n = TAGS.get(b), k = b.kind + ':' + b.spot, sig = b.c + '|' + (R ? (R.wins[k] != null ? 'w' : 'l') : '');
        if (!n) {
          n = btn('rl-tag' + (b.isNew ? ' is-new' : ''), null, function () { takeOff(b); });
          n._bet = b; TAGS.set(b, n); b.isNew = false;
        }
        if (n._sig !== sig) {
          n._sig = sig; n.textContent = '';
          var won = R && R.wins[k] != null;
          add(n, [h('b', b.kind === 1 ? colorCls(b.spot).trim() : '', tagName(b.kind, b.spot)), h('i', null, won ? '+' + usdShort(cents(R.wins[k] - b.c / 100)) : usdShort(b.c / 100)), R ? null : h('em', null, '×')]);
          n.classList.toggle('is-won', !!won); n.classList.toggle('is-lost', !!R && !won);
          n.setAttribute('aria-label', usdShort(b.c / 100) + ' on ' + sayName(b.kind, b.spot) + '. Take it off');
        }
        n.disabled = lock;
        if (box.children[i] !== n) box.insertBefore(n, box.children[i] || null);
      });
    }
    el.undo.disabled = lock || !P.undo.length;
    var rep = !P.bets.length && P.last && P.last.length;
    txt(el.clear, rep ? 'Repeat' : 'Clear');
    el.clear.disabled = lock || (!P.bets.length && !rep);
    el.clear.setAttribute('aria-label', rep ? 'Put the last spin\'s bets down again' : 'Take every bet off');
  }
  function paintChipKeys() {
    var lock = busy(), quick = QUICK.some(function (v) { return Math.abs(v - P.chip) < 0.005; });
    Array.prototype.forEach.call(el.chips.children, function (b) {
      if (b === el.other) return;
      var v = Number(b.getAttribute('data-usd')), w = lock ? '' : chipWhy(v);
      b.setAttribute('aria-pressed', Math.abs(v - P.chip) < 0.005 && !w ? 'true' : 'false');
      b.disabled = lock; b._why = w; b.classList.toggle('is-over', !!w);
      if (w) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
    });
    txt(el.other, quick ? 'Other' : usdShort(P.chip));
    txt(el.chipKey, P.chip < 1 ? Math.round(P.chip * 100) + '¢' : usdShort(P.chip));
    el.chipKey.disabled = lock;
    el.other.classList.toggle('is-set', !quick);
    el.other.setAttribute('aria-pressed', quick ? 'false' : 'true');
    el.other.disabled = lock;
    Array.prototype.forEach.call(el.kinds.children, function (k) { k.disabled = lock; });
  }
  function paintForm() {
    var S = GS.S, pr = problem(), s = st();
    el.root.classList.toggle('is-playing', busy());
    /* (the place of a limit's sentence beside the key stays empty: a spin is never cut) */
    el.cap.textContent = '';
    show(el.cap, false);
    /* one line from the live table: what a spin may stake and what the house covers now */
    var lk = [s.maxBet, s.room, s.cap, S.minBet].join('|');
    if (lk !== P.lineKey) {
      P.lineKey = lk;
      el.line.textContent = '';
      add(el.line, ['A chip from ', h('b', null, usd(minChip())), '; a spin stakes ', h('b', null, s.maxBet != null ? usdShort(from6(s.maxBet)) : '$1,000'), ' in all at most.']);
      var lim = M.limitNow(s);
      if (lim != null) add(el.line, [' This table pays up to ', h('b', null, usdShort(U.floorCents(from6(lim)))), ' on one spin: bets that could win more together are not taken.']);
    }
    GS.walletLine(el.wallet, pr && pr.funds ? 'Not enough for ' + usdShort(totalC() / 100) + ' of bets.' : '');
  }
  function paintLast() {
    var box = el.last, list = history.filter(function (r) { return !r.kept; }).slice(0, 7);
    box.textContent = '';
    list.forEach(function (r) { add(box, h('b', colorCls(r.number).trim(), String(r.number))); });
  }
  var ROWS = new WeakMap();
  function paintList() {
    K.paintLive(GS, el.liveDot, el.liveWord);
    K.paintRows(el.list, history, rowFor, 'Your spins show here, each with its check.', ROWS);
  }
  function rowFor(r) {
    var owed = r.cut ? (r.chainCut || r.cut).owed : 0, n = r.bets.length, b0 = r.bets[0];
    var what = n === 1 ? usd(r.usd) + ' on ' + sayName(b0.kind, b0.spot) : usd(r.usd) + ' on ' + n + ' bets';
    var node = btn('gm-row' + (r.isNew ? ' is-new' : '') + (owed ? ' is-owed' : ''), [h('span', 'gm-row-t', [h('b', null, 'You · ' + what), h('i', null, r.number + (r.number ? ' ' + M.rlColor(r.number) : '') + (owed ? ' · spin ' + r.gameId : ''))]),
      h('span', 'gm-row-r', [h('b', r.net > 0 || owed ? 'sm-up' : 'sm-mute', r.net > 0 || owed ? '+' + usd(cents(r.net + owed)) : r.net < 0 ? (r.pay > 0 ? usd(r.pay) + ' back' : 'Lost ' + usd(-r.net)) : 'Even'), owed ? h('i', 'g4-owed', usd(owed) + ' owed by hand') : h('i', null, 'spin ' + r.gameId)]), h('span', 'gm-row-go', '›')], function () { openFair(r.gameId); });
    node.setAttribute('aria-label', 'Spin ' + r.gameId + ': ' + r.number + (owed ? ', ' + usd(owed) + ' owed by hand' : '') + '. Check it');
    return node;
  }
  function live(s) { txt(el.live, s); }
  function paintAll() {
    if (!GS.S.booted) { paintKey(); return; }
    GS.paintTop(); GS.paintMode(); paintChipsOn(); paintSlip(); paintChipKeys(); paintForm(); paintKey(); paintSay();
    GS.gameLink(el.gameLink); K.more(el.root, el.main);
  }
  /* ==== the table's size on a phone: the rows as tall as the screen leaves (44 px at the least, 52 at the most), so the
     numbers, the outside keys and the bar are all in sight where they can be. The bar always keeps the room of two rows
     of words over its key (games2.css), so a sentence of two never covers the lowest keys. Where the screen is short
     of that by a few pixels the table's parts stand closer; a phone too short even so with the row of chips in the bar
     gets the chip as one key beside the bets (it opens the sizes); one too short for that scrolls, and there the bar's
     edge falls between two rows, never through one: the outside keys a whole row over the bar or all under it, the
     numbers in whole rows a little taller. ==== */
  function fit() {
    var root = el.root, stage = el.stage, out = el.out;
    if (out.style.marginTop) out.style.marginTop = '';
    if (out.style.rowGap) out.style.rowGap = '';
    if (window.innerWidth >= 641) { root.classList.remove('is-tight'); root.classList.remove('is-close'); stage.style.removeProperty('--rl-row'); return; }
    var sayr = el.say.parentNode, row = 44, bottom = 0, i;
    /* (the row's height in one way of standing: the parts closer or not, the chips in the bar or as one key; air: the
       pixels kept between the lowest keys and the bar) */
    function rowsAt(close, tight, air) {
      root.classList.toggle('is-close', close); root.classList.toggle('is-tight', tight);
      var minH = parseFloat(getComputedStyle(sayr).minHeight) || 0, top = stage.getBoundingClientRect().top + el.main.scrollTop;
      bottom = el.cta.getBoundingClientRect().top + Math.max(0, sayr.offsetHeight - minH);
      var rest = el.kinds.offsetHeight + out.offsetHeight + (parseFloat(getComputedStyle(el.table).marginTop) || 0) + (parseFloat(getComputedStyle(out).marginTop) || 0);
      return Math.floor((bottom - top - rest - air) / 8);
    }
    var ways = [[false, false, 9], [true, false, 5], [true, true, 9]];
    for (i = 0; i < ways.length; i++) { row = rowsAt(ways[i][0], ways[i][1], ways[i][2]); if (row >= 44) break; }
    if (row >= 44) { stage.style.setProperty('--rl-row', Math.min(52, row) + 'px'); return; }
    /* too short even so: it scrolls */
    stage.style.setProperty('--rl-row', '44px');
    var tTop = el.table.getBoundingClientRect().top + el.main.scrollTop, room = bottom - 3 - tTop, n = Math.floor(room / 44);
    if (n < 8) { stage.style.setProperty('--rl-row', Math.min(56, Math.floor(room / n * 100) / 100) + 'px'); return; }      /* (whole rows of numbers over the bar) */
    var keys = out.querySelectorAll('button'), first = keys[0], last = keys[keys.length - 1];
    if (!first || !last) return;
    var r1 = first.getBoundingClientRect(), r2 = last.getBoundingClientRect(), sc = el.main.scrollTop;
    if (r1.bottom + sc + 3 <= bottom) { if (r2.top !== r1.top && r2.bottom + sc + 3 > bottom) out.style.rowGap = Math.ceil(bottom + 2 - (r2.top + sc) + (parseFloat(getComputedStyle(out).rowGap) || 0)) + 'px'; }
    else {
      /* not one row of the outside keys fits: the numbers take the height, the outside keys begin under the bar */
      stage.style.setProperty('--rl-row', Math.min(52, Math.floor(room / 8)) + 'px');
      out.style.marginTop = Math.ceil(bottom + 2 - (el.table.getBoundingClientRect().bottom + sc)) + 'px';
    }
  }

  /* ==== THE WHEEL ====
     Three layers, so a frame costs the page next to nothing (a slow phone keeps its 60): the bowl stands still on a
     canvas of its own (WH.bw), drawn once; the head turns as one piece on another, drawn once and turned by the browser
     (WH.hd, a CSS transform); only the ball and the number in the middle are drawn anew each frame (WH.cv, on top). */
  var WH = { cv: null, c: null, box: null, bw: null, hd: null, size: 0, dpr: 1, R: 0, rh: 0, head: null, bowl: null, ball: null, raf: 0, on: false, a: 0, b: 0, last: 0, phase: 'idle', plan: null, n: null, restAt: 0, hold: 1500, closing: 0, font: '' };
  var W_WHEEL = TAU * 0.3, W_BALL = TAU * 1.15;      /* the wheel turns one way, the ball rolls the other (radians a second) */
  function sprite(w, hh, dpr, draw, into) {
    var cv = into || document.createElement('canvas');
    cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(hh * dpr);
    var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); draw(c);
    cv._w = w; cv._h = hh;
    return cv;
  }
  /* the wheel's size: as big as the part of the table in sight lets it be with the page at its top, and the same
     wherever the page has been scrolled to since (it stands in the middle of what is in sight), so its pictures are
     drawn once; smaller only where less than that is in sight */
  function sizeWheel() {
    var sr = el.stage.getBoundingClientRect(), mr = el.main.getBoundingClientRect(), bottom = beside() || window.innerWidth >= 641 ? window.innerHeight : el.cta.getBoundingClientRect().top, sc = el.main.scrollTop || 0;
    var top = Math.max(sr.top, mr.top), visH = Math.max(200, Math.min(sr.bottom, bottom) - top - 4), room = Math.max(200, Math.min(sr.bottom + sc, bottom) - Math.max(sr.top + sc, mr.top) - 4);
    var size = Math.round(Math.max(200, Math.min(sr.width + 4, room - 12, visH - 12, 440)));
    el.wheel.style.top = Math.round(top - sr.top - 4) + 'px'; el.wheel.style.height = Math.round(visH + 4) + 'px';
    if (size === WH.size && WH.head) return;
    var dpr = Math.min(3, window.devicePixelRatio || 1), R = size / 2 - 8, rh = R * 0.9;
    WH.size = size; WH.dpr = dpr; WH.R = R; WH.rh = rh;
    WH.box.style.width = size + 'px'; WH.box.style.height = size + 'px';
    WH.cv.style.width = size + 'px'; WH.cv.style.height = size + 'px';
    WH.cv.width = Math.round(size * dpr); WH.cv.height = Math.round(size * dpr);
    var cx = size / 2, step = TAU / 37, C = COL;
    /* the bowl: the paper ring the ball rolls on, standing still */
    WH.bowl = sprite(size, size, dpr, function (c) {
      c.save(); c.shadowColor = 'rgba(42, 37, 32, 0.36)'; c.shadowBlur = 12; c.shadowOffsetY = 5;
      c.beginPath(); c.arc(cx, cx, R, 0, TAU); c.fillStyle = C.ink; c.fill(); c.restore();
      c.beginPath(); c.arc(cx, cx, R - 2, 0, TAU); c.fillStyle = C.raised; c.fill();
      var g = c.createRadialGradient(cx, cx, rh, cx, cx, R - 2);
      g.addColorStop(0, 'rgba(42, 37, 32, 0.16)'); g.addColorStop(0.45, 'rgba(42, 37, 32, 0.03)'); g.addColorStop(1, 'rgba(42, 37, 32, 0.10)');
      c.beginPath(); c.arc(cx, cx, R - 2, 0, TAU); c.fillStyle = g; c.fill();
    }, WH.bw);
    WH.bw.style.width = size + 'px'; WH.bw.style.height = size + 'px';
    /* the head: the numbers in the wheel's order, each over its pocket, turning as one piece */
    var hs = Math.ceil(rh * 2 + 4), hc = hs / 2, fs = Math.max(11, rh * 0.135);
    WH.font = '600 ' + fs.toFixed(1) + 'px "Soehne Schmal", ' + C.font;
    WH.head = sprite(hs, hs, dpr, function (c) {
      var i, n, a0;
      for (i = 0; i < 37; i++) {
        n = M.RL.WHEEL[i]; a0 = -Math.PI / 2 + (i - 0.5) * step;
        var col = n === 0 ? C.pos : M.RL.isRed[n] ? C.neg : C.ink, deep = n === 0 ? '#256240' : M.RL.isRed[n] ? '#963a47' : '#191613';
        c.beginPath(); c.moveTo(hc, hc); c.arc(hc, hc, rh, a0, a0 + step); c.closePath(); c.fillStyle = col; c.fill();
        c.beginPath(); c.moveTo(hc, hc); c.arc(hc, hc, rh * 0.74, a0, a0 + step); c.closePath(); c.fillStyle = deep; c.fill();
      }
      /* the frets between the pockets, and the fine rules between the numbers */
      c.strokeStyle = 'rgba(253, 250, 243, 0.55)'; c.lineWidth = 0.8;
      for (i = 0; i < 37; i++) { a0 = -Math.PI / 2 + (i - 0.5) * step; c.beginPath(); c.moveTo(hc + Math.cos(a0) * rh * 0.74, hc + Math.sin(a0) * rh * 0.74); c.lineTo(hc + Math.cos(a0) * rh, hc + Math.sin(a0) * rh); c.stroke(); }
      c.strokeStyle = '#e8dec8'; c.lineWidth = Math.max(1.2, rh * 0.012); c.lineCap = 'round';
      for (i = 0; i < 37; i++) { a0 = -Math.PI / 2 + (i - 0.5) * step; c.beginPath(); c.moveTo(hc + Math.cos(a0) * rh * 0.565, hc + Math.sin(a0) * rh * 0.565); c.lineTo(hc + Math.cos(a0) * rh * 0.74, hc + Math.sin(a0) * rh * 0.74); c.stroke(); }
      c.beginPath(); c.arc(hc, hc, rh * 0.74, 0, TAU); c.strokeStyle = 'rgba(253, 250, 243, 0.75)'; c.lineWidth = 1; c.stroke();
      c.beginPath(); c.arc(hc, hc, rh - 0.6, 0, TAU); c.strokeStyle = '#0f0d0b'; c.lineWidth = 1.2; c.stroke();
      /* the numbers, each read from the rim */
      c.font = WH.font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fdfaf3';
      for (i = 0; i < 37; i++) { c.save(); c.translate(hc, hc); c.rotate(i * step); c.fillText(String(M.RL.WHEEL[i]), 0, -rh * 0.872); c.restore(); }
      /* the cone: paper, a printed ring, four arms and the hub */
      c.beginPath(); c.arc(hc, hc, rh * 0.56, 0, TAU); c.fillStyle = C.raised; c.fill(); c.strokeStyle = C.ink; c.lineWidth = 1.5; c.stroke();
      var cg = c.createRadialGradient(hc - rh * 0.14, hc - rh * 0.18, rh * 0.05, hc, hc, rh * 0.56);
      cg.addColorStop(0, 'rgba(255, 255, 255, 0.5)'); cg.addColorStop(0.6, 'rgba(255, 255, 255, 0)'); cg.addColorStop(1, 'rgba(42, 37, 32, 0.12)');
      c.beginPath(); c.arc(hc, hc, rh * 0.56 - 1, 0, TAU); c.fillStyle = cg; c.fill();
      c.beginPath(); c.arc(hc, hc, rh * 0.43, 0, TAU); c.setLineDash([1.6, 2.4]); c.strokeStyle = C.ink; c.lineWidth = 1; c.stroke(); c.setLineDash([]);
      c.strokeStyle = C.ink; c.lineWidth = Math.max(2, rh * 0.022); c.lineCap = 'round';
      for (i = 0; i < 4; i++) { a0 = i * Math.PI / 2 + Math.PI / 4; c.beginPath(); c.moveTo(hc + Math.cos(a0) * rh * 0.1, hc + Math.sin(a0) * rh * 0.1); c.lineTo(hc + Math.cos(a0) * rh * 0.3, hc + Math.sin(a0) * rh * 0.3); c.stroke();
        c.beginPath(); c.arc(hc + Math.cos(a0) * rh * 0.3, hc + Math.sin(a0) * rh * 0.3, Math.max(2.4, rh * 0.03), 0, TAU); c.fillStyle = C.ink; c.fill(); }
      c.beginPath(); c.arc(hc, hc, rh * 0.11, 0, TAU); c.fillStyle = C.ink; c.fill();
      c.beginPath(); c.arc(hc - rh * 0.03, hc - rh * 0.035, rh * 0.035, 0, TAU); c.fillStyle = 'rgba(255, 255, 255, 0.28)'; c.fill();
    }, WH.hd);
    WH.hd.style.width = hs + 'px'; WH.hd.style.height = hs + 'px'; WH.hd.style.marginLeft = (-hs / 2) + 'px'; WH.hd.style.marginTop = (-hs / 2) + 'px';
    /* the ball: a paper disc with weight */
    var br = Math.max(4.2, R * 0.038), bp = Math.ceil(br + 5);
    WH.br = br;
    WH.ball = sprite(bp * 2, bp * 2, dpr, function (c) {
      c.save(); c.shadowColor = 'rgba(15, 13, 11, 0.55)'; c.shadowBlur = 3.5; c.shadowOffsetX = 0.6; c.shadowOffsetY = 1.8;
      c.beginPath(); c.arc(bp, bp, br, 0, TAU); c.fillStyle = '#fdfaf3'; c.fill(); c.restore();
      var g = c.createRadialGradient(bp - br * 0.35, bp - br * 0.45, br * 0.1, bp, bp, br);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.9)'); g.addColorStop(0.6, 'rgba(255, 255, 255, 0)'); g.addColorStop(1, 'rgba(42, 37, 32, 0.28)');
      c.beginPath(); c.arc(bp, bp, br, 0, TAU); c.fillStyle = g; c.fill();
      c.beginPath(); c.arc(bp, bp, br - 0.4, 0, TAU); c.strokeStyle = 'rgba(42, 37, 32, 0.55)'; c.lineWidth = 0.8; c.stroke();
    });
  }
  function pocketAngle(n) { return M.RL.WHEEL.indexOf(n) * TAU / 37; }
  function mod(a) { a = a % TAU; return a < 0 ? a + TAU : a; }
  /* the spin begins: the wheel over the table, the ball on its track, while the bet goes to the chain */
  function wheelStart() {
    clearTimeout(WH.closing); clearTimeout(WH.warm);
    sizeWheel();      /* (measured before the page changes for the spin: nothing is laid out twice) */
    el.wheel.hidden = false; el.wheel.classList.remove('is-out'); el.wheel.classList.add('is-in'); el.stage.classList.add('is-spin');
    WH.on = true; WH.phase = 'roll'; WH.plan = null; WH.n = null; WH.hold = 1300;
    WH.a = Math.random() * TAU; WH.b = Math.random() * TAU; WH.wv = W_WHEEL; WH.last = perf();
    if (!WH.raf) WH.raf = requestAnimationFrame(wheelFrame);
  }
  /* the number is known: from here the ball's path leads to its pocket. Against the wheel the ball has K radians still to
     go and loses speed evenly (K (1 - t/T)^2 left at t), from the speed it has now, so nothing jumps: T = 2K / speed, and
     K is the angle to the pocket plus as many whole turns as make T nearest a real spin's three seconds and a bit. */
  function wheelLand(n) {
    WH.n = n;
    if (!WH.on) { wheelStart(); }
    if (reduced()) { WH.phase = 'rest'; WH.restAt = perf(); WH.a = 0; landed(); kick(); return; }
    var rel = WH.b - WH.a, v = W_BALL + W_WHEEL, base = mod(rel - pocketAngle(n)), best = null, m, K2, T;
    for (m = 0; m < 6; m++) { K2 = base + m * TAU; T = 2 * K2 / v; if (best == null || Math.abs(T - 3.3) < Math.abs(best.T - 3.3)) best = { K: K2, T: T }; }
    WH.plan = { t0: perf(), K: best.K, T: best.T * 1000, phi: pocketAngle(n) };
    WH.phase = 'land';
    kick();
  }
  function kick() { if (WH.on && !WH.raf) { WH.last = perf(); WH.raf = requestAnimationFrame(wheelFrame); } }
  function wheelSkip() {
    if (WH.phase === 'land' && WH.plan) { WH.plan.t0 = perf() - WH.plan.T; kick(); }
    else if (WH.phase === 'rest') wheelClose();
  }
  function wheelClose() {
    if (!WH.on) return;
    WH.on = false; WH.phase = 'idle';
    el.stage.classList.remove('is-spin');
    if (reduced()) { el.wheel.hidden = true; return; }
    el.wheel.classList.remove('is-in'); el.wheel.classList.add('is-out');
    clearTimeout(WH.closing);
    WH.closing = setTimeout(function () { el.wheel.hidden = true; el.wheel.classList.remove('is-out'); }, 210);
  }
  function wheelStop() { WH.on = false; WH.phase = 'idle'; el.wheel.hidden = true; el.wheel.classList.remove('is-in', 'is-out'); el.stage.classList.remove('is-spin'); }
  /* the wheel's pictures are drawn while nothing moves (as the page settles, when its size changes), for the size the
     wheel will have: not in the first frame of the first spin. sizeWheel draws again only when that size has changed. */
  function warmWheel() { clearTimeout(WH.warm); WH.warm = setTimeout(function () { if (!WH.on && WH.cv) { try { sizeWheel(); } catch (e) { /* drawn at the first spin instead */ } } }, 120); }
  function wheelFrame(now) {
    WH.raf = 0;
    if (!WH.on) return;
    var dt = Math.min(0.05, Math.max(0, (now - WH.last) / 1000)), R = WH.R, rh = WH.rh, rT = R * 0.945, rP = rh * 0.655, r = rT, p = WH.plan, done = false, pop = 0;
    WH.last = now;
    if (WH.phase === 'rest') { WH.wv += (W_WHEEL * 0.32 - WH.wv) * Math.min(1, dt * 1.6); }
    WH.a += WH.wv * dt;
    if (WH.phase === 'roll') WH.b -= W_BALL * dt;
    else if (WH.phase === 'land') {
      var tau = Math.min(1, (now - p.t0) / p.T), left = p.K * (1 - tau) * (1 - tau);
      WH.b = WH.a + p.phi + left;
      /* off the track at just past half way, down to the pockets, two small hops over the frets, and still */
      if (tau > 0.56) {
        var s = Math.min(1, (tau - 0.56) / 0.24); r = rT + (rP - rT) * s * s;
        if (tau > 0.8) { var u = tau - 0.8; r = rP + (u < 0.09 ? R * 0.05 * Math.sin(Math.PI * u / 0.09) : u < 0.155 ? R * 0.022 * Math.sin(Math.PI * (u - 0.09) / 0.065) : 0); }
      }
      if (tau >= 1) { WH.phase = 'rest'; WH.restAt = now; done = true; }
    }
    if (WH.phase === 'rest') { WH.b = WH.a + pocketAngle(WH.n); r = rP; pop = Math.min(1, (now - WH.restAt) / 200); }
    drawWheel(r, pop);
    if (done) landed();
    if (WH.phase === 'rest' && now - WH.restAt > WH.hold) { wheelClose(); return; }
    WH.raf = requestAnimationFrame(wheelFrame);
  }
  function drawWheel(r, pop) {
    var c = WH.c, d = WH.dpr, size = WH.size, cx = size / 2, bl = WH.ball, C = COL;
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, size, size);
    WH.hd.style.transform = 'rotate(' + mod(WH.a).toFixed(4) + 'rad)';
    var bx = cx + Math.sin(WH.b) * r, by = cx - Math.cos(WH.b) * r;
    c.drawImage(bl, bx - bl._w / 2, by - bl._h / 2, bl._w, bl._h);
    if (pop > 0 && WH.n != null) {
      /* the number, said in the middle of the wheel: a paper disc in the ink of its colour */
      var e = 1 - Math.pow(1 - pop, 3), rr = WH.rh * 0.5 * (0.7 + 0.3 * e), n = WH.n, ink = n === 0 ? C.pos : M.RL.isRed[n] ? C.neg : C.ink;
      c.globalAlpha = e;
      c.save(); c.shadowColor = 'rgba(42, 37, 32, 0.4)'; c.shadowBlur = 10; c.shadowOffsetY = 4;
      c.beginPath(); c.arc(cx, cx, rr, 0, TAU); c.fillStyle = ink; c.fill(); c.restore();
      c.beginPath(); c.arc(cx, cx, rr - 2.5, 0, TAU); c.strokeStyle = 'rgba(253, 250, 243, 0.5)'; c.lineWidth = 1; c.setLineDash([1.6, 2.4]); c.stroke(); c.setLineDash([]);
      c.font = '700 ' + (rr * 0.98).toFixed(1) + 'px ' + C.fontB; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fdfaf3';
      c.fillText(String(n), cx, cx + rr * 0.04);
      c.globalAlpha = 1;
    }
  }

  /* ==== Fair?: a spin's number, worked out again here from the two seeds ==== */
  var FAIR = { sh: null, id: '' };
  function openFair(id) {
    var sh = FAIR.sh || (FAIR.sh = GS.sheet('Fair'));
    var done = history.filter(function (r) { return !!r.serverSeed; });
    FAIR.id = id && done.some(function (r) { return r.gameId === id; }) ? id : done.length ? done[0].gameId : '';
    fillFair(); sh.open();
  }
  function numTag(n) { return h('b', 'rl-fnum' + colorCls(n), n + (n ? ' ' + M.rlColor(n) : '')); }
  function fillFair() {
    var sh = FAIR.sh, done = history.filter(function (r) { return !!r.serverSeed; }), i = -1, k, r;
    for (k = 0; k < done.length; k++) if (done[k].gameId === FAIR.id) i = k;
    r = i >= 0 ? done[i] : null;
    txt(sh.title, 'Is it fair?'); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', 'Every spin\'s number is fixed before you bet. Before each spin the game server picks a secret number and shows you its fingerprint (the commit). Your browser adds a secret number of its own, and the two together give one of the 37 numbers. Once the ball has landed the server shows its number, and your browser does the sum again, here:'));
    if (!r) add(sh.body, h('div', 'gm-fairbox', h('div', 'gm-fairrow', [h('span', null, 'No spin to check yet'), h('i', null, 'A spin\'s numbers are shown the moment the ball lands. Spin once and its check shows here.')])));
    else {
      var hh = M.drawHash(r.serverSeed, r.playerSeed, 0), n = M.rlNumberOf(hh), chips = chipsBig(r.bets), stake6 = M.rlStake(chips), rp = M.rlReturns(chips, n);
      var cap6 = r.capUsd != null ? b6(r.capUsd) : null, c = M.capCut(rp, stake6, cap6), mine = K.cutOf(c, cap6), payOk = r.pay6 != null ? String(c.payout) === String(r.pay6) : Math.abs(from6(c.payout) - r.pay) < 0.005;
      var box = h('div', 'gm-fairbox'), owedNow = r.cut ? (r.chainCut || r.cut).owed : 0;
      var commitOk = G.commitOf(r.serverSeed) === String(r.commit).toLowerCase(), all = commitOk && n === r.number && payOk;
      add(box, h('div', 'gm-fairrow', [h('span', null, 'Spin ' + r.gameId + ' · ' + usd(r.usd) + ' on ' + (r.bets.length === 1 ? sayName(r.bets[0].kind, r.bets[0].spot) : r.bets.length + ' bets')),
        h('div', 'gm-fairbig', [h('b', colorCls(r.number).trim(), String(r.number)), h('span', all ? 'is-yes' : 'is-no', all ? '✓ the sum gives ' + n + ' too' : '✗ the sum gives ' + n)])]));
      K.fairCapRows(UNIT, box, r, mine, function (rec, now) { OWED.open(rec, now); });
      K.fairSeeds(G, box, r, 'bet');
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The number'), h('i', null, ['keccak256(the server\'s number, yours, 0, 0) is ', h('b', null, hh.slice(0, 14) + '…'), ' as a number. Divided by 37 it leaves ', h('b', null, String(n)), ': that is the pocket. The spin\'s own number is no part of the sum: the order spins are opened in changes nothing.'])]));
      /* the bets, each with what it returned on that number */
      var dl = h('dl', 'gm-cmp');
      r.bets.forEach(function (b) {
        var won = M.rlCovers(b.kind, b.spot, n), ret = b.c / 100 * (1 + PAYS[b.kind]);
        add(dl, [h('dt', null, usdShort(b.c / 100) + ' on ' + sayName(b.kind, b.spot)), h('dd', won ? 'is-yes' : '', won ? 'pays ' + PAYS[b.kind] + ' to 1: ' + usd(ret) + ' back' : 'lost')]);
      });
      add(dl, [h('dt', null, ''), h('dd', payOk ? 'is-yes' : 'is-no', payOk ? '✓ ' + usd(r.pay) + ' paid' + (owedNow ? ', ' + usd(owedNow) + ' owed by hand' : '') + ': the same' : '✗ the sum pays ' + usd(from6(c.payout)))]);
      add(box, h('div', 'gm-fairrow', [h('span', null, 'Your bets'), dl]));
      add(sh.body, box);
      add(sh.body, K.fairNav(sh, done, i, function (id) { FAIR.id = id; fillFair(); }, 'spin'));
    }
    /* the rules, as the contract has them */
    var rules = h('div', 'gm-rules');
    add(rules, [h('h3', null, 'The rules, as the contract has them'), h('ul', null, [
      h('li', null, 'One wheel of 37 numbers: 1 to 36, half red and half black, and one green zero. Every number is as likely as any other.'),
      h('li', null, 'A bet wins when the ball lands on a number it covers, and pays as if there were 36 numbers: a bet on n numbers pays 36 / n − 1 to 1. The zero is what the house keeps: 1 part in 37 of every bet (2.70%), the same on all of them.'),
      h('li', null, 'A spin carries up to ' + (ST ? ST.maxChips : 20) + ' bets, ' + (ST && ST.maxBet != null ? usdShort(from6(ST.maxBet)) : '$1,000') + ' in all at most. Zero is neither red nor black, even nor odd, low nor high.'),
      ST && ST.cap != null ? h('li', null, 'The table’s limit: one spin can win ' + usdShort(U.floorCents(from6(ST.cap))) + ' at most. Bets that could win more together are not taken (a number takes up to ' + usd(U.floorCents(from6(ST.cap / 35n))) + '), so every win is paid in full, at once: nothing is ever cut, and nothing is owed afterwards.') : null
    ])]);
    var tb = h('table', 'gm-tbl rl-paytbl');
    add(tb, h('tr', null, [h('th', null, 'A bet on'), h('th', 'n', 'Pays'), h('th', 'n', 'Chance')]));
    [[1, 'One number'], [2, 'Two side by side'], [3, 'A row of three'], [4, 'Four that meet'], [5, 'Two rows: six'], [7, 'A dozen, or a column'], [8, 'Red or black, even or odd, 1–18 or 19–36']].forEach(function (row) {
      var kind = row[0], cnt = nums(kind, 0).length, td = h('td');
      if (kind <= 5) td.innerHTML = shapeSvg(kind);
      add(td, row[1]);
      add(tb, h('tr', null, [td, h('td', 'n', PAYS[kind] + ' to 1'), h('td', 'n', K.chance(cnt / 37))]));
    });
    add(rules, h('div', 'gm-scroll', tb));
    add(sh.body, rules);
    add(sh.body, h('p', 'sm-fine gm-limit', 'The honest limit: roulette needs no trust at all once the bet is in. Nobody can change a spin\'s number after you sign it, there is no decision after it, and anyone can check every spin.'));
    add(sh.body, K.fairLinks(GS));
  }

  /* ==== the chip's own sheet: a typed size, more keys ==== */
  var CHIP = { sh: null, A: null };
  function openChip() {
    if (busy()) return;
    var sh = CHIP.sh || (CHIP.sh = GS.sheet('Chip')), box, input, keys, most, go;
    txt(sh.title, 'Chip size'); sh.body.textContent = ''; sh.foot.textContent = '';
    sh.body.classList.add('rl-chipsheet');
    add(sh.body, h('p', 'sm-fine', 'What one press puts down. Any amount from ' + usd(minChip()) + ', to the cent.'));
    input = h('input'); input.id = 'g4ChipAmount'; input.type = 'text'; input.setAttribute('inputmode', 'decimal'); input.setAttribute('enterkeyhint', 'done'); input.autocomplete = 'off'; input.maxLength = 7; input.placeholder = '0';
    box = h('div', 'sm-amt gm-box gm-b-amt', [h('span', null, '$'), input]); box.setAttribute('aria-hidden', 'false');
    most = btn('gm-most', null); most.hidden = true;
    keys = h('div', 'sm-chips gm-chips gm-c-amt');
    MORE.forEach(function (v) { var b = btn(null, v < 1 ? Math.round(v * 100) + '¢' : usdShort(v)); b.setAttribute('data-usd', String(v)); b.setAttribute('aria-pressed', 'false'); add(keys, b); });
    var lab = h('label', null, 'One chip'); lab.htmlFor = 'g4ChipAmount';
    add(sh.body, h('div', 'gm-form', h('div', 'gm-grid is-one', [h('div', 'sm-label gm-l-amt is-amt', [lab, most]), box, keys])));
    var sayP = h('p', 'sm-say gs-setsay', '');
    go = btn('sm-btn is-primary', 'Use this chip', function () {
      var v = CHIP.A.usd, w = !(v > 0) ? 'Type an amount.' : chipWhy(v);
      if (w) { txt(sayP, w); sayP.classList.add('is-bad'); return; }
      setChip(v); sh.close(); paintAll();
    });
    add(sh.foot, [sayP, go]);
    CHIP.A = new K.Amount({ box: box, input: input, chips: keys, most: most, def: P.chip, GS: { say: function (t) { txt(sayP, t || ''); sayP.classList.toggle('is-bad', false); } }, why: chipWhy, onChange: function () {
      var s = st(), top = s.maxBet != null ? from6(s.maxBet) : null;
      if (top != null && GS.S.bal != null) top = Math.min(top, GS.S.bal - totalC() / 100);
      CHIP.A.paint(false, top != null && top >= minChip() ? U.floorCents(top) : null);
      txt(go, CHIP.A.usd > 0 ? 'Use a ' + usdShort(CHIP.A.usd) + ' chip' : 'Use this chip');
    }, mostWhy: function () { return 'The most one chip may be right now.'; } });
    CHIP.A.set(String(P.chip)); CHIP.A.o.onChange();
    sh.open();
  }
  function setChip(v) { P.chip = Math.round(v * 100) / 100; lsSet(LS.chip, String(P.chip)); }

  /* ==== the controls ==== */
  function go() {
    var k = P.key || {};
    if (k.busy || k.said) return;
    if (k.act === 'skip') { wheelSkip(); return; }
    var g = GS.gate();
    if (g) { if (g.act) GS.press(g.act); paintAll(); return; }
    var pr = problem();
    if (pr) { if (pr.act) GS.press(pr.act); paintAll(); return; }
    if (!freeCommit() || GS.S.netDown || SPIN) return;
    spin();
  }
  function shareWin() {
    var R = P.res;
    if (!R || !(R.net > 0) || !window.ConfettiShare) return;
    window.ConfettiShare.open({ sym: 'ROULETTE', side: 'long', sideWord: R.number + (R.number ? ' ' + M.rlColor(R.number) : ''), lev: Math.round(R.mult * 100) / 100, margin: R.usd, pnl: R.net, account: GS.S.demo ? '' : GS.S.account,
      lines: ['Roulette', 'One wheel, 37 numbers.', 'Fully onchain on hyperliquid'] }, { key: 'roulette:' + R.gameId + ':' + R.usd, title: 'Share your win' });
  }
  function onFrame(m, raw) {
    if (m.t === 'next') { paintKey(); return; }
    if (m.t === 'status') { ST = M.readStatus2('roulette', raw); P.lineKey = ''; paintAll(); return; }
    if (m.t === 'opened') { onOpened(m); return; }
    if (m.t === 'draw') { onDraw(raw); return; }
    if (m.t === 'refused') { onRefused(m); return; }
    if (m.t === 'settled') { onSettled(m, raw); return; }
  }
  function wire() {
    Array.prototype.forEach.call(el.chips.children, function (b) {
      if (b === el.other) return;
      b.addEventListener('click', function () { if (busy()) return; if (b._why) { GS.say(b._why, false, 7000); paintSay(); return; } setChip(Number(b.getAttribute('data-usd'))); GS.say(''); paintAll(); });
    });
    el.other.addEventListener('click', openChip);
    el.chipKey.addEventListener('click', openChip);
    el.undo.addEventListener('click', undo);
    el.clear.addEventListener('click', function () { if (!P.bets.length) repeat(); else clearAll(); });
    el.go.addEventListener('click', go);
    el.wheel.addEventListener('click', wheelSkip);
    el.share.addEventListener('click', shareWin);
    el.owe.addEventListener('click', function () { var R = P.res, rec = R ? history.filter(function (r) { return r.gameId === R.gameId; })[0] : null; if (rec && rec.cut) OWED.open(rec, true); });
    el.fair.addEventListener('click', function () { openFair(''); });
    el.fair2.addEventListener('click', function () { openFair(''); });
    el.main.addEventListener('scroll', function () { K.more(el.root, el.main); }, { passive: true });
    window.addEventListener('resize', function () { fit(); if (WH.on) { WH.size = 0; sizeWheel(); } else warmWheel(); K.more(el.root, el.main); });
  }
  function boot() {
    ['root:rlRoot', 'main:rlMain', 'stage:rlStage', 'kinds:rlKinds', 'table:rlTable', 'out:rlOut', 'wheel:rlWheel', 'cv:rlCanvas', 'live:rlLive', 'form:rlForm', 'cta:rlCta', 'cap:rlCap', 'line:rlLine', 'wallet:rlWallet',
      'list:rlList', 'liveDot:rlLiveDot', 'liveWord:rlLiveWord', 'gameLink:rlGameLink', 'fair:rlFair', 'fair2:rlFair2', 'say:rlSay', 'share:rlShare', 'owe:rlOwe', 'tags:rlTags', 'undo:rlUndo', 'clear:rlClear',
      'chips:rlChips', 'other:rlOther', 'chipKey:rlChipKey', 'go:rlGo', 'last:rlLast']
      .forEach(function (p) { var kv = p.split(':'); el[kv[0]] = document.getElementById(kv[1]); });
    var c = Number(lsGet(LS.chip)), k = Number(lsGet(LS.kind)), q = null;
    if (c >= 0.1 && c <= 1000) P.chip = Math.round(c * 100) / 100;
    try { var l = JSON.parse(lsGet(LS.last) || 'null'); if (Array.isArray(l) && l.every(function (b) { return b && nums(Number(b.kind), Number(b.spot)) && b.c > 0; })) P.last = l.map(function (b) { return { kind: Number(b.kind), spot: Number(b.spot), c: Math.round(b.c) }; }); } catch (e) { P.last = null; }
    /* the demo's switches ?big=1 and ?cap=1 show a number hit straight up (gamesdemo2.js finds the seed for the bets on the table) */
    try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
    /* (?cap=1: the table's limit at work: a $25 chip, so a third one on a number is over what the limit takes) */
    if (q && q.get('demo') === '1' && q.get('cap') === '1') P.chip = 25;
    COL = K.tokens(el.root);
    buildKinds(); buildTable();
    WH.cv = el.cv; WH.c = el.cv.getContext('2d');
    /* (the wheel's layers: a box the size of the wheel; in it the bowl's canvas, the head's, and the page's own on top) */
    WH.box = document.createElement('div'); WH.box.className = 'rl-wbox';
    WH.bw = document.createElement('canvas'); WH.bw.className = 'rl-wbowl'; WH.bw.setAttribute('aria-hidden', 'true');
    WH.hd = document.createElement('canvas'); WH.hd.className = 'rl-whead'; WH.hd.setAttribute('aria-hidden', 'true');
    el.cv.parentNode.insertBefore(WH.box, el.cv); WH.box.appendChild(WH.bw); WH.box.appendChild(WH.hd); WH.box.appendChild(el.cv);
    GS = GSM.create({
      game: 'roulette', prefix: 'rl', name: 'Roulette', page: 'roulette.html', unit: 'spin', units: 'spins', choice: 'bet',
      amount: function () { return totalC() > 0 ? totalC() / 100 : P.chip; }, onFrame: onFrame, onChange: paintAll, onStart: function () { OWED.restore(history, revive); paintAll(); paintList(); fit(); warmWheel(); }, openFair: function () { openFair(''); }, onResize: function () { fit(); warmWheel(); },
      onAccount: function () { history = []; OWED.restore(history, revive); paintList(); paintLast(); }
    });
    UNIT.GS = GS; OWED = new K.Owed(UNIT);
    setKind(k >= 1 && k <= 5 ? k : 1);
    fit();
    wire();
    paintAll(); paintList();
    try {
      document.fonts.ready.then(function () { COL = K.tokens(el.root); WH.size = 0; fit(); warmWheel(); });
      document.fonts.load('600 12px "Soehne Schmal"').then(function () { WH.size = 0; warmWheel(); });      /* (a canvas does not ask for a face by itself) */
    } catch (e) { /* the fallback face draws */ }
    GS.boot();
  }
  /* a kept record of a spin the limit cut, back in the list after a reload */
  function revive(x) {
    if (!x || !x.gameId || !Array.isArray(x.bets) || !x.cut) return null;
    return { gameId: String(x.gameId), nonce: '', at: x.at || 0, contract: x.contract, usd: Number(x.usd) || 0, bets: x.bets, number: Number(x.number), pay: Number(x.pay) || 0, net: Number(x.net) || 0, commit: x.commit || '', playerSeed: x.playerSeed || '',
      serverSeed: x.serverSeed || '', capUsd: x.capUsd, cut: x.cut, chainCut: x.chainCut || null, what: x.what || '', res: x.res || { say: '', line: '', key: '', small: '' }, v: 1 };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
