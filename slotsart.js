/* confetti_ — slotsart.js (games4)
   The slot machines' symbols, drawn here and nowhere else: three small worlds in the site's own hand (a flat paper shape,
   an ink line of one weight round it, the site's ink and its four accents: green, rose, ochre and khaki, on the paper's
   own tones). Nothing is copied from anywhere: no fruit, no bells, no sevens.

     the desk    (machine 0: three reels, one line)   a blank, a paper clip, a pencil, a push pin, an ink bottle,
                                                       an envelope, and the top prize: confetti's own seal
     the folds   (machine 1: five reels, ten lines)   a boat, a plane, a pinwheel, a heart; a fox, a crane, a star;
                                                       the wild (a sheet marked WILD) and the scatter (a lantern)
     the party   (machine 2: five reels, five lines)  a balloon, a hat, a blower, a sweet; a gift, a cake, a crown;
                                                       the wild (a popper marked WILD) and the scatter (a ticket)

   Every symbol is drawn in a box of 100 by 100 by a few paths; sprite() keeps each as a small canvas at the size and
   pixel ratio the reels need (and a second, smeared down its length, for a reel at speed), so a frame of the reels is a
   handful of blits. The ids and their roles are the game's (GAMES_SPEC_ADDENDA.md J.4); the look and the words are
   this page's. */
