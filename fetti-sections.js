/* confetti_ — fetti-sections.js: docs.html and terms.html show the FETTI sections config.json turns on (was an inline script; moved so the page's policy needs no 'unsafe-inline'). */
(function () {
  /* FETTI levels and money back (PLAN.md 3.5): these sections show while config.json says the program is on (fetti.moneyBack,
     a v5 config); the weekly draw's and the FETTI table's only while their own switch is on too (fetti.draw.on, fetti.table.on).
     Without config.json, or with a switch off, they stay hidden. */
  var secs = document.querySelectorAll('[data-fx]');
  if (!secs.length || !window.fetch) return;
  fetch('config.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (c) {
    var f = c && c.fetti || {}, on = Number(c.version) >= 5 && f.moneyBack === true;
    Array.prototype.forEach.call(secs, function (n) {
      var k = n.getAttribute('data-fx'), sw = k === 'draw' ? f.draw : k === 'table' ? f.table : null;
      n.hidden = !(on && (!k || (sw && sw.on === true)));
    });
    if (on && location.hash) { var t = document.getElementById(location.hash.slice(1)); if (t && !t.hidden && t.scrollIntoView) t.scrollIntoView(); }
  }).catch(function () { /* hidden stays hidden */ });
})();
