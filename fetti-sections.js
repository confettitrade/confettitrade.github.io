(function () {
  var secs = document.querySelectorAll('[data-fx]');
  if (!secs.length || !window.fetch) return;
  fetch('config.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (c) {
    var f = c && c.fetti || {}, on = Number(c.version) >= 5 && f.moneyBack === true;
    Array.prototype.forEach.call(secs, function (n) {
      var k = n.getAttribute('data-fx'), sw = k === 'draw' ? f.draw : k === 'table' ? f.table : null;
      n.hidden = !(on && (!k || (sw && sw.on === true)));
    });
    if (on && location.hash) { var t = document.getElementById(location.hash.slice(1)); if (t && !t.hidden && t.scrollIntoView) t.scrollIntoView(); }
  }).catch(function () { });
})();
