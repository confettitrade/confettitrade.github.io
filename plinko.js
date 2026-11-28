/* confetti_ — plinko.js
   The plinko page (plinko.html, plinko.css, games.css): a peg board drawn in ink on the paper, a ball dropped through it,
   the slot it lands in paying its multiplier. One key under the thumb: Drop.

   The ball's path is the game's, exactly: bounce j goes right when bit j of the game's first draw is 1 (GAMES_SPEC 2;
   gamesmath.js plinkoBits). The page draws that path and nothing else: a fall from the chute, a moment on each peg, a hop
   to the next row with the weight a real ball has, a squash where it lands; no physics engine that could disagree with the
   result. The tables are gamesmath.js's (the contract's constants): every multiplier on the page comes from there.

   The socket is gamesession.js's (live: the game server; demo: gamesdemo.js in the page): a signed bet carries the commit
   the server gave for this ball and a seed of the browser's own; the draw comes back; the ball falls; "settled" shows the
   server's seed, and the page checks the sum the moment it lands (Fair?). Several balls can be in the air: the auto count
   drops one after another, each its own signed bet, and stops on a press, on a low wallet, and says so.

   The frame: one canvas, drawn only while something on it moves. Pegs, tags and balls are small pictures made once per
   size (sprites), so ten balls in the air cost what one does. */
