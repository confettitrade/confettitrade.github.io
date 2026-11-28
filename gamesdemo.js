/* confetti_ — gamesdemo.js
   The demo's game server: plinko's, blackjack's and hold'em's server, in the page itself (plinko.html?demo=1 and the
   others, and while a game is not deployed). It speaks the very socket the real one does (GAMES_SPEC_ADDENDA.md H,
   through the wire adapters of gamesmath.js): status and the commits on hello; accepted, opened (with what the open
   holds), one draw per card (or a ball's whole path), the turn with what the rules and the held money allow and its
   deadline, the result, then settled with the server's seed; refused in the server's own words; pong. The pages cannot
   tell the two apart: they are handed an object with send() and get frames back, and every line that draws or keeps a
   game is shared.

   What is real here: the seeds (made in this browser), the commit (their hash) given before each bet, the draws worked
   from the two seeds by gamesmath.js, the rules (the engine the check page holds to the kit's vectors), the order of the
   cards, the money held at the open and given back, the decision clock (90 seconds; at zero blackjack stands, hold'em
   folds), the limits as the contracts set them (the kit's start values after the lead's NOTE1: a stake at most 500 USDC,
   an ante at most 250; one game wins 5,000 at most; all open games together set aside at most 10% of the bankroll), and
   the largest stakes that fit right now (plinko's maxStakes per table, blackjack's maxStake and maxStakeFull, hold'em's
   maxAnte: the kit's 12:00 line), sent in the status frame and again whenever one of them moves.
   What is pretend: the money (the page's pretend wallet, and the house's bankroll: 50,000, or ?bank=5000 for a small
   house), the chain (a block every half second; "tx" is empty), the wire (a few tens of milliseconds each way). */
