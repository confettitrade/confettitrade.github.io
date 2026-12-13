(function () {
  'use strict';

  var G = window.ConfettiGamesMath;
  var MIN = 1000000n, MAX = { plinko: 500000000n, blackjack: 500000000n, holdem: 250000000n }, MAX_WIN = 5000000000n, OPEN_BPS = 1000n;
  var DECIDE_MS = 90000, SKEW = 2345.5, BLOCK_MS = 480, BANK = 50000;
  var PL_MIN = 100000n, PL_MAX = 5000000000n, PL_MAX_WIN = 50000000000n, PL_OPEN_BPS = 2500n, PL_COMMITS = 45, PL_BATCH = 15;
  var DEMO_GAME = { plinko: '0xDE000000000000000000000000000000000000A1', blackjack: '0xDE000000000000000000000000000000000000B2', holdem: '0xDE000000000000000000000000000000000000C3' };
  var HM_CAP = 1000000000n, HM_OPEN_BPS = 2500n, HM_MAX_WIN = 50000000000n;
  var ROYAL = [
    { gameId: 7000, serverSeed: '0x27b1114c455290028b63de212f5dff80ddb8391871b0a2622cf1792634152697', playerSeed: '0xd2053f58f0ce9f6430e9886b3fc1dd3b4c24508dd6f12ab37d776ce619465fd6' },
    { gameId: 7001, serverSeed: '0x7baa82585766a8a871d75bfd1bb805943fa89118b6b77af333eec599f97c4108', playerSeed: '0x1c96cc626bf86f67639b5da0b07636b6c12eaf54ec0535ee6d1fccdc15e35f62' },
    { gameId: 7002, serverSeed: '0xaeb9248e58a7a853130326e485bb57e49b161a812885dedc02d0cdfd98f49d23', playerSeed: '0x959070ec93063e7f1424410078a315d78d10a6e5fbe0e57642bd10081fed09c9' },
    { gameId: 7004, serverSeed: '0xf47cd66d084d253a40aeda244bb217a53218886b001225b4374b2a2fb2801623', playerSeed: '0xf7d8aa7855355adabefb3b02bbf8f8528721d26d10640bf07ec911171ffa1200' }
  ];

  function connect(game, deliver, opts) {
    opts = opts || {};
    var open = true, gameId = 1000 + Math.floor(Math.random() * 9000), W = G.WIRE[game], seeds = [], cur = null, block = [], blockT = 0;
    var capped = game === 'holdem', forced = capped && opts.royal ? ROYAL.slice() : [], pl = game === 'plinko';
    var bank = BigInt(Math.round((opts.bank > 0 ? opts.bank : BANK) * 1e6)), reserved = 0n, MAXB = MAX[game], lastFit = '', openBps = capped ? HM_OPEN_BPS : pl ? PL_OPEN_BPS : OPEN_BPS, MINB = pl ? PL_MIN : MIN;
    if (pl) MAXB = PL_MAX;
    function room() { var cap = bank * openBps / 10000n - reserved, all = bank - reserved; return cap < all ? (cap > 0n ? cap : 0n) : (all > 0n ? all : 0n); }
    function hmFit() { var r = room(); if (HM_CAP <= r) return MAXB; var a = r / 102n; return a < MAXB ? a : MAXB; }
    function hmReserve(ante) { var most = ante * 102n; return most < HM_CAP ? most : HM_CAP; }
    function plBound(w, rows, risk) { var top = BigInt(G.plinko2Table(rows, risk)[0]); return top <= 100n ? PL_MAX : ((w > 0n ? w : 0n) * 100n + 99n) / (top - 100n); }
    function plFit(rows, risk) { var a = plBound(PL_MAX_WIN, rows, risk), b = plBound(room(), rows, risk), m = a < b ? a : b; return m < PL_MAX ? m : PL_MAX; }
    function fit(rows, risk, units) { return capped ? hmFit() : pl ? plFit(rows, risk) : G.fitFor(game, MAXB, MAX_WIN, room(), rows, risk, units); }
    function now() { return performance.timeOrigin + performance.now() + SKEW; }
    function lat() { return 22 + Math.random() * 30; }
    function pipe(fn) {
      var due = 0, q = [], t = 0;
      function run() {
        t = 0;
        while (q.length && q[0].at <= performance.now() + 0.5) {
          var s = q.shift().s;
          if (open) { try { fn(JSON.parse(s)); } catch (e) { setTimeout(function () { throw e; }, 0); } }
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
    function wallet6() { var w = opts.wallet ? opts.wallet() : 100; return BigInt(Math.floor(Math.max(0, w) * 1e6)); }

    function fresh() {
      if (forced.length) { var f = forced.shift(); return { seed: f.serverSeed, commit: G.commitOf(f.serverSeed), forced: f }; }
      var s = G.randomHex32(); return { seed: s, commit: G.commitOf(s) };
    }
    function fill() { var n = pl ? PL_COMMITS : 1; while (seeds.length < n) seeds.push(fresh()); }
    function nextFrame() {
      fill();
      if (game === 'plinko') return { t: 'next', game: game, commit: seeds[0].commit, commits: seeds.map(function (x) { return x.commit; }) };
      return { t: 'next', game: game, commit: seeds[0].commit };
    }
    function useCommit(c) { for (var i = 0; i < seeds.length; i++) if (seeds[i].commit === String(c).toLowerCase()) return seeds.splice(i, 1)[0]; return null; }
    function fitNow() {
      if (pl) { var t = {}; G.ROWS2.forEach(function (r) { t[r] = [0, 1, 2].map(function (k) { return String(fit(r, k)); }); }); return { maxStakes: t }; }
      if (game === 'blackjack') return { maxStake: String(fit(0, 0, 1)), maxStakeFull: String(fit(0, 0, 4)) };
      return { maxAnte: String(fit()) };
    }
    function status(first) {
      var m = { t: 'status', game: game, contract: DEMO_GAME[game], chainId: 999, paused: false, minBet: String(MINB), maxBet: String(MAXB), maxWin: String(capped ? HM_MAX_WIN : pl ? PL_MAX_WIN : MAX_WIN), decisionMs: DECIDE_MS, refundDelayS: 600, notice: '' };
      if (capped) m.tablePayCap = String(HM_CAP);
      if (pl) { m.second = true; m.draw = 'seeds'; m.maxBatch = PL_BATCH; m.maxBalls = PL_COMMITS; m.commits = PL_COMMITS; }
      if (pl && first) { m.tables = {}; G.ROWS2.forEach(function (r) { m.tables[r] = [0, 1, 2].map(function (k) { return G.plinko2Table(r, k).slice(); }); }); }
      if (game === 'blackjack') m.maxUnits = 4;
      var f = fitNow();
      Object.keys(f).forEach(function (k) { m[k] = f[k]; });
      lastFit = JSON.stringify(f);
      return m;
    }
    function moved() { if (JSON.stringify(fitNow()) !== lastFit) emit(status()); }
    function overWhy(m, stake, f, rows, risk, units) {
      var win = capped ? null : pl ? plBound(PL_MAX_WIN, rows, risk) : G.profitBound6(game, MAX_WIN, rows, risk, units);
      if (stake > MAXB) { refuse(m, 'stake over the maximum'); return true; }
      if (win != null && stake > win) { refuse(m, 'stake over the largest win', { maxStake: String(f) }); return true; }
      if (f != null && stake > f) { refuse(m, 'the house cannot cover this game now: try a smaller stake', { maxStake: String(f) }); return true; }
      return false;
    }
    function refuse(m, why, extra) { var f = { t: 'refused', game: game, nonce: m.nonce != null ? String(m.nonce) : undefined, why: why }; if (extra) Object.keys(extra).forEach(function (k) { f[k] = extra[k]; }); emit(f); }
    function refuseAct(m, why) { emit({ t: 'refused', game: game, gameId: String(m.gameId), step: Number(m.step), why: why }); }
    function check(m, stake, need) {
      if (stake < MINB) return 'stake under the minimum';
      if (!G.isHex32(m.playerSeed)) return 'bad message';
      if ((need || stake) > wallet6()) return 'not enough USDC';
      return '';
    }
    function inBlock(fn) { block.push(fn); if (!blockT) blockT = setTimeout(function () { blockT = 0; var b = block; block = []; b.forEach(function (f) { f(); }); }, BLOCK_MS); }

    function plinkoBet(m) {
      var stake = BigInt(m.stake || 0), rows = Number(m.rows), risk = Number(m.risk), why = '';
      if (G.ROWS2.indexOf(rows) < 0 || !(risk >= 0 && risk <= 2)) why = 'no such table';
      if (!why) why = check(m, stake);
      if (!why && overWhy(m, stake, fit(rows, risk), rows, risk)) return;
      var s = !why ? useCommit(m.commit) : null;
      if (!why && !s) why = 'unknown commit: ask again (hello)';
      if (why) { refuse(m, why); return; }
      emit({ t: 'accepted', game: game, nonce: String(m.nonce) });
      emit(nextFrame());
      inBlock(function () {
        var id = ++gameId, r = G.plinko2Game(s.seed, m.playerSeed, rows, risk, stake);
        if (stake > fit(rows, risk)) { refuse(m, 'the house cannot cover this game now: try a smaller stake'); return; }
        bank += stake - r.payout;
        emit({ t: 'opened', game: game, gameId: String(id), nonce: String(m.nonce), stake: String(stake), held: String(stake), tx: '' });
        emit(W.mkDraw(id, rows, risk, r));
        emit({ t: 'settled', game: game, gameId: String(id), payout: String(r.payout), serverSeed: s.seed, tx: '' }, 40);
        moved();
      });
    }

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
    function bjReserve(stake, units) { return units >= 2 ? BigInt(units) * stake : stake * 3n / 2n; }
    function bjBet(m) {
      var stake = BigInt(m.stake || 0), why = check(m, stake);
      if (!why && cur) why = 'you already have a game open';
      if (!why && overWhy(m, stake, fit(0, 0, 1), 0, 0, 1)) return;
      var s = !why ? useCommit(m.commit) : null;
      if (!why && !s) why = 'unknown commit: ask again (hello)';
      if (why) { refuse(m, why); return; }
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

    function hmBet(m) {
      var ante = BigInt(m.ante || 0), why = check(m, ante, 3n * ante), signedCap = null;
      try { signedCap = m.payCap != null ? BigInt(m.payCap) : null; } catch (e) { signedCap = null; }
      if (!why && cur) why = 'you already have a game open';
      if (!why && (signedCap == null || (HM_CAP < signedCap && HM_CAP < ante * 102n))) { emit(status()); refuse(m, 'the table limit changed: look again', { tablePayCap: String(HM_CAP) }); return; }
      if (!why && ante > MAXB) { refuse(m, 'stake over the maximum', { maxStake: String(fit()) }); return; }
      if (!why && hmReserve(ante) > room()) { refuse(m, 'the house cannot cover this game now: try a smaller stake', { maxStake: String(fit()) }); return; }
      var s = !why ? useCommit(m.commit) : null;
      if (!why && !s) why = 'unknown commit: ask again (hello)';
      if (why) { refuse(m, why); return; }
      if (s.forced) gameId = s.forced.gameId - 1;
      var g = cur = { id: ++gameId, seed: s.seed, playerSeed: m.playerSeed, ante: ante, reserve: hmReserve(ante), payCap: HM_CAP };
      reserved += g.reserve;
      g.nine = G.hmDeck(g.seed, g.playerSeed, g.id);
      emit({ t: 'accepted', game: game, nonce: String(m.nonce) });
      emit(nextFrame());
      inBlock(function () {
        emit({ t: 'opened', game: game, gameId: String(g.id), nonce: String(m.nonce), ante: String(ante), held: String(3n * ante), payCap: String(g.payCap), tx: '' });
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
      var r = G.hmSettle(g.nine, g.ante, called), c = G.hmCap(r.payout, g.ante, g.payCap);
      var cut = c.cut ? { ruleProfit: String(c.ruleProfit), paidProfit: String(c.paidProfit), shortfall: String(c.shortfall) } : null;
      var res = { t: 'result', game: game, gameId: String(g.id), payout: String(c.payout), outcome: r.outcome, abandoned: !!abandoned, payCap: String(g.payCap), rulePayout: String(r.payout) };
      var set = { t: 'settled', game: game, gameId: String(g.id), payout: String(c.payout), serverSeed: g.seed, tx: '', payCap: String(g.payCap) };
      if (cut) { res.capped = cut; set.capped = cut; }
      emit(res);
      emit(set, BLOCK_MS);
      if (cur === g) cur = null;
      setTimeout(function () { reserved -= g.reserve; bank += 3n * g.ante - c.payout; moved(); }, BLOCK_MS);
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
      if (m.t === 'hello') { emit(status(true)); emit(nextFrame()); return; }
      if (m.t === 'bets' && pl) {
        if (!Array.isArray(m.balls) || !m.balls.length) { emit({ t: 'error', game: game, why: 'bad message' }); return; }
        if (m.balls.length > PL_BATCH) { emit({ t: 'error', game: game, why: 'too many balls in one burst', maxBatch: PL_BATCH }); return; }
        m.balls.forEach(function (x) { plinkoBet({ player: m.player, stake: x.stake, rows: x.rows, risk: x.risk, commit: x.commit, playerSeed: x.playerSeed, nonce: x.nonce, sig: x.sig }); });
        return;
      }
      if (m.t === 'bet') { if (game === 'plinko') plinkoBet(m); else if (game === 'blackjack') bjBet(m); else hmBet(m); return; }
      if (m.t === 'act') { if (game === 'blackjack') bjAct(m); else if (game === 'holdem') hmAct(m); }
    }

    return {
      send: function (m) { if (!open) return false; up(m); return true; },
      hello: function () { up(G.COMMON.hello(game, opts.me || '')); },
      close: function () { open = false; if (cur && cur.timer) clearTimeout(cur.timer); clearTimeout(blockT); },
      forcedSeed: function () { return seeds[0] && seeds[0].forced ? seeds[0].forced.playerSeed : null; },
      demo: true
    };
  }

  window.ConfettiGamesDemo = { connect: connect };
})();
