/* confetti_ — poker.js
   The poker lobby (poker.html), and the few things the lobby and the table page (poker-table.js) both need
   (window.ConfettiPokerPage): the page's settings, money as words, the wallet, the sheet, what a browser keeps.

   Where the numbers come from:
   - config.json's `poker` block names the stake levels: for each one the game server's address and its table contract.
     Poker shows only while `poker.open` is true;
   - each level's server says which tables it has and how many sit at each (GET /lobby), and its blinds and buy-in;
   - the wallet's USDC is read from the chain (the page's own RPC, never the game server).
   - config.json's `poker.tournaments` names the tournament rooms (a server in its tournament mode and its PokerTourney
     contract each): the Tournaments block over the cash tables, one card a level, from each room's GET /lobby.
   The lobby never sends anything: its keys are links to the table page. "Play $1 / $2" asks for a seat at an active
   table that has one open (the server names the table and the seat when you sit; the lobby does not know which);
   the list under it is every table, to watch, or to sit at when the level lets a table be chosen by hand.

   What a browser keeps (STORE): the playing session's key and the sitting's secrets live in sessionStorage, which
   belongs to ONE TAB and is gone when it closes; no other page of the site can read it from its own tab. A wallet
   that comes back in a new tab or another browser finds its seat by the chain and takes its chips back with the
   wallet's own signature (the table page says so). */
