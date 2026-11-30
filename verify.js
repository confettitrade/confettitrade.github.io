/* verify.js: "Verify" on a confetti fill. One sheet that checks, in this browser, at the moment of the tap:
     1. the fill's record (its transaction receipt) as Blockfront serves it, with Blockfront's signature on those exact
        bytes recovered here and compared with the key Blockfront publishes;
     2. the same record from Hyperliquid's own public node (not Blockfront), field by field;
     3. what the record says: the fill (open, close or liquidation) of this trade, its price, its block and time, and
        where the price came from (a Pyth print the exchange logged in the same transaction, or not);
     4. which Blockfront nodes Blockfront says answered, and that each is registered on chain with stake (read from
        Hyperliquid's node, not from Blockfront).
   Every line says only what was checked, or says plainly when it is Blockfront's word and not checked. Every line about
   the chain links to the transaction, the block or the registration on a public explorer. Raw proof under a toggle.
   Needs ethers v6 (window.ethers). Public: window.ConfettiVerify.{ isFill(name), key(tx, opts, cls), open(tx, opts), check(tx, opts), render(node, result) }. */
(function () {
  'use strict';

  var BF = 'https://rpc.blockfront.network';
  var BF_EXPLORER = BF + '/explorer/';
  var SCAN = 'https://hyperevmscan.io';
  /* not Blockfront: Hyperliquid's own public node first, a second public node if it does not answer */
  var INDEP = [
    { url: 'https://rpc.hyperliquid.xyz/evm', name: 'Hyperliquid’s own public node' },
    { url: 'https://rpc.purroofgroup.com', name: 'a second public HyperEVM node (Purroof)' }
  ];
  /* Blockfront's operator registry on HyperEVM (2026-11-28 set) and the BFT token's decimals */
  var REGISTRY = '0x17a2957ff06e12EA2253084001886f4636c909d8';
  /* where each launch operator was registered (the OperatorRegistered transaction); the live state is read at the tap */
  var REG_TX = {
    'op-vultr-nrt': '0xbc48353f3e8b23837b069336f63500b2117a698224e37289ad7794ff22aeee30',
    'op-cherry-tyo': '0xb200f2d4d91e1ccec9c437c5286a2cd5ddfdd6c8a6c51b577c100245fee26e61'
  };

  var EV = {
    PositionOpened: 'event PositionOpened(uint256 indexed positionId, address indexed owner, uint32 indexed instrumentId, bool isLong, uint128 marginUsdc, uint32 leverage, uint256 entryPx18, uint256 requestId, bool keeperFill)',
    PositionClosed: 'event PositionClosed(uint256 indexed positionId, address indexed owner, uint256 exitPx18, int256 pnlUsdc, uint256 feeUsdc, uint256 payoutUsdc, uint256 queuedUsdc, uint256 borrowUsdc, bool keeperFill)',
    PositionPartiallyClosed: 'event PositionPartiallyClosed(uint256 indexed positionId, address indexed owner, uint256 exitPx18, int256 pnlUsdc, uint256 feeUsdc, uint256 payoutUsdc, uint256 queuedUsdc, uint256 borrowUsdc, bool keeperFill, uint16 bps, uint128 closedMarginUsdc, uint128 marginUsdc, uint64 addedMarginUsdc, uint96 maxProfitUsdc)',
    PositionLiquidated: 'event PositionLiquidated(uint256 indexed positionId, address indexed owner, address indexed liquidator, uint256 exitPx18, uint128 marginUsdc, uint256 bountyUsdc, uint256 feeUsdc)',
    FillPriced: 'event FillPriced(uint256 indexed key, uint32 indexed instrumentId, uint8 indexed kind, uint64 publishTime, uint256 px18, uint256 conf18)'
  };
  var REG_ABI = ['function getOperator(bytes32 operatorId) view returns (tuple(address owner, address signer, address pendingSigner, uint64 signerActiveAt, uint64 unbondingEnd, uint32 openDisputes, uint256 stake, uint256 unbonding, uint256 slashedTotal, uint256 reserved, string name, string endpoint))'];

  function E() { return window.ethers; }
  var iface = null, regIface = null;
  function ex() { if (!iface) iface = new (E().Interface)(Object.keys(EV).map(function (k) { return EV[k]; })); return iface; }
  function reg() { if (!regIface) regIface = new (E().Interface)(REG_ABI); return regIface; }

  function isFill(name) { return name === 'PositionOpened' || name === 'PositionClosed' || name === 'PositionPartiallyClosed' || name === 'PositionLiquidated'; }

  /* ---- small helpers ---- */
  function h(tag, cls, kids) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    (Array.isArray(kids) ? kids : kids == null ? [] : [kids]).forEach(function (k) {
      if (k == null || k === false) return;
      n.appendChild(typeof k === 'string' ? document.createTextNode(k) : k);
    });
    return n;
  }
  /* a link as data (check() returns data; render() makes the keys) */
  function link(text, href, title) { return { text: text, href: href, title: title || '' }; }
  function linkNode(l) {
    var a = h('a', 'cv-k', l.text);
    a.href = l.href; a.target = '_blank'; a.rel = 'noopener';
    if (l.title) a.title = l.title;
    return a;
  }
  function short(x) { x = String(x || ''); return x.length > 14 ? x.slice(0, 6) + '…' + x.slice(-4) : x; }
  function txLinks(tx) { return [link('Blockfront explorer', BF_EXPLORER + '?tx=' + tx, tx), link('HyperEVMScan', SCAN + '/tx/' + tx, tx)]; }
  function blockLinks(n) { return [link('Block ' + n.toLocaleString('en-US'), BF_EXPLORER + '?block=' + n, 'Block ' + n + ' on Blockfront’s explorer'), link('Block on HyperEVMScan', SCAN + '/block/' + n, 'Block ' + n + ' on HyperEVMScan')]; }
  function clock(ts) {
    var d = new Date(ts * 1000);
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  }
  function px18(v) { return Number(E().formatUnits(v, 18)); }
  function fmtPx(n, fmt) {
    if (typeof fmt === 'function') { try { var s = fmt(n); if (s) return /^\$/.test(s) ? s : '$' + s; } catch (e) { /* own form below */ } }
    if (!isFinite(n)) return '—';
    if (n >= 1000) return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (n >= 1) return '$' + n.toLocaleString('en-US', { maximumFractionDigits: 4 });
    return '$' + Number(n.toPrecision(5)).toString();
  }
  function hexBlock(n) { return '0x' + Number(n).toString(16); }

  function rpc(url, method, params, wantRaw) {
    return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: method, params: params }), cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error(url + ' answered ' + r.status);
        return r.arrayBuffer().then(function (buf) {
          var bytes = new Uint8Array(buf), j = JSON.parse(new TextDecoder().decode(bytes));
          if (j.error) throw new Error(j.error.message || 'error');
          return wantRaw ? { json: j, bytes: bytes, headers: r.headers } : j.result;
        });
      });
  }
  /* the first independent node that answers */
  function indep(method, params) {
    var i = 0;
    function next(err) {
      if (i >= INDEP.length) return Promise.reject(err || new Error('no public node answered'));
      var src = INDEP[i++];
      return rpc(src.url, method, params).then(function (res) {
        if (res == null) throw new Error(src.name + ' has no record of it');
        return { src: src, res: res };
      }, next);
    }
    return next();
  }

  /* a receipt in one canonical form: what the comparison looks at */
  function canon(rc) {
    if (!rc) return null;
    return {
      transactionHash: String(rc.transactionHash || '').toLowerCase(),
      status: String(rc.status || '').toLowerCase(),
      blockNumber: Number(rc.blockNumber),
      blockHash: String(rc.blockHash || '').toLowerCase(),
      from: String(rc.from || '').toLowerCase(),
      to: String(rc.to || '').toLowerCase(),
      logs: (rc.logs || []).map(function (l) {
        return [String(l.address).toLowerCase(), (l.topics || []).map(function (t) { return String(t).toLowerCase(); }).join(','), String(l.data).toLowerCase(), Number(l.logIndex)].join('|');
      })
    };
  }
  function diff(a, b) {
    var out = [];
    ['transactionHash', 'status', 'blockNumber', 'blockHash', 'from', 'to'].forEach(function (k) { if (a[k] !== b[k]) out.push(k); });
    if (a.logs.length !== b.logs.length || a.logs.some(function (x, i) { return x !== b.logs[i]; })) out.push('logs');
    return out;
  }

  /* Blockfront's signature on an HTTP answer (gateway/API.md "Verifying the signature"):
     digest = sha256( sha256(body) || block as 8 bytes big-endian || block hash (32 zero bytes when absent) ) */
  function gatewaySig(bytes, headers) {
    var e = E();
    var block = headers.get('x-blockfront-block'), hash = headers.get('x-blockfront-block-hash'), sig = headers.get('x-blockfront-signature'), signer = headers.get('x-blockfront-signer');
    if (!block || !sig) return { ok: false, why: 'Blockfront sent no signature with this record.' };
    var be = new Uint8Array(8), n = BigInt(block);
    for (var i = 7; i >= 0; i--) { be[i] = Number(n & 0xffn); n >>= 8n; }
    var bh = hash ? e.getBytes(hash) : new Uint8Array(32);
    var digest = e.sha256(e.concat([e.getBytes(e.sha256(bytes)), be, bh]));
    var who;
    try { who = e.recoverAddress(digest, sig); } catch (err) { return { ok: false, why: 'Blockfront’s signature on this record does not read as a signature.', digest: digest, sig: sig, signer: signer, block: block, hash: hash }; }
    return { ok: true, recovered: who.toLowerCase(), named: String(signer || '').toLowerCase(), digest: digest, sig: sig, block: block, hash: hash };
  }

  /* ---- the sheet ---- */
  var dlg = null;
  function sheet() {
    if (dlg && document.body.contains(dlg)) return dlg;
    dlg = h('dialog', 'cv-sheet');
    dlg.setAttribute('aria-labelledby', 'cvTitle');
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg) close(); });
    dlg.addEventListener('cancel', function (ev) { ev.preventDefault(); close(); });
    document.body.appendChild(dlg);
    return dlg;
  }
  function close() { if (dlg && dlg.open) dlg.close(); document.documentElement.classList.remove('cv-on'); }

  function lineNode(kind, text, links) {
    var mark = kind === 'ok' ? '✓' : kind === 'bad' ? '×' : kind === 'wait' ? '…' : '•';      /* said: Blockfront's word; note: plain fact, no check needed */
    var li = h('li', 'cv-line is-' + kind, [h('span', 'cv-mark', mark), h('span', 'cv-text', text)]);
    li.querySelector('.cv-mark').setAttribute('aria-hidden', 'true');
    li.setAttribute('aria-label', (kind === 'ok' ? 'Checked: ' : kind === 'bad' ? 'Does not match: ' : kind === 'said' ? 'Blockfront’s word, not checked: ' : '') + text);
    if (links && links.length) li.appendChild(h('span', 'cv-links', links.map(linkNode)));
    return li;
  }

  /* open(tx, opts) or open(opts with .tx). opts: { positionId, name (the event's name, when known), sym, fmt (price to
     text), exchange (address) } */
  function open(tx, opts) {
    if (tx && typeof tx === 'object') { opts = tx; tx = opts.tx; }
    opts = opts || {};
    if (!tx || !E()) return;
    var d = sheet();
    d.textContent = '';
    var head = h('div', 'cv-head', [h('h2', null, 'Verify this fill')]);
    head.firstChild.id = 'cvTitle'; head.firstChild.tabIndex = -1;
    var x = h('button', 'cv-x', 'Close'); x.type = 'button'; x.addEventListener('click', close);
    head.appendChild(x);
    var body = h('div', 'cv-body');
    var foot = h('div', 'cv-foot', [h('button', 'cv-close', 'Close')]);
    foot.firstChild.type = 'button'; foot.firstChild.addEventListener('click', close);
    d.appendChild(head); d.appendChild(body); d.appendChild(foot);
    body.appendChild(h('p', 'cv-verdict is-wait', 'Checking this fill on the chain…'));
    document.documentElement.classList.add('cv-on');
    if (!d.open) { try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } }
    try { head.firstChild.focus({ preventScroll: true }); } catch (e) {}
    var mine = d._run = {};
    check(tx, opts).then(function (res) { if (d._run === mine) render(body, res); });
  }

  /* the result as a list: the verdict, one line per check, the raw proof under a toggle */
  function render(node, res) {
    node.textContent = '';
    var v = h('p', 'cv-verdict ' + (res.bad ? 'is-bad' : 'is-ok'), res.verdict);
    v.setAttribute('role', 'status');
    /* what does not match comes first, so it is never below the fold */
    var ordered = res.lines.filter(function (l) { return l.kind === 'bad'; }).concat(res.lines.filter(function (l) { return l.kind !== 'bad'; }));
    var list = h('ul', 'cv-lines', ordered.map(function (l) { return lineNode(l.kind, l.text, l.links); }));
    var proof = h('details', 'cv-proof', [h('summary', 'cv-k', 'Show the proof'), h('pre', 'cv-raw', res.raw)]);
    node.appendChild(v); node.appendChild(list); node.appendChild(proof);
  }

  /* check(tx, opts) -> Promise of { verdict, bad, lines: [{ kind: ok|said|bad, text, links }], raw } */
  function check(txIn, optsIn) {
    var opts = Object.assign({}, optsIn || {});
    var tx = String(txIn).toLowerCase(), raw = [], bad = 0, lines = [];
    if (!/^0x[0-9a-f]{64}$/.test(tx)) return Promise.resolve({ bad: 1, lines: [{ kind: 'bad', text: 'That is not a transaction: it starts with 0x and has 64 letters and digits after it.', links: [] }], verdict: 'Nothing to check.', raw: '' });
    function add(kind, text, links) { if (kind === 'bad') bad++; lines.push({ kind: kind, text: text, links: links || [] }); }
    function r(k, v) { raw.push(k + ': ' + v); }
    r('transaction', tx);

    var bfP = rpc(BF + '/rpc?verify=quorum', 'eth_getTransactionReceipt', [tx], true);
    var stP = fetch(BF + '/status.json', { cache: 'no-store' }).then(function (x) { return x.json(); }).catch(function () { return null; });
    var inP = indep('eth_getTransactionReceipt', [tx]);
    var txP = indep('eth_getTransactionByHash', [tx]).then(function (x) { return x.res; }, function () { return null; });

    return Promise.all([bfP.then(null, function (e) { return { err: e }; }), stP, inP.then(null, function (e) { return { err: e }; }), txP]).then(function (got) {
      var bf = got[0], st = got[1], ind = got[2], txo = got[3];
      /* the transaction's input carries Pyth's signed update when it starts "PNAU" somewhere in its bytes */
      var carriesPyth = !!(txo && txo.input && String(txo.input).toLowerCase().indexOf('504e4155') > 0);
      var bfRc = bf && !bf.err ? bf.json.result : null, inRc = ind && !ind.err ? ind.res : null;
      /* the two copies differ: nothing read from either is confirmed; Blockfront's signed copy is shown, marked so */
      var split = !!(bfRc && inRc && diff(canon(bfRc), canon(inRc)).length);
      var rc = split ? bfRc : inRc || bfRc;
      var said = split ? 'Not confirmed, the sources differ: ' : '';
      if (!rc) {
        add('bad', 'Neither Blockfront nor a public node returned this transaction.');
        return;
      }
      var exch = String(opts.exchange || '').toLowerCase();

      /* 1. the fill itself, from the record */
      var fill = null, priced = null, logs = rc.logs || [];
      logs.forEach(function (l) {
        if (exch && String(l.address).toLowerCase() !== exch) return;
        var p; try { p = ex().parseLog({ topics: l.topics, data: l.data }); } catch (e) { return; }
        if (!p) return;
        if (p.name === 'FillPriced') { priced = p; return; }
        if (!isFill(p.name)) return;
        if (opts.positionId != null && String(p.args.positionId) !== String(opts.positionId)) return;
        if (opts.name && p.name !== opts.name && !fill) { /* the asked kind first, else whatever fill it is */ }
        if (!fill || (opts.name && p.name === opts.name)) fill = { p: p, log: l };
      });
      var blockNo = Number(rc.blockNumber);
      var ok = String(rc.status) === '0x1';
      var timeP = indep('eth_getBlockByNumber', [hexBlock(blockNo), false]).then(function (b) { return b.res; }).catch(function () { return null; });

      var instId = fill && fill.p.name === 'PositionOpened' ? Number(fill.p.args.instrumentId) : priced ? Number(priced.args.instrumentId) : null;
      var symP = opts.sym || instId == null || !exch ? Promise.resolve(opts.sym || null) : coinOf(exch, instId);
      return Promise.all([timeP, symP]).then(function (two) {
        var blk = two[0];
        if (!opts.sym && two[1]) opts.sym = two[1];
        var ts = blk ? Number(blk.timestamp) : 0;
        if (!ok) add('bad', 'This transaction failed on chain: it did not fill anything.', txLinks(tx));
        else if (!fill) add('bad', 'This transaction holds no fill of ' + (opts.positionId != null ? 'trade #' + opts.positionId : 'a confetti trade') + ' on the confetti exchange.', txLinks(tx));
        else {
          var a = fill.p.args, nm = fill.p.name, sym = opts.sym || (priced ? 'coin #' + priced.args.instrumentId : 'this coin');
          var px = nm === 'PositionOpened' ? a.entryPx18 : a.exitPx18;
          var word = nm === 'PositionOpened' ? 'Opened' : nm === 'PositionLiquidated' ? 'Closed itself' : nm === 'PositionPartiallyClosed' ? 'Part closed' : 'Closed';
          var side = nm === 'PositionOpened' ? (a.isLong ? ' long ' + a.leverage + '×' : ' short ' + a.leverage + '×') : '';
          add(split ? 'said' : 'ok', said + word + ' ' + sym + side + ' at ' + fmtPx(px18(px), opts.fmt) + (ts ? ', ' + clock(ts) : '') + ', trade #' + a.positionId + '. This is the exchange’s own record of it.', txLinks(tx).concat(blockLinks(blockNo)));
          r('fill', nm + ' positionId ' + a.positionId + ' price18 ' + px + ' log #' + Number(fill.log.logIndex));
          /* 2. where the price came from */
          if (priced) {
            var pa = priced.args;
            add(split ? 'said' : 'ok', said + 'Its price comes from Pyth: ' + sym + ' at ' + fmtPx(px18(pa.px18), opts.fmt) + ', Pyth’s print of ' + clock(Number(pa.publishTime)) + ', which the exchange logged in this same transaction.' + (carriesPyth ? ' The transaction carries Pyth’s signed price update; Pyth’s contract on HyperEVM checks those signatures on chain (not here).' : '') + (px !== pa.px18 ? ' The fill price differs from the print by the exchange’s opening or closing rule.' : ''), txLinks(tx));
            r('pyth update in the input', carriesPyth ? 'yes (PNAU)' : 'no');
            r('pyth print', 'px18 ' + pa.px18 + ' publishTime ' + pa.publishTime + ' conf18 ' + pa.conf18 + ' instrument ' + pa.instrumentId + ' kind ' + pa.kind);
          } else {
            add('note', 'No Pyth print is logged in this transaction, so this fill was not priced by Pyth.');
          }
        }

        /* 3. Blockfront's signed copy of the same record */
        if (bf && !bf.err) {
          var g = gatewaySig(bf.bytes, bf.headers);
          var pub = st && (st.signer_address || (st.gateway && st.gateway.address)) ? String(st.signer_address || st.gateway.address).toLowerCase() : '';
          r('blockfront answer block', g.block + ' ' + (g.hash || ''));
          r('blockfront signature', g.sig || 'none');
          r('blockfront signed digest', g.digest || '—');
          r('blockfront recovered signer', g.recovered || '—');
          r('blockfront published signer (status.json)', pub || '—');
          if (!g.ok) add('bad', g.why);
          else if (g.recovered !== g.named || (pub && g.recovered !== pub)) add('bad', 'Blockfront’s signature on this record recovers to ' + short(g.recovered) + ', not the key Blockfront publishes (' + short(pub || g.named) + '). Do not rely on Blockfront’s copy.');
          else add('ok', 'Blockfront signed the record it sent, and the signature checks out against the key Blockfront publishes, ' + short(pub) + '.', [link('The published key', BF + '/status.json', 'Blockfront’s status file: signer_address is its published key')]);
          /* 4. which nodes Blockfront says answered: its word (that header is not under the signature) */
          var opsH = String(bf.headers.get('x-blockfront-operator') || ''), q = String(bf.headers.get('x-blockfront-quorum') || '');
          var ids = opsH.split(',').map(function (s) { return s.trim(); }).filter(function (s) { return /^op-/.test(s); });
          r('blockfront nodes (its header)', opsH + ' quorum ' + q);
          if (ids.length) {
            var agreed = /^(\d+)\/(\d+)$/.exec(q), n = agreed ? Number(agreed[1]) : 0;
            add('said', 'Blockfront says ' + (n >= 2 ? n + ' of its nodes, ' : 'its node ') + ids.join(' and ') + ', returned this same record. That is Blockfront’s word: its signature covers the record, not the node names.', ids.map(function (id) { return link(id, REG_TX[id] ? SCAN + '/tx/' + REG_TX[id] : SCAN + '/address/' + REGISTRY, id + ': its registration on chain'); }));
          }
          /* Blockfront's copy against the record */
          var cmpBf = canon(bfRc), cmpRef = canon(rc);
          if (bfRc && inRc && diff(cmpBf, cmpRef).length) add('bad', 'Blockfront’s copy differs from the public node’s (' + diff(cmpBf, cmpRef).join(', ') + ').');
          var regP = ids.length ? checkOps(ids) : Promise.resolve(null);
          return regP.then(function (ops) {
            if (ops) {
              var good = ops.filter(function (o) { return o.ok; });
              if (good.length === ops.length) add('ok', (ops.length > 1 ? 'Both nodes are' : 'The node is') + ' registered on chain in Blockfront’s operator registry' + (good[0].stake ? ', each with ' + good[0].stake + ' BFT at stake' : '') + ' (read from ' + good[0].src + ', not from Blockfront).', good.map(function (o) { return link(o.id + ' registration', REG_TX[o.id] ? SCAN + '/tx/' + REG_TX[o.id] : SCAN + '/address/' + REGISTRY, o.signer ? 'Signer ' + o.signer : ''); }));
              ops.filter(function (o) { return !o.ok; }).forEach(function (o) { add('bad', o.id + ' is not an active registered operator on chain' + (o.why ? ' (' + o.why + ')' : '') + '.'); });
              ops.forEach(function (o) { r('registry ' + o.id, 'signer ' + (o.signer || '—') + ' stake ' + (o.stakeRaw || '—')); });
            }
            return indepLine();
          });
        } else {
          add('bad', 'Blockfront did not answer for this transaction' + (bf && bf.err ? ' (' + bf.err.message + ')' : '') + '.');
          return indepLine();
        }

        /* 5. the independent node's copy */
        function indepLine() {
          if (!inRc) { add('bad', 'No public node outside Blockfront answered, so this could not be checked against a second source.'); return; }
          r('independent source', ind.src.url);
          r('block hash', rc.blockHash);
          if (blk && String(blk.hash).toLowerCase() !== String(rc.blockHash).toLowerCase()) { add('bad', 'The block’s hash and the record’s block hash differ.'); return; }
          if (bfRc) {
            var dd = diff(canon(bfRc), canon(inRc));
            if (dd.length) add('bad', 'Does not match: ' + ind.src.name + ' returns a different record (' + dd.join(', ') + ').', txLinks(tx));
            else add('ok', capital(ind.src.name) + ', which is not Blockfront, returns the same record in the same block (' + short(rc.blockHash) + ').', blockLinks(blockNo));
          } else {
            add('ok', capital(ind.src.name) + ' returns this record in block ' + blockNo.toLocaleString('en-US') + '.', blockLinks(blockNo));
          }
        }
      });
    }).then(finish, function (e) { add('bad', 'The check stopped: ' + (e && e.message ? e.message : e)); return finish(); });

    function finish() {
      return {
        bad: bad, lines: lines,
        verdict: bad ? 'Something here does not match. Do not rely on this record.' : 'Checked: this fill is on chain, and every source agrees.',
        raw: raw.join('\n') + '\n\nWhat this does not prove: Blockfront’s signature covers the record it sent, not which of its nodes answered. That the exchange’s rules are fair is the contract’s code, published on the confetti contracts page.'
      };
    }
  }
  /* the coin's name for an instrument id: the exchange's instrument(id) gives its Hyperliquid index (the tuple's first
     word), config.json's markets give the name for that index */
  var cfgP = null;
  function coinOf(exch, instId) {
    if (!cfgP) cfgP = fetch('config.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).catch(function () { return null; });
    var data = E().id('instrument(uint32)').slice(0, 10) + instId.toString(16).padStart(64, '0');
    return Promise.all([cfgP, indep('eth_call', [{ to: exch, data: data }, 'latest']).then(function (x) { return x.res; }, function () { return null; })]).then(function (two) {
      var c = two[0], ret = two[1];
      if (!c || !c.markets || !ret || ret.length < 66) return null;
      var hl = Number(BigInt('0x' + ret.slice(2, 66)));
      var m = c.markets.filter(function (k) { return Number(k.hlAssetIndex) === hl; })[0];
      return m ? m.symbol : null;
    }, function () { return null; });
  }
  function capital(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* each node named: registered and active on chain (signer set, stake above zero), read from a public node */
  function checkOps(ids) {
    return Promise.all(ids.map(function (id) {
      var data = reg().encodeFunctionData('getOperator', [E().id(id)]);
      return indep('eth_call', [{ to: REGISTRY, data: data }, 'latest']).then(function (x) {
        var o = reg().decodeFunctionResult('getOperator', x.res)[0];
        var signer = String(o.signer).toLowerCase(), live = signer !== '0x0000000000000000000000000000000000000000' && o.stake > 0n;
        var st = Number(E().formatUnits(o.stake, 18));
        return { id: id, ok: live, signer: signer, stakeRaw: String(o.stake), stake: st.toLocaleString('en-US', { maximumFractionDigits: 0 }), src: x.src.name.replace(/’s own public node$/, '’s node'), why: live ? '' : 'no signer or no stake' };
      }, function (e) { return { id: id, ok: false, why: 'could not read the registry: ' + e.message }; });
    }));
  }

  /* a small "Verify" key; opts as open() */
  function key(tx, opts, cls) {
    var b = h('button', 'cv-key' + (cls ? ' ' + cls : ''), 'Verify');
    b.type = 'button';
    b.title = 'Check this fill yourself: its record signed by Blockfront, compared with a second node';
    b.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); open(tx, opts); });
    return b;
  }

  window.ConfettiVerify = { isFill: isFill, key: key, open: open, close: close, check: check, render: render };
})();
