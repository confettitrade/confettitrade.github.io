(function () {
  'use strict';

  var PINS = {
    confetti: '0x995b36d7e33680fc6fa1db6fa4dc8e475b5233a2',
    staking: '0x2bf4976eb70cdcc03871ab60977fc4292587ce9a',
    router: '0xb4a9c4e6ea8e2191d2fa5b380452a634fb21240a',
    pair: '0x9cD9b6514f28325c8F18F1c5aBe311D5c737D930',
    whype: '0x5555555555555555555555555555555555555555'
  };
  var ZERO = '0x0000000000000000000000000000000000000000';
  var DEAD = '0x000000000000000000000000000000000000dEaD';
  var CHAIN_ID = 999;
  var RPC_HOSTS = ['rpc.hyperliquid.xyz', 'hyperliquid.drpc.org', 'rpc.purroofgroup.com'];
  var DEFAULT_RPC = 'https://rpc.hyperliquid.xyz/evm', DEFAULT_INFO = 'https://api.hyperliquid.xyz/info';

  var STAKING_ABI = [
    'function stake(uint256 amount)',
    'function activeStakeOf(address user) view returns (uint256)',
    'function warmingOf(address user) view returns (uint256 amount, uint64 activatesAt)'
  ];
  var CONFETTI_ABI = [
    'function balanceOf(address account) view returns (uint256)',
    'function allowance(address owner, address spender) view returns (uint256)',
    'function approve(address spender, uint256 value) returns (bool)'
  ];
  var SWAP_ROUTER_ABI = [
    'function factory() view returns (address)',
    'function WETH() view returns (address)',
    'function swapExactETHForTokensSupportingFeeOnTransferTokens(uint256 amountOutMin, address[] path, address to, address referrer, uint256 deadline) payable'
  ];
  var SWAP_PAIR_ABI = [
    'function factory() view returns (address)',
    'function token0() view returns (address)',
    'function token1() view returns (address)',
    'function getReserves() view returns (uint112 reserve0, uint112 reserve1, uint16 token0FeePercent, uint16 token1FeePercent)',
    'function FEE_DENOMINATOR() view returns (uint256)'
  ];

  var LEVELS = [[0.05, 10], [0.5, 20], [3, 30], [15, 40]];
  var ADD_SHARE = [1, 0.5, 0, 0, 0];
  var HOLD_DAYS = 7, PAY_UTC_MIN = 30, PER_FETTI_DAY = 10, WARM_S = 3600;
  var BUY_ROOM = 0.01;
  var HYPE_KEEP = 20000000000000000n;
  var STALE_S = 3 * 86400;
  var POOL_MS = 15000, ME_MS = 15000, PERKS_MS = 300000, DRAW_MS = 300000;

  var X = {
    cfg: null, demo: false, fx: '', subs: [],
    perks: null, perksAt: 0, perksP: null, perksErr: false,
    draw: null, drawAt: 0, drawP: null,
    pool: null, poolAt: 0, poolP: null, hypeUsd: NaN,
    me: {}, meP: {}, read: null, checked: false, checkP: null
  };

  function E() { return window.ethers; }
  function said(t) { var x = new Error(t); x.plain = t; return x; }
  function low(a) { return String(a || '').toLowerCase(); }
  function same(a, b) { return !!a && !!b && low(a) === low(b); }
  function num(v, d) { if (v == null || v === '' || typeof v === 'boolean') return d; var n = Number(v); return isFinite(n) ? n : d; }
  function fcfg() { var c = X.cfg && X.cfg.fetti; return c && typeof c === 'object' ? c : {}; }
  function sub(name) { var c = fcfg()[name]; return c && typeof c === 'object' ? c : {}; }
  function tell() { X.subs.forEach(function (f) { try { f(); } catch (e) { } }); }
  function now() { return Date.now() / 1000; }
  function hostOk(url) {
    try { var u = new URL(url); return u.protocol === 'https:' && RPC_HOSTS.indexOf(u.hostname) >= 0; } catch (e) { return false; }
  }
  function localPath(p, dflt) { p = String(p || dflt); return /^[a-z0-9_\-]+(\/[a-z0-9_\-]+)*\.json$/i.test(p) ? p : dflt; }
  function raw18(n) { var t = Number(n).toFixed(12); if (t.indexOf('.') >= 0) t = t.replace(/0+$/, '').replace(/\.$/, ''); return E().parseUnits(t || '0', 18); }
  function tok(rawv) { return Number(E().formatUnits(rawv, 18)); }

  function usd(n) { return n == null || !isFinite(n) ? '$—' : '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function usdAbout(n) {
    if (n == null || !isFinite(n)) return '$—';
    return n >= 100 ? '$' + Math.round(n).toLocaleString('en-US') : n >= 10 ? '$' + Math.round(n) : usd(n);
  }
  function fetti(n) {
    if (!isFinite(n)) return '— FETTI';
    var s = n >= 100 ? Math.round(n).toLocaleString('en-US') : n >= 1 ? String(Number(n.toFixed(2))) : String(Number(n.toPrecision(2)));
    return s + ' FETTI';
  }
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function day(ts) { var d = new Date(ts * 1000); return MONTHS[d.getMonth()] + ' ' + d.getDate(); }
  function clock(ts) { var d = new Date(ts * 1000); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

  function v5() { return !!X.cfg && Number(X.cfg.version) >= 5; }
  function on() { return v5() && fcfg().moneyBack === true; }
  function drawOn() { return on() && sub('draw').on === true; }
  function tableOn() { return on() && sub('table').on === true; }

  function cleanLevels(list) {
    if (!Array.isArray(list) || list.length < 1 || list.length > 8) return null;
    var out = [], last = 0, lastPct = 0;
    for (var i = 0; i < list.length; i++) {
      var x = list[i], f = Array.isArray(x) ? num(x[0], NaN) : x && num(x.fetti, NaN), p = Array.isArray(x) ? num(x[1], NaN) : x && num(x.pct != null ? x.pct : x.backPct, NaN);
      if (!(f > last) || !(p > lastPct) || !(p <= 100)) return null;
      out.push({ n: i + 1, fetti: f, pct: p }); last = f; lastPct = p;
    }
    return out;
  }
  function levels() {
    var p = fresh();
    return (p && cleanLevels(p.levels)) || cleanLevels(fcfg().levels) || cleanLevels(LEVELS);
  }
  function levelFor(count) { var n = 0; levels().forEach(function (l) { if (count + 1e-12 >= l.fetti) n = l.n; }); return n; }
  function level(n) { return levels().filter(function (l) { return l.n === n; })[0] || null; }
  function pctOf(n) { var l = level(n); return l ? l.pct : 0; }
  function holdDays() { var p = fresh(); return num(p && p.holdDays, num(fcfg().holdDays, HOLD_DAYS)); }
  function perFettiDay() { var p = fresh(); return num(p && p.perFettiDayUsd, num(fcfg().perFettiDayUsd, PER_FETTI_DAY)); }
  function payMin() { var p = fresh(); return num(p && p.payUtcMinute, num(fcfg().payUtcMinute, PAY_UTC_MIN)); }

  function payDay(tradeTs) {
    var t = tradeTs + holdDays() * 86400, d = Math.floor(t / 86400) * 86400 + payMin() * 60;
    return d >= t ? d : d + 86400;
  }

  function fresh() { var p = X.perks; return p && p.at > 0 && now() - p.at < STALE_S ? p : null; }
  function clean(p) {
    if (!p || typeof p !== 'object') return null;
    var out = { at: num(p.at, 0), levels: p.levels, holdDays: p.holdDays, perFettiDayUsd: p.perFettiDayUsd, payUtcMinute: p.payUtcMinute, totals: {}, wallets: {} };
    var t = p.totals || {};
    ['paid30', 'paidAll', 'pending', 'wallets'].forEach(function (k) { var v = num(t[k], NaN); if (v >= 0 && v < 1e9) out.totals[k] = v; });
    var w = p.wallets && typeof p.wallets === 'object' ? p.wallets : {};
    Object.keys(w).forEach(function (a) {
      if (!/^0x[0-9a-fA-F]{40}$/.test(a)) return;
      var e = w[a] || {}, m = function (v) { v = num(v, 0); return v > 0 && v < 1e7 ? v : 0; }, lv = function (v) { v = Math.round(num(v, 0)); return v >= 0 && v <= 8 ? v : 0; };
      var nx = e.next && num(e.next.at, 0) > 0 ? { usd: m(e.next.usd), at: num(e.next.at, 0) } : null;
      out.wallets[low(a)] = { level: lv(e.level), held: lv(e.held), pending: m(e.pending), next: nx, paid30: m(e.paid30), would: Array.isArray(e.would) ? e.would.slice(0, 8).map(m) : [], ref: !!e.ref, skip: !!e.skip };
    });
    return out;
  }
  function loadPerks(force) {
    if (X.demo) return Promise.resolve(X.perks);
    if (!on()) return Promise.resolve(null);
    if (X.perksP) return X.perksP;
    if (!force && Date.now() - X.perksAt < PERKS_MS) return Promise.resolve(X.perks);
    X.perksAt = Date.now();
    var url = localPath(fcfg().perksUrl, 'perks.json');
    return X.perksP = fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw said('perks ' + r.status);
      return r.json();
    }).then(function (j) { X.perks = clean(j); X.perksErr = false; }, function () { X.perksErr = true; }).then(function () { X.perksP = null; tell(); return X.perks; });
  }
  function mine(account) { var p = fresh(); return p && account ? p.wallets[low(account)] || null : null; }
  function totals() { var p = fresh(); return p ? p.totals : null; }
  function held(account) { var m = mine(account); return m && !m.skip ? m.held : 0; }
  function addShare(account) {
    if (!on()) return 1;
    var list = Array.isArray(fcfg().addShare) && fcfg().addShare.length ? fcfg().addShare : ADD_SHARE;
    var n = held(account), f = num(list[Math.min(n, list.length - 1)], 1);
    return f >= 0 && f <= 1 ? f : 1;
  }

  function reader() {
    if (X.read) return X.read;
    var url = X.cfg && hostOk(X.cfg.rpcUrl) ? X.cfg.rpcUrl : DEFAULT_RPC, e = E();
    var pv = new e.JsonRpcProvider(url, { chainId: CHAIN_ID, name: 'hyperevm' }, { staticNetwork: true, batchMaxCount: 1, polling: false });
    X.read = { pv: pv, staking: new e.Contract(PINS.staking, STAKING_ABI, pv), fetti: new e.Contract(PINS.confetti, CONFETTI_ABI, pv),
      pair: new e.Contract(PINS.pair, SWAP_PAIR_ABI, pv), router: new e.Contract(PINS.router, SWAP_ROUTER_ABI, pv) };
    return X.read;
  }
  function agreed() {
    var c = X.cfg || {}, k = c.contracts || {}, s = c.swap || {};
    return same(k.confetti, PINS.confetti) && same(k.staking, PINS.staking) && same(s.router, PINS.router) && same(s.pair, PINS.pair) && same(s.whype, PINS.whype);
  }
  function check() {
    if (X.demo) return Promise.resolve(true);
    if (X.checked) return Promise.resolve(true);
    if (X.checkP) return X.checkP;
    var r = reader();
    return X.checkP = Promise.all([r.router.WETH(), r.router.factory(), r.pair.factory(), r.pair.token0(), r.pair.token1()]).then(function (v) {
      var ok = same(v[0], PINS.whype) && same(v[1], v[2]) && ((same(v[3], PINS.whype) && same(v[4], PINS.confetti)) || (same(v[4], PINS.whype) && same(v[3], PINS.confetti)));
      X.checked = ok; X.whype0 = same(v[3], PINS.whype);
      return ok;
    }).finally(function () { X.checkP = null; });
  }
  function readHypeUsd() {
    var url = X.cfg && X.cfg.hyperliquidInfoUrl === DEFAULT_INFO ? X.cfg.hyperliquidInfoUrl : DEFAULT_INFO;
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'allMids' }) })
      .then(function (r) { return r.json(); }).then(function (m) { var v = Number(m && m.HYPE); if (v > 0) X.hypeUsd = v; });
  }
  function loadPool(maxMs) {
    if (X.demo) return Promise.resolve(X.pool);
    if (X.poolP) return X.poolP;
    if (maxMs !== true && X.pool && Date.now() - X.poolAt < (maxMs > 0 ? maxMs : POOL_MS)) return Promise.resolve(X.pool);
    var r = reader();
    return X.poolP = Promise.all([r.pair.getReserves(), X.den ? X.den : r.pair.FEE_DENOMINATOR(), X.whype0 != null ? X.whype0 : r.pair.token0().then(function (t) { return same(t, PINS.whype); }), readHypeUsd().catch(function () { })]).then(function (v) {
      var a = BigInt(v[0][0]), b = BigInt(v[0][1]), fa = BigInt(v[0][2]), fb = BigInt(v[0][3]);
      X.den = BigInt(v[1]); X.whype0 = v[2];
      X.pool = X.whype0 ? { hype: a, fetti: b, cost: fa } : { hype: b, fetti: a, cost: fb };
      X.poolAt = Date.now();
    }).catch(function () { }).then(function () { X.poolP = null; tell(); return X.pool; });
  }
  function hypeFor(out) {
    var p = X.pool, den = X.den || 100000n;
    if (!p || !(out > 0n) || out >= p.fetti) return null;
    return p.hype * out * den / ((p.fetti - out) * (den - p.cost)) + 1n;
  }
  function quote(n) {
    if (!(n > 0)) return { fetti: 0, hype: 0n, usd: 0, move: 0 };
    var out = raw18(n), inn = hypeFor(out), p = X.pool;
    if (inn == null || !(X.hypeUsd > 0)) return null;
    var before = Number(p.hype) / Number(p.fetti), after = Number(p.hype + inn) / Number(p.fetti - out);
    return { fetti: n, out: out, hype: inn, usd: tok(inn) * X.hypeUsd, move: after / before - 1 };
  }
  function spot() { var p = X.pool; return p && X.hypeUsd > 0 ? Number(p.hype) / Number(p.fetti) * X.hypeUsd : NaN; }

  function loadMe(account, maxMs) {
    var a = low(account);
    if (!a) return Promise.resolve(null);
    if (X.demo) return Promise.resolve(X.me[a] || null);
    if (X.meP[a]) return X.meP[a];
    var m = X.me[a];
    if (maxMs !== true && m && Date.now() - m.read < (maxMs > 0 ? maxMs : ME_MS)) return Promise.resolve(m);
    var r = reader();
    return X.meP[a] = Promise.all([r.staking.activeStakeOf(account), r.staking.warmingOf(account), r.fetti.balanceOf(account), r.fetti.allowance(account, PINS.staking), r.pv.getBalance(account)]).then(function (v) {
      X.me[a] = { read: Date.now(), active: BigInt(v[0]), warming: BigInt(v[1][0]), warmAt: Number(v[1][1]), wallet: BigInt(v[2]), allowance: BigInt(v[3]), hype: BigInt(v[4]) };
    }).catch(function () { }).then(function () { delete X.meP[a]; tell(); return X.me[a] || null; });
  }
  function counted(m) { if (!m) return NaN; return tok(m.active) + (m.warming > 0n && m.warmAt <= now() ? tok(m.warming) : 0); }
  function standing(account) {
    var m = X.me[low(account)];
    if (!m) return { known: false, count: NaN, level: 0 };
    var c = counted(m), warm = m.warming > 0n && m.warmAt > now();
    return { known: true, count: c, level: levelFor(c), warming: warm ? tok(m.warming) : 0, warmAt: warm ? m.warmAt : 0, wallet: tok(m.wallet), hype: m.hype, soon: warm ? levelFor(c + tok(m.warming)) : 0 };
  }

  function plan(account, n) {
    var l = level(n), m = X.me[low(account)];
    if (!l) return null;
    var st = standing(account), out = { n: n, pct: l.pct, target: l.fetti, have: st.known ? st.count + st.warming : NaN, steps: [], why: '' };
    if (!st.known || !m) { out.loading = true; return out; }
    var need = Math.max(0, l.fetti - out.have);
    out.need = need;
    if (need <= 1e-12) { out.done = true; return out; }
    var needRaw = raw18(need), fromWallet = m.wallet >= needRaw ? needRaw : m.wallet, buyRaw = needRaw - fromWallet;
    out.buy = tok(buyRaw);
    if (buyRaw > 0n) {
      if (!X.pool) { out.loading = true; return out; }
      var askRaw = buyRaw + buyRaw * BigInt(Math.round(BUY_ROOM * 10000)) / 10000n, inn = hypeFor(askRaw);
      if (inn == null || !(X.hypeUsd > 0)) { out.why = 'The FETTI pool cannot give a price right now. Try again in a minute.'; return out; }
      out.hypeIn = inn; out.minOut = buyRaw; out.usd = tok(inn) * X.hypeUsd;
      var q = quote(tok(askRaw)); out.move = q ? q.move : 0;
      out.steps.push('buy');
      var have = m.hype - HYPE_KEEP;
      if (have < inn) out.why = 'This takes ' + Number(tok(inn).toPrecision(3)) + ' HYPE from your wallet, plus a little for the network. Your wallet has ' + Number(tok(m.hype).toPrecision(3)) + ' HYPE.';
    } else out.usd = 0;
    out.stakeEst = buyRaw > 0n ? m.wallet + raw18(out.buy * (1 + BUY_ROOM)) : needRaw;
    if (m.allowance < out.stakeEst) out.steps.push('approve');
    out.steps.push('stake');
    return out;
  }

  function run(account, p, eth, onStep, alive) {
    alive = alive || function () { return true; };
    if (!p || p.done || p.why || p.loading || !p.steps.length) return Promise.reject(said(p && p.why ? p.why : 'Nothing to do.'));
    if (X.demo) return demoRun(account, p, onStep, alive);
    if (!agreed()) return Promise.reject(said('This copy of the site cannot buy FETTI: its settings do not match.'));
    var e = E(), of = p.steps.length, i = 0, me = account;
    function stop() { var x = said('Cancelled here. If your wallet is still asking, say no there too.'); x.cancelled = true; return x; }
    var signer = null;
    function wait(tx) { return tx.wait(1).then(function (rc) { if (!rc || rc.status !== 1) throw said('That step did not go through on chain. Nothing more was asked.'); return rc; }); }
    return check().then(function (ok) {
      if (!ok) throw said('The FETTI pool did not check out on chain. Nothing was sent.');
      return new e.BrowserProvider(eth).getSigner(me);
    }).then(function (s) {
      signer = s;
      return signer.provider.send('eth_chainId', []);
    }).then(function (hex) {
      if (parseInt(hex, 16) !== CHAIN_ID) throw said('Switch your wallet to HyperEVM first.');
      return loadMe(me, true);
    }).then(function (m) {
      if (!m) throw said('Your wallet could not be read just now. Try again.');
      var before = m.wallet;
      var chain = Promise.resolve();
      if (p.steps.indexOf('buy') >= 0) {
        chain = chain.then(function () {
          if (!alive()) throw stop();
          onStep(++i, of, 'buy');
          var router = new e.Contract(PINS.router, SWAP_ROUTER_ABI, signer), deadline = Math.floor(now()) + 600;
          return router.swapExactETHForTokensSupportingFeeOnTransferTokens(p.minOut, [PINS.whype, PINS.confetti], me, ZERO, deadline, { value: p.hypeIn }).then(wait);
        });
      }
      var amt = null;
      chain = chain.then(function () { return loadMe(me, true); }).then(function (m2) {
        if (!m2) throw said('Your wallet could not be read just now. Your FETTI is in your wallet: stake it on the $FETTI page.');
        var need = raw18(p.need);
        amt = p.steps.indexOf('buy') >= 0 ? m2.wallet : (m2.wallet >= need ? need : m2.wallet);
        if (!(amt > 0n) || (p.steps.indexOf('buy') >= 0 && m2.wallet <= before)) throw said('The FETTI did not arrive in your wallet. Nothing more was asked.');
        if (m2.allowance >= amt) return null;
        if (!alive()) throw stop();
        if (p.steps.indexOf('approve') < 0) { of++; p.steps.splice(p.steps.length - 1, 0, 'approve'); }
        onStep(++i, of, 'approve');
        return new e.Contract(PINS.confetti, CONFETTI_ABI, signer).approve(PINS.staking, amt).then(wait);
      }).then(function () {
        if (!alive()) throw stop();
        if (p.steps.indexOf('approve') >= 0 && i < of - 1) of--;
        onStep(++i, of, 'stake');
        return new e.Contract(PINS.staking, STAKING_ABI, signer).stake(amt).then(wait);
      }).then(function () { return loadMe(me, true); }).then(function () { return { staked: tok(amt) }; });
      return chain;
    });
  }

  function tradeBack(t, n) {
    if (!t || t.capped) return null;
    var m = mine(t.account);
    if (m && m.skip) return null;
    var lv = n != null ? n : standing(t.account).level;
    var l = level(lv);
    if (!l) return null;
    var paid = (t.open > 0 ? t.open : 0) + (!t.liq && t.close > 0 ? t.close : 0);
    var base = paid * (m && m.ref === false ? 1 : 0.85);
    var v = base * l.pct / 100, cap = perFettiDay() * Math.max(l.fetti, standing(t.account).count || 0), upTo = false;
    if (cap > 0 && v > cap) { v = cap; upTo = true; }
    if (!(v >= 0.005)) return null;
    return { usd: v, at: payDay(t.ts || now()), level: lv, pct: l.pct, upTo: upTo };
  }

  function loadDraw(force) {
    if (!drawOn()) return Promise.resolve(null);
    if (X.demo) return Promise.resolve(X.draw);
    if (X.drawP) return X.drawP;
    if (!force && Date.now() - X.drawAt < DRAW_MS) return Promise.resolve(X.draw);
    X.drawAt = Date.now();
    return X.drawP = fetch(localPath(sub('draw').url, 'draw.json'), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw said('draw ' + r.status); return r.json(); })
      .then(function (j) {
        var w = j && typeof j === 'object' ? j : {}, t = w.tickets && typeof w.tickets === 'object' ? w.tickets : {}, tk = {};
        Object.keys(t).forEach(function (a) { var v = num(t[a], 0); if (/^0x[0-9a-fA-F]{40}$/.test(a) && v > 0) tk[low(a)] = v; });
        X.draw = { prize: Math.max(0, num(w.prizeUsd, 0)), drawAt: num(w.drawAt, 0), total: Math.max(0, num(w.totalTickets, 0)), tickets: tk,
          last: w.last && typeof w.last === 'object' ? { winner: /^0x[0-9a-fA-F]{40}$/.test(w.last.winner) ? w.last.winner : '', prize: Math.max(0, num(w.last.prizeUsd, 0)) } : null };
      }, function () { }).then(function () { X.drawP = null; tell(); return X.draw; });
  }

  function demoSetup() {
    var e = E(), a = '0xde00000000000000000000000000000000000001', fx = X.fx || 'none', t = Math.floor(now());
    X.hypeUsd = 67; X.den = 100000n; X.whype0 = true;
    X.pool = { hype: e.parseUnits('223.9545', 18), fetti: e.parseUnits('67.6702', 18), cost: 300n };
    var st = { none: 0, l1: 0.06, l2: 0.62, warm: 0, nohype: 0, 'new': 0 }[fx] || 0;
    X.me[a] = { read: Date.now(), active: raw18(st), warming: fx === 'warm' ? raw18(0.0505) : 0n, warmAt: t + 2400, wallet: 0n, allowance: 0n, hype: fx === 'nohype' ? e.parseUnits('0.04', 18) : e.parseUnits('2.4', 18) };
    var w = {};
    if (fx !== 'new') {
      var pend = { l1: 0.62, l2: 12.4 }[fx] || 0;
      w[a] = { level: fx === 'l1' ? 1 : fx === 'l2' ? 2 : 0, held: fx === 'l1' ? 1 : fx === 'l2' ? 2 : 0, pending: pend, next: pend ? { usd: fx === 'l2' ? 1.84 : 0.11, at: payDay(t - 86400 * 3) } : null,
        paid30: fx === 'l2' ? 21.6 : fx === 'l1' ? 1.1 : 0, would: [2.1, 4.2, 6.3, 8.4], ref: false, skip: false };
    }
    X.perks = clean({ at: t - 1800, levels: LEVELS.map(function (l) { return { fetti: l[0], pct: l[1] }; }), holdDays: HOLD_DAYS, totals: { paid30: 182.4, paidAll: 182.4, pending: 61.2, wallets: 23 }, wallets: w });
    X.draw = { prize: 38.5, drawAt: t + 3 * 86400, total: 1240, tickets: {}, last: null };
    X.draw.tickets[a] = 64;
  }
  function demoRun(account, p, onStep, alive) {
    var of = p.steps.length, i = 0, a = low(account);
    function step(word) {
      return new Promise(function (ok, no) {
        if (!alive()) { var x = said('Cancelled here.'); x.cancelled = true; no(x); return; }
        onStep(++i, of, word); setTimeout(ok, 1100);
      });
    }
    var c = Promise.resolve();
    p.steps.forEach(function (s) { c = c.then(function () { return step(s); }); });
    return c.then(function () {
      var m = X.me[a];
      if (m) { m.warming += raw18(p.need * (p.steps.indexOf('buy') >= 0 ? 1 + BUY_ROOM : 1)); m.warmAt = Math.floor(now()) + WARM_S; m.hype -= p.hypeIn || 0n; }
      tell();
      return { staked: p.need };
    });
  }

  function setup(cfg, opts) {
    X.cfg = cfg || {};
    X.demo = !!(opts && opts.demo);
    if (X.demo) {
      try {
        var hn = String(location.hostname || ''), q = new URLSearchParams(location.search).get('fx');
        X.fx = (hn === 'localhost' || hn === '127.0.0.1') && /^(none|l1|l2|warm|nohype|new)$/.test(q || '') ? q : 'none';
      } catch (e) { X.fx = 'none'; }
      demoSetup();
    }
    tell();
  }

  window.ConfettiFetti = {
    setup: setup, on: on, drawOn: drawOn, tableOn: tableOn, demo: function () { return X.demo; },
    subscribe: function (f) { X.subs.push(f); },
    levels: levels, level: level, levelFor: levelFor, pctOf: pctOf, holdDays: holdDays, perFettiDay: perFettiDay, payDay: payDay,
    loadPerks: loadPerks, mine: mine, totals: totals, held: held, addShare: addShare, perksAt: function () { var p = fresh(); return p ? p.at : 0; },
    loadPool: loadPool, quote: quote, spot: spot, hypeUsd: function () { return X.hypeUsd; },
    loadMe: loadMe, standing: standing, plan: plan, run: run, canSend: function () { return X.demo || agreed(); },
    tradeBack: tradeBack,
    demoMe: function (account) { return X.demo ? X.me[low(account)] || null : null; },
    loadDraw: loadDraw, draw: function () { return drawOn() ? X.draw : null; }, tableHref: function () { var h = String(sub('table').href || ''); return tableOn() && /^[a-z0-9_\-]+\.html(\?[a-z0-9=&_\-]*)?$/i.test(h) ? h : ''; },
    fmt: { usd: usd, about: usdAbout, fetti: fetti, day: day, clock: clock },
    DEAD: DEAD, PINS: PINS
  };
})();
