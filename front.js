/* confetti_ — front.js
   The front page (index.html) and the casino floor (casino.html): who is here, what their wallet holds, and the menu.
   The doors and the game keys are plain links in the page; this script draws none of them.

   What it does, and nothing else:
   - signs a visitor in. Today that is "connect a wallet", done by gamewallet.js (the game pages' own connector: it finds
     the wallets, shows the sheet, connects, moves the wallet to HyperEVM, and remembers the wallet picked the site's own
     way, confetti.wallet). All of it sits behind SIGN_IN below, the one piece to replace when account sign-in arrives;
   - a wallet connected before (here, on the trading screen or on a game page) is found quietly on load, so the page
     opens signed in;
   - reads that wallet's USDC on HyperEVM from the chain (config.json rpcUrl, contracts.usdc; balanceOf, as the game
     pages read it) and shows it. Until the chain has answered the number is a dash, never a guess;
   - the Menu sheet (gamewallet.js's sheet, Simple's .sm-menu rows): the site's pages.
   It never sends a transaction, and it holds no numbers of its own.

   Links that used to open the trading screen at the site's root still do: confetti.trade/#BTC and /?demo=1 go on to
   trade.html. confetti.trade/?ref=CODE is kept the way every page keeps it (confetti.ref) for the trading screen. */
