(function (root) {
  'use strict';

  var G = root.ConfettiGamesMath;
  if (!G && typeof require !== 'undefined') G = require('./gamesmath.js');
  var keccak256 = G.keccak256, keccakHex = G.keccakHex, hexOf = G.hexOf, word = G.word;
  var DRAW_ID = 0n;
  function drawHash(serverSeed, playerSeed, i) { return G.drawHash(serverSeed, playerSeed, DRAW_ID, i); }
  function drawer(serverSeed, playerSeed) { return G.drawer(serverSeed, playerSeed, DRAW_ID); }

  function big(v) { try { return v == null || v === '' ? null : BigInt(v); } catch (e) { return null; } }
  function B(v) { var b = big(v); return b == null ? 0n : b; }
  function s6(v) { return String(BigInt(v)); }
  function from6(v) { return Number(v) / 1e6; }
  function minB(a, b) { return a == null ? b : b == null ? a : a < b ? a : b; }

  function utf8(s) { return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s) : Uint8Array.from(Buffer.from(s, 'utf8')); }
  function tHash(s) { return hexOf(keccak256(utf8(s))).slice(2); }
  function baseOf(t) { return t.replace(/\[\d*\]$/, ''); }
  function typeString(types, primary) {
    var deps = {};
    (function walk(t) { types[t].forEach(function (f) { var b = baseOf(f[1]); if (types[b] && b !== primary && !deps[b]) { deps[b] = true; walk(b); } }); })(primary);
    function one(t) { return t + '(' + types[t].map(function (f) { return f[1] + ' ' + f[0]; }).join(',') + ')'; }
    return one(primary) + Object.keys(deps).sort().map(one).join('');
  }
  function encField(types, type, v) {
    if (/\[\d*\]$/.test(type)) { var b = baseOf(type); return keccakHex('0x' + (v || []).map(function (x) { return encField(types, b, x); }).join('')).slice(2); }
    if (types[type]) return hashStruct(types, type, v).slice(2);
    if (type === 'bool') return word(v ? 1 : 0);
    return word(v == null ? 0 : v);
  }
  function hashStruct(types, primary, v) { return keccakHex('0x' + tHash(typeString(types, primary)) + types[primary].map(function (f) { return encField(types, f[1], v[f[0]]); }).join('')); }
  function digest712(dom, structHashHex) { return keccakHex('0x1901' + dom.slice(2) + structHashHex.slice(2)); }

  var MSG2 = {
    roulette: { name: 'ConfettiRoulette', betType: 'Bet', types: {
      Bet: [['player', 'address'], ['chips', 'Chip[]'], ['payCap', 'uint256'], ['commit', 'bytes32'], ['playerSeed', 'bytes32'], ['nonce', 'uint64']],
      Chip: [['kind', 'uint8'], ['spot', 'uint8'], ['stake', 'uint256']] } },
    baccarat: { name: 'ConfettiBaccarat', betType: 'Bet', types: {
      Bet: [['player', 'address'], ['playerBet', 'uint256'], ['bankerBet', 'uint256'], ['tieBet', 'uint256'], ['payCap', 'uint256'], ['commit', 'bytes32'], ['playerSeed', 'bytes32'], ['nonce', 'uint64']] } },
    slots: { name: 'ConfettiSlots', betType: 'Bet', types: {
      Bet: [['player', 'address'], ['machine', 'uint8'], ['stake', 'uint256'], ['payCap', 'uint256'], ['commit', 'bytes32'], ['playerSeed', 'bytes32'], ['nonce', 'uint64']] } },
    mines: { name: 'ConfettiMines', betType: 'Bet', actType: 'Action', types: {
      Bet: [['player', 'address'], ['stake', 'uint256'], ['mines', 'uint8'], ['payCap', 'uint256'], ['commit', 'bytes32'], ['playerSeed', 'bytes32'], ['nonce', 'uint64']],
      Action: [['gameId', 'uint256'], ['step', 'uint8'], ['kind', 'uint8'], ['tile', 'uint8']] } },
    craps: { name: 'ConfettiCraps', betType: 'Bet', actType: 'Roll', types: {
      Bet: [['player', 'address'], ['stake', 'uint256'], ['payCap', 'uint256'], ['commit', 'bytes32'], ['playerSeed', 'bytes32'], ['nonce', 'uint64']],
      Roll: [['gameId', 'uint256'], ['step', 'uint8'], ['wagers', 'Wager[]']],
      Wager: [['kind', 'uint8'], ['number', 'uint8'], ['amount', 'uint256']] } }
  };
  ['roulette', 'baccarat', 'mines', 'slots', 'craps'].forEach(function (g) {
    var m = MSG2[g], n = { name: m.name + '2', betType: m.betType, types: m.types };
    if (m.actType) n.actType = m.actType;
    MSG2[g + '2'] = n;
    var n3 = { name: m.name + '3', betType: m.betType, types: m.types };
    if (m.actType) n3.actType = m.actType;
    MSG2[g + '3'] = n3;
  });
  Object.keys(MSG2).forEach(function (g) {
    var m = MSG2[g];
    m.tName = tHash(m.name); m.bet = typeString(m.types, m.betType); m.tBet = tHash(m.bet);
    if (m.actType) { m.act = typeString(m.types, m.actType); m.tAct = tHash(m.act); }
    G.MSG[g] = m;
  });
  if (!G.betDigest._games4) {
    var baseBet = G.betDigest, baseAct = G.actDigest;
    G.betDigest = function (game, dom, b) { var m = G.MSG[game]; return m && m.types ? digest712(dom, hashStruct(m.types, m.betType, b)) : baseBet(game, dom, b); };
    G.actDigest = function (game, dom, a) { var m = G.MSG[game]; return m && m.types ? digest712(dom, hashStruct(m.types, m.actType, a)) : baseAct(game, dom, a); };
    G.betDigest._games4 = true;
  }
  G.KINDS.mines = { pick: 1, cashout: 2 };

  function capCut(rulePayout6, held6, payCap6) {
    var held = BigInt(held6), rp = BigInt(rulePayout6), prof = rp > held ? rp - held : 0n;
    if (payCap6 == null) return { payout: rp, rulePayout: rp, shortfall: 0n, ruleProfit: prof, paidProfit: prof, cut: false };
    var cap = BigInt(payCap6), cut = prof > cap, pay = cut ? held + cap : rp;
    return { payout: pay, rulePayout: rp, shortfall: rp - pay, ruleProfit: prof, paidProfit: pay > held ? pay - held : 0n, cut: cut };
  }
  var FULL_X100 = { craps: 850 };
  function limitNow(st) { return st.cap == null ? st.room : st.room == null ? st.cap : st.cap < st.room ? st.cap : st.room; }
  function twoFigures(v6) { var v = BigInt(v6), unit = 1n; while (v / unit >= 100n) unit *= 10n; return v - v % unit; }
  function payCapNow(game, setting6, room6) {
    var cap = BigInt(setting6), room = BigInt(room6);
    if (game === 'roulette' || game === 'baccarat') return cap < room ? cap : room;
    var t = twoFigures(room);
    return cap < t ? cap : t;
  }
  function layoutMax(stake6, profit6, limit6, maxBet6) {
    var s = BigInt(stake6), p = BigInt(profit6), top = BigInt(maxBet6), m = p === 0n ? top : s * BigInt(limit6) / p;
    return m > top ? top : m;
  }
  function stakeUnder(lim6, x100) { return lim6 == null || !(x100 > 100) ? null : (BigInt(lim6) * 100n + 99n) / BigInt(Math.round(x100) - 100); }
  function limitFor(most6, st, stake6) {
    var m = BigInt(most6), lim = limitNow(st);
    if (m < 0n) m = 0n;
    if (lim == null || m <= lim) return { ok: true, limit: lim, reserve: m, cut: false };
    if (st.fullX100 != null) {
      var by = stakeUnder(lim, st.fullX100);
      return stake6 != null && by != null && BigInt(stake6) <= by ? { ok: true, limit: lim, reserve: lim, cut: true } : { ok: false, limit: lim, reserve: 0n, cut: false };
    }
    return { ok: false, limit: lim, reserve: 0n, cut: false };
  }
  var NEVER = (1n << 256n) - 1n;
  function limitBy(o) {
    var cap = BigInt(o.payCap), room = BigInt(o.room), limit = cap < room ? cap : room, m = BigInt(o.most);
    if (m <= limit) return { ok: true, why: null, limit: limit, reserve: m };
    if (limit < BigInt(o.needs)) return { ok: false, why: 'room', limit: limit, reserve: 0n };
    if (limit < BigInt(o.signed)) return { ok: false, why: 'cap', limit: limit, reserve: 0n };
    return { ok: true, why: null, limit: limit, reserve: limit };
  }
  function needsOf(stake6, fullX100) { var s = BigInt(stake6); return s * BigInt(Math.round(fullX100)) / 100n - s; }
  function reserveOf(maxProfit6, payCap6) { var p = BigInt(maxProfit6); if (p < 0n) p = 0n; return payCap6 != null && BigInt(payCap6) < p ? BigInt(payCap6) : p; }
  function fits(stake6, maxProfit6, st) {
    if (st.maxBet != null && BigInt(stake6) > st.maxBet) return false;
    return limitFor(maxProfit6, st, stake6).ok;
  }
  function noneUnder(s, min6) { return s != null && min6 != null && s < BigInt(min6) ? 0n : s; }
  function maxStakeBy(st, topX100, fullX100) {
    var lim = limitNow(st), a = stakeUnder(lim, topX100), b = stakeUnder(lim, fullX100), by = a == null ? b : b == null ? a : a > b ? a : b;
    if (lim != null && by == null) return st.maxBet;
    return noneUnder(by == null ? st.maxBet : st.maxBet != null && st.maxBet < by ? st.maxBet : by, st.minBet);
  }

  var RL = (function () {
    var RED = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36], isRed = {}, n, r, k, c, d;
    var DZ = 37, POCKETS = 38;
    RED.forEach(function (x) { isRed[x] = true; });
    var WHEEL = [0, 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13, 1, DZ, 27, 10, 25, 29, 12, 8, 19, 31, 18, 6, 21, 33, 16, 4, 23, 35, 14, 2];
    var NAME = [null, 'straight', 'split', 'street', 'corner', 'six line', 'column', 'dozen', 'red / black', 'even / odd', 'low / high', 'top line'];
    var PAYS = [null, 35, 17, 11, 8, 5, 2, 2, 1, 1, 1, 6];
    var SPOTS = [null, [], [], [], [], [], [], [], [], [], [], []];
    function row3(r) { return [3 * r + 1, 3 * r + 2, 3 * r + 3]; }
    function up(a) { return a.slice().sort(function (x, y) { return x - y; }); }
    for (n = 0; n <= DZ; n++) SPOTS[1].push([n]);
    [[0, DZ], [0, 1], [0, 2], [DZ, 2], [DZ, 3]].forEach(function (s) { SPOTS[2].push(up(s)); });
    for (r = 0; r < 12; r++) SPOTS[2].push([3 * r + 1, 3 * r + 2], [3 * r + 2, 3 * r + 3]);
    for (k = 1; k <= 33; k++) SPOTS[2].push([k, k + 3]);
    [[0, 1, 2], [0, DZ, 2], [DZ, 2, 3]].forEach(function (s) { SPOTS[3].push(up(s)); });
    for (r = 0; r < 12; r++) SPOTS[3].push(row3(r));
    for (k = 1; k <= 32; k++) if (k % 3 !== 0) SPOTS[4].push([k, k + 1, k + 3, k + 4]);
    for (r = 0; r < 11; r++) SPOTS[5].push(row3(r).concat(row3(r + 1)));
    for (c = 0; c < 3; c++) { var col = []; for (n = c + 1; n <= 36; n += 3) col.push(n); SPOTS[6].push(col); }
    for (d = 0; d < 3; d++) { var dz = []; for (n = 12 * d + 1; n <= 12 * d + 12; n++) dz.push(n); SPOTS[7].push(dz); }
    var reds = [], blacks = [], evens = [], odds = [], lows = [], highs = [];
    for (n = 1; n <= 36; n++) { (isRed[n] ? reds : blacks).push(n); (n % 2 ? odds : evens).push(n); (n <= 18 ? lows : highs).push(n); }
    SPOTS[8].push(reds, blacks); SPOTS[9].push(evens, odds); SPOTS[10].push(lows, highs);
    SPOTS[11].push(up([0, DZ, 1, 2, 3]));
    var INDEX = SPOTS.map(function (list) { var m = {}; (list || []).forEach(function (nums, i) { m[nums.join(',')] = i; }); return m; });
    var MASK = SPOTS.map(function (list) { return (list || []).map(function (nums) { return nums.reduce(function (a, x) { return a + Math.pow(2, x); }, 0); }); });
    var HAS = SPOTS.map(function (list) { return (list || []).map(function (nums) { var h = {}; nums.forEach(function (x) { h[x] = true; }); return h; }); });
    return { RED: RED, isRed: isRed, DZ: DZ, POCKETS: POCKETS, WHEEL: WHEEL, NAME: NAME, PAYS: PAYS, KINDS: 11, SPOTS: SPOTS, INDEX: INDEX, MASK: MASK, HAS: HAS, MAX_CHIPS: 20 };
  })();
  function rlIsZero(n) { return n === 0 || n === RL.DZ; }
  function rlColor(n) { return rlIsZero(n) ? 'green' : RL.isRed[n] ? 'red' : 'black'; }
  function rlLabel(n) { return n === RL.DZ ? '00' : String(n); }
  function rlNumbers(kind, spot) { var s = RL.SPOTS[kind]; return s && s[spot] ? s[spot] : null; }
  function rlMask(kind, spot) { var s = RL.MASK[kind]; return s && s[spot] != null ? s[spot] : null; }
  function rlSpot(kind, nums) { var k = nums.slice().sort(function (a, b) { return a - b; }).join(','), i = RL.INDEX[kind] ? RL.INDEX[kind][k] : undefined; return i == null ? -1 : i; }
  function rlCovers(kind, spot, n) { var h = RL.HAS[kind]; return !!(h && h[spot] && h[spot][n]); }
  function rlNumberOf(h) { return Number(BigInt(h) % 38n); }
  function rlNumber(serverSeed, playerSeed) { return rlNumberOf(drawHash(serverSeed, playerSeed, 0)); }
  function rlStake(chips) { return chips.reduce(function (a, c) { return a + BigInt(c.stake); }, 0n); }
  function rlReturns(chips, n) {
    var pay = 0n;
    chips.forEach(function (c) { if (rlCovers(c.kind, c.spot, n)) pay += BigInt(c.stake) * BigInt(1 + RL.PAYS[c.kind]); });
    return pay;
  }
  function rlWins(chips, n) {
    var out = [];
    chips.forEach(function (c, i) { if (rlCovers(c.kind, c.spot, n)) out.push({ chip: i, kind: c.kind, spot: c.spot, stake: BigInt(c.stake), returns: BigInt(c.stake) * BigInt(1 + RL.PAYS[c.kind]) }); });
    return out;
  }
  function rlProfits(chips) {
    var st = rlStake(chips), per = [], best = 0n, at = [], n;
    for (n = 0; n < RL.POCKETS; n++) { var p = rlReturns(chips, n) - st; per.push(p); if (p > best) { best = p; at = [n]; } else if (p === best && p > 0n) at.push(n); }
    return { stake: st, per: per, max: best, at: at };
  }
  function rlCheck(chips, minChip6) {
    if (!Array.isArray(chips) || !chips.length) return 'stake under the minimum';
    if (chips.length > RL.MAX_CHIPS) return 'too many chips';
    for (var i = 0; i < chips.length; i++) {
      if (!rlNumbers(Number(chips[i].kind), Number(chips[i].spot))) return 'no such bet';
      if (B(chips[i].stake) < BigInt(minChip6 == null ? 100000 : minChip6)) return 'chip under the minimum';
    }
    return '';
  }
  function rlSpin(serverSeed, playerSeed, chips, payCap6) {
    var n = rlNumber(serverSeed, playerSeed), st = rlStake(chips), rp = rlReturns(chips, n), c = capCut(rp, st, payCap6);
    return { number: n, color: rlColor(n), stake: st, wins: rlWins(chips, n), rulePayout: rp, payout: c.payout, cut: c };
  }
  function rlMaxChip(kind, st) {
    var most = st.maxBet, pays = BigInt(RL.PAYS[kind]), lim = limitNow(st);
    if (lim != null) { var by = lim / pays; most = most == null || by < most ? by : most; }
    return noneUnder(most, st.minBet);
  }
  function rlRoomFor(chips, kind, spot, st) {
    var pr = rlProfits(chips), pays = BigInt(RL.PAYS[kind]), most = st.maxBet != null ? st.maxBet - pr.stake : null, n, top = null, lim = limitNow(st);
    if (lim != null) {
      for (n = 0; n < RL.POCKETS; n++) if (rlCovers(kind, spot, n) && (top == null || pr.per[n] > top)) top = pr.per[n];
      var by = (lim - (top == null ? 0n : top)) / pays;
      most = most == null || by < most ? by : most;
    }
    return most == null ? null : most < 0n ? 0n : most;
  }

  function bcPoints(c) { var r = c % 13; return r <= 8 ? r + 1 : 0; }
  function bcTotal(cards) { return cards.reduce(function (a, c) { return a + bcPoints(c); }, 0) % 10; }
  function bcBankerDraws(bt, v) {
    if (bt <= 2) return true;
    if (bt === 3) return v !== 8;
    if (bt === 4) return v >= 2 && v <= 7;
    if (bt === 5) return v >= 4 && v <= 7;
    if (bt === 6) return v === 6 || v === 7;
    return false;
  }
  function bcRound(draw) {
    var P = [draw(0), draw(2)], Bk = [draw(1), draw(3)], k = 4, steps = [], pt = bcTotal(P), bt = bcTotal(Bk), nat = pt >= 8 || bt >= 8, v = null;
    if (nat) steps.push({ who: pt >= 8 && bt >= 8 ? 'both' : pt >= 8 ? 'player' : 'banker', total: pt >= 8 && bt >= 8 ? Math.max(pt, bt) : pt >= 8 ? pt : bt, natural: true, draws: false });
    else {
      if (pt <= 5) { var c3 = draw(k++); P.push(c3); v = bcPoints(c3); steps.push({ who: 'player', total: pt, draws: true }); }
      else steps.push({ who: 'player', total: pt, draws: false });
      var bd = v == null ? bt <= 5 : bcBankerDraws(bt, v);
      if (bd) Bk.push(draw(k++));
      steps.push({ who: 'banker', total: bt, draws: bd, third: v });
    }
    var pf = bcTotal(P), bf = bcTotal(Bk);
    return { player: P, banker: Bk, playerTotal: pf, bankerTotal: bf, natural: nat, winner: pf > bf ? 'player' : bf > pf ? 'banker' : 'tie', steps: steps, draws: k };
  }
  function bcDeal(serverSeed, playerSeed) { var d = drawer(serverSeed, playerSeed); return bcRound(function (i) { return G.cardFromHash(d(i)); }); }
  function bcPayout(bets, winner) {
    var p = B(bets.playerBet), b = B(bets.bankerBet), t = B(bets.tieBet);
    if (winner === 'player') return 2n * p;
    if (winner === 'banker') return b + b * 95n / 100n;
    return p + b + 9n * t;
  }
  function bcStake(bets) { return B(bets.playerBet) + B(bets.bankerBet) + B(bets.tieBet); }
  function bcProfits(bets) {
    var s = bcStake(bets), o = { stake: s, max: 0n, at: [] };
    ['player', 'banker', 'tie'].forEach(function (w) { var x = bcPayout(bets, w) - s; o[w] = x; if (x > o.max) { o.max = x; o.at = [w]; } else if (x === o.max && x > 0n) o.at.push(w); });
    return o;
  }
  function bcCheck(bets, min6) {
    var m = BigInt(min6 == null ? 100000 : min6), any = false, bad = false;
    ['playerBet', 'bankerBet', 'tieBet'].forEach(function (k) { var v = B(bets[k]); if (v < 0n || (v > 0n && v < m)) bad = true; if (v > 0n) any = true; });
    return bad ? 'chip under the minimum' : any ? '' : 'stake under the minimum';
  }
  function bcGame(serverSeed, playerSeed, bets, payCap6) {
    var r = bcDeal(serverSeed, playerSeed), s = bcStake(bets), rp = bcPayout(bets, r.winner), c = capCut(rp, s, payCap6);
    r.stake = s; r.rulePayout = rp; r.payout = c.payout; r.cut = c;
    return r;
  }
  function bcMaxStake(side, st) {
    var most = st.maxBet, lim = limitNow(st);
    if (lim != null) {
      var by = side === 'tie' ? lim / 8n : side === 'banker' ? (lim * 100n + 99n) / 95n : lim;
      most = most == null || by < most ? by : most;
    }
    return noneUnder(most, st.minBet);
  }
  var BC_ODDS = null;
  function bcOdds() {
    if (BC_ODDS) return BC_ODDS;
    var W = [4, 1, 1, 1, 1, 1, 1, 1, 1, 1], T = 13 * 13 * 13 * 13 * 13 * 13, cnt = { player: 0, banker: 0, tie: 0 }, a, b, c, d, e, f;
    function end(pt, bt, w) { cnt[pt > bt ? 'player' : bt > pt ? 'banker' : 'tie'] += w; }
    for (a = 0; a < 10; a++) for (b = 0; b < 10; b++) for (c = 0; c < 10; c++) for (d = 0; d < 10; d++) {
      var w4 = W[a] * W[b] * W[c] * W[d], pt = (a + c) % 10, bt = (b + d) % 10;
      if (pt >= 8 || bt >= 8) { end(pt, bt, w4 * 169); continue; }
      if (pt <= 5) {
        for (e = 0; e < 10; e++) {
          var p2 = (pt + e) % 10;
          if (bcBankerDraws(bt, e)) for (f = 0; f < 10; f++) end(p2, (bt + f) % 10, w4 * W[e] * W[f]);
          else end(p2, bt, w4 * W[e] * 13);
        }
      } else if (bt <= 5) for (f = 0; f < 10; f++) end(pt, (bt + f) % 10, w4 * W[f] * 13);
      else end(pt, bt, w4 * 169);
    }
    BC_ODDS = { parts: T, player: cnt.player, banker: cnt.banker, tie: cnt.tie,
      edge: { player: (cnt.banker - cnt.player) / T, banker: (cnt.player - 0.95 * cnt.banker) / T, tie: (cnt.player + cnt.banker - 8 * cnt.tie) / T } };
    return BC_ODDS;
  }

  function slStops(serverSeed, playerSeed, M) { var d = drawer(serverSeed, playerSeed); return M.strips.map(function (strip, r) { return Number(d(r) % BigInt(strip.length)); }); }
  function slWindow(M, stops) {
    var out = [], k, r;
    for (k = 0; k < M.rows; k++) { var row = []; for (r = 0; r < M.reels; r++) row.push(M.strips[r][(stops[r] + k) % M.strips[r].length]); out.push(row); }
    return out;
  }
  function slPay(M, sym, run) { var p = M.pays[sym]; return p && run >= 1 ? Number(p[run - 1]) || 0 : 0; }
  function slLineOf(M, syms) {
    var wild = M.wild, scatter = M.scatter, n = syms.length, i = 0, sym, run;
    while (i < n && wild != null && syms[i] === wild) i++;
    if (i === n) { sym = M.top; run = n; }
    else {
      sym = syms[i];
      if (scatter != null && sym === scatter) return { symbol: sym, count: 0, payX100: 0 };
      run = i + 1;
      while (run < n && (syms[run] === sym || (wild != null && syms[run] === wild))) run++;
    }
    return { symbol: sym, count: run, payX100: slPay(M, sym, run) };
  }
  function slLines(M, win) {
    var out = [];
    M.lines.forEach(function (line, li) {
      var r = slLineOf(M, line.map(function (row, reel) { return win[row][reel]; }));
      if (r.payX100 > 0) out.push({ line: li, symbol: r.symbol, count: r.count, payX100: r.payX100 });
    });
    return out;
  }
  function slScatter(M, win) {
    if (M.scatter == null) return { count: 0, x100: 0 };
    var n = 0;
    win.forEach(function (row) { row.forEach(function (s) { if (s === M.scatter) n++; }); });
    return { count: n, x100: M.scatterPays && M.scatterPays[n] ? Number(M.scatterPays[n]) : 0 };
  }
  function slPayout(stake6, M, lines, scatterX100) {
    var L = BigInt(M.lines.length), sum = lines.reduce(function (a, l) { return a + BigInt(l.payX100); }, 0n) + L * BigInt(scatterX100 || 0);
    return BigInt(stake6) * sum / (100n * L);
  }
  function slMultX100(M, lines, scatterX100) { var L = M.lines.length, sum = lines.reduce(function (a, l) { return a + l.payX100; }, 0) + L * (scatterX100 || 0); return Math.floor(sum / L); }
  function slMaxMultX100(M) {
    if (M.maxMultX100 != null) return Number(M.maxMultX100);
    var top = 0, sc = 0;
    M.pays.forEach(function (p) { (p || []).forEach(function (v) { if (Number(v) > top) top = Number(v); }); });
    (M.scatterPays || []).forEach(function (v) { if (Number(v) > sc) sc = Number(v); });
    return top + sc;
  }
  function slMaxProfit(stake6, M) { var s = BigInt(stake6), p = s * BigInt(slMaxMultX100(M)) / 100n - s; return p > 0n ? p : 0n; }
  function slPull(serverSeed, playerSeed, M, stake6, payCap6) {
    var stops = slStops(serverSeed, playerSeed, M), win = slWindow(M, stops), lines = slLines(M, win), sc = slScatter(M, win);
    var rp = slPayout(stake6, M, lines, sc.x100), c = capCut(rp, stake6, payCap6);
    return { stops: stops, window: win, lines: lines, scatters: sc.count, scatterX100: sc.x100, multX100: slMultX100(M, lines, sc.x100), rulePayout: rp, payout: c.payout, cut: c };
  }
  function slMaxStake(M, st) { return maxStakeBy(st, slMaxMultX100(M), M.fullPayX100 != null ? M.fullPayX100 : 225); }
  function slReturn(M) {
    var R = M.reels, nSym = M.pays.length, freq = M.strips.map(function (strip) { var f = []; for (var s = 0; s < nSym; s++) f.push(0); strip.forEach(function (s) { f[s] += 1 / strip.length; }); return f; });
    var line = 0, syms = [];
    (function walk(r, p) {
      if (p === 0) return;
      if (r === R) { line += p * slLineOf(M, syms).payX100; return; }
      for (var s = 0; s < nSym; s++) { syms[r] = s; walk(r + 1, p * freq[r][s]); }
      syms.length = r;
    })(0, 1);
    var sc = 0;
    if (M.scatter != null && M.scatterPays) {
      var dist = [1];
      M.strips.forEach(function (strip) {
        var per = [], L = strip.length, s, k, n, next = [];
        for (s = 0; s <= M.rows; s++) per.push(0);
        for (s = 0; s < L; s++) { n = 0; for (k = 0; k < M.rows; k++) if (strip[(s + k) % L] === M.scatter) n++; per[n] += 1 / L; }
        dist.forEach(function (p, a) { per.forEach(function (q, b) { next[a + b] = (next[a + b] || 0) + p * q; }); });
        dist = next;
      });
      dist.forEach(function (p, n) { sc += p * (Number(M.scatterPays[n]) || 0); });
    }
    return (line + sc) / 100;
  }

  var MACHINES = [
    { id: 0, name: "classic", reels: 3, rows: 1, lines: [[0,0,0]],
      strips: [[1,1,2,1,1,4,1,1,3,1,1,2,1,1,5,1,1,4,1,1,0,1,1,2,1,1,3,1,1,5,1,6],
        [1,1,0,1,3,1,1,2,1,4,1,1,0,1,3,1,1,6,1,2,1,1,0,1,3,1,1,4,1,2,1,5],
        [1,2,1,3,1,0,1,2,1,4,1,2,1,3,1,0,1,2,1,4,1,3,1,2,1,0,1,2,1,5,1,6]],
      pays: [[0,0,0],[100,150,200],[0,0,200],[0,0,500],[0,0,1000],[0,0,2500],[0,0,5000]],
      wild: null, scatter: null, top: 6, scatterPays: [], maxMultX100: 5000, largestMultX100: 5000, fullPayX100: 225, returnE6: 960021, hitE6: 658782 },
    { id: 1, name: "ten lines", reels: 5, rows: 3, lines: [[1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2],[1,0,0,0,1],[1,2,2,2,1],[0,0,1,2,2],[2,2,1,0,0],[1,0,1,2,1]],
      strips: [[0,4,1,3,0,2,6,1,5,0,3,2,1,4,0,3,8,1,2,0,5,3,1,2],
        [7,7,0,4,1,7,7,8,2,5,7,7,3,0,6,7,7,1,2,3,7,7,0,4,1,5],
        [0,2,1,4,0,3,2,6,1,0,3,5,2,8,0,1,3,4,2,0,1,5,3,7],
        [0,4,1,3,0,2,6,1,5,0,3,2,1,4,0,3,8,1,2,0,5,3,1,2],
        [0,4,1,3,0,2,6,1,5,0,3,2,1,4,0,3,8,1,2,0,5,3,1,2]],
      pays: [[0,200,225,250,350],[0,200,225,250,350],[0,200,225,250,350],[0,200,225,250,350],[0,200,275,400,2500],[0,200,275,400,5000],[0,200,275,400,100000],[0,0,0,0,0],[0,0,0,0,0]],
      wild: 7, scatter: 8, top: 6, scatterPays: [0,0,0,0,500,5000], maxMultX100: 105000, largestMultX100: 10197, fullPayX100: 225, returnE6: 960795, hitE6: 953694 },
    { id: 2, name: "high swing", reels: 5, rows: 3, lines: [[1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2]],
      strips: [[1,3,0,1,2,0,1,8,3,1,0,2,0,1,4,6,1,0,2,1,0,3,1,0,2,3,1,0,5,1,0,2,1,0,3,1,2,0,4],
        [1,0,4,1,2,5,1,0,8,1,0,3,1,2,7,1,0,4,1,0,2,1,3,6,1,0,7,1,0,2,3],
        [1,0,2,1,6,3,1,0,2,1,3,5,1,0,7,3,1,0,2,1,8,3,1,0,2,1,3,4,1,0,7,3],
        [1,3,0,1,2,4,1,0,6,3,1,0,2,1,0,7,1,3,5,0,1,2,8,1,0,3,1,0,2,7],
        [1,2,5,1,0,3,1,2,6,1,5,8,1,2,3,1,0,5,1,2,3,4]],
      pays: [[0,0,500,2000,4000],[0,0,500,2000,4000],[0,0,500,2000,4000],[0,0,500,2000,4000],[0,0,1000,5000,50000],[0,0,1500,6000,125000],[0,250,2500,50000,500000],[0,0,0,0,0],[0,0,0,0,0]],
      wild: 7, scatter: 8, top: 6, scatterPays: [0,0,0,200,5000,50000], maxMultX100: 550000, largestMultX100: 100800, fullPayX100: 1350, returnE6: 960253, hitE6: 340720 }
  ];
  function setMachines(list) {
    if (!Array.isArray(list) || !list.length) return false;
    var was = JSON.stringify(MACHINES), next = list.map(readMachine), core = function (m) { return JSON.stringify([m.reels, m.rows, m.lines, m.strips, m.pays, m.wild, m.scatter, m.top, m.scatterPays]); };
    if (next.some(function (m) { return !m; })) return false;
    next.forEach(function (m) { var old = machine(m.id); if (m.largestMultX100 == null && old && old.largestMultX100 != null && core(old) === core(m)) m.largestMultX100 = old.largestMultX100; });
    MACHINES.length = 0; next.forEach(function (m) { MACHINES.push(m); });
    return JSON.stringify(MACHINES) !== was;
  }
  function machine(id) { for (var i = 0; i < MACHINES.length; i++) if (MACHINES[i].id === Number(id)) return MACHINES[i]; return null; }

  function choose(n, k) { if (k < 0 || k > n) return 0n; var r = 1n, i; for (i = 1; i <= k; i++) r = r * BigInt(n - k + i) / BigInt(i); return r; }
  function mnMines(serverSeed, playerSeed, m) {
    var d = drawer(serverSeed, playerSeed), t = [], p, j, x;
    for (p = 0; p < 25; p++) t.push(p);
    for (p = 0; p < m; p++) { j = p + Number(d(p) % BigInt(25 - p)); x = t[p]; t[p] = t[j]; t[j] = x; }
    return t.slice(0, m);
  }
  function mnFrac(m, k) { return { num: 99n * choose(25, k), den: 100n * choose(25 - m, k) }; }
  function mnX100(m, k) { if (k <= 0) return 100; var f = mnFrac(m, k); return f.den === 0n ? 0 : Number(f.num * 100n / f.den); }
  function mnPay(stake6, m, k) { if (k <= 0) return BigInt(stake6); var f = mnFrac(m, k); return BigInt(stake6) * f.num / f.den; }
  function mnMaxProfit(stake6, m) { var s = BigInt(stake6), p = s * 99n * choose(25, m) / 100n - s; return p > 0n ? p : 0n; }
  function mnSafeChance(m, k) { return (25 - m - k) / (25 - k); }
  var MN_MIN = 1000000n;
  function mnFirstProfit(stake6, m) { return mnPay(stake6, m, 1) - BigInt(stake6); }
  function mnStakeForFirst(limit6, m) { var d = 4n * BigInt(25 - m); return (d * (BigInt(limit6) + 1n) - 1n) / (99n - d); }
  function mnStops(stake6, m, k, payCap6) { return payCap6 != null && k >= 1 && k < 25 - m && mnPay(stake6, m, k + 1) - BigInt(stake6) > BigInt(payCap6); }
  function mnNextEnds(stake6, m, k, payCap6) { if (k + 1 >= 25 - m) return true; return payCap6 != null && mnPay(stake6, m, k + 2) - BigInt(stake6) > BigInt(payCap6); }
  function mnReach(stake6, m, payCap6) {
    var s = BigInt(stake6), k = 0;
    if (payCap6 == null) k = 25 - m; else while (k < 25 - m && mnPay(s, m, k + 1) - s <= BigInt(payCap6)) k++;
    return { picks: k, cashout: k > 0 ? mnPay(s, m, k) : s, x100: mnX100(m, k), cleared: k === 25 - m };
  }
  function mnReplay(serverSeed, playerSeed, stake6, m, acts, payCap6) {
    var mines = mnMines(serverSeed, playerSeed, m), isMine = {}, picks = [], hit = null, out = '', i;
    mines.forEach(function (t) { isMine[t] = true; });
    for (i = 0; i < (acts || []).length && !out; i++) {
      var a = acts[i], kind = typeof a === 'number' ? 1 : Number(a.kind), tile = typeof a === 'number' ? a : Number(a.tile);
      if (kind === 2) { out = 'cashout'; break; }
      picks.push(tile);
      if (isMine[tile]) { hit = tile; out = 'mine'; }
      else if (picks.length === 25 - m) out = 'cleared';
      else if (mnStops(stake6, m, picks.length, payCap6)) out = 'limit';
    }
    if (!out) out = 'left';
    var safe = hit == null ? picks.length : picks.length - 1, rp = out === 'mine' ? 0n : mnPay(stake6, m, safe), c = capCut(rp, stake6, payCap6);
    return { mines: mines, picks: picks, mineTile: hit, safe: safe, outcome: out, rulePayout: rp, payout: c.payout, cut: c, x100: out === 'mine' ? 0 : mnX100(m, safe) };
  }
  function mnMaxStake(m, st) {
    var lim = limitNow(st), by = lim == null ? null : mnStakeForFirst(lim, m), s = by == null ? st.maxBet : st.maxBet != null && st.maxBet < by ? st.maxBet : by;
    return s != null && s < MN_MIN ? 0n : s;
  }

  function crDice(h) { var x = Number(BigInt(h) % 36n); return [Math.floor(x / 6) + 1, (x % 6) + 1]; }
  function crRoll(serverSeed, playerSeed, r) { return crDice(drawHash(serverSeed, playerSeed, r)); }
  var CR = {
    PASS: 1, DONT: 2, ODDS: 3, LAY: 4, COME: 5, DCOME: 6, COME_ODDS: 7, DCOME_ODDS: 8, PLACE: 9, FIELD: 10,
    NAME: [null, 'pass', 'don\'t pass', 'pass odds', 'don\'t pass odds', 'come', 'don\'t come', 'come odds', 'don\'t come odds', 'place', 'field'],
    POINTS: [4, 5, 6, 8, 9, 10],
    TRUE: { 4: [2, 1], 10: [2, 1], 5: [3, 2], 9: [3, 2], 6: [6, 5], 8: [6, 5] },
    LAID: { 4: [1, 2], 10: [1, 2], 5: [2, 3], 9: [2, 3], 6: [5, 6], 8: [5, 6] },
    PLACED: { 4: [9, 5], 10: [9, 5], 5: [7, 5], 9: [7, 5], 6: [7, 6], 8: [7, 6] },
    ODDS_X: { 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3 }, LAY_X: 6,
    MIN_WAGER: 1000000n, MAX_PER_ROLL: 8, MAX_WAGERS: 64, MAX_ROLLS: 60
  };
  function frac(a, f) { return BigInt(a) * BigInt(f[0]) / BigInt(f[1]); }
  function isPoint(n) { return n === 4 || n === 5 || n === 6 || n === 8 || n === 9 || n === 10; }
  function CrapsGame(stake6, opts) {
    opts = opts || {};
    this.stake = BigInt(stake6); this.free = this.stake; this.won = 0n;
    this.point = 0; this.phase = 'comeout'; this.rolls = 0; this.wagers = 0; this.outcome = ''; this.log = [];
    this.pass = 0n; this.dont = 0n; this.passOdds = 0n; this.dontOdds = 0n; this.field = 0n;
    this.place = {}; this.come = { 0: 0n }; this.dcome = { 0: 0n }; this.comeOdds = {}; this.dcomeOdds = {};
    var self = this;
    CR.POINTS.forEach(function (n) { self.place[n] = 0n; self.come[n] = 0n; self.dcome[n] = 0n; self.comeOdds[n] = 0n; self.dcomeOdds[n] = 0n; });
    this.oddsX = opts.odds || CR.ODDS_X; this.layX = opts.layMax || CR.LAY_X;
    this.minWager = opts.minWager != null ? BigInt(opts.minWager) : CR.MIN_WAGER;
    this.maxPerRoll = opts.maxWagersPerRoll || CR.MAX_PER_ROLL; this.maxWagers = opts.maxWagers || CR.MAX_WAGERS; this.maxRolls = opts.maxRolls || CR.MAX_ROLLS;
  }
  CrapsGame.prototype.room = function (kind, number) {
    var on = this.phase === 'point', n = Number(number) || 0, front, now, x;
    if (this.phase !== 'comeout' && this.phase !== 'point') return { most: 0n, why: 'over' };
    if (kind !== CR.COME_ODDS && kind !== CR.DCOME_ODDS && kind !== CR.PLACE && n !== 0) return { most: 0n, why: 'number' };
    if (kind === CR.PASS || kind === CR.DONT) return on ? { most: 0n, why: 'comeout' } : { most: null, why: '' };
    if (kind === CR.FIELD) return { most: null, why: '' };
    if (!on) return { most: 0n, why: kind >= 3 && kind <= 9 ? 'point' : 'kind' };
    if (kind === CR.COME || kind === CR.DCOME) return { most: null, why: '' };
    if (kind === CR.PLACE) return isPoint(n) ? { most: null, why: '' } : { most: 0n, why: 'number' };
    if (kind === CR.ODDS) { front = this.pass; now = this.passOdds; x = BigInt(this.oddsX[this.point]); if (!(front > 0n)) return { most: 0n, why: 'nopass' }; }
    else if (kind === CR.LAY) { front = this.dont; now = this.dontOdds; x = BigInt(this.layX); if (!(front > 0n)) return { most: 0n, why: 'nodont' }; }
    else if (kind === CR.COME_ODDS) { if (!isPoint(n)) return { most: 0n, why: 'number' }; front = this.come[n]; now = this.comeOdds[n]; x = BigInt(this.oddsX[n]); if (!(front > 0n)) return { most: 0n, why: 'nocome' }; }
    else if (kind === CR.DCOME_ODDS) { if (!isPoint(n)) return { most: 0n, why: 'number' }; front = this.dcome[n]; now = this.dcomeOdds[n]; x = BigInt(this.layX); if (!(front > 0n)) return { most: 0n, why: 'nodcome' }; }
    else return { most: 0n, why: 'kind' };
    var most = front * x - now;
    return most > 0n ? { most: most, why: '' } : { most: 0n, why: 'full' };
  };
  CrapsGame.prototype.check = function (w, inRoll) {
    var a = B(w.amount), r = this.room(Number(w.kind), Number(w.number));
    if (r.why) return 'not allowed now';
    if ((inRoll || 0) >= this.maxPerRoll || this.wagers >= this.maxWagers) return 'too many wagers';
    if (a < this.minWager) return 'stake under the minimum';
    if (r.most != null && a > r.most) return 'not allowed now';
    if (a > this.free) return 'over your table money';
    return '';
  };
  CrapsGame.prototype.put = function (w) {
    var k = Number(w.kind), n = Number(w.number) || 0, a = BigInt(w.amount);
    this.free -= a; this.wagers++;
    if (k === CR.PASS) this.pass += a; else if (k === CR.DONT) this.dont += a;
    else if (k === CR.ODDS) this.passOdds += a; else if (k === CR.LAY) this.dontOdds += a;
    else if (k === CR.COME) this.come[0] += a; else if (k === CR.DCOME) this.dcome[0] += a;
    else if (k === CR.COME_ODDS) this.comeOdds[n] += a; else if (k === CR.DCOME_ODDS) this.dcomeOdds[n] += a;
    else if (k === CR.PLACE) this.place[n] += a; else if (k === CR.FIELD) this.field += a;
  };
  CrapsGame.prototype.table = function () {
    var out = [], self = this;
    function add(kind, number, amount) { if (amount > 0n) out.push({ kind: kind, number: number, amount: amount }); }
    add(CR.PASS, 0, this.pass); add(CR.ODDS, 0, this.passOdds); add(CR.DONT, 0, this.dont); add(CR.LAY, 0, this.dontOdds);
    CR.POINTS.forEach(function (n) { add(CR.COME, n, self.come[n]); add(CR.COME_ODDS, n, self.comeOdds[n]); add(CR.DCOME, n, self.dcome[n]); add(CR.DCOME_ODDS, n, self.dcomeOdds[n]); add(CR.PLACE, n, self.place[n]); });
    add(CR.COME, 0, this.come[0]); add(CR.DCOME, 0, this.dcome[0]); add(CR.FIELD, 0, this.field);
    return out;
  };
  CrapsGame.prototype.standing = function () { return this.table().reduce(function (a, w) { return a + w.amount; }, 0n); };
  CrapsGame.prototype.can = function () {
    if ((this.phase !== 'comeout' && this.phase !== 'point') || this.free < this.minWager || this.wagers >= this.maxWagers) return [];
    if (this.phase === 'comeout') return [CR.PASS, CR.DONT, CR.FIELD];
    var self = this, out = [];
    if (this.pass > 0n && this.passOdds < BigInt(this.oddsX[this.point]) * this.pass) out.push(CR.ODDS);
    if (this.dont > 0n && this.dontOdds < BigInt(this.layX) * this.dont) out.push(CR.LAY);
    out.push(CR.COME, CR.DCOME);
    if (CR.POINTS.some(function (n) { return self.come[n] > 0n && self.comeOdds[n] < BigInt(self.oddsX[n]) * self.come[n]; })) out.push(CR.COME_ODDS);
    if (CR.POINTS.some(function (n) { return self.dcome[n] > 0n && self.dcomeOdds[n] < BigInt(self.layX) * self.dcome[n]; })) out.push(CR.DCOME_ODDS);
    out.push(CR.PLACE, CR.FIELD);
    return out;
  };
  CrapsGame.prototype.onNumbers = function () { var self = this; return CR.POINTS.some(function (n) { return self.come[n] > 0n || self.dcome[n] > 0n; }); };
  CrapsGame.prototype.roll = function (dice) {
    if (this.phase === 'over') throw new Error('the game is over');
    var s = dice[0] + dice[1], self = this, dec = [], finishing = this.phase === 'finish', lineDone = '', thrown = this.phase;
    this.rolls++;
    function win(kind, number, amount, winnings) { self.free += amount; self.won += winnings; dec.push({ kind: kind, number: number, amount: amount, outcome: 'win', won: winnings }); }
    function lose(kind, number, amount) { dec.push({ kind: kind, number: number, amount: amount, outcome: 'lose', won: 0n }); }
    function back(kind, number, amount, word) { self.free += amount; dec.push({ kind: kind, number: number, amount: amount, outcome: word || 'back', won: 0n }); }
    if (this.field > 0n) {
      if (s === 2) win(CR.FIELD, 0, this.field, 2n * this.field);
      else if (s === 12) win(CR.FIELD, 0, this.field, 3n * this.field);
      else if (s === 3 || s === 4 || s === 9 || s === 10 || s === 11) win(CR.FIELD, 0, this.field, this.field);
      else lose(CR.FIELD, 0, this.field);
      this.field = 0n;
    }
    CR.POINTS.forEach(function (n) {
      var a = self.place[n];
      if (!(a > 0n)) return;
      if (s === 7) { lose(CR.PLACE, n, a); self.place[n] = 0n; }
      else if (s === n) { var w = frac(a, CR.PLACED[n]); self.won += w; dec.push({ kind: CR.PLACE, number: n, amount: a, outcome: 'win', won: w }); }
    });
    CR.POINTS.forEach(function (n) {
      var c = self.come[n], co = self.comeOdds[n], d = self.dcome[n], dn = self.dcomeOdds[n];
      if (c > 0n) {
        if (s === n) { win(CR.COME, n, c, c); if (co > 0n) win(CR.COME_ODDS, n, co, frac(co, CR.TRUE[n])); self.come[n] = 0n; self.comeOdds[n] = 0n; }
        else if (s === 7) { lose(CR.COME, n, c); if (co > 0n) lose(CR.COME_ODDS, n, co); self.come[n] = 0n; self.comeOdds[n] = 0n; }
      }
      if (d > 0n) {
        if (s === 7) { win(CR.DCOME, n, d, d); if (dn > 0n) win(CR.DCOME_ODDS, n, dn, frac(dn, CR.LAID[n])); self.dcome[n] = 0n; self.dcomeOdds[n] = 0n; }
        else if (s === n) { lose(CR.DCOME, n, d); if (dn > 0n) lose(CR.DCOME_ODDS, n, dn); self.dcome[n] = 0n; self.dcomeOdds[n] = 0n; }
      }
    });
    var c0 = this.come[0], d0 = this.dcome[0];
    if (c0 > 0n) {
      this.come[0] = 0n;
      if (s === 7 || s === 11) win(CR.COME, 0, c0, c0);
      else if (s === 2 || s === 3 || s === 12) lose(CR.COME, 0, c0);
      else { this.come[s] += c0; dec.push({ kind: CR.COME, number: 0, amount: c0, outcome: 'moved', won: 0n, to: s }); }
    }
    if (d0 > 0n) {
      this.dcome[0] = 0n;
      if (s === 2 || s === 3) win(CR.DCOME, 0, d0, d0);
      else if (s === 12) back(CR.DCOME, 0, d0, 'push');
      else if (s === 7 || s === 11) lose(CR.DCOME, 0, d0);
      else { this.dcome[s] += d0; dec.push({ kind: CR.DCOME, number: 0, amount: d0, outcome: 'moved', won: 0n, to: s }); }
    }
    if (!finishing) {
      if (!this.point) {
        if (s === 7 || s === 11) { if (this.pass > 0n) win(CR.PASS, 0, this.pass, this.pass); if (this.dont > 0n) lose(CR.DONT, 0, this.dont); lineDone = 'natural'; }
        else if (s === 2 || s === 3) { if (this.pass > 0n) lose(CR.PASS, 0, this.pass); if (this.dont > 0n) win(CR.DONT, 0, this.dont, this.dont); lineDone = 'craps'; }
        else if (s === 12) { if (this.pass > 0n) lose(CR.PASS, 0, this.pass); if (this.dont > 0n) back(CR.DONT, 0, this.dont, 'push'); lineDone = 'craps'; }
        else { this.point = s; this.phase = 'point'; }
      } else if (s === this.point) {
        if (this.pass > 0n) win(CR.PASS, 0, this.pass, this.pass);
        if (this.passOdds > 0n) win(CR.ODDS, 0, this.passOdds, frac(this.passOdds, CR.TRUE[this.point]));
        if (this.dont > 0n) lose(CR.DONT, 0, this.dont);
        if (this.dontOdds > 0n) lose(CR.LAY, 0, this.dontOdds);
        lineDone = 'point made';
      } else if (s === 7) {
        if (this.pass > 0n) lose(CR.PASS, 0, this.pass);
        if (this.passOdds > 0n) lose(CR.ODDS, 0, this.passOdds);
        if (this.dont > 0n) win(CR.DONT, 0, this.dont, this.dont);
        if (this.dontOdds > 0n) win(CR.LAY, 0, this.dontOdds, frac(this.dontOdds, CR.LAID[this.point]));
        lineDone = 'seven out';
      }
      if (lineDone) {
        this.pass = this.dont = this.passOdds = this.dontOdds = 0n;
        CR.POINTS.forEach(function (n) { if (self.place[n] > 0n) { back(CR.PLACE, n, self.place[n]); self.place[n] = 0n; } });
        this.outcome = lineDone;
        this.point = 0;
        this.phase = lineDone === 'point made' && this.onNumbers() ? 'finish' : 'over';
      }
    } else if (!this.onNumbers()) this.phase = 'over';
    if (this.phase !== 'over' && this.rolls >= this.maxRolls) {
      this.table().forEach(function (w) { back(w.kind, w.number, w.amount); });
      this.pass = this.dont = this.passOdds = this.dontOdds = this.field = 0n; this.come[0] = this.dcome[0] = 0n;
      CR.POINTS.forEach(function (n) { self.place[n] = self.come[n] = self.dcome[n] = self.comeOdds[n] = self.dcomeOdds[n] = 0n; });
      if (!this.outcome) this.outcome = 'roll limit';
      this.point = 0;
      this.phase = 'over';
    }
    var r = { i: this.rolls - 1, dice: [dice[0], dice[1]], total: s, decided: dec, thrown: thrown, phase: this.phase, point: this.point || null, free: this.free, won: this.won, over: this.phase === 'over', outcome: this.outcome };
    this.log.push(r);
    return r;
  };
  CrapsGame.prototype.payout = function () { return this.free + this.won; };
  CrapsGame.prototype.nextRollBest = function () {
    var best = 0n, x, y, self = this;
    for (x = 1; x <= 6; x++) for (y = 1; y <= 6; y++) {
      var g = self.clone(), was = g.won, r = g.roll([x, y]);
      if (r.won - was > best) best = r.won - was;
    }
    return best;
  };
  CrapsGame.prototype.clone = function () {
    var g = new CrapsGame(this.stake, { odds: this.oddsX, layMax: this.layX, minWager: this.minWager, maxWagersPerRoll: this.maxPerRoll, maxWagers: this.maxWagers, maxRolls: this.maxRolls }), self = this;
    ['free', 'won', 'point', 'phase', 'rolls', 'wagers', 'outcome', 'pass', 'dont', 'passOdds', 'dontOdds', 'field'].forEach(function (k) { g[k] = self[k]; });
    ['place', 'come', 'dcome', 'comeOdds', 'dcomeOdds'].forEach(function (k) { Object.keys(self[k]).forEach(function (n) { g[k][n] = self[k][n]; }); });
    return g;
  };
  function crReplay(serverSeed, playerSeed, stake6, acts, payCap6, opts, left) {
    var g = new CrapsGame(stake6, opts), list = acts || [], i = 0, bad = '';
    function dice() { return crRoll(serverSeed, playerSeed, g.rolls); }
    while (g.phase !== 'over') {
      if (g.phase === 'finish') { g.roll(dice()); continue; }
      if (i >= list.length) { if (!left) break; g.roll(dice()); continue; }
      var ws = list[i++] || [], k;
      for (k = 0; k < ws.length && !bad; k++) { bad = g.check(ws[k], k); if (!bad) g.put(ws[k]); }
      if (bad) break;
      g.roll(dice());
    }
    var rp = g.payout() + (g.phase === 'over' ? 0n : g.standing()), c = capCut(rp, g.stake, payCap6);
    return { game: g, rolls: g.log, finished: g.phase === 'over', refused: bad, outcome: g.outcome, rulePayout: rp, payout: c.payout, cut: c };
  }
  function crMaxProfit(stake6, rolls) { return BigInt(stake6) * 3n * BigInt(rolls || CR.MAX_ROLLS); }
  function crMaxStake(st) { return maxStakeBy(st, 100 * (3 * CR.MAX_ROLLS + 1), st.fullX100 != null ? st.fullX100 : FULL_X100.craps); }

  function readCut2(c) { if (!c || typeof c !== 'object') return null; var o = { ruleProfit: big(c.ruleProfit), paidProfit: big(c.paidProfit), shortfall: big(c.shortfall) }; return o.shortfall != null && o.shortfall > 0n ? o : null; }
  function cutFrame(c) { return c && c.cut ? { ruleProfit: s6(c.ruleProfit), paidProfit: s6(c.paidProfit), shortfall: s6(c.shortfall) } : null; }
  function nums(a) { return Array.isArray(a) ? a.map(Number) : []; }
  var WIRE2 = {
    roulette: {
      bet: function (b) { return { t: 'bet', game: 'roulette', player: b.player, chips: b.chips.map(function (c) { return { kind: c.kind, spot: c.spot, stake: s6(c.stake) }; }), payCap: s6(b.payCap), commit: b.commit, playerSeed: b.playerSeed, nonce: String(b.nonce), sig: b.sig }; },
      draw: function (m) { return { gameId: String(m.gameId), number: Number(m.number), color: String(m.color || ''), wins: (Array.isArray(m.wins) ? m.wins : []).map(function (w) { return { chip: Number(w.chip), kind: Number(w.kind), spot: Number(w.spot), stake: big(w.stake), returns: big(w.returns) }; }) }; },
      mkDraw: function (gameId, r) { return { t: 'draw', game: 'roulette', gameId: String(gameId), i: 0, number: r.number, color: r.color, wins: r.wins.map(function (w) { return { chip: w.chip, kind: w.kind, spot: w.spot, stake: s6(w.stake), returns: s6(w.returns) }; }) }; }
    },
    baccarat: {
      bet: function (b) { return { t: 'bet', game: 'baccarat', player: b.player, playerBet: s6(b.playerBet), bankerBet: s6(b.bankerBet), tieBet: s6(b.tieBet), payCap: s6(b.payCap), commit: b.commit, playerSeed: b.playerSeed, nonce: String(b.nonce), sig: b.sig }; },
      draw: function (m) { return { gameId: String(m.gameId), player: nums(m.player), banker: nums(m.banker), playerTotal: Number(m.playerTotal), bankerTotal: Number(m.bankerTotal), winner: String(m.winner || ''), natural: !!m.natural }; },
      mkDraw: function (gameId, r) { return { t: 'draw', game: 'baccarat', gameId: String(gameId), i: 0, player: r.player.slice(), banker: r.banker.slice(), playerTotal: r.playerTotal, bankerTotal: r.bankerTotal, winner: r.winner, natural: r.natural }; }
    },
    slots: {
      bet: function (b) { return { t: 'bet', game: 'slots', player: b.player, machine: b.machine, stake: s6(b.stake), payCap: s6(b.payCap), commit: b.commit, playerSeed: b.playerSeed, nonce: String(b.nonce), sig: b.sig }; },
      draw: function (m) { return { gameId: String(m.gameId), machine: Number(m.machine), stops: nums(m.stops), window: Array.isArray(m.window) ? m.window.map(nums) : null,
        lines: (Array.isArray(m.lines) ? m.lines : []).map(function (l) { return { line: Number(l.line), symbol: Number(l.symbol), count: Number(l.count), payX100: Number(l.payX100) }; }),
        scatters: Number(m.scatters) || 0, scatterX100: Number(m.scatterX100) || 0, multX100: Number(m.multX100) || 0 }; },
      mkDraw: function (gameId, machine, r) { return { t: 'draw', game: 'slots', gameId: String(gameId), i: 0, machine: machine, stops: r.stops.slice(), window: r.window.map(function (row) { return row.slice(); }),
        lines: r.lines.map(function (l) { return { line: l.line, symbol: l.symbol, count: l.count, payX100: l.payX100 }; }), scatters: r.scatters, scatterX100: r.scatterX100, multX100: r.multX100 }; }
    },
    mines: {
      bet: function (b) { return { t: 'bet', game: 'mines', player: b.player, stake: s6(b.stake), mines: b.mines, payCap: s6(b.payCap), commit: b.commit, playerSeed: b.playerSeed, nonce: String(b.nonce), sig: b.sig }; },
      act: function (a) { return { t: 'act', game: 'mines', player: a.player, gameId: String(a.gameId), step: a.step, kind: a.kind, tile: a.tile || 0, sig: a.sig }; },
      draw: function (m) { return { gameId: String(m.gameId), i: Number(m.i), tile: Number(m.tile), safe: !!m.safe, picks: Number(m.picks) || 0, cashout: big(m.cashout) }; },
      mkDraw: function (gameId, step, tile, safe, picks, cashout) { return { t: 'draw', game: 'mines', gameId: String(gameId), i: step, tile: tile, safe: !!safe, picks: picks, cashout: s6(cashout) }; },
      turn: function (m) { return { picks: Number(m.picks) || 0, revealed: nums(m.revealed), cashout: big(m.cashout), nextCashout: big(m.nextCashout), nextEnds: !!m.nextEnds }; },
      result: function (m) { return { outcome: String(m.outcome || ''), picks: nums(m.picks), mineTile: m.mineTile == null ? null : Number(m.mineTile), mines: nums(m.mines) }; }
    },
    craps: {
      bet: function (b) { return { t: 'bet', game: 'craps', player: b.player, stake: s6(b.stake), payCap: s6(b.payCap), commit: b.commit, playerSeed: b.playerSeed, nonce: String(b.nonce), sig: b.sig }; },
      act: function (a) { return { t: 'act', game: 'craps', player: a.player, gameId: String(a.gameId), step: a.step, wagers: (a.wagers || []).map(function (w) { return { kind: w.kind, number: w.number || 0, amount: s6(w.amount) }; }), sig: a.sig }; },
      wagers: function (list) { return (Array.isArray(list) ? list : []).map(function (w) { return { kind: Number(w.kind), number: Number(w.number) || 0, amount: B(w.amount), outcome: w.outcome != null ? String(w.outcome) : undefined, won: w.won != null ? B(w.won) : undefined, to: w.to != null ? Number(w.to) : undefined }; }); },
      draw: function (m) { return { gameId: String(m.gameId), i: Number(m.i), dice: nums(m.dice), total: Number(m.total), phase: String(m.phase || ''), point: m.point == null ? 0 : Number(m.point), decided: WIRE2.craps.wagers(m.decided), free: big(m.free), won: big(m.won) }; },
      mkDraw: function (gameId, r) { return { t: 'draw', game: 'craps', gameId: String(gameId), i: r.i, dice: r.dice.slice(), total: r.total, phase: r.thrown || r.phase, point: r.point,
        decided: r.decided.map(function (d) { var o = { kind: d.kind, number: d.number, amount: s6(d.amount), outcome: d.outcome, won: s6(d.won) }; if (d.to != null) o.to = d.to; return o; }), free: s6(r.free), won: s6(r.won) }; },
      turn: function (m) { return { phase: String(m.phase || ''), point: m.point == null ? 0 : Number(m.point), free: big(m.free), won: big(m.won), table: WIRE2.craps.wagers(m.table), can: nums(m.can) }; }
    }
  };
  Object.keys(WIRE2).forEach(function (g) { G.WIRE[g] = WIRE2[g]; });
  function readStatus2(game, m) {
    var o = { cap: big(m.tablePayCap), limitNow: big(m.limitNow), room: big(m.room), maxBet: big(m.maxBet), minBet: big(m.minBet), maxBatch: Number(m.maxBatch) || 1 };
    o.big = m.bigBets === true;
    o.capped = m.cappedWin === true;
    o.winCap = o.capped ? big(m.winCap) : null; o.shareBps = o.capped ? Number(m.shareBps) || 0 : 0;
    o.owedAbove = o.capped ? (big(m.capNow) != null ? big(m.capNow) : big(m.limitNow) != null ? big(m.limitNow) : o.cap) : o.big ? (big(m.bankroll) != null ? big(m.bankroll) : big(m.limitNow) != null ? big(m.limitNow) : o.cap) : null;
    if (game === 'roulette') {
      o.maxChips = Number(m.maxChips) || RL.MAX_CHIPS; o.maxChip = {};
      if (m.maxChip && typeof m.maxChip === 'object') Object.keys(m.maxChip).forEach(function (k) { o.maxChip[k] = big(m.maxChip[k]); });
      o.fullPayChip = {};
      if (m.fullPayChip && typeof m.fullPayChip === 'object') Object.keys(m.fullPayChip).forEach(function (k) { o.fullPayChip[k] = big(m.fullPayChip[k]); });
    } else if (game === 'baccarat') {
      o.maxStakes = {};
      if (m.maxStakes && typeof m.maxStakes === 'object') ['player', 'banker', 'tie'].forEach(function (k) { o.maxStakes[k] = big(m.maxStakes[k]); });
      o.fullPayStakes = {};
      if (m.fullPayStakes && typeof m.fullPayStakes === 'object') ['player', 'banker', 'tie'].forEach(function (k) { o.fullPayStakes[k] = big(m.fullPayStakes[k]); });
    } else if (game === 'slots') {
      o.machines = Array.isArray(m.machines) ? m.machines.map(readMachine).filter(Boolean) : null;
      o.maxStakes = Array.isArray(m.maxStakes) ? m.maxStakes.map(big) : [];
    } else if (game === 'mines') {
      o.edgeBps = Number(m.edgeBps) || 100;
      o.maxStakes = Array.isArray(m.maxStakes) ? m.maxStakes.map(big) : [];
    } else if (game === 'craps') {
      o.maxStake = big(m.maxStake); o.minWager = big(m.minWager) || CR.MIN_WAGER; o.fullX100 = Number(m.fullPayX100) || FULL_X100.craps;
      o.maxWagersPerRoll = Number(m.maxWagersPerRoll) || CR.MAX_PER_ROLL; o.maxWagers = Number(m.maxWagers) || CR.MAX_WAGERS; o.maxRolls = Number(m.maxRolls) || CR.MAX_ROLLS;
      o.odds = {}; CR.POINTS.forEach(function (n) { o.odds[n] = Number(m.odds && m.odds[n]) || CR.ODDS_X[n]; });
      o.layMax = Number(m.layMax) || CR.LAY_X;
    }
    return o;
  }
  function readMachine(m) {
    if (!m || typeof m !== 'object') return null;
    var R = Number(m.reels), H = Number(m.rows);
    if (!(R >= 1 && R <= 8 && H >= 1 && H <= 4) || !Array.isArray(m.strips) || m.strips.length !== R || !Array.isArray(m.lines) || !m.lines.length || !Array.isArray(m.pays)) return null;
    if (!m.strips.every(function (s) { return Array.isArray(s) && s.length >= H; }) || !m.lines.every(function (l) { return Array.isArray(l) && l.length === R && l.every(function (x) { return Number(x) >= 0 && Number(x) < H; }); })) return null;
    return { id: Number(m.id), name: String(m.name || ''), reels: R, rows: H, lines: m.lines.map(nums), strips: m.strips.map(nums), pays: m.pays.map(nums),
      wild: m.wild == null ? null : Number(m.wild), scatter: m.scatter == null ? null : Number(m.scatter), top: m.top == null ? m.pays.length - 1 : Number(m.top),
      scatterPays: nums(m.scatterPays), maxMultX100: m.maxMultX100 == null ? null : Number(m.maxMultX100), largestMultX100: m.largestMultX100 == null ? null : Number(m.largestMultX100), fullPayX100: m.fullPayX100 == null ? null : Number(m.fullPayX100),
      returnE6: m.returnE6 == null ? null : Number(m.returnE6), hitE6: m.hitE6 == null ? null : Number(m.hitE6) };
  }

  var api = {
    G: G, big: big, B: B, s6: s6, from6: from6, minB: minB,
    typeString: typeString, typeHash: tHash, hashStruct: hashStruct, digest712: digest712, MSG2: MSG2,
    capCut: capCut, FULL_X100: FULL_X100, NEVER: NEVER, limitNow: limitNow, twoFigures: twoFigures, payCapNow: payCapNow, layoutMax: layoutMax, stakeUnder: stakeUnder, limitFor: limitFor, limitBy: limitBy, needsOf: needsOf, maxStakeBy: maxStakeBy, reserveOf: reserveOf, fits: fits, readCut2: readCut2, cutFrame: cutFrame, readStatus2: readStatus2, readMachine: readMachine,
    RL: RL, rlIsZero: rlIsZero, rlColor: rlColor, rlLabel: rlLabel, rlNumbers: rlNumbers, rlMask: rlMask, rlSpot: rlSpot, rlCovers: rlCovers, rlNumberOf: rlNumberOf, rlNumber: rlNumber, rlStake: rlStake, rlReturns: rlReturns, rlWins: rlWins,
    rlProfits: rlProfits, rlCheck: rlCheck, rlSpin: rlSpin, rlMaxChip: rlMaxChip, rlRoomFor: rlRoomFor,
    bcPoints: bcPoints, bcTotal: bcTotal, bcBankerDraws: bcBankerDraws, bcRound: bcRound, bcDeal: bcDeal, bcPayout: bcPayout, bcStake: bcStake, bcProfits: bcProfits, bcCheck: bcCheck, bcGame: bcGame, bcMaxStake: bcMaxStake, bcOdds: bcOdds,
    slStops: slStops, slWindow: slWindow, slPay: slPay, slLineOf: slLineOf, slLines: slLines, slScatter: slScatter, slPayout: slPayout, slMultX100: slMultX100, slMaxMultX100: slMaxMultX100, slMaxProfit: slMaxProfit,
    slPull: slPull, slMaxStake: slMaxStake, slReturn: slReturn, MACHINES: MACHINES, setMachines: setMachines, machine: machine,
    choose: choose, mnMines: mnMines, mnFrac: mnFrac, mnX100: mnX100, mnPay: mnPay, mnMaxProfit: mnMaxProfit, mnSafeChance: mnSafeChance, mnReplay: mnReplay, mnMaxStake: mnMaxStake,
    mnFirstProfit: mnFirstProfit, mnStakeForFirst: mnStakeForFirst, mnStops: mnStops, mnNextEnds: mnNextEnds, mnReach: mnReach,
    CR: CR, crDice: crDice, crRoll: crRoll, CrapsGame: CrapsGame, crReplay: crReplay, crMaxProfit: crMaxProfit, crMaxStake: crMaxStake,
    DRAW_ID: DRAW_ID, drawHash: drawHash, drawer: drawer, noneUnder: noneUnder,
    WIRE2: WIRE2
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ConfettiGames2 = api;
})(typeof window !== 'undefined' ? window : globalThis);
