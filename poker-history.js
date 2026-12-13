(function () {
  'use strict';
  if (window.top !== window.self) return;
  var PK = window.ConfettiPokerPage, P = window.ConfettiPoker, HX = window.ConfettiPokerHands;
  if (!PK || !P || !HX || !document.getElementById('pkHist')) return;
  var $ = PK.$, h = PK.h, add = PK.add, btn = PK.btn, txt = PK.txt, big = PK.big, short = PK.short, WALLET = PK.WALLET, STORE = PK.STORE;
  var FIRST = 30, PAGE = 20, STEPS = 8;
  var E = P.chain.events.HandSettled, OPENED = P.abi.topic('TableOpened(uint256,bytes32,uint16,uint64)');
  var hex = function (n) { return '0x' + Number(n).toString(16); };
  var S = {
    cfg: null, poker: null, level: null, table: 0, rpc: null, logs: null, chunk: 1000,
    sb: null, bb: null, pub: null,
    me: '', meFrom: '', view: '',
    items: [], keys: {}, shown: PAGE,
    hist: [], walk: null, busy: false, err: '', ready: false, serverOk: null, open: null
  };
  var el = {}, NAMES = null;

  function nameOf(a) { var n = NAMES && a ? NAMES.peek(a) : ''; return n || short(a); }
  function tname(t) { return PK.tableName(S.level, t); }
  function localOf(table, handId) { return S.hist.filter(function (r) { return Number(r.table) === Number(table) && Number(r.handId) === Number(handId); })[0] || null; }
  function loadHist() {
    try { S.hist = JSON.parse(sessionStorage.getItem('confetti.poker.hands.' + S.poker.chainId + '.' + S.level.contract) || '[]') || []; } catch (e) { S.hist = []; }
    if (!Array.isArray(S.hist)) S.hist = [];
  }

  function keep(it) {
    if (S.keys[it.key]) return;
    S.keys[it.key] = it; S.items.push(it);
  }
  function sortItems() { S.items.sort(function (a, b) { return (b.Pb.at || 0) - (a.Pb.at || 0) || b.Pb.handId - a.Pb.handId || b.Pb.table - a.Pb.table; }); }
  function fromServer(r) {
    var Pb = HX.fromServer(r); if (!Pb || Pb.button < 0) return;
    if (S.pub) S.pub[Pb.table] = 1;
    keep({ key: Pb.table + ':' + Pb.handId, Pb: Pb, src: 'server' });
  }
  function fromLog(l) {
    var ev; try { ev = E.parse(l); } catch (e) { return; }
    var at = l.blockTimestamp ? parseInt(l.blockTimestamp, 16) * 1000 : 0, Pb = HX.fromChain(ev, null, at, l.transactionHash);
    if (Pb.button < 0) return;
    keep({ key: Pb.table + ':' + Pb.handId, Pb: Pb, ev: ev, src: 'chain', block: parseInt(l.blockNumber, 16) });
  }
  function isMine(it) {
    if (S.me && it.Pb.seats.some(function (s) { return s.player === S.me; })) return true;
    var L = localOf(it.Pb.table, it.Pb.handId);
    return !!(L && L.delta != null);
  }
  function visible() {
    return S.items.filter(function (it) { return S.view === 'mine' ? isMine(it) : !S.pub || S.pub[it.Pb.table] || isMine(it); });
  }

  function latest() { return S.logs.rpc('eth_blockNumber', []).then(function (b) { return parseInt(b, 16); }); }
  function startBlock() {
    var oldest = S.items.filter(function (it) { return it.src === 'server' && it.Pb.tx; }).sort(function (a, b) { return a.Pb.at - b.Pb.at; })[0];
    if (!oldest) return latest();
    return S.rpc.rpc('eth_getTransactionReceipt', [oldest.Pb.tx]).then(function (rc) { return rc && rc.blockNumber ? parseInt(rc.blockNumber, 16) : latest(); }, latest);
  }
  function walkStep() {
    var w = S.walk;
    return (w.next != null ? Promise.resolve(w.next) : startBlock().then(function (b) { w.next = b; return b; })).then(function (to) {
      if (to < 0) { w.done = true; return null; }
      var from = Math.max(0, to - S.chunk + 1);
      return S.logs.rpc('eth_getLogs', [{ address: S.level.contract, fromBlock: hex(from), toBlock: hex(to), topics: [[E.topic, OPENED]] }]).then(function (logs) {
        w.fails = 0;
        (logs || []).forEach(function (l) {
          var t0 = l.topics && l.topics[0];
          if (t0 === OPENED) { if (BigInt(l.topics[1]) === 1n) w.first = true; }
          else if (t0 === E.topic) fromLog(l);
        });
        w.next = from - 1; w.low = from;
        if (w.first || from === 0) w.done = true;
        return times();
      }, function (e) {
        w.fails = (w.fails || 0) + 1;
        if (S.chunk > 250) { S.chunk = Math.max(250, Math.floor(S.chunk / 2)); return null; }
        if (S.logs !== S.rpc) { S.logs = S.rpc; S.chunk = 1000; return null; }
        if (w.fails > 2) throw e;
        return null;
      });
    });
  }
  function times() {
    var need = S.items.filter(function (it) { return !it.Pb.at && it.block; });
    return need.reduce(function (p, it) {
      return p.then(function () {
        if (it.Pb.at) return null;
        return S.logs.rpc('eth_getBlockByNumber', [hex(it.block), false]).then(function (b) {
          var t = b ? parseInt(b.timestamp, 16) * 1000 : 0;
          need.forEach(function (x) { if (x.block === it.block) x.Pb.at = t; });
        }, function () { });
      });
    }, Promise.resolve());
  }
  function fill(steps) {
    if (visible().length >= S.shown || !S.walk || S.walk.done || steps <= 0) return Promise.resolve();
    return walkStep().then(function () { sortItems(); paintList(); return fill(steps - 1); });
  }
  function more() {
    if (S.busy) return;
    S.shown = Math.min(S.shown, visible().length) + PAGE; S.err = ''; S.lowAt = 0;
    if (visible().length >= S.shown || !S.walk || S.walk.done) { paint(); return; }
    S.busy = true; paint();
    fill(STEPS).then(function () {
      S.busy = false;
      if (S.walk && !S.walk.done && visible().length < S.shown && S.walk.low != null) {
        return S.logs.rpc('eth_getBlockByNumber', [hex(S.walk.low), false]).then(function (b) { S.lowAt = b ? parseInt(b.timestamp, 16) * 1000 : 0; }, function () {});
      }
      return null;
    }).then(paint, function () { S.busy = false; S.err = 'The chain did not answer just now.'; paint(); });
  }

  function setView(v) {
    if (S.view === v) return;
    S.view = v; S.shown = PAGE;
    try { var u = new URL(location.href); u.searchParams.set('v', v); history.replaceState(history.state, '', u.pathname.replace(/^.*\//, '') + u.search); } catch (e) { }
    paint();
    if (S.ready && visible().length < S.shown && S.walk && !S.walk.done && !S.busy) { S.busy = true; paint(); fill(STEPS).then(function () { S.busy = false; paint(); }, function () { S.busy = false; S.err = 'The chain did not answer just now.'; paint(); }); }
  }
  function paintTop() {
    var st = S.sb != null ? PK.stakes(S.sb, S.bb) : '';
    txt(el.lede, 'Every hand played at ' + (st || 'this stake') + ', newest first.');
    document.title = 'Hand history' + (st ? ', ' + st : '') + ' - confetti_';
    el.mine.setAttribute('aria-pressed', S.view === 'mine' ? 'true' : 'false');
    el.all.setAttribute('aria-pressed', S.view === 'all' ? 'true' : 'false');
    el.who.textContent = '';
    if (S.view === 'mine' && S.me) add(el.who, [S.meFrom === 'wallet' ? 'Your wallet ' : 'The wallet last played here ', h('b', null, NAMES && NAMES.peek(S.me) ? NAMES.peek(S.me) + ' · ' + short(S.me) : S.me.slice(0, 6) + '…' + S.me.slice(-4))]);
  }
  function note(title, words, key) { return h('div', 'pk-note', [h('b', null, title), words, key || null]); }
  function paintList() {
    var box = el.list, list = visible(), rows = list.slice(0, S.shown);
    box.textContent = '';
    if (!S.ready) { add(box, note('Looking for hands…', 'At the game server first, then on chain.')); return; }
    if (S.view === 'mine' && !S.me) {
      add(box, note('Sign in to see your hands', 'Your hands are the ones your wallet played at this stake.', btn('pk-key pk-dark', 'Sign in', signIn)));
      return;
    }
    if (!rows.length) {
      if (S.busy) add(box, note('Looking further back…', 'Reading the chain, a stretch at a time.'));
      else if (S.err && !S.items.length) add(box, note('These hands cannot be read just now', 'The game server and the chain did not answer. Try again in a moment.'));
      else if (S.view === 'mine') add(box, note('None of your hands yet', S.walk && S.walk.done ? 'This wallet has not played a hand at this stake.' : 'No hand of this wallet’s ' + (S.lowAt ? 'since ' + HX.when(S.lowAt) : 'in the newest hands here') + '. Load more looks further back.'));
      else add(box, note('No hands yet', S.walk && S.walk.done ? 'No hand has been played at this stake yet.' : 'None in the newest hands here. Load more looks further back.'));
      return;
    }
    var day = null, want = [];
    rows.forEach(function (it) {
      var d = it.Pb.at ? HX.dayWord(it.Pb.at) : 'Earlier';
      if (d !== day) { day = d; add(box, h('h2', 'pk-label pk-hday', d)); }
      var L = localOf(it.Pb.table, it.Pb.handId), r = HX.rowOf(it.Pb, { me: S.me, local: L, nameOf: nameOf, tname: tname });
      it.Pb.seats.forEach(function (s) { want.push(s.player); });
      add(box, HX.row(r, function () { openItem(it); }));
    });
    if (NAMES) NAMES.want(want);
  }
  function paintMore() {
    var box = el.more, list = visible();
    box.textContent = '';
    if (!S.ready || (S.view === 'mine' && !S.me)) return;
    var all = S.walk && S.walk.done && list.length <= S.shown;
    if (S.err) add(box, [h('p', null, S.err), btn('pk-key', 'Try again', more)]);
    else if (all) { if (list.length) add(box, h('p', null, S.view === 'mine' ? 'That is every hand of yours at this stake.' : 'That is every hand played at this stake.')); }
    else {
      var k = btn('pk-key' + (S.busy ? ' is-busy' : ''), S.busy ? 'Looking further back…' : 'Load more', more); k.disabled = S.busy;
      if (S.lowAt && list.length) add(box, h('p', null, 'Read back to ' + HX.when(S.lowAt) + '.'));
      add(box, k);
    }
  }
  function paint() { paintTop(); paintList(); paintMore(); if (S.redraw) S.redraw(); }

  function openItem(it) {
    var sh = S.sh || (S.sh = PK.sheet('hand')), Pb = it.Pb, L = localOf(Pb.table, Pb.handId), mark = {};
    S.open = mark; S.redraw = null;
    sh.set('Hand ' + Pb.handId);
    sh.onClose = function () { if (S.open === mark) { S.open = null; S.redraw = null; } };
    var wait = h('p', 'pk-empty', 'Reading the hand…');
    add(sh.body, wait);
    sh.open();
    (function show() {
      var ready = it.src === 'server' && Pb.actions ? Promise.resolve(HX.withLocal(Pb, L))
        : HX.load({ http: S.level.http, rpc: S.rpc, contract: S.level.contract }, { table: Pb.table, handId: Pb.handId, tx: Pb.tx, ev: it.ev, at: Pb.at, local: L });
      ready.then(function (full) {
        if (S.open !== mark) return;
        var V = HX.read(full, { sb: S.sb, bb: S.bb, me: S.me, local: L });
        var draw = function () {
          if (S.open !== mark) return;
          var top = sh.body.scrollTop;
          sh.body.textContent = ''; sh.foot.textContent = '';
          HX.details({ sh: sh, V: V, nameOf: nameOf, tname: tname, explorer: S.poker.explorer,
            onVerify: L && window.ConfettiPokerDeck && window.ConfettiPokerDeck.verify ? function () { sh.close(); setTimeout(function () { window.ConfettiPokerDeck.verify(L, S.level, S.poker); }, 180); } : null });
          sh.body.scrollTop = top;
        };
        if (NAMES) NAMES.want(V.seats.map(function (x) { return x.player; }));
        S.redraw = draw; draw();
      }).catch(function () {
        if (S.open !== mark) return;
        if (!wait.parentNode) { sh.body.textContent = ''; add(sh.body, wait); }
        txt(wait, 'This hand could not be read just now: the game server and the chain did not answer.');
        sh.foot.textContent = '';
        add(sh.foot, btn('sm-btn', 'Try again', function () { txt(wait, 'Reading the hand…'); sh.foot.textContent = ''; show(); }));
      });
    })();
  }

  function setMe(who) {
    var last = STORE.last(S.poker, S.level), a = who && who.account ? who.account : last || '';
    S.me = String(a || '').toLowerCase(); S.meFrom = who && who.account ? 'wallet' : a ? 'last' : '';
    if (!S.view) S.view = S.me ? 'mine' : 'all';
    if (S.me && NAMES) NAMES.want([S.me]);
  }
  function signIn() {
    WALLET.connect({ note: 'Pick the wallet you play from. It is the one you use on the rest of confetti.' }).then(function (who) { if (who) { setMe(who); paint(); } }, function () { });
  }

  function backTo() {
    var href = S.table ? 'poker-table.html?s=' + encodeURIComponent(S.level.id) + '&t=' + S.table : 'poker.html';
    el.back.href = href;
    el.back.textContent = '';
    add(el.back, [h('span', 'pk-arr', '←'), S.table ? ' Table' : ' Lobby']);
    el.back.setAttribute('aria-label', S.table ? 'Back to the table, ' + tname(S.table) : 'Back to the poker lobby');
    el.lobby.hidden = !S.table;
    el.back.addEventListener('click', function (ev) {
      if (!S.table) return;
      var op = null;
      try { op = window.opener && !window.opener.closed && window.opener.location.origin === location.origin && /poker-table\.html$/.test(window.opener.location.pathname) ? window.opener : null; } catch (e) { op = null; }
      if (op) {
        ev.preventDefault();
        try { op.focus(); } catch (e) { }
        window.close();
        setTimeout(function () { location.href = href; }, 400);
        return;
      }
      var ref = ''; try { ref = new URL(document.referrer); } catch (e) { ref = null; }
      if (ref && ref.origin === location.origin && /poker-table\.html$/.test(ref.pathname) && history.length > 1) { ev.preventDefault(); history.back(); }
    });
  }

  function boot(got) {
    S.cfg = got.cfg; S.poker = got.poker;
    if (!S.poker.open) { location.replace('poker.html'); return; }
    var q = new URLSearchParams(location.search);
    S.level = S.poker.levels.filter(function (l) { return l.id === q.get('s'); })[0] || S.poker.levels[0];
    S.table = Number(q.get('t')) > 0 ? Number(q.get('t')) : 0;
    S.view = q.get('v') === 'all' || q.get('v') === 'mine' ? q.get('v') : '';
    S.rpc = P.rpcCaller(S.poker.rpc);
    var logUrl = '';
    try { logUrl = S.cfg && S.cfg.logRpcUrl && /^https?:$/.test(new URL(S.cfg.logRpcUrl).protocol) ? String(S.cfg.logRpcUrl) : ''; } catch (e) { logUrl = ''; }
    S.logs = logUrl ? P.rpcCaller(logUrl) : S.rpc;
    S.chunk = logUrl ? Math.max(1000, Math.min(20000, Number(S.cfg.logChunkBlocks) || 20000)) : 1000;
    loadHist();
    document.body.classList.add(PK.deck() === 'four' ? 'pk-deck4' : 'pk-deck2');
    if (window.ConfettiNames && S.poker.names) { NAMES = window.ConfettiNames.create({ url: S.poker.names, chainId: S.poker.chainId }); NAMES.onChange(paint); }
    backTo();
    el.mine.addEventListener('click', function () { setView('mine'); });
    el.all.addEventListener('click', function () { setView('all'); });
    paint();
    var who0 = Promise.race([WALLET.restore().then(null, function () { return null; }), new Promise(function (r) { setTimeout(function () { r(null); }, 2000); })]);
    WALLET.onChange(function (who) { if (who) { setMe(who); paint(); } });
    var lobby = PK.getJson(S.level.http + '/lobby').then(function (l) {
      S.sb = big(l.smallBlind); S.bb = big(l.bigBlind); S.pub = {};
      (l.tables || []).forEach(function (t) { S.pub[Number(t.table)] = 1; });
    }, function () { return null; });
    var hands = PK.getJson(S.level.http + '/hands?limit=' + FIRST, 15000).then(function (r) { S.serverOk = true; return r; }, function () { S.serverOk = false; return null; });
    Promise.all([lobby, hands, who0]).then(function (got2) {
      var r = got2[1];
      setMe(got2[2]);
      if (r && Array.isArray(r.hands)) r.hands.forEach(fromServer);
      sortItems();
      if (S.sb == null) return P.chain.reader(S.rpc.ethCall, S.level.contract).status().then(function (st) { S.sb = big(st.smallBlind); S.bb = big(st.bigBlind); });
      return null;
    }).then(function () {
      S.ready = true; S.walk = { next: null, done: false };
      paint();
      if (visible().length >= S.shown) return null;
      S.busy = true; paint();
      return fill(STEPS);
    }).then(function () { S.busy = false; paint(); }, function () { S.ready = true; S.busy = false; S.err = S.items.length ? 'The chain did not answer just now.' : 'The game server and the chain did not answer just now.'; paint(); });
  }
  function start() {
    ['list:pkList', 'more:pkMore', 'lede:pkLede', 'who:pkWho', 'mine:pkMine', 'all:pkAll', 'back:pkBack', 'lobby:pkToLobby'].forEach(function (p) { var kv = p.split(':'); el[kv[0]] = $(kv[1]); });
    PK.loadConfig().then(boot);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
