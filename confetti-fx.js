/* confetti_ — confetti-fx.js
   The win confetti, the site's own: whenever you win, real paper is thrown over the page. One file for every game (the
   casino's ten, the poker table, the sportsbook): a game calls ConfettiFX.win({ net, stake }) at its own "you won"
   moment and does nothing else.

   - THE SIZE OF A WIN, in one place (TIER, below): the win's multiple, what came back over what was staked ($10 paid
     $50 is 5x). Up to 2.5x a pop from the win; 2.5x to 5x a burst; 5x and more, every all-in won at the poker table and
     every jackpot: the full show, cannons from both lower corners and a slow fall over the whole screen. A loss, a push
     or a refund: nothing.
   - REAL PAPER. Each piece is a thin sheet turning in 3D about its own axis, at its own speed: it shows its lit face,
     goes edge-on and dark, then shows the other face. The light comes from the upper left; every sheet is a little
     bent, so its two halves catch it at different moments, and brass foil glints. The air presses on a sheet's face
     and lets it slice edge-on, so it brakes, flutters, glides and drifts; a slow curling wind sways them all. Nearer
     pieces are larger and faster. Rectangles, squares, discs, curled streamers, and now and then the mark itself,
     printed on a paper chip.
   - NEVER IN THE WAY. One canvas over the page that takes no tap or key, made at the first win and removed with the
     last piece; one show at a time (a new win adds to it); a cap on the pieces and on every piece's time; paused while
     the tab is hidden. Reduced motion: a few pieces that drift down and fade. No sound. Nothing is drawn until a win;
     a few seconds after the page loads, while it is idle, the inks are mixed and a handful of pieces are moved once
     (no canvas), so the first win starts as smoothly as the tenth.
   A game never waits on this file and never breaks with it: every call is guarded, and a missing file changes nothing. */