(function () {
  'use strict';

  var T = { ink: '#2a2520', paper: '#fdfaf3', sunk: '#e8dec8', page: '#f4ecd8', khaki: '#8a7f66', rule: '#b8ad92', green: '#2e7a4c', rose: '#b44855', ochre: '#9a6400', font: 'sans-serif', fontB: 'sans-serif' };
  var LW = 4.2, PATHS = {};
  function P(d) { return PATHS[d] || (PATHS[d] = new Path2D(d)); }
  function fill(c, d, col) { c.fillStyle = col; c.fill(P(d)); }
  function line(c, d, lw, col) { c.lineWidth = lw || LW; c.strokeStyle = col || T.ink; c.stroke(P(d)); }
  function shape(c, d, col, lw) { fill(c, d, col); line(c, d, lw); }
  function disc(c, x, y, r, col, lw) { c.beginPath(); c.arc(x, y, r, 0, 6.2832); if (col) { c.fillStyle = col; c.fill(); } if (lw !== 0) { c.lineWidth = lw || LW; c.strokeStyle = T.ink; c.stroke(); } }
  function turn(c, deg, fn, cx, cy) { c.save(); c.translate(cx == null ? 50 : cx, cy == null ? 50 : cy); c.rotate(deg * Math.PI / 180); c.translate(-(cx == null ? 50 : cx), -(cy == null ? 50 : cy)); fn(); c.restore(); }
  /* a ribbon: a line with an ink edge (the line drawn twice) */
  function ribbon(c, d, col, w) { line(c, d, w + 6.4, T.ink); line(c, d, w, col); }
  function word(c, s, x, y, px, col, font, weight) { c.font = (weight || 700) + ' ' + px + 'px ' + (font || T.font); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = col || T.ink; c.fillText(s, x, y); }
  /* a few pieces of confetti (the site's own): x, y, turn, colour */
  function bits(c, list) { list.forEach(function (b) { c.save(); c.translate(b[0], b[1]); c.rotate(b[2]); c.fillStyle = b[3]; c.fillRect(-4.2, -2.3, 8.4, 4.6); c.restore(); }); }
  function star(c, cx, cy, R, r, col, lw, facet) {
    var i, a, pts = [];
    for (i = 0; i < 10; i++) { a = -Math.PI / 2 + i * Math.PI / 5; pts.push([cx + Math.cos(a) * (i % 2 ? r : R), cy + Math.sin(a) * (i % 2 ? r : R)]); }
    c.beginPath(); pts.forEach(function (p, k) { if (k) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.closePath();
    c.fillStyle = col; c.fill();
    if (facet) { for (i = 0; i < 10; i += 2) { c.beginPath(); c.moveTo(cx, cy); c.lineTo(pts[i][0], pts[i][1]); c.lineTo(pts[(i + 1) % 10][0], pts[(i + 1) % 10][1]); c.closePath(); c.fillStyle = facet; c.fill(); } }
    c.beginPath(); pts.forEach(function (p, k) { if (k) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.closePath();
    if (lw !== 0) { c.lineWidth = lw || LW; c.strokeStyle = T.ink; c.stroke(); }
    return pts;
  }

  /* ==== the desk ==== */
  var DESK = [
    { name: 'blank', plural: 'blanks', draw: function (c) { line(c, 'M40 50H60', 4, T.rule); } },
    { name: 'paper clip', plural: 'paper clips', draw: function (c) {
      turn(c, 28, function () {
        line(c, 'M38 36V70A13 13 0 0 0 64 70V28A10.5 10.5 0 0 0 43 28V64A8 8 0 0 0 59 64V40', 9.5, T.ink);
        line(c, 'M38 36V70A13 13 0 0 0 64 70V28A10.5 10.5 0 0 0 43 28V64A8 8 0 0 0 59 64V40', 3.2, T.khaki);
      });
    } },
    { name: 'pencil', plural: 'pencils', draw: function (c) {
      turn(c, -45, function () {
        shape(c, 'M30 40H72V60H30Z', T.ochre);
        shape(c, 'M30 40L8 50L30 60Z', T.paper);
        fill(c, 'M8 50L17 45.9V54.1Z', T.ink);
        shape(c, 'M72 40H80V60H72Z', T.khaki);
        shape(c, 'M80 40H88A6 6 0 0 1 94 46V54A6 6 0 0 1 88 60H80Z', T.rose);
        line(c, 'M32 50H70', 2.4);
      });
    } },
    { name: 'push pin', plural: 'push pins', draw: function (c) {
      turn(c, 24, function () {
        line(c, 'M50 66V93', 4.6);
        shape(c, 'M42 40H58L63 60H37Z', T.rose);
        shape(c, 'M28 58H72A4 4 0 0 1 72 68H28A4 4 0 0 1 28 58Z', T.khaki);
        shape(c, 'M34 30A16 12 0 0 1 66 30A16 12 0 0 1 34 30Z', T.rose);
        line(c, 'M41 26.5Q46 22 53 22.5', 3, T.paper);
      });
    } },
    { name: 'ink bottle', plural: 'ink bottles', draw: function (c) {
      shape(c, 'M41 26H59V40H41Z', T.ink);
      shape(c, 'M30 38H70A8 8 0 0 1 78 46V80A8 8 0 0 1 70 88H30A8 8 0 0 1 22 80V46A8 8 0 0 1 30 38Z', T.ink);
      shape(c, 'M37 12H63A3 3 0 0 1 66 15V26H34V15A3 3 0 0 1 37 12Z', T.khaki);
      shape(c, 'M32 50H68V76H32Z', T.paper, 2.6);
      fill(c, 'M50 54C57 62 57 72 50 72C43 72 43 62 50 54Z', T.green);
    } },
    { name: 'envelope', plural: 'envelopes', draw: function (c) {
      turn(c, -7, function () {
        shape(c, 'M14 28H86A3 3 0 0 1 89 31V73A3 3 0 0 1 86 76H14A3 3 0 0 1 11 73V31A3 3 0 0 1 14 28Z', T.paper);
        line(c, 'M12 74L40 52M88 74L60 52', 2.6);
        shape(c, 'M12 30L50 58L88 30', T.sunk);
        disc(c, 50, 56, 9.5, T.rose, 3.2);
      });
    } },
    { name: 'seal', plural: 'seals', draw: function (c) {
      shape(c, 'M38 62L27 95L40 87L49 95L52 66Z', T.ochre);
      shape(c, 'M62 62L73 95L60 87L51 95L48 66Z', T.ochre);
      /* a rosette of twelve scallops */
      var i, a, n = 12, cx = 50, cy = 42, R = 29;
      c.beginPath();
      for (i = 0; i < n; i++) { a = i * 6.2832 / n; c.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R, 8.2, a - 1.75, a + 1.75); }
      c.closePath(); c.fillStyle = T.green; c.fill(); c.lineWidth = LW; c.strokeStyle = T.ink; c.stroke();
      disc(c, cx, cy, 21.5, T.paper, 3);
      word(c, 'c', 46.5, 50.5, 27, T.ink, T.fontB, 700);
      c.fillStyle = T.rose; c.fillRect(54, 47.2, 11, 3.6);
    } }
  ];

  /* ==== the folds ==== */
  var FOLDS = [
    { name: 'boat', plural: 'boats', draw: function (c) {
      shape(c, 'M50 16L76 58H24Z', T.paper);
      fill(c, 'M50 16L76 58H50Z', T.sunk);
      line(c, 'M50 16L76 58H24Z');
      line(c, 'M50 16V58', 2.6);
      shape(c, 'M8 58H92L72 84H28Z', T.khaki);
      line(c, 'M8 58L50 70L92 58', 2.6);
    } },
    { name: 'plane', plural: 'planes', draw: function (c) {
      shape(c, 'M6 48L94 14L60 88L46 62Z', T.paper);
      fill(c, 'M94 14L60 88L46 62Z', T.sunk);
      shape(c, 'M46 62L44 84L57 73Z', T.green);
      line(c, 'M6 48L94 14L60 88L46 62Z');
      line(c, 'M94 14L46 62', 2.6);
    } },
    { name: 'pinwheel', plural: 'pinwheels', draw: function (c) {
      line(c, 'M50 52V96', 5.2);
      [T.green, T.rose, T.ochre, T.khaki].forEach(function (col, k) {
        turn(c, k * 90, function () {
          shape(c, 'M50 46L80 28L66 46Z', T.paper, 3.2);
          shape(c, 'M50 46L50 6L80 28Z', col, 3.2);
        }, 50, 46);
      });
      disc(c, 50, 46, 5, T.ink, 0);
    } },
    { name: 'heart', plural: 'hearts', draw: function (c) {
      shape(c, 'M50 88L12 48V30L27 15H41L50 26L59 15H73L88 30V48Z', T.rose);
      fill(c, 'M50 26L59 15H73L88 30V48L50 88Z', 'rgba(42,37,32,0.14)');
      line(c, 'M50 88L12 48V30L27 15H41L50 26L59 15H73L88 30V48Z');
      line(c, 'M50 26V88', 2.6);
    } },
    { name: 'fox', plural: 'foxes', draw: function (c) {
      shape(c, 'M12 16L38 32H62L88 16L82 54L50 90L18 54Z', T.ochre);
      fill(c, 'M18 54L50 90L41 58Z', T.paper);
      fill(c, 'M82 54L50 90L59 58Z', T.paper);
      line(c, 'M18 54L41 58L50 90L59 58L82 54', 2.6);
      line(c, 'M12 16L38 32H62L88 16L82 54L50 90L18 54Z');
      fill(c, 'M43 80H57L50 90Z', T.ink);
      disc(c, 36, 47, 3.4, T.ink, 0); disc(c, 64, 47, 3.4, T.ink, 0);
    } },
    { name: 'crane', plural: 'cranes', draw: function (c) {
      shape(c, 'M58 60L95 36L74 70Z', T.paper);                      /* the tail */
      shape(c, 'M40 62L16 26L30 68Z', T.paper);                       /* the neck */
      shape(c, 'M16 26L3 35L19 32Z', T.rose, 3);                      /* the beak */
      shape(c, 'M30 68L50 86L74 70L52 58Z', T.sunk);                  /* the body */
      shape(c, 'M34 62L58 8L70 62Z', T.paper);                        /* the wing */
      fill(c, 'M58 8L70 62H52Z', T.sunk);
      line(c, 'M34 62L58 8L70 62Z');
      line(c, 'M58 8L52 62', 2.6);
    } },
    { name: 'star', plural: 'stars', draw: function (c) { star(c, 50, 53, 44, 19, T.green, LW, 'rgba(253,250,243,0.34)'); line(c, 'M50 53L50 9M50 53L91.8 39.4M50 53L75.9 88.6M50 53L24.1 88.6M50 53L8.2 39.4', 2.2); } },
    { name: 'wild', plural: 'wilds', wild: true, draw: function (c) {
      turn(c, -6, function () {
        shape(c, 'M14 20H70L86 36V80H14Z', T.paper);
        shape(c, 'M70 20V36H86Z', T.sunk, 3);
        bits(c, [[28, 34, 0.5, T.green], [46, 30, -0.4, T.rose], [60, 42, 0.9, T.ochre], [36, 46, -0.9, T.khaki]]);
        word(c, 'WILD', 50, 72, 23, T.ink, T.font, 800);
      });
    } },
    { name: 'lantern', plural: 'lanterns', scatter: true, draw: function (c) {
      line(c, 'M43 13Q50 2 57 13', 3.2);
      line(c, 'M50 86V97', 4.6, T.ochre);
      shape(c, 'M30 22Q50 12 70 22Q86 50 70 78Q50 88 30 78Q14 50 30 22Z', T.rose);
      line(c, 'M50 17V83M39 19Q27 50 39 81M61 19Q73 50 61 81', 2.4);
      shape(c, 'M38 11H62V21H38Z', T.ink);
      shape(c, 'M38 79H62V88H38Z', T.ink);
    } }
  ];

  /* ==== the party ==== */
  var PARTY = [
    { name: 'balloon', plural: 'balloons', draw: function (c) {
      line(c, 'M50 76Q43 83 51 89Q57 93 50 98', 3);
      shape(c, 'M45 68H55L58 77H42Z', T.rose, 3.2);
      shape(c, 'M22 40A28 31 0 0 1 78 40A28 31 0 0 1 22 40Z', T.rose);
      line(c, 'M34 30Q38 19 49 17', 4, T.paper);
    } },
    { name: 'hat', plural: 'hats', draw: function (c) {
      shape(c, 'M50 14L82 84H18Z', T.green);
      fill(c, 'M39.9 36H60.1L65.1 47H34.9Z', T.ochre);
      fill(c, 'M28 62H72L77 73H23Z', T.ochre);
      line(c, 'M50 14L82 84H18Z');
      shape(c, 'M16 80H84A4.5 4.5 0 0 1 84 89H16A4.5 4.5 0 0 1 16 80Z', T.paper);
      disc(c, 50, 14, 8, T.paper);
    } },
    { name: 'blower', plural: 'blowers', draw: function (c) {
      ribbon(c, 'M30 70L58 44C70 33 86 40 83 54C80 67 63 66 64 55C64.6 49 70 47.5 73 51.5', T.ochre, 7);
      ribbon(c, 'M12 86L30 70', T.khaki, 9);
      line(c, 'M37 63.5L42 69M45 56L50 61.5M53 48.6L58 54', 2.6);
    } },
    { name: 'sweet', plural: 'sweets', draw: function (c) {
      turn(c, -20, function () {
        shape(c, 'M30 50L8 32L14 50L8 68Z', T.khaki);
        shape(c, 'M70 50L92 32L86 50L92 68Z', T.khaki);
        shape(c, 'M28 50A22 17 0 0 1 72 50A22 17 0 0 1 28 50Z', T.paper);
        c.save(); c.clip(P('M28 50A22 17 0 0 1 72 50A22 17 0 0 1 28 50Z'));
        fill(c, 'M30 30H40L52 70H42Z', T.rose); fill(c, 'M50 30H60L72 70H62Z', T.rose);
        c.restore();
        line(c, 'M28 50A22 17 0 0 1 72 50A22 17 0 0 1 28 50Z');
      });
    } },
    { name: 'gift', plural: 'gifts', draw: function (c) {
      shape(c, 'M22 46H78V88H22Z', T.green);
      shape(c, 'M44 46H56V88H44Z', T.paper, 3);
      shape(c, 'M16 32H84V47H16Z', T.green);
      shape(c, 'M44 32H56V47H44Z', T.paper, 3);
      shape(c, 'M50 32C40 10 20 16 30 28C35 33 45 33 50 32Z', T.rose);
      shape(c, 'M50 32C60 10 80 16 70 28C65 33 55 33 50 32Z', T.rose);
    } },
    { name: 'cake', plural: 'cakes', draw: function (c) {
      shape(c, 'M46.6 22H53.4V44H46.6Z', T.khaki, 3);
      shape(c, 'M50 4C56.5 12 56.5 22 50 22C43.5 22 43.5 12 50 4Z', T.ochre, 3);
      shape(c, 'M16 44H84V86H16Z', T.paper);
      shape(c, 'M16 44H84V56Q78.3 68 72.7 56Q67 68 61.3 56Q55.7 68 50 56Q44.3 68 38.7 56Q33 68 27.3 56Q21.7 68 16 56Z', T.rose);
      line(c, 'M16 72H84', 2.6);
      line(c, 'M7 88H93', 4.6);
    } },
    { name: 'crown', plural: 'crowns', draw: function (c) {
      shape(c, 'M17 80L11 32L33 52L50 20L67 52L89 32L83 80Z', T.ochre);
      shape(c, 'M17 68H83V82H17Z', T.ochre, 3.4);
      disc(c, 50, 75, 4.4, T.rose, 2.4); disc(c, 31, 75, 3.4, T.green, 2.4); disc(c, 69, 75, 3.4, T.green, 2.4);
      disc(c, 11, 32, 5.6, T.paper, 3.2); disc(c, 50, 20, 5.6, T.paper, 3.2); disc(c, 89, 32, 5.6, T.paper, 3.2);
    } },
    { name: 'wild', plural: 'wilds', wild: true, draw: function (c) {
      bits(c, [[58, 12, 0.5, T.green], [76, 22, -0.5, T.rose], [86, 40, 0.9, T.ochre], [68, 34, -0.9, T.khaki], [44, 20, 1.2, T.rose], [84, 10, 0.2, T.khaki]]);
      shape(c, 'M12 62L42 22L64 44Z', T.khaki);
      fill(c, 'M24.6 45.2L33 34L50.4 51.4L39.4 59Z', T.rose);
      line(c, 'M12 62L42 22L64 44Z');
      shape(c, 'M8 66H92V92H8Z', T.paper, 3.4);
      word(c, 'WILD', 50, 87, 23, T.ink, T.font, 800);
    } },
    { name: 'ticket', plural: 'tickets', scatter: true, draw: function (c) {
      turn(c, -12, function () {
        shape(c, 'M10 28H90V42A8 8 0 0 0 90 58V72H10V58A8 8 0 0 0 10 42Z', T.ochre);
        c.save(); c.setLineDash([4, 4.5]); line(c, 'M68 30V70', 2.6, T.paper); c.restore();
        star(c, 41, 50, 15, 6.5, T.paper, 2.6);
      });
    } }
  ];

  var WORLDS = [
    { id: 0, key: 'desk', name: 'The desk', short: 'Desk', symbols: DESK },
    { id: 1, key: 'folds', name: 'The folds', short: 'Folds', symbols: FOLDS },
    { id: 2, key: 'party', name: 'The party', short: 'Party', symbols: PARTY }
  ];
  function world(i) { return WORLDS[i] || WORLDS[0]; }
  function symbol(w, s) { var W = world(w); return W.symbols[s] || W.symbols[0]; }

  /* one symbol into a box at (x, y), size px a side: a soft shadow under the shape (paper lying on paper), then the shape */
  function draw(c, w, s, x, y, size, o) {
    var sy = symbol(w, s), k = size / 100;
    c.save(); c.translate(x, y); c.scale(k, k);
    c.lineJoin = 'round'; c.lineCap = 'round';
    if (!(o && o.flat)) {
      c.save(); c.translate(0, 3.4); c.globalAlpha = 0.14; c.filter = 'none';
      var inkWas = T.ink, all = {}; Object.keys(T).forEach(function (n) { all[n] = T[n]; });
      Object.keys(T).forEach(function (n) { if (n !== 'font' && n !== 'fontB') T[n] = '#2a2520'; });
      try { sy.draw(c); } finally { Object.keys(all).forEach(function (n) { T[n] = all[n]; }); T.ink = inkWas; }
      c.restore();
    }
    sy.draw(c);
    c.restore();
  }
  /* a symbol kept as a small canvas: px a side in CSS pixels at a pixel ratio; smear: drawn several times down its
     length, faint (a reel at speed) */
  var SPRITES = {};
  function sprite(w, s, px, dpr, smear) {
    var key = [w, s, px, dpr, smear ? 1 : 0].join(':'), cv = SPRITES[key];
    if (cv) return cv;
    var n = Math.max(1, Math.round(px * dpr));
    cv = document.createElement('canvas'); cv.width = n; cv.height = n;
    var c = cv.getContext('2d'), pad = 0.08 * n, inner = n - 2 * pad, i;
    if (smear) {
      /* (drawn many times down its length, fainter toward the ends: what the eye keeps of a strip going by) */
      for (i = -6; i <= 6; i++) { c.globalAlpha = 0.17 * Math.exp(-i * i / 14); draw(c, w, s, pad, pad + i * n * 0.034, inner, { flat: true }); }
    }
    else draw(c, w, s, pad, pad, inner);
    SPRITES[key] = cv;
    return cv;
  }
  /* (the fonts or the theme changed: the sprites are made again when next asked for) */
  function reset(tokens) {
    if (tokens) { ['ink', 'khaki', 'green', 'rose', 'ochre', 'font', 'fontB', 'paper', 'sunk', 'rule', 'page'].forEach(function (n) { if (tokens[n]) T[n] = tokens[n]; }); }
    SPRITES = {};
  }
  /* a symbol for the page itself (the paytable, a result's words): a canvas node of px a side */
  function node(w, s, px) {
    var dpr = Math.min(3, window.devicePixelRatio || 1), src = sprite(w, s, px, dpr, false), cv = document.createElement('canvas');
    cv.width = src.width; cv.height = src.height; cv.style.width = px + 'px'; cv.style.height = px + 'px'; cv.className = 'sl-sym';
    cv.getContext('2d').drawImage(src, 0, 0);
    cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', symbol(w, s).name);
    return cv;
  }

  window.ConfettiSlotsArt = { WORLDS: WORLDS, world: world, symbol: symbol, draw: draw, sprite: sprite, node: node, reset: reset, T: T };
})();
