/* confetti_ — poker-table.js
   The six-seat hold'em table (poker-table.html).

   Who does what:
   - poker-client.js (ConfettiPoker.Player) holds the whole conversation with the game server and checks it: it reads the
     table from the chain by itself, checks every other player's part of a deal, every bet and every card it is shown,
     and after each hand deals the deck again and compares. This file gives it a person (the keys) and draws what it says;
   - the wallet is asked for three things only, each a signed message with no gas: starting a playing session (once),
     the permit that lets the table take chips (a standing cap of ten buy-ins, asked again only when it runs out),
     and leaving. Everything during play is signed by
     the session's own key, made in this tab and kept in it (sessionStorage, confetti.poker.*: one tab's, gone when it
     closes, back after a reload);
   - poker.js (ConfettiPokerPage) has the settings, the wallet, the sheet and the money words.

   What the game server is not believed about (the third attack reading):
   - which table contract and chain this is: config.json says (the library is given that as its pin and refuses a
     server that names anything else before it reads or signs anything); the blinds, the buy-in bounds and the money
     token are read from that contract;
   - the clock of a time-out notice: the page reads the chain's own block time, and looks at the chain for a notice
     against its seat by itself whenever it is in a hand, whether or not the server says it is its turn;
   - that it will answer: a player can leave, and later take the stack, with transactions of the wallet's own
     ("Leave with your wallet" in Menu; the wallet then needs a little HYPE for gas), and can send the answer to a
     time-out notice on chain from the wallet when the table does not take it ("Answer on chain").
   One live connection plays a seat: a second tab with the same key takes over, and this one says so and waits.

   The drawing: one stage laid out at a fixed size and fitted to the screen. Every piece is placed twice (a phone place
   and a wide-screen place, as the approved mockups have them); the table, the deck and the chips are SVG made here.

   A TOURNAMENT TABLE (a room config.json names under poker.tournaments; its contract is a PokerTourney): the same table,
   the same hand, the same checks. What differs is kept behind T(): a seat is taken by entering a level's queue (the
   whole price is read from the chain and signed by the session key) and given back only before the start; stacks, bets
   and pots are shown in chips, never dollars; a strip over the table says the level, the blinds, the time to the next
   level, the players left, this player's place and the prizes; there is no top-up, no cash-out and no sit-out key; and
   the end is a sheet: "You finished 4th", "2nd place, $10.50 paid", "You won, $19.50 paid to your wallet". */
