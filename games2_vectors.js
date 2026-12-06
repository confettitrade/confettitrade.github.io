/* confetti_ — games2_vectors.js: games2_vectors.html's checks (was an inline script; moved so the page's policy needs no 'unsafe-inline'). */
/* the check of gamesmath2.js against the kit's vectors (ops/games/vectors2.json: tableLimit, roulette, baccarat, slots,
   mines, craps): one row per worked case. Inlined into games2_vectors.html by make_vectors2.js, and run as is by node
   for a quick look (node g2check.js). */
function g2Check(G, M, K, row, section, E) {
  function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function money(v) { return '$' + (Number(v) / 1e6).toFixed(2); }
  function S(v) { return v == null ? null : String(v); }
  function sorted(a) { return a.slice().sort(function (x, y) { return x - y; }); }
  /* the signed messages of one game: its domain's name, its type strings and hashes, every example's digest and signer */
  function signed(game, C) {
    var D = C.domain, sep = G.domainSeparator(game, D.chainId, D.verifyingContract), m = G.MSG[game];
    row(m.name === D.name && (!D.separator || sep === D.separator), game + ': the domain (' + D.name + ', chain ' + D.chainId + ')');
    Object.keys(C.typeStrings).forEach(function (t) {
      var mine = m.types[t] ? M.typeString(m.types, t) : '', hash = mine ? '0x' + M.typeHash(mine) : '';
      row(mine === C.typeStrings[t] && (!C.typeHashes || !C.typeHashes[t] || hash === C.typeHashes[t]), game + ': ' + C.typeStrings[t]);
    });
    C.examples.forEach(function (x) {
      var d = x.kind === 'Bet' ? G.betDigest(game, sep, x.value) : G.actDigest(game, sep, x.value), ok = d === x.digest, signer = '';
      if (E && E.recoverAddress) { try { signer = E.recoverAddress(d, x.sig); } catch (e) { signer = ''; } }
      row(ok && (!E || signer.toLowerCase() === C.sessionKey.address.toLowerCase()), game + ' ' + x.kind + ': the digest ' + x.digest.slice(0, 14) + '…' + (E ? ', signed by the session key' : ''));
    });
  }

  /* ---- the draw of the five: the two seeds alone, 0 in the game id's place ---- */
  if (K.draw) {
    section('The draw: a game\'s two seeds alone (0 stands where the first games put the game\'s number)');
    row(String(K.draw.drawId) === String(M.DRAW_ID), 'what stands in the game id\'s place: ' + K.draw.drawId);
    K.draw.cases.forEach(function (c) {
      /* (roulette's number is h mod 38, the American wheel: a file without mod38 is not this table's, and its rows fail) */
      var hh = M.drawHash(c.serverSeed, c.playerSeed, c.i), n = BigInt(hh);
      row(String(hh).toLowerCase() === c.h && c.mod38 != null && Number(n % 38n) === c.mod38 && M.rlNumberOf(hh) === c.mod38 && Number(n % 52n) === c.mod52 && Number(n % 36n) === c.mod36 && M.crDice(hh).join() === [Math.floor(c.mod36 / 6) + 1, c.mod36 % 6 + 1].join(),
        'draw ' + c.i + ' of ' + c.serverSeed.slice(0, 10) + '… and ' + c.playerSeed.slice(0, 10) + '…: ' + c.h.slice(0, 14) + '…; roulette ' + (c.mod38 != null ? M.rlLabel(c.mod38) : '(none: no mod38)') + ', a card ' + c.mod52 + ', dice ' + (Math.floor(c.mod36 / 6) + 1) + ' and ' + (c.mod36 % 6 + 1));
    });
  }

  section('The table limit: which games are taken, and with what limit');
  K.tableLimit.cases.forEach(function (c) {
    var r = M.limitBy(c);
    row(r.ok === c.taken && (r.why || null) === (c.why || null) && String(r.limit) === c.limit && String(r.reserve) === c.reserve, c.name + ': ' + (c.taken ? 'taken, limit ' + money(c.limit) + ', sets aside ' + money(c.reserve) : 'refused (' + c.why + '), limit ' + money(c.limit)));
  });

  if (K.tableLimit.shown) {
    section('The table limit: what a page shows and signs');
    K.tableLimit.shown.forEach(function (c) {
      var shows = M.payCapNow('slots', c.payCap, c.room), now = M.limitNow({ cap: BigInt(c.payCap), room: BigInt(c.room) });
      row(String(shows) === c.shows && String(now) === c.limitNow && shows <= now && String(M.payCapNow('roulette', c.payCap, c.room)) === c.limitNow,
        'a table set to ' + money(c.payCap) + ' with ' + money(c.room) + ' of room: slots, mines and craps show and sign ' + money(c.shows) + '; roulette and baccarat the limit of the moment itself, ' + money(c.limitNow) + ' (what a game opened now would get)');
    });
  }

  /* ---- roulette: the American table, 0 and 00 (00 is 37 in data, "00" to a person) ---- */
  section('Roulette: the signed messages');
  signed('roulette', K.roulette.eip712);
  section('Roulette: the wheel, the colours, every spot and the numbers it covers');
  (function () {
    var R = K.roulette, ok = true, i, k, N = R.numbers, kinds = R.pays.length;
    for (i = 1; i <= kinds; i++) ok = ok && M.RL.SPOTS[i].length === R.spotCounts[i - 1] && M.RL.PAYS[i] === R.pays[i - 1] && (!R.kinds || (R.kinds[i - 1].kind === i && R.kinds[i - 1].pays === M.RL.PAYS[i] && R.kinds[i - 1].spots === M.RL.SPOTS[i].length));
    row(ok && M.RL.KINDS === kinds && N === M.RL.POCKETS && M.RL.MAX_CHIPS === R.maxChips && (R.doubleZero == null || R.doubleZero === M.RL.DZ),
      kinds + ' kinds: ' + R.spotCounts.join(', ') + ' spots; pays ' + R.pays.join(', ') + ' to 1; ' + N + ' numbers' + (R.doubleZero != null ? ' (00 written ' + R.doubleZero + ')' : '') + '; ' + R.maxChips + ' chips a spin at most');
    row(eq(M.rlNumbers(8, 0), R.red), 'red: ' + R.red.join(' '));
    if (R.wheel) row(eq(M.RL.WHEEL, R.wheel), 'the wheel, clockwise from 0: ' + R.wheel.map(M.rlLabel).join(' '));
    if (R.colors) row(R.colors.length === N && R.colors.every(function (c, n) { return M.rlColor(n) === c; }) && M.rlLabel(M.RL.DZ) === '00', 'every number\'s colour: 0 and 00 green, 37 shown as 00');
    if (R.edge) {
      /* every spot of kinds 1 to 10 covers n numbers and pays 36 / n - 1: it returns 36 of 38; the top line 5 numbers at 6 to 1: 35 of 38 */
      var even = true, top = true;
      for (k = 1; k <= kinds; k++) M.RL.SPOTS[k].forEach(function (nums) { var back = nums.length * (M.RL.PAYS[k] + 1); if (k === 11) top = top && back === N - Number(R.edge.topLine.num); else even = even && back === N - Number(R.edge.kinds1to10.num); });
      row(even && top && Number(R.edge.kinds1to10.den) === N && Number(R.edge.topLine.den) === N, 'the house keeps ' + R.edge.kinds1to10.num + '/' + R.edge.kinds1to10.den + ' = ' + R.edge.kinds1to10.pct + '% of every bet of kinds 1 to 10, ' + R.edge.topLine.num + '/' + R.edge.topLine.den + ' = ' + R.edge.topLine.pct + '% of the top line (worked out here from the table itself)');
    }
    if (R.mod) { var two = 1n << 256n; row(two === BigInt(R.mod.q) * BigInt(N) + BigInt(R.mod.r) && BigInt(R.mod.r) < BigInt(N), '2^256 = ' + N + ' q + ' + R.mod.r + ': the numbers under ' + R.mod.r + ' come up once more in 2^256 draws'); }
    if (R.packedMasks) {
      var hex = '0x';
      for (k = 2; k <= kinds; k++) M.RL.SPOTS[k].forEach(function (nums, s) { var m = BigInt(M.rlMask(k, s)).toString(16); hex += ('0000000000' + m).slice(-10); });
      row(hex === R.packedMasks, 'the contract\'s packed table (kinds 2 to ' + kinds + ', five bytes a spot): ' + (hex.length - 2) / 10 + ' spots, the same');
    }
    var byKind = {};
    R.spots.forEach(function (s) { (byKind[s.kind] = byKind[s.kind] || []).push(s); });
    Object.keys(byKind).forEach(function (k) {
      var list = byKind[k], good = list.every(function (s) { return eq(M.rlNumbers(s.kind, s.spot), s.numbers) && BigInt(M.rlMask(s.kind, s.spot)) === BigInt(s.mask); });
      var lab = function (s) { return s.numbers.map(M.rlLabel).join('-'); };
      row(good, 'kind ' + k + ' (' + M.RL.NAME[k] + ', pays ' + R.pays[k - 1] + ' to 1): ' + list.length + ' spots, each its numbers and its mask' + (list.length <= 3 ? ': ' + list.map(function (s) { return s.numbers.length + ' numbers'; }).join(', ') : ', from ' + lab(list[0]) + ' to ' + lab(list[list.length - 1])));
    });
  })();
  section('Roulette: spins');
  K.roulette.games.forEach(function (g) {
    var chips = g.chips.map(function (c) { return { kind: c.kind, spot: c.spot, stake: BigInt(c.stake) }; }), r = M.rlSpin(g.serverSeed, g.playerSeed, chips, BigInt(g.payCap)), pr = M.rlProfits(chips);
    var wins = r.wins.map(function (w) { return { chip: w.chip, kind: w.kind, spot: w.spot, stake: String(w.stake), returns: String(w.returns) }; });
    var ok = G.commitOf(g.serverSeed) === g.commit && r.number === g.number && r.color === g.color && (g.label == null || M.rlLabel(r.number) === g.label) && eq(wins, g.wins) && String(r.stake) === g.stake && String(r.rulePayout) === g.rulePayout && String(r.payout) === g.payout
      && String(r.cut.shortfall) === g.shortfall && r.cut.cut === g.capped && String(pr.max) === g.largestProfit && (pr.max === 0n || pr.at.indexOf(g.largestOn) >= 0);
    row(ok, 'spin ' + g.gameId + ' (' + g.name + '): ' + g.chips.length + (g.chips.length === 1 ? ' chip' : ' chips') + ', ' + money(g.stake) + ' → ' + M.rlLabel(g.number) + ' ' + g.color + ', pays ' + money(g.payout) + (g.capped ? ', owed by hand ' + money(g.shortfall) : ''));
  });

  /* ---- baccarat ---- */
  section('Baccarat: the signed messages');
  signed('baccarat', K.baccarat.eip712);
  section('Baccarat: the third-card rule, and every sequence of an endless shoe counted');
  (function () {
    var B = K.baccarat, b, v, ok = true, mine = [];
    for (b = 0; b <= 7; b++) { var on = []; for (v = 0; v <= 9; v++) if (M.bcBankerDraws(b, v)) on.push(v); mine.push(on); }
    row(eq(mine, B.bankerDraws), 'the Banker draws, once the Player drew a card that counts v: ' + B.bankerDraws.map(function (l, i) { return i + ': ' + (l.length === 10 ? 'always' : l.length ? l.join(' ') : 'never'); }).join('; '));
    var o = M.bcOdds(), X = B.exact;
    row(String(o.parts) === X.sequences && String(o.player) === X.player && String(o.banker) === X.banker && String(o.tie) === X.tie, 'of ' + Number(X.sequences).toLocaleString('en-US') + ' six-card sequences: the Player wins ' + Number(X.player).toLocaleString('en-US') + ', the Banker ' + Number(X.banker).toLocaleString('en-US') + ', ' + Number(X.tie).toLocaleString('en-US') + ' are ties');
    row(Math.abs(o.edge.player - (1 - (2 * Number(X.player) + Number(X.tie)) / Number(X.sequences))) < 1e-12 && Math.abs(o.edge.banker - (1 - (1.95 * Number(X.banker) + Number(X.tie)) / Number(X.sequences))) < 1e-12 && Math.abs(o.edge.tie - (1 - 9 * Number(X.tie) / Number(X.sequences))) < 1e-12,
      'so the house keeps ' + (o.edge.player * 100).toFixed(4) + '% of a Player bet, ' + (o.edge.banker * 100).toFixed(4) + '% of a Banker bet, ' + (o.edge.tie * 100).toFixed(4) + '% of a Tie bet');
  })();
  section('Baccarat: rounds');
  K.baccarat.games.forEach(function (g) {
    var bets = { playerBet: BigInt(g.playerBet), bankerBet: BigInt(g.bankerBet), tieBet: BigInt(g.tieBet) }, r = M.bcGame(g.serverSeed, g.playerSeed, bets, BigInt(g.payCap)), pr = M.bcProfits(bets);
    var ok = G.commitOf(g.serverSeed) === g.commit && eq(r.player, g.player) && eq(r.banker, g.banker) && r.playerTotal === g.playerTotal && r.bankerTotal === g.bankerTotal && r.winner === g.winnerName && !!r.natural === !!g.natural
      && String(r.stake) === g.stake && String(r.rulePayout) === g.rulePayout && String(r.payout) === g.payout && String(r.cut.shortfall) === g.shortfall && r.cut.cut === g.capped && String(pr.max) === g.largestProfit;
    row(ok, 'round ' + g.gameId + ' (' + g.name + '): Player ' + g.player.map(G.cardCode).join(' ') + ' = ' + g.playerTotal + ', Banker ' + g.banker.map(G.cardCode).join(' ') + ' = ' + g.bankerTotal + ' → ' + g.winnerName + ', pays ' + money(g.payout) + (g.capped ? ', owed by hand ' + money(g.shortfall) : ''));
  });

  /* ---- slots ---- */
  section('Slots: the signed messages');
  signed('slots', K.slots.eip712);
  section('Slots: the three machines (this page’s are the contract’s, number for number)');
  K.slots.machines.forEach(function (km) {
    var m = M.MACHINES[km.id], core = function (x) { return { id: x.id, name: x.name, reels: x.reels, rows: x.rows, lines: x.lines, strips: x.strips, pays: x.pays, wild: x.wild == null ? null : x.wild, scatter: x.scatter == null ? null : x.scatter, top: x.top, scatterPays: x.scatterPays }; };
    row(!!m && eq(core(m), core(km)), km.name + ': ' + km.reels + ' reels of ' + km.strips.map(function (s) { return s.length; }).join(', ') + ' stops, ' + km.rows + (km.rows === 1 ? ' row, ' : ' rows, ') + km.lines.length + (km.lines.length === 1 ? ' line' : ' lines') + ': the strips, the lines and the pays');
    var ret = m ? M.slReturn(m) : 0, exact = Number(km.returnNum) / Number(km.returnDen);
    row(!!m && Math.abs(ret - exact) < 1e-9 && m.returnE6 === km.returnE6 && m.hitE6 === km.hitE6 && M.slMaxMultX100(m) === km.maxMultX100 && m.fullPayX100 === km.fullPayX100 && m.largestMultX100 === km.largestMultX100,
      km.name + ': returns ' + (exact * 100).toFixed(4) + '% (' + km.returnNum + ' / ' + km.returnDen + ', worked out here again: ' + (ret * 100).toFixed(4) + '%), a win on ' + (km.hitE6 / 10000).toFixed(2) + '% of pulls, paid in full up to ' + (km.fullPayX100 / 100) + 'x, the largest window ' + (km.largestMultX100 / 100).toLocaleString('en-US') + 'x (the contract sets aside for ' + (km.maxMultX100 / 100).toLocaleString('en-US') + 'x)');
  });
  section('Slots: windows (the lines and the scatter of a window)');
  K.slots.windows.forEach(function (w) {
    var m = M.MACHINES[w.machine], win = M.slWindow(m, w.stops), lines = M.slLines(m, win), sc = M.slScatter(m, win);
    var total = lines.reduce(function (a, l) { return a + l.payX100; }, 0) + m.lines.length * sc.x100;
    row(eq(win, w.window) && eq(lines.map(function (l) { return { line: l.line, symbol: l.symbol, count: l.count, payX100: l.payX100 }; }), w.lines) && sc.count === w.scatters && sc.x100 === w.scatterX100 && total === w.totalX,
      m.name + ' (' + w.name + '), stops ' + w.stops.join(' ') + ': ' + (w.lines.length ? w.lines.length + (w.lines.length === 1 ? ' line pays' : ' lines pay') : 'no line pays') + (w.scatterX100 ? ', ' + w.scatters + ' scatters pay' : '') + ', ' + (w.totalX / m.lines.length / 100) + 'x in all');
  });
  section('Slots: pulls');
  K.slots.games.forEach(function (g) {
    var m = M.MACHINES[g.machine], r = M.slPull(g.serverSeed, g.playerSeed, m, BigInt(g.stake), BigInt(g.payCap));
    var ok = G.commitOf(g.serverSeed) === g.commit && eq(r.stops, g.stops) && eq(r.window, g.window) && eq(r.lines.map(function (l) { return { line: l.line, symbol: l.symbol, count: l.count, payX100: l.payX100 }; }), g.lines) && r.scatters === g.scatters && r.scatterX100 === g.scatterX100 && r.multX100 === g.multX100
      && String(r.rulePayout) === g.rulePayout && String(r.payout) === g.payout && String(r.cut.shortfall) === g.shortfall && r.cut.cut === g.capped && String(M.slMaxProfit(BigInt(g.stake), m)) === g.largestProfit;
    row(ok, 'pull ' + g.gameId + ' (' + g.name + '): ' + money(g.stake) + ', stops ' + g.stops.join(' ') + ' → ' + (g.multX100 / 100) + 'x, pays ' + money(g.payout) + (g.capped ? ', owed by hand ' + money(g.shortfall) : ''));
  });

  /* ---- mines ---- */
  section('Mines: the signed messages');
  signed('mines', K.mines.eip712);
  section('Mines: every multiplier (0.99 × C(25, k) / C(25 − m, k)), as an exact fraction');
  K.mines.table.forEach(function (t) {
    var ok = true, n = 0;
    t.multipliers.forEach(function (x) {
      var f = M.mnFrac(t.mines, x.picks);
      if (x.picks === 0) { ok = ok && String(f.num) === x.num && String(f.den) === x.den; return; }
      ok = ok && String(f.num) === x.num && String(f.den) === x.den && M.mnX100(t.mines, x.picks) === x.x100; n++;
    });
    row(ok && M.mnX100(t.mines, 25 - t.mines) === t.largestX100, t.mines + (t.mines === 1 ? ' mine: ' : ' mines: ') + n + ' multipliers, from ' + (t.multipliers[1].x100 / 100).toFixed(2) + 'x to ' + (t.largestX100 / 100).toLocaleString('en-US') + 'x');
  });
  if (K.mines.largest || K.mines.reach) {
    section('Mines: the largest stake the table\u2019s limit takes, and how far a game can go under it');
    (K.mines.largest || []).forEach(function (L) {
      var ok = L.stakes.length === 24 && L.stakes.every(function (s, i) { return String(M.mnStakeForFirst(L.limit, i + 1)) === s; });
      row(ok, 'a limit of ' + money(L.limit) + ': the largest stake whose first safe tile fits it, with 1 to 24 mines: from ' + money(L.stakes[0]) + ' down to ' + money(L.stakes[23]));
    });
    (function () {
      var by = {};
      (K.mines.reach || []).forEach(function (r) { var k = r.stake + '|' + r.limit; (by[k] = by[k] || []).push(r); });
      Object.keys(by).forEach(function (k) {
        var list = by[k], ok = list.every(function (r) { var q = M.mnReach(r.stake, r.mines, r.limit), fits = M.mnFirstProfit(r.stake, r.mines) <= BigInt(r.limit); return fits === r.fits && (!r.fits || (q.picks === r.picks && String(q.cashout) === r.cashout && q.x100 === r.x100 && q.cleared === r.cleared)); });
        var stops = list.filter(function (r) { return r.fits && !r.cleared; }), eg = stops[0];
        row(ok, 'a stake of ' + money(list[0].stake) + ' under a limit of ' + money(list[0].limit) + ': ' + list.filter(function (r) { return r.fits && r.cleared; }).length + ' mine counts can clear the board, ' + stops.length + ' cash out by themselves before' + (eg ? ' (' + eg.mines + ' mines: after ' + eg.picks + ' safe tiles, ' + (eg.x100 / 100).toLocaleString('en-US') + 'x)' : ''));
      });
    })();
  }
  section('Mines: games');
  K.mines.games.forEach(function (g) {
    var r = M.mnReplay(g.serverSeed, g.playerSeed, BigInt(g.stake), g.mines, g.acts, BigInt(g.payCap));
    var ok = G.commitOf(g.serverSeed) === g.commit && eq(sorted(r.mines), g.board) && r.outcome === g.outcomeName && r.safe === g.safe && eq(r.picks, g.picks) && (r.mineTile == null ? null : r.mineTile) === g.mineTile
      && String(r.rulePayout) === g.rulePayout && String(r.payout) === g.payout && String(r.cut.shortfall) === g.shortfall && r.cut.cut === g.capped && String(M.mnMaxProfit(BigInt(g.stake), g.mines)) === g.largestProfit;
    row(ok, 'game ' + g.gameId + ' (' + g.name + '): ' + money(g.stake) + ', mines at ' + g.board.join(' ') + ', turned ' + (g.picks.length ? g.picks.join(' ') : 'nothing') + ' → ' + g.outcomeName + ', pays ' + money(g.payout) + (g.capped ? ', owed by hand ' + money(g.shortfall) : ''));
  });

  /* ---- craps ---- */
  section('Craps: the signed messages');
  signed('craps', K.craps.eip712);
  section('Craps: rounds, every roll of each');
  (function () {
    var C = K.craps, opts = { odds: C.odds, layMax: C.layMax, minWager: C.minWager, maxWagersPerRoll: C.maxWagersPerRoll, maxWagers: C.maxWagers, maxRolls: C.maxRolls };
    row(M.CR.MAX_ROLLS === C.maxRolls && M.CR.MAX_PER_ROLL === C.maxWagersPerRoll && M.CR.MAX_WAGERS === C.maxWagers && M.CR.LAY_X === C.layMax && eq(M.CR.ODDS_X, (function () { var o = {}; Object.keys(C.odds).forEach(function (k) { o[k] = Number(C.odds[k]); }); return o; })()) && String(M.CR.MIN_WAGER) === C.minWager && M.FULL_X100.craps === C.fullPayX100 && 3 * M.CR.MAX_ROLLS === C.mostX,
      'the table: ' + C.maxRolls + ' rolls and ' + C.maxWagers + ' bets a round, ' + C.maxWagersPerRoll + ' a roll; odds up to ' + [4, 5, 6].map(function (n) { return C.odds[n] + 'x on ' + n + ' and ' + (14 - n); }).join(', ') + '; a lay up to ' + C.layMax + 'x; paid in full up to ' + (C.fullPayX100 / 100) + 'x');
    function one(g) {
      var acts = g.rolls.map(function (ws) { return ws.map(function (w) { return { kind: w.kind, number: w.number, amount: BigInt(w.amount) }; }); });
      var r = M.crReplay(g.serverSeed, g.playerSeed, BigInt(g.stake), acts, BigInt(g.payCap), opts, !g.finished);
      var log = r.rolls.map(function (x) { return { i: x.i, dice: x.dice, total: x.total, decided: x.decided.map(function (d) { var o = { kind: d.kind, number: d.number, amount: String(d.amount), outcome: d.outcome, won: String(d.won) }; if (d.to != null) o.to = d.to; return o; }), phase: x.phase, point: x.point }; });
      var theirs = g.log.map(function (x) { return { i: x.i, dice: x.dice, total: x.total, decided: x.decided.map(function (d) { var o = { kind: d.kind, number: d.number, amount: d.amount, outcome: d.outcome, won: d.won }; if (d.to != null) o.to = d.to; return o; }), phase: x.phase, point: x.point == null ? null : x.point }; });
      var ok = G.commitOf(g.serverSeed) === g.commit && !r.refused && eq(log, theirs) && r.outcome === g.outcomeName && r.rolls.length === g.rollCount && String(r.rulePayout) === g.rulePayout && String(r.payout) === g.payout && String(r.cut.shortfall) === g.shortfall && r.cut.cut === g.capped;
      row(ok, 'round ' + g.gameId + ' (' + g.name + '): ' + money(g.stake) + ' of table money, ' + g.rollCount + (g.rollCount === 1 ? ' roll ' : ' rolls ') + g.log.slice(0, 12).map(function (x) { return x.total; }).join(' ') + (g.rollCount > 12 ? ' …' : '') + ' → ' + g.outcomeName + ', pays ' + money(g.payout) + (g.capped ? ', owed by hand ' + money(g.shortfall) : ''));
    }
    C.games.forEach(one);
    if (C.longest && C.longest.games) C.longest.games.forEach(one);
  })();
}
(function () {
  'use strict';
  var G = window.ConfettiGamesMath, M = window.ConfettiGames2, out = document.getElementById('gvOut'), sum = document.getElementById('gvSum'), pass = 0, fail = 0, list = null, K = null;
  try { K = JSON.parse(document.getElementById('gvKit').textContent); } catch (e) { K = null; }
  function section(name) { var h = document.createElement('h2'); h.textContent = name; out.appendChild(h); list = document.createElement('ul'); list.className = 'cv-rows'; out.appendChild(list); }
  function row(ok, text) { var li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span'); b.textContent = ok ? 'PASS' : 'FAIL'; s.textContent = text; li.appendChild(b); li.appendChild(s); if (!ok) li.className = 'is-fail'; list.appendChild(li); if (ok) pass++; else fail++; }
  if (!G || !M || !K) { sum.textContent = 'The check could not start: ' + (!G ? 'gamesmath.js did not load.' : !M ? 'gamesmath2.js did not load.' : 'the worked games could not be read.'); sum.className = 'cv-sum is-bad'; return; }
  var E = window.ethers && window.ethers.recoverAddress ? window.ethers : null;
  try { g2Check(G, M, K, row, section, E); } catch (e) { section('The check stopped'); row(false, String(e && e.message || e)); }
  sum.textContent = fail ? fail + ' of ' + (pass + fail) + ' checks FAILED' : 'All ' + pass + ' checks pass' + (E ? '.' : ' (the signers were not checked: the signing library did not load).');
  if (fail) sum.className = 'cv-sum is-bad';
  window.__g2 = { pass: pass, fail: fail };
})();
