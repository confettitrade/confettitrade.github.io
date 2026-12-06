/* confetti_ — addmoney.js
   Add money, as a sheet any page can open: four coins, the network of the coin where it has more than one, and then an
   address made for the visitor's wallet.
   What is paid there arrives as USDC in their own wallet on HyperEVM. Used by the front page (front.js).

   The module is the coin flip page's own "Add money (live)" (flip.js), carried over whole with its checks, and laid out as a list:
   - HYPE in this wallet: one transaction on HyperEVM to Relay's router, which swaps it and sends the USDC back.
   - ETH (Base, Arbitrum, Ethereum), USDT (Tron, Arbitrum, Ethereum), Bitcoin, or HYPE from somewhere else: Relay gives an address
     for this wallet; what is paid there arrives as USDC, with a little HYPE for the wallet's own costs when it has none.
   Every order is read before anything is shown or asked and refused unless it is the one asked for. No order carries any call.
   A payment to an address is remembered on this device (the same key the coin flip page uses, so either page sees it land).

   API (window.ConfettiAdd):
     use({ account, eth, cfg, onDone })   the wallet the page shows (null: nobody). Picks up a payment still on its way.
     open({ account, eth, cfg, onDone })  the sheet. onDone(words, ok) when money landed or a payment came back.
     ok()                                  false when ethers or the wallet part did not load: the page keeps its old link. */