(function () {
  'use strict';

  var G = window.ConfettiGamesMath, GSM = window.ConfettiGameSession, U = GSM.util, W = G.WIRE.plinko;
  var h = U.h, add = U.add, btn = U.btn, txt = U.txt, show = U.show, usd = U.usd, usdShort = U.usdShort, perf = U.perf, lsGet = U.lsGet, lsSet = U.lsSet, reduced = U.reduced;
  var LS = { amt: 'confetti.plinko.amount', rows: 'confetti.plinko.rows', risk: 'confetti.plinko.risk', balls: 'confetti.plinko.balls' };
  var QUICK = [1, 5, 10, 25, 50, 100], BALLS = [1, 10, 25, 50], GAP_MS = 300, KEEP = 12;
  var INKS = ['#2e7a4c', '#b44855', '#9a6400', '#2a2520', '#8a7f66'];
  var RISK_WORD = ['Low', 'Medium', 'High'];

  function xs(x100) { return (x100 % 100 === 0 ? String(x100 / 100) : x100 % 10 === 0 ? (x100 / 100).toFixed(1) : (x100 / 100).toFixed(2)) + 'x'; }
  function from6(v) { return Number(v) / 1e6; }

  var el = {}, GS = null;
  var P = { rows: 16, risk: 1, text: '5', usd: 5, ballsText: '1', balls: 1, touched: false, seq: 0, last: null, sayAt: 0, inflight: 0 };
  var balls = [], history = [], landings = { 8: [], 12: [], 16: [] }, auto = null, lastDrop = -1e9, usedCommits = {};

  /* ==== the board: geometry, sprites, the frame ==== */
  var B = { cv: null, c: null, W: 0, H: 0, dpr: 1, R: 16, dx: 20, dy: 17, cx: 0, top: 0, pegR: 2.6, ballR: 6, tagY: 0, tagH: 20, tagW: 18, col: null, font: 'sans-serif', fontB: 'sans-serif',
    peg: null, pegOff: 0, tags: [], tagsHit: [], ballS: {}, raf: 0, last: 0, hits: {}, anim: [], labels: [], fade: 0 };
  function tokens() {
    var cs = getComputedStyle(el.root);
    function v(n, d) { var s = cs.getPropertyValue(n).trim(); return s || d; }
    B.col = { ink: v('--ink', '#2a2520'), muted: v('--ink-muted', '#5f564b'), faint: v('--ink-faint', '#7a7060'), rule: v('--rule', '#d4cbba'), ruleS: v('--rule-strong', '#b8ad92'),
      pos: v('--pos', '#2e7a4c'), posT: v('--sm-pos-t', '#27693f'), negT: v('--sm-neg-t', '#a33d4a'), page: v('--page', '#f4ecd8'), raised: v('--raised', '#faf6ed'), sunken: v('--sunken', '#e8dec8'), rim: '#8a7f66' };
    B.font = v('--font-ui', 'sans-serif'); B.fontB = v('--font-brand', 'sans-serif');
  }
  function fit() {
    var r = el.stage.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1);
    if (!r.width || !r.height) return;
    B.W = r.width; B.H = r.height; B.dpr = dpr;
    var pw = Math.round(r.width * dpr), ph = Math.round(r.height * dpr);
    if (B.cv.width !== pw || B.cv.height !== ph) { B.cv.width = pw; B.cv.height = ph; }
    layout();
    kick();
  }
  /* where every peg, slot and tag is for this many rows, at this size */
  function layout() {
    var R = B.R = P.rows, Wd = B.W, Hd = B.H;
    var dxW = (Wd - 8) / (R + 1.3), dxH = (Hd - 8) / ((R + 1.45) * 0.86 + 0.95);
    var dx = Math.max(10, Math.min(dxW, dxH, 46)), dy = dx * 0.86;
    B.dx = dx; B.dy = dy; B.cx = Wd / 2;
    B.pegR = Math.max(2.1, Math.min(3.7, dx * 0.12)); B.ballR = Math.max(4.6, Math.min(10, dx * 0.28));
    B.tagH = Math.round(Math.max(17, Math.min(30, dx * 0.92))); B.tagW = Math.max(12, dx - (dx > 26 ? 4 : 2.5));
    var used = (R + 1.45) * dy + B.tagH + 4;
    B.top = Math.round(Math.max(4, (Hd - used) * 0.35) + 1.25 * dy);
    B.tagY = Math.round(rowY(R - 1) + dy * 1.2);
    sprites();
  }
  function rowY(j) { return B.top + j * B.dy; }
  function pegX(j, i) { return B.cx + (i - (j + 2) / 2) * B.dx; }
  function slotX(k) { return B.cx + (k - B.R / 2) * B.dx; }
  /* a canvas of its own for a small picture, drawn once at the screen's density */
  function sprite(w, hh, draw) {
    var cv = document.createElement('canvas'), d = B.dpr;
    cv.width = Math.ceil(w * d); cv.height = Math.ceil(hh * d);
    var c = cv.getContext('2d'); c.scale(d, d); draw(c);
    cv._w = w; cv._h = hh;
    return cv;
  }
  function rr(c, x, y, w, hh, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + hh, r); c.arcTo(x + w, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  /* a tag's shade: quiet in the middle, ink at the edges */
  function tagLook(k) {
    var d = Math.abs(k - B.R / 2) / (B.R / 2);
    if (d > 0.86) return { face: B.col.ink, rim: '#0f0d0b', ink: B.col.page };
    if (d > 0.62) return { face: '#3a332c', rim: '#0f0d0b', ink: '#f1e8d2' };
    if (d > 0.38) return { face: B.col.raised, rim: B.col.ink, ink: B.col.ink };
    if (d > 0.16) return { face: B.col.raised, rim: B.col.rim, ink: B.col.ink };
    return { face: B.col.page, rim: B.col.ruleS, ink: B.col.faint };
  }
  function sprites() {
    var pr = B.pegR, pad = Math.ceil(pr + 5);
    B.pegOff = pad;
    B.peg = sprite(pad * 2, pad * 2, function (c) {
      c.save(); c.shadowColor = 'rgba(42, 37, 32, 0.34)'; c.shadowBlur = pr * 1.4 + 1.5; c.shadowOffsetX = pr * 0.28; c.shadowOffsetY = pr * 0.5;
      c.beginPath(); c.arc(pad, pad, pr, 0, 6.2832); c.fillStyle = B.col.ink; c.fill(); c.restore();
      c.beginPath(); c.arc(pad - pr * 0.32, pad - pr * 0.36, pr * 0.34, 0, 6.2832); c.fillStyle = 'rgba(255, 255, 255, 0.22)'; c.fill();
    });
    var t = G.plinkoTable(B.R, P.risk), k;
    B.tags = []; B.tagsHit = [];
    var tw = B.tagW, th = B.tagH, lip = 2, T = typeFor(t, tw, th);
    for (k = 0; k <= B.R; k++) {
      (function (k) {
        var label = T.x ? xs(t[k]) : xs(t[k]).replace(/x$/, ''), look = tagLook(k);
        function draw(c, lk) {
          c.fillStyle = lk.rim; rr(c, 0.5, 0.5 + lip, tw - 1, th - 1, Math.min(6, th * 0.28)); c.fill();
          c.fillStyle = lk.face; c.strokeStyle = lk.rim; c.lineWidth = 1; rr(c, 0.5, 0.5, tw - 1, th - 1, Math.min(6, th * 0.28)); c.fill(); c.stroke();
          c.font = T.font; c.fillStyle = lk.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, tw / 2, th / 2 + 0.5);
        }
        B.tags.push(sprite(tw, th + lip + 1, function (c) { draw(c, look); }));
        B.tagsHit.push(sprite(tw, th + lip + 1, function (c) { draw(c, t[k] >= 100 ? { face: B.col.pos, rim: '#1c4a2e', ink: '#fff' } : { face: B.col.ink, rim: '#0f0d0b', ink: B.col.page }); }));
      })(k);
    }
    B.ballS = {};
    /* the board at rest: the chute the balls come from, every peg, every tag */
    var po = B.pegOff;
    B.still = sprite(B.W, B.H, function (c) {
      var cy0 = rowY(0) - B.dy * 1.25, cw = B.ballR + 3.5, j, i, k2;
      c.strokeStyle = B.col.ink; c.lineWidth = 1.6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(B.cx - cw, cy0 - B.dy * 0.55); c.lineTo(B.cx - cw, cy0 + B.ballR * 0.4); c.moveTo(B.cx + cw, cy0 - B.dy * 0.55); c.lineTo(B.cx + cw, cy0 + B.ballR * 0.4); c.stroke();
      for (j = 0; j < B.R; j++) for (i = 0; i < j + 3; i++) c.drawImage(B.peg, pegX(j, i) - po, rowY(j) - po, B.peg._w, B.peg._h);
      for (k2 = 0; k2 <= B.R; k2++) c.drawImage(B.tags[k2], slotX(k2) - B.tagW / 2, B.tagY, B.tags[k2]._w, B.tags[k2]._h);
    });
  }
  /* one type for every tag of a board, so they read as one row: the site's Söhne, with its x, when every multiplier
     fits at a readable size; else the same without the x; else Söhne's narrow cut (a board of sixteen rows on a phone) */
  function typeFor(t, tw, th) {
    var c = B.c, labels = t.map(xs), room = tw - 4;
    function fits(face, wt, x) {
      var fs = Math.min(14, th * 0.6);
      for (; fs >= 10; fs -= 0.5) {
        c.font = wt + ' ' + fs + 'px ' + face;
        if (labels.every(function (s) { return c.measureText(x ? s : s.replace(/x$/, '')).width <= room; })) return { font: wt + ' ' + fs + 'px ' + face, x: x, fs: fs };
      }
      return null;
    }
    /* the first that reads at 12 px or more; else the largest of them (a narrow cut a size up reads better than the wide
       one at its smallest) */
    var narrow = '"Soehne Schmal", ' + B.font;
    var all = [fits(B.font, '700', true), fits(B.font, '700', false), fits(narrow, '600', true), fits(narrow, '600', false)].filter(Boolean), best = null;
    all.forEach(function (o) { if (!best || (best.fs < 12 && o.fs > best.fs + 0.75)) best = o; });
    return best || { font: '600 9px ' + narrow, x: false };
  }
  /* what a landing paid, set once as a small picture (its words, a paper edge round them) and only moved after */
  function labelSprite(L) {
    var fs = L.big ? 16 : 13, font = '700 ' + fs + 'px ' + B.font, c0 = B.c, tw;
    c0.save(); c0.font = font; tw = c0.measureText(L.text).width; c0.restore();
    var w = Math.ceil(tw + 8), hh = fs + 8, base = fs + 4;
    var sp = sprite(w, hh, function (c) {
      c.font = font; c.textAlign = 'center'; c.textBaseline = 'bottom'; c.lineJoin = 'round';
      c.lineWidth = 4; c.strokeStyle = B.col.page; c.strokeText(L.text, w / 2, base);
      c.fillStyle = L.win ? B.col.posT : B.col.muted; c.fillText(L.text, w / 2, base);
    });
    sp._tw = tw; sp._base = base;
    return sp;
  }
  function ballSprite(ink) {
    if (B.ballS[ink]) return B.ballS[ink];
    var r = B.ballR, pad = Math.ceil(r + 4);
    return (B.ballS[ink] = sprite(pad * 2, pad * 2, function (c) {
      c.save(); c.shadowColor = 'rgba(42, 37, 32, 0.32)'; c.shadowBlur = 3; c.shadowOffsetX = 0.6; c.shadowOffsetY = 1.6;
      c.beginPath(); c.arc(pad, pad, r, 0, 6.2832); c.fillStyle = ink; c.fill(); c.restore();
      /* paper: a lit edge above, a cut edge below, the punch's slight cup */
      var g = c.createRadialGradient(pad - r * 0.35, pad - r * 0.45, r * 0.1, pad, pad, r);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.30)'); g.addColorStop(0.55, 'rgba(255, 255, 255, 0.06)'); g.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
      c.beginPath(); c.arc(pad, pad, r, 0, 6.2832); c.fillStyle = g; c.fill();
      c.beginPath(); c.arc(pad, pad, r - 0.6, 0, 6.2832); c.strokeStyle = 'rgba(255, 255, 255, 0.18)'; c.lineWidth = 0.8; c.stroke();
    }));
  }

  /* ---- a ball's path: the seed's bounces, timed as a ball with weight falls ---- */
  function buildPath(b) {
    var R = b.rows, bits = b.bits, g = 392 * B.dx / 1e6, rr2 = (B.pegR + B.ballR) * 0.95, segs = [], k = 0, j, t = 0;
    var spare = BigInt(b.h) >> 32n;                                  /* the draw's bits past the path vary each hop a little */
    function vary(n) { var v = Number((spare >> BigInt(n * 4)) & 15n); return v / 15; }
    function contact(jj, kk, side) { return { x: B.cx + (2 * kk - jj) * B.dx / 2 + side * 0.3 * rr2, y: rowY(jj) - rr2 * 0.94 }; }
    function hop(p0, p1, height, kind) {
      var v0 = Math.sqrt(2 * g * Math.max(0.5, height)), T = (v0 + Math.sqrt(v0 * v0 + 2 * g * (p1.y - p0.y))) / g;
      segs.push({ t0: t, t1: t + T, kind: kind || 'hop', x0: p0.x, y0: p0.y, x1: p1.x, y1: p1.y, v0: v0, g: g });
      t += T;
    }
    var start = { x: B.cx, y: rowY(0) - B.dy * 1.25 };
    var c0 = contact(0, 0, bits[0] ? 1 : -1);
    hop(start, c0, 0.5, 'fall');
    for (j = 0; j < R; j++) {
      var side = bits[j] ? 1 : -1, at = contact(j, k, side);
      segs.push({ t0: t, t1: t + 26, kind: 'rest', x0: at.x, y0: at.y, peg: [j, k + 1], hit: t });
      t += 26;
      k += bits[j];
      var nx = j < R - 1 ? contact(j + 1, k, bits[j + 1] ? 1 : -1) : { x: slotX(k), y: B.tagY - B.ballR - 0.5 };
      hop(at, nx, B.dy * (0.17 + 0.14 * vary(j)), j < R - 1 ? 'hop' : 'drop');
    }
    var land = { x: slotX(k), y: B.tagY - B.ballR - 0.5 };
    segs.push({ t0: t, t1: t + 40, kind: 'rest', x0: land.x, y0: land.y, land: true, hit: t });
    t += 40;
    hop(land, land, B.dy * 0.12, 'hop');
    segs.push({ t0: t, t1: t + 200, kind: 'sink', x0: land.x, y0: land.y });
    t += 200;
    b.segs = segs; b.dur = t; b.landT = segs[segs.length - 3].t0; b.si = 0;
  }
  function ballAt(b, tm) {
    var s = b.segs, i = b.si;
    while (i < s.length - 1 && tm > s[i].t1) i++;
    b.si = i;
    var q = s[i], u = Math.max(0, Math.min(tm, q.t1) - q.t0);
    if (q.kind === 'rest' || q.kind === 'sink') return { x: q.x0, y: q.y0, sq: q.kind === 'rest' ? 1 - u / (q.t1 - q.t0) * 0.5 : 0, sink: q.kind === 'sink' ? u / (q.t1 - q.t0) : 0 };
    var T = q.t1 - q.t0;
    return { x: q.x0 + (q.x1 - q.x0) * u / T, y: q.y0 - q.v0 * u + 0.5 * q.g * u * u, sq: Math.max(0, 0.5 - u / 70), sink: 0 };
  }

  /* ---- the frame: drawn only while something moves ---- */
  function kick() { if (!B.raf) { B.last = perf(); B.raf = requestAnimationFrame(frame); } }
  function frame(now) {
    B.raf = 0;
    var busy = draw(now);
    if (busy) B.raf = requestAnimationFrame(frame);
  }
  function draw(now) {
    var c = B.c, Wd = B.W, Hd = B.H, R = B.R, col = B.col, busy = false, j, i, k;
    if (!c || !Wd) return false;
    c.setTransform(B.dpr, 0, 0, B.dpr, 0, 0); c.clearRect(0, 0, Wd, Hd);
    var still = reduced(), fade = B.fade && now - B.fade < 220 ? (now - B.fade) / 220 : 1;
    if (fade < 1) busy = true;
    c.globalAlpha = fade;
    var cy0 = rowY(0) - B.dy * 1.25;
    /* the balls' progress since the last frame: the pegs they touched nod */
    balls.forEach(function (b) {
      if (b.state !== 'fall') return;
      var tm = now - b.t0;
      b.segs.forEach(function (s) { if (s.peg && s.hit <= tm && s.hit > (b.seen == null ? -1 : b.seen)) B.hits[s.peg[0] + ':' + s.peg[1]] = b.t0 + s.hit; });
      b.seen = tm;
    });
    /* the board at rest (the chute, every peg, every tag), drawn once per size into its own layer; a peg that nods or a
       tag that stamps is lifted out of it (its square cleared to the paper) and drawn where it is this frame */
    if (B.still) { c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(B.still, 0, 0); c.setTransform(B.dpr, 0, 0, B.dpr, 0, 0); }
    var pegS = B.peg, off = B.pegOff, hk;
    for (hk in B.hits) {
      var a = now - B.hits[hk];
      if (a >= 170) { delete B.hits[hk]; continue; }
      var jj = +hk.slice(0, hk.indexOf(':')), ii = +hk.slice(hk.indexOf(':') + 1), x = pegX(jj, ii), y = rowY(jj), dn = (1 - a / 170);
      dn = dn * dn * Math.min(1.8, B.pegR * 0.55); busy = true;
      c.clearRect(x - off, y - off, off * 2, off * 2);
      c.drawImage(pegS, x - off, y - off + dn, pegS._w, pegS._h);
    }
    /* where the last balls landed: small dots over the slots, the newest darkest */
    var land = landings[R] || [], cnt = {};
    for (k = land.length - 1; k >= 0; k--) {
      var s0 = land[k], n = cnt[s0] = (cnt[s0] || 0) + 1;
      if (n > 4) continue;
      var age = land.length - 1 - k;
      c.beginPath(); c.arc(slotX(s0), B.tagY - 6 - (n - 1) * 5.2, Math.max(1.6, Math.min(2.6, B.dx * 0.1)), 0, 6.2832);
      c.fillStyle = age === 0 ? col.ink : age < 4 ? col.muted : col.ruleS; c.fill();
    }
    /* a tag a ball just landed in lifts and stamps */
    for (k = 0; k <= R; k++) {
      var an = B.anim[k];
      if (!an) continue;
      var e = now - an.t0, dy = 0, sp = B.tags[k];
      if (e < 110) dy = -5 * Math.sin(e / 110 * Math.PI / 2);
      else if (e < 190) dy = -5 + 7 * ((e - 110) / 80) * ((e - 110) / 80);
      else if (e < 420) dy = 2 * (1 - (e - 190) / 230);
      if (e < 900) { sp = e > 110 && e < 760 ? B.tagsHit[k] : sp; busy = true; } else B.anim[k] = null;
      c.clearRect(slotX(k) - B.tagW / 2, B.tagY, sp._w, sp._h);
      c.drawImage(sp, slotX(k) - B.tagW / 2, B.tagY + dy, sp._w, sp._h);
    }
    /* the balls */
    var wk = 0;
    for (k = 0; k < balls.length; k++) {
      var b = balls[k], sprB = ballSprite(b.ink), pad = sprB._w / 2;
      if (b.state === 'wait') {
        /* a ball waits in the chute for its block; the next ones queue above it */
        if (wk < 3) {
          var wob = still ? 0 : Math.sin((now - b.born) / 170) * 0.8;
          c.save(); c.globalAlpha = fade * (wk === 0 ? 1 : wk === 1 ? 0.8 : 0.55);
          c.drawImage(sprB, B.cx - pad, cy0 - pad - 1 + wob - wk * (2 * B.ballR + 1.5), sprB._w, sprB._h); c.restore();
        }
        wk++;
        busy = true;
        continue;
      }
      if (b.state !== 'fall') continue;
      var tm2 = now - b.t0;
      if (still) tm2 = b.dur + 1;
      if (tm2 >= b.landT && !b.landed) landed(b, now);
      if (tm2 >= b.dur) { b.state = 'gone'; continue; }
      var p = ballAt(b, tm2), sx = 1 + 0.16 * p.sq, sy = 1 - 0.16 * p.sq, al = 1 - p.sink;
      if (p.sink) { sx = sy = 1 - 0.55 * p.sink; }
      c.save(); c.globalAlpha = fade * al; c.translate(p.x, p.y + (p.sink ? p.sink * 4 : 0)); c.scale(sx, sy);
      c.drawImage(sprB, -pad, -pad, sprB._w, sprB._h); c.restore();
      busy = true;
    }
    var had = balls.length;
    balls = balls.filter(function (x) { return x.state !== 'gone'; });
    if (had && !balls.length) setTimeout(paintAll, 0);
    /* what a landing paid, rising from its tag */
    B.labels = B.labels.filter(function (L) { return now - L.t0 < 1300; });
    B.labels.forEach(function (L) {
      var e = (now - L.t0) / 1300, yy = B.tagY - 10 - 26 * (1 - (1 - e) * (1 - e)), sp = L.sp || (L.sp = labelSprite(L));
      var lx = Math.max(sp._tw / 2 + 4, Math.min(Wd - sp._tw / 2 - 4, L.x));
      c.globalAlpha = fade * (e < 0.7 ? 1 : (1 - e) / 0.3);
      c.drawImage(sp, lx - sp._w / 2, yy - sp._base, sp._w, sp._h);
      busy = true;
    });
    c.globalAlpha = 1;
    return busy;
  }

  /* ==== a ball ==== */
  /* a commit the server gave and no ball of this page has used (plinko keeps up to ten: one per ball, never twice) */
  function freeCommit() { var c = GS.S.commits || [], i; for (i = 0; i < c.length; i++) if (!usedCommits[c[i]]) return c[i]; return null; }
  function drop() {
    var stake6 = BigInt(Math.round(P.usd * 1e6)), nonce = GS.nextNonce(), seed = GS.playerSeed(), commit = freeCommit(), who = GS.me();
    if (!commit) return false;
    var bet = { player: who, stake: stake6, rows: P.rows, risk: P.risk, commit: commit, playerSeed: seed, nonce: nonce };
    bet.sig = GS.sign('bet', bet);
    var b = { id: ++P.seq, nonce: String(nonce), gameId: '', stake6: stake6, usd: P.usd, rows: P.rows, risk: P.risk, commit: commit, playerSeed: seed, ink: INKS[P.seq % INKS.length],
      state: 'wait', born: perf(), landed: false, paid: false };
    if (!GS.send(W.bet(bet))) { GS.say('The connection dropped. That ball was not dropped.', false, 5000); return false; }
    usedCommits[commit] = true;
    balls.push(b); lastDrop = perf(); P.inflight = U.cents(P.inflight + P.usd);
    kick();
    return true;
  }
  /* the open took the stake (plinko: opened and settled in one transaction, so the path follows at once) */
  function onOpened(m) {
    var b = balls.filter(function (x) { return x.nonce === m.nonce; })[0];
    if (!b || b.paid) return;
    b.gameId = m.gameId; b.paid = true;
    P.inflight = Math.max(0, U.cents(P.inflight - b.usd));
    GS.demoMove(-b.usd); GS.spent(b.usd);
    paintForm();
    if (early[m.gameId]) { var r = early[m.gameId]; delete early[m.gameId]; onDraw(r); }
  }
  var early = {};
  function onDraw(raw) {
    var d = W.draw(raw), b = balls.filter(function (x) { return d.gameId && x.gameId === d.gameId; })[0];
    /* a ball's draw that came before its "opened": kept until the ball has its number (a server may not send in order) */
    if (!b && d.gameId && balls.some(function (x) { return x.state === 'wait' && !x.gameId; })) { early[d.gameId] = raw; var ks = Object.keys(early); if (ks.length > 30) delete early[ks[0]]; return; }
    if (!b || b.state !== 'wait') return;
    var bits = d.pathBits != null ? G.pathOf(d.pathBits, b.rows) : d.path.split('').map(function (ch) { return ch === 'R' ? 1 : 0; });
    if (bits.length !== b.rows) return;
    b.bits = bits; b.pathBits = d.pathBits != null ? d.pathBits : bits.reduce(function (a, x, j) { return a + (x ? Math.pow(2, j) : 0); }, 0);
    b.slot = bits.reduce(function (a, x) { return a + x; }, 0); b.x100 = G.plinkoTable(b.rows, b.risk)[b.slot];
    b.payout6 = G.plinkoPay(b.stake6, b.rows, b.risk, b.slot);
    b.h = G.keccakHex('0x' + G.word(b.gameId || 0) + G.word(b.pathBits));      /* (the small variety of each hop, the same every time this ball is drawn) */
    if (b.rows !== P.rows) { b.state = 'gone'; landedNow(b); return; }      /* (a board changed under it: said, not drawn) */
    buildPath(b);
    b.state = 'fall'; b.t0 = perf();
    kick(); paintKey(); paintSay();
    autoNext();
  }
  /* the ball is in its slot: the tag stamps, the money moves, the line says it */
  function landed(b, now) {
    b.landed = true;
    B.anim[b.slot] = { t0: now };
    var pay = from6(b.payout6), win = b.x100 >= 100, profit = U.cents(pay - b.usd);
    if (win && profit > 0) B.labels.push({ x: slotX(b.slot), t0: now, text: '+' + usdShort(profit), win: true, big: b.x100 >= 1000 });      /* a win rises from its tag; the rest the tag says */
    landedNow(b);
    if (navigator.vibrate && b.x100 >= 1000 && !reduced()) { try { navigator.vibrate(14); } catch (e) { /* no buzz here */ } }
  }
  function landedNow(b) {
    b.landed = true;
    var L = landings[b.rows] || (landings[b.rows] = []);
    L.push(b.slot); if (L.length > KEEP) L.shift();
    GS.demoMove(from6(b.payout6));
    if (GS.S.demo && GS.demoRefill(P.usd) && !auto) GS.say('Your demo wallet ran dry, so it was filled again: $100.00 of pretend money.', true, 6000);
    record(b);
    P.last = b; P.sayAt = perf();
    if (auto) { auto.landed++; auto.paid += from6(b.payout6); }
    if (!GS.S.demo) GS.readSoon();
    live(xs(b.x100) + '. ' + (b.x100 >= 100 ? 'You win ' + usd(from6(b.payout6) - b.usd) : usd(from6(b.payout6)) + ' back') + '.');
    paintAll();
  }
  function record(b) {
    var r = history.filter(function (x) { return x.gameId === b.gameId && x.nonce === b.nonce; })[0];
    if (!r) { r = { gameId: b.gameId, nonce: b.nonce, rows: b.rows, risk: b.risk, usd: b.usd, stake6: b.stake6, commit: b.commit, playerSeed: b.playerSeed, pathBits: b.pathBits, bits: b.bits, slot: b.slot, x100: b.x100, payout6: b.payout6, serverSeed: b.serverSeed || '', at: Date.now(), isNew: true }; history.unshift(r); }
    if (history.length > 40) history.length = 40;
    paintList();
  }
  function onSettled(m) {
    var b = balls.filter(function (x) { return x.gameId === m.gameId; })[0], r = history.filter(function (x) { return x.gameId === m.gameId; })[0];
    if (b) b.serverSeed = m.serverSeed;
    if (r) { r.serverSeed = m.serverSeed; if (FAIR.sh && FAIR.sh.isOpen && FAIR.id === r.gameId) fillFair(); }
    /* a payout the page did not work out the same way is said at once (it never happens when the seeds are honest) */
    if (b && b.payout6 != null && m.payout != null && m.payout !== b.payout6) GS.say('The server paid ' + usd(from6(m.payout)) + ' for that ball: Fair? shows the check.', false, 9000);
  }
  function onRefused(m) {
    var b = balls.filter(function (x) { return x.nonce === m.nonce && x.state === 'wait'; })[0];
    if (!b) return;
    b.state = 'gone';
    if (!b.paid) P.inflight = Math.max(0, U.cents(P.inflight - b.usd)); else GS.demoMove(b.usd);
    if (!GS.S.demo) GS.readSoon();
    var w = refusedWords(m.why, m.maxStake);
    if (auto) stopAuto(w); else GS.say(w, false, 9000);
    paintAll();
  }
  /* the game server's reasons (GAMES_SPEC_ADDENDA.md H), in the page's words. Nothing was taken in any of them. */
  function refusedWords(why, most) {
    var w = String(why || '').toLowerCase();
    if (w === 'stake under the minimum') return 'That is under the least a ball may be. Nothing was taken.';
    if (w === 'stake over the maximum') return 'That is over the most a ball may be right now. Nothing was taken.';
    if (w === 'stake over the largest win') return 'On this table a ball may be ' + (most != null ? usd(from6(most)) : 'smaller') + ' at most. Nothing was taken.';
    if (w === 'no such table') return 'That table is not one the game has. Nothing was taken.';
    if (w.indexOf('unknown commit') === 0 || w === 'commit already used') return 'That ball crossed another on its way. Nothing was taken: press again.';
    if (w === 'too many balls at once') return 'Too many balls at once. Wait for these to land. Nothing was taken.';
    if (w === 'the game is paused') return 'The table is paused for a moment. Nothing was taken.';
    if (w === 'the house cannot cover this game now: try a smaller stake') return 'The house cannot cover that ball right now: try a smaller amount. Nothing was taken.';
    if (w === 'no session key' || w === 'session expired' || w === 'signature does not match your session key') return 'This device\'s set-up has ended. Set up to play again. Nothing was taken.';
    if (w === 'session budget used up') return 'This device has staked all it was set up for. Set up to play again. Nothing was taken.';
    if (w === 'not enough usdc') return 'Your wallet does not hold enough USDC for that ball. Nothing was taken.';
    if (w === 'usdc approval too low') return 'The game may no longer take that much USDC from your wallet. Set up to play again. Nothing was taken.';
    if (w === 'the chain refused the bet' || w === 'try again') return 'That ball could not go in just now. Nothing was taken: press again.';
    return 'The game server did not take that ball. Nothing left your wallet.';
  }

  /* ---- the auto count: one ball after another, each its own signed bet ---- */
  function startAuto() {
    auto = { total: P.balls, dropped: 0, landed: 0, paid: 0, staked: 0, stopped: false, why: '' };
    GS.say('');
    autoNext();
  }
  function autoNext() {
    if (!auto || auto.stopped) return;
    if (auto.dropped >= auto.total) return;
    var pr = problem();
    if (pr) { stopAuto(pr.funds ? 'your wallet would not cover the next ' + usdShort(P.usd) + '.' : pr.why || pr.key); return; }
    if (!freeCommit() || waitingN() >= 3) { clearTimeout(auto.t); auto.t = setTimeout(autoNext, 120); return; }      /* the next commit brings the next ball */
    var wait = GAP_MS - (perf() - lastDrop);
    if (wait > 0) { clearTimeout(auto.t); auto.t = setTimeout(autoNext, wait); return; }
    if (drop()) { auto.dropped++; auto.staked += P.usd; }
    paintKey(); paintSay();
  }
  function stopAuto(why) {
    if (!auto) return;
    auto.stopped = true; auto.why = why || ''; clearTimeout(auto.t);
    paintKey(); paintSay();
  }
  function autoDone() { return auto && (auto.stopped || auto.dropped >= auto.total) && !balls.some(function (b) { return b.state === 'wait' || (b.state === 'fall' && !b.landed); }); }

  /* ==== what may be dropped, and why not ==== */
  /* the most a ball may be on this table: the edge's multiplier times the stake may win maxWin at most */
  function tableMost() {
    var S = GS.S, ms = S.status && S.status.maxStakes, top = G.plinkoTable(P.rows, P.risk)[0], m;
    if (ms && ms[P.rows] && ms[P.rows][P.risk] != null) return from6(ms[P.rows][P.risk]);      /* the server's own, per table (ADDENDA C.3) */
    if (S.maxWin == null || top <= 100) return S.maxBet;
    m = from6(G.plinkoMaxStake6(P.rows, P.risk, Math.round(S.maxWin * 1e6)));
    return S.maxBet == null ? m : Math.min(S.maxBet, m);
  }
  function waitingN() { return balls.filter(function (b) { return b.state === 'wait'; }).length; }
  function problem() {
    var S = GS.S, pr;
    if (P.inflight > 0 && S.bal != null) { var keep = S.bal; S.bal = U.cents(S.bal - P.inflight); pr = GS.problem(P.usd, 0); S.bal = keep; }      /* balls on their way count already */
    else pr = GS.problem(P.usd, 0);
    if (pr) return pr;
    var most = tableMost(), top = G.plinkoTable(P.rows, P.risk)[0];
    if (most != null && P.usd > most + 1e-9 && most < (S.maxBet || Infinity)) return { key: 'The most is ' + usdShort(most), why: 'On this table a ball may be ' + usd(most) + ' at most: the edge pays ' + xs(top) + ', and one game may win ' + usdShort(S.maxWin) + '.', field: true };
    if (!(S.demo && !S.walk) && S.account && GS.room() + 1e-9 < P.usd && S.bal != null && S.bal >= P.usd) return { key: 'Set up to play', why: 'This device\'s set-up does not cover ' + usdShort(P.usd) + ' more. One sheet sets it up again.', act: 'setup' };
    return null;
  }

  /* ==== painting ==== */
  function paintKey() {
    var S = GS.S, k = el.go, label = 'One moment…', cls = 'is-primary', dis = false, busy = false, why = '', g, pr;
    if (!S.booted) busy = true;
    else if (S.busy) { label = S.busy; busy = true; }
    else if (auto && !auto.stopped && auto.dropped < auto.total) { label = 'Stop · ' + (auto.total - auto.dropped) + ' to go'; cls = 'is-ghost'; }
    else if ((g = GS.gate())) { label = g.label; busy = !!g.busy; why = g.why || ''; }
    else if (S.netDown) { label = 'Reconnecting…'; busy = true; }
    else if ((pr = problem())) { label = pr.key; dis = !pr.act; why = pr.why && (!pr.field || P.touched) ? pr.why : ''; }
    else if (!freeCommit()) { label = waitingN() ? 'Dropping…' : 'One moment…'; busy = true; }
    else label = P.balls > 1 ? 'Drop ' + P.balls + ' × ' + usdShort(P.usd) : 'Drop ' + usdShort(P.usd);
    txt(k, label);
    k.className = 'sm-btn gm-go ' + cls + (busy ? ' is-busy' : '') + (label.length > 22 ? ' is-long' : '');
    k.disabled = dis;
    if (busy) k.setAttribute('aria-busy', 'true'); else k.removeAttribute('aria-busy');
    P.why = why;
  }
  function paintSay() {
    var S = GS.S, s = S.say, text = '', cls = '', L = P.last, share = false;
    if (s) { text = s.text; cls = s.ok ? 'is-ok' : 'is-bad'; }
    else if (auto && (auto.stopped || auto.dropped >= auto.total) && autoDone()) {
      var back = U.cents(auto.paid);
      text = (auto.stopped && auto.landed < auto.total ? 'Stopped after ' + auto.landed + ' of ' + auto.total + (auto.why ? ': ' + auto.why : '.') + ' ' : auto.landed + ' balls. ') + usdShort(auto.staked) + ' in, ' + usdShort(back) + ' back.';
      cls = back > auto.staked ? 'is-won' : 'is-ok';
    }
    else if (auto && !auto.stopped) { text = 'Ball ' + Math.max(1, auto.dropped) + ' of ' + auto.total + (auto.landed ? ' · ' + usdShort(U.cents(auto.paid)) + ' back so far' : '') + '.'; cls = 'is-ok'; }
    else if (L && perf() - P.sayAt < 120000) {
      var pay = from6(L.payout6), profit = U.cents(pay - L.usd);
      text = L.x100 >= 100 ? xs(L.x100) + ': you win ' + usd(profit) + '.' : xs(L.x100) + ': ' + usd(pay) + ' back.';
      cls = L.x100 >= 100 && profit > 0 ? 'is-won' : 'is-ok';
      share = L.x100 >= 1000;
    }
    else if (P.why) { text = P.why; cls = 'is-bad'; }
    else if ((text = GS.setupWords())) cls = 'is-ok';
    else if (S.notice) { text = S.notice; cls = 'is-ok'; }
    txt(el.say, text); el.say.className = 'sm-say gm-say ' + cls;
    show(el.share, share && !!window.ConfettiShare);
  }
  function paintForm() {
    var S = GS.S, playing = !!auto && !autoDone(), air = balls.length > 0, pr = problem(), most = tableMost();
    el.root.classList.toggle('is-playing', playing);
    Array.prototype.forEach.call(el.chips.children, function (b) { var v = Number(b.getAttribute('data-usd')); b.setAttribute('aria-pressed', Math.abs(v - P.usd) < 0.005 ? 'true' : 'false'); b.disabled = playing || (most != null && v > most + 1e-9) || (S.bal != null && v > S.bal + 1e-9); });
    Array.prototype.forEach.call(el.ballChips.children, function (b) { var v = Number(b.getAttribute('data-n')); b.setAttribute('aria-pressed', v === P.balls ? 'true' : 'false'); b.disabled = playing; });
    Array.prototype.forEach.call(el.rowsKeys.querySelectorAll('button'), function (b) { var v = Number(b.getAttribute('data-rows')); b.setAttribute('aria-pressed', v === P.rows ? 'true' : 'false'); b.disabled = air || playing; });
    Array.prototype.forEach.call(el.riskKeys.querySelectorAll('button'), function (b) { var v = Number(b.getAttribute('data-risk')); b.setAttribute('aria-pressed', v === P.risk ? 'true' : 'false'); b.disabled = air || playing; });
    el.amount.disabled = playing; el.ballsIn.disabled = playing;
    el.amt.classList.toggle('is-bad', !!(pr && pr.field && !pr.quiet && P.touched && !playing));      /* (not while a game is in play: the box is shut then) */
    /* one line from the live table: where most balls land, and what the edge pays */
    var t = G.plinkoTable(P.rows, P.risk), mid = t[P.rows / 2], top = t[0];
    el.line.textContent = '';
    add(el.line, ['Most balls land near ', h('b', null, xs(mid)), '. The edges pay ', h('b', null, xs(top)), '.']);
    GS.walletLine(el.wallet, pr && pr.funds && P.touched ? 'Not enough for a ' + usdShort(P.usd) + ' ball.' : '');
  }
  function paintList() {
    var f = el.list;
    show(el.liveDot, GS.S.booted); el.liveDot.classList.toggle('is-demo', GS.S.demo); el.liveDot.classList.toggle('is-off', GS.S.netDown);
    txt(el.liveWord, GS.S.netDown ? 'Reconnecting' : GS.S.demo ? 'Demo' : 'Live');
    if (!history.length) { f.textContent = ''; add(f, h('div', 'gm-list-say', 'Your balls show here, each with its check.')); return; }
    /* a ball's row never changes once it is made: the rows on the list stay, a new ball's row is added on top */
    var want = history.slice(0, 12);
    Array.prototype.slice.call(f.children).forEach(function (n) { if (!n._rec || want.indexOf(n._rec) < 0) f.removeChild(n); });
    want.forEach(function (r, i) {
      var n = ROWS.get(r);
      if (!n) { n = rowFor(r); n._rec = r; ROWS.set(r, n); }
      else if (!r.isNew) n.classList.remove('is-new');
      r.isNew = false;
      if (f.children[i] !== n) f.insertBefore(n, f.children[i] || null);
    });
  }
  var ROWS = new WeakMap();
  function rowFor(r) {
    var pay = from6(r.payout6), profit = U.cents(pay - r.usd), win = r.x100 >= 100 && profit > 0;
    var n = btn('gm-row' + (r.isNew ? ' is-new' : ''), [h('span', 'gm-row-t', [h('b', null, 'You · ' + r.rows + ' rows, ' + RISK_WORD[r.risk].toLowerCase()), h('i', null, usd(r.usd) + (r.gameId ? ' · ball ' + r.gameId : ''))]),
      h('span', 'gm-row-r', [h('b', win ? 'sm-up' : 'sm-mute', xs(r.x100)), h('i', null, win ? '+' + usd(profit) : usd(pay) + ' back')]), h('span', 'gm-row-go', '›')], function () { openFair(r.gameId); });
    n.setAttribute('aria-label', 'Ball ' + r.gameId + ': ' + xs(r.x100) + '. Check it');
    return n;
  }
  function live(s) { txt(el.live, s); }
  function paintAll() { if (!GS.S.booted) { paintKey(); return; } GS.paintTop(); GS.paintMode(); paintForm(); paintKey(); paintSay(); GS.gameLink(el.gameLink); more(); }
  function more() { var m = el.main; el.root.classList.toggle('is-more', m.scrollHeight - m.clientHeight - m.scrollTop > 6); }

  /* ==== Fair?: a ball's path, worked out again here from the two seeds ==== */
  var FAIR = { sh: null, id: '' };
  function openFair(id) {
    var sh = FAIR.sh || (FAIR.sh = GS.sheet('Fair'));
    var done = history.filter(function (r) { return !!r.serverSeed; });
    FAIR.id = id && done.some(function (r) { return r.gameId === id; }) ? id : done.length ? done[0].gameId : '';
    fillFair(); sh.open();
  }
  function lr(bits) { return bits.map(function (b) { return b ? 'R' : 'L'; }).join(' '); }
  function fillFair() {
    var sh = FAIR.sh, done = history.filter(function (r) { return !!r.serverSeed; }), i = -1, k, r;
    for (k = 0; k < done.length; k++) if (done[k].gameId === FAIR.id) i = k;
    r = i >= 0 ? done[i] : null;
    txt(sh.title, 'Is it fair?'); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', 'Every ball\'s path is fixed before you drop it. Before each ball the game server picks a secret number and shows you its fingerprint (the commit). Your browser adds a secret number of its own, and the two together decide every bounce: one bit each, right or left. Once the ball has landed the server shows its number, and your browser does the sum again, here:'));
    if (!r) add(sh.body, h('div', 'gm-fairbox', h('div', 'gm-fairrow', [h('span', null, 'No ball to check yet'), h('i', null, 'A ball\'s numbers are shown the moment it lands. Drop one and its check shows here.')])));
    else {
      var commitOk = G.commitOf(r.serverSeed) === String(r.commit).toLowerCase(), hh = G.drawHash(r.serverSeed, r.playerSeed, r.gameId, 0);
      var bits = G.plinkoBits(hh, r.rows), slot = G.plinkoSlot(hh, r.rows), same = lr(bits) === lr(r.bits), x100 = G.plinkoTable(r.rows, r.risk)[slot], all = commitOk && same && x100 === r.x100;
      var box = h('div', 'gm-fairbox');
      add(box, h('div', 'gm-fairrow', [h('span', null, 'Ball ' + r.gameId + ' · ' + r.rows + ' rows, ' + RISK_WORD[r.risk].toLowerCase() + ' risk · ' + usd(r.usd)), h('div', 'gm-fairbig', [h('b', null, xs(r.x100)), h('span', all ? 'is-yes' : 'is-no', all ? '✓ the sum gives ' + xs(x100) + ' too' : '✗ the sum gives ' + xs(x100))])]));
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The commit, shown before you dropped'), h('code', null, r.commit), h('i', commitOk ? 'is-yes' : 'is-no', commitOk ? '✓ It is the fingerprint (keccak256) of the server\'s number below.' : '✗ It is not the fingerprint of the server\'s number.')]));
      add(box, h('div', 'gm-fairrow', [h('span', null, 'Your browser\'s number'), h('code', null, r.playerSeed)]));
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The server\'s number'), h('code', null, r.serverSeed)]));
      var cmp = h('dl', 'gm-cmp', [h('dt', null, 'You saw'), h('dd', null, lr(r.bits)), h('dt', null, 'The sum'), h('dd', null, lr(bits)), h('dt', null, ''), h('dd', same ? 'is-yes' : 'is-no', same ? '✓ the same, bounce for bounce' : '✗ not the same')]);
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The path'), h('i', null, ['keccak256(the server\'s number, yours, the ball\'s number ' + r.gameId + ', 0) starts ', h('b', null, hh.slice(0, 14) + '…'), '. Its last ' + r.rows + ' bits, from the right, are the bounces: 1 is right, 0 is left. ' + slot + ' rights land in slot ' + slot + ' of ' + r.rows + ', which pays ' + xs(x100) + '.']), cmp]));
      add(sh.body, box);
      var nav = h('div', 'gm-fairnav'), older = btn(null, '‹ Older ball', function () { FAIR.id = done[i + 1].gameId; fillFair(); sh.body.scrollTop = 0; }), newer = btn(null, 'Newer ball ›', function () { FAIR.id = done[i - 1].gameId; fillFair(); sh.body.scrollTop = 0; });
      older.disabled = !done[i + 1]; newer.disabled = i <= 0;
      add(nav, [older, newer]); add(sh.body, nav);
    }
    /* the rules, as the contract has them, and the table now chosen */
    var t = G.plinkoTable(P.rows, P.risk), rules = h('div', 'gm-rules');
    add(rules, [h('h3', null, 'The rules'), h('ul', null, [
      h('li', null, 'A ball falls through 8, 12 or 16 rows of pegs and bounces left or right at each one. The slot it lands in pays its multiplier times the amount.'),
      h('li', null, 'Low, medium and high risk are three tables. High pays far more at the edges and less in the middle.'),
      h('li', null, 'Every table pays back ' + (G.plinkoReturn(P.rows, P.risk) * 100).toFixed(2) + '% of what is staked over many balls: the house keeps the rest (' + (100 - G.plinkoReturn(P.rows, P.risk) * 100).toFixed(2) + '% on this one).')
    ])]);
    var tb = h('table', 'gm-tbl'), head = h('tr', null, [h('th', null, 'Slot'), h('th', 'n', 'Pays'), h('th', 'n', 'Chance')]);
    add(tb, head);
    for (k = 0; k <= P.rows / 2; k++) add(tb, h('tr', null, [h('td', null, k === P.rows / 2 ? 'The middle' : k === 0 ? 'The two edges' : IN[k] + ' in from the edges'), h('td', 'n', xs(t[k])), h('td', 'n', chance(G.slotChance(P.rows, k) * (k === P.rows / 2 ? 1 : 2)))]));
    add(rules, [h('p', 'sm-fine', 'The table now chosen: ' + P.rows + ' rows, ' + RISK_WORD[P.risk].toLowerCase() + ' risk.'), h('div', 'gm-scroll', tb)]);
    add(sh.body, rules);
    add(sh.body, h('p', 'sm-fine gm-limit', 'The honest limit: plinko needs no trust at all once the ball is dropped. Nobody can change a ball\'s path after you sign it, there is no decision after it, and anyone can check every ball.'));
    var links = h('p', 'sm-fine gm-how-links');
    if (GS.isLive() && U.isAddr(GS.S.addr)) { var a = h('a', null, 'The contract'); a.href = GS.S.cfg.explorerUrl + '/address/' + GS.S.addr; a.target = '_blank'; a.rel = 'noopener'; add(links, a); }
    var v = h('a', null, 'Test the sums'); v.href = 'games_vectors.html'; v.target = '_blank'; v.rel = 'noopener'; add(links, v);
    add(sh.body, links);
  }
  var IN = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];
  function chance(p) { return p >= 0.01 ? (p * 100).toFixed(p >= 0.1 ? 0 : 1) + '%' : '1 in ' + Math.round(1 / p).toLocaleString('en-US'); }

  /* ==== the controls ==== */
  function setAmount(text, fromField) {
    var v = String(text).replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1').replace(/^(\d*\.\d{0,2}).*$/, '$1');
    P.text = v; P.usd = Number(v) || 0;
    if (!fromField || el.amount.value !== v) el.amount.value = v;
    lsSet(LS.amt, v);
  }
  function setBalls(text, fromField) {
    var v = String(text).replace(/[^0-9]/g, '').slice(0, 3), n = Math.max(1, Math.min(100, Number(v) || 1));
    P.ballsText = v; P.balls = v ? n : 1;
    if (!fromField || el.ballsIn.value !== v) el.ballsIn.value = v;
    el.ballsIn.style.width = 'calc(' + Math.max(1, v.length) + 'ch + 3px)';
    el.ballsBox.classList.toggle('is-on', P.balls > 1);
    lsSet(LS.balls, String(P.balls));
  }
  function setBoard(rows, risk) {
    if (balls.length) return;
    var changed = rows !== P.rows || risk !== P.risk;
    P.rows = rows; P.risk = risk;
    lsSet(LS.rows, String(rows)); lsSet(LS.risk, String(risk));
    if (changed) { layout(); B.anim = []; B.labels = []; B.fade = reduced() ? 0 : perf(); kick(); }
    paintAll();
  }
  function press() {
    var S = GS.S;
    if (auto && !auto.stopped && auto.dropped < auto.total) { stopAuto(''); return; }
    var g = GS.gate();
    P.touched = true;
    if (g) { if (g.act) GS.press(g.act); paintAll(); return; }
    var pr = problem();
    if (pr) { if (pr.act) GS.press(pr.act); paintAll(); return; }
    if (!freeCommit() || S.netDown) return;
    GS.say(''); P.last = null;
    if (P.balls > 1) startAuto(); else { auto = null; drop(); }
    paintAll();
  }
  function shareWin() {
    var L = P.last;
    if (!L || L.x100 < 1000 || !window.ConfettiShare) return;
    window.ConfettiShare.open({ sym: 'PLINKO', side: 'long', sideWord: L.rows + ' ROWS', lev: L.x100 / 100, margin: L.usd, pnl: U.cents(from6(L.payout6) - L.usd), account: GS.S.demo ? '' : GS.S.account,
      lines: ['Plinko', 'Drop a ball. Edges pay big.', 'Fully onchain on hyperliquid'] }, { key: 'plinko:' + L.gameId + ':' + L.usd, title: 'Share your win' });
  }

  /* ==== the frames, from either socket ==== */
  function onFrame(m, raw) {
    if (m.t === 'next') { paintKey(); autoNext(); return; }
    if (m.t === 'status') { if (m.tables && G.setTables(m.tables) && !balls.length) { layout(); kick(); } paintAll(); return; }
    if (m.t === 'opened') { onOpened(m); return; }
    if (m.t === 'draw') { onDraw(raw); return; }
    if (m.t === 'refused') { onRefused(m); return; }
    if (m.t === 'settled') { onSettled(m); return; }
  }

  function wire() {
    el.amount.addEventListener('input', function () { setAmount(el.amount.value, true); paintAll(); });
    el.ballsIn.addEventListener('input', function () { setBalls(el.ballsIn.value, true); paintAll(); });
    [el.amount, el.ballsIn].forEach(function (f) {
      f.addEventListener('blur', function () { P.touched = true; if (f === el.ballsIn && !P.ballsText) setBalls('1'); paintAll(); });
      f.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); f.blur(); } });
      f.addEventListener('focus', function () { setTimeout(function () { try { f.select(); } catch (e) { /* fine */ } }, 0); });
    });
    el.amt.addEventListener('click', function (ev) { if (ev.target !== el.amount) el.amount.focus(); });
    el.ballsBox.addEventListener('click', function (ev) { if (ev.target !== el.ballsIn) el.ballsIn.focus(); });
    Array.prototype.forEach.call(el.chips.children, function (b) { b.addEventListener('click', function () { P.touched = true; setAmount(b.getAttribute('data-usd')); paintAll(); }); });
    Array.prototype.forEach.call(el.ballChips.children, function (b) { b.addEventListener('click', function () { setBalls(b.getAttribute('data-n')); paintAll(); }); });
    Array.prototype.forEach.call(el.rowsKeys.querySelectorAll('button'), function (b) { b.addEventListener('click', function () { setBoard(Number(b.getAttribute('data-rows')), P.risk); }); });
    Array.prototype.forEach.call(el.riskKeys.querySelectorAll('button'), function (b) { b.addEventListener('click', function () { setBoard(P.rows, Number(b.getAttribute('data-risk'))); }); });
    el.go.addEventListener('click', press);
    el.share.addEventListener('click', shareWin);
    el.fair.addEventListener('click', function () { openFair(''); });
    el.fair2.addEventListener('click', function () { openFair(''); });
    el.main.addEventListener('scroll', more, { passive: true });
    window.addEventListener('resize', function () { fit(); more(); });
    if (window.ResizeObserver) new ResizeObserver(fit).observe(el.stage);
  }
  function boot() {
    ['root:plRoot', 'main:plMain', 'stage:plStage', 'cv:plCanvas', 'live:plLive', 'amt:plAmt', 'amount:plAmount', 'ballsBox:plBallsBox', 'ballsIn:plBalls', 'chips:plChips', 'ballChips:plBallChips',
      'rowsKeys:plRows', 'riskKeys:plRisk', 'line:plLine', 'wallet:plWallet', 'list:plList', 'liveDot:plLiveDot', 'liveWord:plLiveWord', 'gameLink:plGameLink', 'fair:plFair', 'fair2:plFair2',
      'say:plSay', 'share:plShare', 'go:plGo']
      .forEach(function (p) { var kv = p.split(':'); el[kv[0]] = document.getElementById(kv[1]); });
    var a = lsGet(LS.amt), r = Number(lsGet(LS.rows)), k = lsGet(LS.risk), n = lsGet(LS.balls);
    if (a && Number(a) > 0) setAmount(a); else setAmount('5');
    if (G.ROWS.indexOf(r) >= 0) P.rows = r;
    if (k != null && /^[012]$/.test(k)) P.risk = Number(k);
    setBalls(n && Number(n) >= 1 ? n : '1');
    GS = GSM.create({
      game: 'plinko', prefix: 'pl', name: 'Plinko', page: 'plinko.html', unit: 'ball', units: 'balls', choice: 'drop',
      amount: function () { return P.usd; }, onFrame: onFrame, onChange: paintAll, onStart: function () { paintAll(); paintList(); }, openFair: function () { openFair(''); }, onResize: fit,
      onAccount: function () { history = []; paintList(); }
    });
    B.cv = el.cv; B.c = el.cv.getContext('2d');
    tokens(); fit();
    wire();
    paintAll(); paintList();
    try {
      document.fonts.ready.then(function () { tokens(); layout(); kick(); });
      document.fonts.load('600 12px "Soehne Schmal"').then(function () { layout(); kick(); });      /* (a canvas does not ask for a face by itself) */
    } catch (e) { /* the fallback face draws */ }
    GS.boot();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
