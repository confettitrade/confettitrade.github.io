/* confetti_ — craps.js (games4)
   The craps page (craps.html, craps.css, games.css, games2.css): two paper dice, the player the shooter, and a table
   of plain keys. One key under the thumb: Roll.

   THE GAME is the contract's (GAMES_SPEC_ADDENDA.md J.6, gamesmath2.js CrapsGame): one round is one come-out to its
   end. The player brings TABLE MONEY to it (held at the open: no money can arrive in the middle of a round); every bet
   comes out of it, a bet that wins goes back to it with its winnings set aside, and what is left comes back with the
   winnings when the round ends. Every roll is one signed decision carrying the bets made before it. When the point is
   made while come bets still lie on numbers, the dice roll on by themselves until each is decided.

   THE PAGE: the dice in their tray, the puck (off on the come-out, on its number once there is a point) and the last
   totals; ONE LINE that says what the dice must do now; and every bet the game has as a key in plain words. A press
   puts the chip on a key; a bet that cannot be made now is quiet and says why when pressed. What lies on each key is
   on it; what was pressed since the last roll is underlined and can be undone. After a roll the keys it decided show
   it (won, lost), a come bet travels to its number, and the line over the key says what the roll paid.

   The page keeps the table itself (the same engine the demo's game server and the contract's replay use), so every
   reason and every sum is its own; the server's frames only bring the dice. The socket is gamesession.js's. */
