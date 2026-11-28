/* confetti_ — cards.js
   What blackjack and hold'em share: the cards themselves, the shoe they come from, the way they are dealt and laid out.

   The cards are ours, drawn here in SVG and nowhere else: a cream-white face with the rank in the site's own type (large
   enough to read at arm's length on a phone), the suit as our own simple ink shape, two inks (the page's ink, and its loss
   red for hearts and diamonds); a back in confetti's own dress (ink, paper confetti pieces, the mark small in the middle);
   a hairline edge, a lip and a soft shadow, so a card has thickness.

   The motion is a real dealer's: one card at a time from the shoe at the top right, sliding to its place along a gentle
   arc, turning face up as it lands, and a small slide at the end. A hand overlaps like a hand of cards and closes up to
   stay centred as a card joins it. Everything moves by transform only (the compositor's work), so a deal keeps the frame
   rate; without motion (prefers-reduced-motion) a card is simply there.

   window.ConfettiCards: faceSvg(card), backSvg(), Table(stage, place). A card is 0..51 (gamesmath.js rankOf / suitOf). */
(function () {
  'use strict';

  var G = window.ConfettiGamesMath;
  var INK = '#2a2520', RED = '#a33d4a';
  var RM = null; try { RM = window.matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) { RM = null; }
  function reduced() { return !!(RM && RM.matches); }

  /* ---- the four suits, our own ink shapes in a 100 x 100 box ---- */
  var SUIT = {
    s: 'M50 5C42 20 30 30 18 40 6 50 4 64 12 74 20 83 34 82 44 73 43 83 39 90 31 95L69 95C61 90 57 83 56 73 66 82 80 83 88 74 96 64 94 50 82 40 70 30 58 20 50 5Z',
    h: 'M50 93C40 82 22 68 12 54 3 42 4 25 15 16 27 6 42 10 50 24 58 10 73 6 85 16 96 25 97 42 88 54 78 68 60 82 50 93Z',
    d: 'M50 4C60 22 72 36 89 50 72 64 60 78 50 96 40 78 28 64 11 50 28 36 40 22 50 4Z',
    c: 'M50 7a21 21 0 0 1 19.4 29.1 21 21 0 1 1 -11.8 35.2C59 81 63 88 70 95H30C37 88 41 81 42.4 71.3A21 21 0 1 1 30.6 36.1 21 21 0 0 1 50 7Z'
  };
  function pip(s, x, y, size, rot) {
    var k = size / 100;
    return '<path d="' + SUIT[s] + '" transform="translate(' + (x - size / 2).toFixed(2) + ' ' + (y - size / 2).toFixed(2) + ')' + (rot ? ' rotate(180 ' + (size / 2) + ' ' + (size / 2) + ')' : '') + ' scale(' + k.toFixed(4) + ')"/>';
  }
  /* the face: 100 x 140. The index top left (rank, and the suit under it) and turned at the bottom right; one big suit in
     the middle; a court card's big suit sits in a thin frame, its letter beside the index. */
  var faceCache = {};
  function faceSvg(c) {
    if (faceCache[c]) return faceCache[c];
    var r = G.rankOf(c), s = G.suitOf(c), red = s === 'h' || s === 'd', col = red ? RED : INK, ch = G.RANK_CH[r], ten = ch === '10';
    var fs = ten ? 31 : 35, ls = ten ? ' letter-spacing="-2.5"' : '', court = r >= 11 && r <= 13;
    var out = '<svg class="cd-svg" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true" focusable="false">'
      + '<rect class="cd-paper" x="0.6" y="0.6" width="98.8" height="138.8" rx="8"/>'
      + '<g fill="' + col + '">'
      + '<text class="cd-rank" x="' + (ten ? 5.5 : 8) + '" y="35" font-size="' + fs + '"' + ls + '>' + ch + '</text>'
      + pip(s, ten ? 19 : 17.5, 48, 17)
      + '<g transform="rotate(180 50 70)"><text class="cd-rank" x="' + (ten ? 5.5 : 8) + '" y="35" font-size="' + fs + '"' + ls + '>' + ch + '</text>' + pip(s, ten ? 19 : 17.5, 48, 17) + '</g>';
    if (court) {
      /* a court card: no figure, a printed double frame around its suit, the frame's corners cut like an engraving */
      out += '<path d="M33 37h34l4 4v58l-4 4H33l-4-4V41z" fill="none" stroke="' + col + '" stroke-width="1.5"/>'
        + '<path d="M35.5 40.5h29l2 2v55l-2 2h-29l-2-2v-55z" fill="none" stroke="' + col + '" stroke-width="0.7" opacity="0.7"/>'
        + pip(s, 50, 70, 30);    } else out += pip(s, 52, 72, r === 14 ? 56 : 44);
    out += '</g></svg>';
    return (faceCache[c] = out);
  }
  /* the back: ink, a printed frame, paper confetti pieces (always the same, so every back is the same back), the mark */
  var backCache = '';
  function backSvg() {
    if (backCache) return backCache;
    var inks = ['#e8dec8', '#2e7a4c', '#b44855', '#9a6400', '#8a7f66', '#e8dec8'], a = 7, i, out = '', rnd = function () { a = (a * 16807) % 2147483647; return (a - 1) / 2147483646; };
    for (i = 0; i < 34; i++) {
      var x = 12 + rnd() * 76, y = 12 + rnd() * 116, w = 4 + rnd() * 3.5, hh = 2.2 + rnd() * 1.6, rot = rnd() * 180, dx = x - 50, dy = y - 70;
      if (dx * dx + dy * dy < 330) continue;                 /* the middle stays clear for the mark */
      out += '<rect x="' + (x - w / 2).toFixed(1) + '" y="' + (y - hh / 2).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + hh.toFixed(1) + '" rx="0.5" fill="' + inks[i % inks.length] + '" transform="rotate(' + rot.toFixed(0) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')"/>';
    }
    backCache = '<svg class="cd-svg" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true" focusable="false">'
      + '<rect x="0.6" y="0.6" width="98.8" height="138.8" rx="8" fill="#2a2520" stroke="#0f0d0b" stroke-width="1.2"/>'
      + '<rect x="6" y="6" width="88" height="128" rx="4.5" fill="none" stroke="#6f6552" stroke-width="1"/>'
      + '<g opacity="0.92">' + out + '</g>'
      + '<circle cx="50" cy="70" r="15.5" fill="#f4ecd8"/><circle cx="50" cy="70" r="12.6" fill="none" stroke="#2a2520" stroke-width="0.8" stroke-dasharray="1.2 1.6"/>'
      + '<text class="cd-mark" x="49" y="75" font-size="15" text-anchor="middle">c<tspan fill="#b44855">_</tspan></text>'
      + '</svg>';
    return backCache;
  }

  /* ---- the table: cards on the page's paper, and the shoe they come from ----
     place(spot, i, n, geom, card) -> { x, y } is the page's: where card i of n in a spot lies (its top left corner, in px).
     geom: { W, H, w, h } (the stage, a card). */
  function Table(stage, place, opts) {
    var T = this;
    opts = opts || {};
    T.stage = stage; T.place = place; T.cards = []; T.geom = { W: 0, H: 0, w: 64, h: 90 }; T.sizeOf = opts.size;
    T.layer = document.createElement('div'); T.layer.className = 'cd-layer';
    T.shoe = document.createElement('div'); T.shoe.className = 'cd-shoe'; T.shoe.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 3; i++) { var b = document.createElement('div'); b.className = 'cd-shoe-c'; b.innerHTML = backSvg(); T.shoe.appendChild(b); }
    stage.appendChild(T.shoe); stage.appendChild(T.layer);
    T.fit();
  }
  /* the table's size: given (the page's: its drawing may be shown scaled as a whole, games2), or its stage's own. The shoe
     lies at the top right, level with the dealer's cards (T.shoeY, the page's), its top card where every deal starts. */
  Table.prototype.fit = function (Wd, Hd) {
    var g = this.geom;
    if (Wd == null) { var r = this.stage.getBoundingClientRect(); Wd = r.width; Hd = r.height; }
    g.W = Wd; g.H = Hd;
    var w = this.sizeOf ? this.sizeOf(g.W, g.H) : Math.round(Math.max(54, Math.min(84, g.W * 0.19)));
    g.w = w; g.h = Math.round(w * 1.4);
    this.stage.style.setProperty('--cd-w', w + 'px'); this.stage.style.setProperty('--cd-h', g.h + 'px');
    var sw = Math.round(w * 0.74), sy = this.shoeY ? this.shoeY(g) : 2;
    this.shoe.style.width = sw + 'px'; this.shoe.style.height = Math.round(sw * 1.4) + 'px'; this.shoe.style.top = Math.round(sy) + 'px';
    this.shoeAt = { x: g.W - sw - 4 - (w - sw) / 2, y: sy - (g.h - sw * 1.4) / 2 };
    this.layout(false);
  };
  /* where a card of the hand should be now */
  Table.prototype.target = function (c) {
    var n = this.cards.filter(function (x) { return x.spot === c.spot && !x.gone; }).length;
    return this.place(c.spot, c.i, n, this.geom, c);
  };
  function tilt(c) { var k = (c.card == null ? 7 : c.card) * 37 + (c.i + 1) * 11; return ((k % 9) - 4) * 0.28 + (c.side ? 90 : 0); }       /* a hand-laid card is never quite square; a doubled one lies across */
  function tf(x, y, rot, s) { return 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + rot.toFixed(2) + 'deg)' + (s && s !== 1 ? ' scale(' + s + ')' : ''); }
  Table.prototype.make = function (card, faceUp) {
    var el = document.createElement('div'), lift = document.createElement('div'), inn = document.createElement('div'), f = document.createElement('div'), b = document.createElement('div');
    el.className = 'cd'; lift.className = 'cd-lift'; inn.className = 'cd-in' + (faceUp ? '' : ' is-down');
    f.className = 'cd-f cd-face'; b.className = 'cd-f cd-back';
    if (card != null) f.innerHTML = faceSvg(card);
    b.innerHTML = backSvg();
    inn.appendChild(f); inn.appendChild(b); lift.appendChild(inn); el.appendChild(lift);
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', card != null && faceUp ? G.cardName(card) : 'a card, face down');
    return { el: el, lift: lift, inn: inn, face: f, card: card, faceUp: !!faceUp };
  };
  /* deal a card from the shoe to its spot; resolves when it has landed (and turned, when it comes face up) */
  Table.prototype.deal = function (card, spot, faceUp, ms, opts) {
    var T = this, c = T.make(card, faceUp), g = T.geom;
    c.side = !!(opts && opts.side); c.landed = false;
    c.spot = spot; c.i = T.cards.filter(function (x) { return x.spot === spot && !x.gone; }).length;
    T.cards.push(c);
    T.layer.appendChild(c.el);
    var moving = T.layout(true, c), to = T.target(c), rot = tilt(c);
    c.x = to.x; c.y = to.y; c.rot = rot;
    if (reduced()) {
      c.el.style.transform = tf(to.x, to.y, rot);
      if (faceUp) c.inn.classList.remove('is-down');
      c.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' });
      return new Promise(function (r) { setTimeout(function () { c.landed = true; r(c); }, 140); });
    }
    ms = ms || 430;
    var s = T.shoeAt, dx = to.x - s.x, dy = to.y - s.y, len = Math.sqrt(dx * dx + dy * dy) || 1, ux = dx / len, uy = dy / len;
    var mid = { x: s.x + dx * 0.55 - uy * len * 0.06, y: s.y + dy * 0.55 + ux * len * 0.06 - 10 };
    c.el.style.transform = tf(to.x, to.y, rot);
    c.el.animate([
      { transform: tf(s.x, s.y, -9, 0.96), offset: 0 },
      { transform: tf(mid.x, mid.y, -3 + rot * 0.5, 1.035), offset: 0.52 },
      { transform: tf(to.x + ux * 5, to.y + uy * 5, rot + 0.6, 1.0), offset: 0.86 },
      { transform: tf(to.x, to.y, rot, 1), offset: 1 }
    ], { duration: ms, easing: 'cubic-bezier(0.25, 0.65, 0.3, 1)' });
    var done = new Promise(function (r) { setTimeout(r, ms); });
    if (faceUp) {
      c.inn.classList.add('is-down');
      c.inn.animate([{ transform: 'rotateY(180deg)', offset: 0 }, { transform: 'rotateY(180deg)', offset: 0.42 }, { transform: 'rotateY(0deg)', offset: 0.9 }, { transform: 'rotateY(0deg)', offset: 1 }],
        { duration: ms, easing: 'ease-in-out' });
      setTimeout(function () { c.inn.classList.remove('is-down'); }, ms * 0.66);
    }
    return Promise.all([done, moving]).then(function () { c.landed = true; return c; });
  };
  /* a card lying face down turns face up where it lies (the dealer's cards at the showdown) */
  Table.prototype.turn = function (c, card) {
    c.card = card; c.face.innerHTML = faceSvg(card); c.faceUp = true;
    c.el.setAttribute('aria-label', G.cardName(card));
    if (reduced()) { c.inn.classList.remove('is-down'); return Promise.resolve(c); }
    c.inn.classList.remove('is-down');
    c.inn.animate([{ transform: 'translateY(0) rotateY(180deg)' }, { transform: 'translateY(-8px) rotateY(90deg)', offset: 0.5 }, { transform: 'translateY(0) rotateY(0deg)' }], { duration: 380, easing: 'ease-in-out' });
    return new Promise(function (r) { setTimeout(function () { r(c); }, 390); });
  };
  /* every card to where its hand puts it now; the ones that moved slide there (a hand closing up as a card joins it) */
  Table.prototype.layout = function (animate, except) {
    var T = this, longest = 0;
    T.cards.forEach(function (c) {
      if (c.gone || c === except) return;
      var to = T.target(c), rot = tilt(c);
      if (c.x != null && animate && !reduced() && (Math.abs(c.x - to.x) > 0.5 || Math.abs(c.y - to.y) > 0.5)) {
        c.el.animate([{ transform: tf(c.x, c.y, c.rot) }, { transform: tf(to.x, to.y, rot) }], { duration: 260, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)' });
        longest = 260;
      }
      c.x = to.x; c.y = to.y; c.rot = rot;
      c.el.style.transform = tf(to.x, to.y, rot);
    });
    return new Promise(function (r) { setTimeout(r, longest); });
  };
  /* a hand split: its second card becomes the first card of a new hand */
  Table.prototype.move = function (c, spot, i) { c.spot = spot; c.i = i; return this.layout(true); };
  /* the table cleared for the next deal: the cards gather and slide off to the left, the newest first */
  Table.prototype.sweep = function () {
    var T = this, list = T.cards.filter(function (c) { return !c.gone; });
    T.cards = [];
    if (!list.length) return Promise.resolve();
    if (reduced()) { list.forEach(function (c) { c.el.remove(); }); return Promise.resolve(); }
    list.forEach(function (c, k) {
      c.gone = true;
      c.el.animate([{ transform: tf(c.x, c.y, c.rot), opacity: 1 }, { transform: tf(-T.geom.w * 1.3, c.y + 10, c.rot - 8), opacity: 0 }],
        { duration: 300, delay: (list.length - 1 - k) * 28, easing: 'cubic-bezier(0.5, 0, 0.75, 0.4)', fill: 'forwards' });
    });
    return new Promise(function (r) { setTimeout(function () { list.forEach(function (c) { c.el.remove(); }); r(); }, 300 + list.length * 28); });
  };
  /* the showdown: the cards that make a hand lift a few pixels, the rest step back (null: all as they were) */
  Table.prototype.mark = function (lifted) {
    this.cards.forEach(function (c) {
      var on = lifted && lifted.indexOf(c) >= 0;
      c.lift.classList.toggle('is-up', !!on); c.lift.classList.toggle('is-dim', !!lifted && !on);
    });
  };
  /* a hand in play stands a little off the paper, with a deeper shadow (null: every card lies flat) */
  Table.prototype.raise = function (list) { this.cards.forEach(function (c) { c.lift.classList.toggle('is-up', !!list && list.indexOf(c) >= 0); }); };
  Table.prototype.spotCards = function (spot) { return this.cards.filter(function (c) { return c.spot === spot && !c.gone; }); };

  /* ---- the table at rest (games2): the game's own drawing while nothing is dealt, never an empty dashed box ----
     a hand face down, fanned as a hand is held (blackjack): n backs of width w turning about a point under them */
  function fan(box, n, w) {
    box.textContent = '';
    var h = Math.round(w * 1.4), spread = 9, mid = (n - 1) / 2, i;
    for (i = 0; i < n; i++) {
      var c = document.createElement('div'), a = (i - mid) * spread;
      c.className = 'cd-fan-c';
      c.style.width = w + 'px'; c.style.height = h + 'px'; c.style.marginLeft = (-w / 2) + 'px';
      c.style.transform = 'translateX(' + ((i - mid) * w * 0.2).toFixed(1) + 'px) rotate(' + a.toFixed(1) + 'deg)';
      c.innerHTML = backSvg();
      box.appendChild(c);
    }
    box.style.width = Math.round(w * (1 + (n - 1) * 0.2) + h * 0.45) + 'px'; box.style.height = Math.round(h * 1.08) + 'px';
  }
  /* ---- a card table on a phone (games2): the dealer's hand, yours and the keys by the thumb always whole above the
     fold, and the amount's keys whole or away, never half under the bar ----
     'keep' (a tall phone): the amount stays under the table (shut while a hand is dealt) and the table takes the height
       left between them with the second key row showing; nothing changes size from hand to hand.
     'away' (a short phone): both do not fit, so while a hand is on the table the table takes the whole screen above the
       keys and the amount is away; when the hand is over and the cards are collected, the amount comes back whole under
       a smaller table (or, on the very smallest screens, just under the table: one scroll down).
     'desk' (1280 px and up): the stage's own size (the amount and the keys stand beside the table there).
     o: { stage, main, root, cta, sayRow, keys2 (or null) and its height keys2H, formK (the amount: its label, box and keys,
     measured while it shows), minKeep (the table's height at a good card size), minRest, sayExtra (room kept under the
     table for the line over the keys to grow into when a result is said), away (always away while a hand is on the
     table) } -> { mode, playH, restH } */
  function fitPhone(o) {
    if (window.innerWidth >= 1280) return { mode: 'desk' };      /* (under 1280 px the amount sits under the table: a phone's sum, a tablet's too) */
    var sc = o.stage.closest('.gm-table'), sr = o.stage.getBoundingClientRect(), top = sr.top + o.main.scrollTop + (sc ? sc.scrollTop : 0), bottom = o.root.getBoundingClientRect().bottom;
    var cs = getComputedStyle(o.cta), gap = parseFloat(cs.rowGap) || 6, minSay = parseFloat(getComputedStyle(o.sayRow).minHeight) || 0;
    var ctaRest = o.cta.offsetHeight - Math.max(0, o.sayRow.offsetHeight - minSay) - (o.keys2 && !o.keys2.hidden ? o.keys2.offsetHeight + gap : 0);
    var ctaPlay = ctaRest + (o.keys2 ? o.keys2H + gap : 0);
    /* (at rest one line of room is kept too: a limit's reason over the key can take two lines, and then covers no key) */
    var availPlay = Math.floor(bottom - ctaPlay - top - 6 - (o.sayExtra || 0)), availRest = Math.floor(bottom - ctaRest - top - 6 - 22);
    if (!o.away && availPlay - o.formK >= o.minKeep) return { mode: 'keep', playH: availPlay - o.formK, restH: availPlay - o.formK };
    var restH = availRest - o.formK;
    if (restH >= o.minRest) return { mode: 'away', playH: availPlay, restH: restH };
    /* (too short a screen for the amount and a table at rest both: the table keeps it, and the amount begins wholly under
       the bar, a short scroll away; underBy is how far the bar's top is below the table then) */
    return { mode: 'away', playH: availPlay, restH: availPlay, under: true, underBy: Math.max(0, Math.round(bottom - ctaRest - top - availPlay)) };
  }
  /* a card's place shown by a faint back (hold'em's board waiting for its five) */
  function ghost() { var g = document.createElement('div'); g.className = 'cd-ghost'; g.innerHTML = backSvg(); g.setAttribute('aria-hidden', 'true'); return g; }

  window.ConfettiCards = { faceSvg: faceSvg, backSvg: backSvg, Table: Table, SUIT: SUIT, pip: pip, fan: fan, ghost: ghost, fitPhone: fitPhone };
})();