(function () {
  'use strict';

  if (window.top !== window.self) return;      /* never inside another site's frame (poker-guard.js keeps the page blank) */
  var PK = window.ConfettiPokerPage, P = window.ConfettiPoker;
  if (!PK || !P) return;
  var $ = PK.$, h = PK.h, add = PK.add, btn = PK.btn, txt = PK.txt, usd = PK.usd, usdTrim = PK.usdTrim, short = PK.short, big = PK.big;
  var WALLET = PK.WALLET, STORE = PK.STORE, R = P.rules;
  var f1 = function (n) { return (+n).toFixed(1); };
  var reduced = function () { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  /* =====================================================================================================================
     THE DECK. Suits are the site's own ink shapes. Three tiers of face so a card is rich when large and still reads when
     small: L (your cards, the wide board): corner index, pips, an ornamented ace, court medallions; M (the phone board):
     a big index and one piece of art; S (tiny): the index only. The ink is currentColor: poker.css names each suit's.
     ===================================================================================================================== */
  var SUIT = {
    s: 'M50 5C42 20 30 30 18 40 6 50 4 64 12 74 20 83 34 82 44 73 43 83 39 90 31 95L69 95C61 90 57 83 56 73 66 82 80 83 88 74 96 64 94 50 82 40 70 30 58 20 50 5Z',
    h: 'M50 93C40 82 22 68 12 54 3 42 4 25 15 16 27 6 42 10 50 24 58 10 73 6 85 16 96 25 97 42 88 54 78 68 60 82 50 93Z',
    d: 'M50 4C60 22 72 36 89 50 72 64 60 78 50 96 40 78 28 64 11 50 28 36 40 22 50 4Z',
    c: 'M50 7a21 21 0 0 1 19.4 29.1 21 21 0 1 1 -11.8 35.2C59 81 63 88 70 95H30C37 88 41 81 42.4 71.3A21 21 0 1 1 30.6 36.1 21 21 0 0 1 50 7Z'
  };
  var CREAM = '#fdfaf3', INK = 'currentColor';
  var RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], SUITS = ['s', 'h', 'd', 'c'];
  var SUIT_NAME = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };
  function pip(s, x, y, size, rot, fill) {
    var k = size / 100;
    return '<path d="' + SUIT[s] + '"' + (fill ? ' fill="' + fill + '"' : '') + ' transform="translate(' + (x - size / 2).toFixed(2) + ' ' + (y - size / 2).toFixed(2) + ')' + (rot ? ' rotate(180 ' + (size / 2) + ' ' + (size / 2) + ')' : '') + ' scale(' + k.toFixed(4) + ')"/>';
  }
  var LAYOUT = (function () {     /* [col, y, upside-down]; col: 0 left 1 centre 2 right */
    var T = 33, B = 107, M = 70, a = 57.7, b = 82.3, L = [];
    L[2] = [[1, T], [1, B, 1]]; L[3] = L[2].concat([[1, M]]);
    L[4] = [[0, T], [2, T], [0, B, 1], [2, B, 1]]; L[5] = L[4].concat([[1, M]]);
    L[6] = L[4].concat([[0, M], [2, M]]); L[7] = L[6].concat([[1, 50.5]]); L[8] = L[7].concat([[1, 89.5, 1]]);
    L[9] = [[0, T], [2, T], [0, a], [2, a], [0, b, 1], [2, b, 1], [0, B, 1], [2, B, 1], [1, M]];
    L[10] = L[9].slice(0, 8).concat([[1, 44], [1, 96, 1]]);
    return L;
  })();
  function ornament(ch) {     /* above a court medallion: a crown, a diadem, a plume */
    if (ch === 'K') return '<path d="M40.5 41.5L38.5 31.5 44.8 36.5 50 28.5 55.2 36.5 61.5 31.5 59.5 41.5Z"/><path d="M40 44.3h20" stroke="' + INK + '" stroke-width="1.2" stroke-linecap="round"/>';
    if (ch === 'Q') return '<path d="M41 41.5Q50 30.5 59 41.5" fill="none" stroke="' + INK + '" stroke-width="1.5" stroke-linecap="round"/><circle cx="41" cy="34.2" r="1.9"/><circle cx="50" cy="29.8" r="2.3"/><circle cx="59" cy="34.2" r="1.9"/><path d="M40 44.3h20" stroke="' + INK + '" stroke-width="1.2" stroke-linecap="round"/>';
    return '<path d="M50 28.5l3.3 6.2-3.3 6.2-3.3-6.2z"/><path d="M41 43.5q5.5-.6 7-6M59 43.5q-5.5-.6-7-6" fill="none" stroke="' + INK + '" stroke-width="1.3" stroke-linecap="round"/>';
  }
  function flecks(cx, cy, k) {     /* confetti on the ace: the house motif, five paper pieces */
    var F = [[-7, -3, 30, '#fdfaf3'], [5, -8, -20, '#cf9a2e'], [8, 4, 55, '#fdfaf3'], [-3, 8, -40, '#fdfaf3'], [-1, -1, 10, '#cf9a2e']];
    return F.map(function (p) { return '<rect x="' + f1(cx + p[0] * k - 2.6 * k) + '" y="' + f1(cy + p[1] * k - 1.1 * k) + '" width="' + f1(5.2 * k) + '" height="' + f1(2.2 * k) + '" rx="0.4" fill="' + p[3] + '" transform="rotate(' + p[2] + ' ' + f1(cx + p[0] * k) + ' ' + f1(cy + p[1] * k) + ')"/>'; }).join('');
  }
  function dotRing(cx, cy, r, n) {
    var o = ''; for (var i = 0; i < n; i++) { var a = (i / n) * Math.PI * 2; o += '<circle cx="' + f1(cx + r * Math.cos(a)) + '" cy="' + f1(cy + r * Math.sin(a)) + '" r="0.95"/>'; }
    return '<g>' + o + '</g>';
  }
  var FACES = {};
  function face(ch, s, tier) {
    var key = ch + s + tier; if (FACES[key]) return FACES[key];
    var ten = ch === '10', court = ch === 'J' || ch === 'Q' || ch === 'K', ace = ch === 'A';
    var o = '<g class="su-' + s + '" fill="' + INK + '"><rect x="3.6" y="3.6" width="92.8" height="132.8" rx="5.4" fill="none" stroke="' + INK + '" stroke-width="0.7" opacity="0.34"/>';
    if (tier === 'L') {
      var idx = '<text class="pk-cd-rank" x="' + (ten ? 6.5 : 8.5) + '" y="32" font-size="' + (ten ? 22.5 : 27) + '"' + (ten ? ' letter-spacing="-2.4"' : '') + '>' + ch + '</text>' + pip(s, ten ? 18 : 17.5, 44.5, 13.5);
      o += idx + '<g transform="rotate(180 50 70)">' + idx + '</g>';
      if (court) {
        o += ornament(ch) + dotRing(50, 71, 28.2, 28)
          + '<circle cx="50" cy="71" r="24.6" fill="none" stroke="' + INK + '" stroke-width="1"/><circle cx="50" cy="71" r="21.4"/>'
          + '<text class="pk-cd-rank" x="50" y="80.8" font-size="27" text-anchor="middle" fill="' + CREAM + '">' + ch + '</text>'
          + pip(s, 50, 109, 12.5) + '<path d="M33 109h9M58 109h9" stroke="' + INK + '" stroke-width="1" stroke-linecap="round"/>';
      } else if (ace) {
        o += dotRing(50, 70, 31.5, 30) + pip(s, 50, 70, 47) + flecks(50, s === 'h' ? 66 : 73, 0.95);
      } else {
        var X = [39, 50, 61];
        LAYOUT[+ch].forEach(function (p) { o += pip(s, X[p[0]], p[1], +ch >= 9 ? 12.6 : 14.5, p[2]); });
      }
    } else if (tier === 'M') {
      o += '<text class="pk-cd-rank" x="' + (ten ? 6 : 9) + '" y="46" font-size="' + (ten ? 37 : 45) + '"' + (ten ? ' letter-spacing="-4.2"' : ' letter-spacing="-1"') + '>' + ch + '</text>' + pip(s, 22.5, 62.5, 19);
      if (court) o += '<circle cx="63" cy="99" r="27.6" fill="none" stroke="' + INK + '" stroke-width="1.3"/><circle cx="63" cy="99" r="23.6"/>' + pip(s, 63, 99, 27, 0, CREAM);
      else if (ace) o += dotRing(63, 99, 30.5, 22) + pip(s, 63, 99, 46) + flecks(63, s === 'h' ? 95 : 102, 0.85);
      else o += pip(s, 63, 99, 46);
    } else {
      o += '<text class="pk-cd-rank" x="' + (ten ? 6 : 10) + '" y="55" font-size="' + (ten ? 46 : 55) + '"' + (ten ? ' letter-spacing="-5"' : ' letter-spacing="-1.5"') + '>' + ch + '</text>' + pip(s, 62, 100, 47);
    }
    return (FACES[key] = o + '</g>');
  }
  /* the back: the site's red, a cream frame, a lattice of confetti pieces, the mark in the middle. Simpler when tiny */
  var BACKS = {};
  function backArt(small) {
    if (BACKS[small]) return BACKS[small];
    var o = '<rect x="0" y="0" width="100" height="140" rx="7" fill="#a33d4a"/><rect x="5.5" y="5.5" width="89" height="129" rx="4.2" fill="none" stroke="#fdfaf3" stroke-width="' + (small ? 2.6 : 1.5) + '"/>';
    if (!small) o += '<rect x="9" y="9" width="82" height="122" rx="2.6" fill="none" stroke="#fdfaf3" stroke-width="0.5" opacity="0.7"/>';
    var st = small ? 15 : 8.2, sz = small ? 5 : 2.7, x0 = small ? 20 : 17.2, y0 = small ? 17.5 : 16.6, r = 0;
    for (var y = y0; y < 126; y += st / 2, r++) for (var x = x0 + (r % 2 ? st / 2 : 0); x < 86; x += st) {
      var dx = x - 50, dy = y - 70; if (dx * dx + dy * dy < (small ? 23 * 23 : 19.5 * 19.5)) continue;
      var k = (r * 7 + Math.round(x)) % 11;
      o += '<rect x="' + f1(x - sz / 2) + '" y="' + f1(y - sz / 2) + '" width="' + sz + '" height="' + sz + '" fill="' + (k === 3 ? '#e2b458' : '#fdfaf3') + '" opacity="' + (k === 3 ? 1 : 0.86) + '" transform="rotate(45 ' + f1(x) + ' ' + f1(y) + ')"/>';
    }
    o += '<circle cx="50" cy="70" r="' + (small ? 17 : 14.5) + '" fill="#fdfaf3"/>';
    if (!small) o += '<circle cx="50" cy="70" r="11.8" fill="none" stroke="#2a2520" stroke-width="0.7" stroke-dasharray="1.2 1.6"/><text class="pk-cd-mark" x="49.2" y="75" font-size="14.5" text-anchor="middle">c<tspan fill="#a33d4a">_</tspan></text>';
    else o += '<circle cx="50" cy="70" r="8.5" fill="#a33d4a"/>';
    return (BACKS[small] = o);
  }
  var svgOf = function (cls, inner) { return '<svg class="' + cls + '" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">' + inner + '</svg>'; };
  var rankOf = function (c) { return RANKS[c % 13]; }, suitOf = function (c) { return SUITS[Math.floor(c / 13)]; };
  /* a card as a node. c: 0..51, or -1 for a back. o: { t: tilt, cls, ph: tier on a phone, dk: tier on a wide screen } */
  function cardNode(c, o) {
    o = o || {};
    var n = document.createElement('span');
    if (c < 0) { n.className = 'pk-cd pk-back'; n.innerHTML = svgOf('pk-ph', backArt(o.ph !== 'L')) + svgOf('pk-dk', backArt(o.dk === 'S')); }
    else {
      n.className = 'pk-cd'; n.setAttribute('role', 'img'); n.setAttribute('aria-label', rankOf(c) + ' of ' + SUIT_NAME[suitOf(c)]);
      n.innerHTML = svgOf('pk-ph', face(rankOf(c), suitOf(c), o.ph || 'M')) + svgOf('pk-dk', face(rankOf(c), suitOf(c), o.dk || 'L'));
    }
    if (o.t) n.style.setProperty('--t', o.t + 'deg');
    return n;
  }

  /* CHIPS: a real disc seen three-quarter: a top face with edge inserts and an inlay ring, a side with thickness */
  var CHIP = { r: ['#b8475a', '#8f3243'], g: ['#2f8052', '#1f5a39'], k: ['#3d362f', '#1c1917'], p: ['#fdfaf3', '#d9cdb0'], o: ['#cf9a2e', '#9a6d10'] };
  var CHIPS = {};
  function chips(cols) {       /* cols: bottom to top, e.g. 'rrg' */
    if (CHIPS[cols]) return CHIPS[cols];
    var rx = 12, ry = 7.2, t = 4.3, n = cols.length, W = 26, H = +(n * t + ry * 2 + 2.4).toFixed(1), o = '';
    cols.split('').forEach(function (c, i) {
      var y = H - 1.2 - ry - (i + 1) * t, f = CHIP[c], ins = c === 'p' ? '#2a2520' : '#fdfaf3';
      o += '<path d="M1 ' + f1(y) + 'v' + t + 'a' + rx + ' ' + ry + ' 0 0 0 ' + (2 * rx) + ' 0v-' + t + '" fill="' + f[1] + '" stroke="#14110e" stroke-width="1.1" stroke-linejoin="round"/>';
      [-8.6, -3.3, 3.3, 8.6].forEach(function (dx) {
        var dy = ry * Math.sqrt(1 - (dx / rx) * (dx / rx));
        o += '<rect x="' + f1(13 + dx - 1.25) + '" y="' + f1(y + dy + 0.7) + '" width="2.5" height="' + f1(t - 1.1) + '" fill="' + ins + '" opacity="0.92"/>';
      });
      o += '<ellipse cx="13" cy="' + f1(y) + '" rx="' + rx + '" ry="' + ry + '" fill="' + f[0] + '" stroke="#14110e" stroke-width="1.1"/>';
      if (i === n - 1) {
        o += '<ellipse cx="13" cy="' + f1(y) + '" rx="10.1" ry="5.8" fill="none" stroke="' + ins + '" stroke-width="2.3" stroke-dasharray="4.1 4.25" stroke-dashoffset="2" opacity="0.95"/>'
          + '<ellipse cx="13" cy="' + f1(y) + '" rx="6.6" ry="3.7" fill="' + (c === 'p' ? '#f4ecd8' : f[1]) + '" stroke="' + ins + '" stroke-width="0.7" opacity="0.98"/>'
          + '<ellipse cx="13" cy="' + f1(y) + '" rx="4.2" ry="2.2" fill="none" stroke="' + ins + '" stroke-width="0.6" stroke-dasharray="1.1 1.2" opacity="0.9"/>';
      }
    });
    return (CHIPS[cols] = '<svg class="pk-chips" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + o + '</svg>');
  }

  /* =====================================================================================================================
     THE TABLE, drawn: contact shadow, the rail's side, the padded rail with a light and a shade, a stitched seam, piping,
     the cloth with a fine printed dot, the rail's shadow on the cloth, a printed betting line, a small crest, and a small
     plaque set into the rail at each seat. Colours come from the look (poker.css variables): one drawing, two looks.
     ===================================================================================================================== */
  var GEO = {
    ph: { W: 390, x: 34, y: 56, w: 322, h: 440, rail: 17, drop: 7, line: 15, tall: true },
    dk: { W: 1320, x: 160, y: 64, w: 1000, h: 440, rail: 26, drop: 10, line: 22, tall: false }
  };
  var ANG = { ph: { 2: 233, 3: 127, 4: 90, 5: 53, 6: 307 }, dk: { 2: 219, 3: 141, 4: 90, 5: 39, 6: 321 } };
  var R_ = { ph: 161, dk: 220 };
  function pt(g, n, rho) {        /* a point at distance rho from the cap centre of place n, in stage px */
    var G = GEO[g], r = R_[g], a = ANG[g][n] * Math.PI / 180, cx = G.x + G.w / 2, cy = G.y + G.h / 2;
    if (G.tall) { var y0 = Math.sin(a) > 0 ? G.y + r : G.y + G.h - r; return [cx + rho * Math.cos(a), y0 - rho * Math.sin(a)]; }
    if (n === 4) return [cx, G.y + r - rho];
    var x0 = Math.cos(a) < 0 ? G.x + r : G.x + G.w - r; return [x0 + rho * Math.cos(a), cy - rho * Math.sin(a)];
  }
  function tableSvg(g, id) {
    var G = GEO[g], r = R_[g], Pd = 34, w = G.w, hh = G.h, Rl = G.rail; id = g + (id || '');
    var st = function (i, extra) { return '<rect x="' + i + '" y="' + i + '" width="' + (w - 2 * i) + '" height="' + (hh - 2 * i) + '" rx="' + (r - i) + '" ' + extra + '/>'; };
    var o = '<defs>'
      + '<filter id="pksh' + id + '" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="' + (g === 'ph' ? 9 : 13) + '"/></filter>'
      + '<linearGradient id="pklt' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="hi"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" class="lo"/></linearGradient>'
      + '<pattern id="pkdot' + id + '" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="0.62" class="cdot"/><circle cx="4.5" cy="4.5" r="0.62" class="cdot"/></pattern>'
      + '<clipPath id="pkcl' + id + '">' + st(Rl, '') + '</clipPath></defs>';
    o += '<rect class="shd soft" x="6" y="' + (G.drop + 16) + '" width="' + (w - 12) + '" height="' + hh + '" rx="' + r + '" filter="url(#pksh' + id + ')"/>';
    o += '<rect class="shd" x="0" y="' + (G.drop + 3) + '" width="' + w + '" height="' + hh + '" rx="' + r + '" opacity="0.5"/>';
    o += '<rect class="rside" x="0" y="' + G.drop + '" width="' + w + '" height="' + hh + '" rx="' + r + '" stroke-width="2"/>';
    o += st(0, 'class="rail" stroke-width="2"');
    o += st(Rl / 2, 'fill="none" stroke="url(#pklt' + id + ')" stroke-width="' + (Rl - 3) + '"');
    o += st(2.6, 'class="redge" fill="none" stroke-width="1.1"');
    o += st(Rl * 0.42, 'class="stitch" fill="none" stroke-width="' + (g === 'ph' ? 1.3 : 1.6) + '" stroke-dasharray="' + (g === 'ph' ? '5.2 3.6' : '7 4.6') + '" stroke-linecap="round"');
    o += st(Rl - 3.2, 'class="piping" fill="none" stroke-width="' + (g === 'ph' ? 1.5 : 2) + '"');
    [1, 2, 3, 4, 5, 6].forEach(function (n) {
      var p, rot;
      if (n === 1) { p = [G.x + w / 2, G.y + hh - Rl * 0.42]; rot = 0; } else { p = pt(g, n, r - Rl * 0.42); rot = 90 - ANG[g][n]; }
      var pw = g === 'ph' ? 15 : 22, phh = g === 'ph' ? 6.4 : 9;
      o += '<g transform="translate(' + f1(p[0] - G.x) + ' ' + f1(p[1] - G.y) + ') rotate(' + rot + ')"><rect class="pshade" x="' + (-pw / 2) + '" y="' + (-phh / 2 + 1.2) + '" width="' + pw + '" height="' + phh + '" rx="' + (phh / 2) + '"/><rect class="plaque" x="' + (-pw / 2) + '" y="' + (-phh / 2) + '" width="' + pw + '" height="' + phh + '" rx="' + (phh / 2) + '" stroke-width="1"/><path d="M' + (-pw / 2 + 3) + ' ' + (-phh / 2 + 1.8) + 'h' + (pw - 6) + '" stroke="#fff" stroke-opacity="0.55" stroke-width="0.8" stroke-linecap="round"/></g>';
    });
    o += st(Rl, 'class="cloth" stroke-width="1.6"');
    o += st(Rl, 'fill="url(#pkdot' + id + ')"');
    o += '<g clip-path="url(#pkcl' + id + ')"><rect class="in1" x="' + Rl + '" y="' + (Rl + 7) + '" width="' + (w - 2 * Rl) + '" height="' + (hh - 2 * Rl) + '" rx="' + (r - Rl) + '" fill="none" stroke-width="14"/>'
      + '<rect class="in2" x="' + Rl + '" y="' + (Rl + 3) + '" width="' + (w - 2 * Rl) + '" height="' + (hh - 2 * Rl) + '" rx="' + (r - Rl) + '" fill="none" stroke-width="6"/></g>';
    var L = Rl + G.line;
    o += '<rect class="line2" x="' + L + '" y="' + (L + 1) + '" width="' + (w - 2 * L) + '" height="' + (hh - 2 * L) + '" rx="' + (r - L) + '" fill="none" stroke-width="1"/>';
    o += st(L, 'class="line1" fill="none" stroke-width="' + (g === 'ph' ? 1.1 : 1.3) + '"');
    var crest = function (cx, cy, k) {
      return '<g class="crest" transform="translate(' + cx + ' ' + cy + ') scale(' + k + ')" fill="none" stroke-linecap="round"><circle r="13" stroke-width="1"/><circle r="10.4" stroke-width="0.6" stroke-dasharray="1 1.7"/>'
        + '<path d="M-21 0h5M16 0h5" stroke-width="1"/><path class="cf" d="M-25.5 0l1.6-1.6 1.6 1.6-1.6 1.6zM22.3 0l1.6-1.6 1.6 1.6-1.6 1.6z" stroke="none"/>'
        + '<text class="pk-cd-mark cf" x="-0.6" y="4.6" font-size="12.5" text-anchor="middle" stroke="none">c_</text></g>';
    };
    o += G.tall ? crest(w / 2, 124, 1) : crest(142, hh / 2, 1.25) + crest(w - 142, hh / 2, 1.25);
    return '<svg class="pk-tbl pk-' + g + '" style="left:' + (G.x - Pd) + 'px;top:' + (G.y - Pd) + 'px" width="' + (w + 2 * Pd) + '" height="' + (hh + 2 * Pd + 30) + '" viewBox="' + (-Pd) + ' ' + (-Pd) + ' ' + (w + 2 * Pd) + ' ' + (hh + 2 * Pd + 30) + '" aria-hidden="true">' + o + '</svg>';
  }

  /* ---------- placing. Place 1 is the foot of the table (you, when seated); 2..6 go round clockwise ---------- */
  var SIDE = { 2: ['r', 't'], 3: ['r', 'b'], 4: ['c', 'b'], 5: ['l', 'b'], 6: ['l', 't'] };     /* which corner of the label touches the rail */
  var PLUS = '<svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><path d="M7 1.5v11M1.5 7h11" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  var POT_AT = { ph: [195, 214], dk: [660, 186] }, POT_MID = { ph: [195, 236], dk: [660, 212] };
  /* on a phone the two seats beside you keep their cards and bets clear of your own cards: a little further up the side */
  var INNER = { 2: 207, 6: 333 };
  function pin(g, n, rho) {
    if (g !== 'ph' || !INNER[n]) return pt(g, n, rho);
    var G = GEO.ph, a = INNER[n] * Math.PI / 180;
    return [G.x + G.w / 2 + rho * Math.cos(a), G.y + G.h - R_.ph - rho * Math.sin(a)];
  }
  function tangent(g, n, d) { var a = ANG[g][n] * Math.PI / 180; return [d * Math.sin(a), d * Math.cos(a)]; }
  var PLACE = {
    label: function (g, n) { return n === 1 ? (g === 'ph' ? [195, 512] : [660, 522]) : pt(g, n, R_[g] + (g === 'ph' ? 7 : 10)); },
    hole: function (g, n) { return n === 1 ? (g === 'ph' ? [195, 458] : [660, 452]) : pin(g, n, R_[g] - GEO[g].rail - (g === 'ph' ? 21 : 32)); },
    /* a bet lies between its seat and the middle; the places are set by hand so two neighbours' bets never touch */
    bet: function (g, n, me) {
      if (g === 'ph') return n === 1 ? [195, me ? 378 : 408] : { 2: [108, 352], 3: [108, 184], 4: [195, 134], 5: [282, 184], 6: [282, 352] }[n];
      return n === 1 ? (me ? [520, 392] : [660, 396]) : n === 4 ? [566, 158] : pt(g, n, R_[g] - GEO[g].rail - 96);
    },
    /* cards shown at the end. On a phone the two seats beside you show theirs small, out by the rail, clear of the pot line */
    shown: function (g, n) {
      if (g === 'ph' && n !== 1) return { 2: [90, 358], 3: [104, 156], 4: [195, 138], 5: [286, 156], 6: [300, 358] }[n];
      if (g === 'dk' && n === 4) return [618, 168];                 /* (beside the dealer button's place, not on it) */
      return n === 1 ? (g === 'ph' ? [195, 440] : [660, 430]) : pin(g, n, R_[g] - GEO[g].rail - (g === 'ph' ? 44 : 78));
    },
    dealer: function (g, n) {
      if (n === 1) return g === 'ph' ? [283, 410] : [806, 436];
      if (g === 'ph' && INNER[n]) return n === 2 ? [126, 408] : [264, 408];
      var p = pt(g, n, R_[g] - GEO[g].rail - (g === 'ph' ? 24 : 34)), t = tangent(g, n, g === 'ph' ? 36 : 62);
      return [p[0] + t[0], p[1] + t[1]];
    },
    win: function (g, n, me) { return me ? (g === 'ph' ? [195, 379] : [438, 432]) : PLACE.bet(g, n, false); }
  };

  /* =====================================================================================================================
     STATE
     ===================================================================================================================== */
  var S = {
    cfg: null, poker: null, level: null, rpc: null,
    table: 0, play: false,                 /* the table on screen; play: the lobby's Play key brought us (the server names the table) */
    acct: null,                            /* the wallet address this page plays for (lower case), or null: a visitor */
    player: null, conn: 'connecting', offset: 0, quietUntil: 0,
    conf: null,                            /* the level's settings, from the server's welcome (blinds, buy-in, clock) */
    snap: null,                            /* the table as the server last said it */
    hand: null, turn: null, notice: null, pending: null, end: null, endAt: 0,
    pre: '', raise: null, pick: -1, sitBusy: '', backBusy: false, bustSeen: 0, leaving: false,
    bal: null, hist: [], rec: null, alert: null, fromBlock: 0, lastPoll: 0,
    chainOff: null, chainAt: 0,            /* the chain's clock against this machine's (ms), from the page's own reads of the latest block */
    own: null, ownAt: 0,                   /* my seat as the CHAIN has it (needs no server): { table, seat, stack, leaving, exitAt } */
    lastAct: null, chainOnly: null, answer: ''    /* my last answer at a spot, for sending it on chain when the table does not take it */
  };
  var el = {}, NODES = {}, SHEETS = {};

  var now = function () { return Date.now() + S.offset; };
  /* the chain's own time (ms): the latest block's, as this page read it itself. Never the game server's clock */
  var chainNow = function () { return Date.now() + (S.chainOff == null ? 0 : S.chainOff); };
  function noteChainTime(sec) {
    var off = Number(sec) * 1000 - Date.now();
    if (!isFinite(off)) return;
    /* a block's time is never ahead of the chain's clock: of the readings of the last minute the latest-looking stands */
    if (S.chainOff == null || off > S.chainOff || Date.now() - S.chainAt > 60000) { S.chainOff = off; S.chainAt = Date.now(); }
  }
  function readChainTime() { return S.rpc.chainTime().then(noteChainTime, function () {}); }
  var hhmm = function (ms) { var d = new Date(ms); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); };
  var hms = function (ms) { var x = Math.max(0, Math.ceil(ms / 1000)), hh = Math.floor(x / 3600), mm = Math.floor((x % 3600) / 60); return (hh ? hh + ':' + ('0' + mm).slice(-2) : String(mm)) + ':' + ('0' + (x % 60)).slice(-2); };
  function sitting() { return S.player && S.acct ? S.player.sittings.get(S.table) || null : null; }
  function mySeat() { var s = sitting(); return s ? s.seat : -1; }
  function seatOf(n) { return S.snap && S.snap.seats ? S.snap.seats[n] : null; }
  function mySnap() { var n = mySeat(); return n < 0 ? null : seatOf(n); }
  /* A TOURNAMENT TABLE: its room is one of config.json's poker.tournaments */
  function T() { return !!(S.level && S.level.tourney); }
  function tq() { return S.snap && S.snap.tourney ? S.snap.tourney : null; }      /* the tournament as the table last said it (the strip) */
  function chipUnit() { var q = tq(), u = q ? big(q.chipUnit) : S.unit || 0n; return u > 0n ? u : 1n; }
  function n3(x) { return String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  /* stack units as chips (a chip is the level's chipUnit): whole chips, and a part of a chip never reads as none */
  function chipsWord(units, unit) {
    units = big(units); unit = unit || chipUnit();
    var neg = units < 0n; if (neg) units = -units;
    var c = (units + unit / 2n) / unit; if (c === 0n && units > 0n) c = 1n;
    return (neg ? '−' : '') + n3(c);
  }
  /* an amount ON THE TABLE as words: dollars at a cash table, chips at a tournament's (never dollars there) */
  function money(x) { return T() ? chipsWord(x) : usd(x); }
  function moneyTrim(x) { return T() ? chipsWord(x) : usdTrim(x); }
  function recMoney(rec, x) { return rec && rec.unit ? chipsWord(x, big(rec.unit)) : usd(x); }
  function bb() {
    if (!T()) return S.conf ? big(S.conf.bigBlind) : 1000000n;
    var v = S.hand && S.hand.view, b = v && v.cfg ? big(v.cfg.bigBlind) : S.snap && S.snap.bigBlind ? big(S.snap.bigBlind) : 0n;
    return b > 0n ? b : chipUnit();
  }
  /* THE STAKE RULE (server and dealers): at most one stack over half the dealers' table bond is dealt in a hand; while
     another player is over it too, the bigger stack sits out (the server marks the seat stakeOut and tells it stake_limit) */
  function stakeLimit() { return S.stakeOut && S.stakeOut.limit ? big(S.stakeOut.limit) : S.conf && S.conf.tableBond ? big(S.conf.tableBond) / 2n : 0n; }
  /* A ROOM WITH NO BOND (the dealers' book was made with a table bond of 0: the tournament rooms, the owner 2026-12-11
     "no bonds"): no dealer's bond is shown, and a hand made void pays nobody */
  function noBond() { return !!(S.conf && S.conf.tableBond != null && big(S.conf.tableBond) === 0n); }
  function stakeOut(ms) { return !!ms && (ms.stakeOut === true || !!(S.stakeOut && S.snap && Number(S.snap.handId) === S.stakeOut.handId)); }
  function baseSeat() { var m = mySeat(); return m >= 0 ? m : (S.pick >= 0 ? S.pick : S.base || 0); }
  function placeOf(seat) { return ((seat - baseSeat() + 6) % 6) + 1; }
  function tableTitle() { return T() ? 'Tournament' : PK.tableName(S.level, S.table); }
  function tableWord(n) { return T() ? 'Table ' + n : PK.tableName(S.level, n); }
  function sumOf(a) { return a.reduce(function (x, y) { return x + y; }, 0n); }

  /* ---- history (this browser tab): the hands this page saw end ---- */
  var HKEY = function () { return 'confetti.poker.hands.' + S.poker.chainId + '.' + S.level.contract; };
  function loadHist() { try { S.hist = JSON.parse(sessionStorage.getItem(HKEY()) || '[]') || []; } catch (e) { S.hist = []; } }
  function saveHist() { try { sessionStorage.setItem(HKEY(), JSON.stringify(S.hist.slice(0, 60))); } catch (e) { /* storage blocked */ } }

  /* ---- hand words ---- */
  var VAL = { 14: 'ace', 13: 'king', 12: 'queen', 11: 'jack', 10: 'ten', 9: 'nine', 8: 'eight', 7: 'seven', 6: 'six', 5: 'five', 4: 'four', 3: 'three', 2: 'two' };
  var pl = function (v) { return v === 6 ? 'sixes' : VAL[v] + 's'; };
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function handWords(score) {
    var d = P.handrank.describe(score), r = d.ranks;
    switch (d.category) {
      case 8: return d.royal ? 'Royal flush' : 'Straight flush, ' + VAL[r[0]] + ' high';
      case 7: return 'Four ' + pl(r[0]);
      case 6: return 'Full house, ' + pl(r[0]) + ' over ' + pl(r[1]);
      case 5: return 'Flush, ' + VAL[r[0]] + ' high';
      case 4: return 'Straight, ' + VAL[r[0]] + ' high';
      case 3: return 'Three ' + pl(r[0]);
      case 2: return 'Two pair, ' + pl(r[0]) + ' and ' + pl(r[1]);
      case 1: return 'Pair of ' + pl(r[0]);
      default: return cap(VAL[r[0]]) + ' high';
    }
  }
  /* the five cards that make the best hand of seven: [score, the five] */
  function bestFive(seven) {
    var best = -1, five = null;
    for (var a = 0; a < 7; a++) for (var b = a + 1; b < 7; b++) {
      var f = seven.filter(function (_, i) { return i !== a && i !== b; }), s = P.handrank.rank5Brute(f);
      if (s > best) { best = s; five = f; }
    }
    return [best, five];
  }
  /* THE FULL HAND HISTORY PAGE (poker-history.html) draws its cards with this deck, names its hands with these words and
     opens this Verify sheet: it loads this file too, which hands them over here and, on a page with no table, stops */
  window.ConfettiPokerDeck = {
    cardNode: cardNode, handWords: handWords, bestFive: bestFive,
    /* the Verify sheet for a hand this tab saw (rec: a record of S.hist); on a page with no table, the stake is told */
    verify: function (rec, level, poker) { if (!S.player) { S.level = level; S.poker = poker; S.rpc = S.rpc || chainReader(poker); } openCheck(rec); }
  };
  if (!document.getElementById('pkStage')) return;

  /* =====================================================================================================================
     THE CONNECTION AND THE PLAYER
     ===================================================================================================================== */
  /* S.afterSign: what the sheet says once the wallet has signed (set just before a step that may ask it) */
  function signTyped(typed) { return WALLET.toChain().then(function () { return WALLET.signTyped(typed); }).then(function (g) { var f = S.afterSign; S.afterSign = null; if (f) f(); return g; }); }
  /* a transaction of the player's own, waited for until the chain has it */
  function sendTx(to, data) {
    var who = WALLET.who();
    if (!who || who.account !== S.acct) return Promise.reject(Object.assign(new Error('Connect the wallet you sat down with, then try again.'), { plain: true }));
    return WALLET.toChain().then(function () { return WALLET.send(to, data); }).then(function (hash) {
      if (!/^0x[0-9a-fA-F]{64}$/.test(String(hash))) throw new Error('no transaction');
      return new Promise(function (resolve, reject) {
        var tries = 0;
        (function look() {
          S.rpc.rpc('eth_getTransactionReceipt', [hash]).then(function (rc) {
            if (rc && rc.status === '0x1') return resolve(rc);
            if (rc) return reject(Object.assign(new Error('The chain did not take that. Nothing was paid out or changed.'), { plain: true }));
            if (++tries > 90) return reject(Object.assign(new Error('The chain has not confirmed it yet. Look again in a moment.'), { plain: true }));
            setTimeout(look, 1000);
          }, function () { if (++tries > 90) reject(new Error('rpc')); else setTimeout(look, 1500); });
        })();
      });
    });
  }
  function saveStore() {
    if (!S.player || !S.acct) return;
    STORE.set(S.poker, S.level, S.acct, { sessionKey: S.player.sessionKey, state: S.player.exportState() });
    STORE.last(S.poker, S.level, S.acct);
  }
  /* the chain, read with a time limit and backups (poker.js rpcMulti); the plain reader when an older poker.js is cached */
  function chainReader(poker) {
    return PK.rpcMulti ? PK.rpcMulti([poker.rpc].concat(poker.rpcBackups || [])) : P.rpcCaller(poker.rpc);
  }
  /* A DEAL-IN THIS PAGE DID NOT SIGN (the owner, 2026-12-10: "why did he just kicked twice", "forced to stand up for no
     reason"): the table sits a seat out when its page has not signed within 15 s, and the library says nothing when it
     cannot (no read of the chain in time, or no record of the seat to sign with). The page notes why, says it under
     I'm back, and puts it on the console. */
  function watchDealIn(p, m) {
    var t = Number(m.table), key = m.table + ':' + m.handId;
    if (t !== S.table) return;
    setTimeout(function () {
      if (S.player !== p || (p.signed && p.signed.get && p.signed.get(key))) return;
      var st = p.sittings && p.sittings.get ? p.sittings.get(t) : null, rs = S.rpc && S.rpc.stats;
      var chainBad = (S.chainUnreadAt && Date.now() - S.chainUnreadAt < 25000) || !!(rs && rs.lastFailAt && Date.now() - rs.lastFailAt < 25000);
      S.missWhy = { handId: Number(m.handId), sitId: st ? st.sitId : (mySnap() || {}).sitId, why: !st ? 'link' : chainBad ? 'chain' : 'slow', at: Date.now() };
      console.warn('poker page: hand ' + m.handId + ': this page did not sign its deal-in (' + S.missWhy.why + ')');
      if (S.missWhy.why === 'link') relink();
      render();
    }, 15500);
  }
  function makePlayer(account) {
    var kept = account ? STORE.get(S.poker, S.level, account) : null;
    /* THE PIN: the contract and the chain are this site's own word (config.json), never the game server's */
    var pin = { chainId: S.poker.chainId, contract: S.level.contract };
    if (S.level.operator) pin.operator = S.level.operator;
    if (T()) pin.tourney = true;
    var o = { url: S.level.ws, pin: pin, ethCall: S.rpc.ethCall, ethLogs: S.rpc.ethLogs, chainTime: S.rpc.chainTime, sendTransaction: sendTx, reconnect: true, reconnectMs: 1500, decide: decide, chainLength: 512 };
    /* a tournament seat that missed a deal-in comes back by itself when its page is here: every hand out costs blinds */
    if (T()) o.autoSitIn = true;
    if (account) { o.address = account; o.signTyped = signTyped; if (kept && /^0x[0-9a-f]{64}$/.test(kept.sessionKey || '')) { o.sessionKey = kept.sessionKey; o.state = kept.state; } }
    else o.ownKey = P.newKey();                       /* a visitor: a key that is nobody's, to look on with */
    var p = new P.Player(o), inner = p.onMessage;
    p.onMessage = function (m) { if (m && m.t === 'dealin_request') watchDealIn(p, m); return inner.call(p, m).then(function () { if (S.player === p) onRaw(m); }); };
    /* (the library swallows what a listener throws: a fault of this page's own is said on the console instead) */
    var mine = function (fn) { return function (a) { if (S.player !== p) return; try { fn(a); } catch (e) { console.error('poker page: ' + (e && e.stack || e)); } }; };
    p.on('table', mine(onTable)).on('hand_start', mine(onHandStart)).on('cards', mine(function () { render(); })).on('action', mine(onAction))
      .on('announced', mine(function (a) { S.notice = { seat: mySeat(), index: a.message.index, until: Number(a.message.until) }; checkNotice(p, a.message); render(); }))
      .on('signed', mine(saveStore))                 /* a deal-in was signed: written down before it leaves, so a reload never signs a second */
      .on('replaced', mine(function () { S.conn = 'replaced'; dropPending(); closeAll(); render(); }))
      .on('chain_only', mine(function (c) { S.chainOnly = { index: c.index }; render(); }))
      .on('hand_end', mine(onHandEnd)).on('settled', mine(onSettled)).on('hand_skipped', mine(onSkipped)).on('unseated', mine(onUnseated))
      .on('cashed_out', mine(function (m) { if (Date.now() - (S.cashedShown || 0) > 120000) notice('You left the table', 'You left the table, so your ' + usd(big(m.amount || '0')) + ' went back to your wallet.'); readBalance(); }))
      .on('shown', mine(onShown))                    /* a seat's cards shown after the hand: the library checked them first */
      .on('seated', mine(function () { saveStore(); render(); })).on('reseeded', mine(saveStore))
      .on('close', mine(function () { if (S.conn === 'on') { S.conn = 're'; render(); } }))
      .on('reconnected', mine(function () { afterConnect(p, true); }))
      .on('chain_unread', mine(function (c) { if (Number(c.table) === S.table) S.chainUnreadAt = Date.now(); }))  /* (no read of the chain in time: said under I'm back) */
      .on('violation', mine(onViolation)).on('false_card', mine(function (f) { S.alert = { card: true, proof: f.proof }; openAlert(); }))
      /* the dealers deal: pieces still coming (a quiet spinner), a false piece (Report), a hand made void (paid from a bond) */
      .on('dealing', mine(function (d) { if (Number(d.table) !== S.table) return; S.dealing = { handId: Number(d.handId), what: d.what, got: Number(d.got), of: Number(d.of) }; render(); }))
      .on('false_piece', mine(function (f) { if (S.rec && S.rec.handId === f.handId) S.rec.falsePieces = (S.rec.falsePieces || []).concat([f]); S.alert = { piece: f }; openAlert(); }))
      .on('stalled', mine(function (m) { if (Number(m.table) === S.table) { S.stalled = { handId: Number(m.handId), what: m.what }; render(); } }))
      .on('stake_limit', mine(function (m) { if (Number(m.table) === S.table) { S.stakeOut = { handId: Number(m.handId), at: Date.now(), limit: m.limit }; render(); } }))
      /* the missed-blind rule (server): a seat that sat out or is new waits to come in as the big blind; told once a sitting */
      .on('blind_wait', mine(function (m) { if (Number(m.table) !== S.table || S.blindWaitTold === S.table) return; S.blindWaitTold = S.table; notice('You come in as the big blind', 'You sat out or are new at this table, so you are dealt again from the hand in which you post the big blind. Until then you sit the hands out; your chips stay yours.'); render(); }))
      .on('unseated', mine(function () { S.blindWaitTold = null; }))
      .on('void', mine(function (m) { if (Number(m.table) !== S.table) return; S.hand = null; S.turn = null; S.end = null; S.dealing = null; dropPending(); notice('This hand did not finish', 'A dealer did not give its part of a card in time. Every chip went back where it was before the hand' + (noBond() ? '.' : ', and the players still in were paid from that dealer\u2019s bond at this table.')); readBalance(); render(); }))
      .on('moved', mine(onMoved))                    /* a tournament of several tables: the contract moved this seat to another of them */
      .on('error', mine(function () { /* an answer nobody waited for: nothing to show */ }));
    return p;
  }
  /* (re)start for an account (null: a visitor). The old connection is closed; the table on screen stays */
  function useAccount(account) {
    if (S.player) { var old = S.player; S.player = null; old.close(); }
    S.acct = account || null;
    S.hand = null; S.turn = null; S.notice = null; S.end = null; S.snap = null; S.bal = null; S.topupPending = null; dropPending();
    S.conn = 'connecting'; render();
    var p = S.player = makePlayer(S.acct);
    if (S.acct && !STORE.get(S.poker, S.level, S.acct)) saveStore();
    return connect(p);
  }
  function connect(p) {
    return p.connect().then(function () { return afterConnect(p, false); }, function (e) {
      if (S.player !== p) return;
      /* a server that is not the one this site names: nothing was read for it, nothing signed, and it is not tried again */
      if (e && e.code === 'wrong_server') { S.conn = 'bad'; S.player = null; render(); return; }
      try { if (p.ws) p.ws.close(); } catch (err) { /* closed */ }
      S.conn = 'down'; render(); if (Date.now() - S.ownAt > 10000) readOwn();
      return new Promise(function (r) { setTimeout(r, 3000); }).then(function () { if (S.player === p) return connect(p); });
    });
  }
  function afterConnect(p, again) {
    if (S.player !== p) return;
    /* (the library has already refused a server that names another contract or chain than the pin; and what it calls
       its settings are the chain's own figures for the blinds, the buy-in and the money token) */
    if (String(p.domain.contract).toLowerCase() !== S.level.contract || Number(p.domain.chainId) !== S.poker.chainId) {
      S.conn = 'bad'; S.player = null; p.close(); render(); return;
    }
    S.conf = p.config; S.quietUntil = Date.now() + 1500; readChainTime();
    var t0 = Date.now();
    p.request({ t: 'ping' }).then(function (m) { if (S.player === p && m.now) S.offset = Math.round(m.now - (t0 + Date.now()) / 2); }, function () {});
    /* a seat this account already holds at this level is the table to show */
    var held = S.acct ? (T() && S.table && p.sittings.has(S.table) ? S.table : Array.from(p.sittings.keys())[0]) : undefined;
    var pickTable = held !== undefined ? Promise.resolve(held) : S.table ? Promise.resolve(S.table) : T() ? tourneyTable() : PK.getJson(S.level.http + '/lobby').then(function (l) {
      /* a table to look at while the sheet is open: the fullest with a seat (where a seat is given is the server's choice, made when you sit) */
      var open = (l.tables || []).filter(function (t) { return !t.closed; }).sort(function (a, b) { return (b.free > 0) - (a.free > 0) || b.seated - a.seated || a.table - b.table; });
      return (open[0] && open[0].table) || 1;
    }, function () { return 1; });
    return pickTable.then(function (t) {
      if (S.player !== p) return;
      if (Number(t) || !T()) setTable(Number(t));       /* (a tournament level nobody has entered yet has no table to show) */
      S.conn = 'on';
      var enter = S.privCode && S.table ? p.request({ t: 'private_join', table: S.table, code: S.privCode }).then(function (r) { S.priv = { table: S.table, locked: !!r.locked, host: r.host }; S.privBad = ''; }, function (e) { S.privBad = (e && e.code) || 'bad_code'; }) : Promise.resolve();
      enter.then(function () {
        if (S.player !== p) return;
        if (S.privBad) { notice('This invite link does not open a table now', S.privBad === 'locked' ? 'The host closed this game to new players.' : 'The game may have ended, or the host made a new link. Ask for a new one.'); render(); return; }
        chatJoin();
        if (S.table && !p.sittings.has(S.table)) (S.privCode ? p.request({ t: 'watch', table: S.table, code: S.privCode }) : p.watch(S.table)).catch(function (e) { if (e && e.code === 'private') { notice('An invite-only table', 'Only people with its link can watch or sit here.'); } else S.conn = 'down'; render(); });
        /* THE LANDING OF AN INVITE LINK: the sheet to sit at this private table, with the words on what private means */
        if (S.priv && !p.sittings.has(S.table) && !SHEETS.opened) { SHEETS.opened = true; setTimeout(openSit, 350); }
        /* a seat at a private table (a reload): what the Invite key needs */
        if (!S.priv && S.acct && p.sittings.has(S.table)) p.request({ t: 'private_info', table: S.table }).then(function (r) { S.priv = { table: S.table, locked: !!r.locked, host: r.host }; S.privCode = r.code; render(); }, function () {});
      });
      readBalance(); render(); findOrphan(p); readOwn();
      if (autocashHere() && p.sittings.has(S.table)) p.request({ t: 'held_leave', table: S.table }).then(function (r) { S.autoOn = !!r.held; render(); }, function () {});
      if (!again && S.play && !sitting() && !SHEETS.opened) { SHEETS.opened = true; setTimeout(openSit, 350); }
      /* from the lobby's Take a seat key: the sheet of that level */
      if (!again && T() && S.enterLevel && !p.sittings.size && !SHEETS.opened) { SHEETS.opened = true; setTimeout(function () { if (S.player === p) openEnter(S.enterLevel); }, 350); }
    });
  }
  /* a seat this wallet holds that this browser has no key for (it sat down in another browser, or its storage was
     cleared): it cannot be played from here, and its chips can always be taken back with the wallet's own signature */
  function findOrphan(p) {
    S.orphan = null;
    if (!S.acct) return;
    PK.getJson(S.level.http + '/player/' + S.acct).then(function (info) {
      if (S.player !== p) return;
      var o = (info.seats || []).filter(function (s) { return !s.leaving && String(s.key).toLowerCase() !== p.sessionAddress && !p.sittings.has(s.table); })[0];
      S.orphan = o ? { table: o.table, stack: big(o.stack) } : null;
      if (o && o.table !== S.table) { p.request({ t: 'unwatch', table: S.table }).catch(function () {}); setTable(o.table); p.watch(o.table).catch(function () {}); }
      render();
    }, function () {});
  }
  /* MY SEAT AS THE CHAIN HAS IT, read by this page itself: it needs no game server. Which table: the one on screen,
     else the tables of this level, looked through (a few). */
  function readOwn() {
    var p = S.player, a = S.acct;
    if (T()) { S.own = null; return Promise.resolve(null); }      /* (a tournament seat is not left with its stack: nothing to read) */
    if (!p || !a) { S.own = null; return Promise.resolve(null); }
    S.ownAt = Date.now();
    var take = function (table, info) {
      if (S.player !== p || S.acct !== a) return null;
      noteChainTime(info.chainNow);
      S.own = { table: table, seat: info.seat, stack: info.stack, leaving: info.leaving, exitAt: info.exitAt, exitDelay: info.exitDelay, key: info.key };
      /* a seat this wallet holds under ANOTHER key (it sat down in another browser, or before this browser's session key
         changed): the server takes nothing from this page for it (wrong_key), so it is not shown as playable here; it is
         the orphan line, whose chips are taken back with the wallet's own signature (the owner's recording, 12-06: "I'm
         back" did nothing for a seat sat down earlier under an older key) */
      if (info.key && String(info.key).toLowerCase() !== String(p.sessionAddress).toLowerCase() && p.sittings.has(table) && !info.leaving) {
        p.sittings.delete(table); findOrphan(p);
      }
      if (!S.table) setTable(table);
      render();
      return S.own;
    };
    /* (no seat any more after a leave sent by the wallet: it was paid out, by the table or by exit) */
    var gone = function () {
      if (S.player !== p || S.acct !== a) return null;
      S.own = null;
      if (S.walletLeft) { S.walletLeft = false; closeAll(); readBalance().then(leftSheet); }
      render();
      return null;
    };
    var known = S.table || (S.own && S.own.table) || Array.from(p.sittings.keys())[0] || 0;
    var first = known ? p.exitInfo(known).then(function (i) { noteChainTime(i.chainNow); return i.seated ? take(known, i) : null; }) : Promise.resolve(null);
    return first.then(function (found) {
      if (found) return found;
      if (S.conn === 'on' || S.walletLeft) return gone();
      /* the table is not answering and the seat is not at the table on screen: look through the level's tables */
      return p.read.status().then(function (st) {
        var n = Math.min(Number(st.lastTable) || 0, 24), t = 1;
        return (function next() {
          if (t > n) return gone();
          var table = t++;
          return table === known ? next() : p.exitInfo(table).then(function (i) { return i.seated ? take(table, i) : next(); });
        })();
      });
    }).catch(function () { return null; });
  }
  /* a notice against my seat: its end is the chain's own (the announcement's block time plus the notice), read here */
  function checkNotice(p, m) {
    var hand = S.hand;
    if (!hand || hand.me < 0) return;
    readChainTime();
    p.read.clockOf(S.table, Number(hand.view.handId), m.index, m.prev).then(function (c) {
      if (S.player !== p || !S.notice || S.notice.index !== m.index || !c.at) return;
      S.notice.until = c.at + (p.noticeSeconds || 30); S.notice.chain = true; render();
    }, function () {});
  }
  function setTable(t) {
    if (S.table !== t) { S.table = t; S.snap = null; S.hand = null; S.turn = null; S.end = null; }
    /* (a private table keeps its code in the address: a reload enters it again) */
    var k = S.priv && S.priv.table === t && S.privCode ? '&k=' + S.privCode : '';
    try { history.replaceState(history.state, '', 'poker-table.html?s=' + encodeURIComponent(S.level.id) + '&t=' + t + k); } catch (e) { /* the address stays */ }
    paintName();
  }
  function paintName() {
    el.name.textContent = '';
    if (T()) {
      var q = tq(), pw = q && big(q.price) > 0n ? usdTrim(q.price) : '';
      add(el.name, pw ? ['Tournament ', h('i', null, '· ' + pw)] : 'Tournament');
      document.title = 'confetti_ — tournament' + (pw ? ' · ' + pw : '');
      return;
    }
    if (!S.table || !S.conf) return;
    add(el.name, [tableTitle() + ' ', h('i', null, '· ' + PK.stakes(S.conf.smallBlind, S.conf.bigBlind))]);
    document.title = 'confetti_ — ' + tableTitle() + ' · ' + PK.stakes(S.conf.smallBlind, S.conf.bigBlind);
  }
  /* the USDC this wallet already lets the table take (a spending cap it signed before): a buy-in or a top-up within it
     needs no new signature. Read from the chain by the page itself; on any doubt 0, and the wallet is asked as before */
  function allowanceOf(a) {
    if (!S.rpc || !S.conf || !S.conf.usdc || !S.level || !a) return Promise.resolve(0n);
    var pad = function (x) { return '000000000000000000000000' + String(x).slice(2).toLowerCase(); };
    return S.rpc.ethCall(S.conf.usdc, '0xdd62ed3e' + pad(a) + pad(S.level.contract)).then(function (r) { return /^0x[0-9a-fA-F]{64}$/.test(String(r)) ? BigInt(r) : 0n; }, function () { return 0n; });
  }
  /* a buy-in that needs a spending cap asks for this many table maximums at once (the owner, 2026-12-09: "is there a way
     to get rid of the spending cap request"): the next buy-ins and top-ups here skip that signature until it is used up */
  var CAP_BUYINS = 10n;
  function readBalance() {
    if (!S.acct || !S.conf) return Promise.resolve();
    var a = S.acct;
    return PK.usdcOf(PK.rpcMulti && S.rpc ? S.rpc : S.poker.rpc, S.conf.usdc, a).then(function (v) { if (S.acct === a) { S.bal = v; if (SHEETS.repaint) SHEETS.repaint(); } }, function () {});
  }

  /* ---- chat: the table's room and the room for everyone (poker-chat.js draws it; every word is drawn as text) ---- */
  var CHAT = null;
  function chatServer() { return !!(S.poker && S.poker.chat !== false && S.player && S.player.config && S.player.config.chat === true && window.ConfettiChat); }
  function chatRoom(r) { return r === 'all' ? 'all' : r === 'table:' + S.table ? 'table' : null; }
  function chatWords(e) {
    var c = e && e.code;
    return c === 'too_many' ? cap(String(e.message || 'a short pause, then try again')) + '.' : c === 'repeat' ? 'You just said that.' : c === 'in_hand' ? 'Table chat opens again when this hand is over.'
      : c === 'muted' ? 'This wallet cannot write here.' : c === 'chat_off' ? 'Chat is off.' : c === 'not_logged_in' ? 'Connect your wallet to write.' : 'Not sent. Try again.';
  }
  function chatSetup() {
    if (CHAT || !window.ConfettiChat || !document.getElementById('pkChatKey')) return;
    CHAT = window.ConfettiChat.panel({ key: document.getElementById('pkChatKey'), rooms: [{ id: 'table', name: 'Table' }, { id: 'all', name: 'Everyone' }], short: nameOf, addr: short,
      me: function () { return S.acct && S.player && S.player.loggedIn ? S.acct : ''; },
      /* a seat dealt into the hand in play writes to the table only when the hand is over (its cards could be told);
         what it typed stays in the box until then. Everyone's room is never held */
      canWrite: function (room) {
        if (!S.acct || !S.player || !S.player.loggedIn) return 'Connect your wallet to write. Anyone can read.';
        if (room === 'table' && S.hand && S.hand.me >= 0 && !S.end) return 'You are in this hand: table chat opens again when it is over. Everyone is open.';
        return '';
      },
      send: function (room, text) { return S.player.request({ t: 'chat', room: room === 'all' ? 'all' : 'table:' + S.table, text: text }).then(null, function (e) { throw Object.assign(e || {}, { plain: chatWords(e) }); }); },
      onOff: function () { render(); } });
  }
  function chatJoin() {
    chatSetup();
    if (!CHAT) return;
    if (!chatServer() || !S.table) { CHAT.setServer(false); return; }
    var p = S.player, t = S.table;
    p.request({ t: 'chat_join', rooms: ['all', 'table:' + t] }).then(function (r) {
      if (S.player !== p || S.table !== t) return;
      var b = {}; Object.keys(r.backlog || {}).forEach(function (k) { var q = chatRoom(k); if (q) b[q] = r.backlog[k]; });
      if (NAMES) Object.keys(b).forEach(function (k) { NAMES.want(b[k].map(function (x) { return x.from; })); });
      CHAT.backlog(b); CHAT.setServer(true);
    }, function () { CHAT.setServer(false); });
  }
  function onChat(m) {
    if (!CHAT) return;
    if (m.t === 'chat_state') { if (m.on && S.player && S.player.config) { S.player.config.chat = true; chatJoin(); } else CHAT.setServer(false); return; }
    var q = chatRoom(m.room);
    if (NAMES) NAMES.want([m.from]);
    if (q) CHAT.receive({ id: m.id, room: q, from: m.from, seat: m.seat, text: m.text, at: m.at });
  }
  /* on a phone, while I am dealt in a hand, the panel ends above the board: the cards and the keys stay in sight */
  function chatFit() {
    if (!CHAT) return;
    CHAT.refresh();
    var box = CHAT.node, lim = '';
    if (CHAT.isOpen && window.innerWidth < 900 && S.hand && S.hand.me >= 0 && !S.end && el.stage) {
      var r = el.stage.getBoundingClientRect(), top = r.top + 222 * (r.width / 390), at = box.getBoundingClientRect().top || 60;
      lim = Math.max(140, Math.round(top - at - 6)) + 'px';
    }
    if (box._lim !== lim) { box.style.maxHeight = lim; box._lim = lim; }
  }

  /* ---- what the server says ---- */
  function onRaw(m) {
    if (m.t === 'chat' || m.t === 'chat_state') { onChat(m); return; }
    if (T() && onRawT(m)) return;
    if (m.t !== 'queued' && m.table !== undefined && Number(m.table) !== S.table) return;
    if (m.t === 'turn') { S.turn = { seat: m.seat, index: Number(m.index), handId: Number(m.handId), actUntil: m.actUntil, until: m.until, bankMs: m.bankMs }; S.notice = null; render(); }
    else if (m.t === 'queued') { if (S.onQueued) S.onQueued(); }
    else if (m.t === 'timeout_announced') { S.notice = { seat: m.seat, index: Number(m.index), until: Number(m.until) }; render(); }
  }
  function onTable(m) {
    if (m.table !== S.table) return;
    S.snap = m;
    if (T()) onTableT(m);
    if (NAMES) NAMES.want(m.seats.map(function (s) { return s.player; }));
    /* a visitor looks from an open seat's side, so the "+" at the foot of the table is a seat that is free */
    if (mySeat() < 0 && S.pick < 0) { var free = m.seats.filter(function (s) { return s.free && !s.reserved; }); S.base = free.length ? free[0].seat : 0; }
    if (!m.hand && S.end && Date.now() - S.endAt > 6000) S.end = null;
    render();
  }
  function onHandStart(hand) {
    if (hand.table !== S.table) return;
    S.hand = hand; S.end = null; S.turn = null; S.notice = null; S.pre = ''; S.raise = null; S.lastAct = null; S.chainOnly = null; S.answer = ''; dropPending();
    if (Number(hand.me) >= 0) S.missWhy = null;              /* dealt in again: the reason for the last sit-out is old news */
    S.shows = {}; S.canShow = null; S.showBusy = false;      /* the cards shown after the hand before go with this deal */
    var v = hand.view;
    S.rec = { table: S.table, handId: Number(v.handId), commit: v.commit, sb: String(v.cfg.smallBlind), bb: String(v.cfg.bigBlind), rakeBps: String(v.cfg.rakeBps), rakeCap: String(v.cfg.rakeCap),
      seats: v.seats.map(function (s) { return { seat: s.seat, stack: String(s.stack), player: s.player || (seatOf(s.seat) || {}).player || '' }; }), button: v.button, me: hand.me,
      deckKey: hand.p2 ? hand.p2.info.deckKey : '', dealers: hand.p2 ? hand.p2.dealers.slice() : [] };
    if (T()) { S.rec.rules = 'T'; S.rec.unit = String(chipUnit()); }      /* (a tournament's hand: its rules, and what a chip is, for the history and the check) */
    S.dealing = null; S.stalled = null;
    S.rpc.rpc('eth_blockNumber', []).then(function (b) { S.fromBlock = Math.max(0, parseInt(b, 16) - 2); }, function () {});
    render();
  }
  function onAction(a) {
    if (a.hand !== S.hand) return;
    S.turn = null; S.notice = null; S.lastAct = null; S.chainOnly = null; S.answer = '';
    if (S.pending && S.hand.view.index !== S.pending.ctx.index) dropPending();
    render();
  }
  /* the hand is over: who gets what, by the rules, from what this page was shown */
  function onHandEnd(m) {
    var hand = S.hand;
    if (!hand || Number(m.handId) !== Number(hand.view.handId)) return;
    S.turn = null; S.notice = null; dropPending(); S.raise = null;
    var v = hand.view, n = v.seats.length, st = v.state, end = { handId: Number(v.handId), showdown: !!m.showdown, got: [], pots: null, names: {}, fives: {}, lines: [] };
    var board = hand.book.board(), res = null;
    try {
      /* the rules need a whole deal; the cards nobody showed do not count, so any spare cards stand in for them */
      var used = {}, cards = [], i, c = 0;
      for (i = 0; i < n; i++) hand.book.hole(i).forEach(function (x) { if (x !== undefined) used[x] = 1; });
      board.forEach(function (x) { used[x] = 1; });
      var spare = function () { while (used[c]) c++; used[c] = 1; return c; };
      for (i = 0; i < n; i++) hand.book.hole(i).forEach(function (x) { cards.push(x === undefined ? spare() : x); });
      for (i = 0; i < 5; i++) cards.push(board[i] === undefined ? spare() : board[i]);
      var live = v.seats.filter(function (_, k) { return (st.folded & (1 << k)) === 0; }).length;
      var known = live < 2 || (board.length === 5 && v.seats.every(function (_, k) { return (st.folded & (1 << k)) !== 0 || hand.book.hole(k).indexOf(undefined) < 0; }));
      if (known) res = v.result(cards);
    } catch (e) { res = null; }
    for (var k = 0; k < n; k++) end.got.push(res ? res.stacksAfter[k] - st.stack[k] : big(m.stacksAfter[k]) - st.stack[k]);
    end.stacks = res ? res.stacksAfter : m.stacksAfter.map(big);
    if (res && res.showdown) {
      v.seats.forEach(function (_, k) {
        if ((st.folded & (1 << k)) !== 0) return;
        var bf = bestFive(hand.book.hole(k).concat(board)); end.names[k] = handWords(bf[0]); end.fives[k] = bf[1];
      });
      /* the pots, those with the same winners counted as one */
      end.pots = [];
      res.pots.forEach(function (p) {
        var w = []; for (var q = 0; q < n; q++) if (p.winners & (1 << q)) w.push(q);
        var same = end.pots.filter(function (x) { return x.winners.join() === w.join(); })[0];
        if (same) same.amount += p.amount; else end.pots.push({ amount: p.amount, winners: w });
      });
    }
    end.winners = []; for (var w = 0; w < n; w++) if (end.got[w] > 0n && (!res || !res.pots.length || res.pots.some(function (p) { return p.winners & (1 << w); }) || !res.showdown)) end.winners.push(w);
    end.pot = res ? res.pot : big(m.pot); end.delta = hand.me >= 0 ? (res ? res.deltas[hand.me] : big(m.deltas[hand.me])) : null;
    end.wonShowdown = !!(res && res.showdown && hand.me >= 0 && res.pots.some(function (p) { return p.winners & (1 << hand.me); }));
    S.end = end; S.endAt = Date.now();
    if (S.rec && S.rec.handId === end.handId) {
      var rec = S.rec, book = {}; hand.book.known.forEach(function (card, place) { book[place] = card; });
      rec.known = book; rec.board = board.slice(); rec.hole = hand.me >= 0 ? hand.book.hole(hand.me) : []; rec.pot = String(end.pot); rec.delta = end.delta == null ? null : String(end.delta);
      rec.showdown = end.showdown; rec.wonShowdown = end.wonShowdown; rec.at = Date.now();
      rec.shown = []; v.seats.forEach(function (s, q) { if (q !== hand.me && end.names[q]) rec.shown.push({ who: who(rec.seats[q].player), cards: hand.book.hole(q), name: end.names[q] }); });
      rec.mine = hand.me >= 0 && end.names[hand.me] ? end.names[hand.me] : '';
      rec.won = hand.me >= 0 ? String(end.got[hand.me]) : '0';
      /* every action and every stack after the hand: the hand told in full in the history (poker-hands.js) */
      rec.actions = v.actions.map(function (a) { return { seat: Number(a.seat), kind: Number(a.kind), amount: String(a.amount) }; }); rec.after = end.stacks.map(String);
    }
    /* a win for this seat: the win's confetti (confetti-fx.js), sized by the pot over what I put in; an all-in hand won is the full show */
    if (hand.me >= 0 && end.delta > 0n && window.ConfettiFX) window.ConfettiFX.win({ net: Number(end.delta), stake: Number(st.committed[hand.me] || 0n), big: !!st.allIn, at: document.querySelector('.pk-mine'), id: S.table + ':' + end.handId });
    render();
  }
  function onSettled(r) {
    if (r.table !== S.table) return;
    var rec = S.rec;
    if (rec && rec.handId === r.handId && rec.known) {
      rec.tx = r.tx; rec.ok = !!r.ok; rec.cardsOk = !!(r.checked && r.ok);
      S.hist.unshift(rec); S.hist = S.hist.slice(0, 60); saveHist(); S.rec = null;
    }
    if (S.end && S.end.handId === r.handId) S.end.settled = true;
    /* my cards were not turned over (I folded, or nobody called): I may show them until the next deal */
    if (r.canShow && S.player && S.player.canShowCards && S.player.canShowCards(S.table)) S.canShow = { handId: r.handId };
    saveStore(); readBalance(); render();
  }
  /* SHOWN AFTER THE HAND: drawn face up at that seat with a small "shown" until the next deal, and kept in the history */
  /* ---- auto cash-out: the held leave (server: hold_leave), the goodbye (bye) ---- */
  function autocashHere() { return !!(!T() && S.poker && S.poker.autocash !== false && S.conf && S.conf.autocash === true && S.player && S.player.holdLeave); }
  function holdLeave(p, table) {
    return p.holdLeave(table).then(function () { S.autoOn = true; render(); }, function () { S.autoOn = false; render(); }); /* (declined: the seat plays on as ever) */
  }
  window.addEventListener('pagehide', function () { if (S.player && S.player.bye && sitting()) S.player.bye(S.table); });
  function onShown(s) {
    if (s.table !== S.table) return;
    S.shows = S.shows || {};
    S.shows[s.seat] = { handId: s.handId, cards: s.cards.slice(), mine: !!s.mine };
    if (s.mine) S.canShow = null;
    var rec = S.hist.filter(function (x) { return x.handId === s.handId && x.table === s.table; })[0] || (S.rec && S.rec.handId === s.handId ? S.rec : null);
    if (rec) {
      var who = s.mine ? 'You' : nameOf(((rec.seats || []).filter(function (x) { return x.seat === s.seat; })[0] || {}).player || seatName(s.seat));
      rec.vol = (rec.vol || []).filter(function (x) { return x.seat !== s.seat; }).concat([{ seat: s.seat, who: who, cards: s.cards.slice(), mine: !!s.mine }]);
      saveHist();
    }
    render();
  }
  function showCards() {
    if (!S.player || S.showBusy) return;
    S.showBusy = true; paintAct();
    S.player.showCards(S.table).then(function () { S.showBusy = false; S.canShow = null; render(); }, function (e) {
      S.showBusy = false;
      if (e && e.code !== 'closed') S.canShow = null;     /* the next hand is dealt, or the table refused it: the key goes */
      render();
    });
  }
  function onSkipped(m) { if (m.table === S.table && S.hand && Number(S.hand.view.handId) === Number(m.handId)) { S.hand = null; S.turn = null; S.end = null; dropPending(); render(); } }
  function onUnseated(m) {
    if (m.table !== S.table) return;
    if (T()) { onUnseatedT(); return; }
    /* the stack the table last showed for this seat: chips there and no leave of mine = the table cashed me out */
    var had = S.mineStack != null ? big(S.mineStack) : 0n; S.mineStack = null; S.mineSeen = null;
    saveStore(); S.hand = S.hand && S.hand.me >= 0 ? null : S.hand; dropPending();
    readBalance().then(function () { if (S.leaving) leftSheet(); else if (had >= bb()) cashedSheet(had); else outSheet(); });
    render();
  }
  function cashedSheet(had) {
    S.cashedShown = Date.now();
    var sh = sheetOf('leave', 'The table cashed you out');
    add(sh.body, [h('p', 'pk-sub', 'Your seat lost its connection to this page, so the table paid your ' + usd(had) + ' back to your wallet.'), rows([['Your wallet', S.bal == null ? '$—' : usd(S.bal)]])]);
    add(sh.foot, [btn('sm-btn is-primary', 'Sit down again', function () { if (this.disabled) return; this.disabled = true; sh.close(); setTimeout(openSit, 200); }), PK.link('sm-btn is-ghost', 'Back to the lobby', 'poker.html')]);
    sh.open();
  }
  function onViolation(vv) {
    /* A DEAL-IN ASKED FOR A HAND THE TABLE HAS ALREADY LEFT BEHIND (the chain's pending hand is past it): this page read
       the chain too late (its connection was down) and the table skipped the hand meanwhile. Nothing was signed and
       nothing is wrong at the table, so no alarm and no Cash out key (the owner, 2026-12-10: "forced to stand up for no
       reason"): the reason is said under I'm back. A hand the chain does not show yet still raises the alarm. */
    var mm = vv && vv.what === 'dealin_request' && /pending hand is (\d+), the server asked for (\d+)/.exec(String(vv.detail || ''));
    if (mm && Number(mm[1]) > Number(mm[2])) {
      if (!S.missWhy || S.missWhy.handId !== Number(mm[2])) S.missWhy = { handId: Number(mm[2]), sitId: (mySnap() || {}).sitId, why: 'chain', at: Date.now() };
      console.warn('poker page: hand ' + mm[2] + ' was skipped before this page could read the chain (' + vv.detail + ')');
      render();
      return;
    }
    S.alert = { text: vv.what, detail: vv.detail }; openAlert();
  }

  /* ---- my turn ---- */
  function dropPending() { if (S.pending) { var p = S.pending; S.pending = null; p.resolve(null); } }
  function decide(ctx) {
    if (ctx.table !== S.table) return Promise.resolve(null);
    var has = function (k) { return ctx.legal.some(function (l) { return l.kind === k; }); };
    if (S.leaving) return Promise.resolve({ kind: has(R.CHECK) ? R.CHECK : R.FOLD });      /* on the way out: nothing more is put in */
    if (S.pre === 'checkfold') { S.pre = ''; return Promise.resolve({ kind: has(R.CHECK) ? R.CHECK : R.FOLD }); }
    if (S.pre === 'callany') { S.pre = ''; return Promise.resolve(has(R.CHECK) ? { kind: R.CHECK } : ctx.stack <= ctx.toCall ? { kind: R.ALLIN } : { kind: R.CALL }); }
    dropPending();
    return new Promise(function (resolve) { S.pending = { ctx: ctx, resolve: resolve }; S.raise = null; render(); });
  }
  function act(kind, amount) {
    var p = S.pending; if (!p) return;
    S.pending = null; S.raise = null;
    /* what was answered at this spot, kept: when the table does not take it during a notice it can be sent on chain */
    S.lastAct = { index: p.ctx.index, kind: kind, amount: amount || 0n, at: Date.now() }; S.answer = '';
    p.resolve({ kind: kind, amount: amount || 0n });
    render();
  }

  /* =====================================================================================================================
     DRAWING THE STAGE
     ===================================================================================================================== */
  function item(list, k, cls, ph, dk, hv, o) {
    o = o || {};
    o.k = k; o.p = ph; o.d = dk; o.hh = hv[0];
    o.cls = cls + ' pk-at' + (hv[0] === 'r' ? ' pk-hr' : '') + (hv[0] === 'c' ? ' pk-tc' : '') + (hv[1] === 'b' ? ' pk-tb' : '') + (hv[1] === 'm' ? ' pk-tm' : '');
    list.push(o);
    return o;
  }
  function posVars(it) {
    var one = function (g, q) { return it.hh === 'r' ? GEO[g].W - q[0] : q[0]; };
    return '--x:' + f1(one('ph', it.p)) + 'px;--y:' + f1(it.p[1]) + 'px;--X:' + f1(one('dk', it.d)) + 'px;--Y:' + f1(it.d[1]) + 'px;' + (it.vars || '');
  }
  function wide() { return window.innerWidth >= 900; }
  function syncCards(n, it, quiet) {
    var cards = it.cards, fresh = 0;
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i], key = c.c + '|' + (c.ph || '') + (c.dk || '') + (c.t || 0), ch = n.children[i];
      if (!ch || ch._k !== key) {
        var nu = cardNode(c.c, c); nu._k = key;
        if (!quiet && !(ch && ch._c === c.c)) {
          nu._in = true; nu.style.setProperty('--d', ((it.delay || 0) + fresh++ * 70) + 'ms');
          if (it.from) {
            /* where the card comes from, turned into the frame of a hand that lies at an angle */
            var g = wide() ? 1 : 0, fx = it.from[g][0], fy = it.from[g][1], ra = -(it.rot ? it.rot[g] : 0) * Math.PI / 180;
            nu.style.setProperty('--fx', f1(fx * Math.cos(ra) - fy * Math.sin(ra)) + 'px'); nu.style.setProperty('--fy', f1(fx * Math.sin(ra) + fy * Math.cos(ra)) + 'px');
          }
          (function (x) { setTimeout(function () { x._in = false; x.classList.remove('is-in'); }, 700 + (it.delay || 0)); })(nu);
        }
        nu._c = c.c;
        if (ch) n.replaceChild(nu, ch); else n.appendChild(nu);
        ch = nu;
      }
      var cls = 'pk-cd' + (c.c < 0 ? ' pk-back' : '') + (c.cls ? ' ' + c.cls : '') + (ch._in ? ' is-in' : '');
      if (ch.className !== cls) ch.className = cls;
    }
    while (n.children.length > cards.length) n.removeChild(n.lastChild);
  }
  function sync(list) {
    var seen = {}, quiet = Date.now() < S.quietUntil || reduced();
    list.forEach(function (it) {
      seen[it.k] = 1;
      var n = NODES[it.k], tag = it.tag || 'div';
      if (!n || n._tag !== tag) {
        if (n) n.remove();
        n = document.createElement(tag); n._tag = tag; NODES[it.k] = n;
        if (tag === 'button') { n.type = 'button'; n.addEventListener('click', function () { if (n._on) n._on(); }); }
        if (it.enter && !quiet) { n._in = true; setTimeout(function () { n._in = false; n.classList.remove('is-in'); }, 900); }
        el.stage.appendChild(n);
      }
      n._on = it.on || null;
      var cls = it.cls + (n._in ? ' is-in' : '');
      if (n.className !== cls) n.className = cls;
      var css = posVars(it);
      if (n._css !== css) { n.style.cssText = css; n._css = css; }
      if (it.cards) syncCards(n, it, quiet);
      else if (it.kids) { if (n._h !== it.sig) { n.textContent = ''; add(n, it.kids()); n._h = it.sig; } }     /* (anything that came from outside is text, never markup) */
      else if (n._h !== it.html) { n.innerHTML = it.html || ''; n._h = it.html; }
      if (it.label !== n._label) { if (it.label) n.setAttribute('aria-label', it.label); else n.removeAttribute('aria-label'); n._label = it.label; }
      if (tag === 'button') n.disabled = !it.on;
    });
    Object.keys(NODES).forEach(function (k) {
      if (seen[k]) return;
      var n = NODES[k]; delete NODES[k];
      if (k.slice(0, 3) === 'bet' && !quiet) {       /* chips to the pot */
        var g = wide() ? 'dk' : 'ph';
        n.style.setProperty('--px', POT_MID[g][0] + 'px'); n.style.setProperty('--py', POT_MID[g][1] + 'px'); n.classList.add('is-out');
        setTimeout(function () { n.remove(); }, 230);
      } else n.remove();
    });
  }
  function chipsFor(amount) { var x = amount / bb(); return amount <= bb() ? 'r' : x < 5n ? 'rr' : x < 15n ? 'rrg' : x < 50n ? 'krg' : 'kkg'; }
  function fromDealer(dp, ph, dk) { return [[dp[0][0] - ph[0], dp[0][1] - ph[1]], [dp[1][0] - dk[0], dp[1][1] - dk[1]]]; }
  function clockBar(key, cls, total, left) {
    /* the bar drains by itself from where it is now; made once a phase so it never starts over */
    if (S.barKey !== key) { S.barKey = key; S.barHtml = '<span class="pk-bar' + cls + '"><u class="is-run" style="--from:' + Math.max(0, Math.min(1, left / total)).toFixed(4) + ';--dur:' + Math.max(0, left) + 'ms"></u></span>'; }
    return S.barHtml;
  }
  /* where the clock is: { phase: 'act' | 'bank' | 'notice', left ms, total ms, seat } or null */
  function clock() {
    var t = now();
    if (S.notice && S.hand && !S.end) { var left = S.notice.until * 1000 - chainNow(); return { phase: 'notice', left: Math.max(0, left), total: (S.conf ? S.conf.noticeSeconds : 30) * 1000, seat: S.notice.seat, key: 'n' + S.notice.index }; }
    if (!S.turn || !S.hand || S.end) return null;
    if (t < S.turn.actUntil) return { phase: 'act', left: S.turn.actUntil - t, total: S.conf.actMs, seat: S.turn.seat, key: 'a' + S.turn.index };
    return { phase: 'bank', left: Math.max(0, S.turn.until - t), total: Math.max(1, S.turn.until - S.turn.actUntil, S.conf.bankMs), seat: S.turn.seat, key: 'b' + S.turn.index };
  }
  var mmss = function (ms) { var s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); };

  function render() {
    if (!el.stage) return;
    cashKey();
    var list = [], snap = S.snap, hand = S.hand, v = hand ? hand.view : null, st = v ? v.state : null, end = S.end, me = mySeat(), ck = clock();
    var inHand = {};                       /* seat number -> index in the hand */
    if (v) v.seats.forEach(function (s, i) { inHand[s.seat] = i; });
    var live = function (i) { return (st.folded & (1 << i)) === 0; }, allIn = function (i) { return (st.allIn & (1 << i)) !== 0; };
    /* a seat that checked on this street: it has acted and put no chips out, so a small bubble says so where its chips
       would be (the owner, 2026-12-10: 'add a little bubble that says a player has already checked') */
    var checked = function (i) { return (st.acted & (1 << i)) !== 0 && st.roundBet[i] === 0n && live(i) && !allIn(i); };
    var myIdx = hand ? hand.me : -1;

    /* the dealer button: at the button's seat in a hand, else where it last was */
    var bSeat = v ? v.seats[v.button].seat : snap && snap.lastButton !== undefined && seatOf(snap.lastButton) && !seatOf(snap.lastButton).free ? snap.lastButton : -1;
    var dp = bSeat >= 0 ? [PLACE.dealer('ph', placeOf(bSeat)), PLACE.dealer('dk', placeOf(bSeat))] : [[231, 97], [722, 124]];
    if (bSeat >= 0) item(list, 'dbtn', 'pk-dbtn', dp[0], dp[1], ['c', 'm'], { html: '<u>D</u>', tag: 'span', label: 'Dealer button' });

    var hintAt = null;                         /* the one empty seat that says how to sit down */
    for (var seat = 0; seat < 6 && snap; seat++) {
      var sn = snap.seats[seat], p = placeOf(seat), i = inHand[seat], isMe = seat === me, hv = p === 1 ? ['c', 't'] : SIDE[p];
      var lp = PLACE.label('ph', p), ld = PLACE.label('dk', p);
      if (isMe) continue;
      if (!sn || sn.free) {
        /* a tournament that runs: an empty seat is a player who is out, not a seat to take (in its queue: a seat still to fill) */
        if (T() && !(tq() && tq().state === 'queue')) continue;
        var canSit = me < 0 && !sn.reserved;
        var o = item(list, 'seat' + p, 'pk-plus' + (sn && sn.reserved ? ' is-held' : '') + (S.pick === seat || (p === 1 && SHEETS.sitOpen && S.pick < 0) ? ' is-picked' : ''), p === 1 ? [195, 520] : lp, p === 1 ? [660, 536] : ld, p === 1 ? ['c', 'm'] : hv,
          { html: PLUS, tag: canSit ? 'button' : 'span', label: canSit ? (T() ? 'Take a seat' : 'Sit here') : '' });
        if (canSit && (!hintAt || p === 1)) hintAt = o;
        if (canSit) (function (n) { o.on = T() ? function () { openEnter(tq() ? tq().level : S.enterLevel); } : function () { S.pick = n; openSit(); }; })(seat);
        continue;
      }
      var name = nameOf(sn.player), dealt = i !== undefined && st, folded = dealt && !live(i), turn = dealt && !end && ck && ck.seat === seat;
      /* a seat sitting out and not in the hand is drawn faded with 'Sitting out' (the owner, 2026-12-06: 'if someone is
         sitting out, they shouldnt look like they are sitting at a spot', then 'my friend saw an empty table': hidden, the
         table looked empty while a player was there) */
      var stack = dealt ? (end ? end.stacks[i] : st.stack[i]) : big(sn.stack);
      var words = dealt && !end && allIn(i) ? 'All in' : money(stack);
      if (T() && !dealt && tq() && tq().state === 'queue') words = n3(tq().startStack);      /* (in the queue: the chips each seat starts with) */
      var cls = 'pk-seat' + (hv[0] === 'r' ? ' pk-ar' : '') + (hv[0] === 'c' ? ' pk-ac' : '');
      /* the label is built of text nodes: a name is whatever the table said, and is never read as markup */
      var second = '', bar = '';
      if (folded && !end) cls += ' is-fold';
      else if (!dealt && (sn.out || (T() && sn.away))) { cls += ' is-out'; second = 'out'; }
      else second = 'stack';
      if (turn) { cls += ' is-turn'; bar = clockBar(ck.key + ck.phase, ck.phase === 'bank' ? ' is-bank' : ck.phase === 'notice' ? ' is-notice' : '', ck.total, ck.left); }
      item(list, 'seat' + p, cls, fitLabel(lp, hv, name, folded && !end ? '' : words), ld, hv, { sig: (sn.player || '') + '|' + name + '|' + second + '|' + (second === 'stack' ? words : '') + '|' + (bar ? S.barKey : ''), kids: (function (nm, sec, w, br, addr) {
        return function () { return [whoNode(nm, addr), sec === 'out' ? h('i', null, T() ? 'Away' : 'Sitting out') : sec === 'stack' ? h('i', null, h('span', null, w)) : null, br ? ownNode(br) : null]; };
      })(name, second, words, bar, sn.player) });
      var vol = S.shows && S.shows[seat];
      if (vol && !dealt) drawVol(list, p, vol);               /* (the hand's picture is gone; the shown cards stay until the deal) */
      if (dealt) {
        var shown = hand.book.hole(i).indexOf(undefined) < 0;
        if (shown && !folded) {
          var five = end && end.fives[i] || null, wonIt = end && end.winners.indexOf(i) >= 0;
          item(list, 'shown' + p, 'pk-shown' + (INNER[p] ? ' pk-side' : ''), PLACE.shown('ph', p), PLACE.shown('dk', p), ['c', 'm'], { cards: hand.book.hole(i).map(function (c, q) { return { c: c, t: q ? 2.5 : -3, ph: 'S', dk: 'M', cls: five && wonIt && five.indexOf(c) < 0 ? 'pk-dim' : '' }; }) });
        } else if (vol) {
          drawVol(list, p, vol);
        } else if (!folded) {
          var hp = PLACE.hole('ph', p), hd = PLACE.hole('dk', p), rot = p === 1 ? 0 : 90 - (INNER[p] || ANG.ph[p]), rotd = p === 1 || p === 4 ? 0 : 90 - ANG.dk[p];
          item(list, 'hole' + p, 'pk-hole', hp, hd, ['c', 'm'], { vars: '--r:' + rot + 'deg;--R:' + rotd + 'deg;', cards: [{ c: -1, t: -7, ph: 'S', dk: 'S' }, { c: -1, t: 6, ph: 'S', dk: 'S' }], from: fromDealer(dp, hp, hd), rot: [rot, rotd], delay: ((seat - bSeat + 5) % 6) * 60 });
        }
        if (!end && st.roundBet[i] > 0n) item(list, 'bet' + p, 'pk-bet' + (p >= 5 ? ' pk-rv' : ''), PLACE.bet('ph', p, false), PLACE.bet('dk', p, false), ['c', 'm'], { html: chips(chipsFor(st.roundBet[i])) + '<span>' + moneyTrim(st.roundBet[i]) + '</span>', enter: true });
        else if (!end && checked(i)) item(list, 'chk' + p, 'pk-chk', PLACE.bet('ph', p, false), PLACE.bet('dk', p, false), ['c', 'm'], { html: '<span>Check</span>', enter: true });
      }
    }
    if (hintAt) hintAt.cls += ' pk-hint';

    /* the middle: the pot as a number, the board */
    if (v && st) {
      var board = hand.book.board();
      if (!end) {
        var pot = sumOf(st.committed), split = sidePots(st);
        /* all in for less: the label over the number says how the pot splits, as numbers only */
        item(list, 'pot', 'pk-pot', POT_AT.ph, POT_AT.dk, ['c', 't'], { html: '<i>' + (split || 'Pot') + '</i><b>' + money(pot) + '</b>' });
      } else {
        /* the end of the hand. What goes to you is the pot's own line (below); what goes to others, and every pot when
           there are side pots, is one small line each, where the pot's number stood */
        var many = end.pots && end.pots.length > 1, lines = [];
        if (many) end.pots.forEach(function (pp) {
          lines.push({ mine: pp.winners.indexOf(myIdx) >= 0, amount: pp.amount, who: pp.winners.map(function (q) { return q === myIdx ? 'you' : nameOf(seatName(v.seats[q].seat)); }).join(' and '), name: end.names[pp.winners[0]] });
        });
        else end.winners.forEach(function (q) { if (q !== myIdx) lines.push({ amount: end.got[q], who: nameOf(seatName(v.seats[q].seat)), name: end.names[q] || '' }); });
        if (lines.length) item(list, 'pots', 'pk-pots', [195, 250], [660, 230], ['c', 'b'], { enter: true, sig: lines.map(function (l) { return l.mine + '|' + l.amount + '|' + l.who + '|' + l.name; }).join('/'), kids: (function (ls) {
          return function () {
            return ls.map(function (l) {
              var name = l.name && (ls.length > 1 || l.name.length > 18) ? l.name.split(',')[0] : l.name;
              return h('i', l.mine ? 'is-me' : null, [money(l.amount) + ' to ' + l.who, name ? ' ' : null, name ? h('u', null, '· ' + name) : null]);
            });
          };
        })(lines) });
      }
      var winFive = null;
      if (end && end.showdown && end.winners.length) winFive = end.fives[end.winners.indexOf(myIdx) >= 0 ? myIdx : end.winners[0]] || null;
      var tilts = [-1.1, 0.7, -0.5, 1, -0.8];
      /* a street whose pieces are still coming from the dealers: the same quiet spinner where the board grows */
      var opening = S.dealing && S.dealing.what === 'board' && S.dealing.handId === Number(v.handId) && S.dealing.got < S.dealing.of && !end;
      if (opening) item(list, 'opening', 'pk-opening', [195, 300], [660, 290], ['c', 'm'], { html: '<u></u>', tag: 'span', label: 'Cards are being opened' });
      if (board.length) item(list, 'board', 'pk-board', [195, 262], [660, 246], ['c', 't'], { from: fromDealer(dp, [195, 262], [660, 246]), cards: board.map(function (c, q) { return { c: c, t: tilts[q], ph: 'M', dk: 'L', cls: winFive ? (winFive.indexOf(c) >= 0 ? 'pk-up' : 'pk-dim') : '' }; }) });
      /* the pot to the winner */
      if (end && !(end.pots && end.pots.length > 1)) end.winners.forEach(function (q) {
        var ws = v.seats[q].seat, wp = placeOf(ws), mine = q === myIdx, g0 = PLACE.win('ph', wp, mine), g1 = PLACE.win('dk', wp, mine);
        var vars = '--px:' + POT_MID.ph[0] + 'px;--py:' + POT_MID.ph[1] + 'px;';
        if (wide()) vars = '--px:' + POT_MID.dk[0] + 'px;--py:' + POT_MID.dk[1] + 'px;';
        if (!mine) return;
        {
          item(list, 'fly1', 'pk-fly f1', [166, 331], [548, 372], ['c', 'm'], { html: chips('g'), tag: 'span', enter: true, vars: vars + '--d:0ms;' });
          item(list, 'fly2', 'pk-fly f2', [153, 352], [508, 402], ['c', 'm'], { html: chips('r'), tag: 'span', enter: true, vars: vars + '--d:40ms;' });
        }
        item(list, 'win' + wp, 'pk-win', [g0[0], g0[1] - 9], [g1[0], g1[1] - 11], ['c', 't'], { enter: true, vars: vars + '--d:80ms;',
          html: '<div>' + chips(mine ? 'kr' : 'rr') + '<span>' + moneyTrim(end.got[q]) + (mine ? ' to you' : '') + '</span></div>' + (end.names[q] ? '<i>' + end.names[q] + '</i>' : '') });
      });
    }

    /* you */
    if (me >= 0) {
      var ms = mySnap(), mi = inHand[me], dealtMe = mi !== undefined && st && hand.me === mi, myTurn = dealtMe && !end && ck && ck.seat === me;
      var hole = dealtMe ? hand.book.hole(mi) : [], have = hole.length === 2 && hole.indexOf(undefined) < 0, foldedMe = dealtMe && !live(mi);
      if (dealtMe && !have && !foldedMe && !end) {
        item(list, 'mine', 'pk-mine is-opening', [195, 424], [660, 404], ['c', 't'], { label: 'Your cards are being opened', from: fromDealer(dp, [195, 470], [660, 470]), delay: ((me - bSeat + 5) % 6) * 60,
          cards: [{ c: -1, t: -4.5, ph: 'L', dk: 'L' }, { c: -1, t: 4, ph: 'L', dk: 'L', cls: 'pk-second' }] });
      }
      if (have) {
        var f5 = end && end.fives[mi] || null, won = end && end.winners.indexOf(mi) >= 0, up = function (c) { return won && (!f5 || f5.indexOf(c) >= 0) ? ' pk-up' : ''; };
        item(list, 'mine', 'pk-mine' + (foldedMe ? ' is-folded' : '') + (S.shows && S.shows[me] && S.shows[me].mine ? ' pk-vol' : ''), [195, 424], [660, 404], ['c', 't'], { from: fromDealer(dp, [195, 470], [660, 470]), delay: ((me - bSeat + 5) % 6) * 60,
          cards: [{ c: hole[0], t: -4.5, ph: 'L', dk: 'L', cls: up(hole[0]).trim() }, { c: hole[1], t: 4, ph: 'L', dk: 'L', cls: 'pk-second' + up(hole[1]) }] });
      }
      if (dealtMe && !end && st.roundBet[mi] > 0n) item(list, 'bet1', 'pk-bet', PLACE.bet('ph', 1, true), PLACE.bet('dk', 1, true), ['c', 'm'], { html: chips(chipsFor(st.roundBet[mi])) + '<span>' + moneyTrim(st.roundBet[mi]) + '</span>', enter: true });
      else if (dealtMe && !end && checked(mi)) item(list, 'chk1', 'pk-chk', PLACE.bet('ph', 1, true), PLACE.bet('dk', 1, true), ['c', 'm'], { html: '<span>Check</span>', enter: true });
      var myStack = dealtMe ? (end ? end.stacks[mi] : st.stack[mi]) : ms ? big(ms.stack) : null;
      var pcls = 'pk-plate', bar = '', stackWords = myStack == null ? '' : dealtMe && !end && allIn(mi) ? 'All in' : money(myStack);
      if (T() && !dealtMe && tq() && tq().state === 'queue') stackWords = n3(tq().startStack);
      if (myTurn) { pcls += ck.phase === 'notice' ? ' is-turn is-notice' : ' is-turn'; bar = clockBar('me' + ck.key + ck.phase, ck.phase === 'bank' ? ' is-bank' : '', ck.total, ck.left); }
      var outNow = ms && (ms.out || (T() && ms.away)) && !dealtMe && !myTurn;
      if (outNow) pcls += ' is-out';
      item(list, 'plate', pcls, [195, 536], [660, 574], ['c', 't'], { html: '<b>' + avatarHtml(ms && ms.player) + (outNow ? (T() ? 'Away' : 'Sitting out') : 'You') + '</b><em id="pkClk">' + (myTurn ? mmss(ck.left) : '') + '</em><i>' + stackWords + '</i>' + bar });
    }
    sync(list);
    paintStrip();
    paintChrome();
    paintAct();
    chatFit();
  }
  /* a piece of this file's own markup (the clock bar) as a node */
  function ownNode(html) { var t = document.createElement('span'); t.innerHTML = html; return t.firstChild; }
  /* a phone has little paper beside the table: a label with a long stack is moved in just enough to stay on the screen */
  function fitLabel(at, hv, name, words) {
    if (hv[0] === 'c') return at;
    var sc = parseFloat(el.stage.style.getPropertyValue('--pk-s')) || 1;
    var w = 20 + Math.max((name.length * 7.5 + 25) / sc, words.length * 0.593 * Math.max(15, 14 / sc)), room = 390 - 3 / sc;
    if (hv[0] === 'l') return at[0] + w > room ? [room - w, at[1]] : at;
    return at[0] < w + 3 / sc ? [w + 3 / sc, at[1]] : at;          /* (a right-hand corner: the label grows to the left) */
  }
  function seatName(seat) { var s = seatOf(seat); return s && s.player ? s.player : ''; }
  /* A WALLET'S NAME (confetti names) where it has one, else its short address: always words (textContent) */
  var NAMES = null;
  function nameOf(a) { var n = NAMES && a ? NAMES.peek(a) : ''; return n || short(a); }
  function who(a) { return nameOf(a); }
  /* a name on the table: the address under it (hover), and a tap copies it, for the chain knows addresses only */
  /* A WALLET'S PICTURE (the owner, 2026-12-10: "pfps too"): a small round picture made from the address itself, the
     same for that wallet on every screen and every visit: two colours of the table's own palette blended at an angle
     and a soft light of a third. Nothing is fetched or stored; the classes are in poker.css (pk-av). */
  function avatarClass(addr) {
    var x = String(addr || '').toLowerCase().replace(/^0x/, ''), b = [], q;
    for (q = 0; q + 1 < x.length && b.length < 6; q += 2) b.push(parseInt(x.substr(q, 2), 16) || 0);
    while (b.length < 6) b.push((b.length * 37 + 11) % 256);
    var a = b[0] % 12, c = (a + 3 + b[1] % 7) % 12, l = (c + 2 + b[2] % 8) % 12;
    return 'pk-av a' + a + ' b' + c + ' c' + l + ' g' + (b[3] % 8) + ' x' + (b[4] % 4) + ' y' + (b[5] % 4);
  }
  function avatarNode(addr) { var n = h('span', avatarClass(addr)); n.setAttribute('aria-hidden', 'true'); return n; }
  function avatarHtml(addr) { return addr ? '<span class="' + avatarClass(addr) + '" aria-hidden="true"></span>' : ''; }
  /* a seat's name with the wallet's picture before it */
  function whoNode(nm, addr) { return addr ? h('span', 'pk-who', [avatarNode(addr), nameNode(nm, addr)]) : nameNode(nm, addr); }
  function nameNode(nm, addr) {
    var b = h('b', null, nm);
    if (addr) { b.title = short(addr) + ' · ' + String(addr).toLowerCase(); }
    return b;
  }
  /* a seat's cards shown by its player after the hand: face up where a showdown's would be, with a small "shown" (no hand
     name: it is not part of the hand's result) */
  function drawVol(list, p, vol) {
    item(list, 'shown' + p, 'pk-shown pk-vol' + (INNER[p] ? ' pk-side' : ''), PLACE.shown('ph', p), PLACE.shown('dk', p), ['c', 'm'],
      { label: 'Cards shown by the player after the hand', cards: vol.cards.map(function (c, q) { return { c: c, t: q ? 2.5 : -3, ph: 'S', dk: 'M' }; }) });
  }
  /* the pot split when somebody is all in for less: numbers only */
  function sidePots(st) {
    if (!st.allIn) return '';
    var n = st.n, live = [], i;
    for (i = 0; i < n; i++) if ((st.folded & (1 << i)) === 0) live.push(st.committed[i]);
    var levels = live.slice().sort(function (a, b) { return a < b ? -1 : a > b ? 1 : 0; }).filter(function (x, k, a) { return x > 0n && (k === 0 || a[k - 1] !== x); });
    if (levels.length < 2) return '';
    var out = [], prev = 0n;
    levels.forEach(function (lv) {
      var amt = 0n, elig = 0;
      for (var k = 0; k < n; k++) { var x = st.committed[k]; if (x > prev) amt += (x < lv ? x : lv) - prev; if ((st.folded & (1 << k)) === 0 && x >= lv) elig++; }
      if (amt > 0n && elig > 1) out.push(amt); else if (out.length && amt > 0n && elig > 1) out[out.length - 1] += amt;
      prev = lv;
    });
    if (out.length < 2) return '';
    if (out.length === 2) return 'Main ' + moneyTrim(out[0]) + ' · Side ' + moneyTrim(out[1]);
    return 'Main ' + moneyTrim(out[0]) + ' · ' + (out.length - 1) + ' sides ' + moneyTrim(sumOf(out.slice(1)));        /* (a short line, however many there are) */
  }

  /* the connection pill and the page's state */
  function paintChrome() {
    var words = S.conn === 'connecting' ? 'Connecting' : S.conn === 're' ? 'Reconnecting' : S.conn === 'down' ? 'Not connected. Trying again' : S.conn === 'bad' ? 'This table cannot be reached' : S.conn === 'replaced' ? 'Playing in another tab' : '';
    el.pill.hidden = !words; el.name.hidden = !!words; txt(el.pill, words);
    document.body.classList.toggle('is-away', S.conn !== 'on');
  }

  /* ---- the keys by the thumb ---- */
  function key(cls, kids, fn) { return btn('pk-key' + (cls ? ' ' + cls : ''), kids, fn); }
  function line(words) { var p = h('p', 'pk-quietline', words); p.setAttribute('role', 'status'); return p; }
  function roundCents(x) { if (T()) { var u = chipUnit(); return (x / u) * u; } return (x / 10000n) * 10000n; }      /* (whole cents; at a tournament table whole chips) */
  /* an amount as the box shows it (12.50; at a tournament table whole chips, 1500) and the box's text read back (whole
     cents only, or whole chips; null when it is not a number) */
  function dollarsOf(x) { if (T()) { var u = chipUnit(); return ((x + u / 2n) / u).toString(); } var c = x / 10000n, f = c % 100n; return (c / 100n).toString() + '.' + (f < 10n ? '0' : '') + f.toString(); }
  function dollarsIn(t) {
    if (T()) { var k = /^\s*(\d{1,12})\s*$/.exec(String(t).replace(/,/g, '')); return k ? BigInt(k[1]) * chipUnit() : null; }
    var m = /^\s*\$?\s*(\d{0,9})(?:\.(\d{0,2}))?\s*$/.exec(String(t).replace(/,/g, '')); if (!m || (m[1] === '' && !m[2])) return null;
    return BigInt(m[1] || '0') * 1000000n + BigInt(((m[2] || '') + '00').slice(0, 2)) * 10000n; }
  function paintAct() {
    var a = el.act, sig = '', kids = [], me = mySeat(), ms = mySnap(), hand = S.hand, st = hand ? hand.view.state : null, mi = hand ? hand.me : -1, end = S.end;
    var inMine = mi >= 0 && st && !end, liveMe = inMine && (st.folded & (1 << mi)) === 0, allInMe = inMine && (st.allIn & (1 << mi)) !== 0;
    if (me >= 0 && !ms && S.mineSeen != null) setTimeout(seatGone, 0);
    var raising = false, waiting = false, waitingAny = false;
    var own = S.own, noticeMine = !!(S.notice && S.notice.seat === me && me >= 0 && hand && !end);
    var unanswered = noticeMine && S.lastAct && hand.view.index === S.lastAct.index && !hand.view.over && (S.chainOnly || Date.now() - S.lastAct.at > 2000 || S.answer);
    if (S.conn === 'bad') { sig = 'bad'; kids = [line('This table is not the one this site names. Nothing was signed.')]; }
    else if (S.conn === 'replaced') {
      /* one live connection plays a seat: another tab of this browser took it over */
      sig = 'replaced';
      kids = [line('This seat is being played in another tab.'), h('div', 'pk-act-b pk-k1', key('pk-quiet', 'Play here instead', function () { if (S.player) { S.conn = 'connecting'; render(); connect(S.player); } }))];
    }
    else if (unanswered) {
      /* my clock was called on chain and the table has not taken my answer: the same answer, sent by the wallet itself */
      sig = 'answer' + S.lastAct.index + S.answer;
      if (S.answer === 'done') kids = [line('Your answer is on chain.')];
      else {
        var ak = key('pk-dark' + (S.answer === 'busy' ? ' is-busy' : ''), S.answer === 'busy' ? 'Sending…' : 'Answer on chain', answerOnChain); ak.disabled = S.answer === 'busy';
        kids = [line(S.answer === 'failed' ? 'That did not reach the chain. Try again.' : 'The table has not taken your answer. Your wallet can send it to the chain; that needs a little HYPE for gas.'), h('div', 'pk-act-b pk-k1', ak)];
      }
    }
    else if (own && own.leaving && (S.conn !== 'on' || S.walletLeft) && !(S.pending && inMine)) {
      /* asked to leave on chain, and no table to pay it out: the stack is the player's to take when the wait is over */
      var openNow = chainNow() >= own.exitAt * 1000;
      sig = 'exit' + openNow + own.exitAt + (S.exitBusy || '');
      kids = openNow ? [line('Your stack of ' + usd(own.stack) + ' is yours to take.'), h('div', 'pk-act-b pk-k1', key('pk-dark' + (S.exitBusy ? ' is-busy' : ''), S.exitBusy ? 'Sending…' : 'Take my stack back', takeStack))]
        : [line('You asked to leave. Your stack is yours to take from ' + hhmm(own.exitAt * 1000 - (S.chainOff || 0)) + ', or sooner if the table pays it.'), h('div', 'pk-act-b pk-k1', key('pk-quiet', 'See the time left', openWalletLeave))];
    }
    else if (S.conn === 'down' && !S.snap) {
      sig = 'down' + (own ? own.stack : '');
      kids = [line('The table is not answering. Trying again.')];
      if (own && !own.leaving) kids.push(h('div', 'pk-act-b pk-k1', key('pk-quiet', 'Leave with your wallet', openWalletLeave)));
    }
    else if (S.pending && inMine) {
      var ctx = S.pending.ctx, find = function (k) { return ctx.legal.filter(function (l) { return l.kind === k; })[0]; };
      var rz = find(R.BET) || find(R.RAISE), canAll = !!find(R.ALLIN), short2 = ctx.stack <= ctx.toCall;
      if (S.raise && rz) {
        raising = true;
        var r = S.raise, amt = r.amount < rz.min ? rz.min : r.amount > rz.max ? rz.max : r.amount, isAll = amt >= rz.max;
        var word = rz.kind === R.BET ? 'Bet ' : 'Raise to ';
        sig = 'raise' + ctx.index + ':' + (r.typed != null || r.live ? 'live' : amt) + ':' + rz.min + ':' + rz.max + ':' + r.sel;
        var potNow = ctx.pot, half = roundCents(ctx.bet + ctx.toCall + (potNow + ctx.toCall) / 2n), full = roundCents(ctx.bet + ctx.toCall + potNow + ctx.toCall);
        var size = function (label, val, id) { var b = key(r.sel === id ? 'pk-in' : '', label, function () { S.raise = { amount: val < rz.min ? rz.min : val > rz.max ? rz.max : val, sel: id }; paintAct(); }); b.setAttribute('aria-pressed', r.sel === id ? 'true' : 'false'); return b; };
        /* a box to type the amount in, and keys sized to the table's stakes (the owner, 2026-12-10: 'get rid of
           the bet slider bar', 'players should be able to punch in their own number', 'plus presets that match the tables
           stakes'). Before anyone has bet on the street: 2, 3 and 5 big blinds; against a bet: 2, 3 and 4 times it */
        var bbv = st && st.bigBlind ? st.bigBlind : 0n, level = ctx.bet + ctx.toCall, opened = level > (st && st.street === 0 ? bbv : 0n);
        var base = opened ? level : bbv, seen = {}, presets = [];
        (opened ? [2n, 3n, 4n] : [2n, 3n, 5n]).forEach(function (m, q) {
          var v = roundCents(base * m); if (v < rz.min) v = rz.min;
          if (v <= 0n || v >= rz.max || seen[String(v)]) return;
          seen[String(v)] = 1; presets.push(size(moneyTrim(v), v, 's' + q));
        });
        var amtIn = h('input'); amtIn.type = 'text'; amtIn.inputMode = T() ? 'numeric' : 'decimal'; amtIn.autocomplete = 'off'; amtIn.spellcheck = false;
        amtIn.setAttribute('aria-label', (rz.kind === R.BET ? 'Bet amount in ' : 'Raise to, in ') + (T() ? 'chips' : 'dollars'));
        amtIn.value = r.typed != null ? r.typed : dollarsOf(amt);
        amtIn.addEventListener('input', function () {
          var val = dollarsIn(amtIn.value);
          S.raise = { amount: val == null || val < rz.min ? rz.min : val > rz.max ? rz.max : val, sel: '', typed: amtIn.value };
          /* the bet key says what will be sent, as the player types; nothing else is made again */
          var go = a.querySelector('#pkGo b'), w = a.querySelector('#pkGo span'), all2 = S.raise.amount >= rz.max;
          if (go) go.textContent = money(S.raise.amount); if (w) w.textContent = all2 ? 'All in ' : word;
          a.querySelectorAll('.pk-sizes .pk-key, .pk-amt .pk-key').forEach(function (b) { b.classList.remove('pk-in'); b.setAttribute('aria-pressed', 'false'); }); var tx = tOf(S.raise.amount); range.value = String(Math.round(tx * 1000)); place(tx); range.setAttribute('aria-valuetext', money(S.raise.amount));
        });
        amtIn.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); var g = a.querySelector('#pkGo'); if (g) g.click(); } });
        /* the slider is back beside the box and the keys (the owner, 2026-12-10: 'bring back the sliding bar too', 'have all
           of it'): dragging writes the amount into the box, typing moves the knob, a key sets both. Square-root scale:
           the small raises get most of the track */
        var tOf = function (v) { return rz.max > rz.min ? Math.sqrt(Number((v - rz.min) * 10000n / (rz.max - rz.min)) / 10000) : 1; };
        var range = h('input'); range.type = 'range'; range.min = '0'; range.max = '1000'; range.step = '1'; range.setAttribute('aria-label', 'Raise size');
        var slide = h('div', 'pk-slide', [h('span', 'pk-tr', h('u')), h('span', 'pk-kn'), range]);
        var place = function (x) { var q = (Math.max(0, Math.min(1, x)) * 100).toFixed(1) + '%'; slide.querySelector('.pk-kn').style.left = q; slide.querySelector('.pk-tr u').style.width = q; };
        range.value = String(Math.round(tOf(amt) * 1000)); range.setAttribute('aria-valuetext', money(amt)); place(tOf(amt));
        range.addEventListener('input', function () {
          var x = Number(range.value) / 1000, val = x >= 1 ? rz.max : roundCents(rz.min + (rz.max - rz.min) * BigInt(Math.round(x * x * 100000)) / 100000n);
          if (val < rz.min) val = rz.min;
          S.raise = { amount: val, sel: '', live: true };
          place(x); range.setAttribute('aria-valuetext', money(val)); amtIn.value = dollarsOf(val);
          var go = a.querySelector('#pkGo b'), w = a.querySelector('#pkGo span'); if (go) go.textContent = money(val); if (w) w.textContent = val >= rz.max ? 'All in ' : word;
          a.querySelectorAll('.pk-sizes .pk-key, .pk-amt .pk-key').forEach(function (b) { b.classList.remove('pk-in'); b.setAttribute('aria-pressed', 'false'); });
        });
        var amtRow = h('div', 'pk-amt', [h('label', 'pk-amt-f', T() ? [amtIn, h('span', null, 'chips')] : [h('span', null, '$'), amtIn]), size('All in', rz.max, 'a')]);
        var go = key('pk-dark', [h('span', null, isAll ? 'All in ' : word), h('b', null, money(amt))], function () { var x = S.raise.amount; if (x >= rz.max) act(R.ALLIN, 0n); else act(rz.kind, x); }); go.id = 'pkGo';
        var back = key('', '←', function () { S.raise = null; paintAct(); }); back.setAttribute('aria-label', 'Back to fold, call or raise');
        var row = h('div', 'pk-act-b', [back, go]); row.style.gridTemplateColumns = '56px 1fr';
        kids = [h('div', 'pk-act-a', [amtRow, h('div', 'pk-sizes', presets.concat([size('½ pot', half, 'h'), size('Pot', full, 'p')])), slide]), row];
      } else {
        sig = 'turn' + ctx.index + ':' + ctx.toCall;
        var mid = find(R.CHECK) ? key('pk-dark', 'Check', function () { act(R.CHECK); })
          : short2 ? key('pk-dark', ['All in ', h('b', null, money(ctx.stack))], function () { act(R.ALLIN); })
            : key('pk-dark', ['Call ', h('b', null, money(ctx.toCall))], function () { act(R.CALL); });
        var right = rz ? key('', rz.kind === R.BET ? 'Bet' : 'Raise', function () { var open = roundCents(ctx.bet + ctx.toCall + ctx.pot + ctx.toCall); S.raise = { amount: open < rz.min ? rz.min : open > rz.max ? rz.max : open, sel: open > rz.max ? 'a' : 'p' }; paintAct(); })
          : canAll && !short2 ? key('', 'All in', function () { act(R.ALLIN); }) : null;
        kids = [h('div', 'pk-act-b ' + (right ? 'pk-k3' : 'pk-k2'), [key('', 'Fold', function () { act(R.FOLD); }), mid, right])];
      }
    }
    else if (liveMe && !allInMe && !st.over) {
      sig = 'pre' + S.pre;
      var tog = function (id, words) { var b = btn(null, [h('u'), words], function () { S.pre = S.pre === id ? '' : id; paintAct(); }); b.setAttribute('aria-pressed', S.pre === id ? 'true' : 'false'); return b; };
      kids = [h('div', 'pk-act-b pk-pre', [tog('checkfold', 'Check / fold'), tog('callany', 'Call any bet')])];
      /* the other player's turn and their page is gone (a phone sent to its home screen): say who the table waits for and
         for how long, instead of a table that looks frozen (the owner's recording, 12-06) */
      var wck = clock(), wsn = wck && wck.seat !== me && S.snap ? S.snap.seats.filter(function (x) { return x.seat === wck.seat; })[0] : null;
      if (wsn && (wsn.online === false || wck.phase !== 'act')) {
        sig += 'w' + wck.key + (wsn.online === false ? 'a' : '') + Math.ceil(wck.left / 1000);
        kids.unshift(line(wsn.online === false
          ? nameOf(wsn.player) + ' is away from the table. If they are not back in ' + mmss(wck.left) + (wck.phase === 'notice' ? '' : ' plus a short last call') + ', the table plays the turn for them.'
          : 'Waiting for ' + nameOf(wsn.player) + ': ' + mmss(wck.left) + (wck.phase === 'notice' ? ' of the last call left.' : ' of extra time left.')));
      }
    }
    else if (S.canShow && !inMine && S.player && S.player.canShowCards && S.player.canShowCards(S.table) && !(me >= 0 && ms && ms.out && !S.leaving)) {
      /* after the hand, my cards unseen: show them to the table (and verify the hand, as below, beside it) */
      var canCheck = !!(end && end.settled && S.hist.length && S.hist[0].handId === end.handId);
      sig = 'show' + S.canShow.handId + (S.showBusy ? 'b' : '') + (canCheck ? 'c' : '');
      var sk = key('pk-quiet' + (S.showBusy ? ' is-busy' : ''), S.showBusy ? 'Showing…' : 'Show cards', showCards); sk.disabled = !!S.showBusy;
      sk.setAttribute('aria-label', 'Show your two cards to the table');
      kids = canCheck ? [h('div', 'pk-act-b pk-ks', [sk, key('pk-quiet', 'Verify this hand’s fairness', function () { openCheck(S.hist[0]); })])] : [h('div', 'pk-act-b pk-k1', sk)];
    }
    else if (end && end.settled && S.hist.length && S.hist[0].handId === end.handId) {
      sig = 'check' + end.handId;
      kids = [h('div', 'pk-act-b pk-k1', key('pk-quiet', 'Verify this hand\u2019s fairness', function () { openCheck(S.hist[0]); }))];
    }
    /* A TOURNAMENT TABLE between hands, in its queue, or over: its own words and keys (never top-up, cash-out or sit-out) */
    else if (T()) { var ta = tourneyAct(me, ms); sig = ta.sig; kids = ta.kids; }
    else if (me >= 0 && ms && !S.leaving && S.autoOn === false && autocashHere() && !inMine && !end && !(big(ms.stack) < bb())) {
      sig = 'autooff' + (S.autoBusy ? 'b' : '');
      var ak2 = key('pk-quiet' + (S.autoBusy ? ' is-busy' : ''), S.autoBusy ? 'Confirm in your wallet…' : 'Turn on auto cash-out', function () { S.autoBusy = true; paintAct(); holdLeave(S.player, S.table).then(function () { S.autoBusy = false; render(); }); });
      kids = [line('Auto cash-out is off for this seat.'), h('div', 'pk-act-b pk-k1', ak2)];
    }
    else if (me >= 0 && ms && !S.leaving) {
      S.mineSeen = ms.sitId; S.mineStack = ms.stack;
      var broke = big(ms.stack) < bb() && !inMine;
      /* THE TABLE IS CASHING THIS SEAT OUT (its auto cash-out: no page was connected to the seat for a while). Never
         "You are in the next hand" here: the owner, 2026-12-08, "its been making people stand and then saying it will
         deal them in next hand and then they dont" */
      if (ms.leaving) { sig = 'tableleaving'; kids = [line('Your seat lost its connection to this page, so the table is cashing you out. Your ' + usd(big(ms.stack)) + ' goes back to your wallet.')]; }
      else if (broke && S.topupPending) { sig = 'toppingup'; kids = [line('Your top-up of ' + usd(S.topupPending) + ' arrives after this hand')]; }
      else if (broke) {
        sig = 'broke';
        kids = [h('div', 'pk-act-b pk-k2', [key('', 'Cash out', openLeave), key('pk-dark', 'Top up', openTopUp)])];
        if (S.bustSeen !== ms.sitId + ':' + ms.stack) { S.bustSeen = ms.sitId + ':' + ms.stack; setTimeout(openTopUp, 600); }
      } else if (ms.out) {
        /* why the table sat this seat out, when this page knows (watchDealIn): never "for no reason" */
        var mw = S.missWhy && Date.now() - S.missWhy.at < 15 * 60000 && (!S.missWhy.sitId || S.missWhy.sitId === ms.sitId) ? S.missWhy.why : '';
        sig = 'out' + S.backBusy + (S.backBusy && S.backIn > 3000 ? Math.ceil(S.backIn / 1000) : '') + mw;
        var bk = key('pk-dark' + (S.backBusy ? ' is-busy' : ''), S.backBusy ? (S.backIn > 3000 ? 'Back in ' + mmss(S.backIn) : 'One moment…') : 'I’m back', imBack); bk.disabled = S.backBusy;
        /* sitting out after a hand whose cards I may still show: BOTH keys (the owner's recording, 12-06: only 'Show cards'
           stood there and the way back was gone until the next deal, which never came) */
        var showToo = S.canShow && S.player && S.player.canShowCards && S.player.canShowCards(S.table);
        if (showToo) {
          var sk2 = key('pk-quiet' + (S.showBusy ? ' is-busy' : ''), S.showBusy ? 'Showing…' : 'Show cards', showCards); sk2.disabled = !!S.showBusy;
          sk2.setAttribute('aria-label', 'Show your two cards to the table');
          sig += 'show' + S.canShow.handId + (S.showBusy ? 'b' : '');
        }
        var outWords = S.backErr || (mw === 'chain' ? 'You sat out the last hand: this page could not reach the chain in time to sign you in. Press I’m back to play the next one.'
          : mw === 'link' ? 'You sat out the last hand: this page lost the record it signs your hands with. Cash out and come back to play on.'
          : mw === 'slow' ? 'You sat out the last hand: this page did not sign you in within 15 seconds. A locked phone or a page in the background can’t. Press I’m back to play the next one.'
          : 'You are sitting out. The table deals you in again when you press I’m back.');
        var cbk = mw === 'link' ? key('pk-quiet', 'Cash out and come back', function () { openLeave(true); }) : null;
        kids = [line(outWords), cbk ? h('div', 'pk-act-b pk-k2', [cbk, bk]) : showToo ? h('div', 'pk-act-b pk-k2', [sk2, bk]) : h('div', 'pk-act-b pk-k1', bk)];
        sig += S.backErr ? 'e' : '';
      } else if (!inMine && !end) {
        /* a seat whose player is not connected deals nothing: say so (the owner: 'poker doesnt seem to be working') */
        var seated = S.snap.seats.filter(function (s) { return !s.free && !s.out && !s.leaving && big(s.stack) >= bb(); });
        var ready = seated.filter(function (s) { return s.online !== false; }).length, away = seated.length - ready;
        sig = 'wait' + (ready > 1) + away;
        var outs = S.snap.seats.filter(function (s) { return !s.free && s.out && !s.leaving && s.seat !== ms.seat; });
        var comeBack = h('div', 'pk-act-b pk-k1', key('pk-quiet', 'Cash out and come back', function () { openLeave(true); }));
        if (ms.online === false && S.conn === 'on') {
          /* THE TABLE DOES NOT COUNT THIS PAGE FOR THE SEAT, so it would never deal it in (and cashes it out after its
             wait). This page holds the seat's key: it links the seat again by itself. Another page's key holds it: say
             so. Either way the way out stays under the words. */
          var mineKey = !!(S.player && String(ms.key || '').toLowerCase() === String(S.player.sessionAddress || '').toLowerCase());
          if (mineKey) relink();
          sig = 'unlinked' + (mineKey ? 'k' : '') + (S.relinkBusy ? 'b' : '');
          kids = [line(!mineKey ? 'Your seat is played from another page of this wallet, which is not connected, so the table is not dealing you in.'
            : S.relinkBusy ? 'Your seat lost its connection to this page. Connecting it again…' : 'Your seat is not connected to this page, so the table is not dealing you in.'), comeBack];
        } else if (stakeOut(ms)) {
          /* the owner, 2026-12-09: "it just happened last 2 hands that people won big and got kicked": the bigger of two
             stacks over the limit sat out under "You are in the next hand", then "The next hand has not started yet" */
          var lim = stakeLimit(), limTxt = lim > 0n ? usd(lim) : 'this table\u2019s limit';
          sig = 'stake' + lim;
          kids = [line('You sit this hand out: two stacks here are over ' + limTxt + ' and only one can be dealt in at this table, so the bigger one waits. You\u2019re back in once one of them drops under ' + limTxt + '.'), comeBack];
        } else {
          /* (the owner, 2026-12-08: "there a cash out and come back button that pops up every once in awhile", "kinda
             bearish there": the way out shows only when the wait is long, never in the pause between two hands) */
          /* (2026-12-09, "will it fix the thing where it makes yuou press the cash out ad come back button": a hand
             played by the others is no stuck table, so the 45 s count runs only while no hand is in play) */
          var playing = handInPlay();
          if (playing) { S.waitSince = 0; if (ready > 1) { S.waitHands = S.waitHands || {}; S.waitHands[Number(S.snap.hand.handId)] = 1; } }
          else if (ready > 1 && !S.waitSince) S.waitSince = Date.now();
          /* the fail-safe stays for a seat the table keeps passing over: three hands dealt without it (not a big-blind wait) */
          var skipped = S.waitHands ? Object.keys(S.waitHands).length : 0;
          var stuckIdle = ready > 1 && !playing && !!S.waitSince && Date.now() - S.waitSince > 45000;
          var stuckSkipped = ready > 1 && skipped >= 3 && S.blindWaitTold !== S.table;
          var stuck = stuckIdle || stuckSkipped;
          waiting = ready > 1 && !playing; waitingAny = ready > 1;
          sig += stuckIdle ? 's' : stuckSkipped ? 'k' : playing ? 'p' : '';
          kids = [line(stuckIdle ? 'The next hand has not started yet. You can cash out and come back.' : stuckSkipped ? 'The table has not dealt you in for a few hands. You can cash out and come back.' : ready > 1 && playing ? 'A hand is being played. You are in the next one.' : ready > 1 ? 'You are in the next hand' : outs.length ? 'Waiting for ' + nameOf(outs[0].player) + ' to come back (sitting out)' : away ? 'Waiting for another player. The other seat is away.' : 'Waiting for another player')];
          /* THE FAIL-SAFE (the owner, 2026-12-07: "if the player has a "you will join next hand" message on screen he can
             be promoted to cashout and come back again"): a seat waiting to be dealt in has its way out right under those
             words. No hand of its own is running, so the stack is paid at once; the sheet that says it is paid then
             offers the seat again first. */
          if (stuck) kids.push(comeBack);
        }
      }
    }
    else if (S.sitBusy) { sig = 'sit' + S.sitBusy; kids = [line(S.sitBusy)]; }
    else if (S.orphan && me < 0) {
      sig = 'orphan' + S.orphan.stack + S.leaving;
      kids = S.leaving ? [line('Paying you out…')] : [line('This wallet sat down here in another browser. Its chips are yours to take back.'), h('div', 'pk-act-b pk-k1', key('pk-quiet', ['Take ', h('b', null, usd(S.orphan.stack)), ' back'], openLeave))];
    }
    else if (me < 0 && S.snap && S.snap.seats.every(function (s) { return !s.free; })) {
      sig = 'full';
      kids = [line('This table is full'), h('div', 'pk-act-b pk-k1', key('pk-quiet', 'Find me a seat', function () { S.play = true; S.pick = -1; openSit(); }))];
    }
    if (!waiting) S.waitSince = 0;
    if (!waitingAny) S.waitHands = null;
    var wasRaising = !!(el.fit && el.fit.classList.contains('pk-raising'));
    a.classList.toggle('is-raise', raising); if (el.fit) el.fit.classList.toggle('pk-raising', raising);
    if (T() && el.fit && wasRaising !== raising) fit();      /* (a tournament table makes room for the raise panel: fit) */
    if (a._sig === sig && sig) return;
    a._sig = sig; a.textContent = ''; add(a, kids);
  }
  /* the seat's key is this page's, but the table does not count this connection for it: log in again (at most every 15 s) */
  function relink() {
    var p = S.player;
    if (!p || S.conn !== 'on' || S.relinkBusy || Date.now() - (S.relinkAt || 0) < 15000) return;
    S.relinkBusy = true; S.relinkAt = Date.now();
    setTimeout(function () {
      Promise.resolve().then(function () { return p.login(); }).then(function () { S.relinkBusy = false; render(); }, function () { S.relinkBusy = false; render(); });
    }, 0);
  }
  /* my seat left the table and this page was not told (it was not connected to the seat): treated as unseated */
  function seatGone() {
    var me = mySeat(), st = sitting();
    if (me < 0 || !st || mySnap() || !S.snap || S.leaving || S.mineSeen == null || st.sitId !== S.mineSeen) return;
    S.mineSeen = null;
    if (S.player) S.player.sittings.delete(S.table);
    onUnseated({ table: S.table });
  }
  function imBack() {
    if (S.backBusy || !S.player) return;
    S.backBusy = true; S.backErr = ''; paintAct();
    /* a seat that missed its turn waits a little before it is dealt again, longer the more often it happened: the
       table says how long, and the key counts it down */
    var p = S.player, t = S.table, until = Date.now() + 15 * 60000;
    (function again() {
      p.sitIn(t).then(function () { S.backBusy = false; S.backIn = 0; S.backUntil = 0; render(); }, function (e) {
        if (S.player === p && e && e.code === 'too_soon' && Date.now() < until) {
          var wait = Math.max(300, Number(e.retryMs) || 1000);
          S.backIn = wait; S.backUntil = Date.now() + wait; paintAct();
          setTimeout(again, Math.min(wait + 100, 5000));
        } else {
          S.backBusy = false; S.backIn = 0; S.backUntil = 0;
          /* never a dead key: a seat the server will not take from this page is shown as what it is */
          if (S.player === p && e && (e.code === 'wrong_key' || e.code === 'not_seated')) { p.sittings.delete(t); findOrphan(p); readOwn(); }
          else if (S.player === p) S.backErr = 'Could not deal you back in: ' + String(plainError(e)).replace(/\.$/, '') + '. Press I’m back to try again.';
          render();
        }
      });
    })();
  }
  /* the answer I gave at this spot, sent to the chain by my own wallet (answerTimeout): it needs gas */
  function answerOnChain() {
    var p = S.player, a = S.lastAct;
    if (!p || !a || S.answer === 'busy') return;
    S.answer = 'busy'; paintAct();
    needWallet(function () {}).then(function () { return p.answerOnChain(S.table, a.kind, a.amount); }).then(function () {
      if (S.lastAct === a) { S.answer = 'done'; paintAct(); }
    }, function (e) { if (S.lastAct === a) { S.answer = (e && e.quiet) || WALLET.rejected(e) ? '' : 'failed'; a.at = Date.now() - 2001; paintAct(); } });
  }
  /* exit(table, seat) by my own wallet, when the wait after a leave on chain is over */
  function takeStack() {
    var p = S.player, own = S.own;
    if (!p || !own || S.exitBusy) return;
    S.exitBusy = true; S.balBefore = S.bal; paintAct();
    needWallet(function () {}).then(function () { return p.exitOnChain(own.table); }).then(function () {
      S.exitBusy = false; S.walletLeft = false; S.own = null; S.orphan = null;
      readBalance().then(leftSheet); readOwn();
    }, function (e) { S.exitBusy = false; render(); if (!(e && e.quiet) && !WALLET.rejected(e)) notice('Leave table', plainError(e)); });
  }

  /* ---- the clock's words, the announcement watch, what goes stale ---- */
  function tick() {
    var ck = clock(), me = mySeat();
    if (ck && S.clockKey !== ck.key + ck.phase) { S.clockKey = ck.key + ck.phase; render(); }
    if (!ck && S.clockKey) { S.clockKey = ''; }
    var c = $('pkClk'); if (c && ck && ck.seat === me) txt(c, mmss(ck.left));
    if (T()) paintStrip();                                  /* (the time to the next level counts down) */
    if (ck && ck.seat !== me && me >= 0) paintAct();      /* the waiting line counts down (its sig changes once a second) */
    /* THE CHAIN IS ASKED BY THIS PAGE ITSELF whether my clock was called, whenever it is in a hand: from its own
       checked view of the hand, whatever the game server says or does not say about whose turn it is. Every three
       seconds while its own view says it is my turn (or a notice runs), every six otherwise. */
    var hv = S.hand && S.hand.me >= 0 && !S.end && !S.hand.view.over ? S.hand.view : null;
    if (S.player && hv) {
      var mineNow = hv.toAct === me || !!S.notice;
      if (Date.now() - S.lastPoll > (mineNow ? 3000 : 6000)) {
        S.lastPoll = Date.now();
        S.player.pollAnnouncements(S.table, S.fromBlock).catch(function () {});
        if (S.notice || Date.now() - S.chainAt > 20000) readChainTime();
      }
    }
    /* an answer the table has not taken, a wait that counts down, a leave on chain whose time comes */
    if (S.lastAct && S.notice && S.notice.seat === me) paintAct();
    if (S.backBusy && S.backUntil) { var bi = Math.max(0, S.backUntil - Date.now()); if (Math.ceil(bi / 1000) !== Math.ceil(S.backIn / 1000)) { S.backIn = bi; paintAct(); } }
    if (S.waitSince) paintAct();
    if (S.own && S.own.leaving) { paintAct(); if (SHEETS.walletTick) SHEETS.walletTick(); }
    if (S.acct && S.player && (S.conn === 'down' || S.conn === 're' || S.walletLeft || (S.own && S.own.leaving)) && Date.now() - S.ownAt > (S.walletLeft ? 5000 : 12000)) readOwn();
    if (S.end && !S.hand_keep && S.snap && !S.snap.hand && Date.now() - S.endAt > 8000) { S.end = null; S.hand = null; render(); }
  }

  /* fit the stage to the room there is */
  function fit() {
    var w = el.fit.clientWidth, hh = el.fit.clientHeight, big2 = wide();
    /* phone: the Invite / Cash out keys get their own strip under the table, never over the seats. A tournament table has
       no such keys, so the strip is there only while the raise panel is open: the panel (box, keys, slider) is taller than
       the keys' place and reaches up into it, and the table makes room so it never covers your plate and clock */
    if (!big2 && (!T() || el.fit.classList.contains('pk-raising'))) hh -= 56;
    var s = big2 ? Math.min(1, w / 1320, hh / 648) : Math.min(1, w / 390, (hh + 6) / 606);
    el.stage.style.setProperty('--pk-s', Math.max(0.5, s).toFixed(4));
    if (S.wasWide !== big2) { S.wasWide = big2; }
  }

  /* =====================================================================================================================
     THE SHEETS
     ===================================================================================================================== */
  function sheetOf(name, title) { var sh = SHEETS[name] || (SHEETS[name] = PK.sheet(name)); SHEETS.repaint = null; return sh.set(title); }
  function closeAll() { Object.keys(SHEETS).forEach(function (k) { if (SHEETS[k] && SHEETS[k].close && SHEETS[k].isOpen) SHEETS[k].close(); }); }
  function rows(list) { var r = h('div', 'pk-rows'); list.forEach(function (x) { add(r, h('div', null, [h('span', null, x[0]), h('b', null, x[1])])); }); return r; }
  function sayOf(sh) { var p = h('p', 'pk-sheet-say'); p.setAttribute('role', 'status'); add(sh.foot, p); return function (words, bad) { txt(p, words || ''); p.classList.toggle('is-bad', !!bad); }; }
  function plainError(e) {
    var c = e && e.code;
    if (WALLET.rejected(e)) return 'You closed the request. Nothing was signed.';
    if (e && e.plain) return e.message;
    if (c === 'busy') return 'All tables are busy right now. Try again shortly.';
    if (c === 'already_hosting') return 'You already host a private game at this stake.';
    if (c === 'private' || c === 'bad_code') return 'This is an invite-only table: it needs its link.';
    if (c === 'locked') return 'The host closed this game to new players.';
    if (c === 'wrong_account') return 'Your wallet answered with another account. Switch it back and try again.';
    if (c === 'unfunded') return 'This wallet holds less than the smallest buy-in.';
    if (c === 'no_seat') return 'That seat was just taken. Try again.';
    if (c === 'already_seated') return 'You already sit at this table.';
    if (c === 'already_sitting') return 'Your seat is already on its way.';
    if (c === 'refused') return 'This wallet cannot be seated.';
    if (c === 'BuyInOutOfBounds') return 'That amount is outside the table’s buy-in.';
    if (c === 'OverMaxStack') return 'That would put your stack over the table’s limit. Nothing was added.';
    if (c === 'already_waiting') return 'A top-up is already on its way.';
    if (c === 'too_many' || c === 'busy') return 'Too many requests just now. Try again in a minute.';
    if (c === 'closed') return 'The connection dropped. Try again.';
    if (c === 'PullFailed') return 'The chips could not be taken from your wallet. Check its USDC and try again.';
    /* a tournament room's refusals */
    if (c === 'LevelClosed' || c === 'NoSuchLevel') return 'This tournament takes no new players right now.';
    if (c === 'WrongPrice') return 'The price of this tournament just changed. Close this and open it again.';
    if (c === 'AlreadyEntered') return 'This wallet already has its seat in this tournament.';
    if (c === 'NotQueue') return 'The tournament has started: there is no leaving it now.';
    if (c === 'NotSeated') return 'This wallet has no seat here.';
    return 'That did not go through. Nothing was taken. Try again.';
  }
  /* an amount picker: the big number, the slider, four keys. Returns { box, get } */
  function amountPicker(min, max, start, onChange) {
    var val = start, box = h('div'), bigB = h('b'), bbI = h('i'), kn = h('span', 'pk-kn'), fill = h('u'), range = h('input'), keysRow = h('div', 'pk-chipsrow'), keys = [];
    range.type = 'range'; range.min = '0'; range.max = '1000'; range.step = '1'; range.setAttribute('aria-label', 'Amount');
    var unit = 1000000n;                         /* whole dollars */
    var set = function (x, fromRange) {
      val = x < min ? min : x > max ? max : x;
      var t = max > min ? Number((val - min) * 1000n / (max - min)) / 10 : 100;
      txt(bigB, usd(val)); txt(bbI, (Number(val * 10n / bb()) / 10).toString().replace(/\.0$/, '') + ' big blinds');
      kn.style.left = t + '%'; fill.style.width = t + '%'; if (!fromRange) range.value = String(Math.round(t * 10));
      range.setAttribute('aria-valuetext', usd(val));
      keys.forEach(function (k) { var on = k._v === val; k.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      if (onChange) onChange(val);
    };
    range.addEventListener('input', function () { var x = Number(range.value); set(x >= 1000 ? max : ((min + (max - min) * BigInt(x) / 1000n) / unit) * unit, true); });
    var marks = [min, min + (max - min) / 6n, min + (max - min) * 7n / 12n, max].map(function (x, i) { return i === 0 || i === 3 ? x : (x / unit) * unit; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
    marks.forEach(function (x) { var k = btn('sm-btn', usdTrim(x), function () { set(x); }); k._v = x; keys.push(k); add(keysRow, k); });
    add(box, [h('div', 'pk-big', [bigB, bbI]), h('div', 'pk-slide', [h('span', 'pk-tr', fill), kn, range]), keysRow]);
    set(val);
    return { box: box, get: function () { return val; }, set: set, marks: marks };
  }

  /* ---- sit down ---- */
  function openSit() {
    /* (never a second sheet while a buy-in is on its way: a second press would be a second buy-in) */
    if (!S.conf || S.conn !== 'on' || sitting() || S.flow) return;
    var sh = sheetOf('sit', 'Sit down'), min = big(S.conf.minBuyIn), max = big(S.conf.maxBuyIn), busy = false;
    SHEETS.sitOpen = true; sh.onClose = function () { SHEETS.sitOpen = false; if (!busy) { S.pick = -1; } render(); };
    if (S.privNew || (S.priv && S.priv.table === S.table)) add(sh.body, h('p', 'pk-sub pk-privwords', (S.privNew ? 'Your private game. ' : '') + PK.PRIVATE_WORDS));
    add(sh.body, h('p', 'pk-sub', (S.conf.tableChoice !== true || (S.play && S.pick < 0) ? PK.stakes(S.conf.smallBlind, S.conf.bigBlind) : tableTitle() + ' · ' + PK.stakes(S.conf.smallBlind, S.conf.bigBlind)) + ' · bring ' + usdTrim(min) + ' to ' + usdTrim(max)));
    var start = min + (max - min) * 7n / 12n; start = (start / 1000000n) * 1000000n;
    var go = btn('sm-btn is-primary', ''), walletB = h('b', null, '$—'), pick = amountPicker(min, max, start, function () { paint(); });
    var say;
    function paint() {
      var amt = pick ? pick.get() : start, known = S.acct && S.bal != null;
      txt(walletB, !S.acct ? 'Not connected' : known ? usd(S.bal) : '$—');
      if (busy) return;
      go.disabled = false;
      if (!WALLET.who() || WALLET.who().account !== S.acct || !S.acct) txt(go, 'Connect your wallet to sit');
      else if (known && S.bal < min) { txt(go, 'Add money to sit'); if (say) say('Your wallet holds less than the smallest buy-in here.'); }
      else if (known && S.bal < amt) { txt(go, 'Sit with ' + usd(amt)); go.disabled = true; if (say) say('Your wallet holds ' + usd(S.bal) + '.'); }
      else { txt(go, 'Sit with ' + usd(amt)); if (say) say(''); }
    }
    add(sh.body, [pick.box, rows([['Your wallet', walletB]])]);
    add(sh.foot, go); say = sayOf(sh);
    SHEETS.repaint = paint;
    go.addEventListener('click', function () {
      if (busy) return;
      var amt = pick.get(), who = WALLET.who();
      if (who && who.account === S.acct && S.bal != null && S.bal < min) { location.href = 'flip.html?add=1'; return; }
      busy = true; S.flow = true; go.classList.add('is-busy'); say('');
      var step = function (w) { txt(go, w); };
      /* where: the table and seat on screen when the level lets a table be chosen by hand; else the server seats (Play) */
      var choose = S.conf.tableChoice === true;
      var want = { seat: choose ? S.pick : -1, play: !choose || (S.play && S.pick < 0), table: S.table };
      if (S.priv && S.priv.table === S.table) want = { seat: -1, play: false, table: S.table };      /* a private table: this one, by its code */
      Promise.resolve().then(function () {
        if (who && who.account === S.acct) return who;
        step('Opening your wallet…');
        return WALLET.connect({ onStep: function (st2, name) { step(st2 === 'chain' ? 'Switching network…' : 'Confirm in ' + name + '…'); } });
      }).then(function (w) {
        if (!w) throw Object.assign(new Error('closed'), { quiet: true });
        /* a wallet that was just connected: the sheet shows what it holds, and the next press sits */
        var fresh = !who || who.account !== S.acct;
        var ready = w.account !== S.acct || !S.player ? (step('Connecting…'), useAccount(w.account).then(function () { return readBalance(); })) : Promise.resolve();
        return ready.then(function () { if (fresh && !sitting()) throw Object.assign(new Error('connected'), { quiet: true }); return w; });
      }).then(function (w) {
        if (S.conn !== 'on' || !S.player) throw Object.assign(new Error('The table is not answering. Try again.'), { plain: true });
        if (sitting()) { throw Object.assign(new Error('seated'), { quiet: true, done: true }); }
        if (S.bal != null && S.bal < amt) throw Object.assign(new Error(S.bal < min ? 'Your wallet holds less than the smallest buy-in here.' : 'Your wallet holds ' + usd(S.bal) + '. Pick a smaller amount.'), { plain: true });
        var p = S.player, name = w.name;
        /* 1: the playing session (asked once; later buy-ins and every action need no wallet) */
        return p.read.sessions(p.address).then(function (s) {
          var ok = s.key === p.sessionAddress && s.expiry > p.now() + 900 && s.stakeLeft >= amt;
          if (ok) return p.loggedIn ? null : p.login();
          /* the session the wallet signs: exactly this buy-in, for twelve hours (never the table's maximum on top: the
             owner, 2026-12-09, "an additional signature which asks me to send the maximum buy in ... shouldn't happen") */
          var cap = amt;
          step('Confirm in ' + name + '…'); say('First, ' + name + ' asks you to start a playing session for your ' + usd(cap) + ' buy-in, for 12 hours. It is a signature, not a payment.');
          return p.ensureSession(cap, 43200);
        }).then(function () {
          /* 2: the chips. Within the spending cap this wallet already gave the table: no signature at all. Else one permit
             (no approve transaction, no gas) for a standing cap of CAP_BUYINS table maximums */
          return allowanceOf(p.address);
        }).then(function (allowed) {
          S.sitBusy = 'Taking your seat…';
          var o = { permit: !(allowed >= amt) };
          if (o.permit) {
            var standing = big(S.conf.maxBuyIn) * CAP_BUYINS;
            o.permitValue = standing > amt ? standing : amt;
            step('Confirm in ' + name + '…'); say('Now ' + name + ' asks you to let this table take up to ' + usdTrim(o.permitValue) + ' of your USDC: this buy-in and your next ones here, so it doesn\u2019t ask at every buy-in. It is a signature, with no gas.');
          }
          if (!want.play) { o.table = want.table; if (want.seat >= 0) o.seat = want.seat; }
          var t = o.permit ? null : setTimeout(function () { step('Taking your seat…'); say(''); }, 50);
          if (o.permit) S.afterSign = function () { step('Taking your seat…'); say(''); };
          /* a host: the server opens the private table now, at the sit (never at a mere press), and holds a seat there */
          var opened = S.privNew && !want.play ? Promise.resolve() : S.privNew ? (step('Opening your table…'), p.request({ t: 'private_open' }).then(function (r) {
            S.privNew = false; S.priv = { table: r.table, locked: false, host: S.acct }; S.privCode = r.code;
            p.request({ t: 'unwatch', table: S.table }).catch(function () {}); setTable(r.table);
            try { history.replaceState(history.state, '', 'poker-table.html?s=' + encodeURIComponent(S.level.id) + '&t=' + r.table + '&k=' + r.code); } catch (e) { /* the address stays */ }
            o.table = r.table; o.seat = r.seat;
          })) : Promise.resolve();
          /* a guest: the code once more with this wallet signed in (the seat is held only for a wallet let in) */
          if (!S.privNew && S.priv && S.priv.table === S.table && S.privCode) opened = opened.then(function () { return p.request({ t: 'private_join', table: S.table, code: S.privCode }); });
          return opened.then(function () { return p.sit(amt, o); }).finally(function () { clearTimeout(t); S.afterSign = null; });
        }).then(function (sit) {
          if (S.player !== p) return;
          saveStore(); S.play = false; S.pick = -1;
          /* AUTO CASH-OUT: one more signature (no gas): a leave the table keeps and uses only when you go */
          if (autocashHere()) { step('Confirm in ' + name + '…'); say('One more signature, no gas: cash me out automatically if I leave.'); return holdLeave(p, sit.table).then(function () { return sit; }); }
          return sit;
        }).then(function (sit) {
          if (!sit || S.player !== p) return;
          if (sit.table !== S.table) { p.request({ t: 'unwatch', table: S.table }).catch(function () {}); setTable(sit.table); }
          else setTable(S.table);                       /* (the address says this table, and a private table's code) */
        });
      }).then(function () {
        busy = false; S.flow = false; S.sitBusy = ''; go.classList.remove('is-busy'); sh.close(); readBalance(); render();
      }, function (e) {
        busy = false; S.flow = false; S.sitBusy = ''; go.classList.remove('is-busy');
        if (e && e.done) { sh.close(); render(); return; }
        paint(); if (!(e && e.quiet)) say(plainError(e), true); render();
      });
    });
    paint(); if (S.acct && S.bal == null) readBalance();
    sh.open(); render();
  }

  /* ---- the menu ---- */
  /* the public table's invite: its link, copied (the Menu's row and the Invite key in the table's corner) */
  function copyInvite() {
    if (!S.table || !S.level) return;
    var url = location.origin + location.pathname.replace(/[^/]*$/, '') + 'poker-table.html?s=' + encodeURIComponent(S.level.id) + '&t=' + S.table;
    var done = function () { notice('Link copied', 'Your friend opens this table with it and can watch. Seats are given by the table: when they press Play they sit at a table of this stake with a free seat, often this one but not always.'); };
    try { navigator.clipboard.writeText(url).then(done, function () { window.prompt('Copy this link', url); }); } catch (e) { window.prompt('Copy this link', url); }
  }
  /* the owner, 2026-12-06: "put the invite button on the table in the corner" */
  function inviteKey() {
    if (!el.fit || document.getElementById('pkInvite')) return;
    var k = h('button', 'pk-key pk-invitekey', 'Invite a friend'); k.id = 'pkInvite'; k.type = 'button';
    k.setAttribute('aria-label', 'Invite a friend to this table');
    k.addEventListener('click', function () { if (S.priv && S.priv.table === S.table) openInvite(); else copyInvite(); });
    el.fit.appendChild(k);
  }
  /* the owner, 2026-12-06: "withdrawing money is confusing make it easy": ONE key on the table, there whenever this
     wallet has a seat: Cash out (the stack, to the wallet; one signature, no gas) */
  function cashKey() {
    if (!el.fit) return;
    var k = document.getElementById('pkCash'), on = !T() && mySeat() >= 0 && !!mySnap() && !S.leaving;
    if (!k) {
      k = h('button', 'pk-key pk-cashkey', 'Cash out'); k.id = 'pkCash'; k.type = 'button';
      k.addEventListener('click', function () { openLeave(); });
      el.fit.appendChild(k);
    }
    k.hidden = !on;
    if (on && S.cashAsk) { S.cashAsk = false; setTimeout(openLeave, 350); }
    if (on) { var w = 'Cash out ' + usd(liveStack()); if (k.textContent !== w) k.textContent = w; }
  }
  function openMenu() {
    var sh = sheetOf('menu', 'Menu'), list = h('nav', 'sm-menu'), ms = mySnap(), seated = mySeat() >= 0 && ms;
    var go = function (fn) { return function () { sh.close(); setTimeout(fn, 180); }; };
    add(list, [btn(null, 'Hand history', go(openHistory)), T() ? null : historyLink(null, ['Full hand history', h('i', null, 'every hand at this stake')], sh), btn(null, 'Your stats', go(openStats)), btn(null, 'Verify this hand\u2019s fairness', go(function () { openCheck(S.hist[0] || null); }))]);
    if (S.snap && S.snap.dealers && S.snap.dealers.length) add(list, btn(null, ['Dealers', h('i', null, PK.dealtBy(S.snap.dealers, S.poker))], go(openDealers)));
    if (seated && !T()) add(list, btn(null, 'Top up', go(openTopUp)));
    if (T() && tq()) add(list, btn(null, ['Players and prizes', h('i', null, tq().state === 'queue' ? tq().entered + ' of ' + tq().seats + ' seated' : tq().left + ' of ' + tq().entered + ' left')], go(openStanding)));
    /* INVITE: a link to this very table (it opens it to watch; seats are given by the server, which may seat a friend at
       another table of this stake: naming a table to sit at is the server's POKER_TABLE_CHOICE, off for public tables) */
    if (S.priv && S.priv.table === S.table) add(list, btn(null, ['Invite', h('i', null, 'your private game\u2019s link')], go(openInvite)));
    else if (S.table && !T()) add(list, btn(null, ['Invite a friend', h('i', null, 'copy a link to this table')], function () { sh.close(); copyInvite(); }));
    if (S.acct && NAMES) add(list, btn(null, ['Your name', h('i', null, NAMES.peek(S.acct) || 'not set')], go(function () { PK.openName(NAMES, S.acct, function () { render(); }); })));
    if (chatServer() && CHAT) add(list, btn(null, ['Chat', h('i', null, window.ConfettiChat.isOff() ? 'off · turn on' : 'on · turn off')], function () { CHAT.setOff(!window.ConfettiChat.isOff()); sh.close(); }));
    add(list, btn(null, ['Table look', h('i', null, (PK.look() === 'night' ? 'Night' : 'Coffee') + ' · ' + (PK.deck() === 'four' ? 'four colour' : 'two colour'))], go(openLook)));
    if (seated && !T()) { add(list, h('hr')); add(list, btn(null, ['Cash out', h('i', null, usd(liveStack()) + ' back to your wallet')], go(openLeave))); }
    /* always there for a wallet with a seat: leaving needs nobody but the chain */
    if (!T() && S.acct && ((seated && S.conn !== 'on') || (!seated && (S.orphan || S.own)))) { if (!seated) add(list, h('hr')); add(list, btn(null, ['Leave with your wallet', h('i', null, 'if the table does not answer')], go(openWalletLeave))); }
    /* a tournament's queue: the seat can be given back with nobody's help but the chain's */
    if (T() && S.acct && tq() && tq().state === 'queue' && S.snap.seats.some(function (s) { return !s.free && s.player === S.acct; })) { add(list, h('hr')); add(list, btn(null, ['Leave with your wallet', h('i', null, 'if the table does not answer')], go(openWalletLeaveQueue))); }
    add(sh.body, list);
    sh.open();
  }
  /* ---- a private game's link: copied by anyone let in; the host locks the game or makes a new link ---- */
  function openInvite() {
    var sh = sheetOf('invite', 'Invite to your private game'), p = S.player, say = sayOf(sh);
    var linkOf = function (c) { return location.origin + location.pathname.replace(/[^/]*$/, '') + 'poker-table.html?s=' + encodeURIComponent(S.level.id) + '&t=' + S.table + '&k=' + c; };
    var box = h('p', 'pk-invite-link', S.privCode ? linkOf(S.privCode) : '…');
    add(sh.body, [h('p', 'pk-sub', PK.PRIVATE_WORDS), box]);
    var copy = btn('sm-btn is-primary', 'Copy the link', function () {
      try { navigator.clipboard.writeText(box.textContent).then(function () { say('Copied. Send it to your friends.'); }, function () { say('Select the link above and copy it.'); }); } catch (e) { say('Select the link above and copy it.'); }
    });
    add(sh.foot, copy);
    p.request({ t: 'private_info', table: S.table }).then(function (r) {
      S.privCode = r.code; S.priv.locked = !!r.locked; S.priv.host = r.host; txt(box, linkOf(r.code));
      if (r.host !== S.acct) return;
      var lock = btn('sm-btn', r.locked ? 'Open the game to new players' : 'Lock the game (nobody new)', function () {
        p.request({ t: 'private_lock', table: S.table, locked: !S.priv.locked }).then(function (x) { S.priv.locked = x.locked; txt(lock, x.locked ? 'Open the game to new players' : 'Lock the game (nobody new)'); say(x.locked ? 'Locked: nobody new can sit. Seats taken stay.' : 'Open again to people with the link.'); }, function (e) { say(plainError(e), true); });
      });
      var fresh = btn('sm-btn', 'Make a new link (the old one stops working)', function () {
        p.request({ t: 'private_newcode', table: S.table }).then(function (x) { S.privCode = x.code; txt(box, linkOf(x.code)); say('A new link. The old one no longer opens this table; seats taken stay.'); }, function (e) { say(plainError(e), true); });
      });
      add(sh.foot, [lock, fresh]);
    }, function (e) { say(plainError(e), true); });
    sh.open();
  }
  /* ---- who deals this table: the set the chain names (PokerTable2.dealersOf), each dealer's bond at the book ---- */
  function openDealers() {
    var sn = S.snap, sh = sheetOf('dealers', 'Dealers'), list = h('ul', 'pk-steps pk-dealers');
    if (!sn || !sn.dealers) { add(sh.body, h('p', 'pk-empty', 'Not known yet.')); sh.open(); return; }
    var house = PK.houseDealt(sn.dealers, S.poker);
    add(sh.body, h('p', 'pk-sub', PK.dealtBy(sn.dealers, S.poker) + '.'));
    sn.dealers.forEach(function (d, i) {
      var bond = d.bond != null && !noBond() ? ' · bond ' + usd(big(d.bond)) : '';
      add(list, h('li', null, [h('b', null, 'Dealer ' + (i + 1) + ' '), h('span', 'pk-raw', short(d.signer)), h('em', null, bond)]));
    });
    add(sh.body, list);
    add(sh.body, h('p', 'pk-sub', 'Each deck is shuffled by every dealer of this table in turn, and a card opens only with every dealer\u2019s part. This page checks every part against the dealer\u2019s key on chain before it shows you a card.'));
    if (S.poker.explorer && S.level.contract) { var a = PK.link('sm-btn is-ghost', 'See the table on chain', S.poker.explorer + '/address/' + S.level.contract); a.target = '_blank'; a.rel = 'noopener'; add(sh.foot, a); }
    add(sh.foot, btn('sm-btn', 'Close', function () { sh.close(); }));
    sh.open();
  }
  function liveStack() { return liveStack0(); }
  function liveStack0() {
    var ms = mySnap(), hand = S.hand;
    if (hand && hand.me >= 0 && hand.view.state) return S.end ? S.end.stacks[hand.me] : hand.view.state.stack[hand.me];
    return ms ? big(ms.stack) : 0n;
  }

  /* ---- top up ---- */
  function openTopUp() {
    var ms = mySnap(); if (!ms || !S.conf) return;
    if (S.topupPending) { notice('Top up', 'Your top-up of ' + usd(S.topupPending) + ' is on its way. It arrives when the hand in play is over.'); return; }
    var sh = sheetOf('topup', big(ms.stack) < bb() ? 'Out of chips' : 'Top up'), max = big(S.conf.maxBuyIn), stack = liveStack(), room = max - stack, busy = false;
    var low = bb() > room ? room : bb();
    if (stack < bb()) { low = big(S.conf.minBuyIn) - stack; if (low > room) low = room; }
    if (room <= 0n) {
      add(sh.body, h('p', 'pk-sub', 'Your stack is at the table’s limit of ' + usdTrim(max) + '.'));
      add(sh.foot, btn('sm-btn', 'Close', function () { sh.close(); })); sh.open(); return;
    }
    add(sh.body, h('p', 'pk-sub', stack < bb() ? 'Your stack is too small to be dealt in. Add chips, or leave with what you have.' : 'Add chips to your stack. They arrive when the hand in play is over.'));
    var walletB = h('b', null, S.bal == null ? '$—' : usd(S.bal)), go = btn('sm-btn is-primary', ''), say, left = false;
    var pick = amountPicker(low, room, room, function (v2) { if (!busy) { txt(go, 'Add ' + usd(v2)); go.disabled = S.bal != null && S.bal < v2; } });
    add(sh.body, [pick.box, rows([['Your stack', usd(stack)], ['Your wallet', walletB]])]);
    add(sh.foot, go);
    if (stack < bb()) add(sh.foot, btn('sm-btn is-ghost', 'Cash out', function () { sh.close(); setTimeout(openLeave, 180); }));
    say = sayOf(sh);
    SHEETS.repaint = function () { txt(walletB, S.bal == null ? '$—' : usd(S.bal)); if (!busy) pick.set(pick.get()); };
    go.addEventListener('click', function () {
      if (busy) return;
      var amt = pick.get(), p = S.player;
      busy = true; go.classList.add('is-busy'); say('');
      needWallet(function (w) { txt(go, w); }).then(function (w) {
        txt(go, 'Confirm in ' + w.name + '…'); say(w.name + ' asks you to bring ' + usd(amt) + ' to the table. It is a signature, with no gas.');
        /* a top-up waits for the end of the hand in play: the sheet says so and gets out of the way */
        S.onQueued = function () { S.onQueued = null; txt(go, 'Arrives after this hand'); say(''); setTimeout(function () { if (busy) { left = true; sh.close(); } }, 1100); };
        return p.read.sessions(p.address).then(function (s) {
          if (s.key === p.sessionAddress && s.expiry > p.now() + 900 && s.stakeLeft >= amt) return null;
          say('First, ' + w.name + ' asks you to renew your playing session for this ' + usd(amt) + ', for 12 hours. It is a signature, not a payment.');
          return p.ensureSession(amt, 43200).then(function () { say(w.name + ' asks you to bring ' + usd(amt) + ' to the table. It is a signature, with no gas.'); });
        }).then(function () { return allowanceOf(p.address); }).then(function (allowed) {
          /* within the spending cap the wallet already gave: no signature at all */
          var permit = !(allowed >= amt);
          if (!permit) { txt(go, 'Adding ' + usd(amt) + '…'); say(''); }
          S.topupPending = amt; return p.topUp(S.table, amt, { permit: permit });
        });
      }).then(function () { busy = false; S.onQueued = null; S.topupPending = null; go.classList.remove('is-busy'); if (!left) sh.close(); readBalance(); render(); }, function (e) {
        busy = false; S.onQueued = null; S.topupPending = null; go.classList.remove('is-busy'); render();
        if (left) { if (!(e && e.quiet)) notice('Top up', 'Your top-up of ' + usd(amt) + ' did not go through. ' + plainError(e)); return; }
        pick.set(pick.get()); if (!(e && e.quiet)) say(plainError(e), true);
      });
    });
    readBalance(); sh.open();
  }
  /* one plain thing to tell, in a sheet of its own */
  function notice(title, words) {
    var sh = sheetOf('notice', title);
    add(sh.body, h('p', 'pk-sub', words));
    add(sh.foot, btn('sm-btn', 'Close', function () { sh.close(); }));
    sh.open();
  }
  /* the wallet that owns this seat, connected and on the right account */
  function needWallet(step) {
    var who = WALLET.who();
    if (who && who.account === S.acct) return Promise.resolve(who);
    step('Opening your wallet…');
    return WALLET.connect({ note: 'Connect the wallet you sat down with (' + S.acct.slice(0, 6) + '…' + S.acct.slice(-4) + ').', onStep: function (st2, name) { step(st2 === 'chain' ? 'Switching network…' : 'Confirm in ' + name + '…'); } }).then(function (w) {
      if (!w) throw Object.assign(new Error('closed'), { quiet: true });
      if (w.account !== S.acct) throw Object.assign(new Error('That is another wallet. Switch to ' + S.acct.slice(0, 6) + '…' + S.acct.slice(-4) + ', the one you sat down with.'), { plain: true });
      return w;
    });
  }

  /* ---- leave ---- */
  /* whether the server says a hand is being played at this table now (with or without this seat) */
  function handInPlay() { return !!(S.snap && S.snap.hand); }
  function openLeave(comeBack) {
    comeBack = comeBack === true;      /* (true only from the fail-safe key; a click handler passes its event here) */
    var ms = mySnap(), orphan = !ms && S.orphan; if (!ms && !orphan) return;
    var liveStack = orphan ? function () { return S.orphan ? S.orphan.stack : 0n; } : liveStack0;
    var sh = sheetOf('leave', 'Cash out'), busy = false, inHand = !orphan && S.hand && S.hand.me >= 0 && !S.end;
    /* a hand played at this table without me: the table pays nobody until it ends (the owner, 2026-12-09: "why does it
       take longer to cash out on poker"), so the sheet says so instead of "now" */
    var lead = inHand ? 'You are in a hand. It is checked or folded for you from here, and your stack is paid to your wallet when the hand is over.'
      : !orphan && handInPlay() ? 'A hand is being played at this table. Your stack is paid to your wallet the moment it ends. One signature, no gas.'
      : 'Your stack goes back to your wallet now. One signature, no gas.';
    add(sh.body, [h('p', 'pk-sub', lead),
      rows([['You take back', usd(liveStack())], ['To', S.acct.slice(0, 6) + '…' + S.acct.slice(-4)]])]);
    var go = btn('sm-btn is-primary', 'Cash out ' + usd(liveStack())), say;
    add(sh.foot, [go, btn('sm-btn is-ghost', 'Stay', function () { sh.close(); })]); say = sayOf(sh);
    go.addEventListener('click', function () {
      if (busy) return;
      busy = true; go.classList.add('is-busy'); say('');
      var p = S.player, slow = null;
      needWallet(function (w) { txt(go, w); }).then(function (w) {
        txt(go, 'Confirm in ' + w.name + '…'); say(w.name + ' asks you to sign that you are leaving. No gas.');
        S.balBefore = S.bal; S.leaving = true; S.leftWith = liveStack(); S.comeBack = comeBack;
        /* the signed leave is handed to the table. When the table does not answer in a few seconds, the other way is
           offered: the same leave as a transaction of the wallet's own */
        return p.read.sessions(p.address).then(function (s) {
          var msg = { player: p.address, table: String(S.table), to: p.address, nonce: String(s.sigNonce), deadline: String(p.now() + 3600) };
          return p.ownSign(P.leaveDigest(p.domain, msg), 'Leave', p.domain, msg).then(function (g) {
            txt(go, 'Leaving…'); say('');
            slow = setTimeout(function () {
              if (!busy) return;
              say('The table is not answering. You can leave with your wallet instead.');
              if (!sh.foot.querySelector('.pk-wl')) { var wk = btn('sm-btn pk-wl', 'Leave with your wallet', function () { busy = false; S.leaving = false; sh.close(); setTimeout(openWalletLeave, 180); }); sh.foot.insertBefore(wk, sh.foot.children[1] || null); }
            }, 6000);
            return p.request({ t: 'leave', msg: msg, sig: g.sig });
          });
        }).then(function (out) { var st = p.sittings.get(S.table); if (st) st.leaving = true; return out; });
      }).finally(function () { clearTimeout(slow); }).then(function () {
        txt(go, 'Paying you out…'); say(!orphan && handInPlay() ? 'Paid the moment the hand being played here ends.' : '');
        if (S.pending) { var legal = S.pending.ctx.legal; act(legal.some(function (l) { return l.kind === R.CHECK; }) ? R.CHECK : R.FOLD); }
        render();
        if (orphan) (function wait(n) {         /* no seat of this page's to hear about: the server is asked until the seat is gone */
          PK.getJson(S.level.http + '/player/' + S.acct).then(function (info) {
            if (!(info.seats || []).some(function (x) { return x.table === orphan.table; })) { S.orphan = null; readBalance().then(leftSheet); }
            else if (n < 900) setTimeout(function () { wait(n + 1); }, 1000);
          }, function () { if (n < 900) setTimeout(function () { wait(n + 1); }, 1500); });
        })(0);
      }, function (e) {
        busy = false; S.leaving = false; S.comeBack = false; go.classList.remove('is-busy'); txt(go, 'Cash out ' + usd(liveStack())); if (!(e && e.quiet)) say(plainError(e), true);
      });
    });
    sh.open();
  }
  /* LEAVE WITH YOUR WALLET: leave(table), and when the wait is over exit(table, seat), as transactions of the wallet's
     own. It needs no game server; it needs gas. What it shows of the seat and of the time is read from the chain. */
  function openWalletLeave() {
    var p = S.player; if (!p || !S.acct) return;
    var sh = sheetOf('wleave', 'Leave with your wallet'), sub = h('p', 'pk-sub', 'Looking at the chain…'), box = h('div'), go = btn('sm-btn is-primary', ''), say, busy = false;
    go.hidden = true;
    add(sh.body, [sub, box]); add(sh.foot, [go, btn('sm-btn is-ghost', 'Close', function () { sh.close(); })]); say = sayOf(sh);
    sh.onClose = function () { SHEETS.walletTick = null; };
    var hours = function (sec) { var x = Math.round(sec / 360) / 10; return (x === 1 ? 'an hour' : x + ' hours'); };
    function paint() {
      var own = S.own; box.textContent = '';
      if (busy) return;
      if (!own) { txt(sub, 'This wallet has no seat at these tables.'); go.hidden = true; return; }
      go.hidden = false; go.disabled = false;
      if (!own.leaving) {
        txt(sub, 'This asks the chain directly, without the table. Your wallet sends the request itself, so it needs a little HYPE for gas. Your stack is then yours to take ' + hours(own.exitDelay) + ' later, or sooner if the table pays it.');
        add(box, rows([['You take back', usd(own.stack)], ['To', S.acct.slice(0, 6) + '…' + S.acct.slice(-4)]]));
        txt(go, 'Leave with your wallet');
      } else {
        var left = own.exitAt * 1000 - chainNow(), open = left <= 0;
        txt(sub, open ? 'The wait is over. Your wallet sends the request that pays your stack out; that needs a little HYPE for gas.' : 'You asked to leave. Your stack is yours to take when the wait is over, or sooner if the table pays it.');
        add(box, rows(open ? [['You take back', usd(own.stack)], ['To', S.acct.slice(0, 6) + '…' + S.acct.slice(-4)]]
          : [['You take back', usd(own.stack)], ['Yours to take from', hhmm(own.exitAt * 1000 - (S.chainOff || 0))], ['Time left', hms(left)]]));
        txt(go, 'Take my stack back'); go.disabled = !open;
      }
    }
    SHEETS.walletTick = function () { if (sh.isOpen && !busy && S.own && S.own.leaving) paint(); };
    go.addEventListener('click', function () {
      if (busy || !S.own) return;
      var own = S.own, leaving = own.leaving;
      busy = true; go.classList.add('is-busy'); say('');
      needWallet(function (w) { txt(go, w); }).then(function (w) {
        txt(go, 'Confirm in ' + w.name + '…');
        S.balBefore = S.bal;
        return leaving ? p.exitOnChain(own.table) : p.leaveOnChain(own.table);
      }).then(function () {
        busy = false; go.classList.remove('is-busy');
        if (leaving) { S.walletLeft = false; S.own = null; S.orphan = null; sh.close(); readBalance().then(leftSheet); readOwn(); return null; }
        S.walletLeft = true; S.leaving = true;
        if (S.pending) { var legal = S.pending.ctx.legal; act(legal.some(function (l) { return l.kind === R.CHECK; }) ? R.CHECK : R.FOLD); }
        return readOwn().then(function () { paint(); render(); });
      }, function (e) {
        busy = false; go.classList.remove('is-busy'); paint();
        if (!(e && e.quiet)) say(WALLET.rejected(e) ? 'You closed the request. Nothing was sent.' : e && e.plain ? e.message : 'That did not go through. Your wallet needs a little HYPE for gas. Nothing was changed.', true);
      });
    });
    sh.open();
    readOwn().then(paint, paint);
  }
  function leftSheet() {
    var back = !!S.comeBack;
    S.leaving = false; S.walletLeft = false; S.comeBack = false;
    var sh = sheetOf('leave', 'You left the table');
    var got = S.bal != null && S.balBefore != null ? S.bal - S.balBefore : null;
    add(sh.body, [h('p', 'pk-sub', got != null && got > 0n ? usd(got) + ' is back in your wallet.' : 'Your stack was paid to your wallet.'), rows([['Your wallet', S.bal == null ? '$—' : usd(S.bal)]])]);
    /* left by the fail-safe key ("cash out and come back"): sitting down again comes first */
    if (back) add(sh.foot, [btn('sm-btn is-primary', 'Sit down again', function () { if (this.disabled) return; this.disabled = true; sh.close(); setTimeout(openSit, 200); }), PK.link('sm-btn is-ghost', 'Back to the lobby', 'poker.html')]);
    else add(sh.foot, [PK.link('sm-btn is-primary', 'Back to the lobby', 'poker.html'), btn('sm-btn is-ghost', 'Stay and watch', function () { sh.close(); })]);
    if (!sh.isOpen) sh.open();
    render();
  }
  function outSheet() {
    var sh = sheetOf('leave', 'Your seat is closed');
    add(sh.body, [h('p', 'pk-sub', 'You have no chips left at this table, so the seat is open again.'), rows([['Your wallet', S.bal == null ? '$—' : usd(S.bal)]])]);
    add(sh.foot, [btn('sm-btn is-primary', 'Sit down again', function () { if (this.disabled) return; this.disabled = true; sh.close(); setTimeout(openSit, 200); }), PK.link('sm-btn is-ghost', 'Back to the lobby', 'poker.html')]);
    sh.open();
  }

  /* ---- hand history, stats ---- */
  function resultNode(rec) {
    if (rec.delta == null) return h('em', 'is-flat', 'Watched');
    var d = big(rec.delta);
    return h('em', d > 0n ? 'is-up' : d < 0n ? 'is-dn' : 'is-flat', d > 0n ? '+' + recMoney(rec, d) : d < 0n ? recMoney(rec, d) : 'Even');
  }
  /* the cards shown by players after the hand, in a hand's line of the history: who, and the two cards */
  function volNode(rec) {
    if (!rec.vol || !rec.vol.length) return null;
    return h('u', 'pk-volh', rec.vol.map(function (v) {
      var box = h('span', 'pk-cards'); v.cards.forEach(function (c) { box.appendChild(cardNode(c, { ph: 'S', dk: 'S' })); });
      return h('span', null, [v.who + ' showed ', box]);
    }));
  }
  /* THE FULL HAND HISTORY (poker-history.html): every hand at this stake. A seated player's page opens it in a new tab,
     which starts with this tab's own records (rel=opener), for this page going away cashes the seat out */
  function historyLink(cls, kids, sh) {
    var a = PK.link(cls, kids, 'poker-history.html?s=' + encodeURIComponent(S.level.id) + (S.table ? '&t=' + S.table : ''));
    if (mySeat() >= 0) { a.target = '_blank'; a.rel = 'opener'; if (sh) a.addEventListener('click', function () { sh.close(); }); }
    return a;
  }
  /* a hand this page saw, as a row of the list (poker-hands.js draws the row): mine with my two cards, my result and the
     name of my hand at a showdown; one I watched with who won it */
  function histRow(rec) {
    var HX = window.ConfettiPokerHands, dealt = rec.delta != null, hole = Array.isArray(rec.hole) && rec.hole.length === 2 && rec.hole[0] != null ? rec.hole : null;
    var Pb = HX.fromLocal(rec), r = Pb ? HX.rowOf(Pb, { me: '', local: rec, nameOf: nameOf, tname: function (t) { return PK.tableName(S.level, t); } }) : { table: rec.table, handId: rec.handId, tname: PK.tableName(S.level, rec.table) };
    r.at = rec.at; r.pot = big(rec.pot); r.mine = dealt; r.myDelta = dealt ? big(rec.delta) : null; r.myCards = hole; r.right = dealt ? '' : 'Watched';
    if (dealt) r.win = rec.mine ? rec.mine.split(',')[0] : '';
    return r;
  }
  function openHistory(keep) {
    var HX = window.ConfettiPokerHands, sh = sheetOf('hist', 'Hand history'), list = S.hist.slice(0, 20);
    SHEETS.handOpen = null;
    if (HX && !T()) HX.backKey(sh, null);
    if (!list.length) add(sh.body, h('p', 'pk-empty', 'No hands yet. They are listed here as they finish.'));
    else {
      add(sh.body, h('p', 'pk-sub', 'The last ' + (list.length === 1 ? 'hand' : list.length + ' hands') + ' at this stake, newest first.'));
      var box = h('div', HX && !T() ? 'pk-hlist' : 'pk-hist');
      list.forEach(function (rec) {
        /* the whole row is the key: it opens the hand, told in full, in this sheet (a cash table: poker-hands.js reads a
           cash table's hands; a tournament's hands keep the short row and its Check key) */
        if (HX && !T()) { add(box, HX.row(histRow(rec), function () { openHand(rec, sh.body.scrollTop); })); return; }
        add(box, h('div', null, [h('span', null, [h('b', null, 'Pot ' + recMoney(rec, rec.pot)), h('i', null, tableWord(rec.table) + ' · hand ' + rec.handId + (rec.mine ? ' · ' + rec.mine : '')), volNode(rec)]), resultNode(rec),
          btn('sm-btn', 'Check', function () { sh.close(); setTimeout(function () { openCheck(rec); }, 180); })]));
      });
      add(sh.body, box);
    }
    if (!T()) add(sh.foot, historyLink('sm-btn is-ghost', 'See every hand', sh));
    if (!sh.isOpen) sh.open();
    if (keep) sh.body.scrollTop = keep;
  }
  /* A HAND OF THE LIST, TOLD IN FULL in the same sheet (poker-hands.js): read from this page's own record when it holds
     the betting, else from the game server, else from the chain. The back key returns to the list where it was */
  function openHand(rec, keep) {
    var HX = window.ConfettiPokerHands; if (!HX) return;
    var sh = sheetOf('hist', 'Hand ' + rec.handId), mark = {}, back = function () { openHistory(keep); };
    SHEETS.handOpen = mark;
    HX.backKey(sh, back);
    var wait = h('p', 'pk-empty', 'Reading the hand\u2026');
    add(sh.body, wait);
    (function show() {
      HX.load({ http: S.level.http, rpc: S.rpc, contract: S.level.contract }, { table: rec.table, handId: rec.handId, tx: rec.tx, local: rec }).then(function (Pb) {
        if (SHEETS.handOpen !== mark || !sh.isOpen) return;
        var V = HX.read(Pb, { sb: big(rec.sb), bb: big(rec.bb), me: S.acct || '', local: rec });
        if (NAMES) NAMES.want(V.seats.map(function (x) { return x.player; }));
        sh.body.textContent = ''; sh.foot.textContent = '';
        HX.details({ sh: sh, V: V, nameOf: nameOf, tname: function (t) { return PK.tableName(S.level, t); }, explorer: S.poker.explorer, onBack: back,
          onVerify: function () { sh.close(); setTimeout(function () { openCheck(rec); }, 180); } });
      }).catch(function () {
        if (SHEETS.handOpen !== mark || !sh.isOpen) return;
        if (!wait.parentNode) { sh.body.textContent = ''; add(sh.body, wait); }
        txt(wait, 'This hand could not be read just now: the game server and the chain did not answer.');
        sh.foot.textContent = '';
        add(sh.foot, btn('sm-btn', 'Try again', function () { txt(wait, 'Reading the hand\u2026'); sh.foot.textContent = ''; show(); }));
      });
    })();
  }
  function openStats() {
    var sh = sheetOf('stats', 'Your stats'), mine = S.hist.filter(function (r) { return r.delta != null; });
    var wonSd = mine.filter(function (r) { return r.wonShowdown; }).length, biggest = mine.reduce(function (m, r) { return big(r.won) > 0n && big(r.pot) > m ? big(r.pot) : m; }, 0n);
    var net = mine.reduce(function (m, r) { return m + big(r.delta); }, 0n), st = S.player ? S.player.stats : { neverPlayed: 0, announcements: 0 };
    var bigRec = mine.filter(function (r) { return big(r.won) > 0n && big(r.pot) === biggest; })[0], bigUnit = bigRec && bigRec.unit ? big(bigRec.unit) : chipUnit();
    add(sh.body, [h('p', 'pk-sub', 'This session, counted by this page from the hands it saw.'),
      h('div', 'pk-stats', [h('div', null, [h('b', null, String(mine.length)), h('i', null, 'Hands')]), h('div', null, [h('b', null, String(wonSd)), h('i', null, 'Won at showdown')]), h('div', null, [h('b', null, biggest > 0n ? (T() ? chipsWord(biggest, bigUnit) : usdTrim(biggest)) : '—'), h('i', null, 'Biggest pot won')])]),
      rows((T() ? [] : [['Up or down', mine.length ? (net > 0n ? '+' : '') + usd(net) : '—']]).concat([['Times your clock was called', String(st.announcements)], ['Hands dealt to you that were not played', String(st.neverPlayed)]]))]);
    sh.open();
  }

  /* ---- check this hand: the settled hand from the chain, its cards against the pieces this page opened, the pot paid again ---- */
  function cardsRow(label, cards, note) {
    var box = h('div', 'pk-cards'); cards.forEach(function (c) { if (c !== undefined && c !== null) box.appendChild(cardNode(c, { ph: 'S', dk: 'S' })); });
    return h('div', 'pk-hrow', [h('i', /^0x/.test(label) ? 'pk-raw' : null, label), box, h('em', null, note || '')]);
  }
  function openCheck(rec) {
    var sh = sheetOf('check', 'Verify this hand\u2019s fairness');
    if (!rec) { add(sh.body, h('p', 'pk-empty', 'No finished hand to verify yet. Play or watch one, then open this again.')); sh.open(); return; }
    add(sh.body, h('p', 'pk-sub', tableWord(rec.table) + ' · hand ' + rec.handId + ' · pot ' + recMoney(rec, rec.pot)));
    var verdict = h('p', 'pk-verdict', 'Verifying…'), steps = h('ul', 'pk-steps'), hands = h('div', 'pk-hands');
    var words = ['It was settled on chain.', 'Its deck was locked on chain by this table\u2019s dealers before the first card was dealt.', 'Every card this page was shown was opened from every dealer\u2019s part, each checked against that dealer\u2019s key.', 'The pot was paid as the rules say.'];
    var lis = words.map(function (w) { var li = h('li', null, w); add(steps, li); return li; });
    add(sh.body, [verdict, steps, hands]);
    if (rec.board && rec.board.length) add(hands, cardsRow('Board', rec.board, ''));
    if (rec.hole && rec.hole.length === 2 && rec.hole[0] != null) { var tie = !!rec.mine && (rec.shown || []).some(function (x) { return x.name === rec.mine; }), dl = big(rec.delta); add(hands, cardsRow('You', rec.hole, (rec.mine ? rec.mine + ' · ' : '') + (tie ? 'split pot' + (dl < 0n && !rec.unit ? ' · your share of the rake ' + recMoney(rec, -dl) : dl > 0n ? ' · won ' + recMoney(rec, dl) : '') : dl > 0n ? 'won ' + recMoney(rec, dl) : dl < 0n ? 'lost ' + recMoney(rec, -dl) : 'even'))); }
    (rec.shown || []).forEach(function (s2) { add(hands, cardsRow(s2.who, s2.cards, s2.name)); });
    (rec.vol || []).forEach(function (v) { add(hands, cardsRow(v.who, v.cards, 'shown by the player after the hand')); });
    if (rec.dealers && rec.dealers.length) add(hands, h('p', 'pk-sub', PK.dealtBy(rec.dealers, S.poker) + '.'));
    /* a dealer's part that did not check: the evidence goes to the dealers' book with the player's own gas */
    (rec.falsePieces || []).forEach(function (f) {
      add(sh.foot, btn('sm-btn is-primary', 'Report', function (ev) { reportPiece(f, ev.currentTarget); }));
    });
    /* the whole deck: every dealer's shuffle proof, checked here (seconds; never during play) */
    var auditLi = null;
    if (rec.deckKey && S.player && S.player.auditDeck) add(sh.foot, btn('sm-btn', 'Verify the whole deck', function (ev) {
      var b = ev.currentTarget; b.disabled = true;
      if (!auditLi) { auditLi = h('li', null, 'Every dealer\u2019s shuffle of this deck is being verified…'); add(steps, auditLi); }
      S.player.auditDeck(rec.table, rec.handId).then(function () { auditLi.className = 'is-ok'; txt(auditLi, 'Every dealer\u2019s shuffle of this deck is verified.'); }, function (e) {
        auditLi.className = e && e.code === 'FalseShuffle' ? 'is-bad' : ''; txt(auditLi, e && e.code === 'FalseShuffle' ? 'A dealer\u2019s shuffle of this deck does not check out.' : 'The deck could not be fetched just now. Try again in a moment.'); b.disabled = false;
      });
    }));
    if (S.poker.explorer && rec.tx) { var a = PK.link('sm-btn is-ghost', 'See it on chain', S.poker.explorer + '/tx/' + rec.tx); a.target = '_blank'; a.rel = 'noopener'; add(sh.foot, a); }
    add(sh.foot, btn('sm-btn', 'Close', function () { sh.close(); }));
    sh.open();
    var mark = function (i, ok, bad) { lis[i].className = ok ? 'is-ok' : 'is-bad'; if (!ok && bad) txt(lis[i], bad); return ok; };
    Promise.all([S.rpc.rpc('eth_getTransactionByHash', [rec.tx]), S.rpc.rpc('eth_getTransactionReceipt', [rec.tx])]).then(function (got) {
      var tx = got[0], rc = got[1], all = true;
      if (!tx || !rc) throw new Error('not found');
      var settle = P.chain.decodeSettle2(tx.input);
      all = mark(0, rc.status === '0x1' && String(tx.to).toLowerCase() === S.level.contract && Number(settle.table) === rec.table && Number(settle.handId) === rec.handId, 'The chain holds no such settled hand at this table.') && all;
      /* (the deck's commit was read from the chain and its dealers' keys and signatures checked before this page dealt in) */
      all = mark(1, !!rec.deckKey && rec.cardsOk !== false, 'The deck this hand was dealt from is not the one the chain names.') && all;
      var wrong = Object.keys(rec.known).filter(function (place) { var c = settle.cards[Number(place)]; return c !== 255 && c !== rec.known[place]; });
      var missing = settle.cards.filter(function (c, place) { return c !== 255 && rec.known[place] === undefined; }).length;
      all = mark(2, wrong.length === 0 && missing === 0, (wrong.length + missing) + ' of the cards the settle names are not the ones this page opened.') && all;
      /* the rules need a whole deal: the places nobody saw get cards no place names */
      var used = {}; settle.cards.forEach(function (c) { if (c !== 255) used[c] = 1; });
      var free = 0, deck = settle.cards.map(function (c) { if (c !== 255) return c; while (used[free]) free++; used[free] = 1; return free; });
      var paid = false;
      try {
        var res = (rec.rules === 'T' ? P.rulesT : R).play({ smallBlind: big(rec.sb), bigBlind: big(rec.bb), rakeBps: big(rec.rakeBps), rakeCap: big(rec.rakeCap), stacks: rec.seats.map(function (s2) { return big(s2.stack); }), button: rec.button, cards: deck, actions: settle.actions });
        var ev = P.chain.events.HandSettled, log = (rc.logs || []).filter(function (l) { return l.topics[0] === ev.topic; })[0], onChain = log ? ev.parse(log) : null;
        paid = !!onChain && onChain.deltas.length === res.deltas.length && onChain.deltas.every(function (d, i) { return big(d) === res.deltas[i]; }) && (rec.delta == null || rec.me < 0 || res.deltas[rec.me] === big(rec.delta));
      } catch (e) { paid = false; }
      all = mark(3, paid, 'The pot was not paid as the rules say.') && all;
      txt(verdict, all ? 'This hand is verified' : 'This hand did not verify'); verdict.classList.toggle('is-bad', !all);
    }).catch(function () {
      txt(verdict, 'The chain did not answer'); lis.forEach(function (li) { li.className = ''; });
      add(sh.body, h('p', 'pk-sub', 'Nothing could be compared just now. Open this again in a moment.'));
    });
  }

  /* ---- the look: two tables and two decks, each a live thumbnail ---- */
  function applyLook() {
    var b = document.body.classList, night = PK.look() === 'night', four = PK.deck() === 'four';
    b.toggle('pk-night', night); b.toggle('pk-coffee', !night); b.toggle('pk-deck4', four); b.toggle('pk-deck2', !four);
  }
  function openLook() {
    var sh = sheetOf('look', 'Table look');
    var choice = function (cur, id, words, thumb, set) {
      var b = btn('sm-btn', [thumb, words], function () { set(id); applyLook(); openLook(); });
      b.setAttribute('aria-pressed', cur === id ? 'true' : 'false'); return b;
    };
    var tthumb = function (cls, id) { var d = h('span', 'pk-thumb ' + cls); d.innerHTML = tableSvg('ph', id); return d; };
    var cthumb = function (cls) { var d = h('span', 'pk-thumb4 ' + cls); [0, 13 + 12, 26 + 11, 39 + 10].forEach(function (c) { d.appendChild(cardNode(c, { ph: 'S', dk: 'S' })); }); return d; };
    add(sh.body, [h('h3', 'pk-label', 'Table'), h('div', 'pk-pick', [
      choice(PK.look(), 'coffee', 'Coffee', tthumb('pk-coffee', 'tc'), function (v2) { PK.lsSet('confetti.poker.look', v2); }),
      choice(PK.look(), 'night', 'Night', tthumb('pk-night', 'tn'), function (v2) { PK.lsSet('confetti.poker.look', v2); })]),
    h('h3', 'pk-label', 'Cards'), h('div', 'pk-pick', [
      choice(PK.deck(), 'two', 'Two colour', cthumb('pk-deck2'), function (v2) { PK.lsSet('confetti.poker.deck', v2); }),
      choice(PK.deck(), 'four', 'Four colour', cthumb('pk-deck4'), function (v2) { PK.lsSet('confetti.poker.deck', v2); })])]);
    if (!sh.isOpen) sh.open();
  }

  /* ---- something did not check ---- */
  function openAlert() {
    var a = S.alert; if (!a) return;
    if (a.piece) {
      var sp = sheetOf('alert', 'A dealer\u2019s part did not check');
      add(sp.body, h('p', 'pk-sub', 'One dealer sent a part of a card whose proof does not check against its key on chain, so this page did not use it. The table asks for that card on chain instead. The signed part is evidence: ' + (noBond() ? 'reporting it puts that dealer\u2019s fault on chain.' : 'reporting it takes a penalty from that dealer\u2019s bond, and a fifth of it is paid to you.') + ' It needs a little HYPE for gas.'));
      add(sp.foot, btn('sm-btn is-primary', 'Report', function (ev) { reportPiece(a.piece, ev.currentTarget); }));
      add(sp.foot, btn('sm-btn is-ghost', 'Close', function () { sp.close(); }));
      sp.open();
      return;
    }
    var sh = sheetOf('alert', a.card ? 'A card did not match' : 'Something did not check out');
    add(sh.body, h('p', 'pk-sub', a.card ? 'After this hand the deck was dealt again, and a card this page was shown is not the deck’s. The proof below can be verified by anyone.'
      : 'This page checks everything the table tells it. Something it was told did not check, so it stopped playing that hand for you.' + (T() ? '' : ' You can leave the table and take your stack with you at any time.')));
    /* the technical reason, small and grey (words of this page's library: drawn as text) */
    if (!a.card && (a.text || a.detail)) add(sh.body, h('p', 'pk-alert-why', String(a.text || '') + (a.detail ? ' · ' + String(a.detail).slice(0, 300) : '')));
    if (a.card) add(sh.foot, btn('sm-btn', 'Copy the proof', function (ev) { window.ConfettiGameWallet.copyText(JSON.stringify(a.proof, function (k, v2) { return typeof v2 === 'bigint' ? v2.toString() : v2; }), ev.currentTarget); }));
    if (mySeat() >= 0 && !T()) add(sh.foot, btn('sm-btn is-primary', 'Cash out', function () { sh.close(); setTimeout(openLeave, 180); }));
    add(sh.foot, btn('sm-btn is-ghost', 'Close', function () { sh.close(); }));
    sh.open();
  }

  function reportPiece(f, b) {
    if (!S.player) return;
    if (b) b.disabled = true;
    S.player.reportFalsePiece(f).then(function () { if (b) { txt(b, 'Reported'); } notice('Report', 'The evidence is on chain. The dealers\u2019 book verified it' + (noBond() ? '.' : ' and took the penalty.')); }, function (e) {
      if (b) b.disabled = false;
      if (!WALLET.rejected(e)) notice('Report', e && e.code === 'no_wallet' ? 'Connect a wallet with a little HYPE for gas to send the report.' : plainError(e));
    });
  }

  /* =====================================================================================================================
     A TOURNAMENT TABLE (T()): the strip, the queue (take a seat, give it back), the words between hands, the end.
     The price a player pays is one amount, shown whole; the prizes are shown as they are paid. Stacks are chips.
     ===================================================================================================================== */
  /* the table to show with none named (this wallet's own seat came first, in afterConnect): the open queue of the level
     the lobby's key asked for (none: nobody has entered it yet), else any queue or running tournament of the room */
  function tourneyTable() {
    return PK.getJson(S.level.http + '/lobby').then(function (l) {
      var levels = l.levels || [], has = function (x) { return x && x.queue && x.queue.tables && x.queue.tables[0] ? x.queue.tables[0] : 0; };
      if (S.enterLevel) return has(levels.filter(function (x) { return x.level === S.enterLevel; })[0]);
      var q = levels.filter(has)[0], run = (l.running || [])[0];
      return q ? has(q) : run && run.tables && run.tables[0] ? run.tables[0] : 0;
    }, function () { return 0; });
  }
  function fromLobby() { try { var r = new URL(document.referrer); return r.origin === location.origin && /\/poker(\.html)?$/.test(r.pathname); } catch (e) { return false; } }
  function myStanding(q) { return S.acct && q && q.standing ? q.standing.filter(function (r) { return r.player === S.acct; })[0] || null : null; }
  function seatsWords(n) { return n === 6 ? 'Six players.' : n === 2 ? 'Two players, heads-up.' : n + ' players.'; }
  function resultSeen(id, set) {
    var k = 'confetti.poker.tres.' + S.poker.chainId + '.' + S.level.contract + '.' + id;
    try { if (set) sessionStorage.setItem(k, '1'); return sessionStorage.getItem(k) === '1'; } catch (e) { return false; }
  }

  /* ---- what the table says of the tournament ---- */
  function onRawT(m) {
    if (m.t === 'tourney_out') {
      /* this player is out (or won): his place and prize, from the settle that decided it */
      if (S.acct && String(m.player).toLowerCase() === S.acct) showResult({ tourney: Number(m.tourney), place: Number(m.place), prize: String(m.prize), tx: m.tx || '' });
      return true;
    }
    if (m.t === 'tourney_aborted') { if (m.table === undefined || Number(m.table) === S.table) stoppedSheet(); return true; }
    return false;
  }
  function onTableT(m) {
    var q = m.tourney; if (!q) return;
    S.unit = big(q.chipUnit); S.tid = q.id;
    S.nextAt = q.nextLevelIn == null ? null : Date.now() + Number(q.nextLevelIn) * 1000;
    paintName();
    /* from the lobby's key "Leave, $5.50 back": the seat is given back at once */
    if (S.leaveAsk) { var mineNow = mySnap(); if (q.state !== 'queue') S.leaveAsk = false; else if (mineNow) { S.leaveAsk = false; setTimeout(leaveQueue, 300); } }
    /* a player who was not here when he went out (or comes back to a table that is over) is told how it ended, once */
    var mine = myStanding(q);
    if (mine && mine.place && !(S.result && S.result.tourney === q.id) && !resultSeen(q.id)) { resultSeen(q.id, true); seekResult(q.id); }
  }
  function onUnseatedT() {
    var p = S.player, t = S.table, id = S.tid;
    saveStore(); S.hand = S.hand && S.hand.me >= 0 ? null : S.hand; dropPending();
    if (p && t) p.watch(t).catch(function () {});          /* (the seat is gone; the table stays on screen) */
    readBalance();
    if (S.leftQueue) { S.leftQueue = false; render(); return; }
    /* out, or over: the table tells this player (tourney_out); when that was missed, the tournament's result is read */
    setTimeout(function () { if (S.player === p && id && !(S.result && S.result.tourney === id)) seekResult(id); }, 2500);
    render();
  }
  function onMoved(m) {
    if (m.from !== S.table) return;
    var p = S.player;
    if (p) p.request({ t: 'unwatch', table: m.from }).catch(function () {});
    setTable(m.table); saveStore(); S.movedAt = Date.now();
    if (p) p.watch(m.table).catch(function () {});
    render();
  }
  function seekResult(id) {
    if (!id || !S.acct) return;
    var a = S.acct;
    PK.getJson(S.level.http + '/tourney/' + id).then(function (r) {
      if (S.acct !== a) return;
      var is = function (x) { return String(x.player).toLowerCase() === a; }, mine = (r.players || r.standing || []).filter(is)[0], out = (r.outs || []).filter(is)[0];
      if (mine && mine.place) showResult({ tourney: id, place: Number(mine.place), prize: String(mine.prize || '0'), tx: out ? out.tx : '' });
    }, function () { /* the strip says the place */ });
  }

  /* ---- THE STRIP over the table: level, blinds, next level, players left, your place, the prizes ---- */
  function paintStrip() {
    var box = el.strip; if (!box) return;
    var q = T() ? tq() : null;
    if (!q) { if (!box.hidden) { box.hidden = true; box._sig = ''; box.textContent = ''; } return; }
    var blinds = n3(q.smallBlind) + ' / ' + n3(q.bigBlind), mine = myStanding(q), a = [], b = [], prizes = (q.prizes || []).filter(function (p) { return big(p) > 0n; });
    /* a cell: [words, the figure, words] */
    if (q.state === 'queue') {
      a = [['', q.entered + ' of ' + q.seats, ' seated'], ['Starts when the table is full', '', '']];
      b = [['Blinds ', blinds, ''], ['', n3(q.startStack), ' chips each']];
    } else if (q.state === 'running') {
      var left = S.nextAt == null ? 0 : S.nextAt - Date.now();
      a = [['Level ', String(q.step + 1), ''], ['Blinds ', blinds, ''], q.nextLevelIn == null ? ['Top level', '', ''] : left > 0 ? ['Next level ', mmss(left), ''] : ['Blinds go up ', 'next hand', '']];
      b = [['', String(q.left), ' players left']];
      if (mine && mine.place) b.push(['You finished ', PK.ordinal(mine.place), '']);
      else if (mine && mine.rank) b.push(['You are ', PK.ordinal(mine.rank), '']);
    } else {
      a = [[q.state === 'finished' ? 'This tournament is over' : q.state === 'refunded' ? 'This queue was closed' : 'This tournament was stopped', '', '']];
      if (q.hands) a.push(['', String(q.hands), q.hands === 1 ? ' hand played' : ' hands played']);
      if (mine && mine.place) b.push(mine.place === 1 ? ['You ', 'won', ''] : ['You finished ', PK.ordinal(mine.place), '']);
      if (q.state !== 'finished') prizes = [];
    }
    var shown = prizes.slice(0, 2), sig = JSON.stringify([a, b, shown, prizes.length]);
    if (box._sig === sig) return;
    box._sig = sig; box.textContent = '';
    var cell = function (c) { return h('span', null, [c[0] || null, c[1] ? h('b', null, c[1]) : null, c[2] || null]); };
    var pz = shown.length ? h('span', null, PK.prizeNodes(shown).concat(prizes.length > 2 ? [' · ' + prizes.length + ' paid'] : [])) : null;
    add(box, [h('div', null, a.map(cell)), h('div', null, b.map(cell).concat([pz]))]);
    if (box.hidden) box.hidden = false;
  }

  /* ---- the keys by the thumb at a tournament table that is in its queue, between hands, or over ---- */
  function tourneyAct(me, ms) {
    var q = tq(), lobbyKey = function () { return h('div', 'pk-act-b pk-k1', PK.link('pk-key pk-dark', 'Back to the lobby', 'poker.html')); };
    if (S.sitBusy) return { sig: 'sit' + S.sitBusy, kids: [line(S.sitBusy)] };
    if (!q) {
      /* a level nobody has entered yet has no table: the first seat is taken from here */
      if (S.conn === 'on' && !S.table && S.enterLevel) return { sig: 'tnone', kids: [line('Nobody is seated yet. The first seat is yours to take.'), h('div', 'pk-act-b pk-k1', key('pk-dark', 'Take a seat', function () { openEnter(S.enterLevel); }))] };
      return { sig: 'tq0', kids: [] };
    }
    var seated = me >= 0 && !!ms, price = big(q.price), sig = '', kids = [];
    /* this wallet's seat, taken in another browser: its key is there, so it is played from there */
    var other = !seated && !!S.acct && S.snap.seats.some(function (s) { return !s.free && s.player === S.acct; });
    if (q.state === 'queue') {
      var need = q.seats - q.entered;
      if (seated) {
        sig = 'tqin' + need + (S.leaveBusy ? 'b' : '');
        var lk = key('pk-quiet' + (S.leaveBusy ? ' is-busy' : ''), S.leaveBusy ? 'Leaving…' : price > 0n ? 'Leave, ' + usdTrim(price) + ' back' : 'Leave', leaveQueue); lk.disabled = !!S.leaveBusy;
        kids = [line('You’re in. ' + (q.startAt ? 'It starts when its time comes.' : need + ' more to start.')), h('div', 'pk-act-b pk-k1', lk)];
      } else if (other) {
        sig = 'tqother';
        kids = [line('This wallet took this seat in another browser, and it is played from there.'), h('div', 'pk-act-b pk-k1', key('pk-quiet', 'Leave with your wallet', openWalletLeaveQueue))];
      } else {
        sig = 'tqopen' + q.entered + ':' + q.seats;
        kids = [line(q.entered + ' of ' + q.seats + ' seated. It starts when the table is full.'), h('div', 'pk-act-b pk-k1', key('pk-dark', 'Take a seat', function () { openEnter(q.level); }))];
      }
    } else if (q.state === 'running') {
      if (seated) {
        var away = !!(ms.away || ms.out), moved = Date.now() - (S.movedAt || 0) < 8000, playing = handInPlay();
        sig = 'trun' + (away ? 'a' : '') + (moved ? 'm' : '') + (playing ? 'p' : '');
        kids = [line(away ? 'You were away. You are dealt in again from the next hand.' : moved ? 'You were moved to another table of the tournament.' : playing ? 'A hand is being played. You are in the next one.' : 'The next hand is being dealt.')];
      } else if (other) {
        sig = 'trother'; kids = [line('This wallet plays this seat from another browser.')];
      } else {
        var res = S.result && S.result.tourney === q.id ? S.result : null;
        sig = 'twatch' + q.left + (res ? ':' + res.place : '');
        kids = res ? [line('You finished ' + PK.ordinal(res.place) + '. ' + q.left + ' players are still playing.'), lobbyKey()] : [line('You are watching. ' + q.left + ' players are left.')];
      }
    } else {
      sig = 't' + q.state;
      kids = [line(q.state === 'finished' ? 'This tournament is over.' : q.state === 'refunded' ? 'This queue was closed. Every entry was paid back.' : 'This tournament was stopped. The money in it was paid back to its players.'), lobbyKey()];
    }
    return { sig: sig, kids: kids };
  }

  /* ---- TAKE A SEAT: enter a level's queue. One amount, shown whole; the price, the prizes and the seats are read from
     the chain by this page (the entry the session key signs is made from the same read) ---- */
  function openEnter(level) {
    level = Number(level) || 0;
    /* (never a second sheet while an entry is on its way; and one seat at a time in a room: this page plays one table) */
    if (!T() || !level || S.conn !== 'on' || !S.player || S.flow || S.player.sittings.size) return;
    var sh = sheetOf('sit', 'Take a seat'), busy = false, L = null, say;
    var sub = h('p', 'pk-sub', 'Reading the tournament…'), bigB = h('b', null, '$—'), bigI = h('i', null, ''), prizeB = h('b', null, '—'), seatedB = h('b', null, '—'), walletB = h('b', null, '$—'), go = btn('sm-btn is-primary', 'Take a seat');
    SHEETS.sitOpen = true; sh.onClose = function () { SHEETS.sitOpen = false; render(); };
    add(sh.body, [sub, h('div', 'pk-big', [bigB, bigI]), rows([['Prizes', prizeB], ['Seated now', seatedB], ['Your wallet', walletB]])]);
    add(sh.foot, go); say = sayOf(sh);
    function paint() {
      var known = S.acct && S.bal != null, who = WALLET.who(), q = tq();
      txt(walletB, !S.acct ? 'Not connected' : known ? usd(S.bal) : '$—');
      if (!L) { go.disabled = true; return; }
      txt(sub, seatsWords(L.seats) + ' It starts the moment the last seat is taken.');
      txt(bigB, L.price > 0n ? usdTrim(L.price) : 'Free'); txt(bigI, n3(L.startStack) + ' chips');
      txt(prizeB, PK.prizeWords(L.prizes) || '—');
      txt(seatedB, (q && q.level === level && q.state === 'queue' ? q.entered : 0) + ' of ' + L.seats);
      if (busy) return;
      go.disabled = false;
      if (!L.open) { txt(go, 'Closed for now'); go.disabled = true; }
      else if (!who || who.account !== S.acct || !S.acct) txt(go, 'Connect your wallet to take a seat');
      else if (known && S.bal < L.price) { txt(go, 'Add money to take a seat'); say('Your wallet holds ' + usd(S.bal) + '.'); }
      else { txt(go, L.price > 0n ? 'Take a seat for ' + usdTrim(L.price) : 'Take a seat'); say(''); }
    }
    S.player.readT.levelOf(level).then(function (x) {
      if (!x.version) throw new Error('no such level');
      L = { price: x.price, seats: x.seats, startStack: x.startStack, open: !!x.open, prizes: P.tourney.prizesOf(x.payoutBps, x.buyIn * BigInt(x.seats) + x.added, x.seats) };
      paint();
    }).catch(function () { txt(sub, 'This tournament could not be read just now. Close this and try again.'); });
    SHEETS.repaint = paint;
    go.addEventListener('click', function () {
      if (busy || !L) return;
      var who = WALLET.who(), price = L.price;
      if (who && who.account === S.acct && S.bal != null && S.bal < price) { location.href = 'flip.html?add=1'; return; }
      busy = true; S.flow = true; go.classList.add('is-busy'); say('');
      var step = function (w) { txt(go, w); };
      Promise.resolve().then(function () {
        if (who && who.account === S.acct) return who;
        step('Opening your wallet…');
        return WALLET.connect({ onStep: function (st2, name) { step(st2 === 'chain' ? 'Switching network…' : 'Confirm in ' + name + '…'); } });
      }).then(function (w) {
        if (!w) throw Object.assign(new Error('closed'), { quiet: true });
        /* a wallet that was just connected: the sheet shows what it holds, and the next press takes the seat */
        var fresh = !who || who.account !== S.acct;
        var ready = w.account !== S.acct || !S.player ? (step('Connecting…'), useAccount(w.account).then(function () { return readBalance(); })) : Promise.resolve();
        return ready.then(function () { if (fresh && S.player && !S.player.sittings.size) throw Object.assign(new Error('connected'), { quiet: true }); return w; });
      }).then(function (w) {
        if (S.conn !== 'on' || !S.player) throw Object.assign(new Error('The table is not answering. Try again.'), { plain: true });
        if (S.player.sittings.size) throw Object.assign(new Error('seated'), { quiet: true, done: true });      /* (this wallet has its seat already) */
        if (S.bal != null && S.bal < price) throw Object.assign(new Error('Your wallet holds ' + usd(S.bal) + '.'), { plain: true });
        var p = S.player, name = w.name;
        /* 1: the playing session (a signature, asked once for this amount; every action in the tournament needs no wallet) */
        return p.read.sessions(p.address).then(function (s) {
          var ok = s.key === p.sessionAddress && s.expiry > p.now() + 900 && s.stakeLeft >= price;
          if (ok) return p.loggedIn ? null : p.login();
          step('Confirm in ' + name + '…'); say('First, ' + name + ' asks you to start a playing session for this ' + usd(price) + ' tournament, for 12 hours. It is a signature, not a payment.');
          return p.ensureSession(price, 43200);
        }).then(function () {
          /* 2: the money. Within the spending cap this wallet already gave: no signature. Else one permit (no gas) */
          return allowanceOf(p.address);
        }).then(function (allowed) {
          S.sitBusy = 'Taking your seat…';
          var o = { permit: !(allowed >= price) };
          if (o.permit) {
            o.permitValue = price * CAP_BUYINS;
            step('Confirm in ' + name + '…'); say('Now ' + name + ' asks you to let the tournaments take up to ' + usdTrim(o.permitValue) + ' of your USDC: this one and your next ones here, so it doesn\u2019t ask every time. It is a signature, with no gas.');
            S.afterSign = function () { step('Taking your seat…'); say(''); };
          } else { step('Taking your seat…'); say(''); }
          return p.enter(level, o).finally(function () { S.afterSign = null; });
        }).then(function (sit) {
          if (S.player !== p) return;
          saveStore(); S.enterLevel = 0;
          if (sit.table !== S.table) { if (S.table) p.request({ t: 'unwatch', table: S.table }).catch(function () {}); setTable(sit.table); }
          else setTable(S.table);
          p.watch(sit.table).catch(function () {});       /* (the table as it stands now, at once) */
        });
      }).then(function () {
        busy = false; S.flow = false; S.sitBusy = ''; go.classList.remove('is-busy'); sh.close(); readBalance(); render();
      }, function (e) {
        busy = false; S.flow = false; S.sitBusy = ''; go.classList.remove('is-busy');
        if (e && e.done) { sh.close(); render(); return; }
        paint(); if (!(e && e.quiet)) say(plainError(e), true); render();
      });
    });
    paint(); if (S.acct && S.bal == null) readBalance();
    sh.open(); render();
  }

  /* ---- LEAVE A QUEUE before it started: the seat's key signs, the table brings it, the whole price comes back at once ---- */
  function leaveQueue() {
    var p = S.player, t = S.table, q = tq();
    if (!p || !q || S.leaveBusy || !sitting()) return;
    var price = big(q.price);
    S.leaveBusy = true; S.leftQueue = true; paintAct();
    p.leaveQueue(t).then(function (out) {
      S.leaveBusy = false; saveStore();
      var back = out && out.amount != null ? big(out.amount) : price;
      p.watch(t).catch(function () {});
      readBalance().then(function () { leftQueueSheet(back); });
      render();
    }, function (e) {
      S.leaveBusy = false; S.leftQueue = false; render();
      notice('Leave', plainError(e));
    });
  }
  function leftQueueSheet(back) {
    var sh = sheetOf('leave', 'You left');
    add(sh.body, [h('p', 'pk-sub', back > 0n ? usd(back) + ' is back in your wallet.' : 'Your seat is given up.'), rows([['Your wallet', S.bal == null ? '$—' : usd(S.bal)]])]);
    add(sh.foot, [PK.link('sm-btn is-primary', 'Back to the lobby', 'poker.html'), btn('sm-btn is-ghost', 'Stay and watch', function () { sh.close(); })]);
    if (!sh.isOpen) sh.open();
    render();
  }
  /* the same with nobody's help but the chain's: leaveQueue(table) as a transaction of the wallet's own (it needs gas) */
  function openWalletLeaveQueue() {
    var p = S.player, q = tq(); if (!p || !S.acct || !q) return;
    var sh = sheetOf('wleave', 'Leave with your wallet'), go = btn('sm-btn is-primary', 'Leave with your wallet'), say, busy = false, price = big(q.price), t = S.table;
    add(sh.body, [h('p', 'pk-sub', 'This asks the chain directly, without the table. Your wallet sends the request itself, so it needs a little HYPE for gas. Your seat is given up and what you paid for it comes back to your wallet at once.'),
      rows([['You take back', usd(price)], ['To', S.acct.slice(0, 6) + '…' + S.acct.slice(-4)]])]);
    add(sh.foot, [go, btn('sm-btn is-ghost', 'Close', function () { sh.close(); })]); say = sayOf(sh);
    go.addEventListener('click', function () {
      if (busy) return;
      busy = true; go.classList.add('is-busy'); say(''); S.leftQueue = true;
      needWallet(function (w) { txt(go, w); }).then(function (w) { txt(go, 'Confirm in ' + w.name + '…'); return p.leaveQueueOnChain(t); }).then(function () {
        busy = false; go.classList.remove('is-busy'); p.sittings.delete(t); saveStore(); sh.close();
        readBalance().then(function () { leftQueueSheet(price); });
      }, function (e) {
        busy = false; S.leftQueue = false; go.classList.remove('is-busy'); txt(go, 'Leave with your wallet');
        if (!(e && e.quiet)) say(WALLET.rejected(e) ? 'You closed the request. Nothing was sent.' : e && e.plain ? e.message : 'That did not go through. Your wallet needs a little HYPE for gas. Nothing was changed.', true);
      });
    });
    sh.open();
  }

  /* ---- THE END: "You finished 4th", "2nd place, $10.50 paid", "You won, $19.50 paid to your wallet" ---- */
  function confetti() {       /* the house motif, for the winner: paper pieces in a fixed scatter round the place (the same picture every time) */
    var cols = ['#a33d4a', '#cf9a2e', '#2a2520', '#27693f', '#2c4f86', '#e2b458'], o = '', x = 7, n = 0;
    for (var i = 0; i < 120 && n < 58; i++) {
      x = (x * 73 + 41) % 997;
      var px = 4 + (x % 306), py = 5 + ((x * 7) % 92), w = 5 + (x % 5), hh = 2.2 + (x % 3) * 0.7;
      if (px > 82 && px < 232 && py > 12 && py < 92) continue;                 /* (the middle stays clear for the words) */
      o += '<rect x="' + px + '" y="' + py + '" width="' + w + '" height="' + f1(hh) + '" rx="0.6" fill="' + cols[n++ % cols.length] + '" transform="rotate(' + ((x * 13) % 180) + ' ' + f1(px + w / 2) + ' ' + f1(py + hh / 2) + ')"/>';
    }
    return '<svg class="pk-confetti" viewBox="0 0 320 104" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + o + '</svg>';
  }
  function showResult(res) {
    if (!res || !res.place || (S.result && S.result.tourney === res.tourney)) return;
    S.result = { tourney: res.tourney, place: res.place, prize: String(res.prize || '0'), tx: res.tx || '' };
    resultSeen(res.tourney, true);
    closeAll();
    var q = tq(), same = !!q && q.id === res.tourney, prize = big(res.prize), paid = prize > 0n, won = paid && res.place === 1;
    /* (who placed better is still in: with one of them left the tournament is over) */
    var entered = same ? q.entered : 0, left = Math.max(0, res.place - 1);
    var title = won ? 'You won, ' + usd(prize) + ' paid to your wallet' : paid ? PK.ordinal(res.place) + ' place, ' + usd(prize) + ' paid' : 'You finished ' + PK.ordinal(res.place);
    var sh = sheetOf('result', title), walB = h('b', null, S.bal == null ? '$—' : usd(S.bal)), list = [];
    sh.d.classList.add('pk-endsheet');
    /* the place, large (the winner's among the house's paper pieces) */
    var hero = h('div', 'pk-endhero' + (won ? ' is-won' : ''));
    if (won) hero.innerHTML = confetti();
    add(hero, [h('b', null, PK.ordinal(res.place)), entered ? h('i', null, 'of ' + entered + ' players') : null]);
    add(sh.body, hero);
    if (!paid) add(sh.body, h('p', 'pk-sub pk-endsub', 'You are out of chips.' + (left > 1 ? ' ' + left + ' players are still playing.' : '')));
    if (paid) {
      list.push(['Prize', usd(prize)], ['Your wallet', walB]);
      if (res.tx && !S.poker.explorer) { var raw = h('span', 'pk-raw', res.tx.slice(0, 10) + '…' + res.tx.slice(-8)); raw.title = res.tx; list.push(['Transaction', raw]); }
    } else {
      if (same && PK.prizeWords(q.prizes)) list.push(['Prizes', PK.prizeWords(q.prizes)]);
    }
    if (list.length) add(sh.body, rows(list));
    add(sh.foot, PK.link('sm-btn is-primary', 'Back to the lobby', 'poker.html'));
    if (paid && res.tx && S.poker.explorer) { var a = PK.link('sm-btn', 'See the payment on chain', S.poker.explorer + '/tx/' + res.tx); a.target = '_blank'; a.rel = 'noopener'; add(sh.foot, a); }
    add(sh.foot, btn('sm-btn is-ghost', left > 1 ? 'Stay and watch' : 'Close', function () { sh.close(); }));
    sh.open();
    if (paid) readBalance().then(function () { txt(walB, S.bal == null ? '$—' : usd(S.bal)); });
    render();
  }
  /* a tournament in which no hand could be settled for three hours is ended on chain by anyone: the money goes back */
  function stoppedSheet() {
    if (S.stoppedShown || !S.acct || !myStanding(tq())) return;
    S.stoppedShown = true; closeAll();
    var sh = sheetOf('result', 'This tournament was stopped'), walB = h('b', null, S.bal == null ? '$—' : usd(S.bal));
    add(sh.body, [h('p', 'pk-sub', 'No hand could be settled for three hours, so the tournament was ended on chain and the money in it was paid back to its players. With nobody out yet, that is every player’s whole payment.'), rows([['Your wallet', walB]])]);
    add(sh.foot, [PK.link('sm-btn is-primary', 'Back to the lobby', 'poker.html'), btn('sm-btn is-ghost', 'Close', function () { sh.close(); })]);
    sh.open();
    readBalance().then(function () { txt(walB, S.bal == null ? '$—' : usd(S.bal)); });
  }
  /* every player of the tournament: chips while in, the place and the prize once out */
  function openStanding() {
    var q = tq(), sh = sheetOf('standing', 'Players and prizes');
    if (!q) { add(sh.body, h('p', 'pk-empty', 'Not known yet.')); sh.open(); return; }
    if (PK.prizeWords(q.prizes)) add(sh.body, h('p', 'pk-sub', PK.prizeNodes(q.prizes)));
    var list = (q.standing || []).slice().sort(function (x, y) {
      if (!x.place !== !y.place) return x.place ? 1 : -1;                    /* still in first */
      if (x.place) return x.place - y.place;
      var cx = big(x.chips), cy = big(y.chips); return cx > cy ? -1 : cx < cy ? 1 : x.entry - y.entry;
    }), box = h('div', 'pk-rows');
    if (NAMES) NAMES.want(list.map(function (r) { return r.player; }));
    list.forEach(function (r) {
      var words = r.place ? PK.ordinal(r.place) + (big(r.prize) > 0n ? ' · ' + usd(r.prize) : '') : q.state === 'queue' ? 'Seated' : n3(r.chips) + ' chips';
      add(box, h('div', null, [h('span', null, r.player === S.acct ? 'You' : nameOf(r.player)), h('b', null, words)]));
    });
    add(sh.body, box);
    add(sh.foot, btn('sm-btn', 'Close', function () { sh.close(); }));
    sh.open();
  }

  /* =====================================================================================================================
     START
     ===================================================================================================================== */
  function boot(got) {
    S.cfg = got.cfg; S.poker = got.poker;
    var q = new URLSearchParams(location.search), sid = q.get('s');
    if (!S.poker.open) { location.replace('poker.html'); return; }
    var rooms = S.poker.levels.concat(S.poker.tourneys || []);      /* (the cash rooms, then the tournament rooms) */
    S.level = rooms.filter(function (l) { return l.id === sid; })[0] || rooms[0];
    S.table = Number(q.get('t')) > 0 ? Number(q.get('t')) : 0;
    S.play = q.get('play') === '1' || !S.table;
    S.cashAsk = q.get('cash') === '1';      /* from the lobby's Withdraw key: open Cash out once the seat is known */
    /* a tournament room, from the lobby's keys: enter=<level> opens Take a seat; leave=1 gives a queue's seat back */
    S.enterLevel = T() && Number(q.get('enter')) > 0 ? Number(q.get('enter')) : 0;
    S.leaveAsk = T() && q.get('leave') === '1' && fromLobby();
    if (T()) { S.play = false; S.cashAsk = false; var ik = document.getElementById('pkInvite'); if (ik) ik.hidden = true; }
    /* a private game: the link's code (k), or a host starting one (private=new) */
    S.privCode = !T() && /^[A-Za-z0-9_-]{16,64}$/.test(q.get('k') || '') ? q.get('k') : '';
    S.privNew = !T() && q.get('private') === 'new' && !S.privCode;
    if (S.privNew) S.play = true;
    S.rpc = chainReader(S.poker);
    loadHist(); applyLook();
    if (window.ConfettiNames && S.poker.names) { NAMES = window.ConfettiNames.create({ url: S.poker.names, chainId: S.poker.chainId }); NAMES.onChange(function () { render(); if (CHAT) CHAT.redraw(); }); }
    el.stage.innerHTML = tableSvg('ph') + tableSvg('dk');
    el.menu.addEventListener('click', openMenu);
    window.addEventListener('resize', function () { fit(); render(); });
    if (window.ResizeObserver) new ResizeObserver(fit).observe(el.fit);
    fit(); render();
    setInterval(tick, 250);
    setInterval(function () { if (S.acct && !document.hidden) readBalance(); }, 15000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { fit(); render(); } });
    /* who is here: the wallet connected on the site, else the wallet this browser last sat down with (its session key
       is enough to play on; the wallet itself is asked only to top up or leave) */
    setTimeout(function () {
      WALLET.restore().then(function (who) {
        var last = STORE.last(S.poker, S.level);
        useAccount(who ? who.account : last && STORE.get(S.poker, S.level, last) ? last : null);
        WALLET.onChange(function (w) {
          if (S.flow) return;
          if (w && w.account !== S.acct && !sitting()) { closeAll(); useAccount(w.account); }
          else if (SHEETS.repaint) SHEETS.repaint();
        });
      });
    }, 250);
  }
  function start() {
    ['stage:pkStage', 'fit:pkFit', 'act:pkAct', 'pill:pkPill', 'name:pkName', 'menu:pkMenu', 'strip:pkStrip'].forEach(function (p) { var kv = p.split(':'); el[kv[0]] = $(kv[1]); });
    inviteKey();
    PK.loadConfig().then(boot);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
