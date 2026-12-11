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
  var PAPERS = ['Kraft', 'Manila', 'Linen', 'Vellum', 'Bond', 'Ledger', 'Laid', 'Wove', 'Cotton', 'Bristol', 'Onionskin', 'Parchment'];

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
  function tableName(level, n) { return PAPERS[(2 * level.i + Number(n) - 1) % PAPERS.length]; }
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
    out.private = p.private !== false;                /* the owner's switch: "private": false = no private games on the pages */
    out.autocash = p.autocash !== false;              /* the owner's switch: "autocash": false = no auto cash-out on the pages */
    out.chat = p.chat !== false;                     /* the owner's switch: "chat": false in config.json = no chat anywhere */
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
     (the owner, 2026-12-10: "forced to stand up for no reason": a seat's page has 15 s to sign its deal-in and checks
     the hand on chain first; one stalled public endpoint with no time limit cost a player three hands in four minutes.)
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
     sessionStorage: one tab's, gone when it closes, and it comes back after a reload of the same tab. (An earlier
     build kept these in localStorage, which every page of the site can read: what it left there is moved here once
     and taken away.) ---- */
  function ssGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { /* storage blocked: the key lives as long as the page */ } }
  function storeKey(poker, level, account) { return 'confetti.poker.' + poker.chainId + '.' + level.contract + '.' + String(account).toLowerCase(); }
  var STORE = {
    get: function (poker, level, account) {
      var k = storeKey(poker, level, account), old = lsGet(k);
      /* a seat's key outlives the tab WHILE THE SEAT IS HELD (kept by set below): a phone that drops the tab in the background
         (the home button) comes back with an empty sessionStorage, and without its key the seat could only be cashed out
         (a friend's phone, 2026-12-06: 'the back to your seat button did nothing'). With no seat the key is the tab's alone. */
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
    /* the owner, 2026-12-06, on the house line here: "this will freak people out don't": the lobby and the table say the count; who runs them is in the Dealers sheet */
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

  /* ========================================= the lobby ========================================= */
  var S = { poker: null, cfg: null, lv: [], tv: [], who: null, bal: null, balFor: '', busy: '' };
  var el = {};

  function paintWallet() {
    var who = S.who, known = !!who && S.bal != null && S.balFor === who.account;
    el.w.hidden = !who; el.signIn.hidden = !!who || !S.poker || !S.poker.open;
    txt(el.bal, known ? usd(S.bal) : '$—');
    txt(el.signIn, S.busy || 'Sign in');
    el.signIn.disabled = !!S.busy;
    paintWithdraw();
  }
  /* the owner, 2026-12-06: 'and then a withdraw button on the main poker page': what this wallet has on tables, back
     to the wallet from here (it opens that table's Cash out); with nothing on a table it says where the money is */
  function onTables() {
    var out = [];
    S.lv.forEach(function (l) { (l.seats || []).forEach(function (s) { out.push({ level: l.level, table: s.table, stack: BigInt(s.stack || '0') }); }); });
    return out;
  }
  function paintWithdraw() {
    if (!el.w || !el.w.parentNode) return;
    var k = document.getElementById('pkWd');
    if (!k) {
      k = h('button', 'pk-key pk-wd', 'Withdraw'); k.id = 'pkWd'; k.type = 'button';
      k.addEventListener('click', function () {
        var seats = onTables();
        if (seats.length) { location.href = 'poker-table.html?s=' + encodeURIComponent(seats[0].level.id) + '&t=' + seats[0].table + '&cash=1'; return; }
        txt(el.say, 'Nothing to withdraw: you have no money on a table.' + (S.bal != null ? ' Your ' + usd(S.bal) + ' is already in your wallet.' : ' Your money is already in your wallet.'));
      });
      el.w.parentNode.insertBefore(k, el.w.nextSibling);
    }
    k.hidden = !S.who;
    var total = onTables().reduce(function (t, s) { return t + s.stack; }, 0n), w = total > 0n ? 'Withdraw ' + usd(total) : 'Withdraw';
    if (k.textContent !== w) k.textContent = w;
    k.classList.toggle('pk-dark', total > 0n);
  }
  function readBalance() {
    var who = S.who, lv = S.lv.concat(S.tv).filter(function (l) { return l.conf; })[0];
    if (!who || !lv) return;
    usdcOf(readerOf(S.poker), lv.conf.usdc, who.account).then(function (v) {
      if (!S.who || S.who.account !== who.account) return;
      S.bal = v; S.balFor = who.account; paintWallet();
    }, function () { /* the number already read stays; with none, the dash stays */ });
  }
  function readSeats() {
    var who = S.who;
    S.lv.forEach(function (l) {
      if (!who) { l.mine = []; return; }
      getJson(l.level.http + '/player/' + who.account).then(function (p) { l.mine = (p.seats || []).map(function (s) { return s.table; }); l.seats = (p.seats || []).filter(function (s) { return !s.leaving; }); paintLevel(l); paintWallet(); }, function () { /* the list stands without it */ });
    });
    S.tv.forEach(readRoomSeats);
  }
  function setWho(who) {
    var same = who && S.who && who.account === S.who.account;
    S.who = who;
    if (!same) { S.bal = null; S.balFor = ''; }
    paintWallet();
    if (who) { readBalance(); readSeats(); } else { S.lv.forEach(function (l) { l.mine = []; l.seats = []; paintLevel(l); }); S.tv.forEach(function (r) { r.seats = []; }); paintTours(); }
  }
  function signIn() {
    if (S.busy) return;
    txt(el.say, ''); S.busy = 'Opening…'; paintWallet();
    WALLET.connect({ onStep: function (step, name) { S.busy = step === 'chain' ? 'Switching network…' : 'Confirm in ' + name + '…'; paintWallet(); } }).then(function (who) {
      S.busy = ''; paintWallet();
      if (who && who.say) txt(el.say, who.say);
    }, function (e) { S.busy = ''; paintWallet(); txt(el.say, e && e.plain ? e.message : 'The wallet did not connect. Try again.'); });
  }

  function dots(n, of) { var d = h('span', 'pk-dots'); d.setAttribute('aria-hidden', 'true'); for (var i = 0; i < (of || 6); i++) add(d, h('u', i < n ? 'on' : null)); return d; }
  function paintLevel(l) {
    var box = l.box, lob = l.lobby, lev = l.level;
    box.textContent = '';
    /* a room being closed (config.json "closing": true): shown only to a wallet that still has a seat there, so it can cash out */
    box.hidden = !!lev.closing && !(l.mine || []).length;
    if (box.hidden) return;
    if (!lob) {
      add(box, [h('h2', 'pk-label', lev.name || 'Tables'), h('p', 'pk-note', l.failed ? [h('b', null, 'These tables are not answering'), 'Trying again in a moment.'] : 'Looking for tables…')]);
      return;
    }
    var st = stakes(lob.smallBlind, lob.bigBlind), buy = 'Buy in ' + usdTrim(lob.minBuyIn) + ' to ' + usdTrim(lob.maxBuyIn);
    var href = 'poker-table.html?s=' + encodeURIComponent(lev.id);
    /* several rooms: the group word (Micro, Low, ...) once over its run of rooms, not over every room */
    var word = lev.name || levelWord(lob.bigBlind), prev = S.lv.slice(0, S.lv.indexOf(l)).filter(function (x) { return x.lobby && !x.box.hidden; }).pop();
    if (!prev || (prev.level.name || levelWord(prev.lobby.bigBlind)) !== word) add(box, h('h2', 'pk-label', word));
    var tables = (lob.tables || []).filter(function (t) { return !t.closed; }).sort(function (a, b) { return a.table - b.table; });
    var seatedHere = (l.mine || []).length > 0;
    /* the main key: a seat at an active table that has one open (the server chooses the table when you sit) */
    var play = link('pk-key pk-dark pk-play', [h('span', 'pk-t', [h('b', null, (seatedHere ? 'Back to your seat' : 'Play ' + st)), h('i', null, seatedHere ? tableName(lev, l.mine[0]) + ' · ' + st : buy)]), h('span', 'pk-go', '→')],
      seatedHere ? href + '&t=' + l.mine[0] : href + '&play=1');
    play.setAttribute('aria-label', seatedHere ? 'Back to your seat at ' + tableName(lev, l.mine[0]) : 'Play ' + st + ': sit at an active table with an open seat');
    /* the owner, 2026-12-06: "you make it look like 2 tables": one table = ONE row, Play with its Watch key beside it;
       several tables = the Play key, then one slim row per table under its own name (never the stake again) */
    var one = tables.length === 1 && !seatedHere && tables[0].free > 0 && lob.tableChoice === false;
    if (one) {
      var t1 = tables[0], w1 = link('pk-key pk-watch1', [dots(t1.seated), h('b', null, 'Watch'), h('i', null, t1.seated + ' of 6')], href + '&t=' + t1.table);
      w1.setAttribute('aria-label', 'Watch ' + tableName(lev, t1.table) + ', ' + st + ', ' + t1.seated + ' of 6 seated');
      add(box, h('div', 'pk-one', [play, w1]));
    } else add(box, play);
    (one ? [] : tables).forEach(function (t) {
      var full = t.free === 0, mine = (l.mine || []).indexOf(t.table) >= 0;
      var word = mine ? 'Your seat' : full ? 'Full' : lob.tableChoice === false ? 'Watch' : 'Sit';
      var a = link('pk-key pk-trow' + (full && !mine ? ' pk-full' : '') + (mine ? ' pk-mine' : ''), [
        h('span', 'pk-t', [h('b', null, tableName(lev, t.table))]),
        h('span', 'pk-s', [dots(t.seated), h('i', null, t.seated + ' of 6')]),
        h('span', 'pk-go', word)], href + '&t=' + t.table);
      a.setAttribute('aria-label', tableName(lev, t.table) + ', ' + st + ', ' + t.seated + ' of 6 seated. ' + word);
      add(box, a);
    });
    /* a private game at this stake: an invite-only table of its own (the server says whether it has them) */
    if (S.poker.private && l.conf && l.conf.private === true) {
      var pg = link('pk-key pk-trow pk-priv', [h('span', 'pk-t', [h('b', null, 'Private game'), h('i', null, 'Invite friends to a table of your own · ' + st)]), h('span', 'pk-go', 'Start')], href + '&private=new');
      pg.setAttribute('aria-label', 'Start a private game at ' + st + ': an invite-only table');
      add(box, pg);
      if (lob.privateGames > 0) add(box, h('p', 'pk-sub pk-privcount', lob.privateGames === 1 ? '1 private game is being played.' : lob.privateGames + ' private games are being played.'));
    }
    /* who deals these tables: the plain line, from the dealers each table names (the table's Menu lists them) */
    var sets = tables.map(function (t) { return dealtBy(t.dealers, S.poker); }).filter(Boolean);
    var lastShown = S.lv.filter(function (x) { return !x.box.hidden; }).pop() === l;
    if (lastShown && sets.length && sets.every(function (x) { return x === sets[0]; })) {
      var bf = h('a', 'pk-plain', 'Powered by Blockfront \u203a'); bf.href = 'blockfront.html';
      add(box, h('p', 'pk-note pk-dealt', [sets[0] + '. ', bf]));
    }
  }
  function readLevel(l) {
    getJson(l.level.http + '/lobby').then(function (lob) { l.lobby = lob; l.failed = false; paintLevel(l); }, function () { l.fails = (l.fails || 0) + 1; if (!l.lobby || l.fails > 2) { l.lobby = null; l.failed = true; paintLevel(l); } });
    if (!l.conf) getJson(l.level.http + '/config').then(function (c) { if (String(c.contract).toLowerCase() === l.level.contract && isAddr(c.usdc)) { l.conf = c; readBalance(); } }, function () { /* asked again with the next round */ });
  }

  /* ========================================= tournaments: open queues =========================================
     config.json's poker.tournaments names the tournament rooms. A room's GET /lobby lists its levels: ONE CARD A LEVEL.
     The price on a card is the whole amount a player pays; the prizes are what the full table plays for; the seats are
     those of the level's open queue (the tournament starts in the moment its last seat is taken). A wallet that sits
     in a queue reads "You're in" on its card, with the key that gives the seat back. Like every key of the lobby these
     are links to the table page, which holds the seat's key and does the signing. */
  function tourHref(r, extra) { return 'poker-table.html?s=' + encodeURIComponent(r.room.id) + (extra || ''); }
  function clockWord(sec) { var d = new Date(sec * 1000), far = Math.abs(d.getTime() - Date.now()) > 20 * 3600000; return (far ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] + ' ' : '') + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function tourCard(r, lv) {
    var price = big(lv.price), q = lv.queue, n = q ? Number(q.entered) || 0 : 0, seats = Number(lv.seats) || 6, event = Number(lv.startAt) > 0;
    var mine = (r.seats || []).filter(function (s) { return s.state === 'queue' && s.level === lv.level; })[0] || null;
    var priceWord = price > 0n ? usdTrim(price) : 'Free', seatWord = event ? n + ' seated' : n + ' of ' + seats + ' seated';
    var card = h('section', 'pk-tcard' + (mine ? ' is-mine' : ''));
    card.setAttribute('aria-label', 'Tournament, ' + priceWord + ', ' + seatWord + '. ' + prizeWords(lv.prizes));
    add(card, h('div', 'pk-tc-a', [h('span', 'pk-tc-price', [h('b', null, priceWord), price > 0n ? h('i', null, 'entry') : null]), h('span', 'pk-tc-seats', [seats <= 6 && !event ? dots(n, seats) : null, h('i', null, seatWord)])]));
    var prizes = h('p', 'pk-tc-prizes', prizeNodes(lv.prizes));
    if (event) add(prizes, [h('br'), 'Starts ' + clockWord(Number(lv.startAt))]);
    if (mine) {
      var need = seats - n;
      add(card, [prizes, h('div', 'pk-tc-b', [h('p', 'pk-tc-in', 'You’re in. ' + (event ? 'It starts at ' + clockWord(Number(lv.startAt)) + '.' : need + ' more to start.')),
        link('pk-key', price > 0n ? 'Leave, ' + usdTrim(price) + ' back' : 'Leave', tourHref(r, '&t=' + mine.table + '&leave=1'))])]);
    } else if (!lv.open) add(card, h('div', 'pk-tc-b', [prizes, h('span', 'pk-tc-shut', 'Closed for now')]));
    else add(card, h('div', 'pk-tc-b', [prizes, link('pk-key pk-dark', 'Take a seat', tourHref(r, '&enter=' + lv.level))]));
    return card;
  }
  function paintTours() {
    var box = el.tours; if (!box) return;
    var rooms = S.tv.filter(function (r) { return r.lobby; });
    /* (made again only when something on it changed: a key is never swapped under a finger for nothing) */
    var sig = JSON.stringify(rooms.map(function (r) {
      return [r.room.id, r.lobby.levels.map(function (l) { return [l.level, l.version, l.open, l.price, l.seats, l.prizes, l.startAt, l.queue ? l.queue.entered : 0]; }),
        (r.lobby.running || []).map(function (x) { return [x.tourney, x.left]; }), (r.seats || []).map(function (s) { return [s.table, s.tourney, s.state]; })];
    }));
    if (box._sig === sig) return;
    box._sig = sig; box.textContent = ''; box.hidden = !rooms.length;
    if (!rooms.length) return;
    var grid = h('div', 'pk-tgrid'), watch = [];
    rooms.forEach(function (r) {
      var priceOf = function (level) { var l = r.lobby.levels.filter(function (x) { return x.level === level; })[0]; return l && big(l.price) > 0n ? usdTrim(l.price) : ''; };
      (r.lobby.running || []).forEach(function (x) {
        var mine = (r.seats || []).filter(function (s) { return s.state === 'running' && s.tourney === x.tourney; })[0], pw = priceOf(x.level), left = x.left + ' of ' + x.entered + ' left';
        if (mine) {
          /* a tournament this wallet is playing: the way back to its table comes first */
          var back = link('pk-key pk-dark pk-play', [h('span', 'pk-t', [h('b', null, 'Back to your tournament'), h('i', null, (pw ? pw + ' · ' : '') + left)]), h('span', 'pk-go', '→')], tourHref(r, '&t=' + mine.table));
          add(grid, back);
        } else if (watch.length < 3 && x.tables && x.tables.length) {
          var a = link('pk-key pk-trow', [h('span', 'pk-t', [h('b', null, (pw ? pw + ' ' : '') + 'tournament')]), h('span', 'pk-s', [h('i', null, left)]), h('span', 'pk-go', 'Watch')], tourHref(r, '&t=' + x.tables[0]));
          a.setAttribute('aria-label', 'Watch the ' + (pw ? pw + ' ' : '') + 'tournament being played, ' + left);
          watch.push(a);
        }
      });
    });
    rooms.forEach(function (r) { r.lobby.levels.forEach(function (lv) { add(grid, tourCard(r, lv)); }); });
    add(box, [h('h2', 'pk-label', 'Tournaments'), h('p', 'pk-tsub', 'A tournament starts the moment its last seat is taken. The prizes are paid on chain when it ends.'), grid]);
    if (watch.length) add(box, [h('h3', 'pk-label pk-tnow', 'Being played now'), h('div', 'pk-tgrid', watch)]);
  }
  function readRoom(r) {
    getJson(r.room.http + '/lobby').then(function (lob) {
      if (!lob || lob.tourney !== true || !Array.isArray(lob.levels)) throw new Error('not a tournament room');
      r.lobby = lob; r.fails = 0; paintTours();
    }).catch(function () { r.fails = (r.fails || 0) + 1; if (r.fails > 2) { r.lobby = null; paintTours(); } });
    if (!r.conf) getJson(r.room.http + '/config').then(function (c) { if (String(c.contract).toLowerCase() === r.room.contract && isAddr(c.usdc)) { r.conf = c; readBalance(); } }, function () { /* asked again with the next round */ });
  }
  function readRoomSeats(r) {
    var who = S.who;
    if (!who) { r.seats = []; return; }
    getJson(r.room.http + '/player/' + who.account).then(function (p) {
      if (!S.who || S.who.account !== who.account) return;
      r.seats = (p.seats || []).filter(function (s) { return s.state === 'queue' || s.state === 'running'; });
      /* THE START: a queue this page saw its wallet wait in is a tournament now: its table opens by itself */
      r.seats.forEach(function (s) {
        if (s.state === 'queue') r.waited[s.tourney] = true;
        else if (r.waited[s.tourney] && !S.going) { S.going = true; location.href = tourHref(r, '&t=' + s.table); }
      });
      paintTours();
    }, function () { /* the cards stand without it */ });
  }

  var MENU = null, HOW = null;
  /* THE ROOM FOR EVERYONE, read here on a socket of its own (writing is at a table, where the page is signed in) */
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
    var sh = (HOW || (HOW = sheet('How'))).set('Verifying a hand\u2019s fairness');
    add(sh.body, [h('p', 'pk-sub', 'Every hand that is played is settled on HyperEVM, with the cards it was dealt and every bet in it.'),
      h('ul', 'pk-steps', [h('li', 'is-ok', 'The shuffle of a hand is locked before its first card is dealt.'), h('li', 'is-ok', 'When the hand is over the page deals that deck again and compares every card you were shown.'),
        h('li', 'is-ok', 'At the table, open Menu and press Verify this hand\u2019s fairness to see it for any hand you played.')])]);
    add(sh.foot, btn('sm-btn', 'Close', function () { sh.close(); }));
    sh.open();
  }

  function startLobby(got) {
    S.cfg = got.cfg; S.poker = got.poker;
    el.menu.addEventListener('click', openMenu);
    el.signIn.addEventListener('click', signIn);
    el.how.addEventListener('click', function (ev) { ev.preventDefault(); openHow(); });
    if (!S.poker.open) {
      add(el.stakes, h('p', 'pk-note', [h('b', null, 'Opening soon'), 'The tables are not open yet. The casino and the trading screen are.']));
      paintWallet();
      return;
    }
    startChat();
    if (window.ConfettiNames && S.poker.names) NAMES = window.ConfettiNames.create({ url: S.poker.names, chainId: S.poker.chainId });
    S.lv = S.poker.levels.map(function (level) { var l = { level: level, lobby: null, conf: null, mine: [], box: h('section') }; add(el.stakes, l.box); paintLevel(l); return l; });
    S.tv = S.poker.tourneys.map(function (room) { return { room: room, lobby: null, conf: null, seats: [], waited: {} }; });
    if (S.tv.length && el.lede && el.lede.firstChild && el.lede.firstChild.nodeType === 3) el.lede.firstChild.nodeValue = 'Hold’em tournaments and cash tables. Players against players, six seats. Every hand is settled on chain, and you can ';
    WALLET.onChange(setWho);
    setTimeout(function () { WALLET.restore().then(function () { paintWallet(); }); }, 250);
    paintWallet();
    function round() { if (document.hidden) return; S.lv.forEach(readLevel); S.tv.forEach(readRoom); if (S.who) { readBalance(); readSeats(); } }
    round();
    setInterval(round, 5000);
    /* a wallet waiting in a queue: its card is read every two seconds, so the start is seen at once */
    setInterval(function () { if (document.hidden || !S.who) return; S.tv.forEach(function (r) { if ((r.seats || []).some(function (s) { return s.state === 'queue'; })) { readRoom(r); readRoomSeats(r); } }); }, 2000);
    document.addEventListener('visibilitychange', round);
    window.addEventListener('pageshow', function (ev) { if (ev.persisted) round(); });
  }
  function boot() {
    el.root = $('pkLobby');
    if (!el.root) return;                     /* the table page loads this file for the shared part only */
    ['menu:pkMenu', 'signIn:pkSignIn', 'w:pkW', 'bal:pkBal', 'say:pkSay', 'stakes:pkStakes', 'how:pkHow', 'tours:pkTours', 'lede:pkLede'].forEach(function (p) { var kv = p.split(':'); el[kv[0]] = $(kv[1]); });
    loadConfig().then(startLobby);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
