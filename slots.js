/* confetti_ — slots.js (games4)
   The slots page (slots.html, slots.css, games.css, games2.css, slotsart.js): three paper machines, one key under the
   thumb: the pull.

   THE MACHINES are the game's (GAMES_SPEC_ADDENDA.md J.4, gamesmath2.js): reels of fixed strips, lines that pay their
   run from the left reel, a wild and a scatter on the two five-reel ones. Their look and their words are this page's:
   the desk (three reels, one line), the folds (five reels, ten lines), the party (five reels, five lines).

   A PULL: the reels start together the moment the key is pressed, and stop left to right, each with the knock of a
   reel landing, as soon as the chain has taken the pull and the stops are known. They turn and stop the same way
   whatever is coming: nothing slows down to tease, and a pull that pays back less than it cost is said as that
   ("$0.20 back of your $1"), in ink, not as a win. The lines that pay are drawn over the reels, a win is counted up,
   and a win of ten times the pull or more gets plinko's paper. A press while the reels turn stops them at once.

   PULLS IN A ROW (10, 25, 50): the same pull again and again; the key then says Stop and how many are left. They stop
   by themselves at a win over the amount the player sets, when the wallet is short, when a pull is cut by the table's
   limit, and when anything at all is refused.

   The socket is gamesession.js's (live: the game server; demo: gamesdemo2.js). Everything above it is the same code. */