(function () {
  'use strict';
  if (window.top !== window.self) return;      /* never inside another site's frame (poker-guard.js keeps the page blank) */

  var GW = window.ConfettiGameWallet || null;
  var OFFICIAL_RPC = 'https://rpc.hyperliquid.xyz/evm';

  /* ---- small things ---- */
  function $(id) { return document.getElementById(id); }
  function add(n, kids) {
    (Array.isArray(kids) ? kids : [kids]).forEach(function (k) { if (k == null || k === false) return; n.appendChild(typeof k === 'object' ? k : document.createTextNode(String(k))); });
    return n;
  }
  function h(tag, cls, kids) { var n = document.createElement(tag); if (cls) n.className = cls; if (kids != null) add(n, kids); return n; }
  function btn(cls, kids, fn) { var b = h('button', cls, kids); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
  function link(cls, kids, href) { var a = h('a', cls, kids); a.href = href; return a; }
  function txt(n, s) { if (n && n.textContent !== s) n.textContent = s; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
  function isAddr(a) { return /^0x[0-9a-fA-F]{40}$/.test(String(a || '')); }
  function short(a) { a = String(a || ''); return a.slice(0, 4) + '…' + a.slice(-2); }
  function big(v) { try { return BigInt(v); } catch (e) { return 0n; } }

  /* six-decimal USDC as dollars and cents, cut (never rounded up). usd: $1,234.50; usdTrim: $8, $0.50, $1,000 */
  function usd(units) {
    units = big(units);
    var neg = units < 0n; if (neg) units = -units;
    var cents = units / 10000n, whole = (cents / 100n).toString(), c = (cents % 100n).toString();
    return (neg ? '−' : '') + '$' + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + (c.length < 2 ? '0' + c : c);
  }
  function usdTrim(units) { var s = usd(units); return s.slice(-3) === '.00' ? s.slice(0, -3) : s; }
  function stakes(sb, bb) { return usdTrim(sb) + ' / ' + usdTrim(bb); }
  function levelWord(bb) { bb = big(bb); return bb <= 1000000n ? 'Micro' : bb <= 2000000n ? 'Low' : bb <= 10000000n ? 'Mid' : 'High'; }
  function tableName(level, n) { return 'Table ' + Number(n); }
  /* a place as a word (1st, 2nd, 3rd, 4th, 11th, 22nd), and the prizes of a tournament by place: "1st $19.50 · 2nd $10.50" */
  function ordinal(n) { n = Number(n) || 0; var t = n % 100, u = n % 10; return n + (t >= 11 && t <= 13 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th'); }
  function prizeWords(prizes) { return (prizes || []).map(function (p, i) { return big(p) > 0n ? ordinal(i + 1) + ' ' + usdTrim(p) : ''; }).filter(Boolean).join(' · '); }
  function prizeNodes(prizes) {
    var out = [];
    (prizes || []).forEach(function (p, i) { if (big(p) <= 0n) return; out.push((out.length ? ' · ' : '') + ordinal(i + 1) + ' '); out.push(h('b', null, usdTrim(p))); });
    return out;
  }

  /* ---- settings: config.json and its poker block ---- */
  function origin(u) { try { var x = new URL(u); return /^https?:$/.test(x.protocol) ? x : null; } catch (e) { return null; } }
  function readPoker(cfg) {
    var p = cfg && cfg.poker, out = { open: false, levels: [], tourneys: [], rpc: '', explorer: '', chainId: 0, house: [] };
    if (!p || typeof p !== 'object') return out;
    out.open = p.open === true;
    out.chainId = Number(cfg.chainId) || 0;
    out.explorer = String(cfg.explorerUrl || '').replace(/\/$/, '');
    /* the dealers confetti itself runs (their signer addresses): where a table's dealers are all of them, the page says so */
    out.house = (Array.isArray(p.houseDealers) ? p.houseDealers : []).filter(isAddr).map(function (a) { return String(a).toLowerCase(); });
    out.rpc = origin(p.rpcUrl) ? String(p.rpcUrl) : origin(cfg.rpcUrl) ? String(cfg.rpcUrl) : OFFICIAL_RPC;
    /* more endpoints of the same chain, asked when the first one is slow or refuses (rpcMulti below) */
    out.rpcBackups = (Array.isArray(p.rpcBackups) ? p.rpcBackups : []).filter(function (u) { return !!origin(u); }).map(String)
      .filter(function (u, i, all) { return u !== out.rpc && all.indexOf(u) === i; });
    (Array.isArray(p.levels) ? p.levels : []).forEach(function (l) {
      var u = l && origin(l.server);
      if (!u || !isAddr(l.contract) || /^0x0{40}$/.test(l.contract)) return;
      var http = String(l.server).replace(/\/+$/, '');
      out.levels.push({ i: out.levels.length, id: String(l.id || out.levels.length + 1), name: l.name ? String(l.name) : '', http: http, ws: http.replace(/^http/, 'ws'), contract: String(l.contract).toLowerCase(),
        operator: isAddr(l.operator) ? String(l.operator).toLowerCase() : '', closing: l.closing === true });      /* (optional: the operator's address, pinned too when the settings name it) */
    });
    /* TOURNAMENT ROOMS ("tournaments": [{ id, server, contract, operator }]): each a game server in its tournament mode
       and its PokerTourney contract. Their own list, so a page that knows only cash rooms never takes one for a cash room */
    (Array.isArray(p.tournaments) ? p.tournaments : []).forEach(function (l) {
      var u = l && origin(l.server);
      if (!u || !isAddr(l.contract) || /^0x0{40}$/.test(l.contract)) return;
      var http = String(l.server).replace(/\/+$/, '');
      out.tourneys.push({ i: out.tourneys.length, id: String(l.id || 't' + (out.tourneys.length + 1)), name: '', http: http, ws: http.replace(/^http/, 'ws'), contract: String(l.contract).toLowerCase(),
        operator: isAddr(l.operator) ? String(l.operator).toLowerCase() : '', closing: false, tourney: true });
    });
    if (!out.levels.length && !out.tourneys.length) out.open = false;
    out.private = p.private !== false;                /* "private": false in config.json = no private games on the pages */
    out.autocash = p.autocash !== false;              /* "autocash": false = no auto cash-out on the pages */
    out.chat = p.chat !== false;                     /* "chat": false = no chat anywhere */
    /* confetti names: ONE service for every room and page (the first room's server unless config.json names another) */
    out.names = origin(p.names) ? String(p.names).replace(/\/+$/, '') : out.levels.length ? out.levels[0].http : out.tourneys.length ? out.tourneys[0].http : '';
    return out;
  }
  function loadConfig() {
    return fetch('config.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('config'); return r.json(); }).then(function (cfg) {
      if (GW) GW.init(cfg);
      return { cfg: cfg, poker: readPoker(cfg) };
    }, function () { return { cfg: null, poker: readPoker(null) }; });
  }
  function getJson(url, ms) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null, timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 8000) : null;
    return fetch(url, ctrl ? { signal: ctrl.signal, cache: 'no-store' } : { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .finally(function () { if (timer) clearTimeout(timer); });
  }
  /* one eth_call word (a balance), from the page's own RPC: a URL (8 s at most), or a reader of rpcMulti (its time limit
     and backups) */
  function callWord(url, to, data) {
    if (url && typeof url === 'object' && typeof url.ethCall === 'function') {
      return url.ethCall(to, data).then(function (r) { if (!/^0x[0-9a-fA-F]{64}$/.test(String(r || ''))) throw new Error('rpc answer'); return BigInt(r); });
    }
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null, timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 8000) : null;
    return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: to, data: data }, 'latest'] }), signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('rpc ' + r.status); return r.json(); }).then(function (j) {
        if (!j || j.error || !/^0x[0-9a-fA-F]{64}$/.test(String(j.result || ''))) throw new Error('rpc answer');
        return BigInt(j.result);
      })
      .finally(function () { if (timer) clearTimeout(timer); });
  }
  /* the settings' chain reader (rpcMulti over rpc + rpcBackups), one a page */
  function readerOf(poker) {
    if (!poker) return null;
    if (!poker.reader) poker.reader = rpcMulti([poker.rpc].concat(poker.rpcBackups || []));
    return poker.reader;
  }
  function usdcOf(rpc, usdc, account) { return callWord(rpc, usdc, '0x70a08231' + '000000000000000000000000' + String(account).slice(2).toLowerCase()); }

  /* ---- the chain, read with a time limit and backups ----
     (a seat's page has 15 s to sign its deal-in and checks the hand on chain first, so one stalled public endpoint
     with no time limit costs a player hands.)
     Same calls as ConfettiPoker.rpcCaller. Each read goes to the endpoint that answered last; when it has not answered
     in hedgeMs the next one is asked too, and the first good answer wins. An endpoint that refuses (an HTTP error, a
     rate limit) passes the read on at once. An error that is the chain's own answer (a revert) is returned as it is. */
  function rpcMulti(urls, o) {
    o = o || {};
    var list = (urls || []).filter(function (u, i, all) { return !!origin(u) && all.indexOf(u) === i; }).map(String);
    var best = 0, id = 1, hedgeMs = o.hedgeMs || 1500, hardMs = o.timeoutMs || 8000;
    var stats = { lastOkAt: 0, lastFailAt: 0, fails: 0, switches: 0, urls: list };
    var BUSY = /rate|limit|too many|busy|timed? ?out|unavailable|overload|capacity|try again|header not found|unknown block/i;
    function one(url, body, ms) {
      var ctrl = typeof AbortController === 'function' ? new AbortController() : null, timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms) : null;
      return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: body, cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
        .then(function (r) { if (!r.ok) throw Object.assign(new Error('rpc http ' + r.status), { busy: true }); return r.json(); })
        .then(function (j) {
          if (j && j.error) {
            var msg = String(j.error.message || 'rpc error'), code = Number(j.error.code);
            if (!/revert/i.test(msg) && (code === 429 || code === -32005 || code === -32603 || BUSY.test(msg))) throw Object.assign(new Error(msg), { data: j.error.data, busy: true });
            throw Object.assign(new Error(msg), { data: j.error.data, chain: true });
          }
          if (!j || typeof j !== 'object' || !('result' in j)) throw Object.assign(new Error('rpc answer'), { busy: true });
          return j.result;
        })
        .finally(function () { if (timer) clearTimeout(timer); });
    }
    function rpc(method, params, ms) {
      if (!list.length) return Promise.reject(new Error('no rpc'));
      var body = JSON.stringify({ jsonrpc: '2.0', id: id++, method: method, params: params || [] }), n = list.length, from = best;
      return new Promise(function (resolve, reject) {
        var done = false, started = 0, failed = 0, inFlight = 0, hedge = null, lastErr = null;
        function finish(ok, v) { if (done) return; done = true; clearTimeout(hedge); (ok ? resolve : reject)(v); }
        function next() {
          if (done || started >= n) return;
          var k = (from + started) % n; started++; inFlight++;
          clearTimeout(hedge);
          if (started < n) hedge = setTimeout(next, hedgeMs);
          one(list[k], body, ms || hardMs).then(function (v) {
            inFlight--;
            if (k !== best) { best = k; stats.switches++; }
            stats.lastOkAt = Date.now(); finish(true, v);
          }, function (e) {
            inFlight--;
            if (e && e.chain) { finish(false, e); return; }
            failed++; lastErr = e;
            if (failed >= n) { stats.fails++; stats.lastFailAt = Date.now(); finish(false, lastErr); return; }
            if (!inFlight) next();                        /* nothing else is on its way: ask the next endpoint now */
          });
        }
        next();
      });
    }
    return {
      rpc: rpc, stats: stats,
      chainTime: function () { return rpc('eth_getBlockByNumber', ['latest', false]).then(function (b) { return parseInt(b.timestamp, 16); }); },
      ethCall: function (to, data) { return rpc('eth_call', [{ to: to, data: data }, 'latest']); },
      ethLogs: function (f) { return rpc('eth_getLogs', [{ address: f.address, topics: f.topics, fromBlock: '0x' + Number(f.fromBlock || 0).toString(16), toBlock: 'latest' }], 20000); }
    };
  }

  /* ---- the wallet: the one the visitor uses on the rest of the site (gamewallet.js finds, connects and remembers it) ---- */
  var WALLET = (function () {
    var eth = null, who = null, changed = [], subscribed = [];
    function tell() { changed.slice().forEach(function (f) { try { f(who); } catch (e) { /* a listener's own trouble */ } }); }
    function watch(p) {
      if (subscribed.indexOf(p) >= 0 || typeof p.on !== 'function') return;
      subscribed.push(p);
      p.on('accountsChanged', function (accounts) {
        if (p !== eth) return;
        if (!accounts || !accounts.length || !isAddr(accounts[0])) { eth = null; who = null; } else who = { account: accounts[0].toLowerCase(), name: GW.nameOf(p), eth: p };
        tell();
      });
    }
    function take(r) {
      if (!r || !isAddr(r.account)) return null;
      eth = r.eth; watch(eth);
      who = { account: r.account.toLowerCase(), name: r.name || 'your wallet', eth: r.eth, say: r.say || '' };
      tell();
      return who;
    }
    return {
      ok: function () { return !!GW; },
      who: function () { return who; },
      restore: function () { return GW ? GW.restore().then(take, function () { return null; }) : Promise.resolve(null); },
      connect: function (o) {
        o = o || {};
        if (!GW) return Promise.reject(Object.assign(new Error('The wallet part of this page did not load. Reload the page.'), { plain: true }));
        return GW.connect({ always: !!o.always, note: o.note || 'Pick the wallet to play from. It is the one you use on the rest of confetti.', onStep: o.onStep }).then(take);
      },
      /* the wallet on the right network (typed messages are signed for one chain) */
      toChain: function () { return who && GW ? GW.toChain(who.eth) : Promise.resolve(); },
      signTyped: function (typed) {
        if (!who) return Promise.reject(new Error('no wallet'));
        return who.eth.request({ method: 'eth_signTypedData_v4', params: [who.account, JSON.stringify(typed)] });
      },
      /* a transaction of the player's own (leaving or answering with no table to carry it): the wallet pays its gas */
      send: function (to, data) {
        if (!who) return Promise.reject(new Error('no wallet'));
        return who.eth.request({ method: 'eth_sendTransaction', params: [{ from: who.account, to: to, data: data }] });
      },
      rejected: function (e) { return GW ? GW.rejected(e) : false; },
      forget: function () { eth = null; who = null; tell(); },
      onChange: function (fn) { changed.push(fn); }
    };
  })();

  /* ---- what this TAB keeps for a wallet at one stake level: the playing session's key and the sitting's secrets.
     sessionStorage: one tab's, gone when it closes, and it comes back after a reload of the same tab. (What a browser
     still holds in localStorage, which every page of the site can read, is moved here once and taken away.) ---- */
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { /* storage blocked: the key lives as long as the page */ } }
  function storeKey(poker, level, account) { return 'confetti.poker.' + poker.chainId + '.' + level.contract + '.' + String(account).toLowerCase(); }
  var STORE = {
    get: function (poker, level, account) {
      var k = storeKey(poker, level, account), old = lsGet(k);
      /* a seat's key outlives the tab WHILE THE SEAT IS HELD (kept by set below): a phone that drops the tab in the background
         (the home button) comes back with an empty sessionStorage, and without its key the seat could only be cashed out
         through another page. With no seat the key is the tab's alone. */
      if (old != null && ssGet(k) == null) ssSet(k, old);
      try { return JSON.parse(ssGet(k) || 'null'); } catch (e) { return null; }
    },
    set: function (poker, level, account, v) {
      var k = storeKey(poker, level, account), j = v == null ? null : JSON.stringify(v);
      var seated = !!(v && v.state && v.state.sittings && v.state.sittings.length);
      ssSet(k, j); lsSet(k, seated ? j : null);
    },
    last: function (poker, level, account) {
      var k = 'confetti.poker.last.' + poker.chainId + '.' + level.contract;
      if (account === undefined) { var a = lsGet(k); return isAddr(a) ? a.toLowerCase() : null; }
      lsSet(k, account); return account;
    }
  };

  /* ---- a sheet: gamewallet.js's (the site's own), drawn by poker.css ---- */
  function sheet(name) {
    var sh = GW.sheet(name, 'pk-sheet');
    sh.set = function (title) { txt(sh.title, title); sh.body.textContent = ''; sh.foot.textContent = ''; sh.d.className = 'sm-sheet gw-sheet pk-sheet ' + lookClasses(); return sh; };
    return sh;
  }
  /* the table look and the deck this browser chose (the classes a box wears) */
  function look() { return lsGet('confetti.poker.look') === 'night' ? 'night' : 'coffee'; }
  function deck() { return lsGet('confetti.poker.deck') === 'four' ? 'four' : 'two'; }
  function lookClasses() { return 'pk-' + look() + ' pk-deck' + (deck() === 'four' ? '4' : '2'); }

  /* the site's pages, for the lobby's Menu */
  var PAGES = [['Perps', 'coins, up or down', 'trade.html'], ['Casino', 'the ten games', 'casino.html'], ['Portfolio', 'your trades', 'portfolio.html'], ['$FETTI', '', 'confetti.html'], ['Docs', '', 'docs.html']];

  /* WHO DEALS A TABLE, in plain words (never more than the set says): every dealer one of confetti's own, or a count */
  function dealtBy(dealers, poker) {
    var list = (dealers || []).map(function (d) { return String(d && d.signer || d).toLowerCase(); });
    if (!list.length) return '';
    var house = poker && poker.house || [];
    /* the lobby and the table say the count; who runs them is in the Dealers sheet */
    /* every dealer is an active Blockfront operator: the dealers' book takes no other (its registry check) */
    return 'Dealt by ' + list.length + ' Blockfront operators';
  }
  function houseDealt(dealers, poker) {
    var house = poker && poker.house || [], list = (dealers || []).map(function (d) { return String(d && d.signer || d).toLowerCase(); });
    return list.length > 0 && house.length > 0 && list.every(function (a) { return house.indexOf(a) >= 0; });
  }
  /* "YOUR NAME": one display name per wallet for all of confetti (confetti-names.js), set by the wallet's own signature */
  function openName(names, account, done) {
    var sh = sheet('name').set('Your name'), cur = names.peek(account), input = h('input', 'pk-name-in'), say = h('p', 'pk-sheet-say');
    input.type = 'text'; input.maxLength = 16; input.autocomplete = 'off'; input.spellcheck = false; input.value = cur; input.setAttribute('aria-label', 'Your name');
    input.setAttribute('autocapitalize', 'off'); say.setAttribute('role', 'status');
    add(sh.body, [h('p', 'pk-sub', window.ConfettiNames.RULE), input, h('p', 'pk-sub', 'Your wallet signs it: no transaction, no gas. Others see it in place of ' + short(account) + ', across confetti.')]);
    var sign = function (typed) { return WALLET.toChain().then(function () { return WALLET.signTyped(typed); }); };
    var save = btn('sm-btn is-primary', cur ? 'Change my name' : 'Save my name', function () {
      save.disabled = true; say.classList.remove('is-bad'); txt(say, 'Sign it in your wallet…');
      names.set(account, input.value.trim(), sign).then(function (r) { txt(say, 'Your name is ' + r.name + '.'); save.disabled = false; if (done) done(r); setTimeout(function () { sh.close(); }, 800); },
        function (e) { save.disabled = false; say.classList.add('is-bad'); txt(say, WALLET.rejected(e) ? 'You closed the request. Nothing was signed.' : e && e.code && e.message ? e.message : 'That did not work: try again.'); });
    });
    input.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') save.click(); });
    add(sh.foot, [say, save]);
    sh.open();
    setTimeout(function () { input.focus(); }, 60);
  }
  window.ConfettiPokerPage = {
    openName: openName, PRIVATE_WORDS: "Invite-only table. Only people with your link can sit or watch. Like every hand, its hands are settled on chain, where anyone can look them up.",
    dealtBy: dealtBy, houseDealt: houseDealt,
    $: $, add: add, h: h, btn: btn, link: link, txt: txt, lsGet: lsGet, lsSet: lsSet, isAddr: isAddr, short: short, big: big,
    usd: usd, usdTrim: usdTrim, stakes: stakes, levelWord: levelWord, tableName: tableName, ordinal: ordinal, prizeWords: prizeWords, prizeNodes: prizeNodes,
    loadConfig: loadConfig, getJson: getJson, usdcOf: usdcOf, rpcMulti: rpcMulti, WALLET: WALLET, STORE: STORE, sheet: sheet, look: look, deck: deck, lookClasses: lookClasses
  };

  /* ========================================= the lobby =========================================
     a seat card (the game and the amount punched on it, the seat on offer, a stub that leads to it) over the book:
     tournaments as tickets, cash games as entries of a register. every way in is a plain link to the table page.
     nothing is filled in until every room has answered or four seconds have passed; after that a line is made
     again only where its figures change, and no line changes its place or its size. */
  var S = { poker: null, cfg: null, lv: [], tv: [], who: null, bal: null, balFor: '', busy: '', ready: false, asked: false, t0: 0, epoch: 0 };
  var el = {};
  var HOST = { cash: [], tour: [], game: 'cash', key: '', pick: null, auto: true, epoch: -1 };
  var NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
  function cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  function n3(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function known() { return !!S.who && S.bal != null && S.balFor === S.who.account; }

  function paintWallet() {
    var who = S.who, hold = S.hint && !S.asked;
    el.w.hidden = !who && !hold; el.signIn.hidden = !!who || hold || !S.poker || !S.poker.open;
    el.lede.hidden = !el.w.hidden;
    txt(el.bal, known() ? usd(S.bal) : '$—');
    txt(el.signIn, S.busy || 'Sign in');
    el.signIn.disabled = !!S.busy;
    paintWithdraw();
  }
  /* what this wallet has on tables; Withdraw opens that table's cash out */
  function onTables() {
    var out = [];
    S.lv.forEach(function (l) { (l.seats || []).forEach(function (s) { out.push({ level: l.level, table: s.table, stack: BigInt(s.stack || '0') }); }); });
    return out;
  }
  function paintWithdraw() {
    var k = el.wd;
    if (!k) {
      k = el.wd = btn('pk-key pk-wd', 'Withdraw', function () {
        var seats = onTables();
        if (seats.length) { location.href = at(seats[0].level, '&t=' + seats[0].table + '&cash=1'); return; }
        txt(el.say, 'You have nothing on a table' + (S.bal != null ? ' and your ' + usd(S.bal) + ' is in your wallet.' : '.'));
      });
      k.id = 'pkWd';
      el.w.parentNode.insertBefore(k, el.w.nextSibling);
    }
    k.hidden = el.w.hidden;
    var total = onTables().reduce(function (t, s) { return t + s.stack; }, 0n);
    txt(k, total > 0n ? 'Withdraw ' + usd(total) : 'Withdraw');
  }
  function readBalance() {
    var who = S.who, lv = S.lv.concat(S.tv).filter(function (l) { return l.conf; })[0];
    if (!who || !lv) return;
    usdcOf(readerOf(S.poker), lv.conf.usdc, who.account).then(function (v) {
      if (!S.who || S.who.account !== who.account) return;
      if (S.balFor !== who.account) S.epoch++;
      S.bal = v; S.balFor = who.account; paintWallet(); paint();
    }, function () { S.balFail = true; paint(); });
  }
  function readSeats() {
    var who = S.who;
    if (!who) return;
    S.lv.forEach(function (l) {
      getJson(l.level.http + '/player/' + who.account).then(function (p) {
        if (!S.who || S.who.account !== who.account) return;
        l.mine = (p.seats || []).map(function (s) { return s.table; }); l.seats = (p.seats || []).filter(function (s) { return !s.leaving; });
        l.sat = true; paintWallet(); paint();
      }, function () { l.sat = true; paint(); });
    });
    S.tv.forEach(readRoomSeats);
  }
  function setWho(who) {
    var same = who && S.who && who.account === S.who.account;
    S.who = who;
    if (!same) {
      S.bal = null; S.balFor = ''; S.balFail = false; S.epoch++;
      S.lv.concat(S.tv).forEach(function (x) { x.sat = false; x.mine = []; x.seats = []; });
    }
    lsSet('confetti.poker.in', who ? '1' : null);
    paintWallet();
    if (who) { readBalance(); readSeats(); }
    paint();
  }
  function signIn() {
    if (S.busy) return;
    txt(el.say, ''); S.busy = 'Opening…'; paintWallet();
    WALLET.connect({ onStep: function (step, name) { S.busy = step === 'chain' ? 'Switching network…' : 'Confirm in ' + name + '…'; paintWallet(); } }).then(function (who) {
      S.busy = ''; paintWallet();
      if (who && who.say) txt(el.say, who.say);
    }, function (e) { S.busy = ''; paintWallet(); txt(el.say, e && e.plain ? e.message : 'The wallet did not connect. Try again.'); });
  }

  function openTables(l) { return ((l.lobby && l.lobby.tables) || []).filter(function (t) { return !t.closed; }); }
  function tablesOf(l) {
    var o = l.tord || [], at = function (t) { var i = o.indexOf(t.table); return i < 0 ? 1e3 + t.table : i; };
    return openTables(l).sort(function (a, b) { return at(a) - at(b); });
  }
  function seatsOf(l, t) { return Number(t.seats) || Number(l.conf && l.conf.seats) || 6; }
  function playing(l) { return openTables(l).reduce(function (n, t) { return n + (Number(t.seated) || 0); }, 0); }
  function hasSeat(l) { return !!l.lobby && !l.level.closing && !l.lobby.closed && openTables(l).some(function (t) { return t.free > 0; }); }
  function minOf(l) { return big(l.lobby.minBuyIn); }
  function bring(lob) { return usdTrim(lob.minBuyIn) + ' to ' + usdTrim(lob.maxBuyIn); }
  function covers(l) { return !known() || S.bal >= minOf(l); }
  function top(l) { return openTables(l).reduce(function (m, t) { return t.free > 0 && t.seated > m ? t.seated : m; }, 0); }
  /* the table the server is sure to seat a newcomer at; null when it could be one of several (it picks among the
     tables where somebody sits) */
  function sureTable(l) {
    var free = openTables(l).filter(function (t) { return t.free > 0; }), busy = free.filter(function (t) { return t.seated > 0; });
    return busy.length === 1 ? busy[0] : !busy.length && free.length === 1 ? free[0] : null;
  }
  function levelOf(r, n) { return ((r.lobby && r.lobby.levels) || []).concat((r.lobby && r.lobby.hosted) || []).filter(function (x) { return x.level === n; })[0] || null; }
  function entered(lv) { return lv && lv.queue ? Number(lv.queue.entered) || 0 : 0; }
  function priceWord(lv) { return big(lv.price) > 0n ? usdTrim(lv.price) : 'Free'; }
  function at(room, extra) { return 'poker-table.html?s=' + encodeURIComponent(room.id) + (extra || ''); }
  function tourHref(r, extra) { return at(r.room, extra); }
  function queueSeat(r, level) { return (r.seats || []).filter(function (s) { return s.state === 'queue' && s.level === level; })[0] || null; }
  function clockWord(sec) { var d = new Date(sec * 1000), far = Math.abs(d.getTime() - Date.now()) > 20 * 3600000; return (far ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] + ' ' : '') + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  /* who waits in a queue, by name where a name is known: "Mia, Dre", "Mia and 2 more" */
  function whoIn(lv) {
    var list = (lv.queue && lv.queue.players) || [], n = entered(lv), me = S.who ? S.who.account : '', out = [];
    if (NAMES) NAMES.want(list);
    list.forEach(function (a) { a = String(a).toLowerCase(); var nm = a === me ? 'You' : NAMES ? NAMES.peek(a) : ''; if (nm) out[a === me ? 'unshift' : 'push'](nm); });
    out = out.slice(0, 3);
    return out.join(', ') + (out.length && n > out.length ? ' and ' + (n - out.length) + ' more' : '');
  }
  function facts(lv) { var s = Number(lv.levelSecs); return (Number(lv.seats) || 6) + ' players, ' + n3(lv.startStack) + ' chips each, blinds up every ' + (s % 60 ? s + ' s' : s / 60 + ' min'); }

  /* ---- the choices on the card: at most five figures a game, read from the rooms ---- */
  function fold(list) {
    var keys = [];
    list.forEach(function (x) {
      var k = keys[keys.length - 1];
      if (k && (k.v === x.v || keys.length === 5)) { k.its.push(x.it); if (k.v !== x.v) k.plus = true; }
      else keys.push({ v: x.v, its: [x.it], plus: false });
    });
    keys.forEach(function (k) { k.id = (k.v > 0n ? usdTrim(k.v) : 'Free') + (k.plus ? '+' : ''); });
    return keys;
  }
  function makeKeys() {
    var rooms = S.lv.filter(function (l) { return l.lobby && !l.level.closing && !l.lobby.closed; }), lvs = [];
    HOST.cash = fold(rooms.sort(function (a, b) { return cmp(minOf(a), minOf(b)); }).map(function (l) { return { v: minOf(l), it: l }; }));
    S.tv.forEach(function (r) { ((r.lobby && r.lobby.levels) || []).forEach(function (lv) { lvs.push({ v: big(lv.price), it: { r: r, level: lv.level } }); }); });
    HOST.tour = fold(lvs.sort(function (a, b) { return cmp(a.v, b.v); }));
  }
  function byId(keys, id) { return keys.filter(function (k) { return k.id === id; })[0] || null; }
  function inKey(k, x) { return k.its.some(function (y) { return y === x || (y.r && y.r === x.r && y.level === x.level); }); }
  function keyFor(keys, x) { return (keys.filter(function (k) { return x && inKey(k, x); })[0] || keys[0] || {}).id || ''; }
  /* among these rooms: the fullest table with a seat, the smaller game on a tie; with nobody anywhere, the smallest */
  function bestRoom(rooms) { return rooms.slice().sort(function (a, b) { return top(b) - top(a) || cmp(minOf(a), minOf(b)); })[0] || null; }
  function bestLevel(list) { return list.slice().sort(function (a, b) { return entered(levelOf(b.r, b.level)) - entered(levelOf(a.r, a.level)) || cmp(priceOf(a), priceOf(b)); })[0] || null; }
  function nearest(list, v, val) {
    var d = function (x) { var y = val(x) - v; return y < 0n ? -y : y; };
    return list.slice().sort(function (a, b) { return cmp(d(a), d(b)) || cmp(val(a), val(b)); })[0] || null;
  }
  function openLevels() {
    var out = [];
    S.tv.forEach(function (r) { ((r.lobby && r.lobby.levels) || []).forEach(function (lv) { if (lv.open) out.push({ r: r, level: lv.level }); }); });
    return out;
  }
  function priceOf(x) { return big(levelOf(x.r, x.level).price); }
  function pickCash(key) {
    var all = S.lv.filter(hasSeat), mine = all.filter(function (l) { return inKey(key, l); }), fit = mine.filter(covers), can = all.filter(covers), l;
    if (mine.length) return { l: bestRoom(fit.length ? fit : mine) };
    l = nearest(can.length ? can : all, key.v, minOf);
    return l ? { l: l, far: true } : null;
  }
  function pickTour(key) {
    var all = openLevels(), x = bestLevel(all.filter(function (y) { return inKey(key, y); }));
    if (x) return x;
    x = nearest(all, key.v, priceOf);
    return x ? { r: x.r, level: x.level, far: true } : null;
  }
  /* the figure the card opens on: within the wallet's reach when that is known, else among the small games */
  function startCash() {
    var all = S.lv.filter(hasSeat), fit = known() ? all.filter(covers) : [];
    var pool = fit.length ? fit : all.filter(function (l) { return levelWord(l.lobby.bigBlind) === 'Micro'; });
    return keyFor(HOST.cash, bestRoom(pool.length ? pool : all));
  }
  function startTour() {
    var all = openLevels(), fit = known() ? all.filter(function (x) { return priceOf(x) <= S.bal; }) : [];
    return keyFor(HOST.tour, bestLevel(fit.length ? fit : all));
  }
  function choose() {
    var kept = String(lsGet('confetti.poker.host') || '').split('|'), k = kept[0] === 'cash' || kept[0] === 'tour' ? byId(HOST[kept[0]], kept[1]) : null;
    var ok = k && (!known() || (kept[0] === 'tour' ? k.v <= S.bal : k.its.some(function (l) { return l.lobby && covers(l); })));
    HOST.auto = !ok; HOST.epoch = S.epoch; HOST.pick = null;
    HOST.game = ok ? kept[0] : HOST.cash.length ? 'cash' : 'tour';
    HOST.key = ok ? k.id : HOST.game === 'cash' ? startCash() : startTour();
  }
  function press(game, id) {
    if (id == null) id = game === HOST.game ? HOST.key : game === 'cash' ? startCash() : startTour();
    HOST.game = game; HOST.key = id; HOST.auto = false; HOST.pick = null;
    lsSet('confetti.poker.host', game + '|' + id);
    draw();
  }
  /* the seat on offer: it stands until the visitor asks for another, or until it is gone */
  function pickNow() {
    if (HOST.auto && HOST.epoch !== S.epoch) choose();
    var key = byId(HOST[HOST.game], HOST.key), p = HOST.pick, lv;
    if (!key) return null;
    if (p && (p.l ? !hasSeat(p.l) : !((lv = levelOf(p.r, p.level)) && lv.open))) p = null;
    return p || (HOST.pick = HOST.game === 'cash' ? pickCash(key) : pickTour(key));
  }
  /* a seat this wallet has comes before any offer: a tournament being played, a cash seat, a queue */
  function mineNow() {
    var out = null;
    S.tv.forEach(function (r) { (r.seats || []).forEach(function (s) { if (!out && s.state === 'running') out = { kind: 'run', r: r, s: s }; }); });
    S.lv.forEach(function (l) { if (!out && (l.mine || []).length) out = { kind: 'seat', l: l, table: l.mine[0] }; });
    S.tv.forEach(function (r) { (r.seats || []).forEach(function (s) { if (!out && s.state === 'queue') out = { kind: 'queue', r: r, s: s }; }); });
    return out;
  }

  /* a table seen from above, the small sibling of the one you sit at: the rail and its seam, the cloth with its printed
     dot, a chair a seat. the lobby is told counts only, so the places are set by rule: the foot is yours (red when it is
     yours or on offer) and the others fill from the far side. a taken chair is quiet and has two cards while it is in
     the hand; a free chair is drawn strong and stands back from the rail */
  var ARTN = 0;
  function art(n, of, o) {
    var W = 136, H = 76, r = H / 2, a = (W - H) / 2, cx = 90, cy = 60, arc = Math.PI * r, per = 4 * a + 2 * arc, id = 'pkd' + (++ARTN);
    var k = Math.floor(of / 2), order = [k], others = o.me ? n - 1 : n, hand = Number(o.hand) || 0, ch = '', pq = '', cd = '', j, p, i, cls, out, deg, box;
    function f(x) { return Math.round(x * 10) / 10; }
    function at(d) {
      var t;
      if (d < a) return [cx - d, cy + r, 0, 1];
      if ((d -= a) < arc) { t = Math.PI / 2 + d / r; return [cx - a + r * Math.cos(t), cy + r * Math.sin(t), Math.cos(t), Math.sin(t)]; }
      if ((d -= arc) < 2 * a) return [cx - a + d, cy - r, 0, -1];
      if ((d -= 2 * a) < arc) { t = d / r - Math.PI / 2; return [cx + a + r * Math.cos(t), cy + r * Math.sin(t), Math.cos(t), Math.sin(t)]; }
      return [cx + a - (d - arc), cy + r, 0, 1];
    }
    function R(i, cls, more) { return '<rect class="' + cls + '" x="' + f(cx - W / 2 + i) + '" y="' + f(cy - r + i) + '" width="' + f(W - 2 * i) + '" height="' + f(H - 2 * i) + '" rx="' + f(r - i) + '"' + (more || '') + '/>'; }
    function G(p, d, deg, kids) { return '<g transform="translate(' + f(p[0] + p[2] * d) + ' ' + f(p[1] + p[3] * d) + ') rotate(' + deg + ')">' + kids + '</g>'; }
    for (j = 1; order.length < of - 1; j++) { if (k + j < of) order.push(k + j); if (k - j > 0) order.push(k - j); }
    for (j = 0; j < of; j++) {
      p = at(j * per / of); i = order.indexOf(j); deg = f(Math.atan2(p[3], p[2]) * 180 / Math.PI - 90);
      cls = j ? (i < others ? 'on' : 'off') : o.me ? 'me' : n < of ? 'me off' : 'on';
      out = cls.indexOf('off') < 0 ? 8.5 : 12.5;
      ch += G(p, out, deg, '<g class="ch ' + cls + '"><rect x="-6.5" y="-5.5" width="13" height="11" rx="3.2"/><path d="M-6.4 4.8q6.4 3.2 12.8 0"/><path class="in" d="M-6.4 4.8q6.4 3.2 12.8 0"/></g>');
      pq += G(p, -4.2, deg, '<rect class="pq" x="-3.2" y="-1.2" width="6.4" height="2.4" rx="1.2"/>');
      if (out < 9 && hand-- > 0) cd += G(p, -19, deg, '<rect class="cd" x="-6.4" y="-4.4" width="6.2" height="8.8" rx="1" transform="rotate(-9)"/><rect class="cd" x=".2" y="-4.4" width="6.2" height="8.8" rx="1" transform="rotate(8)"/>');
    }
    box = h('span', 'pk-artb');
    box.innerHTML = '<svg class="pk-art" viewBox="0 0 180 124" role="img" aria-label="Table, ' + n + ' of ' + of + ' seats taken"><defs><pattern id="' + id + '" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1.2" cy="1.2" r=".5"/><circle cx="3.7" cy="3.7" r=".5"/></pattern></defs>'
      + ch + R(0, 'rs', ' transform="translate(0 4)"') + R(0, 'rl') + R(3.6, 'st') + R(7.4, 'pp') + pq + R(9, 'cl') + R(9, 'dt', ' fill="url(#' + id + ')"') + R(15, 'ln')
      + '<circle class="ln" cx="' + cx + '" cy="' + cy + '" r="7.5"/><text class="cr" x="' + (cx - .4) + '" y="' + (cy + 2.9) + '" text-anchor="middle">c_</text>' + cd + '</svg>';
    return box;
  }
  function buildCard() {
    el.o1 = h('div', 'pk-opts'); el.o2 = h('div', 'pk-opts'); el.q2p = h('p', null, 'Buy-in');
    el.o1.setAttribute('role', 'group'); el.o1.setAttribute('aria-label', 'Cash game or tournament');
    el.o2.setAttribute('role', 'group');
    el.q1 = h('div', 'pk-ask', el.o1); el.q2 = h('div', 'pk-ask pk-buy', [el.q2p, el.o2]);
    el.zone = h('div', 'pk-zone'); el.stub = h('a', 'pk-stub');
    el.q1.hidden = !(S.lv.length && S.tv.length);
    add(el.card, [el.q1, el.q2, el.zone, el.stub]);
    el.leave = link('pk-key pk-leave', '', '#'); el.leave.hidden = true;
    el.card.parentNode.insertBefore(el.leave, el.card.nextSibling);
    opts(el.o1, [['cash', 'Cash game'], ['tour', 'Tournament']], '', '');
  }
  /* the choices as buttons; a red point stands under the chosen one. made again only when the words change */
  function opts(box, list, cur, game) {
    var ids = list.map(function (x) { return x[0]; }).join('|');
    if (box._ids !== ids) {
      box._ids = ids; box.textContent = '';
      list.forEach(function (x) {
        var b = btn('pk-opt', x[1], function () { press(game || x[0], game ? x[0] : null); });
        b._v = x[0]; add(box, b);
      });
    }
    Array.prototype.forEach.call(box.children, function (b) { var on = String(b._v === cur); if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); });
  }
  function fitName() {
    var n = el.name, z = el.zone, cs, w;
    if (!n || !n.parentNode) return;
    n.style.fontSize = '';
    cs = getComputedStyle(z); w = z.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (w > 0 && n.scrollWidth > w) n.style.fontSize = Math.max(26, Math.floor(parseFloat(getComputedStyle(n).fontSize) * w / n.scrollWidth)) + 'px';
  }
  /* a tournament on the card: its price as the name, who is seated, the table when it is one table */
  function tourOn(v, lv, me) {
    var seats = Number(lv.seats) || 6, n = v.has = entered(lv), ev = Number(lv.startAt) > 0, who = ev ? 'Starts ' + clockWord(Number(lv.startAt)) : whoIn(lv);
    v.fig = true; v.name = priceWord(lv); v.need = seats - n;
    if (!ev && seats <= 10) v.art = [[n, seats, { me: !!me }]];
    v.sub.push(ev ? [n, 'seated'] : [n + ' of ' + seats, 'seated']);
    if (who) v.sub.push(['', who]);
    return ev ? clockWord(Number(lv.startAt)) : '';
  }
  function prizeLines(lv, one) {
    return one ? [[prizeWords(lv.prizes), '']] : (lv.prizes || []).map(function (p, i) { return big(p) > 0n ? [ordinal(i + 1) + ' ' + usdTrim(p), ''] : null; }).filter(Boolean);
  }
  function cardView() {
    var m = mineNow(), v = { q: !m, name: '', fig: false, wide: false, sub: [], art: [], foot: '', go: '', cost: '', href: '', aria: '', leave: null, note: '', has: 0 };
    var l, lob, lv, t, st, p, r, s, x, tabs, of;
    if (m && m.l) {
      l = m.l; lob = l.lobby; st = l.sb != null ? stakes(l.sb, l.bb) : '';
      t = ((lob && lob.tables) || []).filter(function (y) { return y.table === m.table; })[0];
      s = (l.seats || []).filter(function (y) { return y.table === m.table; })[0];
      v.name = tableName(l.level, m.table); if (st) v.sub.push([st, 'blinds']);
      if (t && !l.level.closing) { of = seatsOf(l, t); v.has = t.seated; v.sub.push([t.seated + ' of ' + of, 'seated']); v.art = [[t.seated, of, { me: true, hand: t.inHand }]]; }
      v.go = 'Your seat'; v.cost = s ? usd(s.stack) + ' on the table' : '';
      v.href = at(l.level, '&t=' + m.table); v.aria = 'Back to your seat at ' + v.name;
      if (l.level.closing) v.note = 'This room is closing' + (s ? ', and Withdraw puts your ' + usd(s.stack) + ' back in your wallet.' : '.');
    } else if (m && m.kind === 'queue') {
      r = m.r; s = m.s; lv = levelOf(r, s.level);
      if (lv) {
        x = tourOn(v, lv, true);
        v.sub.unshift(['You’re in.', ''], ['', x ? 'It starts at ' + x + '.' : v.need + ' more to start.']);
        v.cost = big(lv.price) > 0n ? v.name + ' paid' : '';
        v.leave = [big(lv.price) > 0n ? 'Leave, ' + v.name + ' back' : 'Leave', tourHref(r, '&t=' + s.table + '&leave=1')];
      } else { v.name = 'You’re in'; v.sub = [['', 'Your invite-only tournament is waiting to start.']]; }
      v.go = 'Your table'; v.href = tourHref(r, '&t=' + s.table); v.aria = 'Your table in the tournament';
      v.note = 'It starts by itself and this page takes you to your table.';
    } else if (m) {
      r = m.r; s = m.s; x = ((r.lobby && r.lobby.running) || []).filter(function (y) { return y.tourney === s.tourney; })[0]; lv = x && levelOf(r, x.level);
      v.fig = !!lv; v.name = lv ? priceWord(lv) : 'Playing'; v.has = x ? x.left : 1;
      v.sub = [x ? [x.left + ' of ' + x.entered, 'left'] : ['', 'Your tournament is being played']];
      if (x && x.entered <= 10) v.art = [[x.left, x.entered, { me: true, hand: x.left }]];
      v.go = 'Your tournament'; v.href = tourHref(r, '&t=' + s.table); v.aria = 'Back to your tournament';
    } else if ((p = pickNow()) && p.l) {
      l = p.l; lob = l.lobby; st = stakes(lob.smallBlind, lob.bigBlind); t = sureTable(l);
      if (t) {
        of = seatsOf(l, t); v.name = tableName(l.level, t.table); v.has = t.seated;
        v.sub = [[st, 'blinds'], [t.seated + ' of ' + of, 'seated'], ['', 'Buy-in ' + bring(lob)]]; v.art = [[t.seated, of, { hand: t.inHand }]];
      } else {
        tabs = openTables(l).filter(function (y) { return y.free > 0 && y.seated > 0; });
        v.fig = v.wide = true; v.name = st; v.has = playing(l);
        if (!tabs.length || tabs.length > 3) v.sub = [[v.has + ' playing', tabs.length ? 'at ' + tabs.length + ' tables' : '']];
        else v.art = tabs.map(function (y) { var z = seatsOf(l, y); return [y.seated, z, { hand: y.inHand, cap: tableName(l.level, y.table) + ', ' + y.seated + ' of ' + z }]; });
        v.foot = 'The room picks your table. Buy-in ' + bring(lob) + '.';
      }
      v.go = 'Sit down'; v.cost = 'from ' + usdTrim(lob.minBuyIn); v.href = at(l.level, '&play=1');
      v.aria = 'Sit down at ' + (t ? v.name + ', ' : '') + st + ', buy-in ' + bring(lob);
      v.note = p.far ? 'No seat at that size just now, so this is the nearest.' : known() && S.bal < minOf(l) ? 'Your wallet holds ' + usd(S.bal) + ' and this game takes ' + usdTrim(lob.minBuyIn) + ' or more.' : '';
    } else if (p) {
      lv = levelOf(p.r, p.level); tourOn(v, lv);
      v.sub = prizeLines(lv, !v.art.length).concat(v.sub);
      v.go = 'Take a seat'; v.cost = big(lv.price) > 0n ? v.name : 'Free'; v.href = tourHref(p.r, '&enter=' + lv.level);
      v.aria = 'Take a seat in the ' + v.name + ' tournament, ' + prizeWords(lv.prizes);
      v.note = p.far ? 'That one is closed just now, so this is the nearest.' : known() && S.bal < big(lv.price) ? 'Your wallet holds ' + usd(S.bal) + ' and this one costs ' + v.name + '.' : '';
    } else v.sub = [['', 'No table is answering. Trying again.']];
    return v;
  }
  function paintCard() {
    var v = cardView(), sig = JSON.stringify([v, HOST.game, HOST.key]);
    if (el.card._sig === sig) return v;
    el.card._sig = sig;
    el.q1.hidden = !v.q || !(HOST.cash.length && HOST.tour.length); el.q2.hidden = !v.q;
    if (v.q) {
      opts(el.o1, [['cash', 'Cash game'], ['tour', 'Tournament']], HOST.game, '');
      txt(el.q2p, HOST.game === 'cash' ? 'Buy-in' : 'Entry'); el.o2.setAttribute('aria-label', el.q2p.textContent);
      opts(el.o2, HOST[HOST.game].map(function (k) { return [k.id, k.id]; }), HOST.key, HOST.game);
    }
    el.name = v.name ? h('b', 'pk-name' + (v.fig ? ' pk-fig' : ''), v.name) : null;
    el.zone.textContent = ''; el.zone.classList.toggle('is-wide', v.wide);
    add(el.zone, [el.name,
      v.sub.length ? h('div', 'pk-za', v.sub.map(function (x) { return h('p', null, [x[0] !== '' ? h('b', null, String(x[0])) : null, x[0] !== '' && x[1] ? ' ' : null, x[1] ? h('i', null, x[1]) : null]); })) : null,
      v.art.length ? h('div', 'pk-zb', v.art.map(function (x) { var b = art(x[0], x[1], x[2]); if (x[2].cap) add(b, h('i', null, x[2].cap)); return b; })) : null,
      v.foot ? h('p', 'pk-zc', v.foot) : null]);
    fitName();
    el.stub.textContent = '';
    if (v.go) {
      el.stub.href = v.href; el.stub.setAttribute('aria-label', v.aria); el.stub.removeAttribute('aria-disabled');
      add(el.stub, [h('b', 'pk-do', v.go), h('span', 'pk-cost', v.cost), h('span', 'pk-arrow', '→')]);
    } else { el.stub.removeAttribute('href'); el.stub.removeAttribute('aria-label'); el.stub.setAttribute('aria-disabled', 'true'); }
    el.leave.hidden = !v.leave;
    if (v.leave) { txt(el.leave, v.leave[0]); el.leave.href = v.leave[1]; }
    return v;
  }
  /* under the card, when it needs nothing said: where the other players are */
  function elsewhere(v) {
    var skip = mineNow() || HOST.pick || {}, list = [], P = 0, T = 0, Q = 0, R = 0, out;
    S.lv.forEach(function (l) {
      var n = l.lobby && !l.level.closing && skip.l !== l ? playing(l) : 0;
      if (n) { P += n; T += openTables(l).filter(function (t) { return t.seated > 0; }).length; list.push([n, n + ' playing ' + stakes(l.lobby.smallBlind, l.lobby.bigBlind)]); }
    });
    S.tv.forEach(function (r) {
      if (!r.lobby) return;
      r.lobby.levels.concat(r.lobby.hosted || []).forEach(function (lv) {
        var n = entered(lv);
        if (n && !(skip.r === r && (skip.s || skip).level === lv.level)) { Q += n; list.push([n, n + ' waiting on a ' + priceWord(lv) + ' tournament']); }
      });
      (r.lobby.running || []).forEach(function (x) {
        var lv = levelOf(r, x.level);
        if (!(skip.r === r && skip.s && skip.s.tourney === x.tourney)) { R += x.left; list.push([x.left, x.left + ' left in a ' + (lv ? priceWord(lv) + ' ' : '') + 'tournament']); }
      });
    });
    if (!list.length) return v.has ? 'Nobody else is in the room.' : v.fig && !v.wide ? 'Nobody is in yet.' : 'Nobody is sitting yet, and a hand is dealt when a second player sits down.';
    if (list.length < 3) out = list.sort(function (a, b) { return b[0] - a[0]; }).map(function (x) { return x[1]; });
    else out = [P ? P + ' playing at ' + T + (skip.l ? ' other' : '') + ' tables' : '', Q + R ? (Q + R) + ' in tournaments' : ''].filter(Boolean);
    return out.join(' and ') + '.';
  }

  /* the lines of a list, kept in place: a line is made again only when what it says has changed */
  function sync(box, lines) {
    var old = {};
    Array.prototype.forEach.call(box.children, function (n) { if (n._id) old[n._id] = n; });
    lines.forEach(function (x, i) {
      var n = old[x.id], m;
      if (!n || n._sig !== x.sig) { m = x.make(); m._id = x.id; m._sig = x.sig; if (n) box.replaceChild(m, n); n = m; }
      if (box.children[i] !== n) box.insertBefore(n, box.children[i] || null);
      delete old[x.id];
    });
    Object.keys(old).forEach(function (k) { box.removeChild(old[k]); });
  }
  function line(id, sig, make) { return { id: id, sig: JSON.stringify(sig), make: make }; }
  function head(words) { var n = h('i'), d = h('div', 'pk-head', [h('h2', null, words), n]); d._note = n; return d; }
  function mute(words) { return h('div', 'pk-ln pk-mute', h('i', null, words)); }
  function go(words, href, label) { var a = link('pk-go', words, href); if (label) a.setAttribute('aria-label', label); return a; }

  function tk(cls, fig, a, b, act, more) {
    return h(cls ? 'section' : 'div', 'pk-tk' + cls, [h('span', 'pk-tc-price', h('b', null, fig)), h('div', 'pk-tc-b', [h('p', 'pk-tc-prizes', a)].concat(more || [], h('p', 'pk-tc-s', [h('i', null, b), act])))]);
  }
  function ticket(r, lv, mine, live, own) {
    var n = entered(lv), seats = Number(lv.seats) || 6, ev = Number(lv.startAt) > 0, pw = priceWord(lv), seatWord = ev ? n + ' seated' : n + ' of ' + seats + ' seated', who = live && n ? whoIn(lv) : '';
    var more = [own || ev ? h('p', 'pk-tc-f', (own ? facts(lv) : '') + (own && ev ? ', ' : '') + (ev ? (own ? 's' : 'S') + 'tarts ' + clockWord(Number(lv.startAt)) : '')) : null,
      mine ? h('p', 'pk-tc-in', 'You’re in. ' + (ev ? 'It starts at ' + clockWord(Number(lv.startAt)) + '.' : (seats - n) + ' more to start.')) : null, who ? h('p', 'pk-tc-f', who) : null];
    var card = tk(' pk-tcard' + (live ? ' is-live' : ''), pw, prizeNodes(lv.prizes), seatWord,
      mine ? link('pk-go pk-own', big(lv.price) > 0n ? 'Leave, ' + usdTrim(lv.price) + ' back' : 'Leave', tourHref(r, '&t=' + mine.table + '&leave=1'))
        : lv.open ? go('Take a seat', tourHref(r, '&enter=' + lv.level), 'Take a seat in the ' + pw + ' tournament') : h('i', null, 'Closed for now'), more);
    card.setAttribute('aria-label', 'Tournament, ' + pw + ', ' + seatWord + '. ' + prizeWords(lv.prizes));
    return card;
  }
  function hostRooms() { return S.tv.filter(function (r) { return r.lobby && r.lobby.host && r.lobby.host.on && (r.lobby.host.kinds || []).length; }); }
  function startWords(sec) { return Number(sec) > 0 ? 'Starts ' + clockWord(Number(sec)) : 'Starts when full'; }
  function paintTours() {
    var box = el.tix, lines = [], all = [], hosted = [], own = [], watch = 0, nm = NAMES ? 1 : 0, in_ = 0, same, seats;
    if (!box) return;
    S.tv.forEach(function (r) { ((r.lobby && r.lobby.levels) || []).forEach(function (lv) { all.push(Number(lv.startAt) > 0 ? '' : facts(lv)); seats = Number(lv.seats) || 6; in_ += entered(lv); }); });
    same = all.length && all.every(function (x) { return x && x === all[0]; }) ? all[0] : '';
    txt(el.tfacts, same ? same + '. It starts when the ' + (NTH[seats] || ordinal(seats)) + ' seat is taken.' : ''); el.tfacts.hidden = !same;
    txt(el.tnote, in_ ? in_ + ' seated' : '');
    S.tv.forEach(function (r) {
      var lob = r.lobby, id = r.room.id, listed = {};
      if (!lob) { lines.push(line('x' + id, 0, function () { return mute('This tournament is not answering. Trying again.'); })); return; }
      (r.seats || []).forEach(function (s) {
        var x = s.state === 'running' && ((lob.running || []).filter(function (y) { return y.tourney === s.tourney; })[0] || {}), lv = x && levelOf(r, x.level);
        if (x) lines.push(line('m' + id + s.tourney, [x.left, x.entered, s.table], function () {
          return tk('', lv ? priceWord(lv) : '', x.entered ? h('b', null, (lv ? priceWord(lv) + ' · ' : '') + x.left + ' of ' + x.entered + ' left') : 'Your invite-only tournament', 'Being played', go('Back to your tournament', tourHref(r, '&t=' + s.table)));
        }));
      });
      lob.levels.forEach(function (lv) {
        var mine = queueSeat(r, lv.level), live = !!(r.live && r.live[lv.level]) || !!mine;
        lines.push(line('l' + id + lv.level, [lv.version, lv.open, lv.price, lv.seats, lv.prizes, lv.startAt, entered(lv), live && whoIn(lv), mine && mine.table, live, same, nm], function () { return ticket(r, lv, mine, live, !same); }));
      });
      (lob.hosted || []).forEach(function (x) {
        var mine = queueSeat(r, x.level), who = NAMES ? NAMES.peek(x.host) : '', by = 'Hosted by ' + (who || short(x.host));
        listed[x.level] = 1;
        (mine ? own : hosted).push(line('h' + id + x.level, [x.price, x.seats, by, entered(x), x.startAt, mine && mine.table], function () {
          return tk('', usdTrim(x.price), [h('b', null, x.seats + ' players'), ' · ' + by], entered(x) + ' of ' + x.seats + ' seated · ' + startWords(x.startAt),
            go(mine ? 'Your table' : 'Join', tourHref(r, mine ? '&t=' + mine.table : '&enter=' + x.level), (mine ? 'Your table in' : 'Join') + ' the ' + usdTrim(x.price) + ' tournament ' + by));
        }));
      });
      (r.seats || []).forEach(function (s) {
        if (s.state === 'queue' && s.hosted && !listed[s.level] && !levelOf(r, s.level)) own.push(line('o' + id + s.tourney, [s.table], function () {
          return tk('', '', 'Your invite-only tournament', s.hosted.host === (S.who && S.who.account) ? 'You host it' : 'Waiting to start', go('Open', tourHref(r, '&t=' + s.table), 'Open your tournament'));
        }));
      });
    });
    S.tv.forEach(function (r) {
      ((r.lobby && r.lobby.running) || []).forEach(function (x) {
        var lv = levelOf(r, x.level);
        if (watch > 2 || !x.tables || !x.tables.length || (r.seats || []).some(function (s) { return s.tourney === x.tourney; })) return;
        watch++;
        lines.push(line('w' + r.room.id + x.tourney, [x.left, x.entered, x.tables[0]], function () {
          return tk('', lv ? priceWord(lv) : '', h('b', null, x.left + ' of ' + x.entered + ' left'), 'Being played', go('Watch', tourHref(r, '&t=' + x.tables[0]), 'Watch the tournament'));
        }));
      });
    });
    if (NAMES) NAMES.want([].concat.apply([], S.tv.map(function (r) { return ((r.lobby && r.lobby.hosted) || []).map(function (x) { return x.host; }); })));
    if (hostRooms().length || hosted.length || own.length) {
      lines.push(line('hh', 0, function () { return h('h3', 'pk-thost', 'Hosted by players'); }));
      lines = lines.concat(own, hosted.slice(0, 8));
      if (hostRooms().length) lines.push(line('hk', 0, function () { return tk(' pk-hostkey', '+', btn('pk-go', 'Host a tournament', openHost), 'Your price and your start time'); }));
    }
    sync(box, lines);
  }

  /* a cash game: the game and the way to sit, then its tables with players, each with the way to watch */
  function room(l, mark) {
    var lev = l.level, lob = l.lobby, box = h('section', 'pk-room' + (l.live ? ' is-live' : '')), href = at(lev);
    if (!lob) { add(box, mute((l.sb != null ? stakes(l.sb, l.bb) + ' is' : 'This table is') + ' not answering. Trying again.')); return box; }
    var st = stakes(lob.smallBlind, lob.bigBlind), tabs = tablesOf(l), n = playing(l), mine = l.mine || [], free = tabs.some(function (t) { return t.free > 0; });
    var on = tabs.filter(function (t) { return t.seated > 0 || mine.indexOf(t.table) >= 0; });
    var state = lev.closing ? 'Closing' : n ? n + ' playing' : free ? '' : 'Full', buy = mine.length ? (l.seats[0] ? usd(l.seats[0].stack) + ' on the table' : '') : 'Buy-in ' + bring(lob);
    var way = mine.length ? go('Back to your seat', href + '&t=' + mine[0]) : free && !lev.closing ? go('Sit', href + '&play=1', 'Sit down at ' + st + ', buy-in ' + bring(lob)) : null;
    if (l.live || mine.length) add(box, h('div', 'pk-ln pk-game', [mark ? h('u', 'pk-mark') : null, h('p', 'pk-g1', [h('b', null, st), h('i', 'pk-state', state)]), h('p', 'pk-g2', [h('i', null, buy), way])]));
    else add(box, h('div', 'pk-ln pk-one', [mark ? h('u', 'pk-mark') : null, h('b', null, st), h('i', null, (state ? state + ', ' : '') + buy), way]));
    on.forEach(function (t) {
      var of = seatsOf(l, t), my = mine.indexOf(t.table) >= 0, nm = tableName(lev, t.table);
      add(box, h('div', 'pk-ln pk-one pk-tab', [h('b', null, nm), h('i', null, t.seated + ' of ' + of + (my ? ', your seat' : t.free ? '' : ', full')),
        go(my ? 'Open' : 'Watch', href + '&t=' + t.table, (my ? 'Open ' : 'Watch ') + nm + ', ' + st)]));
    });
    return box;
  }
  /* private games, once an area: the games that offer one, each a link */
  function priv(list) {
    var n = list.reduce(function (x, l) { return x + (Number(l.lobby.privateGames) || 0); }, 0);
    return h('div', 'pk-ln pk-priv', [h('p', null, [h('b', null, 'Private game'), h('i', 'pk-state', 'By invitation' + (n ? ', ' + n + ' being played' : ''))]),
      h('p', null, list.map(function (l) { return link('pk-pvl', [h('u', 'pk-sr', 'Private game '), stakes(l.sb, l.bb)], at(l.level, '&private=new')); }))]);
  }
  function roomSig(l, mark) {
    var lob = l.lobby;
    return [mark, l.live, l.tord, l.mine, l.seats, lob && [lob.smallBlind, lob.bigBlind, lob.minBuyIn, lob.maxBuyIn, openTables(l).map(function (t) { return [t.table, t.seated, t.free, t.seats]; })], l.conf && l.conf.seats];
  }
  function paintCash() {
    var box = el.stakes, m = mineNow(), mark = m ? m.l : (HOST.pick || {}).l, areas = {}, order = ['Micro', 'Low', 'Mid', 'High'], lost = 0, lines = [], sets = [];
    S.lv.forEach(function (l) {
      var w;
      if (l.level.closing && !(l.mine || []).length) return;
      if (l.bb == null) { lost++; return; }
      w = l.level.name || levelWord(l.bb);
      (areas[w] = areas[w] || []).push(l); if (order.indexOf(w) < 0) order.push(w);
      openTables(l).forEach(function (t) { var d = dealtBy(t.dealers, S.poker); if (d) sets.push(d); });
    });
    order = order.filter(function (w) { return areas[w]; });
    order.forEach(function (w) {
      lines.push(line('a' + w, 0, function () {
        var a = h('section', 'pk-area pk-a-' + w.toLowerCase().replace(/[^a-z]/g, '')), hd = head(w);
        a._note = hd._note; a._rooms = h('div', 'pk-leaf'); add(a, [hd, a._rooms]);
        return a;
      }));
    });
    if (lost) lines.push(line('lost', lost, function () { return h('div', 'pk-lost', mute(lost > 1 ? lost + ' cash rooms are not answering. Trying again.' : 'A cash room is not answering. Trying again.')); }));
    sync(box, lines);
    order.forEach(function (w, i) {
      var a = areas[w].sort(function (x, y) { return x.ord - y.ord; }), node = box.children[i], got = a.filter(function (l) { return l.lobby && !l.level.closing; });
      var np = got.reduce(function (x, l) { return x + playing(l); }, 0);
      txt(node._note, got.length ? (np ? np + ' playing' : 'Nobody yet') : '');
      var pv = got.filter(function (l) { return S.poker.private && l.conf && l.conf.private === true; }).sort(function (x, y) { return cmp(big(x.bb), big(y.bb)); });
      sync(node._rooms, a.map(function (l) { return line(l.level.id, roomSig(l, l === mark), function () { return room(l, l === mark); }); })
        .concat(pv.length ? line('pv', pv.map(function (l) { return [l.level.id, l.lobby.privateGames]; }), function () { return priv(pv); }) : []));
    });
    if (el.dealt && sets.length && sets.every(function (x) { return x === sets[0]; }) && el.dealt._w !== sets[0]) {
      el.dealt._w = sets[0]; el.dealt.textContent = '';
      add(el.dealt, [sets[0] + '. ', link('pk-plain', 'Powered by Blockfront', 'blockfront.html')]);
    }
  }
  /* the order and size of every line, set once: games with players first and large, then by size of game */
  function rank() {
    S.lv.forEach(function (l) {
      l.live = playing(l) > 0;
      l.tord = openTables(l).sort(function (a, b) { return b.seated - a.seated || a.table - b.table; }).map(function (t) { return t.table; });
    });
    S.lv.slice().sort(function (a, b) { return playing(b) - playing(a) || cmp(big(a.bb || 0), big(b.bb || 0)); }).forEach(function (l, i) { l.ord = i; });
    S.tv.forEach(function (r) { r.live = {}; ((r.lobby && r.lobby.levels) || []).forEach(function (lv) { r.live[lv.level] = entered(lv) > 0; }); });
  }

  function settled() {
    var all = S.lv.concat(S.tv);
    if (Date.now() - S.t0 > 4000) return true;
    if (!S.asked || !S.lv.every(function (l) { return l.got && (l.cgot || !l.lobby); }) || !S.tv.every(function (r) { return r.got; })) return false;
    return !S.who || ((S.bal != null || S.balFail || !all.some(function (x) { return x.conf; })) && all.every(function (x) { return x.sat; }));
  }
  function draw() {
    var v;
    if (!S.poker || !S.poker.open) return;
    if (!S.ready) {
      if (!settled()) return;
      S.ready = true;
      makeKeys(); choose(); rank();
      el.root.classList.remove('is-blank');
      el.tix.style.minHeight = el.stakes.style.minHeight = '';
    }
    v = paintCard();
    txt(el.note, v.note || elsewhere(v));
    paintTours(); paintCash();
    el.rules.hidden = !!mineNow();
  }
  var due = 0;
  function paint() { if (!due) due = requestAnimationFrame(function () { due = 0; draw(); }); }

  function readLevel(l) {
    getJson(l.level.http + '/lobby').then(function (lob) { l.lobby = lob; l.fails = 0; l.got = true; l.sb = lob.smallBlind; l.bb = lob.bigBlind; paint(); },
      function () { l.fails = (l.fails || 0) + 1; if (!l.lobby || l.fails > 2) { l.lobby = null; l.got = true; } paint(); });
    if (!l.conf) getJson(l.level.http + '/config').then(function (c) {
      l.cgot = true;
      if (String(c.contract).toLowerCase() === l.level.contract && isAddr(c.usdc)) { l.conf = c; readBalance(); }
      paint();
    }, function () { l.cgot = true; paint(); });
  }
  function readRoom(r) {
    getJson(r.room.http + '/lobby').then(function (lob) {
      if (!lob || lob.tourney !== true || !Array.isArray(lob.levels)) throw new Error('not a tournament room');
      r.lobby = lob; r.fails = 0; r.got = true; paint();
    }).catch(function () { r.fails = (r.fails || 0) + 1; if (!r.lobby || r.fails > 2) { r.lobby = null; r.got = true; } paint(); });
    if (!r.conf) getJson(r.room.http + '/config').then(function (c) { if (String(c.contract).toLowerCase() === r.room.contract && isAddr(c.usdc)) { r.conf = c; readBalance(); } }, function () { /* asked again with the next round */ });
  }
  function readRoomSeats(r) {
    var who = S.who;
    getJson(r.room.http + '/player/' + who.account).then(function (p) {
      if (!S.who || S.who.account !== who.account) return;
      r.seats = (p.seats || []).filter(function (s) { return s.state === 'queue' || s.state === 'running'; });
      r.sat = true;
      /* a queue this page saw its wallet wait in has started: its table opens by itself */
      r.seats.forEach(function (s) {
        if (s.state === 'queue') r.waited[s.tourney] = true;
        else if (r.waited[s.tourney] && !S.going) { S.going = true; location.href = tourHref(r, '&t=' + s.table); }
      });
      paint();
    }, function () { r.sat = true; paint(); });
  }

  /* the host sheet: entry (one of the rooms' prices), players, blinds, start, who can join; then the table page signs */
  function openHost() {
    var rooms = hostRooms(); if (!rooms.length || !GW) return;
    var sh = (HOSTSH || (HOSTSH = sheet('Host'))).set('Host a tournament');
    var H = { r: rooms[0], seats: 0, speed: 'normal', start: 'full', at: '', invite: true };
    var kindsOf = function () { return H.r.lobby.host.kinds || []; };
    var seatsList = function () { var out = []; kindsOf().forEach(function (k) { if (out.indexOf(k.seats) < 0) out.push(k.seats); }); return out.sort(function (a, b) { return a - b; }); };
    var speeds = function () { return kindsOf().filter(function (k) { return k.seats === H.seats; }).sort(function (a, b) { return b.levelSecs - a.levelSecs; }); };
    var kind = function () { var s = speeds(); return H.speed === 'turbo' && s.length > 1 ? s[s.length - 1] : s[0]; };
    var mins = function (sec) { return sec % 60 === 0 ? (sec / 60) + ' min' : sec + ' s'; };
    var body = h('div', 'pk-hostsheet'), go = link('sm-btn is-primary', 'Continue', '#'), note = h('p', 'pk-sub pk-hostnote');
    function group(label, opts, cur, set) {
      var row = h('div', 'pk-chipsrow pk-c' + Math.min(4, opts.length));
      row.setAttribute('role', 'group'); row.setAttribute('aria-label', label);
      opts.forEach(function (o) {
        var b = btn('sm-btn', o[1], function () {
          set(o[0]); paint();
          /* (the group is drawn again: the pressed key keeps the focus) */
          var again = body.querySelector('[aria-label="' + label + '"] [aria-pressed="true"]'); if (again) again.focus();
        });
        b.setAttribute('aria-pressed', String(o[0] === cur));
        add(row, b);
      });
      return [h('h3', 'pk-label', label), row];
    }
    function whenInput() {
      var hs = H.r.lobby.host, now = Math.floor(Date.now() / 1000), lo = now + hs.minAhead + 60, hi = now + hs.maxAhead - 60;
      var local = function (s) { var d = new Date(s * 1000); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
      var inp = h('input', 'pk-hostwhen'); inp.type = 'datetime-local'; inp.min = local(lo); inp.max = local(hi); inp.value = H.at || local(now + 3600 - (now % 900) + 900);
      inp.setAttribute('aria-label', 'Start time'); H.at = inp.value;
      inp.addEventListener('change', function () { H.at = inp.value; paint(true); });
      return [h('label', 'pk-label pk-hostwhenl', 'Start time'), inp];
    }
    function startSec() {
      var now = Math.floor(Date.now() / 1000);
      if (H.start === 'full') return 0;
      if (H.start === '30m') return now + 1800;
      if (H.start === '1h') return now + 3600;
      var t = Math.floor(new Date(H.at).getTime() / 1000);
      return Number.isFinite(t) ? t : -1;
    }
    function paint(keepInput) {
      var seatsNow = seatsList(); if (seatsNow.indexOf(H.seats) < 0) H.seats = seatsNow[0];
      var k = kind(), price = big(k.price), sp = speeds(), hs = H.r.lobby.host;
      if (!keepInput) {
        body.textContent = '';
        add(body, group('Entry', rooms.map(function (r) { var k0 = (r.lobby.host.kinds || [])[0]; return [r.room.id, usdTrim(big(k0.price))]; }), H.r.room.id, function (id) { H.r = rooms.filter(function (r) { return r.room.id === id; })[0]; }));
        /* the host's share: what he earns for every other player, in plain words */
        var earn = big(k.fee) * BigInt(Number(hs.shareBps) || 0) / 10000n;
        if (earn > 0n) add(body, h('p', 'pk-hostearn', ['You earn ', h('b', null, usdTrim(earn)), ' for every player who joins, paid when it ends.']));
        add(body, group('Players', seatsNow.map(function (n) { return [n, String(n)]; }), H.seats, function (n) { H.seats = n; }));
        if (sp.length > 1) add(body, group('Blinds', [['normal', 'Normal · ' + mins(sp[0].levelSecs)], ['turbo', 'Turbo · ' + mins(sp[sp.length - 1].levelSecs)]], H.speed, function (v) { H.speed = v; }));
        add(body, group('Starts', [['full', 'When full'], ['30m', 'In 30 min'], ['1h', 'In 1 hour'], ['pick', 'Pick a time']], H.start, function (v) { H.start = v; }));
        if (H.start === 'pick') add(body, whenInput());
        add(body, group('Who can join', [['inv', 'Invite only'], ['all', 'Anyone']], H.invite ? 'inv' : 'all', function (v) { H.invite = v === 'inv'; }));
        add(body, rows2([['Prizes, full table', h('b', null, prizeNodes(k.prizes))], ['Chips', h('b', null, String(k.startStack).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' each, blinds up every ' + mins(k.levelSecs))]]));
        add(body, note);
      }
      var at = startSec(), now = Math.floor(Date.now() / 1000), okAt = at === 0 || (at >= now + hs.minAhead && at <= now + hs.maxAhead);
      txt(note, (at === 0 ? 'It starts the moment all ' + k.seats + ' seats are taken. If it is not full in ' + Math.round(hs.maxAhead / 86400) + ' days, every entry is paid back.'
        : at > 0 ? 'It starts ' + clockWord(at) + ' with everyone who joined, two players or more. With fewer, every entry is paid back.' : 'Pick when it starts.')
        + ' You can cancel it until someone else joins. ' + (H.invite ? 'Only people with your link can join or watch. Like every hand here, its hands are settled on chain, where anyone can look them up.' : 'It is listed in this lobby for everyone.'));
      txt(go, okAt ? 'Continue to host for ' + usdTrim(price) : 'Pick a time ' + Math.round(hs.minAhead / 60) + ' minutes to ' + Math.round(hs.maxAhead / 86400) + ' days ahead');
      go.classList.toggle('is-off', !okAt);
      go.setAttribute('aria-disabled', String(!okAt));
      go.href = okAt ? tourHref(H.r, '&host=' + k.kind + '&v=' + k.version + '&at=' + at + '&inv=' + (H.invite ? 1 : 0)) : '#';
    }
    go.addEventListener('click', function (ev) { if (go.getAttribute('aria-disabled') === 'true') ev.preventDefault(); });
    add(sh.body, [h('p', 'pk-sub', 'Your own tournament, for your friends or for anyone. You take its first seat now, with a signature and no gas.'), body]);
    add(sh.foot, go);
    paint();
    sh.open();
  }
  function rows2(list) { var r = h('div', 'pk-rows'); list.forEach(function (x) { add(r, h('div', null, [h('span', null, x[0]), x[1]])); }); return r; }

  var MENU = null, HOW = null, HOSTSH = null;
  /* the room for everyone, read here on a socket of its own (writing is at a table, where the page is signed in) */
  var CHAT = null, NAMES = null;
  function startChat() {
    if (!S.poker.chat || !window.ConfettiChat || !$('pkChatKey') || !S.poker.levels.length) return;
    CHAT = { server: false };
    CHAT.panel = window.ConfettiChat.panel({ key: $('pkChatKey'), rooms: [{ id: 'all', name: 'Everyone' }], short: short, me: function () { return ''; },
      canWrite: function () { return 'Open a table to write here. Anyone can read.'; }, send: function () { return Promise.reject({ plain: 'Open a table to write here.' }); } });
    window.ConfettiChat.socket(S.poker.levels[0].ws, ['all'], function (m) {
      if (m.t === 'chat_state') { CHAT.server = !!m.on; CHAT.panel.setServer(m.on); }
      else if (m.t === 'chat_backlog') CHAT.panel.backlog(m.backlog);
      else if (m.t === 'chat') CHAT.panel.receive(m);
    });
  }
  function openMenu() {
    if (!GW) return;
    var sh = (MENU || (MENU = sheet('Menu'))).set('Menu'), list = h('div', 'sm-menu');
    function later(fn) { return function () { sh.close(); setTimeout(fn, 200); }; }
    if (S.who) add(sh.body, h('p', 'pk-sub', S.who.name + ' · ' + S.who.account.slice(0, 6) + '…' + S.who.account.slice(-4)));
    else if (S.poker && S.poker.open) add(list, btn(null, ['Sign in', h('i', null, 'connect your wallet')], later(signIn)));
    PAGES.forEach(function (p) { add(list, link(null, [p[0], h('i', null, p[1] || '›')], p[2])); });
    if (CHAT && CHAT.server) add(list, btn(null, ['Chat', h('i', null, window.ConfettiChat.isOff() ? 'off · turn on' : 'on · turn off')], function () { CHAT.panel.setOff(!window.ConfettiChat.isOff()); sh.close(); }));
    if (S.who && NAMES) { if (NAMES.peek(S.who.account) === '') NAMES.want([S.who.account]); add(list, btn(null, ['Your name', h('i', null, NAMES.peek(S.who.account) || 'not set')], later(function () { openName(NAMES, S.who.account); }))); }
    if (S.who) { add(list, h('hr')); add(list, btn(null, ['Switch wallet', h('i', null, '›')], later(function () { WALLET.connect({ always: true }).catch(function () {}); }))); }
    add(sh.body, list);
    sh.open();
  }
  function openHow() {
    if (!GW) return;
    var sh = (HOW || (HOW = sheet('How'))).set('Verifying a hand’s fairness');
    add(sh.body, [h('p', 'pk-sub', 'Every hand that is played is settled on HyperEVM, with the cards it was dealt and every bet in it.'),
      h('ul', 'pk-steps', [h('li', 'is-ok', 'The shuffle of a hand is locked before its first card is dealt.'), h('li', 'is-ok', 'When the hand is over the page deals that deck again and compares every card you were shown.'),
        h('li', 'is-ok', 'At the table, open Menu and press Verify this hand’s fairness to see it for any hand you played.')])]);
    add(sh.foot, btn('sm-btn', 'Close', function () { sh.close(); }));
    sh.open();
  }

  function startLobby(got) {
    S.cfg = got.cfg; S.poker = got.poker; S.t0 = Date.now();
    el.menu.addEventListener('click', openMenu);
    el.signIn.addEventListener('click', signIn);
    el.how.addEventListener('click', function (ev) { ev.preventDefault(); openHow(); });
    if (!S.poker.open) {
      el.card.hidden = el.book.hidden = true;
      txt(el.note, 'The tables are not open yet. The casino and the trading screen are.');
      paintWallet();
      return;
    }
    startChat();
    if (window.ConfettiNames && S.poker.names) { NAMES = window.ConfettiNames.create({ url: S.poker.names, chainId: S.poker.chainId }); NAMES.onChange(paint); }
    S.lv = S.poker.levels.map(function (level) { return { level: level, lobby: null, conf: null, mine: [], seats: [] }; });
    S.tv = S.poker.tourneys.map(function (room) { return { room: room, lobby: null, conf: null, seats: [], waited: {} }; });
    S.hint = lsGet('confetti.poker.in') === '1';
    /* before any room has answered: the card unprinted, the stocks of the book at about their height */
    buildCard();
    el.tix = h('div', 'pk-tix'); el.tfacts = h('p', 'pk-facts'); 
    el.tours.hidden = !S.tv.length;
    el.thead = head('Tournaments'); el.tnote = el.thead._note;
    add(el.tours, [el.thead, el.tfacts, el.tix]);
    el.tix.style.minHeight = S.tv.length * 69 + 'px';
    el.stakes.style.minHeight = S.lv.length * 80 + 'px';
    WALLET.onChange(setWho);
    setTimeout(function () { var done = function () { S.asked = true; if (!S.who) lsSet('confetti.poker.in', null); paintWallet(); paint(); }; WALLET.restore().then(done, done); }, 250);
    paintWallet();
    function round() { if (document.hidden) return; S.lv.forEach(readLevel); S.tv.forEach(readRoom); if (S.who) { readBalance(); readSeats(); } }
    round();
    setInterval(round, 5000);
    setTimeout(paint, 4050);
    /* a wallet waiting in a queue: its room is read every two seconds, so the start is seen at once */
    setInterval(function () { if (document.hidden || !S.who) return; S.tv.forEach(function (r) { if ((r.seats || []).some(function (s) { return s.state === 'queue'; })) { readRoom(r); readRoomSeats(r); } }); }, 2000);
    /* back from another tab: the lines may take a new order and size */
    document.addEventListener('visibilitychange', function () { if (!document.hidden && S.ready) rank(); round(); });
    window.addEventListener('pageshow', function (ev) { if (ev.persisted) round(); });
    window.addEventListener('resize', fitName);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitName);
  }
  function boot() {
    el.root = $('pkLobby');
    if (!el.root) return;                     /* the table page loads this file for the shared part only */
    ['menu:pkMenu', 'signIn:pkSignIn', 'w:pkW', 'bal:pkBal', 'say:pkSay', 'stakes:pkStakes', 'how:pkHow', 'tours:pkTours', 'lede:pkLede', 'card:pkCard', 'note:pkElse', 'book:pkBook', 'rules:pkRules', 'dealt:pkDealt']
      .forEach(function (p) { var kv = p.split(':'); el[kv[0]] = $(kv[1]); });
    el.root.classList.add('is-blank');
    loadConfig().then(startLobby);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
