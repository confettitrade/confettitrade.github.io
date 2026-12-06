/* confetti_ — games_vectors.js: games_vectors.html's checks (was an inline script; moved so the page's policy needs no 'unsafe-inline'). */
/* the check of gamesmath.js against the kit's vectors: one row per worked case. Inlined into games_vectors.html by
   make_vectors_page.js, and run as is by node for a quick look. */
function gvCheck(G, K, row, section, E) {
  var BJ_OUT = { blackjack: 'blackjack', push: 'push', win: 'win', lose: 'lose', bust: 'bust', 'dealer blackjack': 'dealer blackjack' };
  var HM_OUT = { fold: 'fold', noqual: 'dealer does not qualify', win: 'win', tie: 'tie', lose: 'lose' };
  function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function money(v) { return '$' + (Number(v) / 1e6).toFixed(2); }

  section('The draws (keccak256 of the two seeds, the game and the draw)');
  K.draw.forEach(function (d) {
    var h = G.drawHash(d.serverSeed, d.playerSeed, d.gameId, d.i), c = G.cardFromHash(h);
    row(h === d.h && c === d.card && G.cardCode(c) === d.cardName, 'game ' + d.gameId + ', draw ' + d.i + ': ' + d.cardName + ' (' + d.h.slice(0, 14) + '…)');
  });

  section('The signed messages (EIP-712)');
  ['plinko', 'blackjack', 'holdem'].forEach(function (g) {
    var dm = K.eip712.domains[g];
    row(G.domainSeparator(g, dm.chainId, dm.verifyingContract) === dm.separator, g + ': the domain (' + dm.name + ', chain ' + dm.chainId + ')');
    row('0x' + G.MSG[g].tBet === K.eip712.typeHashes[g + 'Bet'] && G.MSG[g].bet === K.eip712.typeStrings[g + 'Bet'], g + ': ' + G.MSG[g].bet);
    if (G.MSG[g].act) row('0x' + G.MSG[g].tAct === K.eip712.typeHashes[g + 'Action'] && G.MSG[g].act === K.eip712.typeStrings[g + 'Action'], g + ': ' + G.MSG[g].act);
  });
  K.eip712.examples.forEach(function (x) {
    var dm = K.eip712.domains[x.game], sep = G.domainSeparator(x.game, dm.chainId, dm.verifyingContract);
    var d = x.kind === 'Bet' ? G.betDigest(x.game, sep, x.value) : G.actDigest(x.game, sep, x.value), ok = d === x.digest, signer = '';
    if (E && E.recoverAddress) { try { signer = E.recoverAddress(d, x.sig); } catch (e) { signer = ''; } }
    row(ok && (!E || signer.toLowerCase() === K.eip712.sessionKeyAddress.toLowerCase()), x.game + ' ' + x.kind + ': the digest ' + x.digest.slice(0, 14) + '…' + (E ? ', signed by the session key' : ''));
  });

  section('Plinko: the nine tables');
  [8, 12, 16].forEach(function (R) {
    K.plinko.tables['rows' + R].forEach(function (t) {
      var mine = G.plinkoTable(R, t.risk);
      row(eq(mine, t.multX100) && Math.abs(G.plinkoReturn(R, t.risk) - 0.99) < 0.000011, R + ' rows, ' + t.name + ': ' + t.multX100.map(function (v) { return v / 100; }).join(' ') + ' (returns ' + (G.plinkoReturn(R, t.risk) * 100).toFixed(4) + '%)');
    });
  });
  section('Plinko: balls');
  K.plinko.games.forEach(function (g) {
    var r = G.plinkoGame(g.serverSeed, g.playerSeed, g.gameId, g.rows, g.risk, g.stake);
    var ok = G.commitOf(g.serverSeed) === g.commit && r.h === g.h0 && r.path === g.path && r.pathBits === g.pathBits && r.slot === g.slot && r.x100 === g.multX100 && String(r.payout) === g.payout;
    row(ok, 'ball ' + g.gameId + ' (' + g.name + '): ' + g.rows + ' rows, risk ' + g.risk + ', ' + g.path + ' → slot ' + g.slot + ', ' + (g.multX100 / 100) + 'x, pays ' + money(g.payout));
  });

  section('Blackjack: hands');
  K.blackjack.games.forEach(function (g) {
    var r = G.bjReplay(g.serverSeed, g.playerSeed, g.gameId, g.stake, g.kinds, g.units), gm = r.game, res = r.result;
    var cards = r.events.map(function (e) { return { i: e.i, card: e.card, to: e.to === 'd' ? 'dealer' : 'player', hand: e.to === 'd' ? null : e.to === 'p1' ? 1 : 0 }; });
    var theirs = g.cards.map(function (c) { return { i: c.i, card: c.card, to: c.to, hand: c.hand }; });
    var hands = gm.hands.map(function (hd, i) { return { total: G.bjTotal(hd.cards).total, doubled: hd.doubled, outcome: BJ_OUT[res.results[i] || res.results[0]] }; });
    var theirHands = g.hands.map(function (hd) { return { total: hd.total, doubled: hd.doubled, outcome: hd.outcome }; });
    var ok = eq(cards, theirs) && String(res.payout) === g.payout && String(res.held) === g.held && res.used === g.used && r.finished === g.finished
      && eq(gm.notes.map(function (n) { return n.step; }), g.notHeldSteps) && eq(hands, theirHands) && eq(gm.dealer, g.dealer.cards) && G.bjTotal(gm.dealer).total === g.dealer.total;
    row(ok, 'hand ' + g.gameId + ' (' + g.name + '): ' + g.cards.map(function (c) { return c.name; }).join(' ') + ' → ' + g.outcome + ', pays ' + money(g.payout) + ' of ' + money(g.held) + ' held');
  });

  section('Hold’em: hands');
  K.holdem.games.forEach(function (g) {
    var r = G.hmReplay(g.serverSeed, g.playerSeed, g.gameId, g.ante, g.kinds), s = r.result, mult = s.anteRow >= 0 ? G.ANTE_TABLE[s.anteRow][1] : 0;
    var ok = eq(r.nine, g.deck) && String(s.payout) === g.payout && String(s.held) === g.held && HM_OUT[s.outcome] === g.outcome && s.you.score === g.player.score && s.dealer.score === g.dealer.score
      && s.qual === g.dealer.qualifies && mult === g.anteTable && r.finished === g.finished;
    row(ok, 'hand ' + g.gameId + ' (' + g.name + '): ' + g.names.join(' ') + ' → ' + g.outcome + ', pays ' + money(g.payout));
  });

  if (K.holdem2) {
    var C2 = K.holdem2.eip712, D2 = C2.domain, sep2 = G.domainSeparator('holdem2', D2.chainId, D2.verifyingContract);
    section('Hold’em with the table limit (the second contract): the signed messages');
    row(sep2 === D2.separator && G.MSG.holdem2.name === D2.name, 'holdem2: the domain (' + D2.name + ', chain ' + D2.chainId + ', at its own address)');
    row('0x' + G.MSG.holdem2.tBet === C2.typeHashes.Bet && G.MSG.holdem2.bet === C2.typeStrings.Bet, 'holdem2: ' + G.MSG.holdem2.bet);
    row('0x' + G.MSG.holdem2.tAct === C2.typeHashes.Action && G.MSG.holdem2.act === C2.typeStrings.Action, 'holdem2: ' + G.MSG.holdem2.act);
    C2.examples.forEach(function (x) {
      var d = x.kind === 'Bet' ? G.betDigest('holdem2', sep2, x.value) : G.actDigest('holdem2', sep2, x.value), ok = d === x.digest, signer = '';
      if (E && E.recoverAddress) { try { signer = E.recoverAddress(d, x.sig); } catch (e) { signer = ''; } }
      row(ok && (!E || signer.toLowerCase() === C2.sessionKeyAddress.toLowerCase()), 'holdem2 ' + x.kind + ': the digest ' + x.digest.slice(0, 14) + '…' + (E ? ', signed by the session key' : ''));
    });
    section('Hold’em with the table limit: each hand at antes under, at and over where the limit cuts it');
    K.holdem2.games.forEach(function (g) {
      g.cases.forEach(function (c) {
        var r = G.hmReplay(g.serverSeed, g.playerSeed, g.gameId, c.ante, g.kinds), s = r.result, mult = s.anteRow >= 0 ? G.ANTE_TABLE[s.anteRow][1] : 0;
        var t = G.hmCap(s.payout, c.ante, c.payCap);
        var ok = G.commitOf(g.serverSeed) === g.commit && eq(r.nine, g.deck) && HM_OUT[s.outcome] === g.outcome && s.you.score === g.player.score && s.dealer.score === g.dealer.score
          && s.qual === g.dealer.qualifies && mult === g.anteTable && r.finished === g.finished && String(s.held) === c.held
          && String(t.rulePayout) === c.rulePayout && String(t.payout) === c.payout && String(t.shortfall) === c.shortfall
          && String(t.ruleProfit) === c.ruleProfit && String(t.paidProfit) === c.paidProfit && t.cut === c.capped;
        row(ok, 'hand ' + g.gameId + ' (' + g.name + '), ante ' + money(c.ante) + ', limit ' + money(c.payCap) + ': the rules pay ' + money(c.rulePayout)
          + (c.capped ? ', the table pays ' + money(c.payout) + ', owed by hand ' + money(c.shortfall) : ', paid in full'));
      });
    });
  }

  section('The best five of seven');
  K.handrank.forEach(function (x) {
    var b = G.best(x.cards);
    row(b.score === x.score, x.names.join(' ') + ': ' + b.name + ' (' + x.name + ')');
  });
}
/* the bigger plinko boards (plinko-big; the second plinko contract, Plinko2.sol): gamesmath.js held to the kit's own
   worked numbers for it (ops/games/vectors-plinko2.json, inlined above as it is, byte for byte). The 51 tables slot by
   slot (with their exact returns over all 2^rows paths: 99.00% exactly, the first contract's nine its own) and as the
   contract holds them; the draws (the two seeds alone: 0 in the game id's place) on all 17 boards; the signed ball
   (EIP-712); every worked ball (path, slot, multiplier, pay); the largest ball of every board at three bankrolls. */
