/* confetti_ — fg.js: the frame guard, loaded first in every page's head. It was an inline script; as a file the
   pages' script policy needs no 'unsafe-inline'. The page starts hidden by <style id="fg">; this shows it only when it
   is the top window, and otherwise tries to take the top window over (clickjacking). Fails closed: no script, no page. */
if (self === top) { var fg = document.getElementById("fg"); fg.parentNode.removeChild(fg); } else { try { top.location = self.location; } catch (e) {} }
