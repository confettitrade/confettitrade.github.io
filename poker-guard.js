(function () {
  'use strict';
  var top = false;
  try { top = window.top === window.self; } catch (e) { top = false; }
  if (top) { document.documentElement.classList.add('pk-ok'); return; }
  window.ConfettiPokerFramed = true;
  try { document.documentElement.style.display = 'none'; } catch (e) { }
  try { window.stop(); } catch (e) { }
})();
