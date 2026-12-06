/* confetti_ — house-hdr.js: the text pages' header, the house chip's LP figure and the menu key (was an inline script; moved so the page's policy needs no 'unsafe-inline'). */
/* Header: load house LP and handle menu */
(function () {
  var RPC = 'https://rpc.hyperliquid.xyz/evm';
  var EX = '0xed8ee016b5684816cfff550f202e211db1d2cdd9';
  function fmtK(n) { return n >= 1e6 ? '$' + (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? '$' + (n / 1e3).toFixed(0) + 'K' : '$' + Math.round(n); }
  function loadHouse() {
    fetch(RPC, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: EX, data: '0x27beb1ec' }, 'latest'] })
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j.result) {
        var lp = parseInt(j.result, 16) / 1e6;
        var b = document.querySelector('#houseChip b');
        if (b) b.textContent = 'House ' + fmtK(lp);
      }
    }).catch(function () {});
  }
  var mb = document.getElementById('menuBtn');
  if (mb) mb.addEventListener('click', function () { window.location.href = 'trade.html'; });
  setTimeout(loadHouse, 100);
})();