(function () {
  'use strict';

  var G = window.ConfettiGamesMath;
  var MIN = 1000000n, MAX = { plinko: 500000000n, blackjack: 500000000n, holdem: 250000000n }, MAX_WIN = 5000000000n, OPEN_BPS = 1000n;
  var DECIDE_MS = 90000, SKEW = 2345.5, BLOCK_MS = 480, COMMITS = 10, BANK = 50000;
  var DEMO_GAME = { plinko: '0xDE000000000000000000000000000000000000A1', blackjack: '0xDE000000000000000000000000000000000000B2', holdem: '0xDE000000000000000000000000000000000000C3' };

  function connect(game, deliver, opts) {
    opts = opts || {};
    var open = true, gameId = 1000 + Math.floor(Math.random() * 9000), W = G.WIRE[game], seeds = [], cur = null, block = [], blockT = 0;
    /* the house: its bankroll (moves with every game), what open games have set aside, the largest stake each game fits */
    var bank = BigInt(Math.round((opts.bank > 0 ? opts.bank : BANK) * 1e6)), reserved = 0n, MAXB = MAX[game], lastFit = '';
    function room() { var cap = bank * OPEN_BPS / 10000n - reserved, all = bank - reserved; return cap < all ? (cap > 0n ? cap : 0n) : (all > 0n ? all : 0n); }
    function fit(rows, risk, units) { return G.fitFor(game, MAXB, MAX_WIN, room(), rows, risk, units); }
    function now() { return performance.timeOrigin + performance.now() + SKEW; }
    function lat() { return 22 + Math.random() * 30; }
    /* the wire, each way: a few tens of milliseconds, and (as on a real socket) never out of order: one queue and one
       timer per direction (a timer each could fire in the wrong order, since timers keep whole milliseconds) */
    function pipe(fn) {
      var due = 0, q = [], t = 0;
      function run() {
        t = 0;
        while (q.length && q[0].at <= performance.now() + 0.5) {
          var s = q.shift().s;
          if (open) { try { fn(JSON.parse(s)); } catch (e) { setTimeout(function () { throw e; }, 0); } }      /* (said in the console, and the next frame still goes) */
        }
        if (q.length) t = setTimeout(run, Math.max(0, q[0].at - performance.now()));
      }
      return function (m, extra) {
        var at = Math.max(due + 0.01, performance.now() + lat() + (extra || 0)); due = at;
        q.push({ at: at, s: JSON.stringify(m) });
        if (!t) t = setTimeout(run, Math.max(0, q[0].at - performance.now()));
      };
    }
    var down = pipe(deliver), up = pipe(recv);
    function emit(m, extra) { down(m, extra); }
    /* the pretend wallet the page keeps (what the server would read of the player's USDC, allowance and budget) */
    function wallet6() { var w = opts.wallet ? opts.wallet() : 100; return BigInt(Math.floor(Math.max(0, w) * 1e6)); }

    /* ---- the commits: one secret seed per next game (plinko keeps ten unused) ---- */
    function fresh() { var s = G.randomHex32(); return { seed: s, commit: G.commitOf(s) }; }
    function fill() { var n = game === 'plinko' ? COMMITS : 1; while (seeds.length < n) seeds.push(fresh()); }
    function nextFrame() {
      fill();
      if (game === 'plinko') return { t: 'next', game: game, commit: seeds[0].commit, commits: seeds.map(function (x) { return x.commit; }) };
      return { t: 'next', game: game, commit: seeds[0].commit };
    }
    function useCommit(c) { for (var i = 0; i < seeds.length; i++) if (seeds[i].commit === String(c).toLowerCase()) return seeds.splice(i, 1)[0]; return null; }
    /* the largest stakes that fit right now, in the status frame's own fields (ADDENDA H, the kit's 12:00 line) */
    function fitNow() {
      if (game === 'plinko') { var t = {}; G.ROWS.forEach(function (r) { t[r] = [0, 1, 2].map(function (k) { return String(fit(r, k)); }); }); return { maxStakes: t }; }
      if (game === 'blackjack') return { maxStake: String(fit(0, 0, 1)), maxStakeFull: String(fit(0, 0, 4)) };
      return { maxAnte: String(fit()) };
    }
    function status() {
      var m = { t: 'status', game: game, contract: DEMO_GAME[game], chainId: 999, paused: false, minBet: String(MIN), maxBet: String(MAXB), maxWin: String(MAX_WIN), decisionMs: DECIDE_MS, refundDelayS: 600, notice: '' };
      if (game === 'plinko') { m.tables = {}; G.ROWS.forEach(function (r) { m.tables[r] = [0, 1, 2].map(function (k) { return G.plinkoTable(r, k).slice(); }); }); }
      if (game === 'blackjack') m.maxUnits = 4;
      var f = fitNow();
      Object.keys(f).forEach(function (k) { m[k] = f[k]; });
      lastFit = JSON.stringify(f);
      return m;
    }
    /* the house's room moved (a game opened or settled): the status again when what fits has changed */
    function moved() { if (JSON.stringify(fitNow()) !== lastFit) emit(status()); }
    /* the refusal for a stake over what fits: the largest win's (with the largest stake that fits), or the house's room */
    /* (both refusals name the largest stake that fits now: the 12:00 line) */
    function overWhy(m, stake, f, rows, risk, units) {
      var win = G.profitBound6(game, MAX_WIN, rows, risk, units);
      if (stake > MAXB) { refuse(m, 'stake over the maximum'); return true; }
      if (win != null && stake > win) { refuse(m, 'stake over the largest win', { maxStake: String(f) }); return true; }
      if (f != null && stake > f) { refuse(m, 'the house cannot cover this game now: try a smaller stake', { maxStake: String(f) }); return true; }
      return false;
    }
    function refuse(m, why, extra) { var f = { t: 'refused', game: game, nonce: m.nonce != null ? String(m.nonce) : undefined, why: why }; if (extra) Object.keys(extra).forEach(function (k) { f[k] = extra[k]; }); emit(f); }
    function refuseAct(m, why) { emit({ t: 'refused', game: game, gameId: String(m.gameId), step: Number(m.step), why: why }); }
    /* the checks every bet passes before it is accepted */
    function check(m, stake, need) {
      if (stake < MIN) return 'stake under the minimum';
      if (!G.isHex32(m.playerSeed)) return 'bad message';
      if ((need || stake) > wallet6()) return 'not enough USDC';
      return '';
    }
    /* a block: the bets accepted since the last one are opened (plinko: opened and settled in the same transaction) */
    function inBlock(fn) { block.push(fn); if (!blockT) blockT = setTimeout(function () { blockT = 0; var b = block; block = []; b.forEach(function (f) { f(); }); }, BLOCK_MS); }

    /* ---- plinko ---- */
    function plinkoBet(m) {
      var stake = BigInt(m.stake || 0), rows = Number(m.rows), risk = Number(m.risk), why = '';
      if (G.ROWS.indexOf(rows) < 0 || !(risk >= 0 && risk <= 2)) why = 'no such table';
      if (!why) why = check(m, stake);
      if (!why && overWhy(m, stake, fit(rows, risk), rows, risk)) return;
      var s = !why ? useCommit(m.commit) : null;
      if (!why && !s) why = 'unknown commit: ask again (hello)';
      if (why) { refuse(m, why); return; }
      emit({ t: 'accepted', game: game, nonce: String(m.nonce) });
      emit(nextFrame());
      inBlock(function () {
        /* opened and settled in one transaction (openAndSettleBatch): the ball sets its largest profit aside and lets it go
           in the same block, and the house keeps the stake or pays the slot */
        var id = ++gameId, r = G.plinkoGame(s.seed, m.playerSeed, id, rows, risk, stake);
        if (stake > fit(rows, risk)) { refuse(m, 'the house cannot cover this game now: try a smaller stake'); return; }      /* (the house moved since it was accepted) */
        bank += stake - r.payout;
        emit({ t: 'opened', game: game, gameId: String(id), nonce: String(m.nonce), stake: String(stake), held: String(stake), tx: '' });
        emit(W.mkDraw(id, rows, risk, r));
        emit({ t: 'settled', game: game, gameId: String(id), payout: String(r.payout), serverSeed: s.seed, tx: '' }, 40);
        moved();
      });
    }

    /* ---- blackjack ---- */
    function bjCards(g, evs) { evs.forEach(function (ev) { emit(W.mkDraw(g.id, ev)); }); }
    function bjTurn(g) {
      var lg = g.bj.legal(), can = ['hit', 'stand', 'double', 'split'].filter(function (k) { return lg[k]; });
      g.deadline = now() + DECIDE_MS;
      clearTimeout(g.timer);
      g.timer = setTimeout(function () { if (cur === g && g.bj.phase === 'player') { var evs = g.bj.standTheRest(); bjCards(g, evs); bjEnd(g, true); } }, DECIDE_MS);
      emit({ t: 'turn', game: game, gameId: String(g.id), step: g.bj.step, hand: Math.max(0, g.bj.cur), can: can, deadlineMs: Math.round(g.deadline) });
    }
    function bjEnd(g, abandoned) {
      clearTimeout(g.timer);
      var r = g.bj.settle();
      emit({ t: 'result', game: game, gameId: String(g.id), payout: String(r.payout), outcome: r.results.join(' / '), abandoned: !!abandoned });
      emit({ t: 'settled', game: game, gameId: String(g.id), payout: String(r.payout), serverSeed: g.seed, tx: '' }, BLOCK_MS);
      if (cur === g) cur = null;
      setTimeout(function () { reserved -= g.reserve; bank += g.stake * BigInt(g.units) - BigInt(r.payout); moved(); }, BLOCK_MS);
    }
    /* what a hand sets aside: its largest possible profit (Blackjack.reserveOf) */
    function bjReserve(stake, units) { return units >= 2 ? BigInt(units) * stake : stake * 3n / 2n; }
    function bjBet(m) {
      var stake = BigInt(m.stake || 0), why = check(m, stake);
      if (!why && cur) why = 'you already have a game open';
      if (!why && overWhy(m, stake, fit(0, 0, 1), 0, 0, 1)) return;
      var s = !why ? useCommit(m.commit) : null;
      if (!why && !s) why = 'unknown commit: ask again (hello)';
      if (why) { refuse(m, why); return; }
      /* the stakes a hand holds (Blackjack.open): what the wallet covers, up to four; fewer while they could win more than
         maxWin; fewer while the house cannot set their largest profit aside */
      var units = Number(wallet6() / stake);
      if (units > 4) units = 4;
      while (units > 1 && BigInt(units) * stake > MAX_WIN) units--;
      while (units > 0 && bjReserve(stake, units) > room()) units--;
      if (units < 1) { seeds.unshift(s); refuse(m, 'the house cannot cover this game now: try a smaller stake'); return; }
      var g = cur = { id: ++gameId, seed: s.seed, playerSeed: m.playerSeed, stake: stake, units: units, reserve: bjReserve(stake, units) };
      reserved += g.reserve;
      var d = G.drawer(g.seed, g.playerSeed, g.id);
      g.bj = new G.BJGame(stake, function (i) { return G.cardFromHash(d(i)); }, units);
      emit({ t: 'accepted', game: game, nonce: String(m.nonce) });
      emit(nextFrame());
      inBlock(function () {
        emit({ t: 'opened', game: game, gameId: String(g.id), nonce: String(m.nonce), stake: String(stake), held: String(stake * BigInt(units)), units: units, tx: '' });
        moved();
        var evs = g.bj.start();
        bjCards(g, evs);
        if (g.bj.phase === 'player') bjTurn(g); else bjEnd(g, false);
      });
    }
    function bjAct(m) {
      var g = cur, kind = G.kindName('blackjack', m.kind);
      if (!g || String(m.gameId) !== String(g.id)) { refuseAct(m, 'no such game'); return; }
      if (g.bj.phase !== 'player') { refuseAct(m, 'not your turn'); return; }
      if (Number(m.step) !== g.bj.step) { refuseAct(m, 'wrong step'); return; }
      if (!kind || !g.bj.legal()[kind]) { refuseAct(m, 'not allowed now'); return; }
      var evs = g.bj.act(kind);
      bjCards(g, evs);
      if (g.bj.phase === 'player') bjTurn(g); else bjEnd(g, false);
    }

    /* ---- hold'em ---- */
    function hmBet(m) {
      var ante = BigInt(m.ante || 0), why = check(m, ante, 3n * ante);
      if (!why && cur) why = 'you already have a game open';
      if (!why && overWhy(m, ante, fit())) return;
      var s = !why ? useCommit(m.commit) : null;
      if (!why && !s) why = 'unknown commit: ask again (hello)';
      if (why) { refuse(m, why); return; }
      /* a hand sets aside 102 antes (a royal flush that beats a qualifying dealer) and holds three (the ante and the call) */
      var g = cur = { id: ++gameId, seed: s.seed, playerSeed: m.playerSeed, ante: ante, reserve: ante * 102n };
      reserved += g.reserve;
      g.nine = G.hmDeck(g.seed, g.playerSeed, g.id);
      emit({ t: 'accepted', game: game, nonce: String(m.nonce) });
      emit(nextFrame());
      inBlock(function () {
        emit({ t: 'opened', game: game, gameId: String(g.id), nonce: String(m.nonce), ante: String(ante), held: String(3n * ante), tx: '' });
        moved();
        [0, 1, 4, 5, 6].forEach(function (p) { emit(W.mkDraw(g.id, p, g.nine[p])); });
        g.deadline = now() + DECIDE_MS;
        emit({ t: 'turn', game: game, gameId: String(g.id), step: 0, can: ['call', 'fold'], deadlineMs: Math.round(g.deadline) });
        g.timer = setTimeout(function () { if (cur === g) hmEnd(g, false, true); }, DECIDE_MS);
      });
    }
    function hmEnd(g, called, abandoned) {
      clearTimeout(g.timer);
      if (called) [7, 8, 2, 3].forEach(function (p) { emit(W.mkDraw(g.id, p, g.nine[p])); });
      var r = G.hmSettle(g.nine, g.ante, called);
      emit({ t: 'result', game: game, gameId: String(g.id), payout: String(r.payout), outcome: r.outcome, abandoned: !!abandoned });
      emit({ t: 'settled', game: game, gameId: String(g.id), payout: String(r.payout), serverSeed: g.seed, tx: '' }, BLOCK_MS);
      if (cur === g) cur = null;
      setTimeout(function () { reserved -= g.reserve; bank += 3n * g.ante - BigInt(r.payout); moved(); }, BLOCK_MS);
    }
    function hmAct(m) {
      var g = cur, kind = G.kindName('holdem', m.kind);
      if (!g || String(m.gameId) !== String(g.id)) { refuseAct(m, 'no such game'); return; }
      if (Number(m.step) !== 0) { refuseAct(m, 'wrong step'); return; }
      if (!kind) { refuseAct(m, 'not allowed now'); return; }
      hmEnd(g, kind === 'call', false);
    }

    function recv(m) {
      if (!m || !open) return;
      if (m.t === 'ping') { emit({ t: 'pong', id: m.id, serverMs: now() }); return; }
      if (m.game !== game) return;
      if (m.t === 'hello') { emit(status()); emit(nextFrame()); return; }
      if (m.t === 'bet') { if (game === 'plinko') plinkoBet(m); else if (game === 'blackjack') bjBet(m); else hmBet(m); return; }
      if (m.t === 'act') { if (game === 'blackjack') bjAct(m); else if (game === 'holdem') hmAct(m); }
    }

    return {
      send: function (m) { if (!open) return false; up(m); return true; },
      hello: function () { up(G.COMMON.hello(game, opts.me || '')); },
      close: function () { open = false; if (cur && cur.timer) clearTimeout(cur.timer); clearTimeout(blockT); },
      demo: true
    };
  }

  window.ConfettiGamesDemo = { connect: connect };
})();
