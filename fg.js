if (self === top) { var fg = document.getElementById("fg"); fg.parentNode.removeChild(fg); } else { try { top.location = self.location; } catch (e) {} }