(function () {
  'use strict';

  var PAGE = '';
  var OFFICIAL_RPC = 'https://rpc.hyperliquid.xyz/evm';
  var GW = window.ConfettiGameWallet || null;       /* gamewallet.js */
  var S = { cfg: null, who: null, bal: null, balFor: '', balErr: false, busy: '', seq: 0 };
  var el = {};

  /* ---- small things ---- */
  function $(id) { return document.getElementById(id); }
  function add(n, kids) {
    (Array.isArray(kids) ? kids : [kids]).forEach(function (k) { if (k == null || k === false) return; n.appendChild(typeof k === 'object' ? k : document.createTextNode(String(k))); });
    return n;
  }
  function h(tag, cls, kids) { var n = document.createElement(tag); if (cls) n.className = cls; if (kids != null) add(n, kids); return n; }
  function btn(cls, kids, fn) { var b = h('button', cls, kids); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
  function txt(n, s) { if (n && n.textContent !== s) n.textContent = s; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function isAddr(a) { return /^0x[0-9a-fA-F]{40}$/.test(String(a || '')); }
  function short(a) { return a.slice(0, 6) + '…' + a.slice(-4); }
  /* six-decimal USDC as dollars and cents, cut (never rounded up) */
  function usd(units) {
    var cents = units / 10000n, whole = (cents / 100n).toString(), c = (cents % 100n).toString();
    return '$' + whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + (c.length < 2 ? '0' + c : c);
  }

  /* ---- links to the site's root that meant the trading screen ---- */
  function oldLinks() {
    var q = null;
    try { q = new URLSearchParams(location.search); } catch (e) { q = null; }
    var asked = q && (q.get('demo') || q.get('mode') || q.get('levels') || q.get('onetap'));
    if (!asked && !(location.hash && location.hash.length > 1)) return false;
    try { location.replace('trade.html' + location.search + location.hash); } catch (e) { return false; }
    return true;
  }
  /* ?ref=CODE on any page: kept for the trade page, which passes the referrer on the first fill (as landing.js keeps it) */
  function captureRef() {
    try {
      var code = new URLSearchParams(location.search).get('ref');
      if (code && /^[a-z0-9_]{3,16}$/.test(code.trim().toLowerCase())) localStorage.setItem('confetti.ref', code.trim().toLowerCase());
    } catch (e) { /* storage blocked */ }
  }

  /* ==========================================================================================================
     SIGN_IN: the one piece to replace when account sign-in (passkey / email) arrives.
     Today: a wallet, through gamewallet.js. The rest of this file knows only these four calls and the shape
     { account: '0x…', name: 'MetaMask', say: '' } (say: plain words when something needs telling).
       SIGN_IN.provider()          the wallet itself, for Add money (addmoney.js asks it for HyperEVM and the HYPE swap)
       SIGN_IN.ready(cfg)          once, with config.json
       SIGN_IN.restore()        -> Promise<who | null>   quietly, nothing opens
       SIGN_IN.signIn(o)        -> Promise<who | null>   a press; o.always: offer the choice again; o.onStep(words)
       SIGN_IN.signOut()           forget who is here (this page only, as on the game pages)
       SIGN_IN.onChange(fn)        fn(who | null) when the wallet itself changes account or is locked
     ========================================================================================================== */
  var SIGN_IN = (function () {
    var eth = null, changed = null, subscribed = [];
    function watch(p) {
      if (subscribed.indexOf(p) >= 0 || typeof p.on !== 'function') return;
      subscribed.push(p);
      p.on('accountsChanged', function (accounts) {
        if (p !== eth || !changed) return;
        if (!accounts || !accounts.length || !isAddr(accounts[0])) { eth = null; changed(null); }
        else changed({ account: accounts[0], name: GW.nameOf(p), say: '' });
      });
    }
    function take(r) {
      if (!r || !isAddr(r.account)) return null;
      eth = r.eth; watch(eth);
      return { account: r.account, name: r.name || 'Wallet', say: r.say || '' };
    }
    return {
      ok: function () { return !!GW; },
      ready: function (cfg) { if (GW) GW.init(cfg); },
      restore: function () { return GW ? GW.restore().then(take, function () { return null; }) : Promise.resolve(null); },
      signIn: function (o) {
        o = o || {};
        if (!GW) return Promise.reject(Object.assign(new Error('The wallet part of this page did not load. Reload the page.'), { plain: true }));
        return GW.connect({
          always: !!o.always, note: o.note || 'Pick the wallet to sign in with. It is the one you trade and play from.',
          onStep: function (step, name) { if (o.onStep) o.onStep(step === 'chain' ? 'Switching to HyperEVM…' : 'Confirm in ' + name + '…'); }
        }).then(take);
      },
      signOut: function () { eth = null; },
      provider: function () { return eth; },
      onChange: function (fn) { changed = fn; }
    };
  })();

  /* ---- the wallet's USDC, from the chain ---- */
  function rpcUrls() {
    var u = S.cfg && /^https:\/\//.test(String(S.cfg.rpcUrl || '')) ? String(S.cfg.rpcUrl) : '';
    return u && u !== OFFICIAL_RPC ? [u, OFFICIAL_RPC] : [OFFICIAL_RPC];
  }
  function call(url, to, data) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null, timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 10000) : null;
    var opt = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: to, data: data }, 'latest'] }) };
    if (ctrl) opt.signal = ctrl.signal;
    return fetch(url, opt).then(function (r) { if (!r.ok) throw new Error('rpc ' + r.status); return r.json(); }).then(function (j) {
      /* a balance is one 32-byte word; anything else (an error, an empty answer) is no answer */
      if (!j || j.error || !/^0x[0-9a-fA-F]{64}$/.test(String(j.result || ''))) throw new Error('rpc answer');
      return BigInt(j.result);
    }).finally(function () { if (timer) clearTimeout(timer); });
  }
  function readBalance() {
    var who = S.who, usdc = S.cfg && S.cfg.contracts ? S.cfg.contracts.usdc : '';
    if (!who) return Promise.resolve();
    if (!isAddr(usdc)) { S.balErr = true; paint(); return Promise.resolve(); }      /* config.json did not load: no number */
    var a = who.account, data = '0x70a08231' + '000000000000000000000000' + a.slice(2).toLowerCase();       /* balanceOf(address) */
    var urls = rpcUrls();
    return call(urls[0], usdc, data).catch(function (e) { if (urls[1]) return call(urls[1], usdc, data); throw e; }).then(function (v) {
      if (!S.who || S.who.account !== a) return;
      S.bal = v; S.balFor = a; S.balErr = false; paint();
    }, function () {
      if (!S.who || S.who.account !== a) return;
      S.balErr = true; paint();            /* the number already read stays; with none, the dash stays */
    });
  }

  /* ---- who is here ---- */
  function setWho(who) {
    if (who && S.who && who.account.toLowerCase() === S.who.account.toLowerCase()) { S.who.name = who.name; addUse(); paint(); return; }
    S.who = who; S.bal = null; S.balFor = ''; S.balErr = false;
    addUse();
    paint();
    if (who) readBalance();
  }
  function say(text) { txt(el.say, text || ''); txt(el.sayIn, text || ''); }
  /* resolves with who signed in, or null (closed, refused: the words are on the page) */
  function signIn(always, note) {
    if (S.busy) return Promise.resolve(null);
    say('');
    S.busy = 'Opening…'; paint();
    return SIGN_IN.signIn({ always: !!always, note: note, onStep: function (words) { S.busy = words; paint(); } }).then(function (who) {
      S.busy = '';
      if (who) { setWho(who); if (who.say) say(who.say); } else paint();
      return who || null;
    }, function (e) {
      S.busy = ''; paint();
      say(e && e.plain ? e.message : 'The wallet did not connect. Try again.');
      return null;
    });
  }
  function signOut() { SIGN_IN.signOut(); say(''); setWho(null); }

  /* ---- Add money: the coin list opens right here (addmoney.js), each coin with an address made for this wallet.
     Without addmoney.js or ethers the key goes on to the coin flip page's own sheet, as it did before. ---- */
  var ADD_NOTE = 'Your add-money address is made for your wallet, so sign in first.';
  function addApi() { return window.ConfettiAdd && window.ConfettiAdd.ok() ? window.ConfettiAdd : null; }
  function addWith() { return S.who ? { account: S.who.account, eth: SIGN_IN.provider(), cfg: S.cfg, onDone: addDone } : null; }
  function addUse() { var A = addApi(); if (A) A.use(addWith()); }
  function addDone(words) { say(words || ''); readBalance(); }
  function openAdd() {
    var A = addApi(), o = addWith();
    if (A && o && A.open(o)) return;
    location.href = 'flip.html?add=1';
  }
  /* the wallet chooser goes back one step in the history as it closes: the add sheet opens once that has happened */
  function afterSheets(fn) {
    var st = null;
    try { st = history.state; } catch (e) { st = null; }
    if (!(st && st.gwSheet)) { setTimeout(fn, 0); return; }
    var done = false, t = 0, go = function () { if (done) return; done = true; window.removeEventListener('popstate', go); clearTimeout(t); setTimeout(fn, 30); };
    t = setTimeout(go, 700);
    window.addEventListener('popstate', go);
  }
  /* a visitor's Add money: sign in first (the address is made for the wallet), then the coin list */
  function addPress() {
    if (S.busy) return;
    if (S.who) { openAdd(); return; }
    signIn(false, ADD_NOTE).then(function (who) { if (!who) return; if (!who.say) say(''); afterSheets(openAdd); });
    if (S.busy) say('Sign in first: the address is made for your wallet.');
  }

  /* ---- paint ---- */
  function paint() {
    var who = S.who, known = !!who && S.bal != null && S.balFor === who.account;
    var bal = known ? usd(S.bal) : '$—';
    el.root.setAttribute('data-state', who ? 'in' : 'out');
    if (el.signIn) {
      txt(el.signIn, S.busy || 'Sign in');
      el.signIn.disabled = !!S.busy; el.signIn.classList.toggle('is-busy', !!S.busy);
    }
    if (el.addOut) el.addOut.disabled = !!S.busy;
    if (el.bal) {
      txt(el.bal, bal);
      if (PAGE === 'front') el.bal.className = 'fd-bal' + (bal.length > 13 ? ' is-longer' : bal.length > 10 ? ' is-long' : '');
    }
    if (PAGE === 'front') {
      txt(el.addr, who ? short(who.account) : '');
      if (el.addr && who) el.addr.title = who.account;
      txt(el.balSub, !who ? '' : known ? (S.bal > 0n ? 'USDC, ready to play' : 'USDC. Add money to start.') : S.balErr ? 'The chain did not answer. Trying again.' : 'Reading your USDC…');
      txt(el.where, who ? 'Where do you want to spend it?' : 'Where to?');
    }
    if (el.w) el.w.hidden = !who;
  }

  /* ---- the menu ---- */
  var MENU = null;
  var PAGES = [['Perps', 'coins, up or down', 'trade.html'], ['Poker', 'tournaments, cash tables', 'poker.html'], ['Casino', 'the ten games', 'casino.html'], ['Sportsbook', 'NFL, NBA, NHL and more', 'sports.html'], ['Portfolio', 'your trades', 'portfolio.html'],
    ['$FETTI', '', 'confetti.html'], ['Leaderboard', 'top traders', 'leaderboard.html'], ['Docs', '', 'docs.html']];
  function openMenu() {
    if (!GW) return;
    var sh = MENU || (MENU = GW.sheet('Menu', 'fd-menu')), who = S.who;
    function later(fn) { return function () { sh.close(); setTimeout(fn, 200); }; }
    txt(sh.title, 'Menu'); sh.body.textContent = ''; sh.foot.textContent = '';
    if (who) {
      add(sh.body, h('div', 'sm-who', [h('b', null, who.name + ' connected'), h('i', null, who.account),
        h('div', 'sm-links', [btn('sm-link', 'Switch wallet', later(function () { signIn(true); })), btn('sm-link', 'Disconnect', later(signOut))])]));
    }
    var list = h('div', 'sm-menu');
    if (!who) add(list, btn(null, ['Sign in', h('i', null, 'connect your wallet')], later(function () { signIn(false); })));
    PAGES.forEach(function (p) {
      if (p[2] === 'sports.html' && !sportsOn()) return;
      if (p[2] === 'poker.html' && !pokerOn()) return;
      var a = h('a', null, [p[0], h('i', null, (PAGE === 'casino' && p[2] === 'casino.html') ? 'here' : p[1] || '›')]);
      a.href = p[2];
      if (PAGE === 'casino' && p[2] === 'casino.html') a.setAttribute('aria-current', 'page');
      add(list, a);
    });
    add(sh.body, list);
    sh.open();
  }
  /* the Poker door: "Opening soon" and no link until config.json says poker is open (poker.open true and a level with a
     server and a contract); then the same card becomes a key that leads to the lobby */
  function pokerOn() {
    var p = S.cfg && S.cfg.poker;
    return !!p && p.open === true && Array.isArray(p.levels) && p.levels.some(function (l) { return l && /^https?:\/\//.test(String(l.server || '')) && isAddr(l.contract) && !/^0x0{40}$/.test(l.contract); });
  }
  function pokerDoor() {
    var d = $('fdPoker');
    if (!d || !pokerOn() || d.tagName === 'A') return;
    var a = document.createElement('a');
    a.className = 'fd-door is-casino'; a.id = 'fdPoker'; a.href = 'poker.html';
    while (d.firstChild) a.appendChild(d.firstChild);
    var pill = a.querySelector('.fd-pill'); if (pill) pill.textContent = (S.cfg.poker.tournaments || []).length ? 'Tournaments · cash tables' : 'Cash tables';
    a.appendChild(h('span', 'fd-go', '›')).setAttribute('aria-hidden', 'true');
    d.parentNode.replaceChild(a, d);
  }

  /* the sportsbook is on the site once config.json names its contract (as the trading screen decides it) */
  function sportsOn() {
    var a = S.cfg && S.cfg.contracts ? String(S.cfg.contracts.sportsbook || '') : '';
    return !S.cfg || (isAddr(a) && !/^0x0{40}$/.test(a));
  }

  /* ---- start ---- */
  function start(cfg) {
    S.cfg = cfg;
    if (el.sports) el.sports.hidden = !sportsOn();
    pokerDoor();
    SIGN_IN.ready(cfg);
    SIGN_IN.onChange(function (who) { say(''); setWho(who); });
    /* a wallet connected before: asked quietly once the wallets have had a moment to say they are here */
    setTimeout(function () {
      SIGN_IN.restore().then(function (who) { if (who && !S.who) setWho(who); else paint(); }, function () { paint(); });
    }, 250);
    setInterval(function () { if (S.who && !document.hidden) readBalance(); }, 10000);
    document.addEventListener('visibilitychange', function () { if (S.who && !document.hidden) readBalance(); });
    window.addEventListener('pageshow', function (ev) { if (ev.persisted && S.who) readBalance(); });
  }
  function boot() {
    el.root = $('fdRoot');
    if (!el.root) return;
    PAGE = el.root.getAttribute('data-page') || '';
    if (PAGE === 'front' && oldLinks()) return;
    captureRef();
    ['menu:fdMenu', 'signIn:fdSignIn', 'say:fdSay', 'sayIn:fdSayIn', 'addr:fdAddr', 'bal:fdBal', 'balSub:fdBalSub', 'copy:fdCopy', 'where:fdWhere', 'w:fdW', 'sports:fdSports', 'add:fdAdd', 'addOut:fdAddOut']
      .forEach(function (p) { var kv = p.split(':'); el[kv[0]] = $(kv[1]); });
    if (el.menu) el.menu.addEventListener('click', openMenu);
    if (el.signIn) el.signIn.addEventListener('click', function () { signIn(false); });
    if (el.addOut) el.addOut.addEventListener('click', addPress);
    /* the wallet's Add money: the sheet here once the page has its config; until then (or without addmoney.js) the link stands */
    if (el.add) el.add.addEventListener('click', function (ev) { if (!addApi() || !S.cfg || !S.who) return; ev.preventDefault(); openAdd(); });
    if (el.copy) el.copy.addEventListener('click', function () { if (S.who && GW) GW.copyText(S.who.account, el.copy); });
    /* a browser that may hold a connected wallet: the opening waits a blink for it instead of showing "Sign in" and jumping */
    if (PAGE === 'front' && SIGN_IN.ok() && (lsGet('confetti.wallet') || window.ethereum)) {
      el.root.setAttribute('data-state', 'wait');
      setTimeout(function () { if (el.root.getAttribute('data-state') === 'wait') paint(); }, 1500);
    }
    fetch('config.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('config'); return r.json(); }).then(start, function () { start(null); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
