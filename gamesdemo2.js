/* confetti_ — gamesdemo2.js (games4)
   The demo's game server for roulette, baccarat, slots, mines and craps, in the page itself (roulette.html?demo=1 and the
   others, and while a game is not deployed). It speaks the very socket the real one does (GAMES_SPEC_ADDENDA.md H and
   section J, through the wire adapters of gamesmath2.js), so the pages cannot tell the two apart: status and the commits
   on hello; accepted, opened (with what the open holds and the game's own limit), the draws, the turn with what the rules
   allow and its deadline, the result, then settled with the server's seed; refused in the server's own words; pong.

   It joins gamesdemo.js's: ConfettiGamesDemo.connect(game, ...) is the same call; the five new names come here, the
   first three go on to gamesdemo.js exactly as before.

   What is real here: the seeds (made in this browser), the commit (their hash) given before each bet, the draws worked
   from the two seeds alone by gamesmath2.js (0 in the game id's place: the number a game gets is no part of its
   outcome), the rules, the money held at the open and given back, the decision clock (90 seconds; at zero mines cashes
   out what is revealed, craps rolls the game to its end with the bets as they stand), the table limit as the contracts
   have it (a spin and a round are never cut: a bet that could win more than the limit is not taken; a mines game cashes
   out by itself before a tile its limit could not pay; a pull and a round of craps are paid up to the limit and the
   rest is owed by hand, said so), the limits as the kit launches them (a spin, a round and a pull at most 1,000 with
   0.10 the least; a mines stake 500; craps' table money 1,000; the table's limit 2,500 on roulette, baccarat, mines
   and craps, 1,250 on slots; all open games together set aside at most 25% of the house), and the largest stakes that
   fit right now, sent in the status frame and again whenever one moves (0 where not even the smallest fits).
   What is pretend: the money (the page's pretend wallet; the house: 50,000, or ?bank=5000 for the owner's own size), the
   chain (a block every half second; "tx" is empty), the wire (a few tens of milliseconds each way).

   The demo's switches: ?demo=1&big=1 makes the first games of a page its big moment (a number hit straight up, a
   natural or a tie, a top line, a board with the mines out of the way, a hot hand); ?demo=1&cap=1 shows the table's
   limit at work: on slots and craps a win it cuts, so the owed-by-hand result can be seen; on mines a board safe for
   long enough that the game cashes out by itself at its limit; on roulette and baccarat the largest bet the limit
   takes, winning. Each forced game is honest all the same: its server seed is committed to before the bet, and the
   seed the demo hands the page is one a player could have made (Fair? checks it as it checks any). */