function gvPlinko2(G, K, row, section, E) {
  function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function money(v) { return '$' + (Number(v) / 1e6).toFixed(2); }
  function cents(v) { var c = BigInt(v) / 10000n; return '$' + (c / 100n).toLocaleString('en-US') + '.' + String(c % 100n).padStart(2, '0'); }
  function x(v) { return (v / 100) + 'x'; }
  var RISK = ['Low', 'Medium', 'High'], WHY = { room: 'the bankroll', win: 'maxWin', bet: 'maxBet' }, was = G.plinkoRows().length === G.ROWS2.length ? 2 : 1, i;
  G.plinkoUse(2);
  try {
    section('Plinko, the bigger boards: the rules');
    row(eq(G.ROWS2, (function () { var a = [], r; for (r = K.rules.minRows; r <= K.rules.maxRows; r++) a.push(r); return a; })()), 'every board from ' + K.rules.minRows + ' to ' + K.rules.maxRows + ' rows, ' + K.rules.risks.join(' / '));
    row(String(G.PLINKO2_DRAW_ID) === K.rules.drawId, 'a ball\'s path: h0 = keccak256(serverSeed, playerSeed, ' + K.rules.drawId + ', 0): the game id plays no part');

    section('Plinko, the bigger boards: the 51 tables (8 to 24 rows), slot by slot');
    G.ROWS2.forEach(function (R) {
      K.tables['rows' + R].forEach(function (t) {
        var mine = G.plinko2Table(R, t.risk), ex = G.plinkoReturnExact(mine), half = [], d, mono = true, first = [8, 12, 16].indexOf(R) >= 0;
        for (d = 0; d <= Math.floor(R / 2); d++) half.push(mine[Math.ceil(R / 2) + d]);
        for (i = 1; i <= R / 2; i++) if (mine[i] > mine[i - 1]) mono = false;
        var exact = ex[0] * 100n === 99n * ex[1], sym = mine.every(function (v, k) { return v === mine[R - k]; });
        var ok = eq(mine, t.multX100) && eq(half, t.half) && mine[0] === t.topX100 && String(ex[0]) === t.returnNum && String(ex[1]) === t.returnDen && exact === t.exactly99
          && sym && mono && mine[0] <= 100000 && first === t.firstContracts && (first ? eq(mine, G.TABLES[R][t.risk]) : exact);
        row(ok, R + ' rows, ' + t.name + ': ' + mine.map(function (v) { return v / 100; }).join(' ') + ' · returns ' + (exact ? '99.00% exactly' : (Number(ex[0] * 100000000n / ex[1]) / 1e6).toFixed(6) + '% (the first contract\'s own table)') + ' (' + t.returnNum + ' / ' + t.returnDen + ')');
      });
    });
    var packed = '';
    G.ROWS2.forEach(function (R) { [0, 1, 2].forEach(function (k) { var t = G.plinko2Table(R, k), d; for (d = 0; d <= Math.floor(R / 2); d++) packed += t[Math.ceil(R / 2) + d].toString(16).padStart(6, '0'); }); });
    row('0x' + packed === K.packedTables, 'all 51, three bytes an entry, as Plinko2.TABLES holds them (' + packed.length / 6 + ' entries)');

    section('Plinko, the bigger boards: the draws, read on all 17 boards');
    K.draw.forEach(function (dr, n) {
      var h = G.plinko2Hash(dr.serverSeed, dr.playerSeed), all = G.ROWS2.every(function (R) { var b = dr.byRows['rows' + R]; return G.plinkoPathBits(h, R) === b.pathBits && G.plinkoSlot(h, R) === b.slot; });
      var other = !dr.firstContractH0AtGameId1 || (G.drawHash(dr.serverSeed, dr.playerSeed, 1, 0) === dr.firstContractH0AtGameId1 && dr.firstContractH0AtGameId1 !== h);
      row(h === dr.h0 && all && other, 'draw ' + (n + 1) + ': h0 ' + dr.h0.slice(0, 14) + '…, slot ' + G.ROWS2.map(function (R) { return dr.byRows['rows' + R].slot; }).join(' ') + ' on 8 .. 24 rows');
    });

    section('Plinko, the bigger boards: the signed ball (EIP-712)');
    var X = K.eip712, D = X.domain, sep = G.domainSeparator('plinko2', D.chainId, D.verifyingContract);
    row(sep === D.separator && G.MSG.plinko2.name === D.name && D.version === '1', 'plinko2: the domain (' + D.name + ', version ' + D.version + ', chain ' + D.chainId + ', at the second contract\'s own address)');
    row(G.MSG.plinko2.bet === X.typeString && '0x' + G.MSG.plinko2.tBet === X.typeHash, 'plinko2: ' + X.typeString);
    var v = {}; Object.keys(X.example.value).forEach(function (k) { v[k] = X.example.value[k]; }); v.stake = BigInt(v.stake); v.nonce = BigInt(v.nonce);
    var dg = G.betDigest('plinko2', sep, v), signer = '';
    if (E && E.recoverAddress) { try { signer = E.recoverAddress(dg, X.example.sig); } catch (e) { signer = ''; } }
    row(dg === X.example.digest && (!E || signer.toLowerCase() === X.sessionKeyAddress.toLowerCase()), 'plinko2 Bet (' + v.rows + ' rows, ' + RISK[v.risk].toLowerCase() + ', ' + money(v.stake) + '): the digest ' + dg.slice(0, 14) + '…' + (E ? ', signed by the session key' : ''));
    var F = X.sameBetDigestForTheFirstContract, d1 = G.betDigest('plinko', G.domainSeparator('plinko', D.chainId, F.verifyingContract), v);
    row(d1 === F.digest && d1 !== dg, 'the same ball signed for the first contract is another message (' + d1.slice(0, 14) + '…): a ball is good on one contract only');

    section('Plinko, the bigger boards: balls (' + K.balls.length + ')');
    K.balls.forEach(function (b) {
      var r = G.plinko2Game(b.serverSeed, b.playerSeed, b.rows, b.risk, BigInt(b.stake));
      var ok = G.commitOf(b.serverSeed) === b.commit && r.h === b.h0 && r.path === b.path && r.pathBits === b.pathBits && r.slot === b.slot && r.x100 === b.multX100 && String(r.payout) === b.payout
        && G.plinkoTable(b.rows, b.risk)[b.slot] === b.multX100 && String(G.plinkoPay(BigInt(b.stake), b.rows, b.risk, b.slot)) === b.payout;
      row(ok, b.rows + ' rows, ' + RISK[b.risk].toLowerCase() + ' (' + b.name + '): ' + b.path + ' → slot ' + b.slot + ', ' + x(b.multX100) + ', ' + money(b.stake) + ' pays ' + money(b.payout));
    });

    section('Plinko, the bigger boards: the largest ball (full pay: its edge\'s whole win fits the house)');
    var L = K.largestBall, S6 = L.settings, maxBet6 = BigInt(S6.maxBetUsd) * 1000000n, maxWin6 = BigInt(S6.maxWinUsd) * 1000000n;
    Object.keys(L.bankrolls).forEach(function (key) {
      var B = L.bankrolls[key], room = BigInt(B.roomMicro), usd = Number(key.replace('usd', ''));
      G.ROWS2.forEach(function (R) {
        var three = B.byRows['rows' + R], ok = room * 10000n === BigInt(usd) * 1000000n * BigInt(S6.maxOpenPayoutBps), sets = {};
        three.forEach(function (c) {
          var fit = G.fitFor('plinko', maxBet6, maxWin6, room, R, c.risk), top = BigInt(G.plinko2Table(R, c.risk)[0]), st = BigInt(c.stake);
          var why = WHY[G.limitWhy(fit, BigInt(K.rules.minBall), maxBet6, G.profitBound6('plinko', maxWin6, R, c.risk))];
          ok = ok && fit === st && top === BigInt(c.topX100) && String(st * top / 100n - st) === c.largestWin && why === c.whatSets && st >= BigInt(K.rules.minBall);
          sets[c.whatSets] = 1;
        });
        row(ok, R + ' rows at a ' + usd.toLocaleString('en-US') + ' bankroll: ' + three.map(function (c) { return RISK[c.risk] + ' ' + cents(c.stake); }).join(' · ') + ' (' + Object.keys(sets).join(', ') + ' sets ' + (three.length > 1 ? 'all three' : 'it') + ')');
      });
    });
  } finally { G.plinkoUse(was); }
}
function gvPlinko3(G, K, row, section, E) {
  /* the third plinko contract (Plinko3: plinko2's boards on the whole-bank rule): its signed ball (plinko2's with payCap,
     under its own domain) and worked whole-bank payouts: paid = min(the rules, the stake + everything free) */
  var RISK = ['Low', 'Medium', 'High'];
  section('Plinko, big balls (plinko3): the signed ball (EIP-712)');
  var X = K.eip712, D = X.domain, sep = G.domainSeparator('plinko3', D.chainId, D.verifyingContract);
  row(sep === D.separator && G.MSG.plinko3.name === D.name && D.version === '1', 'plinko3: the domain (' + D.name + ', version ' + D.version + ', chain ' + D.chainId + ', at its own address)');
  row(G.MSG.plinko3.bet === X.typeString && '0x' + G.MSG.plinko3.tBet === X.typeHash, 'plinko3: ' + X.typeString);
  var v = {}; Object.keys(X.example.value).forEach(function (k) { v[k] = X.example.value[k]; }); v.stake = BigInt(v.stake); v.payCap = BigInt(v.payCap); v.nonce = BigInt(v.nonce);
  var dg = G.betDigest('plinko3', sep, v), signer = '';
  if (E && E.recoverAddress) { try { signer = E.recoverAddress(dg, X.example.sig); } catch (e) { signer = ''; } }
  row(dg === X.example.digest && (!E || signer.toLowerCase() === X.sessionKeyAddress.toLowerCase()), 'plinko3 Bet (' + v.rows + ' rows, ' + RISK[v.risk].toLowerCase() + ', the limit shown ' + (Number(v.payCap) / 1e6).toLocaleString('en-US') + '): the digest ' + dg.slice(0, 14) + '…' + (E ? ', signed by the session key' : ''));
  row(X.sameBallDigestForPlinko2.digest !== dg, 'the same ball for plinko2 is another message: a ball is good on one contract only');
  section('Plinko, big balls (plinko3): a ball is paid its stake and its win up to the cap of its turn: min(5,000, a quarter of what is free)');
  K.capped.forEach(function (c) {
    var mult = G.plinko2Table(c.rows, c.risk)[c.slot], stake = BigInt(c.stake), free = BigInt(c.free), rule = stake * BigInt(mult) / 100n;
    var cap = free * 2500n / 10000n; if (cap > 5000000000n) cap = 5000000000n;
    var paid = rule > stake + cap ? stake + cap : rule, h0 = G.plinko2Hash(c.serverSeed, c.playerSeed), slot = G.plinkoSlot(h0, c.rows);
    row(mult === c.multX100 && slot === c.slot && String(cap) === c.winCap && String(rule) === c.rule && String(paid) === c.paid && (rule !== paid) === c.capped,
      c.name + ': paid ' + (Number(paid) / 1e6).toLocaleString('en-US') + (c.capped ? ' (the cap ' + (Number(cap) / 1e6).toLocaleString('en-US') + ')' : ''));
  });
}
(function () {
  'use strict';
  var G = window.ConfettiGamesMath, out = document.getElementById('gvOut'), sum = document.getElementById('gvSum'), pass = 0, fail = 0, list = null, K = null;
  try { K = JSON.parse(document.getElementById('gvKit').textContent); } catch (e) { K = null; }
  function section(name) { var h = document.createElement('h2'); h.textContent = name; out.appendChild(h); list = document.createElement('ul'); list.className = 'cv-rows'; out.appendChild(list); }
  function row(ok, text) { var li = document.createElement('li'), b = document.createElement('b'), s = document.createElement('span'); b.textContent = ok ? 'PASS' : 'FAIL'; s.textContent = text; li.appendChild(b); li.appendChild(s); if (!ok) li.className = 'is-fail'; list.appendChild(li); if (ok) pass++; else fail++; }
  if (!G || !K) { sum.textContent = 'The check could not start: ' + (!G ? 'gamesmath.js did not load.' : 'the vectors could not be read.'); sum.className = 'cv-sum is-bad'; return; }
  try { gvCheck(G, K, row, section, window.ethers || null); } catch (e) { section('The check stopped'); row(false, String(e && e.message || e)); }
  try { var K2 = JSON.parse(document.getElementById('gvPlinko2').textContent); gvPlinko2(G, K2, row, section, window.ethers || null); } catch (e) { section('The bigger plinko boards: the check stopped'); row(false, String(e && e.message || e)); }
  try { var K3 = JSON.parse(document.getElementById('gvPlinko3').textContent); gvPlinko3(G, K3, row, section, window.ethers || null); } catch (e) { section('Plinko, big balls: the check stopped'); row(false, String(e && e.message || e)); }
  sum.textContent = fail ? fail + ' of ' + (pass + fail) + ' rows FAIL' : 'All ' + pass + ' rows PASS' + (window.ethers ? '' : ' (the signatures were not checked: the signing library did not load)');
  if (fail) sum.className = 'cv-sum is-bad';
  document.title = (fail ? 'FAIL ' + fail : 'PASS ' + pass) + ' · games vectors';
})();
