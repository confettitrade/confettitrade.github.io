(function (root) {
  'use strict';

  var ONE = 1000000000000000000n;
  var BPS = 10000n;
  var HOUR = 3600n;
  var BUST_BUFFER_PCT = 95n;
  var BUST_GAP_BPS = 5n;
  var BOUNTY_BPS = 50n;

  function big(x) { return typeof x === 'bigint' ? x : BigInt(x); }

  function mulDiv(a, b, d, up) {
    var p = a * b, q = p / d;
    if (up && q * d !== p) q += 1n;
    return q;
  }

  function deadbandExit(exitPx18, isLong, deadbandBps) {
    var db = big(deadbandBps);
    if (isLong) return exitPx18 * (BPS - db) / BPS;
    return mulDiv(exitPx18, BPS + db, BPS, true);
  }

  function spreadEntry(px18, isLong, spreadBps) {
    var s = big(spreadBps);
    if (isLong) return mulDiv(px18, BPS + s, BPS, true);
    return px18 * (BPS - s) / BPS;
  }

  function rawEntry(entryPx18, isLong, spreadBps) {
    var s = big(spreadBps);
    if (s === 0n) return entryPx18;
    if (isLong) return entryPx18 * BPS / (BPS + s);
    return mulDiv(entryPx18, BPS, BPS - s, true);
  }

  function borrowFee(notionalUsdc, rateX10, heldSeconds, freeHours) {
    var rate = big(rateX10), held = big(heldSeconds), free = big(freeHours) * HOUR;
    if (rate === 0n || held < free + HOUR) return 0n;
    return notionalUsdc * rate * ((held - free) / HOUR) / (BPS * 10n);
  }

  function bustPrice(entryPx18, isLong, leverage) {
    var lev = big(leverage);
    var den = lev * BPS;
    var pct = BUST_BUFFER_PCT * 100n;
    var gap = BUST_GAP_BPS * lev;
    var gapped = gap < BPS ? BPS - gap : 0n;
    var move = pct < gapped ? pct : gapped;
    if (isLong) return mulDiv(entryPx18, den - move, den, true);
    return mulDiv(entryPx18, den + move, den, false);
  }

  function bustPriceOf(entryPx18, isLong, collateralUsdc, notionalUsdc) {
    var coll = big(collateralUsdc), n = big(notionalUsdc);
    var den = n * BPS;
    var pct = BUST_BUFFER_PCT * 100n * coll;
    var gap = BUST_GAP_BPS * n;
    var whole = coll * BPS;
    var gapped = gap < whole ? whole - gap : 0n;
    var move = pct < gapped ? pct : gapped;
    if (isLong) return mulDiv(entryPx18, den - move, den, true);
    return mulDiv(entryPx18, den + move, den, false);
  }

  function isBusted(px18, bustPx18, isLong) { return isLong ? px18 <= bustPx18 : px18 >= bustPx18; }

  function rawGain(notionalUsdc, entryPx18, exitPx18, isLong) {
    if (isLong ? exitPx18 <= entryPx18 : exitPx18 >= entryPx18) return { gain: 0n, move: 0n };
    var diff = isLong ? exitPx18 - entryPx18 : entryPx18 - exitPx18;
    return { gain: mulDiv(notionalUsdc, diff, entryPx18, false), move: mulDiv(diff, ONE, entryPx18, false) };
  }

  function impactScaleE18(moveE18, c) {
    if (moveE18 === 0n) return 0n;
    var rateTerm = mulDiv(ONE, ONE, moveE18 * big(c.rateMultiplier), true);
    var sizeTerm = mulDiv(big(c.referenceNotionalUsd), ONE * ONE, moveE18 * big(c.positionMultiplierE6), true);
    var denominator = ONE + rateTerm + sizeTerm;
    var numerator = ONE - big(c.baseRateBps) * 100000000000000n;
    return mulDiv(numerator, ONE, denominator, false);
  }

  function adjustedGain(gainUsdc, moveE18, c) {
    if (gainUsdc === 0n) return 0n;
    return mulDiv(gainUsdc, impactScaleE18(moveE18, c), ONE, false);
  }

  function winFee(adjustedUsdc, feeBps) { return adjustedUsdc * big(feeBps) / BPS; }

  function cappedLoss(notionalUsdc, marginUsdc, entryPx18, exitPx18, isLong) {
    if (isLong ? exitPx18 >= entryPx18 : exitPx18 <= entryPx18) return 0n;
    var diff = isLong ? entryPx18 - exitPx18 : exitPx18 - entryPx18;
    var raw = mulDiv(notionalUsdc, diff, entryPx18, true);
    return raw < marginUsdc ? raw : marginUsdc;
  }

  function splitLoss(lossUsdc, feeBps) { var fee = lossUsdc * big(feeBps) / BPS; return { fee: fee, lp: lossUsdc - fee }; }

  function splitLiquidation(marginUsdc, feeBps) {
    var bounty = marginUsdc * BOUNTY_BPS / BPS, fee = marginUsdc * big(feeBps) / BPS;
    return { bounty: bounty, fee: fee, lp: marginUsdc - bounty - fee };
  }

  var SHARE_DEN = 100000n;

  function feeShare(rateX10, capBps, leverage) {
    var byRate = big(rateX10) * big(leverage), cap = big(capBps) * 10n;
    return byRate < cap ? byRate : cap;
  }

  function sizeFee(shareX10, marginUsdc, restUsdc) {
    var e = big(shareX10);
    if (e === 0n) return 0n;
    return big(marginUsdc) * e / SHARE_DEN - big(restUsdc || 0n) * e / SHARE_DEN;
  }

  function stakeFor(amountUsdc, shareX10) {
    var a = big(amountUsdc), e = big(shareX10);
    if (a <= 0n) return 0n;
    if (e === 0n) return a;
    var m = a * SHARE_DEN / (SHARE_DEN + e);
    while (m + sizeFee(e, m, 0n) > a) m -= 1n;
    while (m + 1n + sizeFee(e, m + 1n, 0n) <= a) m += 1n;
    return m;
  }

  function amountFor(stakeUsdc, shareX10) { return big(stakeUsdc) + sizeFee(shareX10, stakeUsdc, 0n); }

  function position(t, feeShareX10) {
    var added = t.addedMarginUsdc != null ? t.addedMarginUsdc : 0n;
    return {
      addedMarginUsdc: big(added),
      isLong: !!t.isLong, marginUsdc: big(t.marginUsdc), leverage: big(t.leverage), maxProfitUsdc: big(t.maxProfitUsdc),
      entryPx18: big(t.entryPx18), openedAt: big(t.openedAt), deadbandBps: big(t.deadbandBps),
      winFeeBps: big(t.winFeeBps), lossFeeBps: big(t.lossFeeBps), entryDeadbandBps: big(t.entryDeadbandBps),
      borrowRateX10: big(t.borrowRateX10), borrowFreeHours: big(t.borrowFreeHours),
      feeShareX10: feeShareX10 != null ? big(feeShareX10) : 0n
    };
  }

  function curve(t) {
    return {
      baseRateBps: big(t.baseRateBps), rateMultiplier: big(t.rateMultiplier),
      referenceNotionalUsd: big(t.referenceNotionalUsd), positionMultiplierE6: big(t.positionMultiplierE6)
    };
  }

  function notional(pos) { return pos.marginUsdc * pos.leverage; }
  function collateral(pos) { return pos.marginUsdc + (pos.addedMarginUsdc || 0n); }

  function restTerms(pos, bps) {
    var margin = pos.marginUsdc, kept = margin - margin * big(bps) / BPS, r = {};
    Object.keys(pos).forEach(function (k) { r[k] = pos[k]; });
    r.marginUsdc = kept;
    r.addedMarginUsdc = margin > 0n ? (pos.addedMarginUsdc || 0n) * kept / margin : 0n;
    r.maxProfitUsdc = margin > 0n ? pos.maxProfitUsdc * kept / margin : 0n;
    return r;
  }

  function quote(pos, c, exitPx18) {
    var n = notional(pos);
    var isWin = pos.isLong ? exitPx18 > pos.entryPx18 : exitPx18 < pos.entryPx18;
    var amount = 0n, forfeited = 0n;
    if (isWin) {
      var adjustedExit = deadbandExit(exitPx18, pos.isLong, pos.deadbandBps);
      var g = rawGain(n, pos.entryPx18, adjustedExit, pos.isLong);
      amount = adjustedGain(g.gain, g.move, c);
      if (amount > pos.maxProfitUsdc) { forfeited = amount - pos.maxProfitUsdc; amount = pos.maxProfitUsdc; }
    } else {
      amount = cappedLoss(n, collateral(pos), pos.entryPx18, exitPx18, pos.isLong);
    }
    return { isWin: isWin, amount: amount, forfeited: forfeited };
  }

  function previewClose(pos, c, px18, nowTs, queueEmpty, bps) {
    var share = bps != null && big(bps) !== BPS;
    var rest = share ? restTerms(pos, bps) : null;
    var q = quote(pos, c, px18);
    var held = big(nowTs) - pos.openedAt; if (held < 0n) held = 0n;
    var borrow = borrowFee(notional(pos), pos.borrowRateX10, held, pos.borrowFreeHours);
    var coll = collateral(pos), amount = q.amount, forfeited = q.forfeited, restAmount = 0n;
    if (rest && rest.marginUsdc > 0n) {
      var rq = quote(rest, c, px18);
      var gain = amount + forfeited - rq.amount - rq.forfeited;
      amount -= rq.amount;
      if (q.isWin) { var cap = pos.maxProfitUsdc - rest.maxProfitUsdc; if (amount > cap) amount = cap; }
      forfeited = gain > amount ? gain - amount : 0n;
      restAmount = rq.amount;
      borrow -= borrowFee(notional(rest), rest.borrowRateX10, held, rest.borrowFreeHours);
      coll -= collateral(rest);
    }
    var pnl = 0n, fee = 0n, payout;
    var lossBps = queueEmpty === false ? 0n : pos.lossFeeBps;
    if (amount === 0n) {
      payout = coll;
    } else if (q.isWin) {
      fee = winFee(amount + restAmount, pos.winFeeBps) - winFee(restAmount, pos.winFeeBps);
      pnl = amount - fee;
      payout = coll + pnl;
    } else {
      fee = splitLoss(amount + restAmount, lossBps).fee - splitLoss(restAmount, lossBps).fee;
      pnl = -amount;
      payout = coll - amount;
    }
    if (borrow > payout) borrow = payout;
    payout -= borrow;
    var tradeFee = sizeFee(pos.feeShareX10 || 0n, pos.marginUsdc, rest ? rest.marginUsdc : 0n);
    if (tradeFee > payout) tradeFee = payout;
    payout -= tradeFee;
    return { pnl: pnl, fee: fee, payout: payout, borrow: borrow, tradeFee: tradeFee, isWin: q.isWin, amount: amount, forfeited: forfeited, flat: amount === 0n, rest: rest };
  }

  function positionBust(pos) {
    var raw = rawEntry(pos.entryPx18, pos.isLong, pos.entryDeadbandBps);
    if (!(pos.addedMarginUsdc > 0n)) return bustPrice(raw, pos.isLong, pos.leverage);
    return bustPriceOf(raw, pos.isLong, collateral(pos), notional(pos));
  }

  function value(pos, c, px18, nowTs, queueEmpty) {
    var bust = positionBust(pos);
    if (isBusted(px18, bust, pos.isLong)) {
      var coll = collateral(pos), lf = splitLiquidation(coll, queueEmpty === false ? 0n : pos.lossFeeBps);
      return { pnl: -coll, fee: lf.fee, payout: 0n, borrow: 0n, tradeFee: 0n, isWin: false, amount: coll, forfeited: 0n, flat: false, liquidated: true, bust: bust };
    }
    var r = previewClose(pos, c, px18, nowTs, queueEmpty);
    r.liquidated = false; r.bust = bust;
    return r;
  }

  function fill(keeperFill, px0, px1, takeMax) {
    if (keeperFill) return px1;
    return (px1 > px0) === takeMax ? px1 : px0;
  }

  function openEntry(fillPx18, isLong, entryDeadbandBps) { return spreadEntry(fillPx18, isLong, entryDeadbandBps); }

  function oracle18(rawPx, szDecimals) { return big(rawPx) * 10n ** BigInt(12 + Number(szDecimals)); }

  function parseOracle(s, szDecimals) {
    if (typeof s !== 'string' && typeof s !== 'number') return null;
    var str = String(s).trim();
    var m = /^(\d+)(?:\.(\d+))?$/.exec(str);
    if (!m) return null;
    var dec = 6 - Number(szDecimals);
    if (dec < 0) return null;
    var frac = (m[2] || '').replace(/0+$/, '');
    if (frac.length > dec) return null;
    var raw = BigInt(m[1] + (frac + '0'.repeat(dec)).slice(0, dec));
    return raw > 0n ? raw : null;
  }

  function usd(x) { return Number(x) / 1e6; }
  function px(x18) { return Number(x18) / 1e18; }

  var S = {
    ONE: ONE, BPS: BPS, mulDiv: mulDiv,
    deadbandExit: deadbandExit, spreadEntry: spreadEntry, rawEntry: rawEntry, borrowFee: borrowFee,
    bustPrice: bustPrice, bustPriceOf: bustPriceOf, isBusted: isBusted, rawGain: rawGain, impactScaleE18: impactScaleE18,
    adjustedGain: adjustedGain, winFee: winFee, cappedLoss: cappedLoss, splitLoss: splitLoss, splitLiquidation: splitLiquidation,
    feeShare: feeShare, sizeFee: sizeFee, stakeFor: stakeFor, amountFor: amountFor,
    position: position, curve: curve, collateral: collateral, restTerms: restTerms, quote: quote, previewClose: previewClose, positionBust: positionBust, value: value,
    fill: fill, openEntry: openEntry, oracle18: oracle18, parseOracle: parseOracle, usd: usd, px: px
  };
  if (typeof module === 'object' && module && module.exports) module.exports = S;
  else root.ConfettiSettle = S;
})(typeof self !== 'undefined' ? self : this);
