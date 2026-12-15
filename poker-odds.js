(function (root) {
  'use strict';

  var VAL = { 14: 'ace', 13: 'king', 12: 'queen', 11: 'jack', 10: 'ten', 9: 'nine', 8: 'eight', 7: 'seven', 6: 'six', 5: 'five', 4: 'four', 3: 'three', 2: 'two' };
  var pl = function (v) { return v === 6 ? 'sixes' : VAL[v] + 's'; };
  var cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
  var valueOf = function (c) { var r = c % 13; return r === 0 ? 14 : r + 1; };
  var suitOf = function (c) { return (c / 13) | 0; };
  var LETTER = { 14: 'A', 13: 'K', 12: 'Q', 11: 'J', 10: 'T' };
  var letter = function (v) { return LETTER[v] || String(v); };

  function startWords(hole) {
    var a = valueOf(hole[0]), b = valueOf(hole[1]), hi = Math.max(a, b), lo = Math.min(a, b);
    if (a === b) return 'Pocket ' + pl(a);
    return cap(VAL[hi]) + ' ' + VAL[lo] + (suitOf(hole[0]) === suitOf(hole[1]) ? ' suited' : '');
  }

  function bestScore(hr, cards) {
    if (cards.length === 7) return hr.rank7(cards);
    if (cards.length === 5) return hr.rank5Brute(cards);
    var best = -1, n = cards.length;
    for (var a = 0; a < n; a++) {
      var f = cards.filter(function (_, i) { return i !== a; }), s = hr.rank5Brute(f);
      if (s > best) best = s;
    }
    return best;
  }

  var ORDER = 'AA KK QQ JJ TT 99 88 AKs 77 AQs AJs AKo ATs AQo AJo KQs 66 A9s KJs ATo A8s KTs KQo A7s A9o KJo 55 QJs K9s A5s KTo A8o A6s QTs A4s A7o K8s A3s QJo K9o A6o Q9s K7s A5o A2s JTs QTo 44 A4o K6s K8o Q8s K5s A3o J9s Q9o JTo K7o K4s A2o Q7s T9s K6o K3s J8s Q6s 33 K5o Q8o J9o K2s Q5s T8s J7s K4o Q4s Q7o K3o J8o T9o Q3s Q6o 98s T7s J6s K2o 22 Q2s Q5o J5s J7o T8o 97s J4s Q4o T6s J3s Q3o 98o J6o 87s T7o J2s 96s Q2o T5s J5o T4s 86s 97o T6o J4o 95s T3s 76s J3o 87o T2s 96o 85s J2o T5o 94s 75s T4o 86o 65s 93s T3o 95o 84s 92s 76o T2o 74s 54s 85o 64s 83s 94o 75o 82s 73s 65o 93o 53s 84o 63s 92o 43s 74o 54o 72s 64o 52s 62s 83o 82o 42s 73o 63o 53o 32s 43o 72o 52o 62o 42o 32o';
  var TOP = (function () {
    var out = {}, seen = 0;
    ORDER.split(' ').forEach(function (k) { seen += k.length === 2 ? 6 : k.charAt(2) === 's' ? 4 : 12; out[k] = seen / 1326 * 100; });
    return out;
  })();
  function startKey(hole) {
    var a = valueOf(hole[0]), b = valueOf(hole[1]), hi = Math.max(a, b), lo = Math.min(a, b);
    return a === b ? letter(a) + letter(a) : letter(hi) + letter(lo) + (suitOf(hole[0]) === suitOf(hole[1]) ? 's' : 'o');
  }
  function strength(hole) {
    var t = TOP[startKey(hole)];
    var words = t <= 5 ? 'Top 5% hand' : t <= 10 ? 'Top 10% hand' : t <= 20 ? 'Top 20% hand' : t <= 35 ? 'Top 35% hand' : t <= 50 ? 'Top half hand' : 'Weak hand';
    return { top: t, words: words };
  }

  function straightTop(mask) {
    for (var top = 14; top >= 6; top--) { var run = 0x1f << (top - 4); if ((mask & run) === run) return top; }
    var wheel = (1 << 14) | (1 << 2) | (1 << 3) | (1 << 4) | (1 << 5);
    return (mask & wheel) === wheel ? 5 : 0;
  }
  function draws(hr, hole, board) {
    var none = { flush: false, straight: '', outs: 0, cards: [], words: '' };
    if (board.length !== 3 && board.length !== 4) return none;
    var all = hole.concat(board), cat = bestScore(hr, all) >> 20, seen = {}, outs = {}, mask = 0, bmask = 0, i, v, s;
    all.forEach(function (c) { seen[c] = 1; mask |= 1 << valueOf(c); });
    board.forEach(function (c) { bmask |= 1 << valueOf(c); });
    var flush = false, straight = '';
    if (cat < 5) for (s = 0; s < 4; s++) {
      var n = all.filter(function (c) { return suitOf(c) === s; }).length, mine = hole.some(function (c) { return suitOf(c) === s; });
      if (n === 4 && mine) { flush = true; for (i = 0; i < 13; i++) if (!seen[s * 13 + i]) outs[s * 13 + i] = 1; }
    }
    if (cat < 4) {
      var vals = [];
      for (v = 2; v <= 14; v++) {
        if (mask & (1 << v)) continue;
        if (straightTop(mask | (1 << v)) > straightTop(bmask | (1 << v))) vals.push(v);
      }
      if (vals.length) {
        var has = function (x) { return (mask & (1 << (x === 1 ? 14 : x))) !== 0; }, isOut = function (x) { return vals.indexOf(x === 1 ? 14 : x) >= 0; };
        var open = vals.some(function (a) { var lo = a === 14 ? 1 : a; return lo + 5 <= 14 && isOut(lo + 5) && has(lo + 1) && has(lo + 2) && has(lo + 3) && has(lo + 4); });
        straight = open ? 'open' : vals.length > 1 ? 'two' : 'gut';
        vals.forEach(function (x) { for (s = 0; s < 4; s++) outs[s * 13 + (x === 14 ? 0 : x - 1)] = 1; });
      }
    }
    var list = Object.keys(outs).map(Number);
    var names = [];
    if (flush) names.push('flush draw');
    if (straight) names.push(straight === 'open' ? 'open-ended straight draw' : straight === 'two' ? 'two-way straight draw' : 'gutshot straight draw');
    return { flush: flush, straight: straight, outs: list.length, cards: list, words: names.length ? names.join(' and ') + ' (' + list.length + ' outs)' : '' };
  }

  function needPct(toCall, pot) {
    var c = Number(toCall), p = Number(pot);
    return c > 0 && p + c > 0 ? c / (p + c) * 100 : 0;
  }

  function simulate(hr, hands, board, trials, rand) {
    rand = rand || Math.random;
    var n = hands.length, used = {}, deck = [], i, k, t;
    board.forEach(function (c) { used[c] = 1; });
    hands.forEach(function (x) { if (x) x.forEach(function (c) { used[c] = 1; }); });
    for (i = 0; i < 52; i++) if (!used[i]) deck.push(i);
    var unknown = hands.filter(function (x) { return !x; }).length, need = 5 - board.length, draw = unknown * 2 + need;
    var share = new Array(n).fill(0), seven = new Array(7), score = new Array(n), full = board.slice(), D = deck.length;
    var deal = function (got) {
      var q = 0, best = -1, ties = 0, p, e;
      for (e = 0; e < need; e++) full[board.length + e] = got[unknown * 2 + e];
      for (p = 0; p < n; p++) {
        var hh = hands[p];
        if (hh) { seven[0] = hh[0]; seven[1] = hh[1]; } else { seven[0] = got[q++]; seven[1] = got[q++]; }
        for (e = 0; e < 5; e++) seven[2 + e] = full[e];
        score[p] = hr.rank7(seven);
        if (score[p] > best) { best = score[p]; ties = 1; } else if (score[p] === best) ties++;
      }
      for (p = 0; p < n; p++) if (score[p] === best) share[p] += 1 / ties;
    };
    if (!unknown && need <= 2) {
      var count = 0;
      if (need === 0) { deal([]); count = 1; }
      else if (need === 1) { for (i = 0; i < D; i++) { deal([deck[i]]); count++; } }
      else for (i = 0; i < D; i++) for (k = i + 1; k < D; k++) { var a = deck[i], b = deck[k]; deal([a, b]); count++; }
      return { share: share.map(function (x) { return x / count; }), trials: count, exact: true };
    }
    var pick = deck.slice(), got = new Array(draw);
    for (t = 0; t < trials; t++) {
      for (k = 0; k < draw; k++) { var j = k + Math.floor(rand() * (D - k)), x = pick[j]; pick[j] = pick[k]; pick[k] = x; got[k] = x; }
      deal(got);
    }
    return { share: share.map(function (x) { return x / trials; }), trials: trials, exact: false };
  }

  var CACHE = {}, KEYS = [], RUN = null, TOTAL = 2400, SLICE = 300;
  function want(hr, key, hands, board, done) {
    if (CACHE[key]) return CACHE[key];
    if (RUN && RUN.key === key) return null;
    if (RUN) clearTimeout(RUN.timer);
    var run = RUN = { key: key, share: new Array(hands.length).fill(0), trials: 0, timer: 0 };
    var step = function () {
      if (RUN !== run) return;
      var r = simulate(hr, hands, board, SLICE);
      if (r.exact) { run.share = r.share; run.trials = TOTAL; }
      else { run.share = run.share.map(function (x, i) { return x + r.share[i] * SLICE; }); run.trials += SLICE; }
      if (run.trials < TOTAL) { run.timer = setTimeout(step, 0); return; }
      RUN = null;
      var res = { share: r.exact ? run.share : run.share.map(function (x) { return x / run.trials; }), exact: !!r.exact };
      CACHE[key] = res; KEYS.push(key);
      if (KEYS.length > 64) delete CACHE[KEYS.shift()];
      done(res);
    };
    run.timer = setTimeout(step, 0);
    return null;
  }

  var API = { startWords: startWords, bestScore: bestScore, strength: strength, startKey: startKey, draws: draws, needPct: needPct, simulate: simulate, want: want, ORDER: ORDER };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.ConfettiPokerOdds = API;
})(this);