(function () {
  'use strict';
  if (window.ConfettiFX) return;
  var WIN = window, DOC = document;

  /* ==== THE TIERS: how big a win's confetti is, by its multiple (what came back over what was staked) ==== */
  var TIER = {
    BURST: 2.5,     /* from 2.5x (a blackjack pays 2.5x): the burst. Under it (an even-money win is 2x): the pop */
    SHOW: 5         /* from 5x, and every win marked big (an all-in won at the poker table, a jackpot): the full show */
  };
  /* o: { net: what was won over the stake (a win is more than 0), stake: what was staked, mult: the multiple when the
     game knows it, big: true for the full show whatever the multiple } -> 0 (nothing), 1 pop, 2 burst, 3 show */
  function tierOf(o) {
    o = o || {};
    var net = Number(o.net), stake = Number(o.stake), mult = Number(o.mult);
    if (!(net > 0)) return 0;
    if (o.big) return 3;
    if (!(mult > 0) && stake > 0) mult = (stake + net) / stake;
    return mult >= TIER.SHOW ? 3 : mult >= TIER.BURST ? 2 : 1;
  }

  var RM = null; try { RM = WIN.matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) { RM = null; }
  function reduced() { return !!(RM && RM.matches); }

  /* a small random source (seeded once; the previews can replay a show frame by frame) */
  var seed = (Math.random() * 4294967296) >>> 0;
  function rnd() { seed = (seed + 0x6D2B79F5) >>> 0; var t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function rr(a, b) { return a + (b - a) * rnd(); }

  /* ==== THE PAPER: confetti's inks, from the site's own (the green of a win, the rose, ink, the poker room's brass as
     foil, the mint and blush of the up and down keys, the amber), each a ramp from shade to light ==== */
  var INKS = [      /* [ink, how often, foil, how far the light lifts it toward white] */
    ['#2e7a4c', 19, 0, 0.42],      /* green */
    ['#c4505f', 15, 0, 0.42],      /* rose */
    ['#2a2520', 11, 0, 0.16],      /* ink: lit, a dark sheen, never a grey */
    ['#d2a94f', 16, 1, 0.92],      /* brass foil */
    ['#8fd1b1', 13, 0, 0.36],      /* mint */
    ['#f0a7b5', 10, 0, 0.36],      /* blush */
    ['#e3aa3c', 9, 0, 0.4]         /* amber */
  ];
  var LV = 48, LUT = null, INK_SUM = 0;
  function lin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function enc(v) { v = v < 0 ? 0 : v > 1 ? 1 : v; v = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; return Math.round(v * 255); }
  /* shade to light, worked in linear light: 0 a face turned from the light, about 0.58 the ink as printed, 1 the face
     square to the light (paper whitens a little; foil goes to a near-white glint) */
  function ramp(hex, foil, lift) {
    var r = lin(parseInt(hex.slice(1, 3), 16)), g = lin(parseInt(hex.slice(3, 5), 16)), b = lin(parseInt(hex.slice(5, 7), 16)), out = [], i, t, m, R, G, B;
    for (i = 0; i < LV; i++) {
      t = i / (LV - 1);
      if (t < 0.58) { m = (foil ? 0.13 : 0.2) + (foil ? 0.87 : 0.8) * (t / 0.58); R = r * m; G = g * m; B = b * m; }
      else { m = (t - 0.58) / 0.42; m = foil ? m * m * lift : m * lift; R = r + (1 - r) * m; G = g + (0.975 - g) * m; B = b + (0.9 - b) * m; }
      out.push('#' + ((1 << 24) | (enc(R) << 16) | (enc(G) << 8) | enc(B)).toString(16).slice(1));
    }
    return out;
  }
  function inks() {
    if (LUT) return;
    LUT = INKS.map(function (k) { INK_SUM += k[1]; return ramp(k[0], k[2], k[3]); });
  }
  function pickInk() { var x = rnd() * INK_SUM, i; for (i = 0; i < INKS.length; i++) { x -= INKS[i][1]; if (x < 0) return i; } return 0; }

  /* the light: from the upper left, in front (screen x right, y down, z toward you); H halfway to the eye, for the glint */
  var LX = -0.34, LY = -0.56, LZ = 0.76, HX, HY, HZ;
  (function () { var m = Math.sqrt(LX * LX + LY * LY + LZ * LZ); LX /= m; LY /= m; LZ /= m; HX = LX; HY = LY; HZ = LZ + 1; m = Math.sqrt(HX * HX + HY * HY + HZ * HZ); HX /= m; HY /= m; HZ /= m; })();
  /* how lit a face is, as a step of its ink's ramp. n: the face's normal (either side: paper shows two faces); edge:
     less than 1 as the sheet turns edge-on (the thin edge of paper is dark). Paper: the light on it, a little light through
     it from behind, a soft sheen. Foil is a mirror: it shows what it faces, the bright room above (a ceiling, a window)
     or the dim floor, and flashes when it catches the light itself, so it goes dark to gold to white as it turns. */
  function lit(nx, ny, nz, foil, edge) {
    if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    var dl = nx * LX + ny * LY + nz * LZ, t, s;
    if (foil) {
      var rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1, up = 0.55 - 0.4 * ry + 0.1 * rz, g = rx * LX + ry * LY + rz * LZ;
      up = up < 0 ? 0 : up > 1 ? 1 : up;
      g = g > 0 ? g : 0; s = g * g; s *= s; g = s * s * g * g;      /* the glint: g^10 */
      t = 0.06 + 0.7 * up + 0.75 * g;
    } else {
      var dh = nx * HX + ny * HY + nz * HZ;
      if (dh < 0) dh = 0;
      s = dh * dh; s *= s; s *= s; s *= s;                 /* dh^16 */
      t = 0.33 + 0.4 * (dl > 0 ? dl : -0.35 * dl) + 0.22 * s;
    }
    t *= edge;
    return t >= 1 ? LV - 1 : t <= 0 ? 0 : (t * (LV - 1)) | 0;
  }

  /* the mark, printed on a paper chip: a poker chip's ink rim and its cream inserts, the card back's cream inlay and
     dotted ring, and in it the favicon's c with the cursor in rose. The same print on both faces. */
  var MARK = null;
  function mark() {
    if (MARK !== null) return MARK;
    MARK = false;
    try {
      var S = 192, R = S / 2, cv = DOC.createElement('canvas'), g, i; cv.width = cv.height = S; g = cv.getContext('2d');
      g.translate(R, R);
      g.fillStyle = '#2a2520'; g.beginPath(); g.arc(0, 0, R * 0.985, 0, 6.2832); g.fill();
      g.fillStyle = '#f4ecd8';
      for (i = 0; i < 6; i++) { g.save(); g.rotate(i * 1.0472 + 0.52); g.fillRect(-R * 0.15, -R * 0.94, R * 0.3, R * 0.16); g.restore(); }
      g.beginPath(); g.arc(0, 0, R * 0.68, 0, 6.2832); g.fill();
      g.strokeStyle = '#2a2520'; g.lineWidth = R * 0.04; g.setLineDash([R * 0.055, R * 0.075]);
      g.beginPath(); g.arc(0, 0, R * 0.57, 0, 6.2832); g.stroke(); g.setLineDash([]);
      var k = R * 0.6 / 12; g.scale(k, k); g.translate(-8, -7.5);
      g.fillStyle = '#2a2520';
      g.fill(new Path2D('M2 6.5C2 8.567 3.569 10 5.857 10C7.364 10 8.429 9.349 8.997 8.556L6.883 7.714C6.62 7.934 6.272 8.072 5.845 8.072C4.878 8.072 4.205 7.464 4.205 6.5C4.205 5.536 4.878 4.928 5.845 4.928C6.271 4.928 6.617 5.065 6.88 5.284L9 4.453C8.432 3.653 7.367 3 5.857 3C3.569 3 2 4.433 2 6.5Z'));
      g.fillStyle = '#b44855'; g.fillRect(9, 10, 5, 2);
      MARK = cv;
    } catch (e) { MARK = false; }
    return MARK;
  }
  /* the light on a chip: its print darkened or lit as a sheet of paper would be (shade steps made once) */
  var CHIP_SHADE = null;
  function chipShade(lv) {
    if (!CHIP_SHADE) { CHIP_SHADE = []; for (var i = 0; i < LV; i++) { var t = i / (LV - 1); CHIP_SHADE.push(t < 0.56 ? 'rgba(24,20,16,' + ((0.56 - t) * 0.95).toFixed(3) + ')' : 'rgba(255,251,240,' + ((t - 0.56) * 0.75).toFixed(3) + ')'); } }
    return CHIP_SHADE[lv];
  }

  /* ==== THE PIECES ==== */
  var RECT = 0, SQUARE = 1, DISC = 2, CURL = 3, CHIP = 4;
  var E = { cv: null, c: null, W: 0, H: 0, D: 1, U: 1, list: [], raf: 0, last: 0, t: 0, manual: false, hidden: !!DOC.hidden, dirty: false, cap: 420, popAt: -1e9, heat: 0,
    st: { frames: 0, work: 0, workMax: 0, gap: 0, gapMax: 0, peak: 0 } };
  var MAXAGE = 9;            /* no piece stays longer than this (s); it fades over its last 0.8 s */

  /* the air, in the screen's height per second (so a phone and a wide screen fall alike): gravity; the press of the air
     on a face square to its way (a sheet held broadside falls at about 0.18 of the screen a second); the small drag
     along it (edge-on it falls about four times as fast) */
  var G = 1.0, CN = 34, CT = 2.6;

  /* a piece's way up and its turning: the line in its plane at angle al (its own frame) lies along the level line at
     angle ph from the screen's across (x) toward you (z), turned th about it; it turns about that line at tum (rad/s)
     and about its face at spin. The quaternion: a turn of th about the level line, after the shortest turn that takes
     the piece's line onto it. */
  function level(p, ph, al, th, tum, spin) {
    var Ax = Math.cos(ph), Az = Math.sin(ph), ex = Math.cos(al), ey = Math.sin(al);
    var w = 1 + ex * Ax, x = ey * Az, y = -ex * Az, z = -ey * Ax, m;
    if (w < 1e-6) { w = 0; x = 0; y = 0; z = 1; }      /* (opposite: half a turn about the face) */
    m = 1 / Math.sqrt(w * w + x * x + y * y + z * z); w *= m; x *= m; y *= m; z *= m;
    var c = Math.cos(th / 2), s = Math.sin(th / 2), bw = c, bx = Ax * s, bz = Az * s;      /* the turn about (Ax, 0, Az) */
    p.qw = bw * w - bx * x - bz * z;
    p.qx = bw * x + bx * w + (0 * z - bz * y);
    p.qy = bw * y + (bz * x - bx * z);
    p.qz = bw * z + bz * w + (bx * y - 0 * x);
    p.wx = ex * tum; p.wy = ey * tum; p.wz = spin;
  }
  /* a piece: kind, where, its speed (screen px / s), its depth (s: 1 is the middle distance; nearer is larger and faster),
     a wait before it starts (s) */
  function piece(kind, x, y, vx, vy, s, wait) {
    var U = E.U, H = E.H, p = { k: kind, x: x, y: y, vx: vx, vy: vy, s: s, age: -wait, life: 1e9, grow: 0, jet: 0, ramp: 0.1, fade: 1, c: 0, foil: 0, w: 0, h: 0, r: 0 };
    if (kind === RECT) { p.w = rr(5.2, 6.8) * U; p.h = p.w * rr(1.5, 2.2); }
    else if (kind === SQUARE) { p.w = rr(6.8, 8.2) * U; p.h = p.w * rr(0.92, 1.08); }
    else if (kind === DISC) { p.w = p.h = rr(6.6, 8.2) * U; }
    else if (kind === CHIP) { p.w = p.h = rr(17, 18.5) * U; }
    else curl(p, U);
    p.r = kind === CURL ? p.r : Math.max(p.w, p.h) * 1.42;
    if (kind === CHIP && s < 1) s = p.s = rr(1, 1.2);      /* (the chip is never far off: its mark must read) */
    p.c = kind === CHIP ? -1 : pickInk(); if (kind === DISC) while (p.c === 2) p.c = pickInk();      /* (a disc of ink reads as a hole) */
    p.foil = p.c >= 0 ? INKS[p.c][2] : 0;
    var bend = rr(0.03, 0.14); p.cb = Math.cos(bend); p.sb = Math.sin(bend);      /* how bent this sheet is along its middle */
    /* how it turns, as falling paper does: end over end about a line in its own plane that is level with the floor
       (mostly across the screen, so it flips toward you and away and shows both faces), some floating, most turning
       steadily, a few spinning fast; and slowly about its face */
    var q = rnd(), tum = q < 0.28 ? rr(1.6, 3.6) : q < 0.82 ? rr(4, 7.5) : rr(8, 12.5);
    if (kind === CHIP) tum *= 0.55;
    if (kind === CURL) tum *= 0.7;
    level(p, rr(-0.95, 0.95), rnd() * 6.2832, rnd() * 6.2832, tum, rr(-1.3, 1.3));
    /* its fall: nearer pieces cross the screen faster (they are nearer); each sheet a little heavier or lighter */
    p.g = G * H * s; p.cn = CN / H / s * rr(0.8, 1.3); p.ct = CT * rr(0.85, 1.2);
    if (kind === CURL) { p.cn *= 0.55; p.ct *= 0.8; }
    if (kind === CHIP) { p.cn *= 0.8; }
    return p;
  }
  /* a curled streamer: a strip wound part way round a cylinder, twisting as it goes (a curl of ribbon), cut in quads;
     each quad: four corners and its normal, in the piece's own frame */
  function curl(p, U) {
    var K = 8, wide = rr(2.6, 3.5) * U, R = rr(5.2, 7.6) * U, turn = rr(3.6, 6.2), pitch = rr(0.7, 1.3) * wide, g = new Float32Array(K * 15), i, j, o, th, t0, t1, d = turn / K * 0.14;
    var cx = 0, cz = 0;
    for (i = 0; i <= 8; i++) { th = -turn / 2 + turn * i / 8; cx += R * Math.sin(th) / 9; cz += R * (1 - Math.cos(th)) / 9; }
    for (j = 0; j < K; j++) {
      t0 = -turn / 2 + turn * j / K - d; t1 = -turn / 2 + turn * (j + 1) / K + d; o = j * 15;
      /* corners: (t0, -w), (t1, -w), (t1, +w), (t0, +w) */
      g[o] = R * Math.sin(t0) - cx; g[o + 1] = pitch * t0 - wide / 2; g[o + 2] = R * (1 - Math.cos(t0)) - cz;
      g[o + 3] = R * Math.sin(t1) - cx; g[o + 4] = pitch * t1 - wide / 2; g[o + 5] = R * (1 - Math.cos(t1)) - cz;
      g[o + 6] = g[o + 3]; g[o + 7] = pitch * t1 + wide / 2; g[o + 8] = g[o + 5];
      g[o + 9] = g[o]; g[o + 10] = pitch * t0 + wide / 2; g[o + 11] = g[o + 2];
      th = (t0 + t1) / 2; g[o + 12] = Math.sin(th); g[o + 13] = 0; g[o + 14] = -Math.cos(th);
    }
    p.geo = g; p.K = K; p.r = R * 1.25 + wide + pitch * turn / 2;
    p.zs = new Float32Array(K); p.ord = new Uint8Array(K); p.pts = new Float32Array(K * 8); p.lv = new Uint8Array(K);
  }

  /* ==== THE AIR ==== */
  var WX = 0, WY = 0;
  /* a slow curling wind: the curl of two soft waves, psi = sin X cos Y / k1 + 0.5 sin Z / k2 (it swirls; it never pushes
     everything one way), at about 0.075 of the screen a second */
  function wind(x, y, t) {
    var H = E.H, k1 = 5.6 / H, k2 = 10.5 / H, A = 0.075 * H;
    var X = x * k1 + 0.5 * t, Y = y * k1 * 0.85 - 0.37 * t, Z = (0.7 * x - y) * k2 + 0.8 * t + 1.7;
    var sx = Math.sin(X), cx = Math.cos(X), sy = Math.sin(Y), cy = Math.cos(Y), cz = Math.cos(Z);
    WX = A * (-0.85 * sx * sy - 0.5 * cz);
    WY = -A * (cx * cy + 0.35 * cz);
  }
  /* one step of a piece: it turns; the air presses on its face (worked implicitly, so a fast throw never overshoots) and
     drags along it; the wind; gravity. Thrown fast, paper flies as a cloud in its own blast of air, and the press on each
     face counts for less (b): it brakes the cloud without flinging single pieces sideways; slow, each sheet is on its
     own and flutters and glides. */
  function move(p, h, t) {
    p.age += h;
    if (p.age < 0) return;
    var H = E.H, qw = p.qw, qx = p.qx, qy = p.qy, qz = p.qz, sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy), k = 0.62 + 0.38 * Math.min(2.4, sp / (0.3 * H)), hh = 0.5 * h * k;
    var wx = p.wx, wy = p.wy, wz = p.wz;
    var nw = qw + hh * (-qx * wx - qy * wy - qz * wz), nx = qx + hh * (qw * wx + qy * wz - qz * wy), ny = qy + hh * (qw * wy - qx * wz + qz * wx), nz = qz + hh * (qw * wz + qx * wy - qy * wx);
    var m = 1 / Math.sqrt(nw * nw + nx * nx + ny * ny + nz * nz);
    qw = p.qw = nw * m; qx = p.qx = nx * m; qy = p.qy = ny * m; qz = p.qz = nz * m;
    var Nx = 2 * (qx * qz + qw * qy), Ny = 2 * (qy * qz - qw * qx), s2 = Nx * Nx + Ny * Ny;
    wind(p.x, p.y, t);
    var jm = p.jet <= 0 ? 1 : p.age < p.jet ? 0.05 : 1 - 0.95 * Math.exp((p.jet - p.age) / p.ramp);      /* a cannon's or a popper's own blast carries its paper for p.jet s, then lets go */
    var rx = p.vx - WX * jm, ry = p.vy - WY * jm, c = p.cn * jm, b = 1 / (1 + Math.max(0, sp / H - 0.4) * 0.9);
    if (s2 > 1e-5) {
      var vn = rx * Nx + ry * Ny, an = Math.abs(vn), a = -h * c * b * vn * an / (1 + h * c * b * s2 * an);
      rx += a * Nx; ry += a * Ny;
    }
    m = 1 / (1 + h * (p.ct * jm + c * (1 - b) * 0.42 * Math.sqrt(rx * rx + ry * ry)));
    rx *= m; ry *= m;
    p.vx = rx + WX * jm; p.vy = ry + WY * jm + p.g * h;
    p.x += p.vx * h; p.y += p.vy * h;
  }

  /* ==== THE CANVAS ==== */
  function canvas() {
    if (E.cv) return true;
    if (!DOC.body) return false;
    var cv = DOC.createElement('canvas'), c;
    cv.className = 'cf-fx'; cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;margin:0;padding:0;border:0;pointer-events:none;z-index:2147483000;background:transparent';
    DOC.body.appendChild(cv);
    try { c = cv.getContext('2d'); } catch (e) { c = null; }
    if (!c) { cv.parentNode.removeChild(cv); return false; }
    E.cv = cv; E.c = c;
    size();
    return true;
  }
  function size() {
    var cv = E.cv, w = cv.clientWidth || WIN.innerWidth || 390, h = cv.clientHeight || WIN.innerHeight || 844, d = Math.min(3, WIN.devicePixelRatio || 1);
    E.W = w; E.H = h; E.D = d;
    E.U = Math.max(1, Math.min(1.25, Math.min(w, h) / 390));
    var bw = Math.round(w * d), bh = Math.round(h * d);
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
  }
  function drop() {
    if (E.raf) { WIN.cancelAnimationFrame(E.raf); E.raf = 0; }
    E.list.length = 0;
    if (E.cv) { E.cv.width = E.cv.height = 0; if (E.cv.parentNode) E.cv.parentNode.removeChild(E.cv); }      /* (its memory goes at once, on a phone too) */
    E.cv = null; E.c = null;
  }

  /* ==== A FRAME ==== */
  function step(dt) {
    var list = E.list, n = list.length, i, j = 0, p, ns = Math.max(1, Math.ceil(dt / 0.02 - 1e-6)), h = dt / ns, s, t = E.t, W = E.W, H = E.H;
    for (i = 0; i < n; i++) {
      p = list[i];
      for (s = 0; s < ns; s++) move(p, h, t + s * h);
      if (p.age >= 0) {
        var r = p.r * p.s + (p.age < 1 ? 60 : 0), out = (p.y - r > H && p.vy > 0) || (p.x + r < 0 && p.vx < 0) || (p.x - r > W && p.vx > 0);      /* (a young piece is given room: a cannon's paper starts below the edge) */
        p.fade = Math.min(1, (p.life - p.age) / 0.5, (MAXAGE - p.age) / 0.8, p.grow > 0 ? p.age / 0.05 : 1);
        if (out || p.fade <= 0) continue;
      }
      list[j++] = p;
    }
    list.length = j;
    if (j > E.st.peak) E.st.peak = j;
    E.t = t + dt;
  }
  function draw() {
    var c = E.c, D = E.D, W = E.W, H = E.H, list = E.list, n = list.length, i, p, L;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, E.cv.width, E.cv.height);
    for (i = 0; i < n; i++) {
      p = list[i];
      if (p.age < 0 || p.fade <= 0.003) continue;
      var r = p.r * p.s;
      if (p.x + r < 0 || p.x - r > W || p.y + r < 0 || p.y - r > H) continue;
      var qw = p.qw, qx = p.qx, qy = p.qy, qz = p.qz;
      var ux = 1 - 2 * (qy * qy + qz * qz), uy = 2 * (qx * qy + qw * qz), uz = 2 * (qx * qz - qw * qy);
      var vx = 2 * (qx * qy - qw * qz), vy = 1 - 2 * (qx * qx + qz * qz), vz = 2 * (qy * qz + qw * qx);
      var nx = 2 * (qx * qz + qw * qy), ny = 2 * (qy * qz - qw * qx), nz = 1 - 2 * (qx * qx + qy * qy);
      var S = p.s * D * (p.grow > 0 && p.age < p.grow ? 0.3 + 0.7 * p.age / p.grow : 1), al = p.fade * (p.s < 0.8 ? 0.9 : 1);
      if (p.k === CURL) { c.globalAlpha = al; curlDraw(c, p, ux, uy, uz, vx, vy, vz, nx, ny, nz, S, D); continue; }
      var a = ux * S, b = uy * S, cc = vx * S, d = vy * S;
      /* a fast throw blurs along its way, as a camera sees it */
      var sp2 = p.vx * p.vx + p.vy * p.vy, B = 1.05 * H;
      if (sp2 > B * B) {
        var sp = Math.sqrt(sp2), kx = p.vx / sp, ky = p.vy / sp, kk = Math.min(1, (sp - B) * 0.006 / (p.h * p.s)), pa = kx * a + ky * b, pc = kx * cc + ky * d;
        a += kk * kx * pa; b += kk * ky * pa; cc += kk * kx * pc; d += kk * ky * pc; al /= 1 + 0.5 * kk;
      }
      c.globalAlpha = al;
      c.setTransform(a, b, cc, d, p.x * D, p.y * D);
      var e = nz < 0 ? -nz : nz; e = e >= 0.34 ? 1 : 0.72 + 0.82 * e;
      /* the two halves of the bent sheet: each its own light */
      var CB = p.cb, SB = p.sb, i1 = lit(nx * CB + ux * SB, ny * CB + uy * SB, nz * CB + uz * SB, p.foil, e), i2 = lit(nx * CB - ux * SB, ny * CB - uy * SB, nz * CB - uz * SB, p.foil, e), im = (i1 + i2) >> 1;
      i1 = im + (((i1 - im) * 0.6) | 0); i2 = im + (((i2 - im) * 0.6) | 0);      /* (the bend shows as a soft change of light, not a stripe) */
      L = LUT[p.c < 0 ? 0 : p.c];
      var w2 = p.w / 2, h2 = p.h / 2;
      if (p.k === CHIP) {
        var mk = mark();
        if (mk) {
          if (nz < 0) c.transform(-1, 0, 0, 1, 0, 0);      /* (the back is printed too, and reads the right way round) */
          c.drawImage(mk, -w2, -w2, 2 * w2, 2 * w2);
          c.fillStyle = chipShade((i1 + i2) >> 1); c.beginPath(); c.arc(0, 0, w2 * 0.985, 0, 6.2832); c.fill();
        }
      } else if (p.k === DISC) {
        c.fillStyle = L[i1]; c.beginPath(); c.arc(0, 0, w2, 0, 6.2832); c.fill();
        if (i2 !== i1) { c.fillStyle = L[i2]; c.beginPath(); c.arc(0, 0, w2, -1.5708, 1.5708); c.fill(); }
      } else {
        c.fillStyle = L[i1]; c.fillRect(-w2, -h2, 2 * w2, 2 * h2);
        if (i2 !== i1) { c.fillStyle = L[i2]; c.fillRect(0, -h2, w2, 2 * h2); }      /* (one fill when both halves have the same light) */
      }
    }
    c.globalAlpha = 1;
  }
  /* a curl: its quads turned with the piece, drawn far to near, each lit by its own normal (quads in a row with the same
     light are one fill: fewer calls, and no seam between them) */
  function curlDraw(c, p, ux, uy, uz, vx, vy, vz, nx, ny, nz, S, D) {
    var g = p.geo, K = p.K, zs = p.zs, ord = p.ord, pts = p.pts, lv = p.lv, j, o, q, X = p.x * D, Y = p.y * D, L = LUT[p.c], px, py, pz, mx, mz, e;
    for (j = 0; j < K; j++) {
      o = j * 15; q = j * 8;
      for (var k = 0; k < 4; k++) {
        px = g[o + k * 3]; py = g[o + k * 3 + 1]; pz = g[o + k * 3 + 2];
        pts[q + k * 2] = X + (ux * px + vx * py + nx * pz) * S;
        pts[q + k * 2 + 1] = Y + (uy * px + vy * py + ny * pz) * S;
      }
      px = (g[o] + g[o + 3]) / 2; py = (g[o + 1] + g[o + 4] + g[o + 7] + g[o + 10]) / 4; pz = (g[o + 2] + g[o + 5]) / 2;      /* (the quad's middle, for its depth) */
      zs[j] = uz * px + vz * py + nz * pz;
      mx = g[o + 12]; mz = g[o + 14];
      var Nx = ux * mx + nx * mz, Ny = uy * mx + ny * mz, Nz = uz * mx + nz * mz;
      e = Nz < 0 ? -Nz : Nz; e = e >= 0.3 ? 1 : 0.72 + 0.93 * e;
      lv[j] = lit(Nx, Ny, Nz, p.foil, e);
      ord[j] = j;
    }
    for (j = 1; j < K; j++) { var v = ord[j], z = zs[v], i = j - 1; while (i >= 0 && zs[ord[i]] > z) { ord[i + 1] = ord[i]; i--; } ord[i + 1] = v; }
    c.setTransform(1, 0, 0, 1, 0, 0);
    var cur = -1;
    for (j = 0; j < K; j++) {
      q = ord[j] * 8;
      if (lv[ord[j]] !== cur) { if (cur >= 0) c.fill(); cur = lv[ord[j]]; c.fillStyle = L[cur]; c.beginPath(); }
      c.moveTo(pts[q], pts[q + 1]); c.lineTo(pts[q + 2], pts[q + 3]); c.lineTo(pts[q + 4], pts[q + 5]); c.lineTo(pts[q + 6], pts[q + 7]); c.closePath();
    }
    c.fill();
  }
  function frame(now) {
    E.raf = 0;
    if (E.manual || E.hidden || !E.cv) return;
    var gap = now - E.last, dt = Math.min(0.05, Math.max(0, gap / 1000)), t0 = performance.now();
    E.last = now;
    if (E.dirty) { E.dirty = false; size(); }      /* (measured again only when the window changed: no layout read in a frame) */
    step(dt);
    if (!E.list.length) { drop(); return; }
    draw();
    var st = E.st, work = performance.now() - t0;
    st.frames++; st.work += work; if (work > st.workMax) st.workMax = work;
    if (st.frames > 1) { st.gap += gap; if (gap > st.gapMax) st.gapMax = gap; }
    E.raf = WIN.requestAnimationFrame(frame);
  }
  function run() {
    if (E.manual || E.hidden || E.raf || !E.cv) return;
    E.last = performance.now();
    E.raf = WIN.requestAnimationFrame(frame);
  }
  WIN.addEventListener('resize', function () { E.dirty = true; });
  DOC.addEventListener('visibilitychange', function () {
    E.hidden = DOC.hidden;
    if (E.hidden) { if (E.raf) { WIN.cancelAnimationFrame(E.raf); E.raf = 0; } }
    else run();
  });

  /* ==== THE SHOWS ==== */
  /* a depth for a piece: most in the middle distance, a few far (small, slow, a touch faded), now and then one near */
  function depth() { var q = rnd(); return q < 0.05 ? rr(1.55, 2.05) : q < 0.22 ? rr(0.6, 0.8) : rr(0.82, 1.3); }
  function kind(curls) { var q = rnd(); return q < curls ? CURL : q < curls + 0.15 ? DISC : q < curls + 0.33 ? SQUARE : RECT; }
  function add(p) { if (E.list.length < E.cap) E.list.push(p); }
  /* a popper at the win: paper thrown up and out into a dome over the win (wide as rise allows, never off the top of the
     screen), then falling back over it. n pieces; rise: how high (of the screen's height); life: how long each lasts (s) */
  function popper(o, n, rise, life, curls, chips) {
    var W = E.W, H = E.H, rx = Math.min(0.3 * W, 0.28 * H), ry = Math.min(rise * H, Math.max(0.1 * H, o.y - 0.08 * H)), i, p, a, v, s, tx, ty, d;
    for (i = 0; i < n; i++) {
      s = depth(); v = rr(1.35, 1.85) * H;
      tx = rr(-1, 1) * rr(0.25, 1) * rx; ty = -rr(0.3, 1) * ry * (1 - 0.5 * Math.abs(tx) / rx);
      a = Math.atan2(ty, tx); d = Math.sqrt(tx * tx + ty * ty);
      p = piece(i < chips ? CHIP : kind(curls), o.x + rr(-12, 12), o.y + rr(-8, 8), Math.cos(a) * v * s, Math.sin(a) * v * s, s, rr(0, 0.05));
      p.jet = Math.max(0.02, (d - 0.05 * H * s) / (v * s)); p.ramp = 0.05; p.grow = 0.09; p.life = life > 0 ? rr(0.75, 1.15) * life : 1e9;
      add(p);
    }
  }
  /* a cannon from a lower corner (side -1 left, 1 right): a stream of paper toward the upper middle, each piece carried
     by the blast for its own share of the way (so some stop low, most high, a few go over the top and fall back in) */
  function cannon(side, n, reach, chips) {
    var W = E.W, H = E.H, x0 = side < 0 ? -8 : W + 8, y0 = H + 8, i, p, a, v, s, d;
    var far = Math.min(W * 0.64, Math.max(W * 0.32, 0.55 * H)), tx = side < 0 ? far : W - far, ty = H * (1 - 0.86 * reach), dx = tx - x0, dy = ty - y0, D = Math.sqrt(dx * dx + dy * dy), base = Math.atan2(dy, dx);
    var fan = 0.2 + 0.09 * Math.max(0, Math.min(1.2, W / H - 0.5));      /* (a wide screen: each cannon fans wider over its own half) */
    for (i = 0; i < n; i++) {
      a = base + rr(-fan, fan); v = rr(2.9, 3.7) * H; s = depth(); d = rr(0.55, 1.2) * D;
      p = piece(i < chips ? CHIP : kind(0.12), x0 + rr(-10, 10) * side, y0 + rr(-6, 14), Math.cos(a) * v * s, Math.sin(a) * v * s, s, rr(0, 0.2));
      p.jet = Math.max(0.04, (d - 0.1 * H) / (v * s));
      add(p);
    }
  }
  /* the slow fall over the whole screen: paper let go above the top, a little at a time */
  function rain(n, over, chips) {
    var W = E.W, H = E.H, i, p, s;
    for (i = 0; i < n; i++) {
      s = depth();
      p = piece(i < chips ? CHIP : kind(0.1), rr(-0.04, 1.04) * W, -rr(0.02, 0.1) * H - 12, rr(-0.04, 0.04) * H, rr(0.08, 0.18) * H * s, s, rr(0.05, over));
      add(p);
    }
  }
  /* reduced motion: a few pieces near the win that drift a little and fade (no throw, little turning) */
  function gentle(o, n) {
    var W = E.W, H = E.H, i, p;
    for (i = 0; i < n; i++) {
      p = piece(kind(0), o.x + rr(-0.3, 0.3) * Math.min(W, 520), o.y - rr(0.02, 0.2) * H, 0, rr(0.015, 0.04) * H, rr(0.85, 1.15), rr(0, 0.25));
      p.wx *= 0.16; p.wy *= 0.16; p.wz *= 0.2; p.g = 0; p.cn = 0; p.ct = 0; p.grow = 0.3; p.life = rr(1.6, 2.1);
      add(p);
    }
  }
  function byDepth(a, b) { return a.s - b.s; }
  /* where a win is on the screen: an element, a rect, or a point; anywhere else, the middle a little low */
  function point(at) {
    var W = E.W, H = E.H, x = W / 2, y = H * 0.6, r;
    try {
      r = at && typeof at.getBoundingClientRect === 'function' ? at.getBoundingClientRect() : at;
      if (r && r.width == null && isFinite(r.x) && isFinite(r.y)) { x = r.x; y = r.y; }
      else if (r && r.width > 0 && r.height > 0) { x = r.left + r.width / 2; y = r.top + r.height / 2; }
    } catch (e) { /* the middle */ }
    return { x: Math.max(W * 0.1, Math.min(W * 0.9, x)), y: Math.max(H * 0.18, Math.min(H * 0.94, y)) };
  }
  /* the show for a tier (1 pop, 2 burst, 3 the full show), from where the win is */
  function fire(tier, at) {
    tier = Math.max(1, Math.min(3, Math.round(Number(tier) || 0)));
    var quiet = 1;
    if (tier === 1) {      /* small wins in a quick row (a plinko run, slots on auto): one pop for a cluster, and each adds less */
      var w = performance.now() / 1000, gap = w - E.popAt;
      if (gap < 0.3) return tier;
      E.heat = E.heat * Math.exp(-gap / 3) + 1; E.popAt = w;
      quiet = Math.max(0.3, 1 / (1 + 0.6 * (E.heat - 1)));
    }
    if (!canvas()) return 0;
    size(); inks();
    var W = E.W, H = E.H, o = point(at), f = Math.pow(Math.max(1, Math.min(3.4, W * H / (390 * 844))), 0.55), room;
    E.cap = Math.round(440 * Math.pow(f, 0.9));
    room = Math.max(0.3, 1 - E.list.length / E.cap) * quiet;
    function n(x) { return Math.max(3, Math.round(x * f * room)); }
    if (reduced()) gentle(o, tier === 3 ? 18 : tier === 2 ? 13 : 9);
    else if (tier === 1) popper(o, n(40), 0.17, 2, 0.06, 0);
    else if (tier === 2) { popper(o, n(64), 0.26, 2.6, 0.1, rnd() < 0.35 ? 1 : 0); cannon(-1, n(24), 0.55, 0); cannon(1, n(24), 0.55, 0); }
    else {
      cannon(-1, n(110), 1, 1); cannon(1, n(110), 1, 0); popper(o, n(26), 0.3, 2.8, 0.08, 0);
      var nr = n(82), fall = function () { if (E.cv) { rain(nr, 1.4, 1); E.list.sort(byDepth); } };
      if (E.manual) fall(); else WIN.requestAnimationFrame(fall);      /* (the fall from the top starts later anyway: made a frame later, the first frame is lighter) */
    }
    E.list.sort(byDepth);
    run();
    return tier;
  }

  /* ==== WHAT A GAME CALLS ==== */
  /* ConfettiFX.win({ net, stake, mult, big, at, delay, id }): the confetti for a win, sized by its multiple (TIER above).
     net: what was won over the stake (nothing happens unless it is more than 0); stake; mult: the multiple when the game
     knows it; big: the full show; at: where the win is (an element, a rect or a point); delay: ms; id: the win's own name
     (a hand's number): the same win told twice throws its confetti once. Returns the tier. */
  var SEEN = [];
  function win(o) {
    try {
      var t = tierOf(o);
      if (!t) return 0;
      if (o.id != null) { var id = String(o.id); if (SEEN.indexOf(id) >= 0) return 0; SEEN.push(id); if (SEEN.length > 40) SEEN.shift(); }
      /* (the show starts on the next frame, out of the game's own work; where the win is, is read then) */
      var go = function () { try { fire(t, o.at); } catch (e) { /* never in a game's way */ } };
      if (E.manual) go();
      else if (o.delay > 0) setTimeout(function () { WIN.requestAnimationFrame(go); }, o.delay);
      else WIN.requestAnimationFrame(go);
      return t;
    } catch (e) { return 0; }
  }
  /* the warm-up, once, when the page is idle a few seconds after it loads: the inks, the chip's print, and a handful of
     pieces of every kind moved and lit off screen, in a list of their own (nothing is drawn, no canvas is made) */
  function warm() {
    try {
      if (E.cv || E.list.length) return;
      inks(); mark();
      var W0 = E.W, H0 = E.H, U0 = E.U, D0 = E.D, keep = seed, list = [], i, j, p;
      E.W = WIN.innerWidth || 390; E.H = WIN.innerHeight || 844; E.U = 1;
      for (i = 0; i < 40; i++) { p = piece(i % 5, E.W / 2, E.H / 2, rr(-1, 1) * E.H, -E.H, depth(), 0); p.jet = 0.1; list.push(p); }
      for (j = 0; j < 24; j++) for (i = 0; i < list.length; i++) { p = list[i]; move(p, 1 / 60, j / 60); lit(p.qx, p.qy, p.qz, p.foil, 1); }
      /* and drawn a few times on a canvas of 4 pixels that is never shown */
      var cv = DOC.createElement('canvas'); cv.width = cv.height = 4; E.cv = cv; E.c = cv.getContext('2d'); E.list = list; E.D = 1;
      for (i = 0; i < list.length; i++) { list[i].x = 2; list[i].y = 2; list[i].fade = 1; }
      if (E.c) for (j = 0; j < 4; j++) draw();
      E.cv = null; E.c = null; E.list = [];
      E.W = W0; E.H = H0; E.U = U0; E.D = D0; seed = keep;
    } catch (e) { /* the first win warms it instead */ }
  }
  function later() { if (WIN.requestIdleCallback) WIN.requestIdleCallback(warm, { timeout: 4000 }); else warm(); }
  if (DOC.readyState === 'complete') setTimeout(later, 2500);
  else WIN.addEventListener('load', function () { setTimeout(later, 2500); });

  WIN.ConfettiFX = {
    win: win, fire: function (tier, at) { try { return fire(tier, at); } catch (e) { return 0; } }, tierOf: tierOf, TIER: TIER,
    /* for the previews: a seed (the same show again), the clock by hand (manual, advance ms), the counts */
    _debug: {
      seed: function (n) { seed = n >>> 0; },
      manual: function (on) { E.manual = !!on; if (on && E.raf) { WIN.cancelAnimationFrame(E.raf); E.raf = 0; } if (!on) run(); },
      advance: function (ms) { var k = Math.max(1, Math.round(ms / (1000 / 60))), i; for (i = 0; i < k && E.cv; i++) { step(ms / 1000 / k); if (!E.list.length) { drop(); break; } } if (E.cv) draw(); return E.list.length; },
      stats: function () { var s = E.st; return { frames: s.frames, workAvg: s.frames ? s.work / s.frames : 0, workMax: s.workMax, gapAvg: s.frames > 1 ? s.gap / (s.frames - 1) : 0, gapMax: s.gapMax, peak: s.peak, alive: E.list.length, cap: E.cap, W: E.W, H: E.H, D: E.D }; },
      resetStats: function () { E.st = { frames: 0, work: 0, workMax: 0, gap: 0, gapMax: 0, peak: 0 }; },
      pieces: function () { return E.list; },
      stop: drop
    }
  };
})();
