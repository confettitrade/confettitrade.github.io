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
    peg: null, pegOff: 0, tags: [], tagsHit: [], tagsBig: {}, ballS: {}, raf: 0, last: 0, hits: {}, anim: [], labels: [], bigs: [], flashes: [], fade: 0, two: false, tagY2: 0, type: null };
  function tokens() {
    var cs = getComputedStyle(el.root);
    function v(n, d) { var s = cs.getPropertyValue(n).trim(); return s || d; }
    B.col = { ink: v('--ink', '#2a2520'), muted: v('--ink-muted', '#5f564b'), faint: v('--ink-faint', '#7a7060'), rule: v('--rule', '#d4cbba'), ruleS: v('--rule-strong', '#b8ad92'),
      pos: v('--pos', '#2e7a4c'), posT: v('--sm-pos-t', '#27693f'), negT: v('--sm-neg-t', '#a33d4a'), page: v('--page', '#f4ecd8'), raised: v('--raised', '#faf6ed'), sunken: v('--sunken', '#e8dec8'), rim: '#8a7f66' };
    B.font = v('--font-ui', 'sans-serif'); B.fontB = v('--font-brand', 'sans-serif');
  }
  /* on a phone the board takes the height the screen leaves above the amount, its keys, and the rows and risk (all of
     them whole above the key); when that would leave the board too small to read its tags, it takes the whole screen
     above the key and the form starts just under it: never half under the bar */
  var MIN_BOARD = 150;      /* (every key on the screen first: the board gives way down to this, 2026-11-30) */
  function sizeStage() {
    var st = el.stage, main = el.main;
    if (window.innerWidth >= 1280) { if (st.style.height) st.style.height = ''; if (el.form.style.marginTop) el.form.style.marginTop = ''; return; }      /* (beside the board there) */
    var f = document.activeElement;
    if (f && f.tagName === 'INPUT' && el.form.contains(f)) return;                     /* (the keyboard is up: the board stays as it is) */
    var sr = st.getBoundingClientRect(), pk = el.pick.getBoundingClientRect(), sayr = el.say.parentNode, minH = parseFloat(getComputedStyle(sayr).minHeight) || 0;
    var ctaBase = el.cta.offsetHeight - Math.max(0, sayr.offsetHeight - minH);        /* (the bar with its line at one line: a long line never resizes the board) */
    var vh = window.visualViewport ? window.visualViewport.height : window.innerHeight, rootTop = el.root.getBoundingClientRect().top;
    /* (one line of room kept over the bar: a limit's reason over the key can take two lines, and then covers nothing) */
    var sc = st.closest('.gm-table'), avail = rootTop + (el.root.offsetHeight || vh) - ctaBase - 22 - (sr.top + main.scrollTop + (sc ? sc.scrollTop : 0)) - 4, fm = parseFloat(el.form.style.marginTop) || 8, below = pk.bottom - sr.bottom - (fm - 8);
    var keep = avail - below - 6 >= MIN_BOARD, want = keep ? avail - below - 6 : avail;
    want = Math.round(Math.max(keep ? MIN_BOARD : 220, Math.min(560, want)));
    if (Math.abs(st.offsetHeight - want) > 1) st.style.height = want + 'px';
    /* the board has the screen: the form begins wholly under the bar (the line's spare room stays paper, never its edge) */
    var m2 = keep ? '' : '34px';
    if (el.form.style.marginTop !== m2) el.form.style.marginTop = m2;
    placeLines();
  }
  /* the lines under the keys: each wholly over the bar or wholly under it (gamesession.js placeLines) */
  function placeLines() {
    var a = [el.line, el.wallet];
    if (el.form.style.marginTop) { a.forEach(function (n) { if (n.style.marginTop) n.style.removeProperty('margin-top'); }); return; }      /* (the form wholly under the bar already) */
    U.placeLines(a, { cta: el.cta, say: el.say, scrollers: [el.main, el.stage.closest('.gm-table')] });
  }
  function fit() {
    sizeStage();
    var r = el.stage.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1);
    if (!r.width || !r.height) return;
    B.W = r.width; B.H = r.height; B.dpr = dpr;
    var pw = Math.round(r.width * dpr), ph = Math.round(r.height * dpr);
    if (B.cv.width !== pw || B.cv.height !== ph) { B.cv.width = pw; B.cv.height = ph; }
    layout();
    kick();
  }
  /* where every peg, slot and tag is for this many rows, at this size. The tags say what each slot pays at a size a phone
     reads (the smallest figure drawn 13 px or more, its digits 11 px tall or more): one row of tags when every one fits
     under its own slot at 15 px or more; else two staggered rows, the even slots (the two edges and the middle among them)
     in the upper one nearest the board, the odd ones under them, each tag two slots wide, every lower one joined to its
     slot by a fine leader. The board then takes the height that is left. */
  function layout() {
    var R = B.R = P.rows, Wd = B.W, Hd = B.H, t = G.plinkoTable(R, P.risk);
    var dxW = Math.min(46, (Wd - 8) / (R + 1.3)), dx = dxW, k, T = null, two = false, th = 20;
    function pick(d) {
      T = typeFor(t, singleW(d)); two = !T || T.fs < 15;
      if (two) T = typeFor(t, 2 * d - 6) || { font: '600 13px "Soehne Schmal", ' + B.font, x: false, fs: 13 };
      th = Math.round(Math.max(20, Math.min(30, T.fs * 1.55)));
      return two ? 2 * th + 6 : th + 3;
    }
    for (k = 0; k < 3; k++) {
      var block = pick(dx), dxH = (Hd - 10 - block) / ((R + 1.45) * 0.86), nd = Math.max(10, Math.min(dxW, dxH));
      if (Math.abs(nd - dx) < 0.2) { dx = nd; break; }
      dx = nd;
    }
    pick(dx);
    var dy = dx * 0.86;
    B.dx = dx; B.dy = dy; B.cx = Wd / 2; B.two = two; B.type = T;
    B.pegR = Math.max(2.1, Math.min(3.7, dx * 0.12)); B.ballR = Math.max(4.6, Math.min(10, dx * 0.28));
    B.tagH = th; B.tagW = two ? 2 * dx - 6 : singleW(dx);
    var used = (R + 1.45) * dy + (two ? 2 * th + 6 : th + 3);
    B.top = Math.round(Math.max(4, (Hd - used) * 0.35) + 1.25 * dy);
    B.tagY = Math.round(rowY(R - 1) + dy * 1.2);
    B.tagY2 = B.tagY + th + 4;
    sprites();
  }
  function singleW(d) { return d - (d > 26 ? 4 : 2.5); }
  function rowY(j) { return B.top + j * B.dy; }
  function pegX(j, i) { return B.cx + (i - (j + 2) / 2) * B.dx; }
  function slotX(k) { return B.cx + (k - B.R / 2) * B.dx; }
  /* where slot k's tag lies: under its slot; in two rows, the odd slots' a row lower */
  function tagTop(k) { return B.two && k % 2 ? B.tagY2 : B.tagY; }
  function tagLeft(k) { return Math.max(1, Math.min(B.W - B.tagW - 1, slotX(k) - B.tagW / 2)); }
  /* a canvas of its own for a small picture, drawn once at the screen's density */
  function sprite(w, hh, draw) {
    var cv = document.createElement('canvas'), d = B.dpr;
    cv.width = Math.ceil(w * d); cv.height = Math.ceil(hh * d);
    var c = cv.getContext('2d'); c.scale(d, d); draw(c);
    cv._w = w; cv._h = hh;
    return cv;
  }
  function rr(c, x, y, w, hh, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + hh, r); c.arcTo(x + w, y + hh, x, y + hh, r); c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  /* a tag's shade: its paper quiet in the middle and ink at the edges; its figure always in full ink (the middle, where
     most balls land, reads as plainly as the edge) */
  function tagLook(k) {
    var d = Math.abs(k - B.R / 2) / (B.R / 2);
    if (d > 0.86) return { face: B.col.ink, rim: '#0f0d0b', ink: B.col.page };
    if (d > 0.62) return { face: '#3a332c', rim: '#0f0d0b', ink: '#f1e8d2' };
    if (d > 0.38) return { face: B.col.raised, rim: B.col.ink, ink: B.col.ink };
    if (d > 0.16) return { face: B.col.raised, rim: B.col.rim, ink: B.col.ink };
    return { face: B.col.page, rim: B.col.rim, ink: B.col.ink };
  }
  /* a tag drawn at w x hh (the board's own, or a grown one for a big landing) */
  function drawTag(c, w, hh, label, lk, font) {
    var lip = Math.max(2, hh * 0.08), r = Math.min(7, hh * 0.28);
    c.fillStyle = lk.rim; rr(c, 0.5, 0.5 + lip, w - 1, hh - 1, r); c.fill();
    c.fillStyle = lk.face; c.strokeStyle = lk.rim; c.lineWidth = 1; rr(c, 0.5, 0.5, w - 1, hh - 1, r); c.fill(); c.stroke();
    c.font = font; c.fillStyle = lk.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, w / 2, hh / 2 + 0.5);
  }
  function tagLabel(k) { var t = G.plinkoTable(B.R, P.risk)[k]; return B.type.x ? xs(t) : xs(t).replace(/x$/, ''); }
  function hitLook(k) { return G.plinkoTable(B.R, P.risk)[k] >= 100 ? { face: B.col.pos, rim: '#1c4a2e', ink: '#fff' } : { face: B.col.ink, rim: '#0f0d0b', ink: B.col.page }; }
  function sprites() {
    var pr = B.pegR, pad = Math.ceil(pr + 5);
    B.pegOff = pad;
    B.peg = sprite(pad * 2, pad * 2, function (c) {
      c.save(); c.shadowColor = 'rgba(42, 37, 32, 0.34)'; c.shadowBlur = pr * 1.4 + 1.5; c.shadowOffsetX = pr * 0.28; c.shadowOffsetY = pr * 0.5;
      c.beginPath(); c.arc(pad, pad, pr, 0, 6.2832); c.fillStyle = B.col.ink; c.fill(); c.restore();
      c.beginPath(); c.arc(pad - pr * 0.32, pad - pr * 0.36, pr * 0.34, 0, 6.2832); c.fillStyle = 'rgba(255, 255, 255, 0.22)'; c.fill();
    });
    var k, tw = B.tagW, th = B.tagH, lipH = Math.max(2, th * 0.08) + 1;
    B.tags = []; B.tagsHit = []; B.tagsBig = {}; B.lipH = lipH;
    for (k = 0; k <= B.R; k++) {
      (function (k) {
        var label = tagLabel(k), look = tagLook(k);
        B.tags.push(sprite(tw, th + lipH, function (c) { drawTag(c, tw, th, label, look, B.type.font); }));
        B.tagsHit.push(sprite(tw, th + lipH, function (c) { drawTag(c, tw, th, label, hitLook(k), B.type.font); }));
      })(k);
    }
    /* a peg lit green (a big landing's path, flashed down the board) */
    var hp = Math.ceil(pr * 1.3 + 9);
    B.pegHot = sprite(hp * 2, hp * 2, function (c) {
      c.save(); c.shadowColor = 'rgba(46, 122, 76, 0.6)'; c.shadowBlur = pr * 2.4 + 3; c.shadowOffsetY = pr * 0.3;
      c.beginPath(); c.arc(hp, hp, pr * 1.25, 0, 6.2832); c.fillStyle = B.col.pos; c.fill(); c.restore();
      c.beginPath(); c.arc(hp - pr * 0.34, hp - pr * 0.38, pr * 0.38, 0, 6.2832); c.fillStyle = 'rgba(255, 255, 255, 0.4)'; c.fill();
    });
    B.ballS = {};
    /* the board at rest: the chute the balls come from, every peg, every tag (and in two rows, the leaders) */
    var po = B.pegOff;
    B.still = sprite(B.W, B.H, function (c) {
      var cy0 = rowY(0) - B.dy * 1.25, cw = B.ballR + 3.5, j, i, k2;
      c.strokeStyle = B.col.ink; c.lineWidth = 1.6; c.lineCap = 'round';
      c.beginPath(); c.moveTo(B.cx - cw, cy0 - B.dy * 0.55); c.lineTo(B.cx - cw, cy0 + B.ballR * 0.4); c.moveTo(B.cx + cw, cy0 - B.dy * 0.55); c.lineTo(B.cx + cw, cy0 + B.ballR * 0.4); c.stroke();
      for (j = 0; j < B.R; j++) for (i = 0; i < j + 3; i++) c.drawImage(B.peg, pegX(j, i) - po, rowY(j) - po, B.peg._w, B.peg._h);
      if (B.two) {
        c.strokeStyle = B.col.ruleS; c.lineWidth = 1; c.lineCap = 'butt';
        c.beginPath();
        for (k2 = 1; k2 <= B.R; k2 += 2) { var lx = Math.round(slotX(k2)) + 0.5; c.moveTo(lx, B.tagY - 2); c.lineTo(lx, B.tagY2); }
        c.stroke();
      }
      for (k2 = 0; k2 <= B.R; k2++) c.drawImage(B.tags[k2], tagLeft(k2), tagTop(k2), B.tags[k2]._w, B.tags[k2]._h);
    });
  }
  /* a grown tag for a big landing (made when it is needed, at the size it is shown, so it stays sharp) */
  function bigTag(k, s) {
    var key = k + ':' + s.toFixed(2);
    if (B.tagsBig[key]) return B.tagsBig[key];
    var w = Math.round(B.tagW * s), hh = Math.round(B.tagH * s), fs = B.type.fs * s, font = B.type.font.replace(/[\d.]+px/, fs.toFixed(1) + 'px');
    return (B.tagsBig[key] = sprite(w, hh + Math.max(2, hh * 0.08) + 1, function (c) { drawTag(c, w, hh, tagLabel(k), hitLook(k), font); }));
  }
  /* one type for every tag of a board, so they read as one set: the largest size (18 px at most, 13 at least) at which
     every multiplier fits its tag with room either side; the site's Söhne when it is within two sizes of the best, with
     its x when that fits too; else Söhne's narrow cut (a board of sixteen rows on a phone). null: nothing fits at 13. */
  function typeFor(t, tw) {
    var c = B.c, labels = t.map(xs), room = tw - 6, narrow = '"Soehne Schmal", ' + B.font, best = null;
    function fits(face, wt, x) {
      for (var fs = 18; fs >= 13; fs -= 0.5) {
        c.font = wt + ' ' + fs + 'px ' + face;
        if (labels.every(function (s) { return c.measureText(x ? s : s.replace(/x$/, '')).width <= room; })) return { font: wt + ' ' + fs + 'px ' + face, x: x, fs: fs, score: fs + (face === B.font ? 2 : 0) + (x ? 0.5 : 0) };
      }
      return null;
    }
    [fits(B.font, '700', true), fits(B.font, '700', false), fits(narrow, '600', true), fits(narrow, '600', false)].forEach(function (o) { if (o && (!best || o.score > best.score)) best = o; });
    return best;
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
    /* a big landing's path: the pegs the ball took flash green, one row after another, down to its slot */
    if (B.flashes.length) {
      var hot = B.pegHot, ho = hot._w / 2;
      B.flashes = B.flashes.filter(function (fl) {
        var fe = now - fl.t0, live = false;
        fl.pegs.forEach(function (pg, n) {
          var a2 = fe - n * fl.step;
          if (a2 < 0) { live = true; return; }
          if (a2 > 460) return;
          live = true;
          c.globalAlpha = fade * (a2 < 50 ? a2 / 50 : 1 - (a2 - 50) / 410);
          c.drawImage(hot, pegX(pg[0], pg[1]) - ho, rowY(pg[0]) - ho, hot._w, hot._h);
        });
        return live;
      });
      c.globalAlpha = fade;
      busy = true;
    }
    /* a tag a ball just landed in: under 1x a small nod; a win lifts and stamps green; from 10x it grows, green, stays up a
       moment and settles (the bigger the win, the bigger it grows) */
    for (k = 0; k <= R; k++) {
      var an = B.anim[k];
      if (!an) continue;
      var e = now - an.t0, dy = 0, sp = B.tags[k], tx = tagLeft(k), ty = tagTop(k), end = an.tier === 'big' ? 2300 : an.tier === 'win' ? 900 : 260;
      if (e >= end) { B.anim[k] = null; continue; }
      busy = true;
      c.clearRect(tx, ty, sp._w, sp._h);
      if (an.tier === 'nod') { c.drawImage(sp, tx, ty + 2.2 * Math.sin(Math.min(1, e / 240) * Math.PI), sp._w, sp._h); continue; }
      if (an.tier === 'win') {
        if (e < 110) dy = -5 * Math.sin(e / 110 * Math.PI / 2);
        else if (e < 190) dy = -5 + 7 * ((e - 110) / 80) * ((e - 110) / 80);
        else if (e < 420) dy = 2 * (1 - (e - 190) / 230);
        if (e > 110 && e < 760) sp = B.tagsHit[k];
        c.drawImage(sp, tx, ty + dy, sp._w, sp._h);
        continue;
      }
      var S = an.scale, s = e < 150 ? 1 + (S - 1) * backOut(e / 150) : e < 1900 ? S : S - (S - 1) * smooth((e - 1900) / 400);
      if (s <= 1.004) { c.drawImage(B.tagsHit[k], tx, ty, sp._w, sp._h); continue; }
      var big = bigTag(k, S), gw = B.tagW * s, gh = big._h * s / S, gx = Math.max(1, Math.min(Wd - gw - 1, slotX(k) - gw / 2)), gy = ty + sp._h - gh - 3 * Math.min(1, s - 1) / (S - 1 || 1);
      c.drawImage(big, gx, gy, gw, gh);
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
    /* a big win's line, large: the multiplier and what it won rise from the slot to the board's empty upper corner on its
       side, stay while the paper falls, then go */
    B.bigs = B.bigs.filter(function (L) { return now - L.t0 < 3100; });
    B.bigs.forEach(function (L) {
      var e = now - L.t0, sp = L.sp, pd = sp._pad, p = Math.min(1, e / 520), q = smooth(p), s = 0.55 + 0.45 * backOut(p);
      var side = slotX(L.k) < B.cx - B.dx ? -1 : slotX(L.k) > B.cx + B.dx ? 1 : 0, half = sp._w / 2 - pd + 4;
      var xT = side < 0 ? half : side > 0 ? Wd - half : B.cx, yT = sp._h / 2 - pd + 4;
      var x0 = Math.max(half * 0.55, Math.min(Wd - half * 0.55, slotX(L.k))), y0 = B.tagY - 4;
      var lx = x0 + (xT - x0) * q, ly = y0 + (yT - y0) * q, hw = (sp._w / 2 - pd) * s, hh2 = (sp._h / 2 - pd) * s;
      lx = Math.max(hw + 2, Math.min(Wd - hw - 2, lx)); ly = Math.max(hh2 + 2, ly);                   /* (the card whole on the board as it pops) */
      c.globalAlpha = fade * (e < 90 ? e / 90 : e > 2700 ? Math.max(0, 1 - (e - 2700) / 400) : 1);
      c.drawImage(sp, lx - sp._w * s / 2, ly - sp._h * s / 2, sp._w * s, sp._h * s);
      busy = true;
    });
    c.globalAlpha = 1;
    return busy;
  }
  function smooth(p) { p = Math.max(0, Math.min(1, p)); return p * p * (3 - 2 * p); }
  function backOut(p) { var s = 1.70158; p = Math.max(0, Math.min(1, p)) - 1; return p * p * ((s + 1) * p + s) + 1; }
  /* how big a landing is, 0 (10x) to 1 (800x, the biggest thing on the site): the paper, the grown tag and the line scale with it */
  function bigLevel(x100) { return Math.max(0, Math.min(1, Math.log(x100 / 1000) / Math.log(80))); }
  /* a big win's line, on a paper card of its own (the site's tag: a raised face, an ink rim and lip, a soft shadow): the
     multiplier in the site's broad type, what it won under it in green. Sized to the board, bigger the bigger the win. */
  function bigLabelSprite(x100, won) {
    var lv = bigLevel(x100), k = Math.max(0.78, Math.min(1.25, B.dx / 18)), fx = Math.round((30 + 22 * lv) * k), fw = Math.round((15 + 5 * lv) * k);
    var fontX = '700 ' + fx + 'px ' + B.fontB, fontW = '700 ' + fw + 'px ' + B.fontB, c0 = B.c, tX = xs(x100), wX, wW;
    c0.save(); c0.font = fontX; wX = c0.measureText(tX).width; c0.font = fontW; wW = c0.measureText(won).width; c0.restore();
    var cw = Math.ceil(Math.max(wX, wW) + 2 * Math.round(fx * 0.36)), ch = Math.ceil(fx * 0.92 + fw * 1.25 + fx * 0.5), lip = 4, pad = 14;
    var sp = sprite(cw + 2 * pad, ch + lip + 2 * pad, function (c) {
      c.save(); c.shadowColor = 'rgba(42, 37, 32, 0.28)'; c.shadowBlur = 16; c.shadowOffsetY = 8;
      c.fillStyle = B.col.ink; rr(c, pad, pad + lip, cw, ch, 12); c.fill(); c.restore();
      c.fillStyle = '#fdfaf3'; c.strokeStyle = B.col.ink; c.lineWidth = 1.5; rr(c, pad + 0.75, pad + 0.75, cw - 1.5, ch - 1.5, 12); c.fill(); c.stroke();
      c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.font = fontX; c.fillStyle = B.col.ink; c.fillText(tX, pad + cw / 2, pad + fx * 0.25 + fx * 0.8);
      c.font = fontW; c.fillStyle = B.col.posT; c.fillText(won, pad + cw / 2, pad + fx * 0.25 + fx * 0.8 + fw * 1.25);
    });
    sp._pad = pad;
    return sp;
  }
  /* paper for a big landing: the flip's own burst (its inks, its pieces, its fall), thrown up from the slot over the page;
     the bigger the win, the more paper and the higher it flies */
  function burst(x, y, lv) {
    if (reduced()) return;
    var cv = document.createElement('canvas'), dpr = Math.min(2, window.devicePixelRatio || 1), Wv = window.innerWidth, Hv = window.innerHeight;
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:60';
    cv.setAttribute('aria-hidden', 'true');
    cv.width = Math.round(Wv * dpr); cv.height = Math.round(Hv * dpr);
    document.body.appendChild(cv);
    var ctx = cv.getContext('2d'), t0 = performance.now(), bits = [], n = Math.round(42 + 110 * lv), life = 1.5 + 0.8 * lv, i;
    var inks = ['#2a2520', '#2e7a4c', '#b44855', '#8a7f66', '#9a6400', '#2e7a4c'];
    for (i = 0; i < n; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * (2.5 + 0.5 * lv), v = (220 + Math.random() * 380) * (1 + 0.5 * lv);
      bits.push({ x: x + (Math.random() - 0.5) * 24, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 5 + Math.random() * 6, hh: 3 + Math.random() * 4, r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 14, c: inks[i % inks.length] });
    }
    ctx.scale(dpr, dpr);
    (function frame(now) {
      var t = (now - t0) / 1000;
      ctx.clearRect(0, 0, Wv, Hv);
      if (t > life) { cv.remove(); return; }
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - (life - 0.6)) / 0.6);
      bits.forEach(function (b) {
        var bx = b.x + b.vx * t * (1 - 0.25 * Math.min(t, 1.8)), by = b.y + b.vy * t + 520 * t * t;
        if (by > Hv + 20) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.translate(bx, by); ctx.rotate(b.r + b.vr * t); ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2, -b.hh / 2, b.w, b.hh);
      });
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      requestAnimationFrame(frame);
    })(t0);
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
  /* the ball is in its slot: the moment scales with what it won (under 1x a nod; a win, a lift and a stamp; from 10x the
     tag grows, the path's pegs flash down the board, the flip's paper flies and the win is said large), the money moves,
     the line says it */
  function landed(b, now) {
    b.landed = true;
    var x = b.x100, tier = x < 100 ? 'nod' : x < 1000 ? 'win' : 'big', lv = tier === 'big' ? bigLevel(x) : 0;
    var pay = from6(b.payout6), profit = U.cents(pay - b.usd);
    B.anim[b.slot] = { t0: now, tier: tier, scale: 1.4 + 0.45 * lv };
    if (tier === 'win' && profit > 0) B.labels.push({ x: slotX(b.slot), t0: now, text: '+' + usdShort(profit), win: true });      /* a win rises from its tag; the rest the tag says */
    if (tier === 'big') {
      B.bigs.push({ k: b.slot, t0: now, sp: bigLabelSprite(x, '+' + usd(profit)) });
      B.flashes.push({ t0: now, pegs: b.segs.filter(function (s) { return s.peg; }).map(function (s) { return s.peg; }), step: Math.max(24, 560 / b.rows) });
      var r = B.cv.getBoundingClientRect();
      burst(r.left + slotX(b.slot), r.top + B.tagY, lv);
    }
    landedNow(b);
    if (navigator.vibrate && tier === 'big' && !reduced()) { try { navigator.vibrate(lv > 0.6 ? [16, 60, 22] : 14); } catch (e) { /* no buzz here */ } }
  }
  function landedNow(b) {
    b.landed = true;
    var L = landings[b.rows] || (landings[b.rows] = []);
    L.push(b.slot); if (L.length > KEEP) L.shift();
    GS.demoMove(from6(b.payout6));
    if (GS.S.demo && GS.demoRefill(P.usd) && !auto) GS.say(GS.refillWords(), true, 6000);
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
    var w = refusedWords(m.why, m.maxStake), why = String(m.why || '').toLowerCase(), L = limits(P.rows, P.risk);
    /* the count stops on it and says why in its own short words (the house's room moved: the table takes less now) */
    if (auto) stopAuto(L && (why === 'stake over the largest win' || why.indexOf('the house cannot cover') === 0) ? stopWords(L) : w);
    else GS.say(w, false, 9000);
    paintAll();
  }
  /* the game server's reasons (GAMES_SPEC_ADDENDA.md H), in the page's words. Nothing was taken in any of them. */
  function refusedWords(why, most) {
    var w = String(why || '').toLowerCase();
    if (w === 'stake under the minimum') return 'That is under the least a ball may be. Nothing was taken.';
    var L = limits(P.rows, P.risk);
    if (w === 'stake over the maximum') return (L && L.why === 'bet' ? limitWords(L) : 'That is over the most a ball may be right now.') + ' Nothing was taken.';
    if (w === 'stake over the largest win') return (most != null ? 'The most this table takes is ' + usd(U.floorCents(from6(most))) + ': its edge pays ' + (L ? L.x : 'more') + ', and one ball may win ' + usdShort(GS.S.maxWin) + ' at most.' : 'On this table a ball must be smaller.') + ' Nothing was taken.';
    if (w === 'the house cannot cover this game now: try a smaller stake') return (L && L.why !== 'bet' ? limitWords(L) : 'The house cannot cover that ball right now: try a smaller amount.') + ' Nothing was taken.';
    if (w === 'no such table') return 'That table is not one the game has. Nothing was taken.';
    if (w.indexOf('unknown commit') === 0 || w === 'commit already used') return 'That ball crossed another on its way. Nothing was taken: press again.';
    if (w === 'too many balls at once') return 'Too many balls at once. Wait for these to land. Nothing was taken.';
    if (w === 'the game is paused') return 'This table is closed for now. Nothing was taken.';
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
    if (pr) { var L = limits(P.rows, P.risk); stopAuto(pr.funds ? 'your wallet would not cover the next ' + usdShort(P.usd) + '.' : L && pr.why === limitWords(L) ? stopWords(L) : pr.why || pr.key); return; }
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
  /* the most a ball may be on this table right now, and what sets it: the server's largest stake that fits now
     (gamesmath.js readFit), else its per-table largest (ADDENDA C.3), else the sum from maxBet and maxWin. The reason:
     'bet' the most any ball may be; 'win' the edge times the stake may win maxWin at most; 'room' what the house can
     cover right now; 'none' not even the least ball fits now. */
  function limits(rows, risk) {
    var S = GS.S, st = S.status, f = S.fit && S.fit.tables, top = G.plinkoTable(rows, risk)[0], fit6 = null;
    var maxBet6 = S.maxBet != null ? BigInt(Math.round(S.maxBet * 1e6)) : null, maxWin6 = S.maxWin != null ? BigInt(Math.round(S.maxWin * 1e6)) : null;
    if (f && f[rows] && f[rows][risk] != null) fit6 = f[rows][risk];
    else if (st && st.maxStakes && st.maxStakes[rows] && st.maxStakes[rows][risk] != null) { try { fit6 = BigInt(st.maxStakes[rows][risk]); } catch (e) { fit6 = null; } }
    if (fit6 == null) fit6 = G.fitFor('plinko', maxBet6, maxWin6, null, rows, risk);
    if (fit6 == null) return null;
    var win6 = maxWin6 != null ? G.profitBound6('plinko', maxWin6, rows, risk) : null;
    return { most: U.floorCents(from6(fit6)), why: G.limitWhy(fit6, BigInt(Math.round(S.minBet * 1e6)), maxBet6, win6), top: top, x: xs(top) };
  }
  /* the words for a limit, the same wherever it is said (a quiet key pressed, a typed amount, a refusal) */
  /* (short: they are said over the key, where two lines is the most; the line under the form says the rest) */
  function limitWords(L) {
    if (L.why === 'none') return 'This table takes no ball now: its edge pays ' + L.x + '.';      /* (the line under the form says the rest) */
    if (L.why === 'bet') return 'A ball may be ' + usd(L.most) + ' at most.';
    return 'The most this table takes right now is ' + usd(L.most) + ': its edge pays ' + L.x + '.';
  }
  /* (a count stopped by the table's limit says it short: two lines over the key with its "in" and "back") */
  function stopWords(L) { return L.why === 'none' ? 'the table takes no ball now.' : 'the most is now ' + usd(L.most) + '.'; }
  function tableMost() { var L = limits(P.rows, P.risk); return L ? L.most : null; }
  /* what the wallet can still put in: its USDC, less the balls on their way */
  function walletLeft() { var S = GS.S; return S.bal == null ? null : U.cents(S.bal - P.inflight); }
  function waitingN() { return balls.filter(function (b) { return b.state === 'wait'; }).length; }
  function problem() {
    var S = GS.S, pr;
    if (P.inflight > 0 && S.bal != null) { var keep = S.bal; S.bal = U.cents(S.bal - P.inflight); pr = GS.problem(P.usd, 0); S.bal = keep; }      /* balls on their way count already */
    else pr = GS.problem(P.usd, 0);
    if (pr) return pr;
    if (!(S.demo && !S.walk) && S.account && GS.room() + 1e-9 < P.usd && S.bal != null && S.bal >= P.usd) return { key: 'Set up to play', why: 'This device\'s set-up does not cover ' + usdShort(P.usd) + ' more. One sheet sets it up again.', act: 'setup' };
    return null;
  }
  /* the table's limit, as gamesession.js problem() asks it (before the wallet): the key's words and the reason */
  function limitProblem(amount) {
    var L = limits(P.rows, P.risk);
    if (!L) return null;
    if (L.why === 'none') return { key: 'Not on this table now', why: limitWords(L), table: true };
    if (amount > L.most + 1e-9) return { key: 'The most is ' + usd(L.most), why: limitWords(L), field: true };
    return null;
  }
  /* a quick amount that does not fit now, in words (said when its quiet key is pressed); '' when it fits */
  function chipWhy(v) {
    var L = limits(P.rows, P.risk), left = walletLeft();
    if (L && (L.why === 'none' || v > L.most + 1e-9)) return limitWords(L);
    if (left != null && v > left + 1e-9) return (GS.isDemoMoney() ? 'Your demo wallet holds ' : (GS.S.walletName || 'Your wallet') + ' holds ') + usd(Math.max(0, left)) + ': not enough for a ' + usdShort(v) + ' ball.';
    return '';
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
      cls = L.x100 >= 100 && profit > 0 ? 'is-won' + (L.x100 >= 1000 ? ' is-big' : '') : 'is-ok';      /* (from 10x the win line is large) */
      share = L.x100 >= 1000;
    }
    else if (P.why) { text = P.why; cls = 'is-bad'; }
    else if ((text = GS.setupWords())) cls = 'is-ok';
    else if (S.notice) { text = S.notice; cls = 'is-ok'; }
    txt(el.say, text); el.say.className = 'sm-say gm-say ' + cls;
    show(el.share, share && !!window.ConfettiShare);
  }
  function paintForm() {
    var S = GS.S, playing = !!auto && !autoDone(), air = balls.length > 0, pr = problem(), L = limits(P.rows, P.risk), left = walletLeft();
    el.root.classList.toggle('is-playing', playing);
    /* the eight quick amounts: those over what fits now are quiet, and say why when pressed */
    U.paintChips(el.chips, P.usd, playing, chipWhy);
    /* the most that fits now, beside the label: the table's, or the wallet's when that is less */
    var most = L && L.why !== 'none' ? L.most : null;
    if (most != null && left != null && left < most) most = U.floorCents(Math.max(0, left));
    U.paintMost(el.most, most != null && most >= S.minBet ? most : null, playing);
    Array.prototype.forEach.call(el.ballChips.children, function (b) { var v = Number(b.getAttribute('data-n')); b.setAttribute('aria-pressed', v === P.balls ? 'true' : 'false'); b.disabled = playing; });
    Array.prototype.forEach.call(el.rowsKeys.querySelectorAll('button'), function (b) { var v = Number(b.getAttribute('data-rows')); b.setAttribute('aria-pressed', v === P.rows ? 'true' : 'false'); b.disabled = air || playing; });
    Array.prototype.forEach.call(el.riskKeys.querySelectorAll('button'), function (b) { var v = Number(b.getAttribute('data-risk')); b.setAttribute('aria-pressed', v === P.risk ? 'true' : 'false'); b.disabled = air || playing; });
    el.amount.disabled = playing; el.ballsIn.disabled = playing;
    el.amt.classList.toggle('is-bad', !!(pr && pr.field && !pr.quiet && P.touched && !playing));      /* (not while a game is in play: the box is shut then) */
    /* one line from the live table: where most balls land, what the edge pays, and what that does to the most a ball
       may be right now (the number itself is on the key beside the label) */
    var t = G.plinkoTable(P.rows, P.risk), mid = t[P.rows / 2], top = t[0], lk = [P.rows, P.risk, L ? L.why + L.most : '', S.maxWin, S.minBet].join('|');
    if (lk !== P.lineKey) {      /* (built again only when it changes; then placed whole over the bar or whole under it) */
      P.lineKey = lk;
      el.line.textContent = '';
      add(el.line, ['Most balls land near ', h('b', null, xs(mid)), '. The edges pay ', h('b', null, xs(top))]);
      if (!L || L.why === 'bet') add(el.line, '.');
      else if (L.why === 'win') add(el.line, [', and one ball may win ', h('b', null, usdShort(S.maxWin)), ' at most.']);
      else if (L.why === 'room') add(el.line, [': right now the house can cover that on ', h('b', null, usd(L.most)), ' a ball at most.']);
      else add(el.line, [': more than the house can cover on even ', h('b', null, usdShort(S.minBet)), ' right now.']);
      placeLines();
    }
    var wk = el.wallet.textContent.length;
    GS.walletLine(el.wallet, pr && pr.funds && P.touched ? 'Not enough for a ' + usdShort(P.usd) + ' ball.' : '');
    if (Math.abs(el.wallet.textContent.length - wk) > 6) placeLines();      /* (a line more or less there: placed again) */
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
    if (changed) { layout(); B.anim = []; B.labels = []; B.bigs = []; B.flashes = []; B.fade = reduced() ? 0 : perf(); kick(); GS.say(''); }      /* (a word about the last table goes with it) */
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
    GS.showTable();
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
    el.amount.addEventListener('input', function () { setAmount(el.amount.value, true); GS.say(''); paintAll(); });
    el.ballsIn.addEventListener('input', function () { setBalls(el.ballsIn.value, true); paintAll(); });
    [el.amount, el.ballsIn].forEach(function (f) {
      f.addEventListener('blur', function () { P.touched = true; if (f === el.ballsIn && !P.ballsText) setBalls('1'); paintAll(); });
      f.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); f.blur(); } });
      f.addEventListener('focus', function () { setTimeout(function () { try { f.select(); } catch (e) { /* fine */ } }, 0); });
    });
    el.amt.addEventListener('click', function (ev) { if (ev.target !== el.amount) el.amount.focus(); });
    el.ballsBox.addEventListener('click', function (ev) { if (ev.target !== el.ballsIn) el.ballsIn.focus(); });
    /* a quick amount that fits is taken; one that does not says why, and the amount stays as it was */
    Array.prototype.forEach.call(el.chips.children, function (b) { b.addEventListener('click', function () { if (b._why) { GS.say(b._why, true, 8000); paintSay(); return; } P.touched = true; setAmount(b.getAttribute('data-usd')); GS.say(''); paintAll(); }); });
    el.most.addEventListener('click', function () {
      if (!(el.most._most > 0)) return;
      var L = limits(P.rows, P.risk);
      P.touched = true; setAmount(String(el.most._most));
      GS.say(L && L.why !== 'none' && el.most._most + 1e-9 >= L.most ? limitWords(L) : '', true, 8000);      /* (the most, and why it is the most) */
      paintAll();
    });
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
    ['root:plRoot', 'main:plMain', 'stage:plStage', 'cv:plCanvas', 'live:plLive', 'form:plForm', 'cta:plCta', 'amt:plAmt', 'amount:plAmount', 'most:plMost', 'ballsBox:plBallsBox', 'ballsIn:plBalls', 'chips:plChips', 'ballChips:plBallChips',
      'rowsKeys:plRows', 'riskKeys:plRisk', 'line:plLine', 'wallet:plWallet', 'list:plList', 'liveDot:plLiveDot', 'liveWord:plLiveWord', 'gameLink:plGameLink', 'fair:plFair', 'fair2:plFair2',
      'say:plSay', 'share:plShare', 'go:plGo']
      .forEach(function (p) { var kv = p.split(':'); el[kv[0]] = document.getElementById(kv[1]); });
    el.pick = el.form.querySelector('.pl-pick');
    var a = lsGet(LS.amt), r = Number(lsGet(LS.rows)), k = lsGet(LS.risk), n = lsGet(LS.balls);
    if (a && Number(a) > 0) setAmount(a); else setAmount('5');
    if (G.ROWS.indexOf(r) >= 0) P.rows = r;
    if (k != null && /^[012]$/.test(k)) P.risk = Number(k);
    setBalls(n && Number(n) >= 1 ? n : '1');
    GS = GSM.create({
      game: 'plinko', prefix: 'pl', name: 'Plinko', page: 'plinko.html', unit: 'ball', units: 'balls', choice: 'drop',
      amount: function () { return P.usd; }, limit: limitProblem, onFrame: onFrame, onChange: paintAll, onStart: function () { paintAll(); paintList(); fit(); }, openFair: function () { openFair(''); }, onResize: fit,
      onAccount: function () { history = []; paintList(); }
    });
    B.cv = el.cv; B.c = el.cv.getContext('2d');
    tokens(); fit();
    wire();
    paintAll(); paintList();
    try {
      document.fonts.ready.then(function () { tokens(); fit(); });
      document.fonts.load('600 12px "Soehne Schmal"').then(function () { fit(); });      /* (a canvas does not ask for a face by itself) */
    } catch (e) { /* the fallback face draws */ }
    GS.boot();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