(function () {
  'use strict';

  var G = window.ConfettiGamesMath, M = window.ConfettiGames2, BASE = window.ConfettiGamesDemo;
  var NEW = { roulette: 1, baccarat: 1, slots: 1, mines: 1, craps: 1 };
  var MIN = { roulette: 100000n, baccarat: 100000n, slots: 100000n, mines: 1000000n, craps: 1000000n };
  var MAXB = { roulette: 1000000000n, baccarat: 1000000000n, slots: 1000000000n, mines: 500000000n, craps: 1000000000n };
  var CAP = { roulette: 2500000000n, baccarat: 2500000000n, slots: 1250000000n, mines: 2500000000n, craps: 2500000000n };
  /* (the addenda's line of 2026-11-29 01:15: the launch numbers. Slots and craps take a game that could be cut when
     every win up to a multiple of its stake is within its limit: slots per machine, fullPayX100; craps 8.5 times.
     Roulette and baccarat take a bet only when the most it could win is within the limit; mines when its first safe
     tile is) */
  var OPEN_BPS = 2500n, BANK = 50000, DECIDE_MS = 90000, SKEW = 2345.5, BLOCK_MS = 480, COMMITS = 10, MAX_WIN = 50000000000n;
  var DEMO_GAME = { roulette: '0xDE000000000000000000000000000000000000D4', baccarat: '0xDE000000000000000000000000000000000000E5', slots: '0xDE000000000000000000000000000000000000F6',
    mines: '0xDE000000000000000000000000000000000000A7', craps: '0xDE000000000000000000000000000000000000B8' };
  var INSTANT = { roulette: 1, baccarat: 1, slots: 1 };
  /* ?big=1 / ?cap=1 on slots and craps: games worked out beforehand (their reels and dice depend on nothing the player
     chooses), each its own game number and its two seeds; the commit is given before the bet as always */
  var FORCED = window.ConfettiGames2Forced || { slots: { big: {}, cap: {} }, craps: { big: [], cap: [] } };

  function query() { try { return new URLSearchParams(location.search); } catch (e) { return null; } }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  function connect(game, deliver, opts) {
    if (!NEW[game]) return BASE.connect(game, deliver, opts);
    opts = opts || {};
    var q = query(), open = true, gameId = 1000 + Math.floor(Math.random() * 9000), W = G.WIRE[game], seeds = [], cur = null, block = [], blockT = 0;
    var mode = q && q.get('cap') === '1' ? 'cap' : q && q.get('big') === '1' ? 'big' : '', forceN = mode ? 3 : 0;
    var bank = BigInt(Math.round((opts.bank > 0 ? opts.bank : BANK) * 1e6)), reserved = 0n, lastFit = '';
    var MINB = MIN[game], MAX = MAXB[game], PAYCAP = CAP[game];
    function room() { var cap = bank * OPEN_BPS / 10000n - reserved, all = bank - reserved; return cap < all ? (cap > 0n ? cap : 0n) : (all > 0n ? all : 0n); }
    function st(full) { return { cap: PAYCAP, room: room(), maxBet: MAX, minBet: MINB, fullX100: full != null ? full : game === 'craps' ? M.FULL_X100.craps : null }; }
    /* the limit the page shows and signs (the contracts' payCapNow): roulette and baccarat the exact limit of the
       moment (their bets are sized by it); slots, mines and craps the smaller of the table's setting and the room
       rounded DOWN to two figures (so a bet stays good while the house's money moves a little: a room of 1,250 shows
       1,200); limitNow: the exact limit a game opened now would get, never under the one shown */
    function limitNow() { var r = room(); return PAYCAP < r ? PAYCAP : r; }
    function capNow() { return M.payCapNow(game, PAYCAP, room()); }
    function now() { return performance.timeOrigin + performance.now() + SKEW; }
    function lat() { return 22 + Math.random() * 30; }
    /* the wire, each way: one queue and one timer per direction, never out of order (gamesdemo.js's own) */
    function pipe(fn) {
      var due = 0, qq = [], t = 0;
      function run() {
        t = 0;
        while (qq.length && qq[0].at <= performance.now() + 0.5) {
          var s = qq.shift().s;
          if (open) { try { fn(JSON.parse(s)); } catch (e) { setTimeout(function () { throw e; }, 0); } }
        }
        if (qq.length) t = setTimeout(run, Math.max(0, qq[0].at - performance.now()));
      }
      return function (m, extra) {
        var at = Math.max(due + 0.01, performance.now() + lat() + (extra || 0)); due = at;
        qq.push({ at: at, s: JSON.stringify(m, function (k, v) { return typeof v === 'bigint' ? String(v) : v; }) });
        if (!t) t = setTimeout(run, Math.max(0, qq[0].at - performance.now()));
      };
    }
    var down = pipe(deliver), up = pipe(recv);
    function emit(m, extra) { down(m, extra); }
    function wallet6() { var w = opts.wallet ? opts.wallet() : 100; return BigInt(Math.floor(Math.max(0, w) * 1e6 + 1e-6)); }
    function b6(v) { try { return BigInt(v == null ? 0 : v); } catch (e) { return -1n; } }

    /* ---- the commits: one secret seed per next game (the instant games keep ten unused, for auto) ---- */
    var pre = [];      /* the forced games worked out beforehand, in order (slots: those of the machine the page opens on) */
    if (mode && game === 'craps') pre = (FORCED.craps[mode] || []).slice(0, forceN);
    if (mode && game === 'slots') {
      var mq = q.get('machine'), mi = mq != null && mq !== '' ? Number(mq) : Number(lsGet('confetti.slots.machine') || 0);
      pre = ((FORCED.slots[mode] || {})[mi] || []).slice(0, forceN);
    }
    function fresh() {
      if (pre.length) { var f = pre.shift(); return { seed: f.serverSeed, commit: G.commitOf(f.serverSeed), forced: { gameId: f.gameId, playerSeed: f.playerSeed } }; }
      var s = G.randomHex32(); return { seed: s, commit: G.commitOf(s) };
    }
    function fill() { var n = INSTANT[game] ? COMMITS : 1; while (seeds.length < n) seeds.push(fresh()); }
    function nextFrame() {
      fill();
      if (INSTANT[game]) return { t: 'next', game: game, commit: seeds[0].commit, commits: seeds.map(function (x) { return x.commit; }) };
      return { t: 'next', game: game, commit: seeds[0].commit };
    }
    function useCommit(c) { for (var i = 0; i < seeds.length; i++) if (seeds[i].commit === String(c).toLowerCase()) return seeds.splice(i, 1)[0]; return null; }
    /* a game's number: the next one, or the one a forced game was worked out for (its draws depend on it) */
    function idFor(s) { if (s.forced && s.forced.gameId > gameId) gameId = s.forced.gameId; else gameId++; return gameId; }

    /* ---- the largest stakes that fit right now, in the status frame's own fields ---- */
    function fitNow() {
      var s = st(), f = { tablePayCap: String(capNow()), limitNow: String(limitNow()), room: String(s.room) }, k, m;
      if (game === 'roulette') { f.maxChip = {}; for (k = 1; k <= M.RL.KINDS; k++) f.maxChip[k] = String(M.rlMaxChip(k, s)); }      /* (kinds 1..11: the top line is 11) */
      else if (game === 'baccarat') f.maxStakes = { player: String(M.bcMaxStake('player', s)), banker: String(M.bcMaxStake('banker', s)), tie: String(M.bcMaxStake('tie', s)) };
      else if (game === 'slots') f.maxStakes = M.MACHINES.map(function (mc) { return String(M.slMaxStake(mc, s)); });
      else if (game === 'mines') { f.maxStakes = []; for (m = 1; m <= 24; m++) f.maxStakes.push(String(M.mnMaxStake(m, s))); }
      else if (game === 'craps') f.maxStake = String(M.crMaxStake(s));
      return f;
    }
    function status() {
      var m = { t: 'status', game: game, contract: DEMO_GAME[game], chainId: 999, paused: false, minBet: String(MINB), maxBet: String(MAX), maxWin: String(MAX_WIN), decisionMs: DECIDE_MS, refundDelayS: 600, notice: '' };
      if (game === 'roulette') { m.maxChips = M.RL.MAX_CHIPS; m.maxBatch = 10; m.pays = M.RL.PAYS.slice(1); }
      else if (game === 'baccarat') { m.maxBatch = 10; m.pays = { player: '1', banker: '0.95', tie: '8' }; }
      else if (game === 'slots') { m.maxBatch = 10; m.machines = M.MACHINES.map(function (mc) { return JSON.parse(JSON.stringify(mc)); }); }
      else if (game === 'mines') { m.edgeBps = 100; }      /* (no paid-in-full multiple: nothing of mines is ever cut) */
      else if (game === 'craps') { m.minWager = String(M.CR.MIN_WAGER); m.maxWagersPerRoll = M.CR.MAX_PER_ROLL; m.maxWagers = M.CR.MAX_WAGERS; m.maxRolls = M.CR.MAX_ROLLS; m.odds = M.CR.ODDS_X; m.layMax = M.CR.LAY_X; m.fullPayX100 = M.FULL_X100.craps; m.mostX = 3 * M.CR.MAX_ROLLS; }
      var f = fitNow();
      Object.keys(f).forEach(function (k) { m[k] = f[k]; });
      lastFit = JSON.stringify(f);
      return m;
    }
    /* the house's room moved (a game opened or settled): the status again when what fits has changed */
    function moved() { if (JSON.stringify(fitNow()) !== lastFit) emit(status()); }
    function refuse(m, why, extra) { var f = { t: 'refused', game: game, nonce: m.nonce != null ? String(m.nonce) : undefined, why: why }; if (extra) Object.keys(extra).forEach(function (k) { f[k] = extra[k]; }); emit(f); }
    function refuseAct(m, why) { emit({ t: 'refused', game: game, gameId: String(m.gameId), step: Number(m.step), why: why }); }
    function inBlock(fn) { block.push(fn); if (!blockT) blockT = setTimeout(function () { blockT = 0; var b = block; block = []; b.forEach(function (f) { f(); }); }, BLOCK_MS); }
    /* the checks every bet passes before it is taken, in the real server's order: the stake, the seed, the limit as the
       contracts decide it (M.limitBy: a game that could win more than its limit is taken only when the limit covers
       what it needs, else refused with the largest stake that fits; then the limit the page signed, the least its
       game gets), the wallet. most: the game's largest possible profit; fit: the largest stake of its kind that fits
       now; needs: what the game's limit must cover (roulette and baccarat: NEVER, a spin and a round are never cut,
       and what the bet signed plays no part; mines: its first safe tile; slots and craps: every win of up to the
       paid-in-full multiple of the stake). -> the game's own limit and what it sets aside, or null (refused) */
    function take(m, stake, most, fit, needs) {
      if (stake < MINB) { refuse(m, 'stake under the minimum'); return null; }
      if (!G.isHex32(m.playerSeed)) { emit({ t: 'error', why: 'bad message' }); return null; }
      /* (a page that knows nothing of the table limit signs none: it looks again, as the real server answers) */
      if (m.payCap == null || !/^[0-9]{1,30}$/.test(String(m.payCap))) { emit(status()); refuse(m, 'the table limit changed: look again', { tablePayCap: String(capNow()) }); return null; }
      var L = M.limitBy({ most: most < 0n ? 0n : most, signed: needs === M.NEVER ? 0n : b6(m.payCap), needs: needs, payCap: PAYCAP, room: room() });
      if (stake > MAX) { refuse(m, 'stake over the maximum', { maxStake: String(fit != null && fit < MAX ? fit : MAX) }); return null; }
      if (!L.ok && L.why === 'cap') { emit(status()); refuse(m, 'the table limit changed: look again', { tablePayCap: String(capNow()) }); return null; }
      if (!L.ok) { refuse(m, 'the house cannot cover this game now: try a smaller stake', fit != null ? { maxStake: String(fit) } : null); return null; }
      if (stake > wallet6()) { refuse(m, 'not enough USDC'); return null; }
      return L;
    }
    function settled(g, r) {
      var f = { t: 'settled', game: game, gameId: String(g.id), payout: String(r.payout), rulePayout: String(r.rulePayout), serverSeed: g.seed, tx: '', payCap: String(g.payCap) }, c = M.cutFrame(r.cut);
      if (c) f.capped = c;
      return f;
    }
    function openedFrame(g, m, stake, extra) {
      var f = { t: 'opened', game: game, gameId: String(g.id), nonce: String(m.nonce), stake: String(stake), held: String(stake), payCap: String(g.payCap), tx: '' };
      if (extra) Object.keys(extra).forEach(function (k) { f[k] = extra[k]; });
      return f;
    }

    /* ==== the forced games of ?big=1 / ?cap=1: the page's seed, worked out against the committed server seed ====
       (roulette, baccarat and mines depend on what the player chose, so their seed is found at the press; slots and
       craps were worked out beforehand) */
    function grind(test, budget) {
      var s0 = seeds[0], id = gameId + 1, i, p;
      for (i = 0; i < (budget || 4000); i++) { p = G.randomHex32(); if (test(s0.seed, p, id)) { s0.forced = { gameId: id, playerSeed: p }; return p; } }
      return null;
    }
    function forcedSeed(ctx) {
      if (!seeds.length) return null;
      if (seeds[0].forced) return seeds[0].forced.playerSeed;
      if (!forceN || !ctx) return null;
      var p = null;
      if (game === 'roulette' && ctx.chips && ctx.chips.length) {
        /* the ball on a number the largest win of these chips is on */
        var best = M.rlProfits(ctx.chips).at;
        if (best.length) p = grind(function (s, ps) { return best.indexOf(M.rlNumber(s, ps)) >= 0; }, 3000);
      } else if (game === 'baccarat' && ctx.bets) {
        /* the side the most could be won on: a tie; else a natural for it */
        var pr = M.bcProfits(ctx.bets), want = pr.at[0];
        if (want) p = grind(function (s, ps) { var r = M.bcDeal(s, ps); return r.winner === want && (want === 'tie' || r.natural); }, 4000);
      } else if (game === 'mines' && ctx.mines) {
        /* the mines all in the board's last rows: a run down from the top is safe */
        var mm = ctx.mines, lim = 25 - Math.max(5, Math.min(10, 5 * Math.ceil((mm + 1) / 5)));
        p = grind(function (s, ps) { return M.mnMines(s, ps, mm).every(function (t) { return t >= lim; }); }, 12000);
      }
      if (p) forceN--;
      return p;
    }

    /* ==== ROULETTE ==== */
    function rlBet(m) {
      var chips = Array.isArray(m.chips) ? m.chips.map(function (c) { return { kind: Number(c.kind), spot: Number(c.spot), stake: b6(c.stake) }; }) : [], why = M.rlCheck(chips, MINB);
      if (why) { refuse(m, why); return; }
      /* (a spin is never cut: one that could win more than the limit of the moment is refused, and the refusal names
         the largest whole stake of the same chips, each scaled alike, that the limit takes) */
      var pr = M.rlProfits(chips), L = take(m, pr.stake, pr.max, M.layoutMax(pr.stake, pr.max, limitNow(), MAX), M.NEVER);
      if (!L) return;
      var s = useCommit(m.commit);
      if (!s) { refuse(m, 'unknown commit: ask again (hello)'); return; }
      emit({ t: 'accepted', game: game, nonce: String(m.nonce) });
      emit(nextFrame());
      var g = { id: idFor(s), seed: s.seed, payCap: L.limit };
      reserved += L.reserve;
      inBlock(function () {
        var r = M.rlSpin(g.seed, m.playerSeed, chips, g.payCap);
        emit(openedFrame(g, m, pr.stake));
        emit(W.mkDraw(g.id, r));
        emit(settled(g, r), 40);
        reserved -= L.reserve; bank += pr.stake - r.payout;
        moved();
      });
    }

    /* ==== BACCARAT ==== */
    function bcBet(m) {
      var bets = { playerBet: b6(m.playerBet), bankerBet: b6(m.bankerBet), tieBet: b6(m.tieBet) }, why = M.bcCheck(bets, MINB);
      if (why) { refuse(m, why); return; }
      var pr = M.bcProfits(bets), L = take(m, pr.stake, pr.max, M.layoutMax(pr.stake, pr.max, limitNow(), MAX), M.NEVER);
      if (!L) return;
      var s = useCommit(m.commit);
      if (!s) { refuse(m, 'unknown commit: ask again (hello)'); return; }
      emit({ t: 'accepted', game: game, nonce: String(m.nonce) });
      emit(nextFrame());
      var g = { id: idFor(s), seed: s.seed, payCap: L.limit };
      reserved += L.reserve;
      inBlock(function () {
        var r = M.bcGame(g.seed, m.playerSeed, bets, g.payCap);
        emit(openedFrame(g, m, pr.stake));
        emit(W.mkDraw(g.id, r));
        emit(settled(g, r), 40);
        reserved -= L.reserve; bank += pr.stake - r.payout;
        moved();
      });
    }

    /* ==== SLOTS ==== */
    function slBet(m) {
      var stake = b6(m.stake), mc = M.machine(Number(m.machine));
      if (!mc) { refuse(m, 'no such machine'); return; }
      var L = take(m, stake, M.slMaxProfit(stake < 0n ? 0n : stake, mc), M.slMaxStake(mc, st()), M.needsOf(stake < 0n ? 0n : stake, mc.fullPayX100 != null ? mc.fullPayX100 : 225));
      if (!L) return;
      var s = useCommit(m.commit);
      if (!s) { refuse(m, 'unknown commit: ask again (hello)'); return; }
      emit({ t: 'accepted', game: game, nonce: String(m.nonce) });
      emit(nextFrame());
      var g = { id: idFor(s), seed: s.seed, payCap: L.limit };
      reserved += L.reserve;
      inBlock(function () {
        var r = M.slPull(g.seed, m.playerSeed, mc, stake, g.payCap);
        emit(openedFrame(g, m, stake));
        emit(W.mkDraw(g.id, mc.id, r));
        emit(settled(g, r), 40);
        reserved -= L.reserve; bank += stake - r.payout;
        moved();
      });
    }

    /* ==== MINES ==== */
    /* (a game stops at its limit, the 23:45 line: after a safe tile, if one more would take the cash-out's profit above
       the game's limit, it cashes out by itself, in full: outcome "limit". nextEnds: one more safe tile will end it.) */
    function mnTurn(g) {
      var k = g.picks.length, next = k < 25 - g.m ? M.mnPay(g.stake, g.m, k + 1) : null;
      g.deadline = now() + DECIDE_MS;
      clearTimeout(g.timer);
      g.timer = setTimeout(function () { if (cur === g) mnEnd(g, k ? 'cashout' : 'left', true); }, DECIDE_MS);
      emit({ t: 'turn', game: game, gameId: String(g.id), step: g.step, can: k ? ['pick', 'cashout'] : ['pick'], picks: k, revealed: g.picks.slice(), cashout: String(M.mnPay(g.stake, g.m, k)), nextCashout: next == null ? null : String(next),
        nextEnds: M.mnNextEnds(g.stake, g.m, k, g.payCap), deadlineMs: Math.round(g.deadline) });
    }
    function mnEnd(g, outcome, abandoned) {
      clearTimeout(g.timer);
      var hit = outcome === 'mine' ? g.picks[g.picks.length - 1] : null, safe = hit == null ? g.picks.length : g.picks.length - 1;
      var rp = outcome === 'mine' ? 0n : M.mnPay(g.stake, g.m, safe), c = M.capCut(rp, g.stake, g.payCap), r = { payout: c.payout, rulePayout: rp, cut: c };
      var res = { t: 'result', game: game, gameId: String(g.id), payout: String(c.payout), rulePayout: String(rp), payCap: String(g.payCap), outcome: abandoned && outcome === 'cashout' ? 'left' : outcome, picks: g.picks.slice(), mineTile: hit,
        mines: g.mines.slice().sort(function (a, b) { return a - b; }), abandoned: !!abandoned };
      var cf = M.cutFrame(c);
      if (cf) res.capped = cf;      /* (never: a mines game stops before a tile its limit could not pay) */
      emit(res);
      emit(settled(g, r), BLOCK_MS);
      if (cur === g) cur = null;
      setTimeout(function () { reserved -= g.reserve; bank += g.stake - c.payout; moved(); }, BLOCK_MS);
    }
    function mnBet(m) {
      var stake = b6(m.stake), mm = Number(m.mines);
      if (!(mm >= 1 && mm <= 24) || mm !== Math.floor(mm)) { refuse(m, 'no such mine count'); return; }
      if (cur) { refuse(m, 'you already have a game open'); return; }
      /* (taken when its first safe tile fits the limit) */
      var L = take(m, stake, M.mnMaxProfit(stake < 0n ? 0n : stake, mm), M.mnMaxStake(mm, st()), M.mnFirstProfit(stake < 0n ? 0n : stake, mm));
      if (!L) return;
      var s = useCommit(m.commit);
      if (!s) { refuse(m, 'unknown commit: ask again (hello)'); return; }
      var g = cur = { id: idFor(s), seed: s.seed, playerSeed: m.playerSeed, stake: stake, m: mm, picks: [], step: 0, reserve: L.reserve, payCap: L.limit };
      g.mines = M.mnMines(g.seed, g.playerSeed, mm);
      reserved += L.reserve;
      emit({ t: 'accepted', game: game, nonce: String(m.nonce) });
      emit(nextFrame());
      inBlock(function () {
        emit(openedFrame(g, m, stake, { mines: mm }));
        moved();
        mnTurn(g);
      });
    }
    function mnAct(m) {
      var g = cur, kind = Number(m.kind);
      if (!g || String(m.gameId) !== String(g.id)) { refuseAct(m, 'no such game'); return; }
      if (Number(m.step) !== g.step) { refuseAct(m, 'wrong step'); return; }
      if (kind === 2) { if (!g.picks.length) { refuseAct(m, 'not allowed now'); return; } g.step++; mnEnd(g, 'cashout', false); return; }
      if (kind !== 1) { refuseAct(m, 'not allowed now'); return; }
      var t = Number(m.tile);
      if (!(t >= 0 && t <= 24) || t !== Math.floor(t)) { refuseAct(m, 'not allowed now'); return; }
      if (g.picks.indexOf(t) >= 0) { refuseAct(m, 'already revealed'); return; }
      var step = g.step, safe = g.mines.indexOf(t) < 0;
      g.step++; g.picks.push(t);
      var k = safe ? g.picks.length : g.picks.length - 1;
      emit(W.mkDraw(g.id, step, t, safe, k, safe ? M.mnPay(g.stake, g.m, k) : 0n));
      if (!safe) { mnEnd(g, 'mine', false); return; }
      if (k >= 25 - g.m) { mnEnd(g, 'cleared', false); return; }
      if (M.mnStops(g.stake, g.m, k, g.payCap)) { mnEnd(g, 'limit', false); return; }      /* (one more would win more than the game's limit: it cashes out by itself, in full) */
      mnTurn(g);
    }

    /* ==== CRAPS ==== */
    function crTurn(g) {
      var c = g.cr;
      g.deadline = now() + DECIDE_MS;
      clearTimeout(g.timer);
      g.timer = setTimeout(function () { if (cur === g) { while (g.cr.phase !== 'over') crRollOnce(g); crEnd(g, true); } }, DECIDE_MS);
      emit({ t: 'turn', game: game, gameId: String(g.id), step: g.step, phase: c.phase, point: c.point || null, free: String(c.free), won: String(c.won),
        table: c.table().map(function (w) { return { kind: w.kind, number: w.number, amount: String(w.amount) }; }), can: c.can(), deadlineMs: Math.round(g.deadline) });
    }
    function crRollOnce(g) { var r = g.cr.roll(M.crRoll(g.seed, g.playerSeed, g.cr.rolls)); emit(W.mkDraw(g.id, r)); return r; }
    function crEnd(g, abandoned) {
      clearTimeout(g.timer);
      var rp = g.cr.payout(), c = M.capCut(rp, g.stake, g.payCap), r = { payout: c.payout, rulePayout: rp, cut: c };
      var res = { t: 'result', game: game, gameId: String(g.id), payout: String(c.payout), rulePayout: String(rp), payCap: String(g.payCap), outcome: g.cr.outcome, rolls: g.cr.rolls, abandoned: !!abandoned }, cf = M.cutFrame(c);
      if (cf) res.capped = cf;
      emit(res);
      emit(settled(g, r), BLOCK_MS);
      if (cur === g) cur = null;
      setTimeout(function () { reserved -= g.reserve; bank += g.stake - c.payout; moved(); }, BLOCK_MS);
    }
    function crBet(m) {
      var stake = b6(m.stake);
      if (cur) { refuse(m, 'you already have a game open'); return; }
      var L = take(m, stake, M.crMaxProfit(stake < 0n ? 0n : stake), M.crMaxStake(st()), M.needsOf(stake < 0n ? 0n : stake, M.FULL_X100.craps));
      if (!L) return;
      var s = useCommit(m.commit);
      if (!s) { refuse(m, 'unknown commit: ask again (hello)'); return; }
      var g = cur = { id: idFor(s), seed: s.seed, playerSeed: m.playerSeed, stake: stake, step: 0, reserve: L.reserve, payCap: L.limit };
      g.cr = new M.CrapsGame(stake);
      reserved += L.reserve;
      emit({ t: 'accepted', game: game, nonce: String(m.nonce) });
      emit(nextFrame());
      inBlock(function () {
        emit(openedFrame(g, m, stake));
        moved();
        crTurn(g);
      });
    }
    function crAct(m) {
      var g = cur, ws = Array.isArray(m.wagers) ? m.wagers : null, i, why = '';
      if (!g || String(m.gameId) !== String(g.id)) { refuseAct(m, 'no such game'); return; }
      if (g.cr.phase !== 'comeout' && g.cr.phase !== 'point') { refuseAct(m, 'not your turn'); return; }
      if (Number(m.step) !== g.step) { refuseAct(m, 'wrong step'); return; }
      if (!ws) { refuseAct(m, 'not allowed now'); return; }
      /* every wager is checked against the table as the ones before it left it; one that may not be made refuses the
         roll whole (nothing of it is taken) */
      var trial = g.cr.clone();
      for (i = 0; i < ws.length && !why; i++) { var w = { kind: Number(ws[i].kind), number: Number(ws[i].number) || 0, amount: b6(ws[i].amount) }; why = trial.check(w, i); if (!why) trial.put(w); }
      if (why) { refuseAct(m, why); return; }
      ws.forEach(function (x) { g.cr.put({ kind: Number(x.kind), number: Number(x.number) || 0, amount: b6(x.amount) }); });
      g.step++;
      crRollOnce(g);
      while (g.cr.phase === 'finish') crRollOnce(g);          /* the point is made: the dice roll on by themselves */
      if (g.cr.phase === 'over') crEnd(g, false); else crTurn(g);
    }

    function recv(m) {
      if (!m || !open) return;
      if (m.t === 'ping') { emit({ t: 'pong', id: m.id, serverMs: now() }); return; }
      if (m.game !== game) return;
      if (m.t === 'hello') { emit(status()); emit(nextFrame()); return; }
      if (m.t === 'bet') { ({ roulette: rlBet, baccarat: bcBet, slots: slBet, mines: mnBet, craps: crBet })[game](m); return; }
      if (m.t === 'act') { if (game === 'mines') mnAct(m); else if (game === 'craps') crAct(m); }
    }

    return {
      send: function (m) { if (!open) return false; up(m); return true; },
      hello: function () { up(G.COMMON.hello(game, opts.me || '')); },
      close: function () { open = false; if (cur && cur.timer) clearTimeout(cur.timer); clearTimeout(blockT); },
      /* ?big=1 / ?cap=1: the player's seed of a forced game (null: the page's own random one). ctx: what the page is
         about to bet (the forced game is worked out for it) */
      forcedSeed: forcedSeed,
      /* (the previews' hooks: the house as the demo keeps it) */
      peek: function () { return { bank: bank, reserved: reserved, room: room(), mines: cur && cur.mines ? cur.mines.slice() : null }; },
      demo: true
    };
  }

  window.ConfettiGamesDemo = { connect: connect, base: BASE };
})();
