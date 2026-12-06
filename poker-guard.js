/* confetti_ — poker-guard.js
   The first script of the two poker pages (poker.html, poker-table.html), loaded in the head before anything else.

   A poker page never runs inside another site's frame: a page that could be laid under somebody else's picture could
   be made to take a player's taps (fold, call, raise are one tap each at the table). So:
   - poker.css keeps the page's body hidden until the root element carries the class `pk-ok`;
   - this file gives it that class at once, for a page that is the top window: an ordinary visit never sees a blank
     page, and nothing flashes (this runs before the first paint);
   - inside any frame it does not: the document stays blank, loading stops, and the poker scripts, which each ask the
     same question first, do nothing.
   This is the page's own guard. A real `frame-ancestors` header needs a server in front of the site. */
(function () {
  'use strict';
  var top = false;
  try { top = window.top === window.self; } catch (e) { top = false; }
  if (top) { document.documentElement.classList.add('pk-ok'); return; }
  window.ConfettiPokerFramed = true;
  try { document.documentElement.style.display = 'none'; } catch (e) { /* the style sheet keeps it blank */ }
  try { window.stop(); } catch (e) { /* the scripts check for themselves */ }
})();
