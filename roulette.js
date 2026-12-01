/* confetti_ — roulette.js (rlus1)
   The roulette page (roulette.html, roulette.css, games.css, games2.css): an American wheel, 0 and 00. One key under the
   thumb: Spin.

   THE TABLE is the owner's picture: the American table, upright. 0 and 00 side by side on top under their two little
   roofs, 1 to 36 in three columns of twelve rows (1 2 3 the top row), red and black squares with white numbers and thin
   white lines between them; left of the numbers the dozens ("1st 12", "2nd 12", "3rd 12", each beside its four rows),
   and left of those the even-money bets ("1 to 18", "EVEN", the red diamond, the black diamond, "ODD", "19 to 36", each
   beside two rows); under the three columns "2 to 1" three times. It is drawn on one SVG at the size the screen leaves.

   EVERY PLACE ON IT IS A BET, where a real table takes it: a number on its square; two on the line between them; three
   at a row's outer end (the line beside the dozens); four where they meet; six at the outer end of the line between two
   rows; the zeros' splits and trios on the zeros' lines; the top line (0, 00, 1, 2, 3) at the corner where the zeros,
   the dozens and 1 2 3 meet. A press shows what it covers before anything is put down (the numbers lit, the rest of the
   table quiet, a label over the finger, a ring where the chip will lie); sliding the finger moves it; the chip lands when
   the finger lifts (taken away from the table, nothing is put down). The nearest place to the touch wins, a number's
   own square a little ahead of the lines around it. Arrow keys and Enter do the same from a keyboard.

   THE WHEEL stands beside the table the whole time: an American wheel (0, 28, 9, 26 ... 14, 2 clockwise, 00 straight
   across from 0), drawn once on canvases (the bowl still; the head turned by the browser; only the ball drawn each
   frame). The number is the game's (h_0 mod 38, gamesmath2.js): the ball rolls while the bet goes to the chain; from the
   moment the number is known its path leads there, losing speed as a ball does, dropping from the track and hopping
   over the frets into that pocket; the wheel slows to a stop with it on top, the number said in the hub, lit on the
   table and first in the last numbers under the wheel. A press skips to the end; reduced motion shows the end at once.

   The socket is gamesession.js's (live: the game server; demo: gamesdemo2.js in the page): a signed bet carries the chips,
   the table's limit the page showed, the commit the server gave and a seed of the browser's own; the draw comes back;
   "settled" shows the server's seed, and Fair? does the sum again. */