(function () {
  'use strict';

  var E = window.ethers;
  var GW = window.ConfettiGameWallet || null;

  /* ---- small things ---- */
  function add(n, kids) {
    (Array.isArray(kids) ? kids : [kids]).forEach(function (k) { if (k == null || k === false) return; n.appendChild(typeof k === 'object' ? k : document.createTextNode(String(k))); });
    return n;
  }
  function h(tag, cls, kids) { var n = document.createElement(tag); if (cls) n.className = cls; if (kids != null) add(n, kids); return n; }
  function btn(cls, kids, fn) { var b = h('button', cls, kids); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
  function txt(n, s) { if (n && n.textContent !== s) n.textContent = s; }
  function show(n, on) { if (n && n.hidden === !!on) n.hidden = !on; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
  function reduced() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function usd(n) { return '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function usdShort(n) { return Math.abs(n - Math.round(n)) < 0.005 ? '$' + Math.round(n).toLocaleString('en-US') : usd(n); }
  function short(a) { return a ? a.slice(0, 6) + '…' + a.slice(-4) : ''; }
  function from6(v) { return Number(v) / 1e6; }
  function hypeText(wei) { var n = Number(wei) / 1e18; return n >= 0.01 ? n.toFixed(3) : n >= 0.0001 ? n.toFixed(4) : n.toPrecision(2); }

  /* ---- the wallet this sheet is for ---- */
  var S = { cfg: null, account: null, eth: null, bal: null, hype: null, onDone: null };

  /* its own few lines of look, on top of Simple's sheet (simple.css): the coin flip page has these in flip.css */
  var styled = false;
  function style() {
    if (styled) return; styled = true;
    var st = document.createElement('style');
    st.textContent = 'dialog.sm-sheet.am-sheet{max-width:520px;margin:0 auto}'
      + '.am-sheet .am-chips{margin:8px 0 14px;display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.am-sheet .am-chips button{height:46px}'
      + '.am-sheet .sm-pick.is-off{opacity:.5}.am-sheet .sm-field.is-bad{border-color:var(--neg);box-shadow:0 0 0 1px var(--neg)}'
      + '.am-sheet .sm-pick{min-height:60px}.am-sheet .am-go{flex:none;font-size:22px;color:var(--ink-muted)}'
      + '.am-sheet .am-lead{margin:0 0 6px}.am-sheet .am-group{margin-top:16px}'
      + '.am-sheet .am-ic{flex:none;width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font-size:11px;font-weight:700;letter-spacing:-.02em;border:2px solid var(--ink);background:var(--raised)}'
      + '.am-sheet .sm-addr{font-size:16px}.am-sheet .am-wait{min-height:120px;display:grid;place-items:center;color:var(--ink-muted);font-size:16px}'
      + '.am-sheet .am-ask{margin:2px 0 0;font-size:18px;font-weight:600;line-height:1.3;color:var(--ink)}'
      + '.am-sheet .am-tiles{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px}'
      + '.am-sheet .am-tile{--k-r:14px;display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:12px;min-height:128px;padding:14px 14px 13px;text-align:left}'
      + '.am-sheet .am-tile b{display:block;font-size:20px;font-weight:700;line-height:1.2}.am-sheet .am-tile i{display:block;margin-top:2px;font-style:normal;font-size:14px;line-height:1.3;color:var(--ink-muted)}'
      + '.am-sheet .am-coin{flex:none;display:block;width:48px;height:48px}'
      + '@media (max-width:480px){.am-sheet .am-tile i{min-height:2.6em}}'
      + '.am-sheet .sm-ways+.sm-fine{margin-top:14px}'
      + '.am-sheet .am-tile.is-wide{grid-column:1/-1;flex-direction:row;align-items:center;justify-content:flex-start;gap:14px;min-height:0}.am-sheet .am-tile.is-wide i{min-height:0}'
      + '.am-sheet .am-own-note{margin-top:14px}.am-sheet .am-own-note+.am-own-note{margin-top:6px}'
      + '.am-sheet .am-only{margin:10px 0 0;font-size:14px;font-weight:600;line-height:1.35;color:var(--ink)}';
    document.head.appendChild(st);
  }

  /* ---- the sheet: Simple's own (simple.css dialog.sm-sheet), made as the coin flip page makes it ---- */
  var sheets = [];
  function makeSheet(name) {
    style();
    var d = h('dialog', 'sm-sheet am-sheet');
    var title = h('h2'); title.id = 'amSheet' + name; title.tabIndex = -1; d.setAttribute('aria-labelledby', title.id);
    var x = btn('sm-x', '✕', function () { sh.close(); }); x.setAttribute('aria-label', 'Close');
    var head = h('div', 'sm-sh-head', [title, x]), body = h('div', 'sm-sh-body'), foot = h('div', 'sm-sh-foot');
    add(d, [head, body, foot]);
    document.body.appendChild(d);
    function shut() { clearTimeout(sh.outT); sh.outT = 0; d.classList.remove('is-out', 'is-gone'); d.inert = false; try { d.close(); } catch (e) { d.removeAttribute('open'); } }
    var sh = {
      d: d, title: title, body: body, foot: foot, isOpen: false, onClose: null, outT: 0,
      open: function () {
        if (sh.isOpen) return;
        if (sh.outT || d.open) shut();
        sh.isOpen = true; d.style.removeProperty('--sm-drag');
        try { d.showModal(); } catch (e) { d.setAttribute('open', ''); }
        try { title.focus({ preventScroll: true }); } catch (e) { /* fine */ }
        sheets.push(sh); body.scrollTop = 0;
        try { history.pushState({ amSheet: sheets.length }, ''); } catch (e) { /* fine */ }
      },
      close: function (fromPop) {
        if (!sh.isOpen) return;
        sh.isOpen = false; sheets = sheets.filter(function (s) { return s !== sh; });
        if (!fromPop) { try { if (history.state && history.state.amSheet) history.back(); } catch (e) { /* fine */ } }
        shut();
        if (!reduced()) {
          var keep = document.activeElement;
          try {
            d.classList.add('is-out', 'is-gone'); d.inert = true; d.show();
            if (keep && keep !== document.body && document.activeElement !== keep && document.contains(keep)) keep.focus({ preventScroll: true });
            sh.outT = setTimeout(shut, 180);
          } catch (e) { shut(); }
        }
        if (sh.onClose) { var f = sh.onClose; sh.onClose = null; f(); }
      }
    };
    d.addEventListener('cancel', function (ev) { ev.preventDefault(); sh.close(); });
    d.addEventListener('click', function (ev) { if (ev.target === d) sh.close(); });
    var y0 = null, dy = 0, t0 = 0;
    head.addEventListener('pointerdown', function (ev) { if (ev.target.closest('button')) return; y0 = ev.clientY; dy = 0; t0 = Date.now(); try { head.setPointerCapture(ev.pointerId); } catch (e) { /* fine */ } });
    head.addEventListener('pointermove', function (ev) { if (y0 == null) return; dy = Math.max(0, ev.clientY - y0); d.style.setProperty('--sm-drag', dy + 'px'); });
    var up = function () { if (y0 == null) return; var fast = dy > 24 && dy / Math.max(1, Date.now() - t0) > 0.5; y0 = null; if (dy > 90 || fast) sh.close(); else d.style.removeProperty('--sm-drag'); };
    head.addEventListener('pointerup', up); head.addEventListener('pointercancel', up);
    return sh;
  }
  /* a Back press closes this sheet; one that belongs to another page's sheet (the wallet chooser's) is not ours */
  window.addEventListener('popstate', function (ev) {
    var top = sheets[sheets.length - 1]; if (!top) return;
    var st = ev && ev.state, n = st && st.amSheet;
    if (n && n >= sheets.length) return;
    top.close(true);
  });

  /* ---- reading the chain: the wallet's USDC and HYPE on HyperEVM ---- */
  var RPC = null, USDC = null;
  var ERC20 = ['function balanceOf(address) view returns (uint256)'];
  function rpc() { return RPC || (RPC = new E.JsonRpcProvider(S.cfg.rpcUrl, Number(S.cfg.chainId), { staticNetwork: true, batchMaxCount: Number(S.cfg.rpcBatchMaxCount) || 1 })); }
  function usdcC() { return USDC || (USDC = new E.Contract(S.cfg.contracts.usdc, ERC20, rpc())); }
  function readWallet() {
    if (!S.account) return Promise.resolve();
    var a = S.account;
    return Promise.all([usdcC().balanceOf(a), rpc().getBalance(a)]).then(function (v) {
      if (a !== S.account) return;
      S.bal = from6(v[0]); S.hype = BigInt(v[1]);
    }).catch(function () { /* the next read tries again */ });
  }
  function describe(e) {
    var m = String((e && (e.shortMessage || e.message)) || e || '');
    if (e && (e.code === 4001 || e.code === 'ACTION_REJECTED') || /user (rejected|denied)|rejected the request/i.test(m)) return 'Cancelled in your wallet. Nothing was sent.';
    if (/insufficient funds/i.test(m)) return 'Your wallet needs a little more HYPE for the network.';
    if (e && e.code === -32002) return 'Your wallet is already asking you something. Open it and answer there.';
    return 'That did not go through. Nothing was taken. Try again in a moment.';
  }

  /* ---- Add money: other coins in, USDC in the wallet out (flip.js "Add money (live)", unchanged in what it checks) ---- */
  var RELAY = 'https://api.relay.link', ZERO = '0x0000000000000000000000000000000000000000';
  var HYPE_ROUTER = '0x0729e2a4716d9f7dd17858d5d504426d228697f7', MC = '0xcd6e13f7', SWEEP = '0x9bb43718';      /* Relay's router here; its multicall and cleanupErc20s */
  var DEP_EVM = '0x4cd00e387622c35bddb9b4c962c136462338bc31', RELAY_SOLVER = '0xf70da97812cb96acdf810712aa562db8dfa3dbef';
  var HYPE_KEEP = 20000000000000000n;       /* HYPE left in the wallet for play (each game move takes a little for the network) */
  var HYPE_LOW = 30000000000000000n;        /* under this an address order brings a little HYPE along */
  var ADD_KEY = 'confetti.flip.add.', EVM_OK = /^0x[0-9a-fA-F]{40}$/;
  var ADDR_USD = 50;                         /* the dollars an address is asked for: any amount paid there is credited for what it is */
  function evmK(chain, coin, sym, name, dec, showDec, eta) { return { evm: true, chain: chain, coin: coin, dep: DEP_EVM, sym: sym, name: name, dec: dec, show: showDec, min: 10, eta: eta, ok: EVM_OK }; }
  var AK = {
    btc: { chain: 8253038, coin: 'bc1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqmql8k8', dep: 'bc1qzmtn0q92ayejt2hpffvlktcpmyy7vvsd06sefu', sym: 'BTC', name: 'Bitcoin', dec: 8, show: 5, min: 25, eta: 'about 20 minutes', ok: /^(bc1[02-9ac-hj-np-z]{20,80}|[13][1-9A-HJ-NP-Za-km-z]{25,39})$/ },
    tron: { chain: 728126428, coin: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t', dep: 'TXtEs6t2oUWQsNos7m68gbHdE9Q5n6x2oN', sym: 'USDT', name: 'Tron', dec: 6, show: 2, min: 10, eta: 'a minute or two', ok: /^T[1-9A-HJ-NP-Za-km-z]{33}$/ },
    eth8453: evmK(8453, ZERO, 'ETH', 'Base', 18, 5, 'about a minute'), eth42161: evmK(42161, ZERO, 'ETH', 'Arbitrum', 18, 5, 'about a minute'), eth1: evmK(1, ZERO, 'ETH', 'Ethereum', 18, 5, 'a few minutes'),
    usdt42161: evmK(42161, '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9', 'USDT', 'Arbitrum', 6, 2, 'about a minute'), usdt1: evmK(1, '0xdac17f958d2ee523a2206206994597c13d831ec7', 'USDT', 'Ethereum', 6, 2, 'a few minutes'),
    /* USDC by address (the owner, 2026-12-05): Circle's own USDC on each network, the same kind of order as USDT on Arbitrum */
    usdc42161: evmK(42161, '0xaf88d065e77c8cc2239327c5edb3a432268e5831', 'USDC', 'Arbitrum', 6, 2, 'about a minute'), usdc8453: evmK(8453, '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', 'USDC', 'Base', 6, 2, 'about a minute'),
    usdc1: evmK(1, '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48', 'USDC', 'Ethereum', 6, 2, 'a few minutes'),
    hype: evmK(999, ZERO, 'HYPE', 'HyperEVM', 18, 3, 'about a minute')
  };
  /* Deposit addresses only (the owner, 2026-12-05): the list shows the ways that give an address. The one way that is
     a swap confirmed in this wallet ("HYPE in this wallet") is off the list; true puts it back. */
  var OWN_HYPE_ROW = false;
  /* The list is four coins (the owner, 2026-12-05, on the list of eight rows: "this actually looks very convulated").
     A coin with one network goes straight to its address; USDT and ETH ask the network first. kinds: the ways of AK.
     Before them, USDC that is on HyperEVM already (the owner, the same day: "it doesnt say what to do if you already
     have usdc on hype"): nothing to swap, so its view is the wallet's own address. */
  var TILES = [
    { id: 'usdc', title: 'USDC', sub: 'HyperEVM, Arbitrum, Base, Ethereum', kinds: ['usdc42161', 'usdc8453', 'usdc1'], own: true },
    { id: 'btc', title: 'Bitcoin', sub: 'Bitcoin network', kinds: ['btc'] },
    { id: 'usdt', title: 'USDT', sub: 'Tron, Arbitrum, Ethereum', kinds: ['tron', 'usdt42161', 'usdt1'] },
    { id: 'eth', title: 'ETH', sub: 'Base, Arbitrum, Ethereum', kinds: ['eth8453', 'eth42161', 'eth1'] },
    { id: 'hype', title: 'HYPE', sub: 'HyperEVM', kinds: ['hype'] }
  ];
  var STD = { tron: 'TRC-20', usdt1: 'ERC-20' };                 /* the name an exchange shows beside the network */
  function tileOf(id) { for (var i = 0; i < TILES.length; i++) if (TILES[i].id === id) return TILES[i]; return null; }
  function tileOfKind(kind) { for (var i = 0; i < TILES.length; i++) if (TILES[i].kinds.indexOf(kind) >= 0) return TILES[i]; return null; }
  var ADD_CHIPS = [10, 25, 50, 100];
  /* view: list (USDC, and the four coins) | own (USDC on HyperEVM: the wallet's own address) | net (the networks of one coin) | coin (an address way)
     | hype (HYPE in this wallet) | pay (an address to pay, waiting) */
  var ADD = { sh: null, R: null, view: 'list', kind: '', tile: '', typed: '25', refund: { tron: '', btc: '' }, q: null, err: '', busy: '', pend: null, px: null, pxAt: 0, seq: 0, qt: 0, tt: 0 };
  function lowS(x) { return String(x || '').toLowerCase(); }
  function getJson(url, body) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null, timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 12000) : null;
    var opt = body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { headers: { accept: 'application/json' } };
    if (ctrl) opt.signal = ctrl.signal;
    return fetch(url, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error((j && (j.message || j.errorMessage)) || ('answered ' + r.status)); e.api = j || {}; throw e; } return j; });
    }).then(function (j) { if (timer) clearTimeout(timer); return j; }, function (e) { if (timer) clearTimeout(timer); throw e; });
  }
  function plain(s) { var e = new Error(s); e.plain = true; return e; }
  function copyText(s, b) {
    var done = function () { if (b._was == null) b._was = b.textContent; b.textContent = 'Copied'; clearTimeout(b._t); b._t = setTimeout(function () { b.textContent = b._was; b._was = null; }, 1400); };
    function old() { try { var t = h('textarea'); t.value = s; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0'; (b.closest('dialog') || document.body).appendChild(t); t.select(); document.execCommand('copy'); t.remove(); done(); } catch (e) { /* the text is on the screen */ } }
    try { navigator.clipboard.writeText(s).then(done, old); } catch (e) { old(); }
  }
  function drawQr(cv, text) {
    var go = function () {
      try {
        var q = window.ConfettiQR.create(text, { errorCorrectionLevel: 'M' }), n = q.modules.size, s = 6, pad = 3, c = cv.getContext('2d');
        cv.width = cv.height = (n + pad * 2) * s; c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.fillStyle = '#000';
        for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (q.modules.get(y, x)) c.fillRect((x + pad) * s, (y + pad) * s, s, s);
      } catch (e) { cv.hidden = true; }
    };
    if (window.ConfettiQR) { go(); return; }
    var sc = document.createElement('script'); sc.src = 'qr.js?v=card1'; sc.async = true; sc.onload = go; sc.onerror = function () { cv.hidden = true; }; document.head.appendChild(sc);
  }
  /* exact: the digits to type, never a float's */
  function coinS(v, dec) { var s = String(BigInt(v)), i, f; while (s.length <= dec) s = '0' + s; i = s.length - dec; f = s.slice(i).replace(/0+$/, ''); return s.slice(0, i) + (f ? '.' + f : ''); }
  var B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  function b58d(s) {
    var n = 0n, i, z = 0; s = String(s);
    for (i = 0; i < s.length; i++) { var k = B58.indexOf(s[i]); if (k < 0) throw new Error('not base58'); n = n * 58n + BigInt(k); }
    while (z < s.length && s[z] === '1') z++;
    var hex = n === 0n ? '' : n.toString(16); if (hex.length % 2) hex = '0' + hex;
    var out = new Uint8Array(z + hex.length / 2); for (i = 0; i < hex.length / 2; i++) out[z + i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }
  function tronOk(s) {
    try { var b = b58d(s); if (!AK.tron.ok.test(s) || b.length !== 25 || b[0] !== 0x41) return false; var c = E.getBytes(E.sha256(E.sha256(b.slice(0, 21)))); return c[0] === b[21] && c[1] === b[22] && c[2] === b[23] && c[3] === b[24]; } catch (e) { return false; }
  }
  /* the prices a coin amount is worked from: Hyperliquid's own mids (config.json hyperliquidInfoUrl), asked again after 30 s */
  function readPx() {
    if (ADD.px && Date.now() - ADD.pxAt < 30000) return Promise.resolve(ADD.px);
    return getJson(S.cfg.hyperliquidInfoUrl || 'https://api.hyperliquid.xyz/info', { type: 'allMids' }).then(function (j) {
      var p = { BTC: Number(j.BTC), ETH: Number(j.ETH), HYPE: Number(j.HYPE), USDT: 1, USDC: 1 };
      if (!(p.BTC > 0 && p.ETH > 0 && p.HYPE > 0)) throw new Error('prices');
      ADD.px = p; ADD.pxAt = Date.now(); return p;
    });
  }
  function addKind() { return ADD.view === 'coin' && AK[ADD.kind] ? ADD.kind : null; }
  function addUsd() { return ADD.view === 'coin' ? ADDR_USD : Number(ADD.typed) || 0; }
  function addMin() { var k = addKind(); return k ? AK[k].min : 5; }
  function hypeSpare() { return S.hype == null ? null : S.hype > HYPE_KEEP ? S.hype - HYPE_KEEP : 0n; }
  function needRefund(k) { return k === 'tron'; }                 /* Tron has no "the wallet that paid": a refund needs an address */
  function refundOf(k) { return k === 'tron' || k === 'btc' ? String(ADD.refund[k] || '').trim() : ''; }
  function refundOk(k) { var r = refundOf(k); return !r ? !needRefund(k) : k === 'tron' ? tronOk(r) : AK.btc.ok.test(r); }
  /* a little HYPE with an address order when the wallet has next to none: nothing can be played without it */
  function topUsd(usdAmt) { return S.hype != null && S.hype >= HYPE_LOW ? 0 : usdAmt >= 20 ? 2 : 1; }

  /* HYPE in the wallet -> exactly these dollars of USDC, same chain. Refused unless: HyperEVM; Relay's router; HYPE in, paid as the
     value; at least these dollars out; the wallet as the recipient; and every sweep the router makes going to the wallet. */
  function hypeOk(data, account) {
    var co = E.AbiCoder.defaultAbiCoder(), calls, sweeps = 0;
    try { if (lowS(data).slice(0, 10) !== MC) return false; calls = co.decode(['(address,bool,uint256,bytes)[]', 'address', 'address', 'bytes'], '0x' + String(data).slice(10))[0]; } catch (e) { return false; }
    var back = Array.from(calls).every(function (x) {
      if (lowS(x[0]) !== HYPE_ROUTER || lowS(x[3]).slice(0, 10) !== SWEEP) return true;
      sweeps++;
      try { var to = co.decode(['address[]', 'address[]', 'uint256[]', 'bytes'], '0x' + String(x[3]).slice(10))[1]; return to.length > 0 && Array.from(to).every(function (a) { return lowS(a) === lowS(account); }); } catch (e) { return false; }
    });
    return back && sweeps > 0;
  }
  function orderHype(account, gross6) {
    var b = { user: account, recipient: account, refundTo: account, originChainId: Number(S.cfg.chainId), destinationChainId: Number(S.cfg.chainId), originCurrency: ZERO, destinationCurrency: S.cfg.contracts.usdc, amount: String(gross6), tradeType: 'EXACT_OUTPUT', slippageTolerance: '50' };
    return getJson(RELAY + '/quote/v2', b).then(function (j) {
      var d = j.details || {}, st = j.steps || [], it = st.length === 1 && st[0].items && st[0].items.length === 1 ? st[0].items[0] : null, tx = it && it.data;
      if (!tx || !d.currencyIn || !d.currencyOut) throw new Error('unexpected quote');
      var cin = d.currencyIn.currency || {}, cout = d.currencyOut.currency || {}, min = BigInt(d.currencyOut.minimumAmount || 0), chain = Number(S.cfg.chainId);
      if (Number(tx.chainId) !== chain || lowS(tx.to) !== HYPE_ROUTER || lowS(cin.address) !== ZERO || Number(cin.chainId) !== chain || lowS(cout.address) !== lowS(S.cfg.contracts.usdc) || Number(cout.chainId) !== chain
        || String(tx.value) !== String(d.currencyIn.amount) || min < gross6 || lowS(d.recipient) !== lowS(account) || !hypeOk(tx.data, account)) throw new Error('quote does not match the order');
      var usdIn = Number(d.currencyIn.amountUsd), px = ADD.px && ADD.px.HYPE;
      /* the HYPE it costs held against the page's own price: never more than 4% over these dollars */
      if (px > 0 && Number(tx.value) / 1e18 * px > Number(gross6) / 1e6 * 1.04 + 0.05) throw new Error('quote does not match the order');
      return { rail: 'hype', usd: usdIn, payWei: BigInt(tx.value), gross6: gross6, net: Number(gross6) / 1e6, to: tx.to, data: tx.data, gas: BigInt(tx.gas || 0), id: st[0].requestId };
    });
  }
  function quoteHype(account, usdAmt) {
    var g0 = BigInt(Math.max(1, Math.floor(usdAmt * 0.985 * 1e6)));
    return orderHype(account, g0).then(function (q) {
      if (Math.abs(q.usd - usdAmt) < 0.02) return q;
      return orderHype(account, g0 + BigInt(Math.round((usdAmt - q.usd) * 0.99 * 1e6)));      /* one correction lands on the typed dollars */
    });
  }
  /* an address of Relay's for this wallet. Refused unless: a fresh address of the right kind (never the wallet's own, Relay's
     depository, solver or router); this coin, this network, this amount; USDC on HyperEVM out, to the wallet and nobody else; no
     calls; every refund to the wallet or the address given; the HYPE top-up there when asked; and about these dollars landing. */
  function orderAddr(o) {
    var k = AK[o.kind], amt = BigInt(Math.round(o.usd / o.px * Math.pow(10, k.show))) * 10n ** BigInt(k.dec - k.show), user = k.evm ? o.account : o.refund || (o.kind === 'btc' ? k.coin : '');
    if (!user || !(amt > 0n)) return Promise.reject(plain('Type an address a refund can go to.'));
    var usdc = S.cfg.contracts.usdc, chain = Number(S.cfg.chainId);
    var b = { user: user, recipient: o.account, refundTo: user, originChainId: k.chain, destinationChainId: chain, originCurrency: k.coin, destinationCurrency: usdc, amount: String(amt), tradeType: 'EXACT_INPUT', useDepositAddress: true };
    if (o.topUsd > 0) { b.topupGas = true; b.topupGasAmount = String(Math.round(o.topUsd * 1e6)); }
    return getJson(RELAY + '/quote/v2', b).then(function (j) {
      var d = j.details || {}, st = (j.steps || [])[0] || {}, dep = String(st.depositAddress || ''), v2 = (j.protocol || {}).v2 || {}, od = v2.orderData || {}, out = od.output || {}, pd = v2.paymentDetails || {};
      if (!dep || !st.requestId || !d.currencyIn || !d.currencyOut) throw new Error('unexpected quote');
      var cin = d.currencyIn.currency || {}, cout = d.currencyOut.currency || {}, got = BigInt(d.currencyOut.amount || 0), inUsd = Number(amt) / Math.pow(10, k.dec) * o.px, pays = out.payments || [];
      var refunds = (od.inputs || []).every(function (inp) { return (inp.refunds || []).every(function (r) { return /^0x/.test(String(r.recipient)) ? lowS(r.recipient) === lowS(o.account) : !o.refund || String(r.recipient) === o.refund; }); });
      var ok = (o.kind === 'tron' ? tronOk(dep) : k.ok.test(dep)) && lowS(dep) !== lowS(k.dep) && (!k.evm || (lowS(dep) !== lowS(o.account) && lowS(dep) !== RELAY_SOLVER && lowS(dep) !== HYPE_ROUTER))
        && String(d.currencyIn.amount) === String(amt) && String(pd.amount) === String(amt)
        && (k.evm ? lowS(pd.depository) === k.dep && lowS(pd.currency) === lowS(k.coin) && lowS(cin.address) === lowS(k.coin) : pd.depository === k.dep && cin.address === k.coin)
        && Number(cin.chainId) === k.chain && lowS(cout.address) === lowS(usdc) && Number(cout.chainId) === chain && lowS(d.recipient) === lowS(o.account)
        && pays.length >= 1 && pays.every(function (p) { return lowS(p.recipient) === lowS(o.account) && lowS(p.currency) === lowS(usdc); }) && Array.isArray(out.calls) && out.calls.length === 0
        && refunds && (!(o.topUsd > 0) || !!d.currencyGasTopup)
        && Number(got) / 1e6 <= inUsd * 1.02 && Number(got) / 1e6 >= inUsd - Math.max(8, inUsd * 0.06);
      if (!ok) throw new Error('quote does not match the order');
      if (Number(got) / 1e6 < inUsd * 0.7) throw plain('That is too little to send this way. Try a bit more.');
      return { rail: 'addr', kind: o.kind, usd: inUsd, amt: amt, net: Number(got) / 1e6, addr: dep, id: st.requestId, refund: o.refund || '', top: o.topUsd > 0, px: o.px };
    });
  }
  function relayState(id) {
    return getJson(RELAY + '/intents/status/v3?requestId=' + encodeURIComponent(id)).then(function (j) {
      var s = j && j.status;
      return s === 'success' ? 'done' : s === 'refund' ? 'refunded' : s === 'failure' ? 'failed' : s === 'pending' || s === 'submitted' ? 'moving' : 'sent';
    });
  }
  function addSay(e) {
    if (e && e.plain) return e.message;
    var code = e && e.api && e.api.errorCode;
    if (code === 'AMOUNT_TOO_LOW') return 'That is too little to send. Try a bit more.';
    if (code === 'AMOUNT_TOO_HIGH') return 'That is more than can be sent in one go. Try a smaller amount.';
    return 'There is no address for that right now. Try again in a minute.';
  }
  /* the quote: asked a moment after the last change, and only the newest answer counts */
  function addKey() { var k = addKind(); return [S.account, ADD.view, k || '', addUsd(), k ? refundOf(k) : ''].join('|'); }
  function scheduleQuote(ms) { clearTimeout(ADD.qt); ADD.seq++; ADD.q = null; ADD.qt = setTimeout(quoteAdd, ms == null ? 500 : ms); }
  function quoteAdd() {
    var seq = ++ADD.seq, k = addKind(), usdAmt = addUsd(), acct = S.account, key = addKey();
    if (!acct || (ADD.view !== 'coin' && ADD.view !== 'hype') || !(usdAmt >= addMin()) || usdAmt > 5000 || (k && !refundOk(k)) || (!k && hypeSpare() === 0n)) { ADD.busy = ''; fillView(); return Promise.resolve(); }
    ADD.busy = 'quote'; ADD.err = ''; fillView();
    return readPx().then(function (px) {
      return k ? orderAddr({ kind: k, usd: usdAmt, px: px[AK[k].sym], account: acct, refund: refundOf(k), topUsd: k === 'hype' ? 0 : topUsd(usdAmt) }) : quoteHype(acct, usdAmt);
    }).then(function (q) { if (seq !== ADD.seq) return; q.key = key; q.at = Date.now(); ADD.q = q; ADD.err = ''; }, function (e) { if (seq !== ADD.seq) return; ADD.q = null; ADD.err = addSay(e); })
      .then(function () {
        if (seq !== ADD.seq) return;
        ADD.busy = '';
        /* an address way: the address is the answer, shown at once */
        if (k && ADD.q && ADD.q.rail === 'addr' && ADD.view === 'coin') { startPay(); return; }
        fillView();
      });
  }
  function freshQuote() { return ADD.q && ADD.q.key === addKey() && Date.now() - ADD.q.at < 45000 ? Promise.resolve(ADD.q) : quoteAdd().then(function () { return ADD.q; }); }

  /* a payment to an address, remembered on this device until it lands */
  function savePend() { if (S.account) lsSet(ADD_KEY + S.account.toLowerCase(), ADD.pend ? JSON.stringify(ADD.pend) : null); }
  function loadPend() {
    ADD.pend = null; clearTimeout(ADD.tt);
    if (!S.account) return;
    try { var p = JSON.parse(lsGet(ADD_KEY + S.account.toLowerCase()) || 'null'); if (p && AK[p.kind] && p.addr && p.id && Date.now() - p.since < 7 * 86400000) ADD.pend = p; } catch (e) { /* none */ }
    if (ADD.pend) trackAdd();
  }
  function dropPend() { ADD.pend = null; clearTimeout(ADD.tt); savePend(); }
  function trackAdd() {
    clearTimeout(ADD.tt);
    var p = ADD.pend; if (!p) return;
    var again = function () { ADD.tt = setTimeout(trackAdd, p.seen || Date.now() - p.since < 1800000 ? 6000 : 20000); };
    if (document.hidden) { again(); return; }
    Promise.all([relayState(p.id).catch(function () { return null; }), readWallet()]).then(function (x) {
      if (ADD.pend !== p) return;
      var st = x[0], got = S.bal != null && p.usdc0 != null ? Math.round((S.bal - p.usdc0) * 100) / 100 : 0;
      p.bal1 = S.bal;
      if (st === 'moving' || st === 'done') p.seen = p.seen || Date.now();
      if (st === 'refunded') { dropPend(); addDone('That payment could not be added and was sent back.', false); return; }
      /* landed: the wallet's dollars rose after the payment was seen (a short payment is credited for what it is), or about the
         expected dollars came, or Relay says the order is done */
      if ((got >= 0.5 && (p.seen || got >= p.net * 0.5)) || st === 'done') { dropPend(); addDone(usd(got >= 0.5 ? got : p.net) + ' is in your wallet. Ready to play.', true); return; }
      p.state = st === 'failed' ? 'failed' : p.seen ? 'seen' : 'waiting'; savePend(); again();
      if (ADD.sh && ADD.sh.isOpen && ADD.view === 'pay') fillPay();
    });
  }
  function addDone(text, ok) {
    ADD.view = 'list'; ADD.q = null; ADD.err = ''; ADD.busy = '';
    if (ADD.sh && ADD.sh.isOpen) ADD.sh.close();
    if (S.onDone) { try { S.onDone(text, ok); } catch (e) { /* the page's own */ } }
  }

  /* ---- the sheet's views ---- */
  function go(view, kind) {
    clearTimeout(ADD.qt); ADD.seq++; ADD.q = null; ADD.err = ''; ADD.busy = '';
    ADD.view = view;
    if (view === 'net') { ADD.tile = kind || ''; ADD.kind = ''; } else ADD.kind = kind || '';
    paintAdd();
    if (view === 'own') { OWN.base = null; ownWatch(); } else ownStop();
    if (view === 'coin' && refundOk(ADD.kind) && ADD.kind !== 'btc') scheduleQuote(0);
    if (view === 'hype') scheduleQuote(0);
    if (view === 'pay') trackAdd();
  }
  function paintAdd() {
    var sh = ADD.sh; sh.body.textContent = ''; sh.foot.textContent = ''; ADD.R = {};
    if (ADD.view === 'pay' && ADD.pend) buildPay();
    else if (ADD.view === 'coin' && AK[ADD.kind]) buildCoin();
    else if (ADD.view === 'net' && tileOf(ADD.tile)) buildNet();
    else if (ADD.view === 'own') buildOwn();
    else if (ADD.view === 'hype') buildHype();
    else { ADD.view = 'list'; buildList(); }
    fillView();
    sh.body.scrollTop = 0;
  }
  function fillView() {
    if (!ADD.sh || !ADD.R) return;
    if (ADD.view === 'list') fillList(); else if (ADD.view === 'coin') fillCoin(); else if (ADD.view === 'hype') fillHype(); else if (ADD.view === 'pay') fillPay();
  }
  function backLink(words, view, arg) { return btn('sm-link', words || '‹ All coins', function () { go(view || 'list', arg); }); }
  /* a coin, drawn: an inked coin with its sign. Drawn here (no image file, no outside art) in the page's own ink. */
  var SVGNS = 'http://www.w3.org/2000/svg';
  function sv(tag, at) { var n = document.createElementNS(SVGNS, tag), k; for (k in at) n.setAttribute(k, at[k]); return n; }
  function coinMark(id) {
    var INK = '#2a2520', line = { fill: 'none', stroke: INK, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    var s = sv('svg', { viewBox: '0 0 48 48', 'class': 'am-coin', 'aria-hidden': 'true', focusable: 'false' });
    function ln(d, w) { var a = { d: d, 'stroke-width': w }, k; for (k in line) a[k] = line[k]; return sv('path', a); }
    s.appendChild(sv('circle', { cx: 24, cy: 24, r: 21.5, fill: ({ usdc: '#a9c8f3', btc: '#f4c478', usdt: '#9fd9bc', eth: '#c5cbf0', hype: '#b3ecd8' })[id] || '#faf6ed', stroke: INK, 'stroke-width': 2.5 }));
    if (id === 'btc') {
      var g = sv('g', { transform: 'rotate(12 24 24)' });
      g.appendChild(ln('M18 14.5v19M18 14.5h6.8a4.6 4.6 0 0 1 0 9.2H18M18 23.7h8a4.9 4.9 0 0 1 0 9.8h-8M21 11v3.5M26 11v3.5M21 33.5V37M26 33.5V37', 3));
      s.appendChild(g);
    } else if (id === 'usdt') {
      s.appendChild(ln('M15 15h18M24 15v20.5', 3.6));
      s.appendChild(sv('ellipse', { cx: 24, cy: 22.2, rx: 10.5, ry: 3, fill: 'none', stroke: INK, 'stroke-width': 2.2 }));
    } else if (id === 'eth') {
      s.appendChild(sv('path', { d: 'M24 8.5 14 24.5l10 5.3z', fill: INK, opacity: 0.55 }));
      s.appendChild(sv('path', { d: 'M24 8.5 34 24.5l-10 5.3z', fill: INK }));
      s.appendChild(sv('path', { d: 'M14 27.6 24 39.5V33z', fill: INK, opacity: 0.55 }));
      s.appendChild(sv('path', { d: 'M34 27.6 24 39.5V33z', fill: INK }));
    } else if (id === 'hype') {
      s.appendChild(sv('path', { d: 'M10.5 24c0-7.5 8.8-8.6 13.5-2.6 4.7-6 13.5-4.9 13.5 2.6s-8.8 8.6-13.5 2.6c-4.7 6-13.5 4.9-13.5-2.6z', fill: INK }));
    } else if (id === 'usdc') {
      s.appendChild(ln('M28.6 19.6c-.4-2.2-2.2-3.4-4.6-3.4-2.7 0-4.6 1.4-4.6 3.6 0 2.3 1.9 3.1 4.6 3.8 2.9.8 4.9 1.7 4.9 4.2 0 2.3-2 3.8-4.9 3.8-2.6 0-4.5-1.3-4.9-3.6M24 13.2v3M24 31.6v3', 2.8));
      s.appendChild(ln('M16.6 12.8a12.6 12.6 0 0 0 0 22.4M31.4 12.8a12.6 12.6 0 0 1 0 22.4', 2.2));
    }
    return s;
  }
  function netRow(title, sub, fn) { return btn('sm-pick', [h('span', 'sm-t', [h('b', null, title), h('i', null, sub || '')]), h('span', 'am-go', '›')], fn); }
  function coinRow(ic, title, sub, fn) {
    var i = h('i', null, sub || ''), b = btn('sm-pick', [h('span', 'am-ic', ic), h('span', 'sm-t', [h('b', null, title), i]), h('span', 'am-go', '›')], fn);
    return { n: b, sub: i };
  }

  /* the list: four coins. One press to a coin's address, or to its networks where it has more than one */
  function buildList() {
    var sh = ADD.sh, r = ADD.R;
    txt(sh.title, 'Add money');
    r.lead = h('p', 'sm-fine am-lead', '');
    r.hype = OWN_HYPE_ROW ? coinRow('HYPE', 'HYPE in this wallet', '', function () { if (hypeSpare() === 0n) return; go('hype'); }) : null;
    var grid = h('div', 'am-tiles'); grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', 'Coins');
    TILES.forEach(function (t) {
      add(grid, btn('am-tile' + (t.own ? ' is-wide' : ''), [coinMark(t.id), h('span', null, [h('b', null, t.title), h('i', null, t.sub)])],
        function () { if (t.kinds.length === 1 && !t.own) go('coin', t.kinds[0]); else go('net', t.id); }));
    });
    add(sh.body, [h('p', 'am-ask', 'What are you sending?'), r.lead, grid]);
    if (r.hype) add(sh.body, [h('div', 'sm-label am-group', 'From this wallet'), r.hype.n]);
    r.close = btn('sm-btn is-ghost', 'Close', function () { sh.close(); });
    add(sh.foot, r.close);
  }
  function fillList() {
    var r = ADD.R; if (!r || !r.lead) return;
    var spare = hypeSpare(), off = spare === 0n;
    txt(r.lead, 'It lands as USDC in your wallet, ready to play.');
    if (!r.hype) return;
    r.hype.n.classList.toggle('is-off', off); r.hype.n.disabled = off;
    txt(r.hype.sub, S.hype == null ? 'One confirmation' : off ? 'This wallet has none to spare' : 'You hold ' + hypeText(S.hype) + ' HYPE. One confirmation.');
  }

  /* USDC that is on HyperEVM already: nothing to swap and no order. The wallet's own address, and a look at the wallet
     every few seconds while this view is open: when its dollars rise, the sheet says so and closes, as a payment does. */
  var OWN = { t: 0, base: null };
  function ownStop() { clearTimeout(OWN.t); OWN.t = 0; OWN.base = null; }
  function ownWatch() {
    clearTimeout(OWN.t);
    if (ADD.view !== 'own' || !ADD.sh || !ADD.sh.isOpen || !S.account) { ownStop(); return; }
    var acct = S.account, again = function () { OWN.t = setTimeout(ownWatch, 5000); };
    if (document.hidden) { again(); return; }
    readWallet().then(function () {
      if (ADD.view !== 'own' || acct !== S.account || !ADD.sh.isOpen) { ownStop(); return; }
      if (S.bal != null) {
        if (OWN.base == null || S.bal < OWN.base) OWN.base = S.bal;
        else if (S.bal - OWN.base >= 0.01) { var got = Math.round((S.bal - OWN.base) * 100) / 100; ownStop(); addDone(usd(got) + ' is in your wallet. Ready to play.', true); return; }
      }
      again();
    });
  }
  function buildOwn() {
    var sh = ADD.sh, r = ADD.R, a = S.account;
    txt(sh.title, 'Send USDC');
    r.cAddr = btn('sm-copy', 'Copy', function () { copyText(a, r.cAddr); }); r.cAddr.setAttribute('aria-label', 'Copy the address');
    r.qr = h('canvas', 'sm-qr'); r.qr.setAttribute('role', 'img'); r.qr.setAttribute('aria-label', 'QR code of the address');
    drawQr(r.qr, a);
    add(sh.body, [h('p', 'am-ask', 'Already have USDC on HyperEVM?'),
      h('p', 'sm-fine am-lead', 'Send it straight to your wallet. Nothing is swapped, and this page shows it when it lands.'),
      h('div', 'sm-payrow', [h('div', 'sm-label', 'Your wallet address, on HyperEVM'), r.cAddr]), h('div', 'sm-addr', a), r.qr,
      h('p', 'sm-fine am-own-note', 'Already in this wallet? Then it is ready to play as it is.'),
      h('p', 'sm-fine am-own-note', 'In your Hyperliquid trading balance? Move it to HyperEVM there first. It arrives at the same address it left from.'),
      h('div', 'sm-links', [backLink('‹ Other networks', 'net', 'usdc')])]);
    r.go = btn('sm-btn is-primary', 'Copy address', function () { copyText(a, r.go); });
    add(sh.foot, r.go);
  }

  /* the networks of one coin: the one the visitor sends on. One press from its address */
  function buildNet() {
    var sh = ADD.sh, r = ADD.R, t = tileOf(ADD.tile);
    txt(sh.title, 'Send ' + t.title);
    var list = h('div', 'sm-ways'); list.setAttribute('role', 'group'); list.setAttribute('aria-label', 'Networks');
    if (t.own) add(list, netRow('HyperEVM', 'Already there? Straight to your wallet', function () { go('own'); }));
    t.kinds.forEach(function (kind) {
      var k = AK[kind];
      add(list, netRow(k.name, (STD[kind] ? STD[kind] + ' · ' : '') + k.eta, function () { go('coin', kind); }));
    });
    add(sh.body, [h('p', 'am-ask', 'Which network are you sending on?'), list,
      h('p', 'sm-fine', 'Pick the same network in the app or exchange you send from. ' + t.title + ' sent on another network can be lost.'),
      h('div', 'sm-links', [backLink()])]);
    r.close = btn('sm-btn is-ghost', 'Close', function () { sh.close(); });
    add(sh.foot, r.close);
  }

  /* one coin: its address, made for this wallet (Tron, and Bitcoin from an exchange, ask for a refund address first) */
  function buildCoin() {
    var sh = ADD.sh, r = ADD.R, k = AK[ADD.kind], kind = ADD.kind;
    txt(sh.title, 'Send ' + (k.sym === 'BTC' ? 'Bitcoin' : k.sym) + (k.sym === 'HYPE' || k.sym === 'BTC' ? '' : ' on ' + k.name));
    r.ref = null;
    if (kind === 'tron' || kind === 'btc') {
      r.ref = h('input', 'sm-field'); r.ref.type = 'text'; r.ref.maxLength = 90; r.ref.setAttribute('autocomplete', 'off'); r.ref.setAttribute('autocapitalize', 'off'); r.ref.setAttribute('spellcheck', 'false'); r.ref.setAttribute('aria-label', 'Refund address');
      r.ref.placeholder = kind === 'tron' ? 'T…' : 'bc1… (optional)'; r.ref.value = ADD.refund[kind] || '';
      r.ref.addEventListener('input', function () { ADD.refund[kind] = r.ref.value.trim(); ADD.err = ''; ADD.q = null; ADD.seq++; fillCoin(); });
      r.ref.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); if (!r.go.disabled) r.go.click(); } });
      r.refLab = h('p', 'sm-fine', kind === 'tron' ? 'Your own USDT address on Tron: if a payment cannot be added, it goes back there.' : 'Paying from an exchange? Type a Bitcoin address of your own for a refund. From your own wallet, leave this empty.');
      add(sh.body, h('div', 'sm-refbox', [r.refLab, r.ref]));
    }
    r.wait = h('div', 'am-wait', '');
    r.sum = h('div', 'sm-sum', [h('div', 'sm-sumrow', [h('span', null, 'The least'), h('span', null, usdShort(k.min) + ' of ' + k.sym)]), h('div', 'sm-sumrow', [h('span', null, 'Ready in'), h('span', null, k.eta + ' after you pay')]),
      h('div', 'sm-sumrow', [h('span', null, 'Lands as'), h('span', 'is-go', 'USDC in ' + short(S.account))])]);
    r.fine = h('p', 'sm-fine', 'The address is made for your wallet ' + short(S.account) + ', so only you get what is sent there.');
    var tl = tileOfKind(kind), many = tl && tl.kinds.length > 1;
    /* a way that asks a refund address first shows only that question: the facts are on the address's own view */
    add(sh.body, [r.wait, r.ref ? null : r.sum, r.ref ? null : r.fine, h('div', 'sm-links', [many ? backLink('‹ Other networks', 'net', tl.id) : backLink()])]);
    r.say = h('p', 'sm-say', ''); r.say.setAttribute('role', 'status');
    r.go = btn('sm-btn is-primary', '', function () { if (ADD.busy) return; ADD.err = ''; scheduleQuote(0); });
    add(sh.foot, [r.say, r.go]);
  }
  function fillCoin() {
    var r = ADD.R, k = ADD.kind; if (!r || !r.go || ADD.view !== 'coin') return;
    var refOk = refundOk(k), busy = ADD.busy === 'quote';
    if (r.ref) r.ref.classList.toggle('is-bad', !!refundOf(k) && !refOk);
    txt(r.wait, busy ? 'Making your address…' : '');
    show(r.wait, busy);
    var label, dis = false;
    if (busy) { label = 'One moment…'; dis = true; }
    else if (!refOk) { label = refundOf(k) ? 'Check the refund address' : 'Type your refund address'; dis = true; }
    else if (ADD.err) label = 'Try again';
    else label = 'Show the address';
    txt(r.go, label); r.go.disabled = dis; r.go.classList.toggle('is-busy', busy);
    txt(r.say, ADD.err); r.say.classList.toggle('is-bad', !!ADD.err);
  }

  /* HYPE in this wallet: an amount, then one confirmation */
  function buildHype() {
    var sh = ADD.sh, r = ADD.R;
    txt(sh.title, 'Add with HYPE');
    r.amt = h('input'); r.amt.id = 'amAddAmount'; r.amt.type = 'text'; r.amt.inputMode = 'decimal'; r.amt.maxLength = 7; r.amt.placeholder = '0'; r.amt.value = ADD.typed; r.amt.setAttribute('autocomplete', 'off'); r.amt.setAttribute('aria-label', 'Dollars to add');
    r.amt.addEventListener('input', function () { var v = r.amt.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1').replace(/^(\d*\.\d{0,2}).*$/, '$1'); if (r.amt.value !== v) r.amt.value = v; ADD.typed = v; ADD.err = ''; fillHype(); scheduleQuote(); });
    r.chips = h('div', 'sm-chips am-chips');
    ADD_CHIPS.forEach(function (v) { var b = btn(null, '$' + v, function () { ADD.typed = String(v); r.amt.value = ADD.typed; ADD.err = ''; fillHype(); scheduleQuote(0); }); b._v = v; r.chips.appendChild(b); });
    r.get = h('span', 'is-go', ''); r.cost = h('span', null, '');
    r.sum = h('div', 'sm-sum', [h('div', 'sm-sumrow', [h('span', null, 'Lands in your wallet'), r.get]), h('div', 'sm-sumrow', [h('span', null, 'It costs'), r.cost]), h('div', 'sm-sumrow', [h('span', null, 'Ready in'), h('span', null, 'a few seconds')])]);
    r.fine = h('p', 'sm-fine', 'Your HYPE is swapped for USDC in one transaction, and the USDC stays in your wallet. ' + hypeText(HYPE_KEEP) + ' HYPE is always left for play.');
    add(sh.body, [h('div', 'sm-label', 'Amount'), h('label', 'sm-amt is-mid', [h('span', null, '$'), r.amt]), r.chips, r.sum, r.fine, h('div', 'sm-links', [backLink()])]);
    r.say = h('p', 'sm-say', ''); r.say.setAttribute('role', 'status');
    r.go = btn('sm-btn is-primary', '', hypeGo);
    add(sh.foot, [r.say, r.go]);
  }
  function fillHype() {
    var r = ADD.R; if (!r || !r.go || ADD.view !== 'hype') return;
    var usdAmt = addUsd(), q = ADD.q && ADD.q.key === addKey() ? ADD.q : null, spare = hypeSpare(), min = addMin(), busy = ADD.busy;
    Array.prototype.forEach.call(r.chips.children, function (b) { b.setAttribute('aria-pressed', Math.abs(b._v - usdAmt) < 0.005 ? 'true' : 'false'); });
    txt(r.get, q ? 'about ' + usd(q.net) : '—');
    txt(r.cost, q ? hypeText(q.payWei) + ' HYPE' : '—');
    var label, dis = false, sayText = ADD.err, tooMuch = q && spare != null && q.payWei > spare;
    if (busy === 'wallet') { label = 'Confirm in your wallet…'; dis = true; }
    else if (busy === 'sending') { label = 'Adding…'; dis = true; }
    else if (spare === 0n) { label = 'No HYPE to spare'; dis = true; sayText = 'This wallet has no HYPE to spare. Pick a coin to send instead.'; }
    else if (!(usdAmt > 0)) { label = 'Type an amount'; dis = true; }
    else if (usdAmt < min) { label = 'The least is ' + usdShort(min); dis = true; }
    else if (usdAmt > 5000) { label = 'The most is $5,000'; dis = true; }
    else if (busy === 'quote') { label = 'One moment…'; dis = true; }
    else if (tooMuch) { label = 'Not enough HYPE'; dis = true; sayText = 'Your wallet can spare ' + hypeText(spare) + ' HYPE. Try a smaller amount, or pay another way.'; }
    else if (ADD.err || !q) { label = 'Try again'; }
    else label = 'Add ' + usd(q.net) + ' with HYPE';
    txt(r.go, label); r.go.disabled = dis; r.go.classList.toggle('is-busy', busy === 'wallet' || busy === 'sending' || busy === 'quote');
    txt(r.say, sayText); r.say.classList.toggle('is-bad', !!sayText);
  }
  function hypeGo() {
    if (ADD.busy) return;
    if (ADD.err || !ADD.q || ADD.q.key !== addKey()) { ADD.err = ''; scheduleQuote(0); return; }
    payHype();
  }
  /* on HyperEVM first: the swap is sent there only */
  function onChain() {
    var want = Number(S.cfg.chainId);
    return GW.chainOf(S.eth).catch(function () { return null; }).then(function (id) { if (id !== want) return GW.toChain(S.eth); });
  }
  function payHype() {
    var acct = S.account, eth = S.eth;
    ADD.busy = 'wallet'; ADD.err = ''; fillHype();
    onChain().then(function () { return Promise.all([freshQuote(), readWallet()]); }).then(function (x) {
      var q = x[0], spare = hypeSpare();
      if (!q || q.rail !== 'hype') throw plain(ADD.err || 'There is no price for that right now. Try again in a minute.');
      if (acct !== S.account || eth !== S.eth) throw plain('The wallet changed. Nothing was sent.');
      if (spare != null && q.payWei > spare) throw plain('Your wallet can spare ' + hypeText(spare) + ' HYPE. Try a smaller amount.');
      ADD.busy = 'wallet'; fillHype();
      return Promise.resolve(GW.signer(S.eth, S.account)).then(function (s) {
        var tx = { to: q.to, data: q.data, value: q.payWei };
        if (q.gas > 0n) tx.gasLimit = q.gas * 13n / 10n;
        return s.sendTransaction(tx);
      }).then(function (tx) { ADD.busy = 'sending'; fillHype(); return tx.wait(); }).then(function (rc) {
        if (!rc || rc.status !== 1) throw plain('That did not go through. Nothing was taken but the network\'s own cost.');
        return readWallet().then(function () { addDone(usd(q.net) + ' is in your wallet. Ready to play.', true); });
      });
    }).catch(function (e) { ADD.busy = ''; ADD.err = e && e.plain ? e.message : describe(e); fillHype(); });
  }

  /* an address to pay: shown, remembered, and watched until the money lands */
  function startPay() {
    var q = ADD.q, k = AK[q.kind];
    ADD.pend = { kind: q.kind, addr: q.addr, id: q.id, amt: coinS(q.amt, k.dec), net: q.net, refund: q.refund, top: q.top, px: q.px, since: Date.now(), usdc0: S.bal, bal1: S.bal, seen: 0, state: 'waiting' };
    savePend(); ADD.q = null; go('pay');
  }
  function step(box) { var s = { n: h('div', 'sm-st'), m: h('span', 'sm-m', '✓'), b: h('b'), i: h('i') }; add(s.n, [s.m, h('span', null, [s.b, s.i])]); box.appendChild(s.n); return s; }
  function setStep(s, state, b, i) { s.n.className = 'sm-st is-' + state; txt(s.b, b); txt(s.i, i); }
  /* the least, as coins: rounded up at the coin's shown digits */
  function minCoins(k, px) {
    if (!(px > 0)) return '';
    var m = Math.pow(10, k.show), v = Math.ceil(k.min / px * m) / m;
    return v.toFixed(k.show).replace(/\.?0+$/, '');
  }
  /* what may be sent to an address, said right under it: the wrong coin or the wrong network does not arrive */
  function onlyLine(kind) {
    var k = AK[kind];
    if (kind === 'hype') return 'Send HYPE on HyperEVM only. HYPE sent on Hyperliquid\'s own network does not arrive here.';
    if (kind === 'btc') return 'Send only Bitcoin to this address. Anything else sent here gets stuck.';
    return 'Send only ' + k.sym + ' on ' + k.name + ' to this address. Any other coin or token sent here gets stuck.';
  }
  function buildPay() {
    var sh = ADD.sh, r = ADD.R, p = ADD.pend, k = AK[p.kind], box = h('div', 'sm-steps is-tight');
    txt(sh.title, 'Send ' + (k.sym === 'BTC' ? 'Bitcoin' : k.sym) + (k.sym === 'HYPE' || k.sym === 'BTC' ? '' : ' on ' + k.name));
    r.cAddr = btn('sm-copy', 'Copy', function () { copyText(p.addr, r.cAddr); }); r.cAddr.setAttribute('aria-label', 'Copy the address');
    r.qr = h('canvas', 'sm-qr'); r.qr.setAttribute('role', 'img'); r.qr.setAttribute('aria-label', 'QR code of the address');
    drawQr(r.qr, p.kind === 'btc' ? 'bitcoin:' + p.addr : p.addr);
    var mc = minCoins(k, p.px || (ADD.px && ADD.px[k.sym]));
    r.sum = h('div', 'sm-sum', [h('div', 'sm-sumrow', [h('span', null, 'The least'), h('span', null, usdShort(k.min) + (mc ? ' · about ' + mc + ' ' + k.sym : ''))]),
      h('div', 'sm-sumrow', [h('span', null, 'Ready in'), h('span', null, k.eta + ' after you pay')]), h('div', 'sm-sumrow', [h('span', null, 'Lands as'), h('span', 'is-go', 'USDC in ' + short(S.account))])]);
    r.s = [step(box), step(box), step(box)];
    r.fine = h('p', 'sm-fine', '');
    r.stop = btn('sm-link', 'Cancel: I have not paid', function () { dropPend(); go('list'); });
    add(sh.body, [h('div', 'sm-payrow', [h('div', 'sm-label', 'Your ' + k.sym + ' address' + (k.sym === 'BTC' ? '' : ', on ' + k.name)), r.cAddr]), h('div', 'sm-addr', p.addr), h('p', 'am-only', onlyLine(p.kind)), r.qr, r.sum,
      h('div', 'sm-label am-group', 'What happens'), box, r.fine, h('div', 'sm-links', [r.stop])]);
    r.go = btn('sm-btn is-primary', 'Copy address', function () { copyText(p.addr, r.go); });
    add(sh.foot, r.go);
  }
  function fillPay() {
    var r = ADD.R, p = ADD.pend; if (!p || !r || !r.s) return;
    var k = AK[p.kind], seen = !!p.seen, failed = p.state === 'failed';
    var back = p.refund ? 'your address …' + p.refund.slice(-4) : k.evm ? 'your wallet ' + short(S.account) + ' on ' + k.name : 'the wallet that paid';
    setStep(r.s[0], seen ? 'done' : 'now', seen ? 'Payment seen' : 'Waiting for your payment', seen ? 'It is on the ' + k.name + ' network' : 'Pay from ' + (p.kind === 'btc' && !p.refund ? 'a Bitcoin wallet of your own' : 'an exchange or any wallet') + '. This page sees it by itself.');
    setStep(r.s[1], seen ? 'now' : 'later', k.name + ' confirms it', failed ? 'This one has not gone through yet. The page keeps looking.' : seen ? 'Arriving in your wallet…' : 'Usually ' + k.eta + ' after you pay');
    setStep(r.s[2], 'later', 'It lands as USDC in your wallet ' + short(S.account), p.top ? 'With a little HYPE for the network. Then play.' : 'Then play.');
    txt(r.fine, 'Any amount works: you get what it is worth when it arrives. A payment too small to send on goes back to ' + back + ', less what sending it back costs.'
      + (p.kind === 'btc' && !p.refund ? ' Do not pay this one from an exchange: a payment from an exchange that cannot be added is not sent back by itself.' : '') + ' You can close this: the page shows it when it lands.');
    show(r.stop, !seen);
  }

  /* ---- the API ---- */
  function ready() { return !!(E && GW && typeof E.getAddress === 'function'); }
  function cfgOk(cfg) { return !!(cfg && /^https:\/\//.test(String(cfg.rpcUrl || '')) && Number(cfg.chainId) > 0 && cfg.contracts && EVM_OK.test(String(cfg.contracts.usdc || ''))); }
  function use(o) {
    if (!ready()) return;
    if (o && cfgOk(o.cfg) && S.cfg !== o.cfg) { S.cfg = o.cfg; RPC = null; USDC = null; }
    if (o && o.onDone) S.onDone = o.onDone;
    var acct = o && S.cfg && o.eth && EVM_OK.test(String(o.account || '')) ? E.getAddress(o.account) : null;
    S.eth = acct ? o.eth : null;
    if (acct === S.account) return;
    if (ADD.sh && ADD.sh.isOpen) ADD.sh.close();
    S.account = acct; S.bal = null; S.hype = null; ADD.q = null; ADD.view = 'list';
    if (!acct) { ADD.pend = null; clearTimeout(ADD.tt); return; }
    loadPend();
  }
  function open(o) {
    if (!ready() || !o || !cfgOk(o.cfg) || !o.eth) return false;
    use(o);
    if (!S.account) return false;
    var sh = ADD.sh || (ADD.sh = makeSheet('Add'));
    ADD.view = ADD.pend ? 'pay' : 'list'; ADD.err = ''; ADD.busy = '';
    paintAdd(); sh.open();
    readWallet().then(function () { if (sh.isOpen) fillView(); });
    if (ADD.view === 'pay') trackAdd();
    return true;
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && ADD.pend) trackAdd(); });

  window.ConfettiAdd = { ok: ready, use: use, open: open };
})();