(function () {
  'use strict';

  var G = window.ConfettiGamesMath, M = window.ConfettiGames2, GSM = window.ConfettiGameSession, U = GSM.util, K = window.ConfettiGames2Kit, W = G.WIRE.craps, CR = M.CR;
  var h = U.h, add = U.add, btn = U.btn, txt = U.txt, show = U.show, usd = U.usd, usdShort = U.usdShort, perf = U.perf, lsGet = U.lsGet, lsSet = U.lsSet, reduced = U.reduced;
  var from6 = K.from6, cents = K.cents;
  var LS = { amt: 'confetti.craps.amount', chip: 'confetti.craps.chip', last: 'confetti.craps.last' };
  var UNIT = { game: 'craps', name: 'craps', unit: 'round', Unit: 'Round', units: 'rounds', fixed: 'when the round was opened', GS: null, capped: function () { return !!(ST && ST.capped); }, cap: function () { return ST ? ST.cap : null; } };
  var CLOCK_SHOW = 20000, SAID_MS = 1700;
  var NUMBER = ['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
  var PAYS = { 4: '9 to 5', 10: '9 to 5', 5: '7 to 5', 9: '7 to 5', 6: '7 to 6', 8: '7 to 6' };
  var TRUE = { 4: '2 to 1', 10: '2 to 1', 5: '3 to 2', 9: '3 to 2', 6: '6 to 5', 8: '6 to 5' }, LAID = { 4: '1 to 2', 10: '1 to 2', 5: '2 to 3', 9: '2 to 3', 6: '5 to 6', 8: '5 to 6' };

  var el = {}, GS = null, OWED = null, ST = null, A = null;
  var P = { chip: 5, pend: [], last: null, res: null, key: null, why: '', lineKey: '', clockShown: false, flash: {}, stateKey: '', lastRoll: null, trail: [] };
  var GAME = null, history = [], usedCommits = {};

  function b6(v) { return v == null ? null : BigInt(Math.round(v * 100)) * 10000n; }
  function st() { return { cap: ST ? ST.cap : null, room: ST ? ST.room : null, maxBet: ST && ST.maxBet != null ? ST.maxBet : b6(GS.S.maxBet), fullX100: ST && ST.fullX100 ? ST.fullX100 : M.FULL_X100.craps }; }
  function crOpts() { return ST ? { odds: ST.odds, layMax: ST.layMax, minWager: ST.minWager, maxWagersPerRoll: ST.maxWagersPerRoll, maxWagers: ST.maxWagers, maxRolls: ST.maxRolls } : null; }
  function minBet() { return GS.S.minBet > 0 ? GS.S.minBet : 1; }
  function playing() { return !!GAME && !GAME.over; }
  function maxStake6() { var s = st(), v = ST && ST.maxStake != null ? ST.maxStake : M.crMaxStake(s); return v != null && s.maxBet != null && v > s.maxBet ? s.maxBet : v; }
  function u6(v) { return usdShort(from6(v)); }
  function rnd() { return 1 + Math.floor(Math.random() * 6); }

  /* ==== the bets ==== */
  /* what was pressed since the last roll, one wager a key (a roll carries eight at most) */
  function merged(list) {
    var out = [], by = {};
    (list || P.pend).forEach(function (w) { var k = w.kind + ':' + w.number; if (by[k]) by[k].amount += w.amount; else { by[k] = { kind: w.kind, number: w.number, amount: w.amount }; out.push(by[k]); } });
    return out;
  }
  function pendTotal(list) { return (list || P.pend).reduce(function (a, w) { return a + w.amount; }, 0n); }
  function pendOn(kind, number) { var a = 0n; P.pend.forEach(function (w) { if (w.kind === kind && w.number === number) a += w.amount; }); return a; }
  /* the table as it stands: the round in play, or an empty table with the money the player brings */
  function table() { return GAME && !GAME.over ? GAME.cr : new M.CrapsGame(b6(A && A.usd > 0 ? A.usd : 0), crOpts()); }
  /* ... and as it will stand at the next roll, with what was pressed */
  function tableWith() { var t = table().clone(); merged().forEach(function (w) { t.put(w); }); return t; }
  function betName(kind, number, cap) {
    var s = kind === CR.PASS ? 'the pass line' : kind === CR.DONT ? 'don’t pass' : kind === CR.ODDS ? 'the odds' : kind === CR.LAY ? 'the lay odds' : kind === CR.COME ? (number ? 'come on ' + number : 'come') : kind === CR.DCOME ? (number ? 'don’t come on ' + number : 'don’t come')
      : kind === CR.COME_ODDS ? 'the odds on come ' + number : kind === CR.DCOME_ODDS ? 'the lay on don’t come ' + number : kind === CR.PLACE ? 'place ' + number : 'the field';
    return cap ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  }
  /* why a bet may not be made now, in plain words (the table's own reason) */
  function whyNot(kind, number, why, t) {
    if (why === 'over') return 'The round is over.';
    if (why === 'comeout') return kind === CR.PASS ? 'The pass line is bet before the come-out roll only. With a point on, Come is the same bet.' : 'Don’t pass is bet before the come-out roll only. With a point on, Don’t come is the same bet.';
    if (why === 'point') return kind === CR.ODDS || kind === CR.LAY ? 'Odds go behind a line bet once a point is on: after the come-out roll.' : kind === CR.PLACE ? 'A number is placed once a point is on: after the come-out roll.' : 'Come and don’t come open once a point is on: after the come-out roll.';
    if (why === 'nopass') return 'Odds go behind a pass line bet, and there is none on the table.';
    if (why === 'nodont') return 'Lay odds go behind a don’t pass bet, and there is none on the table.';
    if (why === 'nocome' || why === 'nodcome') return 'Odds go on a come bet that lies on that number.';
    if (why === 'full') { var x = kind === CR.ODDS ? t.oddsX[t.point] : kind === CR.COME_ODDS ? t.oddsX[number] : t.layX, n = kind === CR.ODDS || kind === CR.LAY ? t.point : number; return 'The most odds are on: ' + x + ' times the bet in front' + (kind === CR.ODDS || kind === CR.COME_ODDS ? ' on a ' + n : '') + '.'; }
    return 'That bet cannot be made now.';
  }
  function press(kind, number) {
    var g = GAME;
    number = number || 0;
    if (!GS.S.booted || (g && !g.over && g.phase !== 'turn')) return;
    if (g && g.over) { GAME = null; P.flash = {}; }
    P.res = null;
    var t = tableWith(), r = t.room(kind, number), amount = b6(P.chip), fresh = !P.pend.some(function (w) { return w.kind === kind && w.number === number; });
    if (r.why) return quiet(whyNot(kind, number, r.why, t));
    if (r.most != null && amount > r.most) amount = r.most;                         /* (the rest of what the odds may still be) */
    if (amount < t.minWager) return quiet('The least a bet may be is ' + u6(t.minWager) + (r.most != null ? ': the odds take ' + u6(r.most) + ' more.' : '.'));
    if (amount > t.free) return quiet(playing() ? 'Your free table money is ' + usd(from6(t.free)) + ': not enough for ' + u6(amount) + ' more.' : 'That is over the ' + usdShort(A.usd) + ' of table money you bring: bring more, or bet less.');
    if (fresh && merged().length >= t.maxPerRoll) return quiet('A roll takes ' + t.maxPerRoll + ' new bets at most.');
    if (fresh && table().wagers + merged().length >= t.maxWagers) return quiet('A round takes ' + t.maxWagers + ' bets at most.');
    P.pend.push({ kind: kind, number: number, amount: amount });
    P.bump = kind + ':' + number;
    GS.say(''); K.buzz(0);
    paintAll();
    P.bump = '';
  }
  function quiet(words) { GS.say(words, false, 7000); paintAll(); }
  function undo() { if (!P.pend.length || (GAME && !GAME.over && GAME.phase !== 'turn')) return; P.pend.pop(); GS.say(''); paintAll(); }

  /* ==== the dice ==== */
  var DICE = { anims: [], flick: 0, t: 0 };
  function face(i, v) { el.die[i].setAttribute('data-v', String(v)); }
  function stopDice() { var a = DICE.anims; DICE.anims = []; a.forEach(function (x) { try { x.cancel(); } catch (e) { /* gone */ } }); clearInterval(DICE.flick); DICE.flick = 0; clearTimeout(DICE.t); }
  /* in the hand: they rattle until the roll is known */
  function shake() {
    stopDice();
    if (reduced()) return;
    el.die.forEach(function (d, i) {
      DICE.anims.push(d.animate([{ transform: 'translate(0,0) rotate(0deg)' }, { transform: 'translate(' + (i ? 5 : -6) + 'px,-7px) rotate(' + (i ? 14 : -16) + 'deg)' }, { transform: 'translate(' + (i ? -4 : 5) + 'px,-3px) rotate(' + (i ? -10 : 12) + 'deg)' }, { transform: 'translate(0,0) rotate(0deg)' }],
        { duration: 250 + i * 45, iterations: Infinity, easing: 'ease-in-out' }));
    });
    DICE.flick = setInterval(function () { face(0, rnd()); face(1, rnd()); }, 85);
  }
  /* thrown: across the tray, a bounce, and they lie on their numbers. -> a promise for the dice at rest */
  function land(vals, ms) {
    return new Promise(function (res) {
      stopDice();
      if (reduced() || !(ms > 0)) { face(0, vals[0]); face(1, vals[1]); res(); return; }
      var left = 2, over = false;
      function done() { if (over) return; if (--left > 0) return; over = true; clearInterval(DICE.flick); DICE.flick = 0; clearTimeout(DICE.t); face(0, vals[0]); face(1, vals[1]); res(); }
      DICE.flick = setInterval(function () { face(0, rnd()); face(1, rnd()); }, 70);
      DICE.t = setTimeout(function () { clearInterval(DICE.flick); DICE.flick = 0; face(0, vals[0]); face(1, vals[1]); }, ms * 0.52);
      el.die.forEach(function (d, i) {
        var x = i ? -84 : -122, a = d.animate([
          { transform: 'translate(' + x + 'px,-22px) rotate(' + (i ? -250 : -330) + 'deg)', offset: 0 },
          { transform: 'translate(' + Math.round(x * 0.3) + 'px,5px) rotate(' + (i ? -80 : -110) + 'deg)', offset: 0.46 },
          { transform: 'translate(' + Math.round(x * 0.12) + 'px,-9px) rotate(' + (i ? -30 : -42) + 'deg)', offset: 0.66 },
          { transform: 'translate(' + Math.round(x * 0.03) + 'px,2px) rotate(' + (i ? -6 : -9) + 'deg)', offset: 0.85 },
          { transform: 'translate(0,0) rotate(0deg)', offset: 1 }], { duration: ms + i * 50, easing: 'cubic-bezier(0.3, 0.6, 0.5, 1)' });
        DICE.anims.push(a);
        a.onfinish = done; a.oncancel = done;
      });
    });
  }
  function skip() { var g = GAME; if (!g || g.over || g.phase === 'turn') return; g.skip = true; DICE.anims.slice().forEach(function (a) { try { a.finish(); } catch (e) { /* gone */ } }); if (g.wake) g.wake(); paintKey(); }

  /* ==== a round ==== */
  function freeCommit() { var c = GS.S.commits || [], i; for (i = 0; i < c.length; i++) if (!usedCommits[c[i]]) return c[i]; return null; }
  /* sit down: the table money goes in; the bets already pressed ride the first roll, sent the moment the table is open */
  function start() {
    var stake6 = b6(A.usd), nonce = GS.nextNonce(), commit = freeCommit();
    if (!commit || playing()) return;
    var seed = GS.playerSeed({ stake: stake6, wagers: merged() }), cap6 = ST && ST.cap != null ? ST.cap : 0n;
    var bet = { player: GS.me(), stake: stake6, payCap: cap6, commit: commit, playerSeed: seed, nonce: nonce };
    bet.sig = GS.sign('bet', bet);
    var g = { nonce: String(nonce), gameId: '', stake6: stake6, usd: A.usd, commit: commit, playerSeed: seed, signed6: cap6, cap6: null, phase: 'sent', paid: false, over: false, cr: new M.CrapsGame(stake6, crOpts()),
      acts: [], rolls: [], queue: [], busy: false, skip: false, wake: null, turn: null, deadline: 0, before: null, sentPend: null, thrownAt: 0, first: true, early: [], contract: GS.S.demo ? 'demo' : String(GS.S.addr || '') };
    if (!GS.send(W.bet(bet))) { GS.say('The connection dropped. Nothing was staked.', false, 5000); paintAll(); return; }
    GAME = g; usedCommits[commit] = true;
    P.res = null; P.flash = {}; P.trail = []; P.lastRoll = null; GS.say('');
    P.last = P.pend.map(function (w) { return { kind: w.kind, number: w.number, amount: w.amount }; });
    try { lsSet(LS.last, JSON.stringify(P.last.map(function (w) { return { kind: w.kind, number: w.number, amount: String(w.amount) }; }))); } catch (e) { /* not kept */ }
    GS.showTable();
    shake(); g.thrownAt = perf();
    paintAll();
  }
  function onOpened(m) {
    var g = GAME;
    if (!g || g.nonce !== m.nonce) return;
    g.gameId = m.gameId; g.phase = 'open';
    if (m.payCap != null) g.cap6 = m.payCap;
    if (!g.paid) { g.paid = true; GS.demoMove(-g.usd); GS.spent(g.usd); }
    paintAll();
    var early = g.early; g.early = [];
    early.forEach(function (x) { if (GAME === g) onFrame(x[0], x[1]); });
  }
  /* one roll: the bets pressed since the last are signed with it and go on the table */
  function roll() {
    var g = GAME;
    if (!g || g.over || g.phase !== 'turn' || !g.turn) return;
    var ws = merged(), step = g.turn.step, a = { player: GS.me(), gameId: g.gameId, step: step, wagers: ws };
    a.sig = GS.sign('act', { gameId: g.gameId, step: step, wagers: ws });
    if (!GS.send(W.act(a))) { GS.say('The connection dropped before that could be sent. Press again.', false, 5000); paintAll(); return; }
    g.before = g.cr.clone(); g.sentPend = P.pend; g.sentTurn = g.turn;
    ws.forEach(function (w) { g.cr.put(w); });
    g.acts.push(ws.map(function (w) { return { kind: w.kind, number: w.number, amount: w.amount }; }));
    P.pend = []; P.flash = {}; P.lastRoll = null;
    g.phase = 'rolling'; g.turn = null; g.deadline = 0; g.skip = false;
    GS.say('');
    if (!g.first) { shake(); g.thrownAt = perf(); }
    g.first = false;
    K.buzz(0);
    paintAll();
  }
  /* the frames of a roll wait for the dice: one roll is shown at a time, in order */
  function pump() {
    var g = GAME;
    if (!g || g.busy || g.over) return;
    var f = g.queue.shift();
    if (!f) return;
    if (f.t === 'turn') {
      g.turn = { step: f.m.step, can: f.m.can }; g.deadline = f.m.deadline; g.phase = 'turn'; g.skip = false; g.before = null; g.sentPend = null;
      /* the table is open: the first roll goes at once, with the bets pressed before sitting down */
      if (g.first) { roll(); return; }
      paintAll();
      pump();
      return;
    }
    if (f.t === 'result') { finish(g, f.m); return; }
    var auto = g.cr.phase === 'finish', r;
    if (g.cr.phase === 'over') { pump(); return; }
    g.busy = true; g.phase = 'rolling';
    /* the dice are in the hand for a moment at least; then the throw. The table keeps its bets as they lie until the
       dice have landed: nothing on the page moves ahead of them */
    var wait = g.skip || reduced() ? 0 : auto ? 260 : Math.max(0, 330 - (perf() - g.thrownAt));
    if (auto && !g.skip) shake();
    paintKey();
    sleep(g, wait).then(function () { return land(f.d.dice, g.skip ? 0 : auto ? 480 : 560); }).then(function () {
      if (GAME !== g || g.over) return;
      try { r = g.cr.roll(f.d.dice); } catch (e) { r = null; }
      if (!r) return;
      g.rolls.push([f.d.dice[0], f.d.dice[1]]);
      showRoll(g, r);
      return sleep(g, g.skip ? 30 : r.over ? 700 : g.cr.phase === 'finish' || auto ? 950 : 380);
    }).then(function () { if (GAME === g) { g.busy = false; pump(); } });
  }
  /* a pause the Skip key ends at once */
  function sleep(g, ms) { if (!(ms > 0)) return Promise.resolve(); return new Promise(function (res) { var t = setTimeout(done, ms); function done() { clearTimeout(t); if (g.wake === done) g.wake = null; res(); } g.wake = done; }); }
  /* what a roll decided, said: on the keys, in the line under the dice, and in money over the key */
  /* THE BIG TABLE, WHILE A ROUND RUNS. What comes back is the table money left and the winnings, and the round's profit
     is paid up to its limit (the one the round opened with). So of the winnings, what counts is the limit and whatever
     the round has lost: no figure of the winnings, the running one or a roll's own, is ever shown above that. */
  function roundLimit(g) {
    if (!bigOn() || !g) return null;
    var c = g.cap6 != null ? g.cap6 : g.signed6 > 0n ? g.signed6 : null;
    return c != null ? c : ST && ST.owedAbove != null ? ST.owedAbove : null;
  }
  function wonPaid(g, free, standing, won) {
    var c = roundLimit(g);
    if (c == null || g.stake6 == null) return won;
    var lost = g.stake6 - free - standing, most = c + (lost > 0n ? lost : 0n);
    return won > most ? most : won;
  }
  /* (paid: on a roll whose winnings the limit cut, the cents of each winner that count, by its place in r.decided) */
  function rollWords(r, paid) {
    var out = [];
    r.decided.forEach(function (d, i) {
      var n = betName(d.kind, d.number, true), many = /odds/i.test(n);      /* ("the odds win", "the pass line wins") */
      if (d.outcome === 'win') { var pc = paid ? paid[i] || 0 : null; out.push({ t: n + (many ? ' win' : ' wins') + (pc == null ? ' ' + usd(K.floor6(d.won)) : pc > 0 ? ' ' + usd(pc / 100) : ''), v: d.won, k: 1 }); }
      else if (d.outcome === 'lose') out.push({ t: n + (many ? ' lose ' : ' loses ') + u6(d.amount), v: d.amount, k: -1 });
      else if (d.outcome === 'push') out.push({ t: n + (many ? ' are a push' : ' is a push'), v: 0n, k: 0 });
      else if (d.outcome === 'moved') out.push({ t: n + ' goes to the ' + d.to, v: 0n, k: 0 });
      else out.push({ t: n + (many ? ' come back' : ' comes back'), v: 0n, k: 0 });
    });
    return out;
  }
  function stateOf(g, r) {
    var t = r.total, n = NUMBER[t], c = g.cr;
    if (r.outcome === 'natural' && r.over && r.i === 0) return n + ': a natural.';
    if (r.outcome === 'craps' && r.i === 0) return n + ': craps.';
    if (r.i === 0 && c.point === t && !r.over) return n + '. The point is ' + t + '.';
    if (r.outcome === 'point made' && g.rolls.length === g.madeAt) return n + ': the point is made.';
    if (r.outcome === 'seven out') return 'Seven out.';
    if (r.outcome === 'roll limit') return n + '. Sixty rolls: everything on the table comes back.';
    if (g.madeAt && g.rolls.length > g.madeAt) return n + (r.over ? '. Every come bet is decided.' : '. The dice roll on for your come bets.');
    return n + '.';
  }
  function showRoll(g, r) {
    if (r.outcome === 'point made' && !g.madeAt) g.madeAt = g.rolls.length;
    P.trail.push(r.total); if (P.trail.length > 12) P.trail.shift();
    P.flash = {};
    r.decided.forEach(function (d) {
      var key = d.kind === CR.COME_ODDS ? CR.COME + ':' + d.number : d.kind === CR.DCOME_ODDS ? CR.DCOME + ':' + d.number : d.kind + ':' + d.number, was = P.flash[key];
      var cls = d.outcome === 'win' ? 'is-won' : d.outcome === 'lose' ? 'is-lost' : '';
      if (cls && was !== 'is-won') P.flash[key] = cls;
      if (d.kind === CR.COME && d.number) P.flash[CR.PLACE + ':' + d.number] = P.flash[CR.PLACE + ':' + d.number] || cls;       /* (a come bet lies on its number's key) */
      if (d.kind === CR.DCOME && d.number) P.flash[CR.PLACE + ':' + d.number] = P.flash[CR.PLACE + ':' + d.number] || cls;
    });
    var won = r.decided.reduce(function (a, d) { return a + d.won; }, 0n), lost = r.decided.reduce(function (a, d) { return a + (d.outcome === 'lose' ? d.amount : 0n); }, 0n);
    /* (the big table: how much of this roll's winnings counts toward what the round is paid; less than they are, and the
       winners are said at what counts, with the one line of the limit) */
    var lim = roundLimit(g), paidMap = null;
    if (lim != null && won > 0n) {
      var cr = g.cr, after = wonPaid(g, cr.free, cr.standing(), cr.won), lostB = g.stake6 - cr.free - cr.standing() - lost, mostB = lim + (lostB > 0n ? lostB : 0n), wonB = cr.won - won, inc = after - (wonB > mostB ? mostB : wonB);
      if (inc < 0n) inc = 0n;
      if (inc < won) paidMap = K.paidShares(r.decided.map(function (d, i) { return { k: i, w: d.outcome === 'win' ? Number(d.won / 10000n) : 0 }; }), K.floor6(inc));
    }
    var parts = rollWords(r, paidMap);
    /* the line names the most money first: what won when the roll won more than it lost, else what lost */
    var lead = won > lost ? 1 : -1;
    parts = parts.map(function (x, i) { x.i = i; return x; }).sort(function (a, b) { var ga = a.k === lead ? 0 : a.k === -lead ? 1 : 2, gb = b.k === lead ? 0 : b.k === -lead ? 1 : 2; return ga - gb || (b.v > a.v ? 1 : b.v < a.v ? -1 : a.i - b.i); });
    var words = parts.map(function (x) { return x.t; });
    P.lastRoll = { state: stateOf(g, r), words: words, won: won, lost: lost, at: perf(), total: r.total, cut: !!paidMap };
    P.stateNew = true;
    live(P.lastRoll.state + ' ' + words.join('. '));
    if (won > 0n) K.buzz(0);
    var fl = P.flash;
    setTimeout(function () { if (P.flash === fl) { P.flash = {}; paintBets(); } }, 1500);
    setTimeout(function () { if (GAME === g && !g.over) paintTray(); }, 2700);
    paintAll();
  }
  /* the round is over: what comes back is the table money left and the winnings; the table's limit may cut its profit */
  function finish(g, m) {
    if (g.over) return;
    var c0 = g.cr, rp = c0.phase === 'over' ? c0.payout() : c0.payout() + c0.standing(), cap6 = g.cap6 != null ? g.cap6 : g.signed6 > 0n ? g.signed6 : null, c = M.capCut(rp, g.stake6, cap6);
    g.rule6 = rp; g.pay6 = c.payout; g.closed = bigOn() && !!c.cut; g.cut = bigOn() ? null : K.cutOf(c, cap6); g.capUsd = cap6 != null ? from6(cap6) : null;
    g.outcome = m.outcome || c0.outcome; g.abandoned = !!m.abandoned;
    g.over = true; g.phase = 'over'; g.turn = null; g.deadline = 0; g.queue = []; g.busy = false;
    stopDice();
    var pay = K.floor6(g.pay6), net = cents(pay - g.usd);      /* (said to the cent below what is paid: games2.js) */
    K.payDemo(GS, g.pay6);
    if (GS.S.demo && GS.demoRefill(Math.max(A.usd, minBet()))) GS.say(GS.refillWords(), true, 6000);
    if (m.payout != null && m.payout !== g.pay6) GS.say('The server pays ' + usd(from6(m.payout)) + ' for that round: Fair? shows the check.', false, 9000);
    var res = words(g, pay, net); if (g.closed && !(ST && ST.capped)) { GS.S.paused = true; document.documentElement.classList.add('gm-closed'); }      /* (the house is empty: the table is closed; the next status says so too) */
    P.res = { gameId: g.gameId, pay: pay, net: net, usd: g.usd, outcome: g.outcome, words: res, cut: g.cut, at: perf(), rolls: g.rolls.length };
    record(g, pay, net, res);
    if (!GS.S.demo) GS.readSoon();
    live(res.say);
    var owed = g.cut ? g.cut.owed : 0;
    K.confetti({ net: cents(net + owed), stake: g.usd, at: el.tray });      /* (a round that ends up: games2.js) */
    if ((net > 0 || owed) && cents(net + owed) >= g.usd) {
      var lv = K.bigLevel(10 * cents(net + owed) / g.usd);
      K.bigCard(el.stage, '+' + usd(cents(net + owed)), res.capCut ? 'the most a win pays now' : res.closed ? 'everything in the house' : g.rolls.length + (g.rolls.length === 1 ? ' roll' : ' rolls'), lv, 2600);
      K.buzz(Math.max(0.3, lv));
    }
    paintAll();
    /* the same come-out bets lie ready for the next round (pressed again, to be rolled or undone) */
    setTimeout(function () {
      if (GAME !== g) return;
      if (!P.pend.length && P.last && P.last.length && pendTotal(P.last) <= b6(A.usd > 0 ? A.usd : 0)) { GAME = null; P.pend = P.last.map(function (w) { return { kind: w.kind, number: w.number, amount: w.amount }; }); P.flash = {}; }
      paintAll();
    }, SAID_MS + 40);
  }
  function outcomeWords(o) { return o === 'natural' ? 'A natural' : o === 'craps' ? 'Craps' : o === 'point made' ? 'The point is made' : o === 'seven out' ? 'Seven out' : o === 'roll limit' ? 'Sixty rolls' : 'The round is over'; }
  /* the result in plain words */
  function words(g, pay, net) {
    var o = outcomeWords(g.outcome), stake = usdShort(g.usd), small = o + ', ' + g.rolls.length + (g.rolls.length === 1 ? ' roll' : ' rolls'), say, key, line;
    if (g.closed) { var wc = K.owedBig(UNIT, o, g.gameId, pay, null, net); wc.small = small; return wc; }
    if (g.cut) { var w = K.owedWords(UNIT, o, g.gameId, g.cut, net); w.net = net; w.small = small; w.owed = g.cut.owed; return w; }
    if (net > 0) { say = o + '. ' + usd(pay) + ' comes back of the ' + stake + ' you brought: you win ' + usd(net) + '.'; key = 'You win ' + usd(net); line = small + '. You won ' + usd(net) + '.'; }
    else if (net === 0) { say = o + '. Your ' + stake + ' of table money is back: even.'; key = 'Even: ' + stake + ' back'; line = small + '. Your ' + stake + ' came back.'; }
    else if (pay > 0) { say = o + '. ' + usd(pay) + ' comes back of the ' + stake + ' you brought: ' + usd(-net) + ' stays with the house.'; key = usd(pay) + ' back'; line = small + '. ' + usd(pay) + ' came back of ' + stake + '.'; }
    else { say = o + '. Your ' + stake + ' of table money stays with the house.'; key = o; line = small + '. The house took ' + usd(g.usd) + '.'; }
    return { say: say, short: say, key: key, line: line, net: net, small: small };
  }
  function record(g, pay, net, res) {
    var rec = { gameId: g.gameId, nonce: g.nonce, at: Date.now(), contract: g.contract, usd: g.usd, acts: g.acts.map(function (ws) { return ws.map(function (w) { return { kind: w.kind, number: w.number, amount: String(w.amount) }; }); }), rolls: g.rolls.slice(), outcome: g.outcome, abandoned: g.abandoned, pay: pay, pay6: String(g.pay6), net: net,
      commit: g.commit, playerSeed: g.playerSeed, serverSeed: g.serverSeed || '', capUsd: g.capUsd, cut: g.cut, chainCut: g.chainCut || null, what: g.cut ? res.small + ' on ' + usdShort(g.usd) + ' of table money' : '',
      res: { say: res.say, short: res.short, line: res.line, key: res.key, small: res.small, net: net }, isNew: true, v: 1 };
    history.unshift(rec);
    if (history.length > 40) history.length = 40;
    if (rec.cut) OWED.keep(rec);
    paintList();
  }
  function onSettled(m) {
    var g = GAME && GAME.gameId === m.gameId ? GAME : null, rec = history.filter(function (x) { return x.gameId === m.gameId && !x.kept; })[0];
    var chain = m.capped ? { owed: from6(m.capped.shortfall), paid: from6(m.capped.paidProfit), rule: from6(m.capped.ruleProfit) } : null;
    if (g) { g.serverSeed = m.serverSeed; g.chainCut = chain; }
    if (rec) { rec.serverSeed = m.serverSeed; if (chain) rec.chainCut = chain; rec.v++; OWED.update(rec); if (FAIR.sh && FAIR.sh.isOpen && FAIR.id === rec.gameId) fillFair(); paintList(); }
    if (bigOn() && (K.emptied(GS, P, UNIT, m) || K.capSaid(GS, P, UNIT, m))) paintAll();
  }
  function onRefused(m) {
    var g = GAME;
    if (!g) return;
    if (!g.gameId && (!m.nonce || m.nonce === g.nonce)) {
      GAME = null; stopDice();
      if (g.paid) GS.demoMove(g.usd);
      if (!GS.S.demo) GS.readSoon();
      GS.say(refusedWords(m.why, m), false, 9000);
      paintAll();
      return;
    }
    if (m.gameId === g.gameId && g.before && g.phase === 'rolling' && !g.busy) {
      /* the roll was not taken: the table as it was, the bets pressed again */
      g.cr = g.before; g.before = null; g.acts.pop(); P.pend = g.sentPend || []; g.sentPend = null; g.turn = g.sentTurn; g.phase = 'turn';
      stopDice();
      var w = String(m.why || '').toLowerCase();
      GS.say(w === 'over your table money' ? 'Those bets are more than your free table money. Nothing was rolled.' : w === 'too many wagers' ? 'That is more bets than one roll takes. Nothing was rolled.' : K.refusedActCommon(m.why) || 'That roll could not be taken just now. Press again.', false, 8000);
      paintAll();
    }
  }
  function refusedWords(why, m) {
    var w = String(why || '').toLowerCase(), s = st(), c = K.refusedCommon(UNIT, why), most = m && m.maxStake != null ? U.floorCents(from6(m.maxStake)) : null;
    if (c) return c;
    if (w === 'stake over the maximum') return 'A round takes ' + (s.maxBet != null ? usdShort(from6(s.maxBet)) : 'less') + ' of table money at most. Nothing was taken.';
    if (w.indexOf('the house cannot cover') === 0) return 'The house cannot cover that much table money right now' + (most > 0 ? ': the most is ' + usd(most) : '') + '. Nothing was taken.';
    if (w === 'you already have a game open') return 'A round of yours is still open. It finishes first.';
    return 'The game server did not take that round. Nothing left your wallet.';
  }
  /* a page loaded again while a round of this wallet is open (live): the table as the server has it */
  function resume(m, raw) {
    if (playing() || m.result || !m.gameId || !raw) return;
    var stake6 = m.stake || 0n, g = { nonce: '', gameId: m.gameId, stake6: stake6, usd: from6(stake6), commit: '', playerSeed: '', signed6: 0n, cap6: m.payCap != null ? m.payCap : null, phase: 'open', paid: true, over: false, cr: new M.CrapsGame(stake6, crOpts()),
      acts: [], rolls: [], queue: [], busy: false, skip: false, wake: null, turn: null, deadline: 0, before: null, sentPend: null, thrownAt: 0, first: false, early: [], contract: GS.S.demo ? 'demo' : String(GS.S.addr || '') };
    var acts = Array.isArray(raw.actions) ? raw.actions : [], rolls = Array.isArray(raw.rolls) ? raw.rolls : [], ai = 0;
    try {
      rolls.forEach(function (r) {
        if (g.cr.phase !== 'finish') { var a = acts[ai++], ws = W.wagers(Array.isArray(a) ? a : a && Array.isArray(a.wagers) ? a.wagers : []).map(function (w) { return { kind: w.kind, number: w.number, amount: w.amount }; }); ws.forEach(function (w) { g.cr.put(w); }); g.acts.push(ws); }
        var d = [Number(r.dice[0]), Number(r.dice[1])], rr = g.cr.roll(d);
        g.rolls.push(d); P.trail.push(rr.total); if (rr.outcome === 'point made' && !g.madeAt) g.madeAt = g.rolls.length;
      });
    } catch (e) { return; }
    GAME = g; P.pend = []; P.res = null;
    var last = g.rolls[g.rolls.length - 1]; if (last) { face(0, last[0]); face(1, last[1]); }
    if (m.turn) { var t = G.COMMON.read('craps', Object.assign({ t: 'turn', game: 'craps', gameId: m.gameId }, m.turn)); if (t) { g.turn = { step: t.step, can: t.can }; g.deadline = t.deadline; g.phase = 'turn'; } }
    GS.say('Your round is still open: here it is.', true, 6000);
    paintAll();
  }

  /* ==== what may be rolled, and why not ==== */
  function problem() {
    var S = GS.S, a = A.usd, s = st(), most = maxStake6(), total = pendTotal();
    if (S.moved) return { key: 'Reload the page', why: S.notice };
    if (S.paused) return { key: 'This table is closed for now', why: 'This table is closed for now.', closed: true };
    if (!(a > 0)) return { key: 'Type the table money', why: '', empty: true };
    if (a < minBet() - 1e-9) return { key: 'The least is ' + usdShort(minBet()), why: 'A round takes ' + usdShort(minBet()) + ' of table money at least.' };
    if (s.maxBet != null && b6(a) > s.maxBet) return { key: 'The most is ' + usdShort(from6(s.maxBet)), why: 'A round takes ' + usdShort(from6(s.maxBet)) + ' of table money at most.' };
    /* (a largest table money of 0: not even the smallest fits right now; said as closed for the moment, never as "the most is $0") */
    if (most != null && most <= 0n) return { key: 'Closed for a moment', why: 'Right now the house cannot cover a round of craps. It opens again by itself.' };
    if (most != null && b6(a) > most) return { key: 'The most is ' + usdShort(U.floorCents(from6(most))) + ' now', why: 'Right now the house covers ' + usd(U.floorCents(from6(most))) + ' of table money.' };
    if (S.bal != null && a > S.bal + 1e-9) return { key: 'Not enough USDC', why: GS.holds() + '.', funds: true };
    if (!(S.demo && !S.walk) && S.account && GS.room() + 1e-9 < a && S.bal != null && S.bal >= a) return { key: 'Set up to play', why: 'This device\'s set-up does not cover ' + usdShort(a) + ' more. One sheet sets it up again.', act: 'setup' };
    if (!P.pend.length) return { key: 'Place a bet', why: '', empty: true };
    if (total > b6(a)) return { key: 'Bets over the table money', why: 'Your bets come to ' + u6(total) + ', and you bring ' + usdShort(a) + ' of table money: bring more, or undo a bet.' };
    return null;
  }
  /* the table's limit on this round: null when no round of this table money can win more than it */
  /* the table that takes a big bet (config contracts.craps2): a win bigger than everything in the house is paid all of it
     and the table closes; nothing is ever owed (the owner, 2026-11-30) */
  function bigOn() { return !!(ST && ST.big); }
  function overCap(usdV) {
    var cap6 = ST ? (bigOn() ? ST.owedAbove : ST.cap) : null, a = usdV == null ? A.usd : usdV;
    if (cap6 == null || !(a > 0)) return null;
    var most = M.crMaxProfit(b6(a), ST && ST.maxRolls);
    if (most <= cap6) return null;
    return { cap6: cap6, what: '' };
  }
  function beside() { return !!(el.root && el.root.classList.contains('is-beside')); }
  function chipWhy(v) {
    var S = GS.S, s = st(), most = maxStake6();
    if (v < minBet() - 1e-9) return 'A round takes ' + usdShort(minBet()) + ' of table money at least.';
    if (s.maxBet != null && b6(v) > s.maxBet) return 'A round takes ' + usdShort(from6(s.maxBet)) + ' of table money at most.';
    if (most != null && most <= 0n) return 'Right now the house cannot cover a round of craps. It opens again by itself.';
    if (most != null && b6(v) > most) return 'Right now the house covers ' + usd(U.floorCents(from6(most))) + ' of table money.';
    if (S.bal != null && v > S.bal + 1e-9) return GS.holds() + ': not enough to bring ' + usdShort(v) + '.';
    return '';
  }

  /* ==== painting ==== */
  function keyState() {
    var S = GS.S, g = GAME, gt, pr, R = P.res, more = pendTotal();
    if (!S.booted) return { label: 'One moment…', busy: true };
    if (S.busy) return { label: S.busy, busy: true };
    if (g && !g.over) {
      if (g.phase === 'turn') return { label: more > 0n ? 'Roll · ' + u6(more) + ' more' : 'Roll', act: 'roll' };
      if (g.skip || g.phase === 'sent' || g.phase === 'open') return { label: 'Rolling…', busy: true };
      return { label: 'Skip', act: 'skip', ghost: true };
    }
    if (g && g.over && R && perf() - R.at < SAID_MS) return { label: R.words.key, said: R.net > 0 || R.cut ? 'won' : R.pay > 0 ? 'even' : 'lost' };
    if ((gt = GS.gate())) return { label: gt.label, act: gt.act, busy: !!gt.busy, why: gt.why || '' };
    if (S.netDown) return { label: 'Reconnecting…', busy: true };
    if ((pr = problem())) return { label: pr.key, dis: !pr.act, act: pr.act, why: pr.why || '', empty: !!pr.empty };
    if (!freeCommit()) return { label: 'One moment…', busy: true };
    return { label: (R ? 'Roll again ' : 'Roll ') + u6(more), act: 'start' };
  }
  function paintKey() {
    var k = keyState(), b = el.go;
    P.key = k; P.why = k.why || '';
    txt(b, k.label);
    b.className = 'sm-btn gm-go ' + (k.ghost ? 'is-ghost' : k.said ? 'is-primary is-said is-' + k.said : 'is-primary') + (k.busy ? ' is-busy' : '') + (k.label.length > 22 ? ' is-long' : '');
    b.disabled = !!k.dis;
    if (k.busy) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
    var lock = !!(GAME && !GAME.over && GAME.phase !== 'turn');
    el.undo.disabled = lock || !P.pend.length;
    Array.prototype.forEach.call(el.betChips.children, function (c) { c.setAttribute('aria-pressed', Number(c.getAttribute('data-usd')) === P.chip ? 'true' : 'false'); });
  }
  function paintSay() {
    var S = GS.S, s = S.say, g = GAME, text = '', cls = '', share = false, owe = false, clock = false, oc, R = P.res, L = P.lastRoll;
    if (s) { text = s.text; cls = s.ok ? 'is-ok' : 'is-bad'; }
    else if (g && !g.over && g.phase === 'turn' && g.deadline && g.deadline - GS.serverNow() < CLOCK_SHOW) clock = true;
    else if (R && R.cut && (!g || g.over) && perf() - R.at < 120000) { text = window.innerWidth < 375 ? R.words.short : R.words.say; cls = 'is-won'; owe = true; }
    else if (R && (!g || g.over) && perf() - R.at < 60000) { text = R.words.say; cls = R.net > 0 ? 'is-won' : 'is-ok'; share = R.net > 0 && R.net >= R.usd; }
    else if (g && !g.over) {
      /* (the big table, a round whose winnings are over what it is paid: the one line of the limit, with the roll's words) */
      var lim = roundLimit(g), capN = lim != null && g.cr.won > wonPaid(g, g.cr.free, g.cr.standing(), g.cr.won) ? K.owedAboveNodes(lim, null, !!(ST && ST.capped)) : null;
      if (g.phase === 'sent' || g.phase === 'open') { text = 'Your table money goes in, and the dice come out.'; cls = 'is-ok'; }
      else if (L && perf() - L.at < 30000 && L.words.length) {
        text = L.words.slice(0, 3).join('. ') + (L.words.length > 3 ? ', and ' + (L.words.length - 3) + ' more.' : '.'); cls = L.won > L.lost ? 'is-won' : 'is-ok';
        /* (with the limit's line: the roll's first words and how many more, so the two together stay two lines) */
        if (capN) { text = [L.words[0] + (L.words.length > 1 ? ', and ' + (L.words.length - 1) + ' more. ' : '. ')].concat(capN); cls = 'is-cap'; }
      }
      else if (capN) { text = capN; cls = 'is-cap'; }
      else if (L && perf() - L.at < 30000) { text = 'Nothing on the table was decided.'; cls = 'is-ok'; }
    }
    else if (P.why) { text = P.why; cls = 'is-bad'; }
    else if (GS.gate() && (text = GS.setupWords())) cls = 'is-ok';      /* (the key asks for the set-up: the line says what that is) */
    else if (!beside() && P.pend.length && (oc = overCap())) { text = bigOn() ? K.owedAboveNodes(oc.cap6, { word: 'win' }, ST && ST.capped) : K.capNodes(UNIT, oc.cap6, oc.what); cls = 'is-cap'; }
    else if ((text = GS.setupWords())) cls = 'is-ok';
    else if (S.notice) { text = S.notice; cls = 'is-ok'; }
    else if (S.booted && !GS.gate()) { text = P.pend.length ? '' : ['Press ', h('b', null, 'Pass line'), ' to put ' + usdShort(P.chip) + ' on it: you win when the dice do.']; cls = 'is-ok'; }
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
    txt(el.clockWord, 'The dice roll on without you at 0 · ' + Math.ceil(left / 1000));
  }
  function tick() {
    var g = GAME, near = !!(g && !g.over && g.phase === 'turn' && g.deadline && g.deadline - GS.serverNow() < CLOCK_SHOW);
    if (near || P.clockShown) paintSay();
    P.clockShown = near;
  }
  /* the tray: the puck, the totals; the line under it; the table money */
  function paintTray() {
    var g = GAME, t = table(), point = t.point && t.phase !== 'comeout' && !(g && g.over) ? t.point : 0, L = P.lastRoll, text;
    el.puck.className = 'cp-puck' + (point ? ' is-on' : '');
    txt(el.puck.firstChild, point ? String(point) : 'Off');
    var key = P.trail.join(',');
    if (el.trail._k !== key) { el.trail._k = key; el.trail.textContent = ''; P.trail.slice(-8).forEach(function (n, i, a) { add(el.trail, h('span', (i === a.length - 1 ? 'is-now' : '') + (n === 7 ? ' is-seven' : ''), String(n))); }); }
    /* (a short phone, an iPhone SE: the line in fewer words, so that it is one line and every bet is over the bar) */
    var brief = !!(window.matchMedia && window.matchMedia('(max-height: 720px) and (max-width: 640px)').matches), an = point === 8 ? 'an ' : 'a ';
    if (g && !g.over && (g.phase === 'sent' || g.phase === 'open')) text = 'The come-out roll.';
    else if (L && g && (g.over || g.busy || (g.phase === 'turn' && perf() - L.at < 2600))) text = L.state;
    else if (point) text = brief ? 'Point ' + point + ': ' + an + point + ' before a 7 wins.' : 'The point is ' + point + ': ' + an + point + ' before a 7 wins the pass line.';
    else text = brief ? 'Come-out: 7 or 11 wins, 2, 3 or 12 loses.' : 'The come-out roll: 7 or 11 wins the pass line; 2, 3 or 12 loses it.';
    if (el.state.textContent !== text) { txt(el.state, text); if (P.stateNew && !reduced()) { el.state.classList.remove('is-new'); void el.state.offsetWidth; el.state.classList.add('is-new'); } }
    P.stateNew = false;
    el.money.textContent = '';
    if (g) {
      var onT = t.standing() + pendTotal();
      /* (a place bet's winnings can end in a part of a cent, 7 to 6 on $5: said to the cent below) */
      var wonS = g.over ? t.won : wonPaid(g, t.free, t.standing(), t.won);      /* (the big table: never above what the round is paid) */
      add(el.money, ['Free ', h('b', null, usd(K.floor6(t.free - (g.over ? 0n : pendTotal())))), ' · on the table ', h('b', null, usd(K.floor6(g.over ? 0n : onT))), ' · won ', h('b', wonS > 0n ? 'is-up' : null, usd(K.floor6(wonS)))]);
    } else if (A.usd > 0) add(el.money, P.pend.length ? ['You bring ', h('b', null, usdShort(A.usd)), ' of table money · ', h('b', null, u6(pendTotal())), ' on the table'] : ['You bring ', h('b', null, usdShort(A.usd)), ' of table money.']);
  }
  /* every bet's key: what lies on it (what was pressed since the last roll underlined), quiet when it cannot be made */
  function setBet(node, kind, number, t, sub) {
    var g = GAME, live2 = !(g && g.over), std = !live2 ? 0n : kind === CR.PASS ? t.pass : kind === CR.DONT ? t.dont : kind === CR.ODDS ? t.passOdds : kind === CR.LAY ? t.dontOdds : kind === CR.COME ? t.come[number] : kind === CR.DCOME ? t.dcome[number]
      : kind === CR.COME_ODDS ? t.comeOdds[number] : kind === CR.DCOME_ODDS ? t.dcomeOdds[number] : kind === CR.PLACE ? t.place[number] : t.field;
    var pend = pendOn(kind, number), total = std + pend, why = tableWith().room(kind, number).why, fl = P.flash[kind + ':' + number] || '', on = node.querySelector('.cp-on');
    var word = total > 0n ? u6(total) : '';
    if (on.textContent !== word) on.textContent = word;
    on.className = 'cp-on' + (pend > 0n ? ' is-new' : '') + (P.bump === kind + ':' + number && !reduced() ? ' is-bump' : '');
    node.classList.toggle('has-bet', total > 0n);
    node.classList.toggle('is-quiet', !!why && why !== 'full');
    node.classList.toggle('is-won', fl === 'is-won'); node.classList.toggle('is-lost', fl === 'is-lost');
    if (sub != null) { var i = node.querySelector('i'); if (i && i.textContent !== sub) i.textContent = sub; }
    node.setAttribute('aria-label', betName(kind, number, true) + (total > 0n ? ': ' + u6(total) + ' on it' : '') + (why && why !== 'full' ? '. Not open now' : '. Press to add ' + usdShort(P.chip)));
  }
  function paintBets() {
    var t = table(), tw = tableWith(), point = t.phase === 'point' ? t.point : 0, g = GAME, live2 = !(g && g.over), r;
    setBet(el.pass, CR.PASS, 0, t); setBet(el.dont, CR.DONT, 0, t);
    /* (odds: what they pay and how much more may go on; said short on the narrowest phones) */
    var narrow = window.innerWidth < 375, upTo = function (rr) { return rr.most != null && rr.most > 0n ? (narrow ? ' · ' + u6(rr.most) + ' more' : ' · up to ' + u6(rr.most)) : ''; }, pays = narrow ? '' : 'pays ';
    r = tw.room(CR.ODDS, 0);
    setBet(el.odds, CR.ODDS, 0, t, point ? pays + TRUE[point] + upTo(r) : narrow ? 'behind pass' : 'behind the pass line');
    r = tw.room(CR.LAY, 0);
    setBet(el.lay, CR.LAY, 0, t, point ? pays + LAID[point] + upTo(r) : 'behind don’t pass');
    setBet(el.come, CR.COME, 0, t); setBet(el.dcome, CR.DCOME, 0, t); setBet(el.field, CR.FIELD, 0, t);
    CR.POINTS.forEach(function (n) {
      var k = el.num[n], std = live2 ? t.place[n] : 0n, pend = pendOn(CR.PLACE, n), total = std + pend, why = tw.room(CR.PLACE, n).why, fl = P.flash[CR.PLACE + ':' + n] || '', on = k.querySelector('.cp-on');
      var word = total > 0n ? u6(total) : '';
      if (on.textContent !== word) on.textContent = word;
      on.className = 'cp-on' + (pend > 0n ? ' is-new' : '') + (P.bump === CR.PLACE + ':' + n && !reduced() ? ' is-bump' : '');
      k.classList.toggle('has-bet', total > 0n); k.classList.toggle('is-quiet', !!why); k.classList.toggle('is-point', point === n && live2);
      k.classList.toggle('is-won', fl === 'is-won'); k.classList.toggle('is-lost', fl === 'is-lost');
      /* a come bet (with its odds) or a don't come bet (with its lay) lying on this number */
      var c = live2 ? t.come[n] + t.comeOdds[n] + pendOn(CR.COME_ODDS, n) : 0n, d = live2 ? t.dcome[n] + t.dcomeOdds[n] + pendOn(CR.DCOME_ODDS, n) : 0n;
      tagOn(k, 'is-c', c > 0n ? 'come ' + u6(c) : ''); tagOn(k, 'is-dc', d > 0n ? 'don’t ' + u6(d) : '');
      k.setAttribute('aria-label', 'Place ' + n + ', pays ' + PAYS[n] + (total > 0n ? ': ' + u6(total) + ' on it' : '') + (c > 0n ? '. A come bet of ' + u6(c) + ' lies on it' : '') + (d > 0n ? '. A don’t come bet of ' + u6(d) + ' lies on it' : '') + (point === n ? '. The point' : ''));
    });
    /* odds on the come and don't come bets that lie on numbers: a key each, while they lie there */
    var want = [];
    if (live2) CR.POINTS.forEach(function (n) { if (t.come[n] > 0n) want.push([CR.COME_ODDS, n]); if (t.dcome[n] > 0n) want.push([CR.DCOME_ODDS, n]); });
    var key = want.map(function (w) { return w.join(':'); }).join(',');
    if (el.codds._k !== key) {
      el.codds._k = key; el.codds.textContent = ''; el.coddsKeys = [];
      want.forEach(function (w) {
        var b = btn('cp-bet is-small', [h('b', null, w[0] === CR.COME_ODDS ? 'Odds, come ' + w[1] : 'Lay, don’t come ' + w[1]), h('i', null, ''), h('span', 'cp-on', '')], function () { press(w[0], w[1]); });
        b._w = w; el.codds.appendChild(b); el.coddsKeys.push(b);
      });
      show(el.codds, want.length > 0);
    }
    (el.coddsKeys || []).forEach(function (b) { var rr = tw.room(b._w[0], b._w[1]); setBet(b, b._w[0], b._w[1], t, pays + (b._w[0] === CR.COME_ODDS ? TRUE : LAID)[b._w[1]] + upTo(rr)); });
  }
  function tagOn(k, cls, word) {
    var n = k.querySelector('.cp-tag.' + cls);
    if (!word) { if (n) n.remove(); return; }
    if (!n) { n = h('span', 'cp-tag ' + cls); k.appendChild(n); }
    if (n.textContent !== word) n.textContent = word;
  }
  function paintForm() {
    var S = GS.S, pr = problem(), oc = beside() && P.pend.length ? overCap() : null, s = st(), lock = playing(), most = maxStake6(), g = GAME;
    el.root.classList.toggle('is-playing', lock);
    /* a round in play: on a phone the table money steps away (it is fixed for the round, and the list of rounds comes up
       under the table); on a big screen it stays beside the table, shut, with the keys under it */
    el.root.classList.toggle('is-away', lock && !beside());
    var top = most != null ? from6(most) : null;
    if (top != null && S.bal != null) top = Math.min(top, S.bal);
    A.paint(lock, top != null && top >= minBet() ? U.floorCents(top) : null);
    el.amt.classList.toggle('is-bad', !!(A.touched && !lock && !(A.usd > 0)));
    el.cap.textContent = '';
    if (oc) add(el.cap, bigOn() ? K.owedAboveNodes(oc.cap6, { word: 'win' }, ST && ST.capped) : K.capNodes(UNIT, oc.cap6, oc.what));
    show(el.cap, !!oc);
    var lk = [s.maxBet, most, S.minBet].join('|');
    if (lk !== P.lineKey) {
      P.lineKey = lk;
      el.line.textContent = '';
      var parts = ['Table money is what you bring to one round: every bet comes out of it, and what is left comes back with what you win. '];
      if (most != null && most <= 0n) parts.push('Right now the house cannot cover a round.');
      else parts.push('From ', h('b', null, usdShort(minBet())), ' to ', h('b', null, most != null ? usd(U.floorCents(from6(most))) : s.maxBet != null ? usdShort(from6(s.maxBet)) : '$1,000'), most != null && s.maxBet != null && most < s.maxBet ? ' right now.' : '.');
      add(el.line, parts);
    }
    GS.walletLine(el.wallet, pr && pr.funds ? 'Not enough to bring ' + usdShort(A.usd) + '.' : '', g && !g.over && g.paid ? g.usd : 0);
  }
  var ROWS = new WeakMap();
  function paintList() {
    K.paintLive(GS, el.liveDot, el.liveWord);
    K.paintRows(el.list, history, rowFor, 'Your rounds show here, each with its check.', ROWS);
  }
  function rowFor(r) {
    var owed = r.cut ? (r.chainCut || r.cut).owed : 0;
    var node = btn('gm-row' + (r.isNew ? ' is-new' : '') + (owed ? ' is-owed' : ''), [h('span', 'gm-row-t', [h('b', null, 'You · ' + usd(r.usd) + ' of table money'), h('i', null, r.res.small + (owed ? ' · round ' + r.gameId : ''))]),
      h('span', 'gm-row-r', [h('b', r.net > 0 || owed ? 'sm-up' : 'sm-mute', r.net > 0 || owed ? '+' + usd(cents(r.net + owed)) : r.net < 0 ? (r.pay > 0 ? usd(r.pay) + ' back' : 'Lost ' + usd(-r.net)) : 'Even'), owed ? h('i', 'g4-owed', usd(owed) + ' owed by hand') : h('i', null, 'round ' + r.gameId)]), h('span', 'gm-row-go', '›')], function () { openFair(r.gameId); });
    node.setAttribute('aria-label', 'Round ' + r.gameId + ': ' + r.res.small + (owed ? ', ' + usd(owed) + ' owed by hand' : '') + '. Check it');
    return node;
  }
  function live(s) { txt(el.live, s); }
  function paintAll() {
    if (!GS.S.booted) { paintKey(); return; }
    GS.paintTop(); GS.paintMode(); paintTray(); paintBets(); paintForm(); paintKey(); paintSay();
    fitRest();
    GS.gameLink(el.gameLink); K.more(el.root, el.main);
  }
  /* ==== the table's size on a phone (the rule of the first games' tables): every row of bets, the table money's box and
     each row of its keys is whole over the bar or wholly under it, never cut by its edge. The dice tray takes up the
     difference (a little shorter, a little taller); what it cannot take is air over the table money. Measured against
     the bar as it stands with two lines over its keys (their room is always there), at rest and when the screen
     changes: never because of a press, so nothing moves under a finger. ==== */
  var FIT = { key: '' };
  function fitRest() {
    var st = el.root.style, key = window.innerWidth + 'x' + window.innerHeight + (beside() ? 'b' : playing() ? 'g' : 'r');
    if (key === FIT.key) return;
    FIT.key = key;
    if (beside()) { st.removeProperty('--cp-fit'); st.removeProperty('--cp-push'); return; }
    if (playing() || el.form.offsetParent === null) return;      /* (a round in play: the table money is away, the tray keeps its size) */
    st.setProperty('--cp-fit', '0px'); st.setProperty('--cp-push', '0px');
    var say = el.say.parentNode.getBoundingClientRect(), bar = Math.round(el.cta.getBoundingClientRect().top + Math.max(0, say.height - 42)), sc = el.main.scrollTop || 0;
    var parts = [], shrink = window.innerWidth < 375 ? 8 : 16, fit = 0, push = 0, k, done = false;
    function part(r, form) { return { top: Math.floor(r.top + sc), foot: Math.ceil(r.bottom + sc), form: form }; }
    /* the rows of a box of keys, by where they stand */
    function rowsOf(box, form) {
      var at = {};
      [].forEach.call(box.children, function (c) {
        if (c.offsetParent === null) return;
        var q = part(c.getBoundingClientRect(), form);
        if (!at[q.top]) parts.push(at[q.top] = q); else if (q.foot > at[q.top].foot) at[q.top].foot = q.foot;
      });
    }
    [].forEach.call(el.nums.parentNode.children, function (n) {
      if (n.offsetParent === null) return;
      if (n === el.nums) rowsOf(n, false); else parts.push(part(n.getBoundingClientRect(), false));
    });
    parts.push({ top: Math.floor(el.form.getBoundingClientRect().top + sc), foot: Math.ceil(el.amt.getBoundingClientRect().bottom + sc), form: true });
    rowsOf(el.chips, true);
    parts.sort(function (a, b) { return a.top - b.top; });
    /* from showing everything down to showing the first rows only: the first way that leaves nothing cut. A row is
       whole when its foot (and most of its lip) is 3 px over the bar's edge, away when its top is 1 px under it. */
    for (k = parts.length - 1; k >= 0 && !done; k--) {
      var p = parts[k], next = parts[k + 1], hi = bar - 3 - p.foot, lo = next ? bar + 1 - next.top : -1e9, s;
      if (!next) { s = Math.min(20, hi - 2); if (s >= -shrink) { fit = s; done = true; } continue; }      /* (all of it over the bar: the tray takes a little of the air) */
      if (!p.form && next.form) {
        /* the last row of bets whole, the table money under the bar: the tray moves both, air moves the money alone */
        s = hi < 0 ? hi : Math.min(20, hi, Math.max(0, lo));
        if (s >= -shrink && lo - s <= 96) { fit = s; push = Math.max(0, lo - s); done = true; }
      } else if (lo <= hi) {
        /* both move together: the least move that puts the edge between them */
        s = lo > 0 ? lo : hi < 0 ? hi : 0;
        if (p.form) { if (s >= -shrink && s <= 96) { fit = Math.min(s, 20); push = s - fit; done = true; } }
        else if (s >= -shrink && s <= 20) { fit = s; done = true; }
      }
    }
    st.setProperty('--cp-fit', fit + 'px'); st.setProperty('--cp-push', push + 'px');
  }

  /* ==== the sheet of the bets: each in plain words, with what the house keeps of it ==== */
  var HOW = { sh: null };
  function openHow() {
    var sh = HOW.sh || (HOW.sh = GS.sheet('Bets')), o = ST && ST.odds ? ST.odds : CR.ODDS_X, lay = ST && ST.layMax ? ST.layMax : CR.LAY_X;
    txt(sh.title, 'The bets'); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', 'You are the shooter. A round starts with the come-out roll: 7 or 11 wins the pass line at once, 2, 3 or 12 loses it. Any other total becomes the point, and the dice roll until the point comes again (the pass line wins) or a 7 does (it loses). That is the whole game; every other bet is a side of it.'));
    var box = h('div', 'cp-help');
    function row(name, keeps, text) { add(box, h('div', null, [h('b', null, [name, h('span', null, keeps)]), h('p', null, text)])); }
    row('Pass line', 'the house keeps 1.41%', 'Before the come-out roll. You win with the dice. Pays 1 to 1.');
    row('Don’t pass', '1.36%', 'The other side: 2 or 3 on the come-out wins, 7 or 11 loses, 12 is a push; with a point on, a 7 before the point wins. Pays 1 to 1.');
    row('Odds', 'nothing', 'Behind a pass line bet once a point is on: up to ' + o[4] + ' times it on a 4 or 10, ' + o[5] + ' times on a 5 or 9, ' + o[6] + ' times on a 6 or 8. Pays the true odds: 2 to 1, 3 to 2, 6 to 5.');
    row('Lay odds', 'nothing', 'Behind a don’t pass bet: up to ' + lay + ' times it. Pays 1 to 2 on a 4 or 10, 2 to 3 on a 5 or 9, 5 to 6 on a 6 or 8.');
    row('Come', '1.41%', 'A pass line bet made with a point on: the next roll is its own come-out, and it travels to the number rolled. It wins when that number comes again before a 7. Odds may go on it there.');
    row('Don’t come', '1.36%', 'A don’t pass bet made with a point on, the same way.');
    row('Place 6 or 8', '1.52%', 'The number before a 7. Pays 7 to 6 every time it comes, and stays up.');
    row('Place 5 or 9', '4.00%', 'Pays 7 to 5.');
    row('Place 4 or 10', '6.67%', 'Pays 9 to 5.');
    row('Field', '2.78%', 'The next roll only: 3, 4, 9, 10 or 11 pays 1 to 1, a 2 pays 2 to 1, a 12 pays 3 to 1. A 5, 6, 7 or 8 loses.');
    add(sh.body, box);
    add(sh.body, h('p', 'sm-fine gm-limit', 'A round ends when the pass line is decided: place bets come back then. If come bets still lie on numbers when the point is made, the dice roll on by themselves until each is decided, exactly as at a table. A round has 60 rolls at most.'));
    sh.open();
  }

  /* ==== Fair?: the round rolled again here, from the two seeds ==== */
  var FAIR = { sh: null, id: '' };
  function openFair(id) {
    var sh = FAIR.sh || (FAIR.sh = GS.sheet('Fair'));
    var done = history.filter(function (r) { return !!r.serverSeed; });
    FAIR.id = id && done.some(function (r) { return r.gameId === id; }) ? id : done.length ? done[0].gameId : '';
    fillFair(); sh.open();
  }
  function fillFair() {
    var sh = FAIR.sh, done = history.filter(function (x) { return !!x.serverSeed; }), i = -1, k, r;
    for (k = 0; k < done.length; k++) if (done[k].gameId === FAIR.id) i = k;
    r = i >= 0 ? done[i] : null;
    txt(sh.title, 'Is it fair?'); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', 'Every roll of a round is fixed before you sit down. Before each round the game server picks a secret number and shows you its fingerprint (the commit). Your browser adds a secret number of its own, and the two together give both dice of every roll, in order. The server cannot change its number after seeing yours, and it cannot know yours before it commits. When the round ends it shows its number, and your browser rolls the round again, here:'));
    if (!r) add(sh.body, h('div', 'gm-fairbox', h('div', 'gm-fairrow', [h('span', null, 'No round to check yet'), h('i', null, 'A round\'s numbers are shown the moment it ends. Play one and its check shows here.')])));
    else {
      var stake6 = BigInt(Math.round(r.usd * 100)) * 10000n, cap6 = r.capUsd != null ? b6(r.capUsd) : null, acts = r.acts.map(function (ws) { return ws.map(function (w) { return { kind: Number(w.kind), number: Number(w.number) || 0, amount: BigInt(w.amount) }; }); });
      var R = M.crReplay(r.serverSeed, r.playerSeed, stake6, acts, cap6, crOpts(), true), mine = K.cutOf(R.cut, cap6);
      var again = R.rolls.map(function (x) { return x.dice.join('+'); }).join(' '), seen = r.rolls.map(function (x) { return x.join('+'); }).join(' ');
      var same = again === seen, payOk = r.pay6 != null ? String(R.payout) === String(r.pay6) : Math.abs(from6(R.payout) - r.pay) < 0.005, commitOk = G.commitOf(r.serverSeed) === String(r.commit).toLowerCase(), all = commitOk && same && payOk && !R.refused, owedNow = r.cut ? (r.chainCut || r.cut).owed : 0;
      var box = h('div', 'gm-fairbox');
      add(box, h('div', 'gm-fairrow', [h('span', null, 'Round ' + r.gameId + ' · ' + usd(r.usd) + ' of table money'), h('div', 'gm-fairbig', [h('b', null, r.net > 0 || owedNow ? '+' + usd(cents(r.net + owedNow)) : r.net < 0 ? '−' + usd(-r.net) : 'Even'), h('span', all ? 'is-yes' : 'is-no', all ? '✓ rolled again, the same' : '✗ not the same')])]));
      K.fairCapRows(UNIT, box, r, mine, function (rec, now) { OWED.open(rec, now); });
      K.fairSeeds(G, box, r, 'sit down');
      var list = h('div', 'cp-rolls'), ai = 0, t = new M.CrapsGame(stake6, crOpts());
      R.rolls.forEach(function (x, n) {
        var bets = '';
        if (t.phase !== 'finish' && ai < acts.length) { var ws = acts[ai++]; ws.forEach(function (w) { t.put(w); }); if (ws.length) bets = 'You bet ' + ws.map(function (w) { return u6(w.amount) + ' on ' + betName(w.kind, w.number); }).join(', ') + '. '; }
        var rr = t.roll(x.dice), dec = rollWords(rr).map(function (w) { return w.t; });
        add(list, h('div', null, [h('b', null, (n + 1) + '.  ' + x.dice[0] + ' + ' + x.dice[1] + ' = ' + x.total), h('span', null, bets + (n === 0 && t.point === x.total ? 'The point is ' + x.total + '. ' : '') + (dec.length ? dec.join('. ') + '.' : n === 0 && t.point === x.total ? '' : 'Nothing decided.'))]));
      });
      var cmp = h('dl', 'gm-cmp', [h('dt', null, 'You saw'), h('dd', null, seen || 'no roll'), h('dt', null, 'Rolled again'), h('dd', null, again || 'no roll')]);
      add(cmp, [h('dt', null, 'The sum'), h('dd', null, 'table money left ' + K.usd6(R.game.free) + ' + winnings ' + K.usd6(R.game.won) + ' = ' + K.usd6(R.rulePayout))]);
      add(cmp, [h('dt', null, ''), h('dd', same && payOk ? 'is-yes' : 'is-no', same ? (payOk ? '✓ the same dice, and the same ' + K.usd6(R.payout) + ' paid' + (owedNow ? ', ' + usd(owedNow) + ' owed by hand' : '') : '✗ the same dice, but the sum pays ' + K.usd6(R.payout)) : '✗ not the same dice')]);
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The dice'), h('i', null, 'Roll r takes keccak256(the server\'s number, yours, 0, r), as a number, modulo 36: the first die is that divided by 6, plus 1; the second its remainder, plus 1. The round\'s own number is no part of the sum: the order rounds are opened in changes nothing.'), cmp, list]));
      add(sh.body, box);
      add(sh.body, K.fairNav(sh, done, i, function (id) { FAIR.id = id; fillFair(); }, 'round'));
    }
    var rules = h('div', 'gm-rules'), ul = h('ul');
    add(ul, h('li', null, 'A round is one come-out to its end. You bring table money to it: every bet comes out of it, a bet that wins goes back to it with its winnings set aside, and the money left comes back with the winnings when the round ends.'));
    add(ul, h('li', null, 'Every roll is one decision: you sign the bets you add, and the dice roll once. A roll settles the field, then the place bets, then the come bets on numbers, then the come bets just made, then the line.'));
    add(ul, h('li', null, 'When the pass line is decided the round ends and place bets come back. If come or don’t come bets still lie on numbers when the point is made, the dice roll on by themselves until each is decided. A round has 60 rolls at most; after the last, everything on the table comes back.'));
    add(ul, h('li', null, 'A round left alone for 90 seconds is rolled to its end with the bets as they stand.'));
    add(ul, h('li', null, 'What the house keeps: 1.41% of a pass line or come bet, 1.36% of don’t pass or don’t come, nothing of the odds, 1.52% / 4.00% / 6.67% of a place bet on 6 or 8 / 5 or 9 / 4 or 10, 2.78% of the field.'));
    if (bigOn() && ST.capped) add(ul, h('li', null, K.capRule('', ST, 'table money') + ' Nothing is cut from your table money.'));
    else if (bigOn() && ST.owedAbove != null) add(ul, h('li', null, 'A win is paid in full while the house holds it (it holds ' + usdShort(from6(ST.owedAbove)) + ' now); a win bigger than that is paid everything in the house, and the table closes. Nothing is cut from your table money.'));
    else if (ST && ST.cap != null) add(ul, h('li', null, 'The table’s limit: the contract pays up to ' + usdShort(from6(ST.cap)) + ' of profit on one round (a round keeps the limit it opened with)' + (ST.fullX100 ? ', and takes only as much table money as it can pay ' + (ST.fullX100 / 100) + ' times over in full' : '') + '. A bigger win is owed in full: the contract records it for good, and confetti pays it directly. Nothing is cut from your table money or a smaller win.'));
    add(rules, [h('h3', null, 'The rules, as the contract has them'), ul]);
    add(sh.body, rules);
    add(sh.body, h('p', 'sm-fine gm-limit', 'The honest limit: the game server knows the dice to come while you play (it must answer each roll at once), but it cannot change them: they follow from the commit it showed before your table money went in, and the contract rolls the round again from the two numbers before it pays.'));
    add(sh.body, K.fairLinks(GS));
  }

  /* ==== the controls ==== */
  function go() {
    var k = P.key || {};
    if (k.act === 'skip') { skip(); return; }
    if (k.act === 'roll') { roll(); return; }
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
    window.ConfettiShare.open({ sym: 'CRAPS', side: 'long', sideWord: 'SHOOTER', lev: Math.round(100 * (R.pay / R.usd)) / 100, margin: R.usd, pnl: R.net, account: GS.S.demo ? '' : GS.S.account,
      lines: ['Craps', outcomeWords(R.outcome) + ' in ' + R.rolls + (R.rolls === 1 ? ' roll.' : ' rolls.'), 'Fully onchain on hyperliquid'] }, { key: 'craps:' + R.gameId + ':' + R.usd, title: 'Share your win' });
  }
  function onFrame(m, raw) {
    var g = GAME;
    if (m.t === 'next') { paintKey(); return; }
    if (m.t === 'status') { ST = M.readStatus2('craps', raw); P.lineKey = ''; paintAll(); return; }
    /* a frame of this round that came before its "opened": kept, and read once the round is opened */
    if (g && !g.gameId && (m.t === 'draw' || m.t === 'turn' || m.t === 'result')) { g.early.push([m, raw]); if (g.early.length > 80) g.early.shift(); return; }
    if (m.t === 'opened') { onOpened(m); return; }
    if (m.t === 'turn') { if (g && !g.over && m.gameId === g.gameId) { g.queue.push({ t: 'turn', m: m }); pump(); } return; }
    if (m.t === 'draw') { var d = W.draw(raw); if (g && !g.over && d.gameId === g.gameId && d.dice.length === 2) { g.queue.push({ t: 'draw', d: d }); pump(); } return; }
    if (m.t === 'result') { if (g && !g.over && m.gameId === g.gameId) { g.queue.push({ t: 'result', m: m }); pump(); } return; }
    if (m.t === 'refused') { onRefused(m); return; }
    if (m.t === 'settled') { onSettled(m); return; }
    if (m.t === 'game') { resume(m, raw); return; }
  }
  function setChip(v) { P.chip = v; lsSet(LS.chip, String(v)); GS.say(''); paintAll(); }
  function wire() {
    el.go.addEventListener('click', go);
    el.tray.addEventListener('click', skip);
    el.undo.addEventListener('click', undo);
    [[el.pass, CR.PASS], [el.dont, CR.DONT], [el.odds, CR.ODDS], [el.lay, CR.LAY], [el.come, CR.COME], [el.dcome, CR.DCOME], [el.field, CR.FIELD]].forEach(function (x) { x[0].addEventListener('click', function () { press(x[1], 0); }); });
    Array.prototype.forEach.call(el.betChips.children, function (c) { c.addEventListener('click', function () { setChip(Number(c.getAttribute('data-usd'))); }); });
    el.share.addEventListener('click', shareWin);
    el.owe.addEventListener('click', function () { var R = P.res, rec = R ? history.filter(function (r) { return r.gameId === R.gameId; })[0] : null; if (rec && rec.cut) OWED.open(rec, true); });
    el.fair.addEventListener('click', function () { openFair(''); });
    el.fair2.addEventListener('click', function () { openFair(''); });
    el.how.addEventListener('click', openHow);
    el.main.addEventListener('scroll', function () { K.more(el.root, el.main); }, { passive: true });
    window.addEventListener('resize', function () { K.more(el.root, el.main); });
    setInterval(tick, 250);
  }
  function boot() {
    ['root:cpRoot', 'main:cpMain', 'stage:cpStage', 'tray:cpTray', 'puck:cpPuck', 'trail:cpTrail', 'state:cpState', 'money:cpMoney', 'live:cpLive', 'pass:cpPass', 'dont:cpDont', 'odds:cpOdds', 'lay:cpLay', 'come:cpCome', 'dcome:cpDcome', 'field:cpField',
      'nums:cpNums', 'codds:cpCodds', 'form:cpForm', 'cta:cpCta', 'amt:cpAmt', 'amount:cpAmount', 'most:cpMost', 'chips:cpChips', 'cap:cpCap', 'line:cpLine', 'wallet:cpWallet', 'list:cpList', 'liveDot:cpLiveDot', 'liveWord:cpLiveWord',
      'gameLink:cpGameLink', 'fair:cpFair', 'fair2:cpFair2', 'how:cpHow', 'say:cpSay', 'clock:cpClock', 'clockBar:cpClockBar', 'clockWord:cpClockWord', 'share:cpShare', 'owe:cpOwe', 'betChips:cpBetChips', 'undo:cpUndo', 'go:cpGo']
      .forEach(function (p) { var kv = p.split(':'); el[kv[0]] = document.getElementById(kv[1]); });
    el.die = [document.getElementById('cpDie0'), document.getElementById('cpDie1')];
    el.die.forEach(function (d) { for (var i = 0; i < 9; i++) d.appendChild(document.createElement('i')); });
    face(0, 3); face(1, 4);
    el.num = {};
    CR.POINTS.forEach(function (n) {
      var b = btn('cp-num', [h('b', null, String(n)), h('i', null, PAYS[n]), h('span', 'cp-on', '')], function () { press(CR.PLACE, n); });
      el.nums.appendChild(b); el.num[n] = b;
    });
    var c0 = Number(lsGet(LS.chip)); if (c0 === 1 || c0 === 5 || c0 === 25 || c0 === 100) P.chip = c0;
    try { var l = JSON.parse(lsGet(LS.last) || 'null'); if (Array.isArray(l)) P.last = l.filter(function (w) { return w && (w.kind === CR.PASS || w.kind === CR.DONT || w.kind === CR.FIELD); }).map(function (w) { return { kind: Number(w.kind), number: 0, amount: BigInt(w.amount) }; }); } catch (e) { P.last = null; }
    GS = GSM.create({
      game: 'craps', cap: 'craps3', big: 'craps2', prefix: 'cp', name: 'Craps', page: 'craps.html', unit: 'round', units: 'rounds', choice: 'roll',
      amount: function () { return A ? A.usd : 50; }, onFrame: onFrame, onChange: paintAll, onStart: function () { OWED.restore(history, revive); paintAll(); paintList(); }, openFair: function () { openFair(''); }, onResize: function () { fitRest(); K.more(el.root, el.main); },
      onAccount: function () { history = []; OWED.restore(history, revive); paintList(); }, heldWord: 'round',
      heldWords: 'A round holds its table money while it is played; what is left of it comes back with what you win.'
    });
    UNIT.GS = GS; OWED = new K.Owed(UNIT);
    A = new K.Amount({ box: el.amt, input: el.amount, chips: el.chips, most: el.most, store: LS.amt, def: 50, GS: GS, onChange: function () { if (GAME && GAME.over) { GAME = null; P.res = null; } paintAll(); }, why: chipWhy, busy: playing, mostWhy: function () { return 'The most table money a round takes right now.'; } });
    /* the demo's switch ?cap=1 shows a round the table's limit cuts: $300 of table money and a $100 chip; the dice of its
       first round (games2forced.js) are a point, then three rolls of twelve or two: the whole $300 on the field each
       roll wins nine or ten times it, more than the limit of $2,500 pays */
    var q = null; try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
    if (q && q.get('demo') === '1' && q.get('cap') === '1') { A.set('300'); P.chip = 100; }
    wire();
    paintAll(); paintList();
    GS.boot();
  }
  function revive(x) {
    if (!x || !x.gameId || !x.cut || !Array.isArray(x.acts)) return null;
    return { gameId: String(x.gameId), nonce: '', at: x.at || 0, contract: x.contract, usd: Number(x.usd) || 0, acts: x.acts, rolls: x.rolls || [], outcome: x.outcome || '', abandoned: !!x.abandoned, pay: Number(x.pay) || 0, net: Number(x.net) || 0,
      commit: x.commit || '', playerSeed: x.playerSeed || '', serverSeed: x.serverSeed || '', capUsd: x.capUsd, cut: x.cut, chainCut: x.chainCut || null, what: x.what || '', res: x.res || { say: '', line: '', key: '', small: '' }, v: 1 };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