(function () {
  'use strict';

  var G = window.ConfettiGamesMath, M = window.ConfettiGames2, GSM = window.ConfettiGameSession, U = GSM.util, K = window.ConfettiGames2Kit, W = G.WIRE.slots, ART = window.ConfettiSlotsArt;
  var h = U.h, add = U.add, btn = U.btn, txt = U.txt, show = U.show, usd = U.usd, usdShort = U.usdShort, perf = U.perf, lsGet = U.lsGet, lsSet = U.lsSet, reduced = U.reduced;
  var from6 = K.from6, cents = K.cents;
  var LS = { amt: 'confetti.slots.amount', machine: 'confetti.slots.machine' };
  var UNIT = { game: 'slots', name: 'slots', unit: 'pull', Unit: 'Pull', units: 'pulls', fixed: 'when the pull was made', GS: null, capped: function () { return !!(ST && ST.capped); }, cap: function () { return ST ? ST.cap : null; } };
  var BIG_X100 = 1000;            /* a win of ten times the pull or more is a big one */
  var NUMW = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

  var el = {}, GS = null, OWED = null, ST = null, A = null;
  var P = { mi: 0, spins: 1, stopTyped: false, stopText: '', res: null, key: null, why: '', lineKey: '', auto: null };
  var PULL = null, AUTO = null, history = [], usedCommits = {}, early = {};

  function b6(v) { return v == null ? null : BigInt(Math.round(v * 100)) * 10000n; }
  function mc(i) { return M.MACHINES[i == null ? P.mi : i] || M.MACHINES[0]; }
  function st() { var m = mc(); return { cap: ST ? ST.cap : null, room: ST ? ST.room : null, maxBet: ST && ST.maxBet != null ? ST.maxBet : b6(GS.S.maxBet), fullX100: m.fullPayX100 != null ? m.fullPayX100 : 225 }; }
  function minBet() { return GS.S.minBet > 0 ? GS.S.minBet : 0.1; }
  function busy() { return !!AUTO || (!!PULL && PULL.phase !== 'said'); }
  function symName(mi, s, n) { var sy = ART.symbol(mi, s); return n === 1 ? sy.name : sy.plural; }
  function linesWord(m) { return m.lines.length === 1 ? 'one line' : m.lines.length + ' lines'; }
  /* the top prize on one line, as hundredths of the pull */
  function topX100(m) { return Math.floor(M.slPay(m, m.top, m.reels) / m.lines.length); }
  /* the largest pull of this machine that fits right now (the server's own figure; the page's sum until it speaks) */
  function maxStake6() {
    var s = st(), v = ST && ST.maxStakes && ST.maxStakes[P.mi] != null ? ST.maxStakes[P.mi] : M.slMaxStake(mc(), s);
    return v != null && s.maxBet != null && v > s.maxBet ? s.maxBet : v;
  }

  /* ==================================================================================================================
     THE REELS: a canvas. Each reel is its strip of symbols (slotsart.js keeps each as a small picture); a frame is a
     handful of blits. A reel's place is a number p along its strip: row k of the window shows strip[(p + k) mod L],
     and p falls as the strip comes down.
     ================================================================================================================== */
  var RL = { cv: null, c: null, dpr: 1, W: 0, H: 0, g: null, m: null, mi: 0, reels: [], raf: 0, win: null, until: 0, done: null, fallback: 0, spinning: false };
  var VPX = 1500, KICK = 0.1, RAMP = 0.16, OVER = 0.13, SETTLE = 0.22;
  var PAPER = '#fdfaf3', WELL = '#ddd2ba', INK = '#2a2520';
  function mod(a, n) { return ((a % n) + n) % n; }
  function geomFor(Wd, m) {
    var R = m.reels, gap = R <= 3 ? 8 : 4, padX = R <= 3 ? 14 : 10, cell = Math.floor((Wd - 2 * padX - (R - 1) * gap) / R);
    cell = Math.max(40, Math.min(cell, R <= 3 ? 112 : 88));
    var peek = m.rows === 1 ? 0.44 : 0;
    return { R: R, rows: m.rows, gap: gap, cell: cell, peek: peek, winH: Math.round((m.rows + 2 * peek) * cell), reelsW: R * cell + (R - 1) * gap };
  }
  /* the canvas takes the stage's width; its height is the tallest of the three machines there, so nothing moves when
     the machine changes */
  function rlLayout() {
    var Wd = Math.max(240, Math.round(el.casebox.clientWidth)), Hd = 0;
    M.MACHINES.forEach(function (m) { Hd = Math.max(Hd, geomFor(Wd, m).winH + 24); });
    var dpr = Math.min(3, window.devicePixelRatio || 1), cv = RL.cv;
    if (RL.W !== Wd || RL.H !== Hd || RL.dpr !== dpr) {
      RL.W = Wd; RL.H = Hd; RL.dpr = dpr;
      cv.width = Math.round(Wd * dpr); cv.height = Math.round(Hd * dpr); cv.style.height = Hd + 'px';
    }
    var g = geomFor(Wd, RL.m);
    g.left = Math.round((Wd - g.reelsW) / 2); g.top = Math.round((Hd - g.winH) / 2);
    RL.g = g;
    rlDraw(perf());
  }
  function rlSetMachine(mi, stops) {
    RL.mi = mi; RL.m = mc(mi); RL.win = null;
    RL.reels = RL.m.strips.map(function (strip, r) { return { strip: strip, L: strip.length, p: stops ? stops[r] : 0, mode: 'rest', blur: false }; });
    if (RL.cv) rlLayout();
  }
  /* a window nothing pays on, for a machine at rest (so a machine never waits looking like a win) */
  function restStops(m) {
    for (var k = 1; k < 60; k++) {
      var stops = m.strips.map(function (s, r) { return (k * (2 * r + 3) + r * 5) % s.length; }), win = M.slWindow(m, stops);
      if (!M.slLines(m, win).length && !M.slScatter(m, win).x100) return stops;
    }
    return m.strips.map(function () { return 0; });
  }
  function reelAt(q, t) {
    var u, v = VPX / RL.g.cell;
    if (q.mode === 'run') {
      u = t - q.t0;
      if (u < KICK) return q.p0 + 0.09 * Math.sin(Math.PI * u / KICK);
      if (u < KICK + RAMP) return q.p0 - v * (u - KICK) * (u - KICK) / (2 * RAMP);
      return q.p0 - v * RAMP / 2 - v * (u - KICK - RAMP);
    }
    if (q.mode === 'brake') { u = (t - q.tb) / q.d1; return q.T - OVER + q.D1 * (1 - u) * (1 - u); }
    if (q.mode === 'settle') { u = t - q.ts; return q.T - OVER * Math.exp(-u / 0.045) * Math.cos(u * 38); }
    return q.p;
  }
  /* one frame: every reel moved to where it is now, and drawn */
  function rlStep(now) {
    var t = now / 1000, moving = false, v = VPX / RL.g.cell;
    RL.reels.forEach(function (q, r) {
      if (q.mode === 'run' && q.stopAt != null && t >= q.tb) {
        /* the brake goes on: the strip is brought to a few symbols over its stop (at this speed nobody reads it) and
           comes to rest on it; from here every symbol that passes is the strip's own */
        var pNow = reelAt(q, t), D = q.Dmin + mod(pNow - q.Dmin, 1);
        q.T = q.stopAt; q.D1 = D + OVER; q.d1 = 2 * q.D1 / v; q.mode = 'brake'; q.tb = t;
      }
      if (q.mode === 'brake' && t >= q.tb + q.d1) { q.mode = 'settle'; q.ts = q.tb + q.d1; landed(r); }
      if (q.mode === 'settle' && t >= q.ts + SETTLE) { q.mode = 'rest'; q.p = q.T; q.stopAt = null; }
      if (q.mode !== 'rest') { moving = true; q.p = reelAt(q, t); }
      q.blur = q.mode === 'run' ? t - q.t0 > KICK + RAMP * 0.7 : q.mode === 'brake' ? (t - q.tb) / q.d1 < 0.42 : false;
    });
    rlDraw(now);
    if (!moving && RL.spinning) { RL.spinning = false; var d = RL.done; RL.done = null; clearTimeout(RL.fallback); if (d) d(); }
    return moving;
  }
  function landed() { if (reduced()) return; var c = el.casebox; c.classList.remove('is-knock'); void c.offsetWidth; c.classList.add('is-knock'); }
  function rlLoop() {
    if (RL.raf) return;
    RL.raf = requestAnimationFrame(function frame(now) {
      RL.raf = 0;
      var moving = rlStep(now);
      if (moving || now < RL.until) RL.raf = requestAnimationFrame(frame);
    });
  }
  /* every reel starts at once */
  function rlSpin() {
    var t = perf() / 1000;
    RL.win = null; RL.spinning = true;
    RL.reels.forEach(function (q) { q.mode = 'run'; q.t0 = t; q.p0 = q.p; q.stopAt = null; });
    rlLoop();
  }
  /* the stops are known: each reel is told where to rest, left to right. o: { gap (s between reels), wait (s the reels
     turn at least), fast } -> a promise for the last reel at rest */
  function rlStop(stops, o) {
    var t = perf() / 1000;
    return new Promise(function (res) {
      if (reduced() || !RL.spinning) { RL.reels.forEach(function (q, r) { q.mode = 'rest'; q.p = stops[r]; q.stopAt = null; }); RL.spinning = false; rlDraw(perf()); res(); return; }
      var first = Math.max(t, RL.reels[0].t0 + (o.wait || 0));
      RL.reels.forEach(function (q, r) { q.stopAt = stops[r]; q.tb = first + r * (o.gap || 0.16); q.Dmin = o.fast ? 1.6 : 4.4; });
      RL.done = res;
      /* (a page put away draws no frames: the reels are then set down by the clock) */
      clearTimeout(RL.fallback);
      RL.fallback = setTimeout(function () { if (RL.done !== res) return; RL.reels.forEach(function (q, r) { q.mode = 'rest'; q.p = stops[r]; q.stopAt = null; }); RL.spinning = false; RL.done = null; rlDraw(perf()); res(); }, 6000);
      rlLoop();
    });
  }
  /* a press while they turn: every reel still turning stops now, one on the heels of the other */
  function rlHurry() {
    var t = perf() / 1000, n = 0;
    RL.reels.forEach(function (q) { if (q.mode === 'run' && q.stopAt != null) { q.tb = Math.min(q.tb, t + n * 0.05); q.Dmin = 1.6; n++; } });
  }
  function rrect(c, x, y, w, hh, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + hh, r); c.arcTo(x + w, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function cellBox(g, reel, row) { return { x: g.left + reel * (g.cell + g.gap), y: g.top + (g.peek + row) * g.cell, s: g.cell }; }
  function rlDraw(now) {
    var c = RL.c, g = RL.g, dpr = RL.dpr, m = RL.m, r, j;
    if (!c || !g) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, RL.W, RL.H);
    /* the window's well, and each reel's paper */
    c.fillStyle = WELL; rrect(c, g.left - 5, g.top - 5, g.reelsW + 10, g.winH + 10, 9); c.fill();
    c.save(); c.beginPath(); c.rect(g.left, g.top, g.reelsW, g.winH); c.clip();
    for (r = 0; r < g.R; r++) {
      var q = RL.reels[r], x = g.left + r * (g.cell + g.gap), base = Math.floor(q.p), frac = q.p - base, lo = -1 - Math.ceil(g.peek), hi = g.rows + Math.ceil(g.peek);
      c.fillStyle = PAPER; c.fillRect(x, g.top, g.cell, g.winH);
      for (j = lo; j <= hi; j++) {
        var y = g.top + (g.peek + j - frac) * g.cell;
        if (y >= g.top + g.winH || y + g.cell <= g.top) continue;
        c.drawImage(ART.sprite(RL.mi, q.strip[mod(base + j, q.L)], g.cell, dpr, q.blur), x, y, g.cell, g.cell);
      }
    }
    /* the paper bends away at the window's edges; on the one-line machine the symbols over and under the line are
       only seen passing */
    for (r = 0; r < g.R; r++) {
      var x2 = g.left + r * (g.cell + g.gap), sh = Math.max(10, Math.round(g.cell * (g.peek ? g.peek : 0.2))), gr;
      gr = c.createLinearGradient(0, g.top, 0, g.top + sh); gr.addColorStop(0, g.peek ? 'rgba(232,222,200,0.96)' : 'rgba(42,37,32,0.17)'); gr.addColorStop(1, g.peek ? 'rgba(232,222,200,0.3)' : 'rgba(42,37,32,0)');
      c.fillStyle = gr; c.fillRect(x2, g.top, g.cell, sh);
      gr = c.createLinearGradient(0, g.top + g.winH - sh, 0, g.top + g.winH); gr.addColorStop(0, g.peek ? 'rgba(232,222,200,0.3)' : 'rgba(42,37,32,0)'); gr.addColorStop(1, g.peek ? 'rgba(232,222,200,0.96)' : 'rgba(42,37,32,0.17)');
      c.fillStyle = gr; c.fillRect(x2, g.top + g.winH - sh, g.cell, sh);
    }
    c.restore();
    c.lineWidth = 1.5; c.strokeStyle = INK; rrect(c, g.left - 5, g.top - 5, g.reelsW + 10, g.winH + 10, 9); c.stroke();
    /* the one line of the three-reel machine: a notch each side */
    if (m.rows === 1) {
      var my = g.top + g.winH / 2;
      c.fillStyle = INK;
      c.beginPath(); c.moveTo(g.left - 5, my - 7); c.lineTo(g.left + 4, my); c.lineTo(g.left - 5, my + 7); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(g.left + g.reelsW + 5, my - 7); c.lineTo(g.left + g.reelsW - 4, my); c.lineTo(g.left + g.reelsW + 5, my + 7); c.closePath(); c.fill();
    }
    if (RL.win) drawWin(c, g, now);
  }
  /* what paid, drawn over the reels: the symbols of the line (or the scatters) keep their ink, the rest step back; the
     line itself is drawn through them from the left. Several: all at once, then one after another. */
  function drawWin(c, g, now) {
    var w = RL.win, t = (now - w.t0) / 1000, items = w.items, cur = w.cur < 0 ? items : [items[w.cur]], on = {}, k;
    cur.forEach(function (it) { it.cells.forEach(function (cl) { on[cl[0] + ':' + cl[1]] = true; }); });
    c.fillStyle = 'rgba(253,250,243,0.66)';
    for (var r = 0; r < g.R; r++) for (k = 0; k < g.rows; k++) if (!on[r + ':' + k]) { var b = cellBox(g, r, k); c.fillRect(b.x, b.y, b.s, b.s); }
    var tone = w.quiet ? '#8a7f66' : INK, since = (now - w.tCur) / 1000;
    cur.forEach(function (it) {
      if (it.kind === 'line' && it.cells.length > 1) {
        var f = Math.max(0, Math.min(1, since / 0.24)), pts = it.cells.map(function (cl) { var b = cellBox(g, cl[0], cl[1]); return [b.x + b.s / 2, b.y + b.s / 2]; });
        var a0 = cellBox(g, it.cells[0][0], it.cells[0][1]), a1 = cellBox(g, it.cells[it.cells.length - 1][0], it.cells[it.cells.length - 1][1]);
        pts.unshift([a0.x + 2, pts[0][1]]); pts.push([a1.x + a1.s - 2, pts[pts.length - 1][1]]);
        /* the line under the symbols' rims: a paper halo, then the ink */
        var total = 0, seg = [], i2;
        for (i2 = 1; i2 < pts.length; i2++) { var d = Math.hypot(pts[i2][0] - pts[i2 - 1][0], pts[i2][1] - pts[i2 - 1][1]); seg.push(d); total += d; }
        var left = total * f;
        c.lineJoin = 'round'; c.lineCap = 'round';
        [[7, 'rgba(253,250,243,0.9)'], [3, tone]].forEach(function (pass) {
          var rem = left; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
          for (i2 = 1; i2 < pts.length && rem > 0; i2++) { var u = Math.min(1, rem / seg[i2 - 1]); c.lineTo(pts[i2 - 1][0] + (pts[i2][0] - pts[i2 - 1][0]) * u, pts[i2 - 1][1] + (pts[i2][1] - pts[i2 - 1][1]) * u); rem -= seg[i2 - 1]; }
          c.lineWidth = pass[0]; c.strokeStyle = pass[1]; c.stroke();
        });
      }
    });
    /* the paying symbols again over the line, a breath larger as they are found */
    var pulse = reduced() ? 0 : Math.max(0, 1 - since / 0.42), sc = 1 + 0.09 * Math.sin(Math.PI * Math.min(1, since / 0.42)) * (pulse > 0 ? 1 : 0);
    Object.keys(on).forEach(function (key) {
      var rr = Number(key.split(':')[0]), kk = Number(key.split(':')[1]), b = cellBox(g, rr, kk), q = RL.reels[rr], s = b.s * sc;
      c.drawImage(ART.sprite(RL.mi, q.strip[mod(Math.round(q.p) + kk, q.L)], g.cell, RL.dpr, false), b.x - (s - b.s) / 2, b.y - (s - b.s) / 2, s, s);
      c.lineWidth = 2; c.strokeStyle = tone; rrect(c, b.x + 2, b.y + 2, b.s - 4, b.s - 4, 7); c.stroke();
    });
    /* which line: its number on a tab at its left end (the machines with more than one; one line at a time, so two
       lines that start on the same symbol never share a tab) */
    if (RL.m.lines.length > 1 && cur.length === 1 && cur[0].kind === 'line') {
      var b0 = cellBox(g, 0, cur[0].cells[0][1]), cx = b0.x + 1, cy = b0.y + b0.s / 2;
      c.beginPath(); c.arc(cx, cy, 9.5, 0, 6.2832); c.fillStyle = tone; c.fill();
      c.fillStyle = PAPER; c.font = '700 12px ' + ART.T.font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(cur[0].line + 1), cx, cy + 0.5);
    }
  }
  function showWin(items, quiet) {
    if (!items.length) { RL.win = null; rlDraw(perf()); return; }
    var now = perf();
    RL.win = { items: items, cur: -1, t0: now, tCur: now, quiet: !!quiet, timer: 0 };
    RL.until = now + 600; rlLoop();
    /* several lines: one after another, each with its number; a pull that paid back less than it cost is shown once,
       quietly, and left at that */
    if (items.length > 1 && !quiet) cycleWin(RL.win, 1500);
  }
  function cycleWin(w, ms) {
    w.timer = setTimeout(function () {
      if (RL.win !== w) return;
      w.cur = (w.cur + 1) % w.items.length; w.tCur = perf();
      RL.until = perf() + 600; rlLoop();
      paintSaid();
      cycleWin(w, 1300);
    }, ms);
  }
  function clearWin() { if (RL.win) { clearTimeout(RL.win.timer); RL.win = null; rlDraw(perf()); } }

  /* ==================================================================================================================
     A PULL
     ================================================================================================================== */
  function freeCommit() { var c = GS.S.commits || [], i; for (i = 0; i < c.length; i++) if (!usedCommits[c[i]]) return c[i]; return null; }
  function pull() {
    var m = mc(), stake6 = b6(A.usd), nonce = GS.nextNonce(), commit = freeCommit();
    if (!commit || PULL) return false;
    var seed = GS.playerSeed({ machine: m.id, stake: stake6 }), cap6 = ST && ST.cap != null ? ST.cap : 0n;
    var bet = { player: GS.me(), machine: m.id, stake: stake6, payCap: cap6, commit: commit, playerSeed: seed, nonce: nonce };
    bet.sig = GS.sign('bet', bet);
    PULL = { nonce: String(nonce), gameId: '', mi: P.mi, m: m, stake6: stake6, usd: A.usd, commit: commit, playerSeed: seed, signed6: cap6, cap6: null, phase: 'sent', paid: false, hurry: false,
      contract: GS.S.demo ? 'demo' : String(GS.S.addr || '') };
    if (!GS.send(W.bet(bet))) { PULL = null; GS.say('The connection dropped. Nothing was bet.', false, 5000); return false; }
    usedCommits[commit] = true;
    P.res = null; clearWin(); GS.say('');
    GS.showTable();
    rlSpin();
    live('The reels turn.');
    paintAll();
    return true;
  }
  function onOpened(m) {
    var r = PULL;
    if (!r || r.nonce !== m.nonce) return;
    r.gameId = m.gameId; r.phase = 'open';
    if (m.payCap != null) r.cap6 = m.payCap;
    if (!r.paid) { r.paid = true; GS.demoMove(-r.usd); GS.spent(r.usd); }
    paintForm();
    if (early[m.gameId]) { var raw = early[m.gameId]; delete early[m.gameId]; onDraw(raw); }
  }
  function onDraw(raw) {
    var d = W.draw(raw), r = PULL;
    if (r && !r.gameId && d.gameId) { early[d.gameId] = raw; return; }
    if (!r || d.gameId !== r.gameId || r.r) return;
    var m = r.m;
    if (d.stops.length !== m.reels) return;
    /* the window, the lines and the sum worked out here from the stops (the server's own are only compared) */
    var stops = d.stops.map(function (s, i) { return mod(s, m.strips[i].length); }), win = M.slWindow(m, stops), lines = M.slLines(m, win), sc = M.slScatter(m, win);
    var cap6 = r.cap6 != null ? r.cap6 : r.signed6 > 0n ? r.signed6 : null, rp = M.slPayout(r.stake6, m, lines, sc.x100), c = M.capCut(rp, r.stake6, cap6);
    r.r = { stops: stops, window: win, lines: lines, scatters: sc.count, scatterX100: sc.x100, multX100: M.slMultX100(m, lines, sc.x100) };
    r.rule6 = rp; r.pay6 = c.payout; r.closed = bigOn() && !!c.cut; r.cut = bigOn() ? null : K.cutOf(c, cap6); r.capUsd = cap6 != null ? from6(cap6) : null;
    r.phase = 'stop';
    paintKey();
    var auto = !!AUTO;
    rlStop(stops, { gap: m.reels <= 3 ? (auto ? 0.2 : 0.26) : (auto ? 0.12 : 0.17), wait: auto ? 0.4 : 0.6, fast: r.hurry }).then(function () { if (PULL === r) finish(r); });
    if (r.hurry) rlHurry();
  }
  /* a press while the reels turn */
  function hurry() { var r = PULL; if (!r || r.phase === 'said' || r.hurry) return; r.hurry = true; if (r.phase === 'stop') rlHurry(); paintKey(); }
  /* the lines and scatters that paid, each with its cells (reel, row), its words and its money */
  function itemsOf(m, mi, R, stake) {
    var items = R.lines.map(function (l) {
      var cells = [], k, wilds = 0;
      for (k = 0; k < l.count; k++) { cells.push([k, m.lines[l.line][k]]); if (m.wild != null && R.window[m.lines[l.line][k]][k] === m.wild) wilds++; }
      var what = wilds === l.count ? NUMW[l.count] + ' wilds' : NUMW[l.count] + ' ' + symName(mi, l.symbol, l.count);
      return { kind: 'line', line: l.line, symbol: l.symbol, count: l.count, cells: cells, words: what + (m.lines.length > 1 ? ' on line ' + (l.line + 1) : ''), short: what, usd: stake * l.payX100 / (100 * m.lines.length) };
    });
    if (R.scatterX100 > 0) {
      var sc = [];
      R.window.forEach(function (row, k) { row.forEach(function (s, reel) { if (s === m.scatter) sc.push([reel, k]); }); });
      items.push({ kind: 'scatter', count: R.scatters, cells: sc, words: NUMW[R.scatters] + ' ' + symName(mi, m.scatter, R.scatters) + ' anywhere', short: NUMW[R.scatters] + ' ' + symName(mi, m.scatter, R.scatters), usd: stake * R.scatterX100 / 100 });
    }
    /* the largest first: it is the one named, and the first shown */
    items.sort(function (a, b) { return b.usd - a.usd; });
    return items;
  }
  /* every reel is at rest: what paid is drawn, the result is said, the money moves */
  function finish(r) {
    if (r.phase === 'said') return;
    r.phase = 'said';
    /* (a pull on many lines can pay a part of a cent: what is said is the payout to the cent below, the wallet gets the
       whole payout, the record keeps it to the millionth: games2.js) */
    var R = r.r, m = r.m, pay = K.floor6(r.pay6), net = cents(pay - r.usd), items = itemsOf(m, r.mi, R, r.usd);
    K.payDemo(GS, r.pay6);
    var refilled = GS.S.demo && !AUTO && GS.demoRefill(Math.max(r.usd, minBet()));
    var res = words(r, pay, net, items); if (r.closed && !(ST && ST.capped)) { GS.S.paused = true; document.documentElement.classList.add('gm-closed'); }      /* (the house is empty: the table is closed; the next status says so too) */
    var owed = r.cut ? r.cut.owed : 0, big = R.multX100 >= BIG_X100 && net > 0;
    /* (a win the big table's limit cut is said, and shared, at what was PAID: its multiple is the payout over the pull) */
    var wasCut = !!(res.capCut || res.closed);
    P.res = { gameId: r.gameId, mi: r.mi, pay: pay, net: net, usd: r.usd, words: res, cut: r.cut, items: items, mult: wasCut && r.usd > 0 ? Math.floor(pay / r.usd * 100 + 1e-6) / 100 : R.multX100 / 100, at: perf(), big: big, counted: false };
    record(r, pay, net, res, items);
    if (!GS.S.demo) GS.readSoon();
    showWin(items, net <= 0);
    live(res.say);
    if (refilled) GS.say(GS.refillWords(), true, 6000);
    var hold = 0;
    if (net > 0 || owed) {
      var lv = K.bigLevel(R.multX100 / 100), whole = cents(net + owed);
      hold = big ? 2600 : whole >= r.usd * 3 ? 1500 : 1100;
      if (big) {
        var sr = el.casebox.getBoundingClientRect();
        K.burst(sr.left + sr.width / 2, sr.top + sr.height * 0.55, lv);
        K.bigCard(el.stage, '+' + usd(whole), res.capCut ? 'the most a win pays now' : res.closed ? 'everything in the house' : K.xsBig(R.multX100) + ' the pull', lv, 2600);
        K.buzz(Math.max(0.3, lv));
      } else K.buzz(0);
    }
    paintAll();
    if (AUTO) { autoAfter(r, pay, net, hold); return; }
    setTimeout(function () { if (PULL === r) { PULL = null; paintAll(); } }, hold);
  }
  /* the result in plain words. A pull that pays back less than it cost is not a win and is not said as one. */
  function words(r, pay, net, items) {
    var stake = usdShort(r.usd), n = items.length, what = n === 0 ? '' : n === 1 ? items[0].words : items[0].words + ' and ' + (n - 1) + ' more', small = n === 0 ? 'No win' : n === 1 ? items[0].short : items[0].short + ' and ' + (n - 1) + ' more';
    if (r.closed) { var oc = K.owedBig(UNIT, what, r.gameId, pay, null, net); oc.small = small; return oc; }
    if (r.cut) {
      var o = K.owedWords(UNIT, what, r.gameId, r.cut, net);
      o.net = net; o.small = small; o.owed = r.cut.owed;
      return o;
    }
    var say, key, line;
    if (net > 0) { say = what + ': you win ' + usd(net) + '.'; key = 'You win ' + usd(net); line = what + '. You won ' + usd(net) + '.'; }
    else if (pay > 0 && net === 0) { say = what + ': your ' + stake + ' is back.'; key = stake + ' back'; line = what + '. Your ' + stake + ' came back.'; }
    else if (pay > 0) { say = what + ': ' + usd(pay) + ' back of your ' + stake + '.'; key = usd(pay) + ' back'; line = what + '. ' + usd(pay) + ' came back of your ' + stake + '.'; }
    else { say = 'No win: your ' + stake + ' stays with the house.'; key = 'No win'; line = 'No win. The house took ' + usd(r.usd) + '.'; }
    return { say: say, short: say, key: key, line: line, net: net, small: small };
  }
  function record(r, pay, net, res, items) {
    var rec = { gameId: r.gameId, nonce: r.nonce, at: Date.now(), contract: r.contract, usd: r.usd, mi: r.mi, machine: r.m.id, stops: r.r.stops.slice(), multX100: r.r.multX100, pay: pay, pay6: String(r.pay6), net: net,
      commit: r.commit, playerSeed: r.playerSeed, serverSeed: r.serverSeed || '', capUsd: r.capUsd, cut: r.cut, chainCut: r.chainCut || null, what: r.cut ? res.small + ' on a ' + usdShort(r.usd) + ' pull' : '',
      res: { say: res.say, short: res.short, line: res.line, key: res.key, small: res.small, net: net }, isNew: true, v: 1 };
    history.unshift(rec);
    if (history.length > 60) history.length = 60;
    if (rec.cut) OWED.keep(rec);
    paintList();
  }
  function onSettled(m) {
    var r = PULL && PULL.gameId === m.gameId ? PULL : null, rec = history.filter(function (x) { return x.gameId === m.gameId && !x.kept; })[0];
    var chain = m.capped ? { owed: from6(m.capped.shortfall), paid: from6(m.capped.paidProfit), rule: from6(m.capped.ruleProfit) } : null;
    if (r) { r.serverSeed = m.serverSeed; r.chainCut = chain; }
    if (rec) { rec.serverSeed = m.serverSeed; if (chain) rec.chainCut = chain; rec.v++; OWED.update(rec); if (FAIR.sh && FAIR.sh.isOpen && FAIR.id === rec.gameId) fillFair(); paintList(); }
    if (bigOn() && (K.emptied(GS, P, UNIT, m) || K.capSaid(GS, P, UNIT, m))) paintAll();
    var mine = r && r.pay6 != null ? r.pay6 : rec && rec.pay6 != null ? BigInt(rec.pay6) : rec ? BigInt(Math.round(rec.pay * 1000000)) : null;
    if (mine != null && m.payout != null && m.payout !== mine) { GS.say('The server paid ' + usd(from6(m.payout)) + ' for that pull: Fair? shows the check.', false, 9000); if (AUTO) AUTO.stop = 'refused'; }
  }
  function onRefused(m) {
    var r = PULL;
    if (!r || r.gameId || (m.nonce && m.nonce !== r.nonce)) return;
    PULL = null;
    if (r.paid) GS.demoMove(r.usd);
    if (!GS.S.demo) GS.readSoon();
    /* the reels come to rest where they started: nothing was pulled */
    rlStop(RL.reels.map(function (q) { return mod(Math.round(q.p0 != null ? q.p0 : q.p), q.L); }), { gap: 0.05, wait: 0, fast: true });
    rlHurry();
    var why = refusedWords(m.why, m);
    if (AUTO) autoEnd('refused', why); else GS.say(why, false, 9000);
    paintAll();
  }
  function refusedWords(why, m) {
    var w = String(why || '').toLowerCase(), s = st(), c = K.refusedCommon(UNIT, why), most = m && m.maxStake != null ? U.floorCents(from6(G.big ? G.big(m.maxStake) : BigInt(m.maxStake))) : null;
    if (c) return c;
    if (w === 'stake over the maximum') return 'A pull is ' + (s.maxBet != null ? usdShort(from6(s.maxBet)) : 'less') + ' at most. Nothing was taken.';
    if (w.indexOf('the house cannot cover') === 0) return 'The house cannot cover that pull right now' + (most > 0 ? ': the most on this machine is ' + usd(most) : '') + '. Nothing was taken.';
    if (w === 'no such machine') return 'The game server does not know that machine. Nothing was taken.';
    return 'The game server did not take that pull. Nothing left your wallet.';
  }

  /* ==== pulls in a row ==== */
  function stopAt() { var v = P.stopTyped ? Number(P.stopText) : NaN; return v > 0 ? v : cents(Math.max(A.usd, 0) * 10); }
  function autoStart(n) {
    AUTO = { n: n, left: n, done: 0, net: 0, stake: A.usd, over: stopAt(), stop: '', t: 0, w0: GS.isDemoMoney() ? GS.S.bal : null };
    P.auto = null;
    if (!pull()) { AUTO = null; paintAll(); return; }
    paintAll();
  }
  /* a pull of a row has ended: on to the next after a beat, or the row ends and says why */
  function autoAfter(r, pay, net, hold) {
    var a = AUTO;
    /* (the row's sum: in the demo the wallet's own change since the row began, so the two always say the same; live,
       the pulls' results added up) */
    a.done++; a.left--; a.net = a.w0 != null && GS.S.bal != null ? cents(GS.S.bal - a.w0) : cents(a.net + net);
    if (r.cut) a.stop = 'owed';
    else if (net > a.over + 1e-9) a.stop = 'win';
    var beat = Math.max(hold ? Math.min(hold, 1500) : 0, net > 0 ? 900 : pay > 0 ? 520 : 300);
    paintAll();
    a.t = setTimeout(function () {
      if (AUTO !== a) return;
      PULL = null;
      if (a.stop) { autoEnd(a.stop); return; }
      if (a.left <= 0) { autoEnd('done'); return; }
      if (document.hidden) { autoEnd('hidden'); return; }
      var g = GS.gate(), pr = problem();
      if (GS.S.netDown) { autoEnd('net'); return; }
      if (g) { autoEnd('gate'); return; }
      if (pr) { autoEnd(pr.funds ? 'funds' : pr.act === 'setup' ? 'setup' : 'limit', pr.why); return; }
      if (!freeCommit()) { a.t = setTimeout(function () { if (AUTO === a) { if (freeCommit() && pull()) paintAll(); else autoEnd('net'); } }, 700); return; }
      if (!pull()) autoEnd('net');
    }, beat);
  }
  function autoEnd(why, words2) {
    var a = AUTO;
    if (!a) return;
    clearTimeout(a.t);
    AUTO = null;
    if (PULL && PULL.phase === 'said') PULL = null;
    var head = why === 'win' ? 'Stopped at a win over ' + usdShort(a.over) + '. '
      : why === 'owed' ? ''
      : why === 'funds' ? 'Stopped: not enough USDC for the next pull. '
      : why === 'setup' ? 'Stopped: this device\'s set-up is used up. '
      : why === 'limit' ? 'Stopped: ' + (words2 || 'the next pull does not fit right now.') + ' '
      : why === 'refused' ? (words2 ? words2 + ' ' : 'Stopped. ')
      : why === 'net' ? 'Stopped: the connection dropped. '
      : why === 'hidden' ? 'Stopped: the page was put away. '
      : why === 'gate' ? 'Stopped. '
      : why === 'you' ? 'You stopped. ' : '';
    var n = a.done, sum = n + (n === 1 ? ' pull' : ' pulls') + ' of ' + usdShort(a.stake) + ': ' + (a.net > 0 ? 'you won ' + usd(a.net) + ' in all.' : a.net < 0 ? 'you are down ' + usd(-a.net) + ' in all.' : 'you are even.');
    P.auto = why === 'owed' ? null : { text: head + (n ? sum : ''), won: a.net > 0, at: perf() };
    if (GS.S.demo && GS.demoRefill(Math.max(a.stake, minBet()))) GS.say(GS.refillWords(), true, 6000);
    paintAll();
  }
  function autoStop() { var a = AUTO; if (!a) return; a.stop = a.stop || 'you'; hurry(); if (!PULL || PULL.phase === 'said') { clearTimeout(a.t); if (PULL) PULL = null; autoEnd(a.stop); } paintKey(); }

  /* ==== what may be pulled, and why not ==== */
  function problem() {
    var S = GS.S, a = A.usd, s = st(), most = maxStake6();
    if (S.moved) return { key: 'Reload the page', why: S.notice };
    if (S.paused) return { key: 'This table is closed for now', why: 'This table is closed for now.', closed: true };
    if (!(a > 0)) return { key: 'Type an amount', why: '', empty: true };
    if (a < minBet() - 1e-9) return { key: 'The least is ' + usd(minBet()), why: 'A pull is ' + usd(minBet()) + ' at least.' };
    if (s.maxBet != null && b6(a) > s.maxBet) return { key: 'The most is ' + usdShort(from6(s.maxBet)), why: 'A pull is ' + usdShort(from6(s.maxBet)) + ' at most.' };
    /* (a largest pull of 0: not even the smallest fits right now; said as closed for the moment, never as "the most is $0") */
    if (most != null && most <= 0n) return { key: 'Closed for a moment', why: 'Right now the house cannot cover a pull on this machine. It opens again by itself.' };
    if (most != null && b6(a) > most) return { key: 'The most is ' + usdShort(U.floorCents(from6(most))) + ' now', why: 'Right now the house covers a pull of ' + usd(U.floorCents(from6(most))) + ' on this machine.' };
    if (S.bal != null && a > S.bal + 1e-9) return { key: 'Not enough USDC', why: GS.holds() + '.', funds: true };
    if (!(S.demo && !S.walk) && S.account && GS.room() + 1e-9 < a && S.bal != null && S.bal >= a) return { key: 'Set up to play', why: 'This device\'s set-up does not cover ' + usdShort(a) + ' more. One sheet sets it up again.', act: 'setup' };
    return null;
  }
  /* the table's limit at this pull: null when no window can win more than it; else the limit and the top prize in words */
  /* the table that takes a big bet (config contracts.slots2): a win bigger than everything in the house is paid all of it
     and the table closes; nothing is ever owed (the owner, 2026-11-30) */
  function bigOn() { return !!(ST && ST.big); }
  function overCap(usdV) {
    var cap6 = ST ? (bigOn() ? ST.owedAbove : ST.cap) : null, a = usdV == null ? A.usd : usdV, m = mc();
    if (cap6 == null || !(a > 0)) return null;
    /* (the largest window the machine really shows where the page knows it; else the contract's bound on any window) */
    var most = m.largestMultX100 != null ? b6(a) * BigInt(m.largestMultX100) / 100n - b6(a) : M.slMaxProfit(b6(a), m);
    if (most <= cap6) return null;
    var top = a * topX100(m) / 100, what = '';
    if (cents(top - a) > from6(cap6)) what = '(' + NUMW[m.reels].toLowerCase() + ' ' + symName(P.mi, m.top, m.reels) + (m.lines.length > 1 ? ' on a line' : '') + ' pay ' + usdShort(cents(top)) + ')';
    return { cap6: cap6, what: what, full6: most > 0n ? b6(a) * cap6 / most : null };
  }
  function beside() { return !!(el.root && el.root.classList.contains('is-beside')); }
  function chipWhy(v) {
    var S = GS.S, s = st(), most = maxStake6();
    if (v < minBet() - 1e-9) return 'A pull is ' + usd(minBet()) + ' at least.';
    if (s.maxBet != null && b6(v) > s.maxBet) return 'A pull is ' + usdShort(from6(s.maxBet)) + ' at most.';
    if (most != null && most <= 0n) return 'Right now the house cannot cover a pull on this machine. It opens again by itself.';
    if (most != null && b6(v) > most) return 'Right now the house covers a pull of ' + usd(U.floorCents(from6(most))) + ' on this machine.';
    if (S.bal != null && v > S.bal + 1e-9) return GS.holds() + ': not enough for a ' + usdShort(v) + ' pull.';
    return '';
  }

  /* ==== painting ==== */
  function keyState() {
    var S = GS.S, r = PULL, g, pr, a = usdShort(A.usd);
    if (!S.booted) return { label: 'One moment…', busy: true };
    if (S.busy) return { label: S.busy, busy: true };
    if (AUTO) return AUTO.stop ? { label: 'Stopping…', busy: true } : { label: 'Stop · ' + AUTO.left + ' left', act: 'autostop', ghost: true };
    if (r && r.phase !== 'said') return r.hurry ? { label: 'Stopping…', busy: true } : { label: 'Stop', act: 'hurry', ghost: true };
    if (r && r.phase === 'said' && (P.res.net > 0 || P.res.cut)) return { label: P.res.words.key, said: 'won', act: 'again' };
    if ((g = GS.gate())) return { label: g.label, act: g.act, busy: !!g.busy, why: g.why || '' };
    if (S.netDown) return { label: 'Reconnecting…', busy: true };
    if ((pr = problem())) return { label: pr.key, dis: !pr.act, act: pr.act, why: pr.why || '', empty: !!pr.empty };
    if (!freeCommit()) return { label: 'One moment…', busy: true };
    return { label: P.spins > 1 ? 'Pull ' + P.spins + ' × ' + a : (P.res ? 'Pull again ' : 'Pull ') + a, act: 'pull' };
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
    var S = GS.S, s = S.say, text = '', cls = '', share = false, owe = false, oc, R = P.res, m = mc();
    if (s) { text = s.text; cls = s.ok ? 'is-ok' : 'is-bad'; }
    else if (AUTO) {
      text = ['Pull ', h('b', null, String(Math.min(AUTO.n, AUTO.done + 1))), ' of ' + AUTO.n + '. ', AUTO.net > 0 ? 'Up ' : AUTO.net < 0 ? 'Down ' : 'Even', AUTO.net ? h('b', null, usd(Math.abs(AUTO.net))) : '', ' so far.'];
      cls = AUTO.net > 0 ? 'is-won' : 'is-ok';
    }
    else if (R && R.cut && (PULL || perf() - R.at < 120000)) { text = window.innerWidth < 375 ? R.words.short : R.words.say; cls = 'is-won'; owe = true; }
    else if (P.auto && perf() - P.auto.at < 120000) { text = P.auto.text; cls = P.auto.won ? 'is-won' : 'is-ok'; }
    else if (R && (PULL || perf() - R.at < 60000)) { text = R.words.say; cls = R.net > 0 ? 'is-won' : 'is-ok'; share = R.net > 0 && R.mult >= 5; }
    else if (P.why) { text = P.why; cls = 'is-bad'; }
    else if (GS.gate() && (text = GS.setupWords())) cls = 'is-ok';      /* (the key asks for the set-up: the line says what that is) */
    else if (!beside() && (oc = overCap())) { text = bigOn() ? K.owedAboveNodes(oc.cap6, oc.full6, ST && ST.capped) : K.capNodes(UNIT, oc.cap6, oc.what); cls = 'is-cap'; }
    else if ((text = GS.setupWords())) cls = 'is-ok';
    else if (S.notice) { text = S.notice; cls = 'is-ok'; }
    else if (S.booted && !GS.gate() && A.usd > 0) {
      text = P.spins > 1 ? [h('b', null, String(P.spins)), ' pulls of ' + usdShort(A.usd) + ' in a row: ', h('b', null, usdShort(cents(P.spins * A.usd))), ' in all at most.']
        : m.lines.length > 1 ? [h('b', null, usdShort(A.usd)), ' a pull plays ' + m.lines.length + ' lines' + (A.usd >= 0.1 * m.lines.length ? ' of ' + K.usd6(A.usd / m.lines.length) : '') + '.'] : '';
      cls = 'is-ok';
    }
    el.say.textContent = '';
    add(el.say, text);
    el.say.className = 'sm-say gm-say ' + cls + (owe ? ' is-owed' : '');
    show(el.share, share && !owe && !AUTO && !!window.ConfettiShare);
    show(el.owe, owe && !AUTO);
    K.fitCapLine(el.say, R);      /* (a capped result: two lines at most, whatever the screen and the amounts) */
  }
  /* under the reels: at rest what the machine is; after a pull what it showed */
  function paintSaid() {
    var n = el.said, R = P.res, m = mc(), spinning = PULL && PULL.phase !== 'said', k;
    if (spinning) { k = 'spin'; if (n._k !== k) { n._k = k; n.textContent = ''; n.className = 'sl-said is-none'; } return; }
    if (R && R.mi === P.mi && (PULL || AUTO || perf() - R.at < 90000)) {
      var w = RL.win, it = w && w.cur >= 0 ? R.items[w.cur] : null, owed = R.cut ? R.cut.owed : 0, whole = cents(R.net + owed);
      k = 'res|' + R.gameId + '|' + (w ? w.cur : '');
      if (n._k === k) return;
      var first = n._k !== 'res|' + R.gameId + '|-1' && String(n._k || '').indexOf('res|' + R.gameId + '|') !== 0;
      n._k = k; n.textContent = '';
      if (!R.items.length) { n.className = 'sl-said is-none'; add(n, h('i', null, 'No win')); return; }
      n.className = 'sl-said';
      var words2 = it ? it.words : R.items.length === 1 ? R.items[0].words : R.words.small, amt = h('b', whole > 0 ? null : 'is-back', '');
      add(n, [h('i', null, words2), amt]);
      if (it && R.items.length > 1 && !K.wasCut(R)) { txt(amt, K.usd6(it.usd)); amt.className = 'is-back'; return; }
      if (whole > 0) {
        if (first && !R.counted) { R.counted = true; K.countUp(amt, 0, whole, R.big ? 1300 : whole >= R.usd * 3 ? 800 : 480, function (v) { return '+' + usd(v); }); }
        else txt(amt, '+' + usd(whole));
      } else txt(amt, R.pay >= R.usd ? usdShort(R.usd) + ' back' : usd(R.pay) + ' back');
      return;
    }
    k = 'rest|' + P.mi + '|' + topX100(m);
    if (n._k === k) return;
    n._k = k; n.textContent = ''; n.className = 'sl-said is-rest';
    add(n, NUMW[m.reels] + ' ' + symName(P.mi, m.top, m.reels) + (m.lines.length > 1 ? ' on a line' : '') + ' pay ' + K.xsBig(topX100(m)) + ' the pull');
  }
  function tabSub(m) { return m.lines.length === 1 ? '1 line' : m.lines.length + ' lines'; }
  function buildTabs() {
    el.pick.textContent = '';
    el.tabs = M.MACHINES.map(function (m, i) {
      var w = ART.world(i), b = btn(null, [ART.node(i, m.top, 30), h('span', null, [h('b', null, w.short), h('i', null, tabSub(m))])], function () { setMachine(i); });
      b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', w.name + ': ' + m.reels + ' reels, ' + linesWord(m));
      el.pick.appendChild(b);
      return b;
    });
  }
  function paintTabs() { var lock = busy(); (el.tabs || []).forEach(function (b, i) { b.setAttribute('aria-pressed', i === P.mi ? 'true' : 'false'); b.disabled = lock && i !== P.mi; }); }
  function paintForm() {
    var S = GS.S, pr = problem(), oc = beside() ? overCap() : null, s = st(), lock = busy(), most = maxStake6(), m = mc();
    el.root.classList.toggle('is-playing', lock);
    var top = most != null ? from6(most) : null;
    if (top != null && S.bal != null) top = Math.min(top, S.bal);
    A.paint(lock, top != null && top >= minBet() ? U.floorCents(top) : null);
    el.amt.classList.toggle('is-bad', !!(A.touched && !lock && !(A.usd > 0)));
    /* pulls in a row */
    Array.prototype.forEach.call(el.spinChips.children, function (b) { b.setAttribute('aria-pressed', Number(b.getAttribute('data-n')) === P.spins ? 'true' : 'false'); b.disabled = lock; });
    el.spins.disabled = lock; el.spinsBox.classList.toggle('is-on', P.spins > 1);
    if (document.activeElement !== el.spins && el.spins.value !== String(P.spins)) el.spins.value = String(P.spins);
    show(el.stopRow, P.spins > 1);
    el.stop.disabled = lock;
    if (!P.stopTyped && document.activeElement !== el.stop) { var d = stopAt(); el.stop.value = d > 0 ? (Math.abs(d - Math.round(d)) < 0.005 ? String(Math.round(d)) : d.toFixed(2)) : ''; }
    el.cap.textContent = '';
    if (oc) add(el.cap, bigOn() ? K.owedAboveNodes(oc.cap6, oc.full6, ST && ST.capped) : K.capNodes(UNIT, oc.cap6, oc.what));
    show(el.cap, !!oc);
    var lk = [s.maxBet, most, S.minBet, P.mi, m.lines.length].join('|');
    if (lk !== P.lineKey) {
      P.lineKey = lk;
      el.line.textContent = '';
      if (most != null && most <= 0n) add(el.line, ['A pull is ', h('b', null, usd(minBet())), ' at least. Right now the house cannot cover one on this machine.']);
      else add(el.line, ['A pull from ', h('b', null, usd(minBet())), ' to ', h('b', null, most != null ? usd(U.floorCents(from6(most))) : s.maxBet != null ? usdShort(from6(s.maxBet)) : '$1,000'), ' on this machine' + (most != null && s.maxBet != null && most < s.maxBet ? ' right now.' : '.')]);
    }
    GS.walletLine(el.wallet, pr && pr.funds ? 'Not enough for a ' + usdShort(A.usd) + ' pull.' : '');
  }
  var ROWS = new WeakMap();
  function paintList() {
    K.paintLive(GS, el.liveDot, el.liveWord);
    K.paintRows(el.list, history, rowFor, 'Your pulls show here, each with its check.', ROWS);
  }
  function rowFor(r) {
    var owed = r.cut ? (r.chainCut || r.cut).owed : 0, w = ART.world(r.mi);
    var node = btn('gm-row' + (r.isNew ? ' is-new' : '') + (owed ? ' is-owed' : ''), [h('span', 'gm-row-t', [h('b', null, 'You · ' + usd(r.usd) + ' · ' + w.short), h('i', null, r.res.small + (owed ? ' · pull ' + r.gameId : ''))]),
      h('span', 'gm-row-r', [h('b', r.net > 0 || owed ? 'sm-up' : 'sm-mute', r.net > 0 || owed ? '+' + usd(cents(r.net + owed)) : r.net < 0 ? (r.pay > 0 ? usd(r.pay) + ' back' : 'Lost ' + usd(-r.net)) : 'Even'), owed ? h('i', 'g4-owed', usd(owed) + ' owed by hand') : h('i', null, 'pull ' + r.gameId)]), h('span', 'gm-row-go', '›')], function () { openFair(r.gameId); });
    node.setAttribute('aria-label', 'Pull ' + r.gameId + ' on ' + w.name + ': ' + r.res.small + (owed ? ', ' + usd(owed) + ' owed by hand' : '') + '. Check it');
    return node;
  }
  function live(s) { txt(el.live, s); }
  function paintAll() {
    if (!GS.S.booted) { paintKey(); return; }
    GS.paintTop(); GS.paintMode(); paintTabs(); paintForm(); paintKey(); paintSay(); paintSaid();
    GS.gameLink(el.gameLink); K.more(el.root, el.main);
  }
  function setMachine(i) {
    if (busy() || i === P.mi || !M.MACHINES[i]) return;
    if (PULL) PULL = null;
    P.mi = i; lsSet(LS.machine, String(i)); P.res = null; P.auto = null; P.lineKey = '';
    rlSetMachine(i, restStops(mc(i)));
    GS.say('');
    paintAll(); fit();
    if (PAYS.sh && PAYS.sh.isOpen) { PAYS.mi = i; fillPays(); }
  }

  /* ==== the page's fit: the machine keeps its size (its width decides it); on a phone too short to show the amount whole
     over the bar, the amount begins under the bar, a short scroll away; the row of "stop at a win over" (it comes with
     pulls in a row, under the quick keys) is whole over the bar or begins under it, never cut by its edge ==== */
  function fit() {
    if (!RL.cv) return;
    var cb = el.casebox;
    if (cb.style.maxWidth) { cb.style.maxWidth = ''; cb.style.marginLeft = ''; cb.style.marginRight = ''; }
    rlLayout();
    var f = el.form, sr = el.stopRow;
    if (f.style.marginTop) f.style.marginTop = '';
    if (sr.style.marginTop) sr.style.marginTop = '';
    if (window.innerWidth >= 1280) return;
    var sc = el.main.scrollTop, bar = el.cta.getBoundingClientRect().top, ft = f.getBoundingClientRect().top + sc, kb = el.chips.getBoundingClientRect().bottom + sc;
    /* every betting place on the screen at once (the owner, 2026-11-30): the machine is drawn narrower (its height
       follows its width) until the quick amounts end over the bar; only a screen too short for a 240 px machine scrolls */
    for (var tries = 0; tries < 5 && kb > bar - 6 && RL.H > 24 && RL.W > 240; tries++) {
      var want = Math.max(240, Math.floor(RL.W * (RL.H - 24 - (kb - (bar - 6)) - 4) / (RL.H - 24)));
      if (want >= RL.W) break;
      cb.style.maxWidth = want + 'px'; cb.style.marginLeft = 'auto'; cb.style.marginRight = 'auto';
      rlLayout();
      ft = f.getBoundingClientRect().top + sc; kb = el.chips.getBoundingClientRect().bottom + sc;
    }
    if (ft < bar - 4 && kb > bar - 6) { f.style.marginTop = Math.round(bar - ft + 14 + (parseFloat(getComputedStyle(f).marginTop) || 0)) + 'px'; return; }
    if (sr.offsetParent !== null) {
      var r = sr.getBoundingClientRect();
      if (r.top + sc < bar - 2 && r.bottom + sc > bar - 6) sr.style.marginTop = Math.round(bar - (r.top + sc) + 10 + (parseFloat(getComputedStyle(sr).marginTop) || 0)) + 'px';
    }
  }

  /* ==== the paytable: what this machine pays at this pull, its lines, its real return ==== */
  var PAYS = { sh: null, mi: 0 };
  function openPays() { var sh = PAYS.sh || (PAYS.sh = GS.sheet('Pays')); PAYS.mi = P.mi; fillPays(); sh.open(); }
  function pc(e6, d) { return e6 == null ? '' : (e6 / 10000).toFixed(d == null ? 2 : d) + '%'; }
  function fillPays() {
    var sh = PAYS.sh, mi = PAYS.mi, m = mc(mi), w = ART.world(mi), a = A.usd > 0 ? A.usd : 1, cap6 = ST ? (bigOn() ? ST.owedAbove : ST.cap) : null, capU = cap6 != null ? from6(cap6) : null, L = m.lines.length, anyOver = false;
    /* (the capped table: a marked win is shown as it is PAID at this pull, the pull and the most a win pays now) */
    var capShow = bigOn() && !!(ST && ST.capped) && capU != null;
    function paidAt(v, over) { return over && capShow ? a + capU : v; }
    txt(sh.title, 'What it pays'); sh.body.textContent = ''; sh.foot.textContent = '';
    var tabs = h('div', 'sl-ptabs');
    M.MACHINES.forEach(function (mm, i) { var b = btn(null, ART.world(i).short, function () { PAYS.mi = i; fillPays(); sh.body.scrollTop = 0; }); b.setAttribute('aria-pressed', i === mi ? 'true' : 'false'); tabs.appendChild(b); });
    add(sh.body, tabs);
    add(sh.body, h('p', 'sm-fine', w.name + ': ' + NUMW[m.reels].toLowerCase() + ' reels, ' + linesWord(m) + '. A pull of ' + usd(a) + (L > 1 ? ' plays every line for ' + K.usd6(a / L) + '.' : ' plays the line across the middle.')));
    /* the machine's real numbers */
    var facts = h('div', 'sl-facts');
    if (m.returnE6 != null) add(facts, h('div', null, [h('span', null, 'Pays back'), h('b', null, pc(m.returnE6)), h('i', null, 'of what is pulled, over many pulls')]));
    if (m.hitE6 != null) add(facts, h('div', null, [h('span', null, 'Pays something'), h('b', null, Math.round(m.hitE6 / 10000) + ' in 100'), h('i', null, 'pulls' + (L > 1 ? ', often less than the pull cost' : ''))]));
    add(sh.body, facts);
    /* what a line pays at this pull: one row a symbol, one column a run */
    var runs = [], k, s;
    for (k = 1; k <= m.reels; k++) if (m.pays.some(function (p, sy) { return sy !== m.wild && sy !== m.scatter && p[k - 1] > 0; })) runs.push(k);
    var tbl = h('table', 'sl-pay'), head = h('tr', null, [h('th', null, 'On a line')].concat(runs.map(function (n) { return h('th', null, n + ' in a row'); })));
    add(tbl, h('thead', null, head));
    var body = h('tbody');
    for (s = m.pays.length - 1; s >= 0; s--) {
      if (s === m.wild || s === m.scatter || !m.pays[s].some(function (v) { return v > 0; })) continue;
      var row = h('tr', null, h('td', null, h('div', 'sl-symcell', [ART.node(mi, s, 30), h('span', null, symName(mi, s, 1))])));
      runs.forEach(function (n) {
        var x = m.pays[s][n - 1], v = a * x / (100 * L), over = capU != null && x > 0 && cents(v - a) > capU;
        if (over) anyOver = true;
        /* (to the fraction it pays: three of a kind on ten lines of 10 cents pay $0.225, said so) */
        add(row, h('td', x > 0 ? (over ? 'is-over' : null) : 'is-none', x > 0 ? K.usd6(paidAt(v, over)) : '·'));
      });
      add(body, row);
    }
    add(tbl, body);
    add(sh.body, h('h3', 'sm-label sl-h', 'A line pays, at ' + usd(a) + ' a pull'));
    add(sh.body, tbl);
    /* the symbols that are not line pictures, and how a line pays: each with its picture where it has one */
    var notes = h('div', 'sl-notes');
    function note(sym, text) { add(notes, h('div', 'sl-note', [sym == null ? h('span', 'sl-notemark', '·') : ART.node(mi, sym, 30), h('p', null, text)])); }
    if (m.wild != null) note(m.wild, 'The wild stands for any picture on a line' + (m.scatter != null ? ' (not the ' + symName(mi, m.scatter, 1) + ')' : '') + '. A line of wilds only pays as ' + symName(mi, m.top, 2) + '.');
    if (m.scatter != null && m.scatterPays.length) {
      var sp = [];
      m.scatterPays.forEach(function (x, n) { if (x > 0) { var v = a * x / 100, over = capU != null && cents(v - a) > capU; if (over) anyOver = true; sp.push(n + (n === m.scatterPays.length - 1 && m.reels * m.rows > n ? ' or more' : '') + ' pay ' + K.usd6(paidAt(v, over))); } });
      note(m.scatter, symName(mi, m.scatter, 2).replace(/^./, function (c) { return c.toUpperCase(); }) + ' pay anywhere in the window, whatever the lines show: ' + sp.join(', ') + '.');
    }
    if (m.pays[0] && !m.pays[0].some(function (v) { return v > 0; })) note(0, 'The ' + symName(mi, 0, 1) + ' pays nothing.');
    note(null, 'A line pays from the left reel: the same picture on reel 1, reel 2 and on, with no gap. Each line pays its one best run; every line that pays is added up.');
    add(sh.body, notes);
    if (anyOver) add(sh.body, h('p', 'sm-fine gm-line g4-cap', capShow ? ['The marked ones are bigger by the rules. At this pull each is paid ', h('b', null, usdShort(U.floorCents(capU))), ' on top of the pull: the most a win pays right now.']
      : bigOn() ? ['The marked ones, at this pull, are more than the house holds: such a win is paid everything in the house, and the table closes.'] : K.capNodes(UNIT, cap6, '(the marked ones, at this pull)')));
    /* the lines, drawn */
    if (L > 1) {
      add(sh.body, h('h3', 'sm-label sl-h', 'The ' + L + ' lines'));
      var box = h('div', 'sl-lines');
      m.lines.forEach(function (ln, i) { var f = h('figure'); f.innerHTML = lineSvg(m, ln); add(f, h('figcaption', null, String(i + 1))); box.appendChild(f); });
      add(sh.body, box);
    }
    add(sh.body, h('p', 'sm-fine gm-limit', 'These numbers are the machine\'s own: the contract holds its reels and its pays, they never change, and it works out its own return. Fair? shows where every reel stopped and lets anyone work it out again.'));
  }
  function lineSvg(m, ln) {
    var cw = 14, ch = 12, gp = 2, Wd = m.reels * cw + (m.reels - 1) * gp, Hd = m.rows * ch + (m.rows - 1) * gp, out = '', r, k, pts = [];
    for (r = 0; r < m.reels; r++) for (k = 0; k < m.rows; k++) out += '<rect x="' + (r * (cw + gp)) + '" y="' + (k * (ch + gp)) + '" width="' + cw + '" height="' + ch + '" rx="2.5" fill="' + (ln[r] === k ? '#2a2520' : '#e8dec8') + '"/>';
    for (r = 0; r < m.reels; r++) pts.push((r * (cw + gp) + cw / 2) + ',' + (ln[r] * (ch + gp) + ch / 2));
    return '<svg viewBox="-1 -1 ' + (Wd + 2) + ' ' + (Hd + 2) + '" aria-hidden="true" focusable="false">' + out + '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#fdfaf3" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>';
  }

  /* ==== Fair?: the stops worked out again here, from the two seeds ==== */
  var FAIR = { sh: null, id: '' };
  function openFair(id) {
    var sh = FAIR.sh || (FAIR.sh = GS.sheet('Fair'));
    var done = history.filter(function (r) { return !!r.serverSeed; });
    FAIR.id = id && done.some(function (r) { return r.gameId === id; }) ? id : done.length ? done[0].gameId : '';
    fillFair(); sh.open();
  }
  function windowNode(mi, win) {
    var box = h('div', 'sl-win');
    win.forEach(function (row) { var line = h('div'); row.forEach(function (s) { line.appendChild(ART.node(mi, s, 30)); }); box.appendChild(line); });
    return box;
  }
  function fillFair() {
    var sh = FAIR.sh, done = history.filter(function (x) { return !!x.serverSeed; }), i = -1, k, r;
    for (k = 0; k < done.length; k++) if (done[k].gameId === FAIR.id) i = k;
    r = i >= 0 ? done[i] : null;
    txt(sh.title, 'Is it fair?'); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', 'Where every reel stops is fixed before you press. Before each pull the game server picks a secret number and shows you its fingerprint (the commit). Your browser adds a secret number of its own, and the two together give each reel its stop. The server cannot change its number after seeing yours, and it cannot know yours before it commits. When the pull ends it shows its number, and your browser works the stops out again, here:'));
    if (!r) add(sh.body, h('div', 'gm-fairbox', h('div', 'gm-fairrow', [h('span', null, 'No pull to check yet'), h('i', null, 'A pull\'s numbers are shown the moment it ends. Pull once and its check shows here.')])));
    else {
      var m = mc(r.mi), stake6 = BigInt(Math.round(r.usd * 100)) * 10000n, cap6 = r.capUsd != null ? b6(r.capUsd) : null, R = M.slPull(r.serverSeed, r.playerSeed, m, stake6, cap6), mine = K.cutOf(R.cut, cap6);
      var same = R.stops.join(',') === r.stops.join(','), payOk = r.pay6 != null ? String(R.payout) === String(r.pay6) : Math.abs(from6(R.payout) - r.pay) < 0.005, commitOk = G.commitOf(r.serverSeed) === String(r.commit).toLowerCase(), all = commitOk && same && payOk;
      var box = h('div', 'gm-fairbox'), owedNow = r.cut ? (r.chainCut || r.cut).owed : 0, L = m.lines.length;
      add(box, h('div', 'gm-fairrow', [h('span', null, 'Pull ' + r.gameId + ' · ' + usd(r.usd) + ' on ' + ART.world(r.mi).name.toLowerCase()), h('div', 'gm-fairbig', [h('b', null, r.net > 0 || owedNow ? '+' + usd(cents(r.net + owedNow)) : r.net < 0 ? '−' + usd(-r.net) : 'Even'), h('span', all ? 'is-yes' : 'is-no', all ? '✓ worked out again, the same' : '✗ not the same')])]));
      K.fairCapRows(UNIT, box, r, mine, function (rec, now) { OWED.open(rec, now); });
      K.fairSeeds(G, box, r, 'pull');
      var cmp = h('dl', 'gm-cmp', [h('dt', null, 'You saw'), h('dd', null, 'stops ' + r.stops.join(' · ')), h('dt', null, 'Worked out'), h('dd', null, 'stops ' + R.stops.join(' · ')), h('dt', null, 'The window'), h('dd', null, windowNode(r.mi, R.window))]);
      itemsOf(m, r.mi, R, r.usd).forEach(function (it) { add(cmp, [h('dt', null, it.kind === 'line' ? 'Line ' + (it.line + 1) : 'Anywhere'), h('dd', null, it.short + ': ' + K.usd6(it.usd))]); });
      var sumX = R.lines.reduce(function (a2, l) { return a2 + l.payX100; }, 0) + L * R.scatterX100;
      add(cmp, [h('dt', null, 'The sum'), h('dd', null, usd(r.usd) + ' × ' + sumX + ' / ' + (100 * L) + ' = ' + K.usd6(R.rulePayout))]);
      add(cmp, [h('dt', null, ''), h('dd', same && payOk ? 'is-yes' : 'is-no', same ? (payOk ? '✓ the same stops, and the same ' + K.usd6(R.payout) + ' paid' + (owedNow ? ', ' + usd(owedNow) + ' owed by hand' : '') : '✗ the same stops, but the sum pays ' + K.usd6(R.payout)) : '✗ not the same stops')]);
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The stops'), h('i', null, 'Reel r stops at keccak256(the server\'s number, yours, 0, r), as a number, modulo the length of its strip (' + m.strips.map(function (s) { return s.length; }).join(', ') + '). The window shows the strip from that stop down. The pull\'s own number is no part of the sum: the order pulls are opened in changes nothing.'), cmp]));
      add(sh.body, box);
      add(sh.body, K.fairNav(sh, done, i, function (id) { FAIR.id = id; fillFair(); }, 'pull'));
    }
    var rules = h('div', 'gm-rules'), list = h('ul');
    add(list, h('li', null, 'Three machines, each with its own reels and pays, held by the contract and never changed. A pull turns every reel of the one you chose; each reel stops by its own draw.'));
    add(list, h('li', null, 'A line pays its run from the left reel; every line that pays is added up. The pull is split evenly over the machine\'s lines.'));
    M.MACHINES.forEach(function (mm, i2) { if (mm.returnE6 != null) add(list, h('li', null, ART.world(i2).name + ' pays back ' + pc(mm.returnE6) + ' of what is pulled, counted over every stop its reels can make' + (mm.hitE6 != null ? '; ' + Math.round(mm.hitE6 / 10000) + ' pulls in 100 pay something' : '') + '. The house keeps the rest.')); });
    add(list, h('li', null, 'The reels turn and stop the same way whatever is coming. Nothing is slowed down to look like a near win, and a pull that pays back less than it cost is not called a win.'));
    if (bigOn() && ST.capped) add(list, h('li', null, K.capRule('', ST, 'pull') + ' Nothing is cut from your pull.'));
    else if (bigOn() && ST.owedAbove != null) add(list, h('li', null, 'A win is paid in full while the house holds it (it holds ' + usdShort(from6(ST.owedAbove)) + ' now); a win bigger than that is paid everything in the house, and the table closes. Nothing is cut from your stake.'));
    else if (ST && ST.cap != null) add(list, h('li', null, 'The table’s limit: the contract pays up to ' + usdShort(from6(ST.cap)) + ' of profit on one pull (a pull keeps the limit it was made with). A bigger win is owed in full: the contract records it for good, and confetti pays it directly. Nothing is cut from your stake or a smaller win.'));
    add(rules, [h('h3', null, 'The rules, as the contract has them'), list]);
    add(sh.body, rules);
    add(sh.body, h('p', 'sm-fine gm-limit', 'The honest limit: a pull needs no trust at all once it is made. Nobody can change where the reels stop after you sign it, and anyone can check every pull.'));
    add(sh.body, K.fairLinks(GS));
  }

  /* ==== the controls ==== */
  function go() {
    var k = P.key || {};
    if (k.act === 'autostop') { autoStop(); return; }
    if (k.act === 'hurry') { hurry(); return; }
    if (k.busy) return;
    A.touched = true;
    if (k.act === 'again') { if (PULL && PULL.phase === 'said') PULL = null; }
    var g = GS.gate();
    if (g) { if (g.act) GS.press(g.act); paintAll(); return; }
    var pr = problem();
    if (pr) { if (pr.act) GS.press(pr.act); paintAll(); return; }
    if (!freeCommit() || GS.S.netDown || PULL) { paintAll(); return; }
    P.auto = null;
    if (P.spins > 1) autoStart(P.spins); else { pull(); }
  }
  function setSpins(n, fromField) {
    n = Math.max(1, Math.min(50, Math.round(Number(n) || 1)));
    P.spins = n;
    if (!fromField) el.spins.value = String(n);
    GS.say(''); paintAll(); fit();
  }
  function shareWin() {
    var R = P.res;
    if (!R || !(R.net > 0) || !window.ConfettiShare) return;
    window.ConfettiShare.open({ sym: 'SLOTS', side: 'long', sideWord: ART.world(R.mi).short.toUpperCase(), lev: Math.round(R.mult * 100) / 100, margin: R.usd, pnl: R.net, account: GS.S.demo ? '' : GS.S.account,
      lines: ['Slots', ART.world(R.mi).name + ': ' + R.words.small + '.', 'Fully onchain on hyperliquid'] }, { key: 'slots:' + R.gameId + ':' + R.usd, title: 'Share your win' });
  }
  function onStatus(raw) {
    ST = M.readStatus2('slots', raw); P.lineKey = '';
    /* the machines are the server's: if they are not the ones this page drew, it draws them again */
    if (ST.machines && ST.machines.length && !busy() && M.setMachines(ST.machines)) {
      if (!M.MACHINES[P.mi]) P.mi = 0;
      ART.reset(); buildTabs(); rlSetMachine(P.mi, restStops(mc())); P.res = null;
    }
    paintAll();
  }
  function onFrame(m, raw) {
    if (m.t === 'next') { paintKey(); return; }
    if (m.t === 'status') { onStatus(raw); return; }
    if (m.t === 'opened') { onOpened(m); return; }
    if (m.t === 'draw') { onDraw(raw); return; }
    if (m.t === 'refused') { onRefused(m); return; }
    if (m.t === 'settled') { onSettled(m); return; }
  }
  function wire() {
    el.go.addEventListener('click', go);
    el.casebox.addEventListener('click', function () { if (AUTO) return; hurry(); });
    el.share.addEventListener('click', shareWin);
    el.owe.addEventListener('click', function () { var R = P.res, rec = R ? history.filter(function (r) { return r.gameId === R.gameId; })[0] : null; if (rec && rec.cut) OWED.open(rec, true); });
    el.fair.addEventListener('click', function () { openFair(''); });
    el.fair2.addEventListener('click', function () { openFair(''); });
    el.pays.addEventListener('click', openPays);
    Array.prototype.forEach.call(el.spinChips.children, function (b) { b.addEventListener('click', function () { if (!busy()) setSpins(b.getAttribute('data-n')); }); });
    el.spins.addEventListener('input', function () { var v = el.spins.value.replace(/[^0-9]/g, ''); if (v !== el.spins.value) el.spins.value = v; if (v !== '') setSpins(v, true); });
    el.spins.addEventListener('blur', function () { el.spins.value = String(P.spins); });
    el.spins.addEventListener('focus', function () { try { el.spins.select(); } catch (e) { /* fine */ } });
    el.stop.addEventListener('input', function () {
      var v = el.stop.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1').replace(/^(\d*\.\d{0,2}).*$/, '$1');
      if (v !== el.stop.value) el.stop.value = v;
      P.stopText = v; P.stopTyped = v !== '' && Number(v) > 0;
    });
    el.stop.addEventListener('blur', function () { if (!P.stopTyped) paintForm(); });
    el.stop.addEventListener('focus', function () { try { el.stop.select(); } catch (e) { /* fine */ } });
    el.main.addEventListener('scroll', function () { K.more(el.root, el.main); }, { passive: true });
    window.addEventListener('resize', function () { fit(); K.more(el.root, el.main); });
    if (window.ResizeObserver) new ResizeObserver(function () { if (Math.abs((el.casebox.clientWidth || 0) - RL.W) > 1) fit(); }).observe(el.casebox);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) rlDraw(perf()); });
  }
  function boot() {
    ['root:slRoot', 'main:slMain', 'stage:slStage', 'casebox:slCase', 'reels:slReels', 'said:slSaid', 'live:slLive', 'pick:slPick', 'form:slForm', 'cta:slCta', 'amt:slAmt', 'amount:slAmount', 'most:slMost', 'chips:slChips',
      'spins:slSpins', 'spinsBox:slSpinsBox', 'spinChips:slSpinChips', 'stopRow:slStopRow', 'stop:slStop', 'cap:slCap', 'line:slLine', 'wallet:slWallet', 'list:slList', 'liveDot:slLiveDot', 'liveWord:slLiveWord', 'gameLink:slGameLink',
      'fair:slFair', 'fair2:slFair2', 'pays:slPays', 'say:slSay', 'share:slShare', 'owe:slOwe', 'go:slGo']
      .forEach(function (p) { var kv = p.split(':'); el[kv[0]] = document.getElementById(kv[1]); });
    var q = null; try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
    var mq = q && q.get('machine') != null && q.get('machine') !== '' ? Number(q.get('machine')) : Number(lsGet(LS.machine) || 0);
    P.mi = M.MACHINES[mq] ? mq : 0;
    lsSet(LS.machine, String(P.mi));
    GS = GSM.create({
      game: 'slots', cap: 'slots3', big: 'slots2', prefix: 'sl', name: 'Slots', page: 'slots.html', unit: 'pull', units: 'pulls', choice: 'pull',
      amount: function () { return A ? A.usd : 1; }, onFrame: onFrame, onChange: paintAll, onStart: function () { OWED.restore(history, revive); paintAll(); paintList(); fit(); }, openFair: function () { openFair(''); }, onResize: fit,
      onAccount: function () { history = []; OWED.restore(history, revive); paintList(); }
    });
    UNIT.GS = GS; OWED = new K.Owed(UNIT);
    A = new K.Amount({ box: el.amt, input: el.amount, chips: el.chips, most: el.most, store: LS.amt, def: 1, GS: GS, onChange: function () { P.auto = null; paintAll(); }, why: chipWhy, busy: busy, mostWhy: function () { return 'The most a pull may be on this machine right now.'; } });
    /* the demo's switch ?cap=1 shows a prize the table's limit cuts: at a pull where it does */
    if (q && q.get('demo') === '1' && q.get('cap') === '1') A.set(P.mi === 2 ? '25' : '500');
    var tk = K.tokens(el.root);
    ART.reset({ font: tk.font, fontB: tk.fontB });
    RL.cv = el.reels; RL.c = RL.cv.getContext('2d');
    buildTabs();
    rlSetMachine(P.mi, restStops(mc()));
    wire();
    fit();
    paintAll(); paintList();
    try { document.fonts.ready.then(function () { ART.reset(); buildTabs(); paintTabs(); fit(); }); } catch (e) { /* fine */ }
    GS.boot();
  }
  function revive(x) {
    if (!x || !x.gameId || !x.cut || !Array.isArray(x.stops)) return null;
    return { gameId: String(x.gameId), nonce: '', at: x.at || 0, contract: x.contract, usd: Number(x.usd) || 0, mi: Number(x.mi) || 0, machine: Number(x.machine) || 0, stops: x.stops, multX100: Number(x.multX100) || 0, pay: Number(x.pay) || 0, net: Number(x.net) || 0,
      commit: x.commit || '', playerSeed: x.playerSeed || '', serverSeed: x.serverSeed || '', capUsd: x.capUsd, cut: x.cut, chainCut: x.chainCut || null, what: x.what || '', res: x.res || { say: '', line: '', key: '', small: '' }, v: 1 };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