(function () {
  'use strict';

  var G = window.ConfettiGamesMath, M = window.ConfettiGames2, GSM = window.ConfettiGameSession, U = GSM.util, K = window.ConfettiGames2Kit, W = G.WIRE.roulette;
  var h = U.h, add = U.add, btn = U.btn, txt = U.txt, show = U.show, usd = U.usd, usdShort = U.usdShort, perf = U.perf, lsGet = U.lsGet, lsSet = U.lsSet, reduced = U.reduced;
  var from6 = K.from6, cents = K.cents;
  var RL = M.RL, DZ = RL.DZ, PAYS = RL.PAYS, LAB = M.rlLabel;
  /* (the last spin's bets are kept under a new name: a European spot number means another bet on this table) */
  var LS = { chip: 'confetti.roulette.chip', last: 'confetti.roulette.us.last' };
  var UNIT = { game: 'roulette', name: 'roulette', unit: 'spin', Unit: 'Spin', units: 'spins', fixed: 'when the spin was taken', GS: null, capped: function () { return !!(ST && ST.capped); }, cap: function () { return ST ? ST.cap : null; } };
  var QUICK = [0.1, 1, 5, 25, 100], MORE = [0.1, 0.5, 1, 2, 5, 10, 25, 50, 100, 250, 500, 1000], SAID_MS = 1700, TAU = Math.PI * 2;
  /* the owner's picture, colour for colour */
  var INK = { red: '#c31e3c', black: '#000000', white: '#ffffff', frame: '#606060', label: '#455a64', green: '#1f7a4a', box: '#fbf8f0' };

  var el = {}, GS = null, OWED = null, ST = null, COL = null;
  /* the bets on the table, in the order they were first made: { kind, spot, c (cents), n (presses) } */
  var P = { chip: 5, bets: [], undo: [], last: null, res: null, why: '', key: null, said: 0, spun: false };
  var SPIN = null, history = [], usedCommits = {}, early = {};

  /* ==== words ==== */
  function ord(n) { return n === 0 ? -2 : n === DZ ? -1 : n; }
  function nums(kind, spot) { return M.rlNumbers(kind, spot); }
  /* the numbers a bet covers, as a person reads them: 0, 00, then 1 to 36 */
  function shown(kind, spot) { var a = nums(kind, spot); return a ? a.slice().sort(function (x, y) { return ord(x) - ord(y); }).map(LAB) : []; }
  function hasZero(kind, spot) { var a = nums(kind, spot); return !!a && (a.indexOf(0) >= 0 || a.indexOf(DZ) >= 0); }
  var ORD = ['first', 'second', 'third'], DOZ = ['1st 12', '2nd 12', '3rd 12'];
  function tagName(kind, spot) {
    var a = shown(kind, spot);
    if (kind === 1) return a[0];
    if (kind === 2 || kind === 4 || kind === 11 || (kind === 3 && hasZero(kind, spot))) return a.join('·');
    if (kind === 3 || kind === 5 || kind === 10) return a[0] + '–' + a[a.length - 1];
    if (kind === 7) return DOZ[spot];
    if (kind === 6) return 'Column ' + (spot + 1);
    if (kind === 8) return spot ? 'Black' : 'Red';
    return spot ? 'Odd' : 'Even';
  }
  function andList(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function sayName(kind, spot) {
    var a = shown(kind, spot);
    if (kind === 1) return 'number ' + a[0];
    if (kind === 2 || kind === 4 || (kind === 3 && hasZero(kind, spot))) return andList(a);
    if (kind === 11) return 'the top line (' + andList(a) + ')';
    if (kind === 3 || kind === 5 || kind === 10) return a[0] + ' to ' + a[a.length - 1];
    if (kind === 7) return 'the ' + ORD[spot] + ' dozen (' + a[0] + ' to ' + a[11] + ')';
    if (kind === 6) return 'the ' + ORD[spot] + ' column (' + a[0] + ' to ' + a[11] + ')';
    if (kind === 8) return spot ? 'black' : 'red';
    return spot ? 'odd' : 'even';
  }
  /* the label over the finger: the bet in a few words */
  function shortName(kind, spot) {
    var a = shown(kind, spot);
    if (kind === 1) return a[0];
    if (kind === 2 || kind === 4 || kind === 11 || (kind === 3 && hasZero(kind, spot))) return a.join(' · ');
    if (kind === 3 || kind === 5) return a[0] + ' to ' + a[a.length - 1];
    if (kind === 7) return DOZ[spot];
    if (kind === 6) return 'Column ' + (spot + 1);
    if (kind === 8) return spot ? 'Black' : 'Red';
    if (kind === 9) return spot ? 'Odd' : 'Even';
    return spot ? '19 to 36' : '1 to 18';
  }
  var KIND_WORD = [null, 'One number', 'Two numbers', 'Three numbers', 'Four that meet', 'Six in two rows', 'A column', 'A dozen', 'Red or black', 'Even or odd', 'Low or high', 'The top line'];
  function colorOf(n) { return M.rlColor(n); }
  function colorCls(n) { var c = colorOf(n); return c === 'red' ? ' is-red' : c === 'green' ? ' is-green' : ''; }
  /* a number and its colour in words: "17 black", "00" */
  function numWords(n) { return LAB(n) + (M.rlIsZero(n) ? '' : ' ' + colorOf(n)); }

  /* ==== THE TABLE: its size, drawn as his picture ==== */
  var GEO = null, ANCH = [], BOXES = [], CELL = {}, XBOX = {}, SPOT_AT = {};
  var SVGNS = 'http://www.w3.org/2000/svg';
  function sv(tag, attrs, parent, text) {
    var n = document.createElementNS(SVGNS, tag), k;
    for (k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  function r1(v) { return Math.round(v * 10) / 10; }
  /* the table's size from what the screen leaves: cw a number's width, rh a row's height; the zeros' row, the "2 to 1" row
     and the two columns of bets at the left follow the picture's proportions */
  function geometry(cw, rh, big) {
    var ow = Math.round(cw * (big ? 0.62 : 0.6)), iw = Math.round(cw * (big ? 0.64 : 0.66)), zh = Math.round(rh * 1.22), ch = Math.round(rh * (big ? 0.78 : 0.82));
    var fw = big ? 2 : 1.5, lw = big ? 2.5 : 2, gx0 = ow + iw, gy0 = zh, gy1 = zh + 12 * rh;
    return { cw: cw, rh: rh, ow: ow, iw: iw, zh: zh, ch: ch, fw: fw, lw: lw, gx0: gx0, gy0: gy0, gy1: gy1, W: gx0 + 3 * cw, H: gy1 + ch, rise: Math.round(zh * 0.2), big: !!big,
      /* (the figures as large as the chips on the lines around them leave: a chip never touches a figure) */
      fs: Math.round(rh * (big ? 0.62 : 0.6) * 10) / 10, chipS: Math.round(Math.min(cw * 0.36, rh * 0.44, big ? 24 : 19)), chipL: Math.round(Math.min(rh * 0.5, cw * 0.42, big ? 28 : 21)) };
  }
  /* where the board's own scroller and the bar are: the height the table may take with the page at its top */
  var RH_MIN = 20;
  function scroller() { return window.innerWidth >= 641 ? el.tsec : el.main; }
  var LAY = { at: 0, top: 0, bar: 0 };
  function boardTop() { var sc = scroller(); return el.board.getBoundingClientRect().top + (sc ? sc.scrollTop : 0); }
  function barTop() { return window.innerWidth >= 1280 ? 0 : window.innerWidth >= 641 ? window.innerHeight - el.cta.offsetHeight : el.cta.getBoundingClientRect().top; }
  function layout() {
    if (!el.board) return;
    LAY.at = perf(); LAY.top = boardTop(); LAY.bar = barTop();
    var wide = window.innerWidth >= 1280, mid = !wide && window.innerWidth >= 641, root = el.root;
    root.classList.toggle('is-tight', !wide && !mid && window.innerHeight < 640);
    var cs = getComputedStyle(el.tsec), pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0;
    var wc = Math.floor(el.tsec.clientWidth - pl - pr), br = el.board.getBoundingClientRect();
    var g, gap, sideW, wheel, cw, rh, room;
    if (wide) {
      /* a big screen: the table at the height of the screen, the wheel large beside it, the keys under the wheel */
      room = window.innerHeight - br.top - (el.tsec.scrollTop || 0) - 26;
      rh = Math.max(36, Math.min(58, Math.floor(room / 14.1)));
      cw = Math.round(rh * 1.42);
      g = geometry(cw, rh, true);
      gap = 40;
      sideW = Math.max(240, wc - g.W - gap);
    } else {
      /* a phone (and a narrow window): the table at the left, the wheel in the column at its right */
      gap = wc < 330 ? 6 : 8;
      cw = Math.max(37, Math.min(mid ? 66 : 58, Math.round(wc * (mid ? 0.118 : 0.119))));
      var bottom = mid ? window.innerHeight - el.cta.offsetHeight : el.cta.getBoundingClientRect().top;
      room = bottom - (br.top + (mid ? el.tsec.scrollTop : el.main.scrollTop)) - 8;
      rh = Math.floor((room - 2) / 14.04);
      /* the whole table on the screen at once, every bet in sight (the owner, 2026-11-30: "make all the betterin places
         fir on all the screen"): the rows give way down to RH_MIN; only a screen shorter than that scrolls the table */
      if (rh >= RH_MIN) rh = Math.min(mid ? 52 : 46, rh);
      else {
        /* too short for the whole table: it scrolls under the wheel, and at rest the bar's edge falls on a row's line */
        var best = 40, bestS = 1e9, t, room0 = room + 8;
        for (t = 36; t <= 44; t++) { var zh = Math.round(t * 1.22), q = (room0 - zh) / t, f = q - Math.floor(q), px = Math.min(f, 1 - f) * t, sc2 = px + Math.abs(t - 40) * 0.6; if (sc2 < bestS) { bestS = sc2; best = t; } }
        rh = best;
      }
      g = geometry(cw, rh, false);
      sideW = wc - g.W - gap;
      if (sideW < 96) { cw = Math.max(34, cw - Math.ceil((96 - sideW) / 4.3)); g = geometry(cw, rh, false); sideW = wc - g.W - gap; }
    }
    root.style.setProperty('--rl-bw', g.W + 'px');
    root.style.setProperty('--rl-bh', g.H + 'px');
    root.style.setProperty('--rl-gap', gap + 'px');
    root.style.setProperty('--rl-sw', Math.floor(sideW) + 'px');
    var key = [g.W, g.H, g.cw, g.rh, g.big].join('|');
    if (!GEO || GEO.key !== key) { g.key = key; GEO = g; drawBoard(); placeAll(); }
    /* the wheel: the column's width (a big screen: beside the last numbers, over the keys) */
    var histW = wide ? 66 : 0;
    if (wide) {
      var formH = el.form.offsetHeight || 260, avail = g.H - formH - 20;
      wheel = Math.floor(Math.max(170, Math.min(sideW - histW - 18, avail, 560)));
    } else wheel = Math.floor(Math.min(sideW, mid ? 340 : 280));
    root.style.setProperty('--rl-wd', wheel + 'px');
    /* (a big screen of little height, a laptop's: the wheel gives way until the key under it is in sight whole) */
    if (wide && el.go && el.form.contains(el.go)) {
      var over = el.go.getBoundingClientRect().bottom + (el.tsec.scrollTop || 0) - (window.innerHeight - 14);
      if (over > 0 && wheel > 170) { wheel = Math.max(170, Math.floor(wheel - over)); root.style.setProperty('--rl-wd', wheel + 'px'); }
    }
    if (wheel !== WH.size) { sizeWheel(wheel); drawWheelNow(); }
    histFit(wide, g, wheel);
  }

  /* ---- the board's drawing: one SVG, his colours ---- */
  function drawBoard() {
    var g = GEO, svg = el.svg, i, r, c, n;
    svg.textContent = '';
    CELL = {}; XBOX = {};
    svg.setAttribute('width', g.W); svg.setAttribute('height', g.H); svg.setAttribute('viewBox', '0 0 ' + g.W + ' ' + g.H);
    svg.style.setProperty('--rl-sx', (-g.cw * 0.12).toFixed(1) + 'px');
    svg.style.setProperty('--rl-sy', (g.rh * 0.04).toFixed(1) + 'px');
    svg.style.setProperty('--rl-zx', (g.cw * 0.13).toFixed(1) + 'px');
    var defs = sv('defs', {}, svg);
    /* the paper of the boxes: a hair lighter than the page, as a printed card */
    var paper = sv('g', { 'class': 'rl-paper' }, svg), cells = sv('g', { 'class': 'rl-cells' }, svg), labels = sv('g', { 'class': 'rl-labels' }, svg), frame = sv('g', { 'class': 'rl-frame' }, svg), rings = sv('g', { 'class': 'rl-rings' }, svg);
    void defs;
    var gx0 = g.gx0, gy0 = g.gy0, cw = g.cw, rh = g.rh, half = g.lw / 2;
    /* the zeros: two boxes under their roofs */
    [[0, gx0, 1.5 * cw], [DZ, gx0 + 1.5 * cw, 1.5 * cw]].forEach(function (z) {
      var x = z[1], w = z[2], pts = [[x, gy0], [x, g.rise], [x + w / 2, 0], [x + w, g.rise], [x + w, gy0]].map(function (p) { return r1(p[0]) + ',' + r1(p[1]); }).join(' ');
      var grp = sv('g', { 'class': 'rl-n is-zero ' + (z[0] ? 'is-z00' : 'is-z0') }, cells);
      var poly = sv('polygon', { points: pts, 'class': 'rl-zf' }, grp);
      var t = sv('text', { x: r1(x + w / 2), y: r1(g.rise + (gy0 - g.rise) * 0.53), 'class': 'rl-zt', 'font-size': r1(g.zh * 0.5) }, grp, LAB(z[0]));
      var ring = sv('polygon', { points: pts, 'class': 'rl-ring' }, rings);
      CELL[z[0]] = { g: grp, fill: poly, text: t, ring: ring, x: x, y: 0, w: w, h: gy0, cx: x + w / 2, cy: g.rise + (gy0 - g.rise) * 0.52 };
    });
    /* the numbers' ground is white: it is the thin lines between the squares */
    sv('rect', { x: gx0, y: gy0, width: 3 * cw, height: 12 * rh, fill: INK.white }, cells);
    for (r = 0; r < 12; r++) for (c = 0; c < 3; c++) {
      n = 3 * r + c + 1;
      var x0 = gx0 + c * cw + (c > 0 ? half : 0), x1 = gx0 + (c + 1) * cw - (c < 2 ? half : 0), y0 = gy0 + r * rh + (r > 0 ? half : 0), y1 = gy0 + (r + 1) * rh - (r < 11 ? half : 0);
      var grp2 = sv('g', { 'class': 'rl-n ' + (RL.isRed[n] ? 'is-red' : 'is-black') }, cells);
      var sq = sv('rect', { x: r1(x0), y: r1(y0), width: r1(x1 - x0), height: r1(y1 - y0), 'class': 'rl-sq' }, grp2);
      var tx = sv('text', { x: r1(gx0 + (c + 0.5) * cw), y: r1(gy0 + (r + 0.5) * rh - 0.02 * g.fs), 'class': 'rl-nt', 'font-size': g.fs }, grp2, String(n));
      var rg = sv('rect', { x: r1(x0 + 1.25), y: r1(y0 + 1.25), width: r1(x1 - x0 - 2.5), height: r1(y1 - y0 - 2.5), 'class': 'rl-ring' }, rings);
      CELL[n] = { g: grp2, fill: sq, text: tx, ring: rg, x: gx0 + c * cw, y: gy0 + r * rh, w: cw, h: rh, cx: gx0 + (c + 0.5) * cw, cy: gy0 + (r + 0.5) * rh };
    }
    /* the bets down the left and under the columns: paper boxes ruled in the frame's grey, the words in his slate */
    function box(kind, spot, x, y, w, hh, draw) {
      var grp = sv('g', { 'class': 'rl-x' }, paper);
      var rc = sv('rect', { x: r1(x), y: r1(y), width: r1(w), height: r1(hh), 'class': 'rl-xf' }, grp);
      var lab = sv('g', { 'class': 'rl-xt' }, labels);
      draw(lab, x + w / 2, y + hh / 2, w, hh);
      var rg = sv('rect', { x: r1(x + 2), y: r1(y + 2), width: r1(w - 4), height: r1(hh - 4), 'class': 'rl-ring is-box', rx: 2 }, rings);
      XBOX[kind + ':' + spot] = { g: grp, fill: rc, lab: lab, ring: rg, x: x, y: y, w: w, h: hh };
    }
    function turned(lab, cx, cy, size, parts) {
      var t = sv('text', { transform: 'translate(' + r1(cx) + ' ' + r1(cy) + ') rotate(90)', 'class': 'rl-lt', 'font-size': r1(size) }, lab);
      parts.forEach(function (p) { if (typeof p === 'string') add(t, document.createTextNode(p)); else sv('tspan', { 'class': 'rl-sup', 'font-size': r1(size * 0.56), dy: r1(-size * 0.36) }, t, p.sup), sv('tspan', { dy: r1(size * 0.36) }, t, ' '); });
      return t;
    }
    var OUTER = [[10, 0, '1 to 18'], [9, 0, 'EVEN'], [8, 0, null], [8, 1, null], [9, 1, 'ODD'], [10, 1, '19 to 36']];
    OUTER.forEach(function (o, k) {
      box(o[0], o[1], 0, gy0 + 2 * k * rh, g.ow, 2 * rh, function (lab, cx, cy, w, hh) {
        if (o[2]) { turned(lab, cx, cy, Math.min(w * 0.44, hh * 0.17, g.big ? 19 : 13), [o[2]]); return; }
        /* the diamonds, red and black, each in a white halo */
        var dw = Math.min(w * 0.3, hh * 0.15), dh = Math.min(hh * 0.33, dw * 1.85);
        sv('polygon', { points: [[cx, cy - dh], [cx + dw, cy], [cx, cy + dh], [cx - dw, cy]].map(function (p) { return r1(p[0]) + ',' + r1(p[1]); }).join(' '), 'class': 'rl-dia', fill: o[1] ? INK.black : INK.red, stroke: INK.white, 'stroke-width': g.big ? 3 : 2, 'stroke-linejoin': 'round', 'paint-order': 'stroke' }, lab);
      });
    });
    [0, 1, 2].forEach(function (d) {
      box(7, d, g.ow, gy0 + 4 * d * rh, g.iw, 4 * rh, function (lab, cx, cy, w, hh) {
        turned(lab, cx, cy, Math.min(w * 0.5, hh * 0.13, g.big ? 25 : 17), [String(d + 1), { sup: ['st', 'nd', 'rd'][d] }, '12']);
      });
    });
    [0, 1, 2].forEach(function (c) {
      box(6, c, gx0 + c * cw, g.gy1, cw, g.ch, function (lab, cx, cy, w, hh) {
        sv('text', { x: r1(cx), y: r1(cy + hh * 0.02), 'class': 'rl-lt', 'font-size': r1(Math.min(hh * 0.42, w * 0.25, g.big ? 17 : 12.5)) }, lab, '2 to 1');
      });
    });
    /* the frame: his grey, round the zeros, the numbers, every box */
    var fw = g.fw, f = function (d) { sv('path', { d: d, 'class': 'rl-fl', 'stroke-width': fw }, frame); };
    var zl = r1(gx0), zm = r1(gx0 + 1.5 * cw), zr = r1(gx0 + 3 * cw);
    f('M' + zl + ' ' + gy0 + 'V' + g.rise + 'L' + r1(gx0 + 0.75 * cw) + ' 0L' + zm + ' ' + g.rise + 'L' + r1(gx0 + 2.25 * cw) + ' 0L' + zr + ' ' + g.rise + 'V' + gy0);
    f('M' + zm + ' ' + g.rise + 'V' + gy0);
    f('M0 ' + gy0 + 'H' + zr + 'V' + r1(g.H) + 'H' + zl + 'V' + r1(g.gy1) + 'H0Z');
    f('M' + g.ow + ' ' + gy0 + 'V' + g.gy1);
    f('M' + zl + ' ' + gy0 + 'V' + g.gy1);
    f('M' + zl + ' ' + g.gy1 + 'H' + zr);
    for (i = 1; i < 6; i++) f('M0 ' + r1(gy0 + 2 * i * rh) + 'H' + g.ow);
    for (i = 1; i < 3; i++) f('M' + g.ow + ' ' + r1(gy0 + 4 * i * rh) + 'H' + zl);
    for (i = 1; i < 3; i++) f('M' + r1(gx0 + i * cw) + ' ' + g.gy1 + 'V' + r1(g.H));
    anchors();
    paintBoard();
  }

  /* ---- every bet's place on the table: where its chip lies, how far a press reaches ----
     ANCH: the places among the numbers, the nearest to a press wins (a number's own square counts a little closer);
     BOXES: the bets down the left and under the columns, each its box (and the page's edge beside it). */
  function anchors() {
    var g = GEO, gx0 = g.gx0, gy0 = g.gy0, cw = g.cw, rh = g.rh, r, c, n, k;
    ANCH = []; BOXES = []; SPOT_AT = {};
    var cs = g.chipS, cl = g.chipL;
    function A(kind, list, x, y, wt, cx, cy, d) {
      var spot = M.rlSpot(kind, list);
      if (spot < 0) return;
      var a = { kind: kind, spot: spot, x: x, y: y, wt: wt, cx: cx == null ? x : cx, cy: cy == null ? y : cy, d: d || cl };
      ANCH.push(a); SPOT_AT[kind + ':' + spot] = a;
    }
    /* the numbers: the chip in the square's top right corner, smaller, the figure stepping aside for it */
    for (n = 1; n <= 36; n++) { var C = CELL[n]; A(1, [n], C.cx, C.cy, 1.45, C.x + C.w - cs / 2 - 2, C.y + cs / 2 + 2, cs); }
    /* (0's chip at the left end of its box, 00's at the right end: the line between them is 0-00's) */
    [0, DZ].forEach(function (z) { var C = CELL[z]; A(1, [z], C.cx, C.cy + 1, 1.45, z ? C.x + C.w - cs / 2 - 4 : C.x + cs / 2 + 4, C.cy, cs); });
    /* the zeros' own: 0-00 on the line between them; 0-1, 0-2, 00-2, 00-3 on their line over the first row; the trios
       where three meet; the top line at the outer corner of that line */
    A(2, [0, DZ], gx0 + 1.5 * cw, CELL[0].cy + 1, 1);
    A(2, [0, 1], gx0 + 0.5 * cw, gy0, 1);
    A(2, [0, 2], gx0 + 1.25 * cw, gy0, 1);
    A(2, [DZ, 2], gx0 + 1.75 * cw, gy0, 1);
    A(2, [DZ, 3], gx0 + 2.5 * cw, gy0, 1);
    A(3, [0, 1, 2], gx0 + cw, gy0, 1);
    A(3, [0, DZ, 2], gx0 + 1.5 * cw, gy0, 1);
    A(3, [DZ, 2, 3], gx0 + 2 * cw, gy0, 1);
    A(11, [0, DZ, 1, 2, 3], gx0, gy0, 1.05);
    for (r = 0; r < 12; r++) {
      var y = gy0 + (r + 0.5) * rh, yb = gy0 + (r + 1) * rh;
      /* two side by side; the row at its outer end */
      for (c = 0; c < 2; c++) A(2, [3 * r + c + 1, 3 * r + c + 2], gx0 + (c + 1) * cw, y, 1);
      A(3, [3 * r + 1, 3 * r + 2, 3 * r + 3], gx0, y, 1.08);
      if (r === 11) continue;
      /* across the line to the next row: two, four where they meet, six at the outer end */
      for (c = 0; c < 3; c++) A(2, [3 * r + c + 1, 3 * r + c + 4], gx0 + (c + 0.5) * cw, yb, 1);
      for (c = 0; c < 2; c++) { k = 3 * r + c + 1; A(4, [k, k + 1, k + 3, k + 4], gx0 + (c + 1) * cw, yb, 1); }
      A(5, [1, 2, 3, 4, 5, 6].map(function (i) { return 3 * r + i; }), gx0, yb, 1.05);
    }
    /* the boxes: the chip at the box's lower end, clear of its words */
    Object.keys(XBOX).forEach(function (key) {
      var b = XBOX[key], p = key.split(':'), kind = Number(p[0]), spot = Number(p[1]), col = kind === 6;
      var a = { kind: kind, spot: spot, box: b, cx: b.x + b.w / 2, cy: col ? b.y + b.h - cl * 0.42 : b.y + b.h - Math.min(b.h * 0.16, cl * 0.9), d: cl, x: b.x + b.w / 2, y: b.y + b.h / 2 };
      /* (a column's chip on the foot of its "2 to 1": the box is too short for the words and a chip side by side) */
      if (col) a.cy = b.y + b.h - 0.5;
      BOXES.push(a); SPOT_AT[key] = a;
    });
  }
  /* the bet a press at (x, y) on the board means (null: none). touch: a finger (the reach is a little longer) */
  function hitAt(x, y, touch) {
    var g = GEO, i, a, best = null, bd = Infinity, d;
    if (!g) return null;
    /* (the rows' outer ends reach a little into the dozens: never as far as a dozen's middle, where a finger aims for it) */
    var mL = Math.max(5, Math.min(10, g.iw * 0.25)), right = g.gx0 + 3 * g.cw;
    if (x >= g.gx0 - mL && x <= right + (touch ? 8 : 3) && y >= (touch ? -10 : -2) && y <= g.gy1) {
      for (i = 0; i < ANCH.length; i++) {
        a = ANCH[i];
        d = Math.sqrt((x - a.x) * (x - a.x) + (y - a.y) * (y - a.y)) / a.wt;
        if (d < bd) { bd = d; best = a; }
      }
      return best;
    }
    for (i = 0; i < BOXES.length; i++) {
      a = BOXES[i]; var b = a.box, l = b.x - (b.x <= 0.5 ? (touch ? 18 : 6) : 0), bt = b.y + b.h + (a.kind === 6 ? (touch ? 14 : 4) : 0);
      if (x >= l && x <= b.x + b.w && y >= b.y && y <= bt) return a;
    }
    /* just above the zeros' roofs, or beside the board: the nearest place within a finger's reach */
    if (touch) {
      for (i = 0; i < ANCH.length; i++) { a = ANCH[i]; d = Math.hypot(x - a.x, y - a.y); if (d < bd) { bd = d; best = a; } }
      if (bd <= 16) return best;
    }
    return null;
  }

  /* ---- what the table shows: the numbers a press covers lit (the rest quiet), the number that came up, the boxes it
     won in ---- */
  var LITSET = null, LITSPOT = null;
  function paintBoard() {
    var hit = P.res ? P.res.number : null, on = LITSET, n, key, i;
    el.board.classList.toggle('is-preview', !!on);
    for (n = 0; n <= DZ; n++) {
      var C = CELL[n];
      if (!C) continue;
      C.g.classList.toggle('is-on', !!(on && on[n]));
      C.g.classList.toggle('is-hit', n === hit);
      C.ring.classList.toggle('is-on', !!(on && on[n]) || n === hit);
      C.ring.classList.toggle('is-hit', n === hit);
      C.g.classList.toggle('has-chip', !!betOf(1, n));
    }
    winMark(hit);
    for (key in XBOX) {
      var b = XBOX[key], p = key.split(':'), kind = Number(p[0]), spot = Number(p[1]), isLit = !!(LITSPOT && LITSPOT.kind === kind && LITSPOT.spot === spot), won = hit != null && M.rlCovers(kind, spot, hit);
      b.g.classList.toggle('is-on', isLit);
      b.lab.classList.toggle('is-on', isLit || !on);
      b.g.classList.toggle('is-hit', won);
      b.ring.classList.toggle('is-on', isLit || won);
    }
    void i;
  }
  /* the number that came up: a white frame laid over its square (its own element: it comes in by transform and opacity
     alone, so the ball's last moments never wait for the table to be painted again) */
  var WIN = { el: null, n: null, key: '' };
  function winMark(n) {
    var C = n == null ? null : CELL[n], key = C ? n + '|' + GEO.key : '';
    if (key === WIN.key) return;
    WIN.key = key;
    if (WIN.el) { WIN.el.remove(); WIN.el = null; }
    if (!C) return;
    var z = M.rlIsZero(n), top = z ? 0 : C.y, hh = z ? GEO.gy0 : C.h, w = h('i', 'rl-win' + (z ? ' is-zero' : ''));
    w.style.width = C.w + 'px'; w.style.height = hh + 'px';
    w.style.transform = 'translate(' + C.x + 'px,' + top + 'px)';
    if (z) {
      /* (a zero's box has a roof: its frame follows it) */
      var r = GEO.rise, W2 = C.w, H2 = hh, pts = '1.5,' + (H2 - 1.5) + ' 1.5,' + (r + 1) + ' ' + (W2 / 2) + ',1.5 ' + (W2 - 1.5) + ',' + (r + 1) + ' ' + (W2 - 1.5) + ',' + (H2 - 1.5);
      w.innerHTML = '<svg width="' + W2 + '" height="' + H2 + '" viewBox="0 0 ' + W2 + ' ' + H2 + '" aria-hidden="true" focusable="false"><polygon points="' + pts + '" fill="none" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>';
    }
    w.setAttribute('aria-hidden', 'true');
    el.chipl.insertBefore(w, el.chipl.firstChild);
    WIN.el = w;
  }
  function lightSpot(a) {
    if (!a) { LITSET = null; LITSPOT = null; paintBoard(); return; }
    var set = {};
    nums(a.kind, a.spot).forEach(function (x) { set[x] = true; });
    LITSET = set; LITSPOT = a;
    paintBoard();
  }

  /* ---- a press on the table: the preview, then the chip ---- */
  var PRESS = null, HOVER = null, KEYAT = null;
  function local(ev) { var r = el.board.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; }
  function preview(a, at, how) {
    if (!a) { el.ghost.hidden = true; el.bubble.hidden = true; lightSpot(null); return; }
    /* (a pointer passing over the table quiets the rest of it less than a finger's press does) */
    el.board.classList.toggle('is-hover', how === 'mouse' && !PRESS);
    lightSpot(a);
    /* where the chip will lie: a ring with its amount */
    var gh = el.ghost, d = a.d + 6;
    gh.style.width = d + 'px'; gh.style.height = d + 'px';
    gh.style.transform = 'translate(' + (a.cx - d / 2).toFixed(1) + 'px,' + (a.cy - d / 2).toFixed(1) + 'px)';
    gh.hidden = false;
    /* the label: over the finger (it covers the place itself), beside the pointer, or over the place for a key */
    var bb = el.bubble, word = shortName(a.kind, a.spot), lay = bb._key !== a.kind + ':' + a.spot;
    if (lay) {
      bb._key = a.kind + ':' + a.spot;
      bb.textContent = '';
      add(bb, [h('span', 'rl-bchip', K.chipWord(P.chip)), h('b', a.kind === 1 ? colorCls(nums(1, a.spot)[0]).trim() : '', word), h('i', null, PAYS[a.kind] + ' to 1')]);
    }
    bb.hidden = false;
    var bw = bb.offsetWidth || 120, bh = bb.offsetHeight || 34, x = at ? at.x : a.cx, y = at ? at.y : a.cy, up = how === 'touch' ? 62 : how === 'key' ? 26 : 34;
    /* (over the table: a little into the page's edge at its left and toward the wheel at its right, never off the screen) */
    var brr = el.board.getBoundingClientRect(), minX = -Math.max(0, Math.min(14, brr.left - 4)), maxX = Math.min(GEO.W + 40, window.innerWidth - 4 - brr.left) - bw;
    var bx = maxX < minX ? (GEO.W - bw) / 2 : Math.max(minX, Math.min(maxX, x - bw / 2)), by = y - up - bh;
    /* (never under the page's top bar: then below the finger instead) */
    var topLimit = el.main.getBoundingClientRect().top - brr.top + 4;
    if (by < topLimit) by = y + (how === 'touch' ? 44 : 24);
    bb.style.transform = 'translate(' + bx.toFixed(1) + 'px,' + by.toFixed(1) + 'px)';
  }
  function sameA(a, b) { return a === b || (!!a && !!b && a.kind === b.kind && a.spot === b.spot); }
  function onDown(ev) {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    if (!GEO) return;
    if (busy()) { if (SPIN && SPIN.phase !== 'said') { GS.say('No more bets: the ball is rolling.', true, 2500); paintSay(); } return; }
    var p = local(ev), touch = ev.pointerType !== 'mouse', a = hitAt(p.x, p.y, touch);
    PRESS = { id: ev.pointerId, touch: touch, a: a, x0: ev.clientX, y0: ev.clientY, t0: perf(), moved: 0, locked: false };
    HOVER = null;
    preview(a, p, touch ? 'touch' : 'mouse');
    /* a finger held still for a moment holds the table: from then on it slides any way to move the bet (the page does not
       scroll under it); a finger that drags at once scrolls the page, and nothing is put down */
    if (touch) { var pr = PRESS; pr.lockT = setTimeout(function () { if (PRESS === pr && pr.moved < 7) { pr.locked = true; el.board.classList.add('is-held'); if (navigator.vibrate && !reduced()) { try { navigator.vibrate(6); } catch (e) { /* none */ } } } }, 240); }
    try { el.board.setPointerCapture(ev.pointerId); } catch (e) { /* the press still works */ }
  }
  function endPress() { if (PRESS && PRESS.lockT) clearTimeout(PRESS.lockT); el.board.classList.remove('is-held'); PRESS = null; }
  function onMove(ev) {
    var p = local(ev);
    if (PRESS && ev.pointerId === PRESS.id) {
      PRESS.moved = Math.max(PRESS.moved, Math.hypot(ev.clientX - PRESS.x0, ev.clientY - PRESS.y0));
      var a = hitAt(p.x, p.y, PRESS.touch);
      /* far off the table: nothing will be put down */
      var g = GEO, off = p.x < -28 || p.y < -28 || p.x > g.W + 20 || p.y > g.H + 28;
      if (off) a = null;
      if (!sameA(a, PRESS.a)) { PRESS.a = a; if (a && PRESS.touch && navigator.vibrate) { try { navigator.vibrate(4); } catch (e) { /* none */ } } }
      preview(a, p, PRESS.touch ? 'touch' : 'mouse');
      return;
    }
    if (ev.pointerType === 'mouse' && !busy()) {
      var h2 = hitAt(p.x, p.y, false);
      if (!sameA(h2, HOVER) || h2) { HOVER = h2; preview(h2, p, 'mouse'); }
    }
  }
  function onUp(ev) {
    if (!PRESS || ev.pointerId !== PRESS.id) return;
    var a = PRESS.a, touch = PRESS.touch;
    endPress();
    try { el.board.releasePointerCapture(ev.pointerId); } catch (e) { /* released */ }
    if (touch) preview(null);
    if (a) press(a.kind, a.spot);
    if (!touch) { var p = local(ev); HOVER = hitAt(p.x, p.y, false); preview(HOVER, p, 'mouse'); }
  }
  function onCancel(ev) { if (PRESS && ev.pointerId === PRESS.id) { endPress(); preview(null); } }
  function onLeave(ev) { if (ev.pointerType === 'mouse' && !PRESS) { HOVER = null; preview(null); } }
  /* the keyboard: the arrows move between the places (the nearest one that way), Enter puts a chip down */
  function allPlaces() { return ANCH.concat(BOXES); }
  function onKey(ev) {
    var k = ev.key, dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    if (k === 'Escape') { KEYAT = null; preview(null); return; }
    if (k === 'Enter' || k === ' ') { if (KEYAT) { ev.preventDefault(); press(KEYAT.kind, KEYAT.spot); preview(KEYAT, null, 'key'); } return; }
    if (!dir) return;
    ev.preventDefault();
    if (busy()) return;
    var cur = KEYAT || SPOT_AT['1:1'], best = null, bs = Infinity;
    if (KEYAT) allPlaces().forEach(function (a) {
      var dx = a.x - cur.x, dy = a.y - cur.y, along = dx * dir[0] + dy * dir[1], side = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]);
      if (along < 2) return;
      var s = along + side * 2.2;
      if (s < bs) { bs = s; best = a; }
    });
    KEYAT = KEYAT ? best || KEYAT : cur;
    preview(KEYAT, null, 'key');
    txt(el.spotSay, KIND_WORD[KEYAT.kind] + ': ' + sayName(KEYAT.kind, KEYAT.spot) + '. Pays ' + PAYS[KEYAT.kind] + ' to 1.');
  }

  /* ---- the chips on the table: one where each bet lies, its total on it; a stack when pressed more than once ---- */
  var CHIPS = {};
  function marks() { return P.res && P.res.marks ? P.res : null; }
  function placeAll() { Object.keys(CHIPS).forEach(function (k) { CHIPS[k].remove(); }); CHIPS = {}; if (GS && GS.S.booted) paintChipsOn(); }
  function paintChipsOn() {
    if (!GEO) return;
    var want = {}, R = marks();
    P.bets.forEach(function (b) {
      var k = b.kind + ':' + b.spot, a = SPOT_AT[k], word = K.chipWord(b.c / 100);
      if (!a) return;
      want[k] = true;
      var cls = 'rl-chip' + (b.kind === 1 ? ' is-sm' : '') + (word.length > 3 ? ' is-long' : word.length > 2 ? ' is-mid' : '') + ((b.n || 1) > 1 ? ' is-stack' : '') + (R ? (R.wins[k] != null ? ' is-won' : ' is-lost') : '');
      var c = CHIPS[k];
      if (!c) {
        c = CHIPS[k] = h('span', cls + ' is-new', h('b', null, word));
        c.style.width = a.d + 'px'; c.style.height = a.d + 'px';
        c.style.transform = 'translate(' + (a.cx - a.d / 2).toFixed(1) + 'px,' + (a.cy - a.d / 2).toFixed(1) + 'px)';
        c.style.setProperty('--rl-cd', a.d + 'px');
        el.chipl.appendChild(c);
        c._bump = b.bump;
        setTimeout(function () { c.classList.remove('is-new'); }, 260);
        return;
      }
      if (b.bump && b.bump !== c._bump && !reduced() && c.animate) c.firstChild.animate([{ transform: 'translateY(-4px) scale(1.16)' }, { transform: 'none' }], { duration: 170, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.25)' });
      c._bump = b.bump;
      if (c.firstChild.textContent !== word) c.firstChild.textContent = word;
      var keepNew = c.classList.contains('is-new') ? ' is-new' : '';
      if (c.className !== cls + keepNew) c.className = cls + keepNew;
    });
    Object.keys(CHIPS).forEach(function (k) { if (!want[k]) { CHIPS[k].remove(); delete CHIPS[k]; } });
    paintBoard();
  }

  /* ==== the bets ==== */
  function betOf(kind, spot) { for (var i = 0; i < P.bets.length; i++) if (P.bets[i].kind === kind && P.bets[i].spot === spot) return P.bets[i]; return null; }
  function totalC(list) { return (list || P.bets).reduce(function (a, b) { return a + b.c; }, 0); }
  function chipsBig(list) { return (list || P.bets).map(function (b) { return { kind: b.kind, spot: b.spot, stake: BigInt(b.c) * 10000n }; }); }
  function b6(v) { return v == null ? null : BigInt(Math.round(v * 100)) * 10000n; }
  /* the table's limits now: the status frame's (the limit, the house's room, the most a spin may stake) */
  function st() { return { cap: ST ? ST.cap : null, room: ST ? ST.room : null, maxBet: ST && ST.maxBet != null ? ST.maxBet : b6(GS.S.maxBet), floorBps: 10000 }; }
  function minChip() { return GS.S.minBet > 0 ? GS.S.minBet : 0.1; }
  /* the table that takes a big bet (config contracts.roulette2): every chip up to the spin's most is taken; a win above
     what the contract pays now is paid up to it and the rest is owed by the owner, by hand */
  function bigOn() { return !!(ST && ST.big); }
  function owedAbove() { return ST && ST.owedAbove != null ? ST.owedAbove : null; }
  /* the profit above which the bets down are owed by hand on the big table (null: none of them can win that much) */
  /* the largest stake of the chips down now that is paid in full at the cap (the same layout, scaled down) */
  function fullPay6(oa) { var mx = profits().max, t = BigInt(totalC()) * 10000n; return oa != null && mx > 0n ? t * oa / mx : null; }
  function overOwed() { var oa = bigOn() ? owedAbove() : null; return oa != null && P.bets.length && profits().max > oa ? oa : null; }
  function beside() { return !!(el.root && el.root.classList.contains('is-beside')); }
  function busy() { return !!SPIN && SPIN.phase !== 'said'; }
  /* may c cents more go on this spot now: '' or the reason, in the page's words */
  function canAdd(kind, spot, c) {
    var S = GS.S, s = st(), down = totalC(), chips = chipsBig(), v6 = BigInt(c) * 10000n, name = sayName(kind, spot);
    if (c < Math.round(minChip() * 100)) return 'The least a chip may be is ' + usd(minChip()) + '.';
    if (!betOf(kind, spot) && P.bets.length >= (ST ? ST.maxChips : RL.MAX_CHIPS)) return 'A spin carries ' + (ST ? ST.maxChips : RL.MAX_CHIPS) + ' bets at most. Add to one that is down, or take one off.';
    if (s.maxBet != null && BigInt(down + c) * 10000n > s.maxBet) return 'A spin may stake ' + usdShort(from6(s.maxBet)) + ' in all at most' + (down ? ': ' + usdShort(down / 100) + ' is down.' : '.');
    /* (a spin is never cut: the table's limit is the most these bets may win together, so a chip that would take a
       number's win over it is not put down) */
    var most = bigOn() ? null : M.rlRoomFor(chips, kind, spot, s);
    if (most != null && v6 > most) {
      var m = U.floorCents(from6(most)), has = betOf(kind, spot), lim = M.limitNow(s), head = 'This table pays up to ' + (lim != null ? usdShort(U.floorCents(from6(lim))) : 'its limit') + ' on one spin: ';
      return m >= minChip() ? head + usd(m) + (has ? ' more' : '') + ' at most on ' + name + ' (it pays ' + PAYS[kind] + ' to 1).' : head + 'nothing ' + (has || down ? 'more ' : '') + 'fits on ' + name + ' (it pays ' + PAYS[kind] + ' to 1).';
    }
    if (S.bal != null && (down + c) / 100 > S.bal + 1e-9) return GS.holds() + ': not enough for ' + usdShort(c / 100) + ' more.';
    return '';
  }
  /* a press on a spot: the chosen chip goes down on it (or the reason it cannot) */
  function press(kind, spot) {
    if (busy()) return;
    if (!nums(kind, spot)) return;
    var c = Math.round(P.chip * 100), why = canAdd(kind, spot, c);
    if (why) { GS.say(why, false, 7000); paintAll(); return; }
    clearResult();
    var b = betOf(kind, spot);
    if (b) { b.c += c; b.n = (b.n || 1) + 1; } else { b = { kind: kind, spot: spot, c: c, n: 1, isNew: true }; P.bets.push(b); }
    P.undo.push({ op: 'add', kind: kind, spot: spot, c: c });
    if (P.undo.length > 200) P.undo.shift();
    GS.say('');
    K.buzz(0);
    b.bump = perf();
    live(usdShort(c / 100) + ' on ' + sayName(kind, spot) + '. ' + usdShort(totalC() / 100) + ' down in all.');
    paintAll();
  }
  function takeOff(bet) {
    if (busy()) return;
    var i = P.bets.indexOf(bet); if (i < 0) return;
    clearResult();
    P.bets.splice(i, 1);
    P.undo.push({ op: 'off', bet: { kind: bet.kind, spot: bet.spot, c: bet.c, n: bet.n }, at: i });
    GS.say('');
    paintAll();
  }
  function undo() {
    if (busy()) return;
    var u = P.undo.pop(); if (!u) return;
    clearResult();
    if (u.op === 'add') { var b = betOf(u.kind, u.spot); if (b) { b.c -= u.c; b.n = Math.max(1, (b.n || 1) - 1); if (b.c <= 0) P.bets.splice(P.bets.indexOf(b), 1); } }
    else if (u.op === 'off') P.bets.splice(Math.min(u.at, P.bets.length), 0, u.bet);
    else if (u.op === 'set') P.bets = u.was;
    GS.say('');
    paintAll();
  }
  function clearAll() {
    if (busy() || !P.bets.length) return;
    clearResult();
    P.undo.push({ op: 'set', was: P.bets });
    P.bets = [];
    GS.say('');
    paintAll();
  }
  /* the last spin's bets, down again */
  function repeat() {
    if (busy() || !P.last || !P.last.length) return;
    clearResult();
    P.undo.push({ op: 'set', was: P.bets });
    P.bets = P.last.map(function (b) { return { kind: b.kind, spot: b.spot, c: b.c, n: b.n || 1, isNew: true }; });
    GS.say('');
    paintAll();
  }
  function clearResult() { if (P.res) { P.res = null; } }

  /* ==== a spin ==== */
  function freeCommit() { var c = GS.S.commits || [], i; for (i = 0; i < c.length; i++) if (!usedCommits[c[i]]) return c[i]; return null; }
  function spin() {
    var chips = chipsBig(), stake6 = M.rlStake(chips), nonce = GS.nextNonce(), commit = freeCommit();
    if (!commit || !chips.length) return;
    var seed = GS.playerSeed({ chips: chips }), cap6 = ST && ST.cap != null ? ST.cap : 0n;
    var bet = { player: GS.me(), chips: chips, payCap: cap6, commit: commit, playerSeed: seed, nonce: nonce };
    bet.sig = GS.sign('bet', bet);
    clearResult(); GS.say('');
    endPress(); KEYAT = null; preview(null);
    SPIN = { nonce: String(nonce), gameId: '', chips: chips, bets: P.bets.map(function (b) { return { kind: b.kind, spot: b.spot, c: b.c, n: b.n || 1 }; }), stake6: stake6, usd: totalC() / 100, commit: commit, playerSeed: seed,
      signed6: cap6, cap6: null, phase: 'sent', number: null, paid: false, contract: GS.S.demo ? 'demo' : String(GS.S.addr || '') };
    if (!GS.send(W.bet(bet))) { SPIN = null; GS.say('The connection dropped. Nothing was bet.', false, 5000); paintAll(); return; }
    usedCommits[commit] = true;
    P.last = SPIN.bets; lsSet(LS.last, JSON.stringify(P.last));
    P.spun = true;
    wheelStart();
    paintAll();
  }
  function onOpened(m) {
    var s = SPIN;
    if (!s || s.nonce !== m.nonce) return;
    s.gameId = m.gameId; s.phase = 'open';
    if (m.payCap != null) s.cap6 = m.payCap;
    if (!s.paid) { s.paid = true; GS.demoMove(-s.usd); GS.spent(s.usd); }
    paintForm();
    if (early[m.gameId]) { var r = early[m.gameId]; delete early[m.gameId]; onDraw(r); }
  }
  function onDraw(raw) {
    var d = W.draw(raw), s = SPIN;
    /* a spin's draw that came before its "opened": kept until the spin has its number (a server may not send in order) */
    if (s && !s.gameId && d.gameId) { early[d.gameId] = raw; return; }
    if (!s || d.gameId !== s.gameId || s.number != null || !(d.number >= 0 && d.number <= DZ)) return;
    s.number = d.number;
    /* what the chips return on that number, and the table's limit on it: this page's own sum (the server's follows in "settled") */
    var cap6 = s.cap6 != null ? s.cap6 : s.signed6 > 0n ? s.signed6 : null, rp = M.rlReturns(s.chips, s.number), c = M.capCut(rp, s.stake6, cap6);
    s.rule6 = rp; s.pay6 = c.payout; s.closed = bigOn() && !!c.cut; s.cut = bigOn() ? null : K.cutOf(c, cap6); s.capUsd = cap6 != null ? from6(cap6) : null;
    s.wins = {}; M.rlWins(s.chips, s.number).forEach(function (w) { s.wins[w.kind + ':' + w.spot] = from6(w.returns); });
    s.phase = 'known';
    wheelLand(s.number);
    paintKey(); paintSay();
  }
  /* the ball is in its pocket: the number is said, the money moves */
  function landed() {
    var s = SPIN;
    if (!s || s.phase !== 'known') return;
    s.phase = 'said';
    /* (said to the cent below what is paid; the record keeps the payout whole, to the millionth: games2.js) */
    var pay = K.floor6(s.pay6), net = cents(pay - s.usd), n = s.number;
    K.payDemo(GS, s.pay6);
    if (GS.S.demo && GS.demoRefill(Math.max(s.usd, minChip()))) GS.say(GS.refillWords(), true, 6000);
    var res = words(s, pay, net); if (s.closed && !(ST && ST.capped)) { GS.S.paused = true; document.documentElement.classList.add('gm-closed'); }      /* (the house is empty: the table is closed; the next status says so too) */
    var R = P.res = { number: n, wins: s.wins, pay: pay, net: net, words: res, cut: s.cut, gameId: s.gameId, usd: s.usd, at: perf(), mult: s.usd > 0 ? from6(s.rule6) / s.usd : 0, marks: true };
    setTimeout(function () { if (P.res === R && R.marks) { R.marks = false; paintAll(); } }, 3400);
    P.said = perf();
    record(s, pay, net, res);
    if (!GS.S.demo) GS.readSoon();
    live(res.say);
    /* the moment scales with the win: from ten times the stake the flip's paper flies and the win is said on a card,
       over the table (the wheel beside it keeps its number in sight) */
    if (P.res.mult >= 10 && net > 0) {
      var lv = K.bigLevel(P.res.mult), wr = el.wheel.getBoundingClientRect();
      K.burst(wr.left + wr.width / 2, wr.top + wr.height * 0.45, lv);
      K.bigCard(el.board, '+' + usd(cents(net + (s.cut ? s.cut.owed : 0))), s.closed ? (ST && ST.capped ? 'the most a win pays now' : 'everything in the house') : numWords(n) + (s.bets.length === 1 ? ' · ' + PAYS[s.bets[0].kind] + ' to 1' : ''), lv, 2600);
      K.buzz(Math.max(0.3, lv));
    }
    paintAll();
    setTimeout(function () { if (SPIN === s) { SPIN = null; paintAll(); } }, SAID_MS);
  }
  /* the result in plain words: the line over the key, the key itself, the list */
  function words(s, pay, net) {
    var n = s.number, head = numWords(n) + '. ', stake = usdShort(s.usd);
    if (s.closed) return K.owedBig(UNIT, numWords(n), s.gameId, pay, null, net);
    if (s.cut) {
      var o = K.owedWords(UNIT, numWords(n), s.gameId, s.cut, net);
      o.net = net; o.small = numWords(n); o.owed = s.cut.owed;
      return o;
    }
    var say, key, line;
    if (net > 0) { say = head + 'You win ' + usd(net) + '.'; key = 'You win ' + usd(net); line = head + 'You won ' + usd(net) + '.'; }
    else if (pay > 0 && net === 0) { say = head + 'Even: your ' + stake + ' is back.'; key = 'Even: ' + stake + ' back'; line = head + 'Even: your ' + stake + ' came back.'; }
    else if (pay > 0) { say = head + usdShort(pay) + ' comes back of your ' + stake + '.'; key = usdShort(pay) + ' back'; line = head + usdShort(pay) + ' came back of your ' + stake + '.'; }
    else { say = head + 'Not this time: your ' + stake + ' stays with the house.'; key = 'Not this time'; line = head + 'The house took ' + usd(s.usd) + '.'; }
    return { say: say, short: say, key: key, line: line, net: net, small: numWords(n) };
  }
  function record(s, pay, net, res) {
    var r = { gameId: s.gameId, nonce: s.nonce, at: Date.now(), contract: s.contract, usd: s.usd, bets: s.bets, number: s.number, pay: pay, pay6: String(s.pay6), net: net, commit: s.commit, playerSeed: s.playerSeed, serverSeed: s.serverSeed || '',
      capUsd: s.capUsd, cut: s.cut, chainCut: s.chainCut || null, what: s.cut ? numWords(s.number) + ' on ' + usdShort(s.usd) + ' of bets' : '', res: { say: res.say, short: res.short, line: res.line, key: res.key, small: res.small, net: net }, isNew: true, v: 1 };
    history.unshift(r);
    if (history.length > 40) history.length = 40;
    if (r.cut) OWED.keep(r);
    paintList(); paintLast();
  }
  function onSettled(m, raw) {
    if (bigOn() && (K.emptied(GS, P, UNIT, m) || K.capSaid(GS, P, UNIT, m))) paintAll();      /* (the kit's own word: the house was emptied, or a win was paid the cap) */
    var s = SPIN && SPIN.gameId === m.gameId ? SPIN : null, r = history.filter(function (x) { return x.gameId === m.gameId && !x.kept; })[0];
    var chain = m.capped ? { owed: from6(m.capped.shortfall), paid: from6(m.capped.paidProfit), rule: from6(m.capped.ruleProfit) } : null;
    if (s) { s.serverSeed = m.serverSeed; s.chainCut = chain; if (m.payCap != null && s.cap6 == null) s.cap6 = m.payCap; }
    if (r) { r.serverSeed = m.serverSeed; if (chain) r.chainCut = chain; r.v++; OWED.update(r); if (FAIR.sh && FAIR.sh.isOpen && FAIR.id === r.gameId) fillFair(); paintList(); }
    /* a payout the page did not work out the same way is said at once (it never happens when the seeds are honest) */
    var mine = s && s.pay6 != null ? s.pay6 : r && r.pay6 != null ? BigInt(r.pay6) : r ? BigInt(Math.round(r.pay * 100)) * 10000n : null;
    if (mine != null && m.payout != null && m.payout !== mine) GS.say('The server paid ' + usd(from6(m.payout)) + ' for that spin: Fair? shows the check.', false, 9000);
    void raw;
  }
  function onRefused(m) {
    var s = SPIN;
    if (!s || s.gameId || (m.nonce && m.nonce !== s.nonce)) return;
    SPIN = null;
    if (s.paid) GS.demoMove(s.usd);
    if (!GS.S.demo) GS.readSoon();
    wheelStop();
    GS.say(refusedWords(m.why, m), false, 9000);
    paintAll();
  }
  /* the game server's reasons (GAMES_SPEC_ADDENDA.md H, J.7), in the page's words. Nothing was taken in any of them. */
  function refusedWords(why, m) {
    var w = String(why || '').toLowerCase(), s = st(), c = K.refusedCommon(UNIT, why), most = m && m.maxStake != null ? U.floorCents(from6(M.big(m.maxStake))) : null;
    if (c) return c;
    if (w === 'stake over the maximum') return 'A spin may stake ' + (s.maxBet != null ? usdShort(from6(s.maxBet)) : 'less') + ' in all at most. Nothing was taken.';
    /* (the server names the largest whole stake of the same chips, each scaled alike, that fits now) */
    if (w.indexOf('the house cannot cover') === 0) return 'The house cannot cover those bets right now: ' + (most > 0 ? 'the same bets fit up to ' + usd(most) + ' in all' : 'make one smaller') + '. Nothing was taken.';
    if (w === 'no such bet') return 'One of those bets is not one the table has. Nothing was taken.';
    if (w === 'too many chips') return 'Too many bets for one spin. Nothing was taken.';
    return 'The game server did not take that spin. Nothing left your wallet.';
  }

  /* ==== what may be spun, and why not ==== */
  function profits() { return M.rlProfits(chipsBig()); }
  function problem() {
    var S = GS.S, t = totalC() / 100, s = st();
    if (S.moved) return { key: 'Reload the page', why: S.notice };
    if (S.paused) return { key: 'This table is closed for now', why: 'This table is closed for now.', closed: true };
    if (!P.bets.length) return { key: 'Place a bet', why: '', empty: true };
    var pr = profits();
    if (s.maxBet != null && pr.stake > s.maxBet) return { key: 'The most is ' + usdShort(from6(s.maxBet)), why: 'A spin may stake ' + usdShort(from6(s.maxBet)) + ' in all at most. Take a bet off.' };
    if (!bigOn() && !M.limitFor(pr.max, s).ok) { var lim6 = M.limitNow(s); return { key: 'Over the table’s limit', why: 'This table pays up to ' + usdShort(U.floorCents(from6(lim6))) + ' on one spin; these bets can win ' + usd(from6(pr.max)) + '. Take one off, or make one smaller.' }; }
    if (S.bal != null && t > S.bal + 1e-9) return { key: 'Not enough USDC', why: GS.holds() + '.', funds: true };
    if (!(S.demo && !S.walk) && S.account && GS.room() + 1e-9 < t && S.bal != null && S.bal >= t) return { key: 'Set up to play', why: 'This device\'s set-up does not cover ' + usdShort(t) + ' more. One sheet sets it up again.', act: 'setup' };
    return null;
  }
  /* a quick chip that does not fit now, in words (said when its quiet key is pressed); '' when it fits */
  function chipWhy(v) {
    var S = GS.S, s = st(), down = totalC() / 100;
    if (v < minChip() - 1e-9) return 'The least a chip may be is ' + usd(minChip()) + '.';
    if (s.maxBet != null && v > from6(s.maxBet) + 1e-9) return 'A spin may stake ' + usdShort(from6(s.maxBet)) + ' in all at most.';
    if (S.bal != null && v > S.bal - down + 1e-9) return (down ? GS.holds() + ', and ' + usdShort(down) + ' is down' : GS.holds()) + ': not enough for a ' + usdShort(v) + ' chip.';
    return '';
  }

  /* ==== painting ==== */
  function keyState() {
    var S = GS.S, s = SPIN, g, pr;
    if (!S.booted) return { label: 'One moment…', busy: true };
    if (S.busy) return { label: S.busy, busy: true };
    if (s && (s.phase === 'sent' || s.phase === 'open')) return { label: 'The ball is rolling…', busy: true };
    if (s && s.phase === 'known') return { label: 'Skip', act: 'skip', ghost: true };
    if (s && s.phase === 'said') return { label: P.res.words.key, said: P.res.net > 0 || P.res.cut ? 'won' : P.res.pay > 0 ? 'even' : 'lost' };
    if ((g = GS.gate())) return { label: g.label, act: g.act, busy: !!g.busy, why: g.why || '' };
    if (S.netDown) return { label: 'Reconnecting…', busy: true };
    if ((pr = problem())) return { label: pr.key, dis: !pr.act, act: pr.act, why: pr.why || '', empty: !!pr.empty };
    if (!freeCommit()) return { label: 'One moment…', busy: true };
    return { label: (P.spun ? 'Spin again ' : 'Spin ') + usdShort(totalC() / 100), act: 'spin' };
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
    var S = GS.S, s = S.say, sp = SPIN, text = '', cls = '', share = false, owe = false, R = P.res, n = P.bets.length, oc;
    if (s) { text = s.text; cls = s.ok ? 'is-ok' : 'is-bad'; }
    else if (sp && sp.phase !== 'said') { text = 'No more bets: the ball is rolling.'; cls = 'is-ok'; }
    else if (R && R.cut) { text = window.innerWidth < 375 ? R.words.short : R.words.say; cls = 'is-won'; owe = true; }
    else if (R && (sp || perf() - R.at < 60000)) {
      /* (the large one-line win is for the short sentence only: a win the limit cut is said in its whole sentence, which
         wraps like any other line and never runs off the screen) */
      var bigLine = R.mult >= 10 && R.net > 0 && !K.wasCut(R);
      text = R.words.say; cls = R.net > 0 ? 'is-won' + (bigLine ? ' is-big' : '') : 'is-ok'; share = R.net > 0 && paidMult(R) >= 5;
      if (bigLine) text = LAB(R.number) + ': you win ' + usd(R.net) + '.';
    }
    else if (P.why) { text = P.why; cls = 'is-bad'; }
    else if (GS.gate() && (text = GS.setupWords())) cls = 'is-ok';      /* (the key asks for the set-up: the line says what that is) */
    /* (the big table, on a phone: the bets down could win more than the contract pays now: the one plain line, over the key) */
    else if (!beside() && (oc = overOwed()) != null) { text = K.owedAboveNodes(oc, fullPay6(oc), ST && ST.capped); cls = 'is-cap'; }
    else if (n) {
      /* (the big table: what the bets can win is never said above what the table pays now) */
      var pr = profits(), t = totalC() / 100, b0 = P.bets[0], oa = bigOn() ? owedAbove() : null, can6 = K.capped6(pr.max, oa), now = can6 !== pr.max ? ' right now.' : '.';
      text = n === 1 ? [h('b', null, usdShort(t)), ' on ' + sayName(b0.kind, b0.spot) + ' pays ' + PAYS[b0.kind] + ' to 1: it can win ', h('b', null, usdShort(U.floorCents(from6(can6)))), now]
        : [h('b', null, usdShort(t)), ' on ' + n + ' bets. The most it can win is ', h('b', null, usdShort(U.floorCents(from6(can6)))), now];
      cls = 'is-ok';
    }
    else if ((text = GS.setupWords())) cls = 'is-ok';
    else if (S.notice) { text = S.notice; cls = 'is-ok'; }
    else if (S.booted && !GS.gate()) { text = 'Press the table: a ' + usdShort(P.chip) + ' chip goes where your finger lifts.'; cls = 'is-ok'; }
    el.say.textContent = '';
    add(el.say, text);
    el.say.className = 'sm-say gm-say ' + cls + (owe ? ' is-owed' : '');
    show(el.share, share && !owe && !!window.ConfettiShare);
    show(el.owe, owe);
    K.fitCapLine(el.say, R);      /* (a capped result: two lines at most, whatever the screen and the amounts) */
  }
  /* your bets as tags by the thumb, the newest first: a press takes one off */
  var TAGS = new WeakMap();
  function paintSlip() {
    var box = el.tags, R = marks(), lock = busy(), list = P.bets.slice().reverse();
    /* a spin the table's limit cut: its winning tags share out the profit that was PAID (by what each won in the rules),
       so no tag ever shows a bigger win than the one paid */
    var paid = R && K.wasCut(R) ? K.paidShares(P.bets.filter(function (b) { return R.wins[b.kind + ':' + b.spot] != null; }).map(function (b) { var kk = b.kind + ':' + b.spot; return { k: kk, w: Math.round((R.wins[kk] - b.c / 100) * 100) }; }), R.net) : null;
    if (!list.length) {
      box.textContent = '';
      add(box, h('span', null, P.last && P.last.length ? 'The table is clear.' : 'Your bets show here.'));
    } else {
      Array.prototype.slice.call(box.children).forEach(function (n) { if (!n._bet || list.indexOf(n._bet) < 0) box.removeChild(n); });
      list.forEach(function (b, i) {
        var n = TAGS.get(b), k = b.kind + ':' + b.spot, sig = b.c + '|' + (R ? (R.wins[k] != null ? 'w' : 'l') : '') + (paid ? '|p' + (paid[k] || 0) : '');
        if (!n) {
          n = btn('rl-tag' + (b.isNew ? ' is-new' : ''), null, function () { takeOff(b); });
          n._bet = b; TAGS.set(b, n); b.isNew = false;
        }
        if (n._sig !== sig) {
          n._sig = sig; n.textContent = '';
          var won = R && R.wins[k] != null;
          add(n, [h('b', b.kind === 1 ? colorCls(b.spot).trim() : '', tagName(b.kind, b.spot)), h('i', null, won ? '+' + usdShort(paid ? (paid[k] || 0) / 100 : cents(R.wins[k] - b.c / 100)) : usdShort(b.c / 100)), R ? null : h('em', null, '×')]);
          n.classList.toggle('is-won', !!won); n.classList.toggle('is-lost', !!R && !won);
          n.setAttribute('aria-label', usdShort(b.c / 100) + ' on ' + sayName(b.kind, b.spot) + '. Take it off');
        }
        n.disabled = lock;
        if (box.children[i] !== n) box.insertBefore(n, box.children[i] || null);
      });
    }
    el.undo.disabled = lock || !P.undo.length;
    var rep = !P.bets.length && P.last && P.last.length;
    txt(el.clear, rep ? 'Repeat' : 'Clear');
    el.clear.disabled = lock || (!P.bets.length && !rep);
    el.clear.setAttribute('aria-label', rep ? 'Put the last spin\'s bets down again' : 'Take every bet off');
  }
  function paintChipKeys() {
    var lock = busy(), quick = QUICK.some(function (v) { return Math.abs(v - P.chip) < 0.005; });
    Array.prototype.forEach.call(el.chips.children, function (b) {
      if (b === el.other) return;
      var v = Number(b.getAttribute('data-usd')), w = lock ? '' : chipWhy(v);
      b.setAttribute('aria-pressed', Math.abs(v - P.chip) < 0.005 && !w ? 'true' : 'false');
      b.disabled = lock; b._why = w; b.classList.toggle('is-over', !!w);
      if (w) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
    });
    txt(el.other, quick ? 'Other' : usdShort(P.chip));
    txt(el.chipKey, P.chip < 1 ? Math.round(P.chip * 100) + '¢' : usdShort(P.chip));
    el.chipKey.disabled = lock;
    el.other.classList.toggle('is-set', !quick);
    el.other.setAttribute('aria-pressed', quick ? 'false' : 'true');
    el.other.disabled = lock;
  }
  function paintForm() {
    var S = GS.S, pr = problem(), s = st();
    /* (on the form, not the page's root: a class there restyles the whole page at the ball's landing, its smoothest moment) */
    el.form.classList.toggle('is-playing', busy());
    /* (the place of a limit's sentence beside the key: empty on the first table, where a spin is never cut; on the big
       table one plain line when the bets down could win more than the contract pays now) */
    el.cap.textContent = '';
    var oc = beside() ? overOwed() : null;
    if (oc != null) add(el.cap, K.owedAboveNodes(oc, fullPay6(oc), ST && ST.capped));
    show(el.cap, oc != null);
    /* one line from the live table: what a spin may stake and what the house covers now */
    var lk = [s.maxBet, s.room, s.cap, S.minBet, bigOn()].join('|');
    if (lk !== P.lineKey) {
      P.lineKey = lk;
      el.line.textContent = '';
      add(el.line, ['A chip from ', h('b', null, usd(minChip())), '; a spin stakes ', h('b', null, s.maxBet != null ? usdShort(from6(s.maxBet)) : '$1,000'), ' in all at most.']);
      var lim = bigOn() ? null : M.limitNow(s);
      if (lim != null) add(el.line, [' This table pays up to ', h('b', null, usdShort(U.floorCents(from6(lim)))), ' on one spin: bets that could win more together are not taken.']);
    }
    GS.walletLine(el.wallet, pr && pr.funds ? 'Not enough for ' + usdShort(totalC() / 100) + ' of bets.' : '');
  }
  /* the numbers the wheel gave last, under it: the newest on top, red to the left, black to the right, 0 and 00 in the
     middle, as the board beside a casino's wheel shows them */
  var HIST = { n: 10, wide: false, room: 0 };
  function histFit(wide, g, wheel) {
    var rowH = wide ? 30 : 23, room;
    if (wide) room = g.H - 30;
    else {
      var bottom = window.innerWidth >= 641 ? window.innerHeight - el.cta.offsetHeight : el.cta.getBoundingClientRect().top, mr = el.main.getBoundingClientRect();
      room = bottom - Math.max(mr.top, 0) - wheel - 40;
    }
    var n = Math.max(3, Math.min(wide ? 14 : 12, Math.floor(room / rowH))), bigRoom = room >= 140;
    if (n !== HIST.n || wide !== HIST.wide || bigRoom !== (HIST.room >= 140)) { HIST.n = n; HIST.wide = wide; HIST.room = room; paintLast(); }
    HIST.room = room;
  }
  function paintLast() {
    var box = el.last, list = history.filter(function (r) { return !r.kept; }).slice(0, HIST.n);
    box.textContent = '';
    if (list.length || !(HIST.room >= 140) || HIST.wide) add(box, h('span', 'rl-hist-h', 'Last'));
    if (!list.length) {
      /* (the hint where the column has the room for it; else only where the numbers will show) */
      if (!(HIST.room >= 140) || HIST.wide) add(box, h('span', 'rl-hist-none', 'The wheel’s numbers show here'));
      /* (until the first spin: what the lines and the corners of the table take, and how to move a press) */
      if (HIST.room >= 140 && !HIST.wide) add(box, h('span', 'rl-hint', [h('b', null, 'On a line'), ' between two numbers: both. ', h('b', null, 'Where four meet'), ': all four. ', h('b', null, 'Hold and slide'), ' to choose, lift to put the chip down.']));
      return;
    }
    list.forEach(function (r, i) { var c = colorOf(r.number); add(box, h('b', 'rl-hn is-' + c + (i === 0 ? ' is-first' : '') + (i === 0 && r.isNew ? ' is-new' : ''), LAB(r.number))); });
  }
  var ROWS = new WeakMap();
  function paintList() {
    K.paintLive(GS, el.liveDot, el.liveWord);
    K.paintRows(el.list, history, rowFor, 'Your spins show here, each with its check.', ROWS);
  }
  function rowFor(r) {
    var owed = r.cut ? (r.chainCut || r.cut).owed : 0, n = r.bets.length, b0 = r.bets[0];
    var what = n === 1 ? usd(r.usd) + ' on ' + sayName(b0.kind, b0.spot) : usd(r.usd) + ' on ' + n + ' bets';
    var node = btn('gm-row' + (r.isNew ? ' is-new' : '') + (owed ? ' is-owed' : ''), [h('span', 'gm-row-t', [h('b', null, 'You · ' + what), h('i', null, numWords(r.number) + (owed ? ' · spin ' + r.gameId : ''))]),
      h('span', 'gm-row-r', [h('b', r.net > 0 || owed ? 'sm-up' : 'sm-mute', r.net > 0 || owed ? '+' + usd(cents(r.net + owed)) : r.net < 0 ? (r.pay > 0 ? usd(r.pay) + ' back' : 'Lost ' + usd(-r.net)) : 'Even'), owed ? h('i', 'g4-owed', usd(owed) + ' owed by hand') : h('i', null, 'spin ' + r.gameId)]), h('span', 'gm-row-go', '›')], function () { openFair(r.gameId); });
    node.setAttribute('aria-label', 'Spin ' + r.gameId + ': ' + numWords(r.number) + (owed ? ', ' + usd(owed) + ' owed by hand' : '') + '. Check it');
    return node;
  }
  function live(s) { txt(el.live, s); }
  function paintAll() {
    if (!GS.S.booted) { paintKey(); return; }
    GS.paintTop(); GS.paintMode(); paintChipsOn(); paintSlip(); paintChipKeys(); paintForm(); paintKey(); paintSay();
    GS.gameLink(el.gameLink); K.more(el.root, el.main);
    /* (a line over the table came or went, or the bar changed its height: the table is sized again) */
    if (LAY.at && (Math.abs(boardTop() - LAY.top) > 1 || Math.abs(barTop() - LAY.bar) > 1)) layout();
  }

  /* ==== THE WHEEL ====
     Three layers, so a frame costs the page next to nothing (a slow phone keeps its 60): the bowl stands still on a
     canvas of its own, drawn once; the head (the numbers, the pockets, the cone) turns as one piece on another, drawn
     once and turned by the browser (a CSS transform); only the ball and the number in the hub are drawn anew each frame,
     on top. At rest nothing runs at all. */
  var WH = { box: null, bw: null, hd: null, spinEl: null, restEl: null, hubEl: null, cv: null, c: null, size: 0, dpr: 1, R: 0, rh: 0, hs: 0, bp: 0, ball: null, br: 0, raf: 0, on: false, phase: 'idle',
    a: 0, b: 0.75 * Math.PI, rb: 0, wv: 0, last: 0, plan: null, n: null, hubN: null, restN: null, ballOnTop: true, anim: null, t0: 0, from: null };
  var W_WHEEL = TAU * 0.3, W_BALL = TAU * 1.15;      /* the wheel turns one way, the ball rolls the other (radians a second) */
  var POCKETS = RL.POCKETS, STEP = TAU / POCKETS;
  function sprite(w, hh, dpr, draw, into) {
    var cv = into || document.createElement('canvas');
    cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(hh * dpr);
    var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, hh); draw(c);
    cv._w = w; cv._h = hh;
    return cv;
  }
  function pocketInk(n) { return M.rlIsZero(n) ? INK.green : RL.isRed[n] ? INK.red : INK.black; }
  function pocketDeep(n) { return M.rlIsZero(n) ? '#14583a' : RL.isRed[n] ? '#8f1229' : '#1b1b1b'; }
  /* the radii: R the bowl, rT the ball's track, rh the head; on the head the numbers' ring, the pockets, the cone */
  function radii() { var R = WH.R, rh = WH.rh; return { rT: rh + (R - rh) * 0.5, rNum: rh * 0.885, rP: rh * 0.66, rCone: rh * 0.56 }; }
  function sizeWheel(size) {
    if (!WH.box || !(size > 40)) return;
    /* (a small wheel gives the numbers more of its width: the ball's track narrows, the numbers grow) */
    var dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1)), R = size / 2 - 2, rh = R * (size < 150 ? 0.86 : size < 220 ? 0.84 : 0.8), cx = size / 2, C = COL || {};
    WH.size = size; WH.dpr = dpr; WH.R = R; WH.rh = rh;
    WH.box.style.width = size + 'px'; WH.box.style.height = size + 'px';
    WH.cv.style.width = size + 'px'; WH.cv.style.height = size + 'px';
    WH.cv.width = Math.round(size * dpr); WH.cv.height = Math.round(size * dpr);
    WH.c = WH.cv.getContext('2d');
    var big = size >= 240, ink = C.ink || '#2a2520';
    /* the bowl: an ink rim, the ball's track in light paper, the deflectors on a big wheel */
    sprite(size, size, dpr, function (c) {
      c.save(); c.shadowColor = 'rgba(42, 37, 32, 0.34)'; c.shadowBlur = big ? 16 : 8; c.shadowOffsetY = big ? 6 : 3;
      c.beginPath(); c.arc(cx, cx, R, 0, TAU); c.fillStyle = ink; c.fill(); c.restore();
      c.beginPath(); c.arc(cx, cx, R - (big ? 3 : 2), 0, TAU); c.fillStyle = '#f7f1e3'; c.fill();
      var g = c.createRadialGradient(cx, cx, rh, cx, cx, R - 2);
      g.addColorStop(0, 'rgba(42, 37, 32, 0.22)'); g.addColorStop(0.35, 'rgba(42, 37, 32, 0.05)'); g.addColorStop(0.75, 'rgba(255, 255, 255, 0.35)'); g.addColorStop(1, 'rgba(42, 37, 32, 0.16)');
      c.beginPath(); c.arc(cx, cx, R - 2, 0, TAU); c.fillStyle = g; c.fill();
      c.beginPath(); c.arc(cx, cx, rh + 0.5, 0, TAU); c.strokeStyle = 'rgba(42, 37, 32, 0.55)'; c.lineWidth = 1; c.stroke();
      if (big) {
        var i, a0, rr = R * 0.86;
        for (i = 0; i < 8; i++) {
          a0 = (i + 0.5) * TAU / 8; c.save(); c.translate(cx + Math.sin(a0) * rr, cx - Math.cos(a0) * rr); c.rotate(a0);
          c.beginPath(); c.moveTo(0, -R * 0.035); c.lineTo(R * 0.016, 0); c.lineTo(0, R * 0.035); c.lineTo(-R * 0.016, 0); c.closePath();
          c.fillStyle = '#b9ab8c'; c.fill(); c.strokeStyle = 'rgba(42, 37, 32, 0.5)'; c.lineWidth = 0.8; c.stroke(); c.restore();
        }
      }
    }, WH.bw);
    WH.bw.style.width = size + 'px'; WH.bw.style.height = size + 'px';
    /* the head: the numbers in the wheel's order, each over its pocket, turning as one piece */
    /* (the numbers as large as a pocket's width lets them be: on a small wheel they reach to its frets) */
    var hs = Math.ceil(rh * 2 + 4), hc = hs / 2, rr2 = radii(), fs = Math.max(6.5, Math.min(rh * 0.155, STEP * rr2.rNum * (size < 170 ? 1.1 : 0.98)));
    sprite(hs, hs, dpr, function (c) {
      var i, n, a0;
      for (i = 0; i < POCKETS; i++) {
        n = RL.WHEEL[i]; a0 = -Math.PI / 2 + (i - 0.5) * STEP;
        c.beginPath(); c.moveTo(hc, hc); c.arc(hc, hc, rh, a0, a0 + STEP); c.closePath(); c.fillStyle = pocketInk(n); c.fill();
        c.beginPath(); c.moveTo(hc, hc); c.arc(hc, hc, rh * 0.77, a0, a0 + STEP); c.closePath(); c.fillStyle = pocketDeep(n); c.fill();
      }
      /* the frets between the pockets (light metal), and the fine rules between the numbers */
      c.strokeStyle = 'rgba(255, 255, 255, 0.55)'; c.lineWidth = Math.max(0.6, rh * 0.006);
      for (i = 0; i < POCKETS; i++) { a0 = -Math.PI / 2 + (i - 0.5) * STEP; c.beginPath(); c.moveTo(hc + Math.cos(a0) * rh * 0.77, hc + Math.sin(a0) * rh * 0.77); c.lineTo(hc + Math.cos(a0) * rh, hc + Math.sin(a0) * rh); c.stroke(); }
      c.strokeStyle = '#e9e2d0'; c.lineWidth = Math.max(1, rh * 0.012); c.lineCap = 'round';
      for (i = 0; i < POCKETS; i++) { a0 = -Math.PI / 2 + (i - 0.5) * STEP; c.beginPath(); c.moveTo(hc + Math.cos(a0) * rh * rr2.rCone / rh, hc + Math.sin(a0) * rh * rr2.rCone / rh); c.lineTo(hc + Math.cos(a0) * rh * 0.77, hc + Math.sin(a0) * rh * 0.77); c.stroke(); }
      c.beginPath(); c.arc(hc, hc, rh * 0.77, 0, TAU); c.strokeStyle = 'rgba(255, 255, 255, 0.7)'; c.lineWidth = Math.max(0.8, rh * 0.008); c.stroke();
      c.beginPath(); c.arc(hc, hc, rh - 0.5, 0, TAU); c.strokeStyle = '#0f0d0b'; c.lineWidth = 1; c.stroke();
      /* the numbers, read from the rim, white as on the table */
      c.font = '600 ' + fs.toFixed(1) + 'px "Soehne Schmal", ' + (C.font || 'sans-serif'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffffff';
      for (i = 0; i < POCKETS; i++) { c.save(); c.translate(hc, hc); c.rotate(i * STEP); c.fillText(LAB(RL.WHEEL[i]), 0, -rr2.rNum); c.restore(); }
      /* the cone: paper, a printed ring, four arms and the hub */
      c.beginPath(); c.arc(hc, hc, rr2.rCone, 0, TAU); c.fillStyle = '#f4ecd8'; c.fill(); c.strokeStyle = ink; c.lineWidth = Math.max(1, rh * 0.012); c.stroke();
      var cg = c.createRadialGradient(hc - rh * 0.14, hc - rh * 0.18, rh * 0.05, hc, hc, rr2.rCone);
      cg.addColorStop(0, 'rgba(255, 255, 255, 0.6)'); cg.addColorStop(0.6, 'rgba(255, 255, 255, 0)'); cg.addColorStop(1, 'rgba(42, 37, 32, 0.16)');
      c.beginPath(); c.arc(hc, hc, rr2.rCone - 1, 0, TAU); c.fillStyle = cg; c.fill();
      c.beginPath(); c.arc(hc, hc, rh * 0.43, 0, TAU); c.setLineDash([1.6, 2.4]); c.strokeStyle = 'rgba(42, 37, 32, 0.55)'; c.lineWidth = 1; c.stroke(); c.setLineDash([]);
      c.strokeStyle = ink; c.lineWidth = Math.max(1.6, rh * 0.024); c.lineCap = 'round';
      for (i = 0; i < 4; i++) {
        a0 = i * Math.PI / 2 + Math.PI / 4; c.beginPath(); c.moveTo(hc + Math.cos(a0) * rh * 0.1, hc + Math.sin(a0) * rh * 0.1); c.lineTo(hc + Math.cos(a0) * rh * 0.3, hc + Math.sin(a0) * rh * 0.3); c.stroke();
        c.beginPath(); c.arc(hc + Math.cos(a0) * rh * 0.3, hc + Math.sin(a0) * rh * 0.3, Math.max(2, rh * 0.032), 0, TAU); c.fillStyle = ink; c.fill();
      }
      c.beginPath(); c.arc(hc, hc, rh * 0.11, 0, TAU); c.fillStyle = ink; c.fill();
      c.beginPath(); c.arc(hc - rh * 0.03, hc - rh * 0.035, rh * 0.035, 0, TAU); c.fillStyle = 'rgba(255, 255, 255, 0.3)'; c.fill();
    }, WH.hd);
    WH.hs = hs;
    WH.hd.style.width = hs + 'px'; WH.hd.style.height = hs + 'px';
    WH.spinEl.style.width = hs + 'px'; WH.spinEl.style.height = hs + 'px'; WH.spinEl.style.marginLeft = (-hs / 2) + 'px'; WH.spinEl.style.marginTop = (-hs / 2) + 'px';
    /* (the number in the hub: a disc as wide as the cone) */
    WH.box.style.setProperty('--rl-hub', Math.round(rh * 1.0) + 'px');
    /* the ball: ivory, with weight */
    /* (on a phone's small wheel a little bigger than to scale: the ball is what the eye follows) */
    var br = Math.max(4, R * (size < 220 ? 0.05 : 0.042)), bp = Math.ceil(br + 4);
    WH.br = br;
    WH.ball = sprite(bp * 2, bp * 2, dpr, function (c) {
      c.save(); c.shadowColor = 'rgba(15, 13, 11, 0.6)'; c.shadowBlur = Math.max(2, br * 0.8); c.shadowOffsetX = 0.5; c.shadowOffsetY = Math.max(1, br * 0.35);
      c.beginPath(); c.arc(bp, bp, br, 0, TAU); c.fillStyle = '#fdfbf6'; c.fill(); c.restore();
      var g = c.createRadialGradient(bp - br * 0.35, bp - br * 0.45, br * 0.1, bp, bp, br);
      g.addColorStop(0, 'rgba(255, 255, 255, 1)'); g.addColorStop(0.55, 'rgba(255, 255, 255, 0)'); g.addColorStop(1, 'rgba(42, 37, 32, 0.3)');
      c.beginPath(); c.arc(bp, bp, br, 0, TAU); c.fillStyle = g; c.fill();
      c.beginPath(); c.arc(bp, bp, br - 0.35, 0, TAU); c.strokeStyle = 'rgba(42, 37, 32, 0.45)'; c.lineWidth = 0.7; c.stroke();
    });
    /* (the same ball, resting in a pocket on the head) */
    WH.bp = bp;
    sprite(bp * 2, bp * 2, dpr, function (c) { c.drawImage(WH.ball, 0, 0, bp * 2, bp * 2); }, WH.restEl);
    WH.restEl.style.width = (bp * 2) + 'px'; WH.restEl.style.height = (bp * 2) + 'px';
    restBall(WH.restN);
    if (!WH.rb) WH.rb = radii().rT;
  }
  function pocketAngle(n) { return RL.WHEEL.indexOf(n) * STEP; }
  function mod(a) { a = a % TAU; return a < 0 ? a + TAU : a; }
  function kick() { if (!WH.raf) { WH.last = perf(); WH.raf = requestAnimationFrame(wheelFrame); } }
  /* the head's box turns: the numbers, the pockets and the ball resting in one of them, as one piece */
  function turnTo(a) { WH.a = a; if (WH.spinEl) WH.spinEl.style.transform = 'rotate(' + mod(a).toFixed(4) + 'rad)'; }
  /* the ball at rest in pocket n, on the head itself (so it turns with the head, on the compositor) */
  function restBall(n) {
    var b = WH.restEl;
    WH.restN = n;
    if (!b || n == null) { if (b) b.hidden = true; return; }
    var rr = radii(), phi = pocketAngle(n), hc = WH.hs / 2;
    b.style.transform = 'translate(' + (hc + Math.sin(phi) * rr.rP - WH.bp).toFixed(2) + 'px,' + (hc - Math.cos(phi) * rr.rP - WH.bp).toFixed(2) + 'px)';
    b.hidden = false;
  }
  /* the number in the hub: a disc in the colour of its pocket (an element of its own: it comes in on the compositor) */
  function hub(n, pop) {
    var u = WH.hubEl;
    WH.hubN = n;
    if (!u) return;
    if (n == null) { u.hidden = true; u.className = 'rl-whub'; return; }
    var lab = LAB(n);
    if (u.textContent !== lab) u.textContent = lab;
    u.className = 'rl-whub is-' + colorOf(n) + (lab.length > 1 ? ' is-two' : '') + (pop && !reduced() ? ' is-pop' : '');
    u.hidden = false;
  }
  function settleStop() { if (WH.anim) { try { WH.anim.cancel(); } catch (e) { /* gone */ } WH.anim = null; } }
  /* the head's angle at a moment of the plan (while the compositor turns it, the page knows where it is) */
  function angleAt(now) { var p = WH.plan; if (!p) return WH.a; return p.a0 + p.D * hcurve(Math.min(1, (now - p.t0) / p.Ttot), p.s); }
  /* the spin begins: the wheel picks up speed, the ball leaves its pocket for the track, while the bet goes to the chain */
  function wheelStart() {
    if (!WH.size) return;
    var now = perf(), rr = radii();
    if (WH.phase === 'settle') { var a = angleAt(now); settleStop(); turnTo(a); }
    WH.from = { a: WH.a, restN: WH.restN, hubN: WH.hubN, b: WH.b, rb: WH.rb };
    /* (the ball comes up out of the pocket it lay in; at the first spin it is on the track already) */
    if (WH.restN != null) { WH.b = WH.a + pocketAngle(WH.restN); WH.rb = rr.rP; }
    restBall(null); hub(null);
    WH.ballOnTop = true; WH.plan = null; WH.n = null; WH.wantLand = false;
    if (reduced()) { WH.phase = 'roll'; WH.on = false; WH.rb = rr.rT; drawWheelNow(); return; }
    WH.on = true; WH.phase = 'launch'; WH.t0 = now; WH.wv = 0; WH.from.rbNow = WH.rb;
    kick();
  }
  /* the number is known. Against the wheel the ball has K radians still to go and loses speed evenly (K (1 - t/T)^2 left
     at t), from the speed it has now, so nothing jumps: T = 2K / speed, and K is the angle to the pocket plus as many
     whole turns as make T nearest a real spin's three seconds and a bit. The wheel slows on a curve of its own that stops
     it with that pocket on top, the ball in it. */
  function wheelLand(n) {
    WH.n = n;
    if (reduced() || !WH.size) { restAt(n); landed(); return; }
    if (WH.phase !== 'launch' && WH.phase !== 'roll') wheelStart();
    if (WH.phase === 'launch') { WH.wantLand = true; return; }
    plan(n);
  }
  function plan(n) {
    var now = perf(), rel = WH.b - WH.a, v = W_BALL + W_WHEEL, base = mod(rel - pocketAngle(n)), best = null, m, K2, T;
    for (m = 0; m < 6; m++) { K2 = base + m * TAU; T = 2 * K2 / v; if (best == null || Math.abs(T - 3.4) < Math.abs(best.T - 3.4)) best = { K: K2, T: T }; }
    var Ttot = best.T + 2.1, target = mod(-pocketAngle(n)), d = mod(target - WH.a), bestD = null, k, D, s;
    for (k = 0; k < 4; k++) { D = d + k * TAU; s = W_WHEEL * Ttot / D; if (s >= 0.9 && s <= 3 && (bestD == null || Math.abs(s - 2) < Math.abs(bestD.s - 2))) bestD = { D: D, s: s }; }
    if (!bestD) { D = d + TAU; bestD = { D: D, s: Math.min(3, W_WHEEL * Ttot / D) }; }
    WH.plan = { t0: now, K: best.K, T: best.T * 1000, phi: pocketAngle(n), a0: WH.a, D: bestD.D, s: bestD.s, Ttot: Ttot * 1000, landed: false };
    WH.phase = 'land';
    kick();
  }
  /* the ball is in its pocket: the rest of the wheel's slowing goes to the compositor (the head turns there with the ball
     on it), so the page can say the number, light the table and move the money without the wheel waiting for it */
  function settle(now) {
    var p = WH.plan, u0 = Math.min(1, (now - p.t0) / p.Ttot), left = (1 - u0) * p.Ttot, N = 28, kf = [], k, u, end = p.a0 + p.D;
    WH.on = false;
    if (WH.raf) { cancelAnimationFrame(WH.raf); WH.raf = 0; }
    turnTo(end);
    if (left < 50 || !WH.spinEl.animate) { WH.phase = 'idle'; WH.plan = null; return; }
    for (k = 0; k <= N; k++) { u = u0 + (1 - u0) * k / N; kf.push({ transform: 'rotate(' + (p.a0 + p.D * hcurve(u, p.s) - (end - mod(end))).toFixed(4) + 'rad)', offset: k / N }); }
    WH.phase = 'settle';
    try {
      WH.anim = WH.spinEl.animate(kf, { duration: left, easing: 'linear' });
      var mine = WH.anim;
      mine.onfinish = function () { if (WH.anim === mine) { WH.anim = null; if (WH.phase === 'settle') { WH.phase = 'idle'; WH.plan = null; } } };
    } catch (e) { WH.anim = null; WH.phase = 'idle'; WH.plan = null; }
  }
  /* the end of a spin at once: the pocket on top, the ball in it (a press on the wheel, or reduced motion) */
  function restAt(n) {
    settleStop();
    if (WH.raf) { cancelAnimationFrame(WH.raf); WH.raf = 0; }
    WH.on = false; WH.phase = 'idle'; WH.plan = null; WH.n = n; WH.ballOnTop = false;
    turnTo(mod(-pocketAngle(n)));
    restBall(n); hub(n, false);
    drawWheelNow();
  }
  function wheelSkip() {
    if (WH.phase === 'land' && WH.plan) { restAt(WH.n); landed(); }
    else if (WH.phase === 'settle') restAt(WH.n);
  }
  /* the bet was refused: the ball goes back where it was */
  function wheelStop() {
    settleStop();
    if (WH.raf) { cancelAnimationFrame(WH.raf); WH.raf = 0; }
    WH.on = false; WH.phase = 'idle'; WH.plan = null;
    var f = WH.from;
    if (f) { turnTo(f.a); WH.b = f.b; WH.rb = f.rb; WH.ballOnTop = f.restN == null; restBall(f.restN); hub(f.hubN, false); }
    drawWheelNow();
  }
  function hcurve(u, s) { return s * u + (3 - 2 * s) * u * u + (s - 2) * u * u * u; }
  function wheelFrame(now) {
    WH.raf = 0;
    if (!WH.on) return;
    var dt = Math.min(0.05, Math.max(0, (now - WH.last) / 1000)), rr = radii(), R = WH.R, done = false;
    WH.last = now;
    if (WH.phase === 'launch') {
      /* half a second: the wheel to speed, the ball up out of its pocket and onto the track */
      var u = Math.min(1, (now - WH.t0) / 520), e = u * u;
      WH.wv = W_WHEEL * e;
      WH.a += WH.wv * dt;
      var bv = -W_BALL * Math.min(1, u * 1.4);
      WH.b += (u < 0.25 ? WH.wv : bv) * dt;
      WH.rb = WH.from.rbNow + (rr.rT - WH.from.rbNow) * (1 - Math.pow(1 - u, 3));
      if (u >= 1) { WH.phase = 'roll'; WH.wv = W_WHEEL; if (WH.wantLand) { WH.wantLand = false; plan(WH.n); } }
    } else if (WH.phase === 'roll') {
      WH.a += W_WHEEL * dt; WH.b -= W_BALL * dt; WH.rb = rr.rT;
    } else if (WH.phase === 'land') {
      var p = WH.plan, t = now - p.t0, tau = Math.min(1, t / p.T), left = p.K * (1 - tau) * (1 - tau);
      WH.a = p.a0 + p.D * hcurve(Math.min(1, t / p.Ttot), p.s);
      WH.b = WH.a + p.phi + left;
      var r = rr.rT;
      /* off the track at just past half way, down to the pockets, two small hops over the frets, and still */
      if (tau > 0.56) {
        var s2 = Math.min(1, (tau - 0.56) / 0.24); r = rr.rT + (rr.rP - rr.rT) * s2 * s2;
        if (tau > 0.8) { var w2 = tau - 0.8; r = rr.rP + (w2 < 0.09 ? R * 0.06 * Math.sin(Math.PI * w2 / 0.09) : w2 < 0.155 ? R * 0.026 * Math.sin(Math.PI * (w2 - 0.09) / 0.065) : 0); }
      }
      WH.rb = r;
      if (tau >= 1 && !p.landed) {
        p.landed = true; done = true;
        /* in its pocket: the ball goes onto the head, the head's slowing to the compositor, the number into the hub */
        WH.ballOnTop = false; restBall(WH.n); hub(WH.n, true);
        drawWheelNow();
        settle(now);
      }
    }
    if (!done) drawWheelNow();
    /* (the number is said a frame later, once the compositor has the wheel's slowing and the hub: the page's work then
       never holds the wheel up) */
    if (done) requestAnimationFrame(function () { landed(); });
    if (WH.on) WH.raf = requestAnimationFrame(wheelFrame);
  }
  function drawWheelNow() {
    var c = WH.c;
    if (!c || !WH.size) return;
    var d = WH.dpr, size = WH.size, cx = size / 2, bl = WH.ball;
    if (!WH.rb) WH.rb = radii().rT;
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, size, size);
    if (WH.phase !== 'settle') WH.spinEl.style.transform = 'rotate(' + mod(WH.a).toFixed(4) + 'rad)';
    if (WH.ballOnTop) {
      var bx = cx + Math.sin(WH.b) * WH.rb, by = cx - Math.cos(WH.b) * WH.rb;
      c.drawImage(bl, bx - bl._w / 2, by - bl._h / 2, bl._w, bl._h);
    }
  }

  /* ==== Fair?: a spin's number, worked out again here from the two seeds ==== */
  var FAIR = { sh: null, id: '' };
  function openFair(id) {
    var sh = FAIR.sh || (FAIR.sh = GS.sheet('Fair'));
    var done = history.filter(function (r) { return !!r.serverSeed; });
    FAIR.id = id && done.some(function (r) { return r.gameId === id; }) ? id : done.length ? done[0].gameId : '';
    fillFair(); sh.open();
  }
  function fillFair() {
    var sh = FAIR.sh, done = history.filter(function (r) { return !!r.serverSeed; }), i = -1, k, r;
    for (k = 0; k < done.length; k++) if (done[k].gameId === FAIR.id) i = k;
    r = i >= 0 ? done[i] : null;
    txt(sh.title, 'Is it fair?'); sh.body.textContent = ''; sh.foot.textContent = '';
    add(sh.body, h('p', 'sm-fine', 'Every spin\'s number is fixed before you bet. Before each spin the game server picks a secret number and shows you its fingerprint (the commit). Your browser adds a secret number of its own, and the two together give one of the 38 numbers. Once the ball has landed the server shows its number, and your browser does the sum again, here:'));
    if (!r) add(sh.body, h('div', 'gm-fairbox', h('div', 'gm-fairrow', [h('span', null, 'No spin to check yet'), h('i', null, 'A spin\'s numbers are shown the moment the ball lands. Spin once and its check shows here.')])));
    else {
      var hh = M.drawHash(r.serverSeed, r.playerSeed, 0), n = M.rlNumberOf(hh), chips = chipsBig(r.bets), stake6 = M.rlStake(chips), rp = M.rlReturns(chips, n);
      var cap6 = r.capUsd != null ? b6(r.capUsd) : null, c = M.capCut(rp, stake6, cap6), mine = K.cutOf(c, cap6), payOk = r.pay6 != null ? String(c.payout) === String(r.pay6) : Math.abs(from6(c.payout) - r.pay) < 0.005;
      var box = h('div', 'gm-fairbox');
      var commitOk = G.commitOf(r.serverSeed) === String(r.commit).toLowerCase(), all = commitOk && n === r.number && payOk, owedNow = r.cut ? (r.chainCut || r.cut).owed : 0;
      add(box, h('div', 'gm-fairrow', [h('span', null, 'Spin ' + r.gameId + ' · ' + usd(r.usd) + ' on ' + (r.bets.length === 1 ? sayName(r.bets[0].kind, r.bets[0].spot) : r.bets.length + ' bets')),
        h('div', 'gm-fairbig', [h('b', colorCls(r.number).trim(), LAB(r.number)), h('span', all ? 'is-yes' : 'is-no', all ? '✓ the sum gives ' + LAB(n) + ' too' : '✗ the sum gives ' + LAB(n))])]));
      K.fairCapRows(UNIT, box, r, mine, function (rec, now) { OWED.open(rec, now); });
      K.fairSeeds(G, box, r, 'bet');
      add(box, h('div', 'gm-fairrow', [h('span', null, 'The number'), h('i', null, ['keccak256(the server\'s number, yours, 0, 0) is ', h('b', null, hh.slice(0, 14) + '…'), ' as a number. Divided by 38 it leaves ', h('b', null, String(n)), n === DZ ? ' (37 stands for 00)' : '', ': that is the pocket. The spin\'s own number is no part of the sum: the order spins are opened in changes nothing.'])]));
      /* the bets, each with what it returned on that number */
      var dl = h('dl', 'gm-cmp');
      r.bets.forEach(function (b) {
        var won = M.rlCovers(b.kind, b.spot, n), ret = b.c / 100 * (1 + PAYS[b.kind]);
        add(dl, [h('dt', null, usdShort(b.c / 100) + ' on ' + sayName(b.kind, b.spot)), h('dd', won ? 'is-yes' : '', won ? 'pays ' + PAYS[b.kind] + ' to 1: ' + usd(ret) + ' back' + (mine && !r.cut ? ' by the rules' : '') : 'lost')]);
      });
      add(dl, [h('dt', null, ''), h('dd', payOk ? 'is-yes' : 'is-no', payOk ? '✓ ' + usd(r.pay) + ' paid' + (owedNow ? ', ' + usd(owedNow) + ' owed by hand' : '') + ': the same' : '✗ the sum pays ' + usd(from6(c.payout)))]);
      add(box, h('div', 'gm-fairrow', [h('span', null, 'Your bets'), dl]));
      add(sh.body, box);
      add(sh.body, K.fairNav(sh, done, i, function (id) { FAIR.id = id; fillFair(); }, 'spin'));
    }
    /* the rules, as the contract has them */
    var rules = h('div', 'gm-rules');
    add(rules, [h('h3', null, 'The rules, as the contract has them'), h('ul', null, [
      h('li', null, 'One American wheel of 38 numbers: 1 to 36, half red and half black, and two green ones, 0 and 00. Every number is as likely as any other.'),
      h('li', null, 'A bet wins when the ball lands on a number it covers, and pays as if there were 36 numbers: a bet on n numbers pays 36 / n − 1 to 1. 0 and 00 are what the house keeps: 2 parts in 38 of every bet (5.26%), the same on all of them but one, the top line (0, 00, 1, 2, 3), which pays 6 to 1 and keeps 3 parts in 38 (7.89%).'),
      h('li', null, 'A spin carries up to ' + (ST ? ST.maxChips : 20) + ' bets, ' + (ST && ST.maxBet != null ? usdShort(from6(ST.maxBet)) : '$1,000') + ' in all at most. 0 and 00 are neither red nor black, even nor odd, low nor high: every bet down the left and under the columns loses on them.'),
      bigOn() && ST.capped ? h('li', null, K.capRule('A spin takes any bets up to ' + (ST.maxBet != null ? usdShort(from6(ST.maxBet)) : 'the most') + ' in all, whatever they could win.', ST))
      : bigOn() && owedAbove() != null ? h('li', null, 'A spin takes any bets up to ' + (ST.maxBet != null ? usdShort(from6(ST.maxBet)) : 'the most') + ' in all, whatever they could win. A win is paid at once in full while the house holds it (it holds ' + usdShort(U.floorCents(from6(owedAbove()))) + ' now); a win bigger than that is paid with everything in the house, and the table closes.')
      : ST && ST.cap != null ? h('li', null, 'The table’s limit: one spin can win ' + usdShort(U.floorCents(from6(ST.cap))) + ' at most. Bets that could win more together are not taken (a number takes up to ' + usd(U.floorCents(from6(ST.cap / 35n))) + '), so every win is paid in full, at once: nothing is ever cut, and nothing is owed afterwards.') : null
    ])]);
    var tb = h('table', 'gm-tbl rl-paytbl');
    add(tb, h('tr', null, [h('th', null, 'A bet on'), h('th', 'n', 'Pays'), h('th', 'n', 'Chance')]));
    [[1, 'One number (0 and 00 too)', 1], [2, 'Two side by side', 2], [3, 'A row of three', 3], [4, 'Four that meet', 4], [11, 'The top line: 0, 00, 1, 2, 3', 5], [5, 'Two rows: six', 6], [7, 'A dozen, or a column', 12], [8, 'Red or black, even or odd, 1 to 18 or 19 to 36', 18]].forEach(function (row) {
      add(tb, h('tr', null, [h('td', null, row[1]), h('td', 'n', PAYS[row[0]] + ' to 1'), h('td', 'n', K.chance(row[2] / 38))]));
    });
    add(rules, h('div', 'gm-scroll', tb));
    add(sh.body, rules);
    add(sh.body, h('p', 'sm-fine gm-limit', 'The honest limit: roulette needs no trust at all once the bet is in. Nobody can change a spin\'s number after you sign it, there is no decision after it, and anyone can check every spin.'));
    add(sh.body, K.fairLinks(GS));
  }

  /* ==== the chip's own sheet: a typed size, more keys ==== */
  var CHIP = { sh: null, A: null };
  function openChip() {
    if (busy()) return;
    var sh = CHIP.sh || (CHIP.sh = GS.sheet('Chip')), box, input, keys, most, go;
    txt(sh.title, 'Chip size'); sh.body.textContent = ''; sh.foot.textContent = '';
    sh.body.classList.add('rl-chipsheet');
    add(sh.body, h('p', 'sm-fine', 'What one press puts down. Any amount from ' + usd(minChip()) + ', to the cent.'));
    input = h('input'); input.id = 'g4ChipAmount'; input.type = 'text'; input.setAttribute('inputmode', 'decimal'); input.setAttribute('enterkeyhint', 'done'); input.autocomplete = 'off'; input.maxLength = 7; input.placeholder = '0';
    box = h('div', 'sm-amt gm-box gm-b-amt', [h('span', null, '$'), input]); box.setAttribute('aria-hidden', 'false');
    most = btn('gm-most', null); most.hidden = true;
    keys = h('div', 'sm-chips gm-chips gm-c-amt');
    MORE.forEach(function (v) { var b = btn(null, v < 1 ? Math.round(v * 100) + '¢' : usdShort(v)); b.setAttribute('data-usd', String(v)); b.setAttribute('aria-pressed', 'false'); add(keys, b); });
    var lab = h('label', null, 'One chip'); lab.htmlFor = 'g4ChipAmount';
    add(sh.body, h('div', 'gm-form', h('div', 'gm-grid is-one', [h('div', 'sm-label gm-l-amt is-amt', [lab, most]), box, keys])));
    var sayP = h('p', 'sm-say gs-setsay', '');
    go = btn('sm-btn is-primary', 'Use this chip', function () {
      var v = CHIP.A.usd, w = !(v > 0) ? 'Type an amount.' : chipWhy(v);
      if (w) { txt(sayP, w); sayP.classList.add('is-bad'); return; }
      setChip(v); sh.close(); paintAll();
    });
    add(sh.foot, [sayP, go]);
    CHIP.A = new K.Amount({ box: box, input: input, chips: keys, most: most, def: P.chip, GS: { say: function (t) { txt(sayP, t || ''); sayP.classList.toggle('is-bad', false); } }, why: chipWhy, onChange: function () {
      var s = st(), top = s.maxBet != null ? from6(s.maxBet) : null;
      if (top != null && GS.S.bal != null) top = Math.min(top, GS.S.bal - totalC() / 100);
      CHIP.A.paint(false, top != null && top >= minChip() ? U.floorCents(top) : null);
      txt(go, CHIP.A.usd > 0 ? 'Use a ' + usdShort(CHIP.A.usd) + ' chip' : 'Use this chip');
    }, mostWhy: function () { return 'The most one chip may be right now.'; } });
    CHIP.A.set(String(P.chip)); CHIP.A.o.onChange();
    sh.open();
  }
  function setChip(v) { P.chip = Math.round(v * 100) / 100; lsSet(LS.chip, String(P.chip)); }

  /* ==== the controls ==== */
  function go() {
    var k = P.key || {};
    if (k.busy || k.said) return;
    if (k.act === 'skip') { wheelSkip(); return; }
    var g = GS.gate();
    if (g) { if (g.act) GS.press(g.act); paintAll(); return; }
    var pr = problem();
    if (pr) { if (pr.act) GS.press(pr.act); paintAll(); return; }
    if (!freeCommit() || GS.S.netDown || SPIN) return;
    spin();
  }
  /* (a win the big table's limit cut is shared at what was PAID: the payout over the bets, never the rules' multiple) */
  function paidMult(R) { return K.wasCut(R) && R.usd > 0 ? R.pay / R.usd : R.mult; }
  function shareWin() {
    var R = P.res;
    if (!R || !(R.net > 0) || !window.ConfettiShare) return;
    window.ConfettiShare.open({ sym: 'ROULETTE', side: 'long', sideWord: numWords(R.number), lev: Math.round(paidMult(R) * 100) / 100, margin: R.usd, pnl: R.net, account: GS.S.demo ? '' : GS.S.account,
      lines: ['Roulette', 'An American wheel: 0 and 00.', 'Fully onchain on hyperliquid'] }, { key: 'roulette:' + R.gameId + ':' + R.usd, title: 'Share your win' });
  }
  function onFrame(m, raw) {
    if (m.t === 'next') { paintKey(); return; }
    if (m.t === 'status') { ST = M.readStatus2('roulette', raw); P.lineKey = ''; paintAll(); return; }
    if (m.t === 'opened') { onOpened(m); return; }
    if (m.t === 'draw') { onDraw(raw); return; }
    if (m.t === 'refused') { onRefused(m); return; }
    if (m.t === 'settled') { onSettled(m, raw); return; }
  }
  var RESIZE = 0;
  function onResize() { clearTimeout(RESIZE); RESIZE = setTimeout(function () { layout(); K.more(el.root, el.main); }, 60); }
  function wire() {
    Array.prototype.forEach.call(el.chips.children, function (b) {
      if (b === el.other) return;
      b.addEventListener('click', function () { if (busy()) return; if (b._why) { GS.say(b._why, false, 7000); paintSay(); return; } setChip(Number(b.getAttribute('data-usd'))); GS.say(''); paintAll(); });
    });
    el.other.addEventListener('click', openChip);
    el.chipKey.addEventListener('click', openChip);
    el.undo.addEventListener('click', undo);
    el.clear.addEventListener('click', function () { if (!P.bets.length) repeat(); else clearAll(); });
    el.go.addEventListener('click', go);
    el.wheel.addEventListener('click', wheelSkip);
    el.share.addEventListener('click', shareWin);
    el.owe.addEventListener('click', function () { var R = P.res, rec = R ? history.filter(function (r) { return r.gameId === R.gameId; })[0] : null; if (rec && rec.cut) OWED.open(rec, true); });
    el.fair.addEventListener('click', function () { openFair(''); });
    el.fair2.addEventListener('click', function () { openFair(''); });
    el.board.addEventListener('pointerdown', onDown);
    el.board.addEventListener('pointermove', onMove);
    el.board.addEventListener('pointerup', onUp);
    el.board.addEventListener('pointercancel', onCancel);
    el.board.addEventListener('pointerleave', onLeave);
    el.board.addEventListener('keydown', onKey);
    el.board.addEventListener('blur', function () { KEYAT = null; if (!PRESS) preview(null); });
    el.board.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    el.board.addEventListener('touchmove', function (ev) { if (PRESS && PRESS.locked && ev.cancelable) ev.preventDefault(); }, { passive: false });
    el.main.addEventListener('scroll', function () { K.more(el.root, el.main); }, { passive: true });
    window.addEventListener('resize', onResize);
  }
  function boot() {
    ['root:rlRoot', 'main:rlMain', 'stage:rlStage', 'board:rlBoard', 'svg:rlSvg', 'chipl:rlChipl', 'ghost:rlGhost', 'bubble:rlBubble', 'side:rlSide', 'wheel:rlWheel', 'cv:rlCanvas', 'live:rlLive', 'spotSay:rlSpotSay',
      'form:rlForm', 'cta:rlCta', 'cap:rlCap', 'line:rlLine', 'wallet:rlWallet', 'list:rlList', 'liveDot:rlLiveDot', 'liveWord:rlLiveWord', 'gameLink:rlGameLink', 'fair:rlFair', 'fair2:rlFair2', 'say:rlSay',
      'share:rlShare', 'owe:rlOwe', 'tags:rlTags', 'undo:rlUndo', 'clear:rlClear', 'chips:rlChips', 'other:rlOther', 'chipKey:rlChipKey', 'go:rlGo', 'last:rlLast']
      .forEach(function (p) { var kv = p.split(':'); el[kv[0]] = document.getElementById(kv[1]); });
    el.tsec = el.stage.closest('.gm-table');
    var c = Number(lsGet(LS.chip)), q = null;
    if (c >= 0.1 && c <= 1000) P.chip = Math.round(c * 100) / 100;
    try { var l = JSON.parse(lsGet(LS.last) || 'null'); if (Array.isArray(l) && l.every(function (b) { return b && nums(Number(b.kind), Number(b.spot)) && b.c > 0; })) P.last = l.map(function (b) { return { kind: Number(b.kind), spot: Number(b.spot), c: Math.round(b.c), n: Math.max(1, Math.round(b.n || 1)) }; }); } catch (e) { P.last = null; }
    /* the demo's switches ?big=1 and ?cap=1 show a number hit straight up (gamesdemo2.js finds the seed for the bets on the table) */
    try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
    /* (?cap=1: the table's limit at work: a $25 chip, so a third one on a number is over what the limit takes) */
    if (q && q.get('demo') === '1' && q.get('cap') === '1') P.chip = 25;
    COL = K.tokens(el.root);
    /* (the wheel's layers: a box the size of the wheel; in it the bowl's canvas, the head's, and the page's own on top) */
    WH.box = document.createElement('div'); WH.box.className = 'rl-wbox';
    WH.bw = document.createElement('canvas'); WH.bw.className = 'rl-wbowl'; WH.bw.setAttribute('aria-hidden', 'true');
    WH.hd = document.createElement('canvas'); WH.hd.className = 'rl-whead'; WH.hd.setAttribute('aria-hidden', 'true');
    /* (the head and the ball resting in its pocket turn together, in one box; the number in the hub over them) */
    WH.spinEl = document.createElement('div'); WH.spinEl.className = 'rl-wspin';
    WH.restEl = document.createElement('canvas'); WH.restEl.className = 'rl-wball'; WH.restEl.setAttribute('aria-hidden', 'true'); WH.restEl.hidden = true;
    WH.hubEl = document.createElement('b'); WH.hubEl.className = 'rl-whub'; WH.hubEl.setAttribute('aria-hidden', 'true'); WH.hubEl.hidden = true;
    WH.spinEl.appendChild(WH.hd); WH.spinEl.appendChild(WH.restEl);
    WH.cv = el.cv;
    el.cv.parentNode.insertBefore(WH.box, el.cv); WH.box.appendChild(WH.bw); WH.box.appendChild(WH.spinEl); WH.box.appendChild(el.cv); WH.box.appendChild(WH.hubEl);
    GS = GSM.create({
      game: 'roulette', cap: 'roulette3', big: 'roulette2', prefix: 'rl', name: 'Roulette', page: 'roulette.html', unit: 'spin', units: 'spins', choice: 'bet',
      amount: function () { return totalC() > 0 ? totalC() / 100 : P.chip; }, onFrame: onFrame, onChange: paintAll,
      onStart: function () { OWED.restore(history, revive); layout(); paintAll(); paintList(); paintLast(); },
      openFair: function () { openFair(''); }, onResize: onResize,
      onAccount: function () { history = []; OWED.restore(history, revive); paintList(); paintLast(); }
    });
    UNIT.GS = GS; OWED = new K.Owed(UNIT);
    layout();
    wire();
    paintAll(); paintList(); paintLast();
    try {
      document.fonts.ready.then(function () { COL = K.tokens(el.root); GEO = null; WH.size = 0; layout(); });
      document.fonts.load('600 12px "Soehne Schmal"').then(function () { WH.size = 0; layout(); });      /* (a canvas does not ask for a face by itself) */
    } catch (e) { /* the fallback face draws */ }
    /* (read-only, for the previews and the checks: the places on the table and the wheel's state) */
    window.ConfettiRoulettePeek = function () {
      return { geo: GEO && { W: GEO.W, H: GEO.H, cw: GEO.cw, rh: GEO.rh, gx0: GEO.gx0, gy0: GEO.gy0, gy1: GEO.gy1, ow: GEO.ow, iw: GEO.iw, zh: GEO.zh, ch: GEO.ch },
        places: ANCH.concat(BOXES).map(function (a) { return { kind: a.kind, spot: a.spot, x: a.x, y: a.y, cx: a.cx, cy: a.cy, d: a.d }; }),
        bets: P.bets.map(function (b) { return { kind: b.kind, spot: b.spot, c: b.c }; }), wheel: { phase: WH.phase, size: WH.size, hub: WH.hubN }, spin: SPIN ? SPIN.phase : null, key: P.key ? P.key.label : '',
        last: history[0] ? { gameId: history[0].gameId, number: history[0].number, usd: history[0].usd, pay6: history[0].pay6, net: history[0].net, commit: history[0].commit, playerSeed: history[0].playerSeed, serverSeed: history[0].serverSeed, bets: history[0].bets.map(function (b) { return { kind: b.kind, spot: b.spot, c: b.c }; }) } : null,
        hit: function (x, y, touch) { var a = hitAt(x, y, touch); return a ? { kind: a.kind, spot: a.spot } : null; } };
    };
    GS.boot();
  }
  /* a kept record of a spin the limit cut, back in the list after a reload */
  function revive(x) {
    if (!x || !x.gameId || !Array.isArray(x.bets) || !x.cut) return null;
    return { gameId: String(x.gameId), nonce: '', at: x.at || 0, contract: x.contract, usd: Number(x.usd) || 0, bets: x.bets, number: Number(x.number), pay: Number(x.pay) || 0, net: Number(x.net) || 0, commit: x.commit || '', playerSeed: x.playerSeed || '',
      serverSeed: x.serverSeed || '', capUsd: x.capUsd, cut: x.cut, chainCut: x.chainCut || null, what: x.what || '', res: x.res || { say: '', line: '', key: '', small: '' }, v: 1 };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
