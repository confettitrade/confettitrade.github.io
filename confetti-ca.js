/* confetti_ — confetti-ca.js: confetti.html's copy-the-FETTI-address button (was an inline script; moved so the page's policy needs no 'unsafe-inline'). */
/* Copy the FETTI address from the big banner (the address itself or the button). */
(function () {
  var ca = '0x995b36d7e33680fc6fa1db6fa4dc8e475b5233a2';
  var btn = document.getElementById('cfCaCopy');
  function copy() {
    var done = function () {
      btn.textContent = 'Copied';
      btn.classList.add('is-done');
      setTimeout(function () { btn.textContent = 'Copy address'; btn.classList.remove('is-done'); }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(ca).then(done, function () { window.prompt('Copy the FETTI address', ca); });
    } else {
      window.prompt('Copy the FETTI address', ca);
    }
  }
  btn.addEventListener('click', copy);
  document.getElementById('cfCa').addEventListener('click', copy);
})();
