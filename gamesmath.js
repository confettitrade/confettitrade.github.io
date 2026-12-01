/* confetti_ — gamesmath.js
   The arithmetic of plinko, blackjack and hold'em, in one place for the three pages (plinko.js, blackjack.js,
   holdem.js), their demo game server (gamesdemo.js) and the check page (games_vectors.html). The same rules the
   contracts replay at settle (contracts/src/Plinko.sol, Blackjack.sol, Holdem.sol; GAMES_SPEC.md and
   GAMES_SPEC_ADDENDA.md) and the game server deals by; games_vectors.html holds this file against the kit's own
   worked games (ops/games/vectors.json) and prints PASS per row.

   - a game's randomness: the server's seed is fixed before the bet (its hash, the commit, is in the signed bet), the
     player's seed is made in the browser, and draw i of game g is h_i = keccak256(serverSeed ++ playerSeed ++ g ++ uint32 i);
   - plinko: bounce j goes right when bit j of h_0 is 1; the slot is the number of rights; the nine tables;
   - blackjack: card i is h_i mod 52 (an endless shoe); the hand replayed from the draws and the player's decisions;
     the open holds up to four stakes (what a double or a split needs) and what is not used comes back with the result;
   - hold'em: one deck shuffled forward by the draws (Fisher-Yates); the best five of seven; the dealer's pair of fours;
     the ante table; the open holds the ante and the call (3 x ante) and a fold gives the call back;
   - the signed messages (EIP-712), as the contracts hash them;
   - THE WIRE: one small adapter per game between the socket's frames (GAMES_SPEC_ADDENDA.md H) and what the pages
     draw. It is the only place the frame fields are named.

   Money is USDC with 6 decimals, as BigInt. Multipliers are whole hundredths (x100: 100 = 1.00x). keccak256 is written
   out here (no library), so a game can be checked with nothing but this file. */
(function (root) {
  'use strict';

  /* ==== keccak256 (Keccak-f[1600] on 32-bit halves, rate 136, the 0x01 pad Ethereum uses) ==== */
  var RC = new Int32Array([1, 0, 0x8082, 0, 0x808a, 0x80000000, 0x80008000, 0x80000000, 0x808b, 0, 0x80000001, 0, 0x80008081, 0x80000000, 0x8009, 0x80000000,
    0x8a, 0, 0x88, 0, 0x80008009, 0, 0x8000000a, 0, 0x8000808b, 0, 0x8b, 0x80000000, 0x8089, 0x80000000, 0x8003, 0x80000000, 0x8002, 0x80000000,
    0x80, 0x80000000, 0x800a, 0, 0x8000000a, 0x80000000, 0x80008081, 0x80000000, 0x8080, 0x80000000, 0x80000001, 0, 0x80008008, 0x80000000]);
  var ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14];
  var PI = []; (function () { for (var x = 0; x < 5; x++) for (var y = 0; y < 5; y++) PI[x + 5 * y] = y + 5 * ((2 * x + 3 * y) % 5); })();
  var KL = new Int32Array(25), KH = new Int32Array(25), BL = new Int32Array(25), BH = new Int32Array(25), CL = new Int32Array(5), CH = new Int32Array(5);
  function f1600(L, H) {
    var r, x, y, i, n, l, h, dl, dh, ol, oh, m;
    for (r = 0; r < 24; r++) {
      for (x = 0; x < 5; x++) { CL[x] = L[x] ^ L[x + 5] ^ L[x + 10] ^ L[x + 15] ^ L[x + 20]; CH[x] = H[x] ^ H[x + 5] ^ H[x + 10] ^ H[x + 15] ^ H[x + 20]; }
      for (x = 0; x < 5; x++) {
        l = CL[(x + 1) % 5]; h = CH[(x + 1) % 5];
        dl = CL[(x + 4) % 5] ^ ((l << 1) | (h >>> 31)); dh = CH[(x + 4) % 5] ^ ((h << 1) | (l >>> 31));
        for (y = 0; y < 25; y += 5) { L[x + y] ^= dl; H[x + y] ^= dh; }
      }
      for (i = 0; i < 25; i++) {
        n = ROT[i]; l = L[i]; h = H[i];
        if (n === 0) { ol = l; oh = h; }
        else if (n < 32) { ol = (l << n) | (h >>> (32 - n)); oh = (h << n) | (l >>> (32 - n)); }
        else { m = n - 32; ol = (h << m) | (l >>> (32 - m)); oh = (l << m) | (h >>> (32 - m)); }
        BL[PI[i]] = ol; BH[PI[i]] = oh;
      }
      for (y = 0; y < 25; y += 5) for (x = 0; x < 5; x++) {
        L[x + y] = BL[x + y] ^ (~BL[(x + 1) % 5 + y] & BL[(x + 2) % 5 + y]);
        H[x + y] = BH[x + y] ^ (~BH[(x + 1) % 5 + y] & BH[(x + 2) % 5 + y]);
      }
      L[0] ^= RC[2 * r]; H[0] ^= RC[2 * r + 1];
    }
  }
  function keccak256(bytes) {
    var rate = 136, n = bytes.length, len = (Math.floor(n / rate) + 1) * rate, p = new Uint8Array(len), off, i, o, out = new Uint8Array(32);
    p.set(bytes); p[n] ^= 0x01; p[len - 1] ^= 0x80;
    KL.fill(0); KH.fill(0);
    for (off = 0; off < len; off += rate) {
      for (i = 0; i < 17; i++) {
        o = off + i * 8;
        KL[i] ^= p[o] | (p[o + 1] << 8) | (p[o + 2] << 16) | (p[o + 3] << 24);
        KH[i] ^= p[o + 4] | (p[o + 5] << 8) | (p[o + 6] << 16) | (p[o + 7] << 24);
      }
      f1600(KL, KH);
    }
    for (i = 0; i < 4; i++) {
      out[i * 8] = KL[i] & 255; out[i * 8 + 1] = (KL[i] >>> 8) & 255; out[i * 8 + 2] = (KL[i] >>> 16) & 255; out[i * 8 + 3] = (KL[i] >>> 24) & 255;
      out[i * 8 + 4] = KH[i] & 255; out[i * 8 + 5] = (KH[i] >>> 8) & 255; out[i * 8 + 6] = (KH[i] >>> 16) & 255; out[i * 8 + 7] = (KH[i] >>> 24) & 255;
    }
    return out;
  }

  /* ---- bytes and hex ---- */
  function isHex32(s) { return typeof s === 'string' && /^0x[0-9a-fA-F]{64}$/.test(s); }
  function bytesOf(hex) { var s = String(hex).replace(/^0x/, ''), out = new Uint8Array(s.length / 2), i; for (i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16); return out; }
  var HX = []; for (var hx = 0; hx < 256; hx++) HX.push((hx < 16 ? '0' : '') + hx.toString(16));
  function hexOf(b) { var s = '0x', i; for (i = 0; i < b.length; i++) s += HX[b[i]]; return s; }
  function keccakHex(hex) { return hexOf(keccak256(bytesOf(hex))); }
  function word(v) { var s = BigInt(v).toString(16); while (s.length < 64) s = '0' + s; return s; }
  function randomHex32() { var b = new Uint8Array(32); (root.crypto || require('crypto').webcrypto).getRandomValues(b); return hexOf(b); }

  /* ==== fair dealing (GAMES_SPEC 1.3; ADDENDA A) ==== */
  function commitOf(serverSeed) { return keccakHex(serverSeed); }
  /* h_i = keccak256(abi.encodePacked(bytes32 serverSeed, bytes32 playerSeed, uint256 gameId, uint32 i)): 100 bytes */
  function drawHash(serverSeed, playerSeed, gameId, i) {
    var b = new Uint8Array(100), g = BigInt(gameId), k;
    b.set(bytesOf(serverSeed), 0); b.set(bytesOf(playerSeed), 32);
    for (k = 0; k < 32; k++) b[95 - k] = Number((g >> BigInt(8 * k)) & 255n);
    b[96] = (i >>> 24) & 255; b[97] = (i >>> 16) & 255; b[98] = (i >>> 8) & 255; b[99] = i & 255;
    return hexOf(keccak256(b));
  }
  /* a dealer of draws for one game: draw(i) -> h_i as BigInt, each worked out once */
  function drawer(serverSeed, playerSeed, gameId) { var memo = {}; return function (i) { return memo[i] || (memo[i] = BigInt(drawHash(serverSeed, playerSeed, gameId, i))); }; }

  /* ==== the signed messages (EIP-712; ADDENDA B) ==== */
  function utf8(s) { return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s) : Uint8Array.from(Buffer.from(s, 'utf8')); }
  function typeHash(s) { return hexOf(keccak256(utf8(s))).slice(2); }
  var T_DOMAIN = typeHash('EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)'), H_VERSION = typeHash('1');
  var MSG = {
    plinko: { name: 'ConfettiPlinko', bet: 'Bet(address player,uint256 stake,uint8 rows,uint8 risk,bytes32 commit,bytes32 playerSeed,uint64 nonce)', betFields: ['player', 'stake', 'rows', 'risk', 'commit', 'playerSeed', 'nonce'] },
    blackjack: { name: 'ConfettiBlackjack', bet: 'Bet(address player,uint256 stake,bytes32 commit,bytes32 playerSeed,uint64 nonce)', betFields: ['player', 'stake', 'commit', 'playerSeed', 'nonce'],
      act: 'Action(uint256 gameId,uint8 step,uint8 kind)' },
    holdem: { name: 'ConfettiHoldem', bet: 'Bet(address player,uint256 ante,bytes32 commit,bytes32 playerSeed,uint64 nonce)', betFields: ['player', 'ante', 'commit', 'playerSeed', 'nonce'],
      act: 'Action(uint256 gameId,uint8 step,uint8 kind)' },
    /* the second hold'em contract (HoldemCapped: the table limit): the same domain name at its own address; its bet
       carries payCap, the table's limit the page showed the player (games3) */
    holdem2: { name: 'ConfettiHoldem', bet: 'Bet(address player,uint256 ante,uint256 payCap,bytes32 commit,bytes32 playerSeed,uint64 nonce)', betFields: ['player', 'ante', 'payCap', 'commit', 'playerSeed', 'nonce'],
      act: 'Action(uint256 gameId,uint8 step,uint8 kind)' },
    /* the second plinko contract (the bigger boards: 8 to 24 rows): the same domain name at its own address, the same
       bet (plinko-big) */
    plinko2: { name: 'ConfettiPlinko', bet: 'Bet(address player,uint256 stake,uint8 rows,uint8 risk,bytes32 commit,bytes32 playerSeed,uint64 nonce)', betFields: ['player', 'stake', 'rows', 'risk', 'commit', 'playerSeed', 'nonce'] },
    /* the third plinko contract (Plinko3: plinko2's boards, the whole bankroll is the limit, nothing ever owed): its
       ball carries payCap, the limit the page showed (two figures of everything free), under its own name */
    plinko3: { name: 'ConfettiPlinko3', bet: 'Bet(address player,uint256 stake,uint256 payCap,uint8 rows,uint8 risk,bytes32 commit,bytes32 playerSeed,uint64 nonce)', betFields: ['player', 'stake', 'payCap', 'rows', 'risk', 'commit', 'playerSeed', 'nonce'] },
    /* the third (Holdem3: the whole bankroll is the limit, nothing ever owed): holdem2's messages under its own name */
    holdem3: { name: 'ConfettiHoldem3', bet: 'Bet(address player,uint256 ante,uint256 payCap,bytes32 commit,bytes32 playerSeed,uint64 nonce)', betFields: ['player', 'ante', 'payCap', 'commit', 'playerSeed', 'nonce'],
      act: 'Action(uint256 gameId,uint8 step,uint8 kind)' },
    /* the fourth (Holdem4: a capped win, nothing ever owed): holdem3's messages under its own name */
    holdem4: { name: 'ConfettiHoldem4', bet: 'Bet(address player,uint256 ante,uint256 payCap,bytes32 commit,bytes32 playerSeed,uint64 nonce)', betFields: ['player', 'ante', 'payCap', 'commit', 'playerSeed', 'nonce'],
      act: 'Action(uint256 gameId,uint8 step,uint8 kind)' }
  };
  Object.keys(MSG).forEach(function (g) { MSG[g].tName = typeHash(MSG[g].name); MSG[g].tBet = typeHash(MSG[g].bet); if (MSG[g].act) MSG[g].tAct = typeHash(MSG[g].act); });
  function domainSeparator(game, chainId, contract) { return keccakHex('0x' + T_DOMAIN + MSG[game].tName + H_VERSION + word(chainId) + word(contract)); }
  function digest(dom, structHex) { return keccakHex('0x1901' + dom.slice(2) + keccakHex('0x' + structHex).slice(2)); }
  function betDigest(game, dom, b) { var m = MSG[game]; return digest(dom, m.tBet + m.betFields.map(function (f) { return word(b[f]); }).join('')); }
  function actDigest(game, dom, a) { return digest(dom, MSG[game].tAct + word(a.gameId) + word(a.step) + word(a.kind)); }
  /* the decisions as the contracts number them (ADDENDA B): 0 is never a decision */
  var KINDS = { blackjack: { hit: 1, stand: 2, double: 3, split: 4 }, holdem: { call: 1, fold: 2 } };
  function kindName(game, n) { var t = KINDS[game], k; for (k in t) if (t[k] === Number(n)) return k; return ''; }

  /* ==== PLINKO (GAMES_SPEC 2; ADDENDA C) ==== */
  var ROWS = [8, 12, 16], RISKS = ['low', 'medium', 'high'];
  /* the nine tables, x100, edge to edge: the contract's constants (ADDENDA C.2), copied here once. The live page reads
     them again from the server's status frame and plays by those; games_vectors.html holds these to the kit's vectors. */
  var TABLES = {
    8: [[523, 256, 134, 79, 55, 79, 134, 256, 523], [1200, 363, 134, 61, 40, 61, 134, 363, 1200], [2800, 492, 113, 37, 20, 37, 113, 492, 2800]],
    12: [[900, 475, 265, 159, 108, 76, 65, 76, 108, 159, 265, 475, 900], [3000, 1300, 453, 200, 99, 54, 40, 54, 99, 200, 453, 1300, 3000],
      [16000, 2900, 675, 187, 64, 32, 20, 32, 64, 187, 675, 2900, 16000]],
    16: [[1500, 822, 476, 288, 187, 128, 96, 78, 70, 78, 96, 128, 187, 288, 476, 822, 1500], [12000, 4400, 1800, 687, 303, 145, 78, 46, 35, 46, 78, 145, 303, 687, 1800, 4400, 12000],
      [80000, 16700, 3900, 900, 311, 114, 50, 29, 20, 29, 50, 114, 311, 900, 3900, 16700, 80000]]
  };
  /* THE BIGGER BOARDS (plinko-big; the second plinko contract, "plinko2"): every board from 8 to 24 rows, 51 tables.
     8, 12 and 16 are the nine above, number for number. Every other one is symmetric, never pays less toward an edge
     than nearer the middle, has an edge of 1,000x at most, and returns 99.00% exactly over all 2^rows paths (the sum of
     C(rows, k) x table[k] is 99 x 2^rows: games_vectors.html does the sum). A ball's path there is fixed by its two
     seeds alone: DRAW_ID (0) stands in the game id's place, as in the five newer games (gamesmath2.js). */
  var ROWS2 = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24], PLINKO2_DRAW_ID = 0;
  var TABLES2 = {
    8: [[523, 256, 134, 79, 55, 79, 134, 256, 523],
      [1200, 363, 134, 61, 40, 61, 134, 363, 1200],
      [2800, 492, 113, 37, 20, 37, 113, 492, 2800]],
    9: [[600, 300, 162, 97, 64, 64, 97, 162, 300, 600],
      [1500, 492, 187, 82, 46, 46, 82, 187, 492, 1500],
      [4200, 776, 181, 55, 24, 24, 55, 181, 776, 4200]],
    10: [[700, 356, 196, 116, 78, 58, 78, 116, 196, 356, 700],
      [1900, 659, 252, 114, 59, 38, 59, 114, 252, 659, 1900],
      [6600, 1200, 280, 84, 34, 18, 34, 84, 280, 1200, 6600]],
    11: [[803, 414, 229, 138, 90, 67, 67, 90, 138, 229, 414, 803],
      [2420, 864, 340, 150, 75, 46, 46, 75, 150, 340, 864, 2420],
      [9900, 1900, 439, 125, 46, 23, 23, 46, 125, 439, 1900, 9900]],
    12: [[900, 475, 265, 159, 108, 76, 65, 76, 108, 159, 265, 475, 900],
      [3000, 1300, 453, 200, 99, 54, 40, 54, 99, 200, 453, 1300, 3000],
      [16000, 2900, 675, 187, 64, 32, 20, 32, 64, 187, 675, 2900, 16000]],
    13: [[1100, 573, 317, 191, 122, 87, 69, 69, 87, 122, 191, 317, 573, 1100],
      [4220, 1540, 620, 267, 129, 69, 44, 44, 69, 129, 267, 620, 1540, 4220],
      [24500, 4670, 1030, 286, 94, 40, 23, 23, 40, 94, 286, 1030, 4670, 24500]],
    14: [[1200, 636, 362, 217, 141, 99, 77, 69, 77, 99, 141, 217, 362, 636, 1200],
      [6000, 2180, 857, 366, 169, 88, 52, 36, 52, 88, 169, 366, 857, 2180, 6000],
      [36000, 7020, 1620, 439, 142, 57, 28, 17, 28, 57, 142, 439, 1620, 7020, 36000]],
    15: [[1300, 709, 408, 249, 164, 112, 86, 72, 72, 86, 112, 164, 249, 408, 709, 1300],
      [8500, 3070, 1200, 500, 226, 112, 61, 41, 41, 61, 112, 226, 500, 1200, 3070, 8500],
      [54000, 10500, 2460, 662, 211, 77, 38, 22, 22, 38, 77, 211, 662, 2460, 10500, 54000]],
    16: [[1500, 822, 476, 288, 187, 128, 96, 78, 70, 78, 96, 128, 187, 288, 476, 822, 1500],
      [12000, 4400, 1800, 687, 303, 145, 78, 46, 35, 46, 78, 145, 303, 687, 1800, 4400, 12000],
      [80000, 16700, 3900, 900, 311, 114, 50, 29, 20, 29, 50, 114, 311, 900, 3900, 16700, 80000]],
    17: [[1680, 934, 543, 332, 214, 147, 107, 85, 73, 73, 85, 107, 147, 214, 332, 543, 934, 1680],
      [14600, 5570, 2190, 907, 404, 191, 99, 59, 39, 39, 59, 99, 191, 404, 907, 2190, 5570, 14600],
      [84300, 19800, 5150, 1480, 476, 176, 73, 36, 22, 22, 36, 73, 176, 476, 1480, 5150, 19800, 84300]],
    18: [[1930, 1090, 616, 375, 244, 167, 121, 94, 78, 71, 78, 94, 121, 167, 244, 375, 616, 1090, 1930],
      [18000, 6950, 2810, 1200, 537, 258, 131, 73, 46, 33, 46, 73, 131, 258, 537, 1200, 2810, 6950, 18000],
      [88000, 22800, 6720, 2100, 706, 261, 108, 51, 28, 20, 28, 51, 108, 261, 706, 2100, 6720, 22800, 88000]],
    19: [[2170, 1210, 702, 430, 278, 189, 136, 104, 84, 74, 74, 84, 104, 136, 189, 278, 430, 702, 1210, 2170],
      [20600, 8600, 3600, 1560, 708, 339, 173, 93, 55, 37, 37, 55, 93, 173, 339, 708, 1560, 3600, 8600, 20600],
      [90900, 26900, 8390, 2780, 994, 379, 158, 73, 38, 23, 23, 38, 73, 158, 379, 994, 2780, 8390, 26900, 90900]],
    20: [[2400, 1370, 788, 486, 314, 210, 150, 113, 93, 79, 74, 79, 93, 113, 150, 210, 314, 486, 788, 1370, 2400],
      [25000, 10500, 4470, 2010, 922, 444, 226, 121, 69, 44, 32, 44, 69, 121, 226, 444, 922, 2010, 4470, 10500, 25000],
      [93500, 29400, 10400, 3690, 1340, 538, 229, 104, 52, 29, 20, 29, 52, 104, 229, 538, 1340, 3690, 10400, 29400, 93500]],
    21: [[2700, 1520, 888, 546, 354, 238, 169, 128, 100, 84, 76, 76, 84, 100, 128, 169, 238, 354, 546, 888, 1520, 2700],
      [29000, 12800, 5570, 2540, 1190, 578, 298, 158, 88, 52, 35, 35, 52, 88, 158, 298, 578, 1190, 2540, 5570, 12800, 29000],
      [95500, 33800, 12400, 4580, 1810, 744, 320, 144, 72, 39, 23, 23, 39, 72, 144, 320, 744, 1810, 4580, 12400, 33800, 95500]],
    22: [[3000, 1670, 994, 611, 394, 267, 188, 138, 107, 90, 80, 80, 80, 90, 107, 138, 188, 267, 394, 611, 994, 1670, 3000],
      [33000, 14600, 6750, 3150, 1500, 754, 386, 201, 112, 65, 42, 33, 42, 65, 112, 201, 386, 754, 1500, 3150, 6750, 14600, 33000],
      [97200, 36700, 14100, 5640, 2310, 993, 438, 206, 101, 52, 30, 18, 30, 52, 101, 206, 438, 993, 2310, 5640, 14100, 36700, 97200]],
    23: [[3480, 1930, 1150, 695, 445, 299, 209, 154, 120, 97, 85, 78, 78, 85, 97, 120, 154, 209, 299, 445, 695, 1150, 1930, 3480],
      [36600, 17100, 8080, 3850, 1880, 949, 491, 262, 144, 84, 51, 34, 34, 51, 84, 144, 262, 491, 949, 1880, 3850, 8080, 17100, 36600],
      [98700, 39500, 16100, 6790, 2910, 1290, 588, 278, 137, 70, 39, 24, 24, 39, 70, 137, 278, 588, 1290, 2910, 6790, 16100, 39500, 98700]],
    24: [[3850, 2190, 1240, 773, 494, 329, 232, 169, 130, 105, 90, 82, 78, 82, 90, 105, 130, 169, 232, 329, 494, 773, 1240, 2190, 3850],
      [42000, 19700, 9490, 4660, 2320, 1180, 620, 333, 186, 105, 63, 42, 31, 42, 63, 105, 186, 333, 620, 1180, 2320, 4660, 9490, 19700, 42000],
      [100000, 42200, 18100, 8040, 3580, 1640, 773, 375, 188, 97, 52, 29, 20, 29, 52, 97, 188, 375, 773, 1640, 3580, 8040, 18100, 42200, 100000]]
  };
  /* which plinko the page plays by: 1 the first contract (8, 12, 16), 2 the bigger boards. Everything below that names
     no version reads the one in use; without a call it is the first, exactly as before. */
  var PL = { v: 1 };
  function plinkoUse(v) { PL.v = v === 2 ? 2 : 1; return PL.v; }
  function plinkoRows() { return PL.v === 2 ? ROWS2 : ROWS; }
  function tablesNow() { return PL.v === 2 ? TABLES2 : TABLES; }
  function plinkoTable(rows, risk) { var t = tablesNow()[rows]; return t ? t[typeof risk === 'number' ? risk : RISKS.indexOf(risk)] || null : null; }
  /* the tables the page plays by: the server's (status frame) once they are in, these before. True when they changed. */
  function setTables(t) {
    if (!t || typeof t !== 'object') return false;
    var rows = plinkoRows(), T = tablesNow();
    var ok = rows.every(function (r) { var a = t[r] || t[String(r)]; return Array.isArray(a) && a.length === 3 && a.every(function (x) { return Array.isArray(x) && x.length === r + 1 && x.every(function (v) { return Number(v) > 0; }); }); });
    if (!ok) return false;
    var was = JSON.stringify(T);
    rows.forEach(function (r) { T[r] = (t[r] || t[String(r)]).map(function (x) { return x.map(Number); }); });
    return JSON.stringify(T) !== was;
  }
  /* the bounces: bit j of h_0 (bit 0 the lowest) for j < rows, 1 = right */
  function pathOf(bitsNum, rows) { var v = BigInt(bitsNum), out = [], j; for (j = 0; j < rows; j++) out.push(Number((v >> BigInt(j)) & 1n)); return out; }
  function plinkoBits(h, rows) { return pathOf(BigInt(h) & ((1n << BigInt(rows)) - 1n), rows); }
  function plinkoPathBits(h, rows) { return Number(BigInt(h) & ((1n << BigInt(rows)) - 1n)); }
  function plinkoSlot(h, rows) { return plinkoBits(h, rows).reduce(function (a, b) { return a + b; }, 0); }
  function plinkoPay(stake6, rows, risk, slot) { return BigInt(stake6) * BigInt(plinkoTable(rows, risk)[slot]) / 100n; }
  function choose(n, k) { var r = 1, i; for (i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; }
  function slotChance(rows, k) { return choose(rows, k) / Math.pow(2, rows); }
  /* the expected return of a table under the binomial distribution, as a fraction (0.99 = 99%) */
  function plinkoReturn(rows, risk) { var t = plinkoTable(rows, risk), s = 0, k; for (k = 0; k <= rows; k++) s += slotChance(rows, k) * t[k] / 100; return s; }
  /* the largest stake a ball may be on a table by its largest win alone (ADDENDA C.3, exact since its 12:00 line: the
     profit is rounded down as it is paid), in USDC units */
  function plinkoMaxStake6(rows, risk, maxWin6) { var top = BigInt(plinkoTable(rows, risk)[0]); return top <= 100n ? null : (BigInt(maxWin6) * 100n + 99n) / (top - 100n); }
  function plinkoGame(serverSeed, playerSeed, gameId, rows, risk, stake6) {
    var h = drawHash(serverSeed, playerSeed, gameId, 0), bits = plinkoBits(h, rows), slot = bits.reduce(function (a, b) { return a + b; }, 0);
    return { h: h, bits: bits, pathBits: plinkoPathBits(h, rows), path: bits.map(function (b) { return b ? 'R' : 'L'; }).join(''), slot: slot, x100: plinkoTable(rows, risk)[slot], payout: plinkoPay(stake6, rows, risk, slot) };
  }
  /* a ball of the bigger boards, whatever the page plays by: h_0 = keccak256(serverSeed, playerSeed, 0, 0); bounce j
     goes right when bit j of h_0 is 1, for j < rows (up to 24); the slot is the number of rights; the 51 tables */
  function plinko2Hash(serverSeed, playerSeed) { return drawHash(serverSeed, playerSeed, PLINKO2_DRAW_ID, 0); }
  function plinko2Table(rows, risk) { var t = TABLES2[rows]; return t ? t[typeof risk === 'number' ? risk : RISKS.indexOf(risk)] || null : null; }
  function plinko2Game(serverSeed, playerSeed, rows, risk, stake6) {
    var h = plinko2Hash(serverSeed, playerSeed), bits = plinkoBits(h, rows), slot = bits.reduce(function (a, b) { return a + b; }, 0), x = plinko2Table(rows, risk)[slot];
    return { h: h, bits: bits, pathBits: plinkoPathBits(h, rows), path: bits.map(function (b) { return b ? 'R' : 'L'; }).join(''), slot: slot, x100: x, payout: BigInt(stake6) * BigInt(x) / 100n };
  }
  /* a table's return, exactly: [the sum of C(rows, k) x table[k], 100 x 2^rows] as BigInt (99.00% is num x 100 = 99 x den) */
  function plinkoReturnExact(table) {
    var rows = table.length - 1, num = 0n, c = 1n, k;
    for (k = 0; k <= rows; k++) { num += c * BigInt(table[k]); c = c * BigInt(rows - k) / BigInt(k + 1); }
    return [num, 100n * (1n << BigInt(rows))];
  }

  /* ==== CARDS (ADDENDA A): 0..51, rank = card % 13 (0 ace, 1 two ... 12 king), suit = card / 13 (spades, hearts,
     diamonds, clubs). rankOf gives the poker value 2..14 (14 the ace); suitOf 's' 'h' 'd' 'c'. ==== */
  var SUITS = ['s', 'h', 'd', 'c'];
  function rankOf(c) { var r = c % 13; return r === 0 ? 14 : r + 1; }
  function suitOf(c) { return SUITS[Math.floor(c / 13)]; }
  function cardFromHash(h) { return Number(BigInt(h) % 52n); }
  var RANK_CH = { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  var RANK_ONE = { 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 11: 'jack', 12: 'queen', 13: 'king', 14: 'ace' };
  var RANK_MANY = { 2: 'twos', 3: 'threes', 4: 'fours', 5: 'fives', 6: 'sixes', 7: 'sevens', 8: 'eights', 9: 'nines', 10: 'tens', 11: 'jacks', 12: 'queens', 13: 'kings', 14: 'aces' };
  var SUIT_NAME = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };
  function cardName(c) { return RANK_ONE[rankOf(c)] + ' of ' + SUIT_NAME[suitOf(c)]; }
  function cardShort(c) { return RANK_CH[rankOf(c)] + { s: '♠', h: '♥', d: '♦', c: '♣' }[suitOf(c)]; }
  /* the vectors' own short names: "As", "10h", "Kd" */
  function cardCode(c) { return RANK_CH[rankOf(c)] + suitOf(c); }

  /* ==== BLACKJACK (GAMES_SPEC 3; ADDENDA D, F) ==== */
  function bjValue(c) { var r = rankOf(c); return r === 14 ? 1 : r >= 10 ? 10 : r; }
  function bjTotal(cards) {
    var t = 0, aces = 0;
    cards.forEach(function (c) { var v = bjValue(c); t += v; if (v === 1) aces++; });
    return aces && t + 10 <= 21 ? { total: t + 10, soft: true } : { total: t, soft: false };
  }
  function twentyOneOfTwo(cards) { return cards.length === 2 && bjTotal(cards).total === 21; }
  /* one game, in order: the demo server deals by it, the page works out from it what a hand totals and may do, and the
     check replays it. draw(i) gives card i; units: the stakes held at the open (1..4). Every card it takes is an event
     { i, card, to } (to: 'p0' the first hand, 'p1' the second, 'd' the dealer). */
  function BJGame(stake6, draw, units) {
    this.stake = BigInt(stake6); this.draw = draw; this.units = units == null ? 4 : Number(units);
    this.k = 0; this.step = 0; this.used = 1; this.events = []; this.notes = [];
    this.hands = [{ cards: [], doubled: false, split: false, done: false }]; this.dealer = []; this.cur = 0; this.phase = 'deal'; this.dealerDone = false; this.nat = false;
  }
  BJGame.prototype.take = function (to) {
    var c = this.draw(this.k), ev = { i: this.k, card: c, to: to };
    this.k++;
    if (to === 'd') this.dealer.push(c); else this.hands[to === 'p1' ? 1 : 0].cards.push(c);
    this.events.push(ev);
    return ev;
  };
  BJGame.prototype.start = function () {
    this.take('p0'); this.take('d'); this.take('p0');
    this.nat = twentyOneOfTwo(this.hands[0].cards);
    this.phase = 'player';
    if (this.nat) { this.hands[0].done = true; this.cur = -1; this.dealerPlay(); }
    return this.events.slice();
  };
  BJGame.prototype.natural = function () { return this.nat; };
  BJGame.prototype.playerDone = function () { return this.cur === -1; };
  BJGame.prototype.hand = function () { return this.hands[this.cur]; };
  /* what the rules allow the hand in play (rules) and what the stakes held allow too (legal) */
  BJGame.prototype.rules = function () {
    if (this.playerDone() || this.phase !== 'player') return { hit: false, stand: false, double: false, split: false };
    var hd = this.hand(), two = hd.cards.length === 2;
    return { hit: true, stand: true, double: two, split: two && this.hands.length === 1 && rankOf(hd.cards[0]) === rankOf(hd.cards[1]) };
  };
  BJGame.prototype.legal = function () { var r = this.rules(), held = this.used < this.units; r.double = r.double && held; r.split = r.split && held; return r; };
  BJGame.prototype.checkHand = function (i) { if (bjTotal(this.hands[i].cards).total >= 21) { this.hands[i].done = true; this.advance(); } };
  /* a hand's turn begins: a split hand gets its second card now (a split ace: that card only) */
  BJGame.prototype.enter = function (i) {
    var hd = this.hands[i];
    if (hd.cards.length === 1) {
      this.take(i === 1 ? 'p1' : 'p0');
      if (rankOf(hd.cards[0]) === 14) { hd.done = true; this.advance(); return; }
    }
    this.checkHand(i);
  };
  BJGame.prototype.advance = function () {
    if (this.cur === -1) return;
    var n = this.cur + 1;
    if (n < this.hands.length) { this.cur = n; this.enter(n); }
    else { this.cur = -1; this.dealerPlay(); }
  };
  /* kind: 'hit' | 'stand' | 'double' | 'split'. Returns the cards it brought (and the dealer's, when it ends the turn).
     A double or split with no held stake left is played as a stand (ADDENDA D, F). */
  BJGame.prototype.act = function (kind) {
    if (this.playerDone()) throw new Error('the player has finished');
    var n0 = this.events.length, hd = this.hand(), i = this.cur, step = this.step;
    if (kind === 'hit') { this.step++; this.take(i === 1 ? 'p1' : 'p0'); this.checkHand(i); }
    else if (kind === 'stand') { this.step++; hd.done = true; this.advance(); }
    else if (kind === 'double') {
      if (hd.cards.length !== 2) throw new Error('a double needs a hand of two cards');
      this.step++;
      if (this.used >= this.units) { this.notes.push({ step: step, kind: 'double', as: 'stand' }); hd.done = true; this.advance(); }
      else { this.used++; hd.doubled = true; this.take(i === 1 ? 'p1' : 'p0'); hd.done = true; this.advance(); }
    } else if (kind === 'split') {
      if (this.hands.length !== 1 || hd.cards.length !== 2 || rankOf(hd.cards[0]) !== rankOf(hd.cards[1])) throw new Error('a split needs a pair of the same rank');
      this.step++;
      if (this.used >= this.units) { this.notes.push({ step: step, kind: 'split', as: 'stand' }); hd.done = true; this.advance(); }
      else {
        this.used++;
        this.hands = [{ cards: [hd.cards[0]], doubled: false, split: true, done: false }, { cards: [hd.cards[1]], doubled: false, split: true, done: false }];
        this.cur = 0; this.enter(0);
      }
    } else throw new Error('no such decision ' + kind);
    return this.events.slice(n0);
  };
  /* the player is gone: every hand still to play stands (a split hand first gets its second card) */
  BJGame.prototype.standTheRest = function () { var n0 = this.events.length; while (!this.playerDone()) { this.hand().done = true; this.advance(); } return this.events.slice(n0); };
  /* the dealer: his second card; on to 17 only when the player has no blackjack, he has none, and a hand is not bust */
  BJGame.prototype.dealerPlay = function () {
    if (this.dealerDone) return;
    this.phase = 'dealer';
    this.take('d'); this.dealerDone = true;
    if (!(this.nat || twentyOneOfTwo(this.dealer) || this.hands.every(function (hd) { return bjTotal(hd.cards).total > 21; }))) {
      while (bjTotal(this.dealer).total < 17) this.take('d');
    }
    this.phase = 'done';
  };
  /* what the game pays back in all (the hands' returns and the held stakes not used), and each hand's end:
     'blackjack' | 'win' | 'push' | 'lose' | 'bust' | 'dealer blackjack' */
  BJGame.prototype.settle = function () {
    var S = this.stake, held = BigInt(this.units) * S, d = bjTotal(this.dealer), dBJ = twentyOneOfTwo(this.dealer), res = [], pay;
    if (this.nat) {
      pay = dBJ ? held : held + S * 3n / 2n; res = [dBJ ? 'push' : 'blackjack'];
    } else if (dBJ) {
      pay = held - S; res = this.hands.map(function () { return 'dealer blackjack'; });
    } else {
      pay = BigInt(this.units - this.used) * S;
      this.hands.forEach(function (hd) {
        var t = bjTotal(hd.cards).total, b = S * (hd.doubled ? 2n : 1n);
        if (t > 21) res.push('bust');
        else if (d.total > 21 || t > d.total) { res.push('win'); pay += 2n * b; }
        else if (t === d.total) { res.push('push'); pay += b; }
        else res.push('lose');
      });
    }
    return { payout: pay, held: held, used: this.used, results: res, dealerBJ: dBJ, dealerTotal: d.total, net: pay - held };
  };
  /* the whole game again, from the two seeds and the decisions in order (names or kind numbers): the contract's replay */
  function bjReplay(serverSeed, playerSeed, gameId, stake6, kinds, units) {
    var d = drawer(serverSeed, playerSeed, gameId), g = new BJGame(stake6, function (i) { return cardFromHash(d(i)); }, units);
    g.start();
    (kinds || []).forEach(function (k) { if (!g.playerDone()) g.act(typeof k === 'number' ? kindName('blackjack', k) : k); });
    var finished = g.playerDone();
    g.standTheRest();
    return { game: g, events: g.events, finished: finished, result: g.settle() };
  }

  /* ==== HOLD'EM against the house (GAMES_SPEC 4; ADDENDA E, F) ==== */
  /* the deck's first nine cards: deck[p] <-> deck[p + h_p mod (52 - p)] for p = 0..8 (position p is final after swap p);
     0, 1 the player's; 2, 3 the dealer's; 4, 5, 6 the flop; 7 the turn; 8 the river */
  function hmDeck(serverSeed, playerSeed, gameId) {
    var d = drawer(serverSeed, playerSeed, gameId), deck = [], p, j, t;
    for (p = 0; p < 52; p++) deck.push(p);
    for (p = 0; p < 9; p++) { j = p + Number(d(p) % BigInt(52 - p)); t = deck[p]; deck[p] = deck[j]; deck[j] = t; }
    return deck.slice(0, 9);
  }
  var CAT = { HIGH: 0, PAIR: 1, TWO: 2, TRIPS: 3, STRAIGHT: 4, FLUSH: 5, FULL: 6, QUADS: 7, SF: 8, ROYAL: 9 };
  /* five cards: a score that orders hands (category << 20 | r1 << 16 | ... | r5, the contract's own), and what the hand is */
  function eval5(cards) {
    var rs = cards.map(rankOf).sort(function (a, b) { return b - a; }), flush = cards.every(function (c) { return suitOf(c) === suitOf(cards[0]); });
    var cnt = {}, groups, i, top = 0, straight = false;
    rs.forEach(function (r) { cnt[r] = (cnt[r] || 0) + 1; });
    groups = Object.keys(cnt).map(Number).sort(function (a, b) { return cnt[b] - cnt[a] || b - a; });
    if (groups.length === 5) {
      if (rs[0] - rs[4] === 4) { straight = true; top = rs[0]; }
      else if (rs[0] === 14 && rs[1] === 5) { straight = true; top = 5; }            /* the wheel: ace to five */
    }
    var cat, keys;
    if (straight && flush) { cat = top === 14 ? CAT.ROYAL : CAT.SF; keys = [top]; }
    else if (cnt[groups[0]] === 4) { cat = CAT.QUADS; keys = groups; }
    else if (cnt[groups[0]] === 3 && cnt[groups[1]] === 2) { cat = CAT.FULL; keys = groups; }
    else if (flush) { cat = CAT.FLUSH; keys = rs; }
    else if (straight) { cat = CAT.STRAIGHT; keys = [top]; }
    else if (cnt[groups[0]] === 3) { cat = CAT.TRIPS; keys = groups; }
    else if (cnt[groups[0]] === 2 && cnt[groups[1]] === 2) { cat = CAT.TWO; keys = groups; }
    else if (cnt[groups[0]] === 2) { cat = CAT.PAIR; keys = groups; }
    else { cat = CAT.HIGH; keys = rs; }
    var score = Math.min(cat, CAT.SF);      /* a royal flush is the best straight flush: it scores as one */
    for (i = 0; i < 5; i++) score = score * 16 + (keys[i] || 0);
    return { cat: cat, score: score, keys: keys };
  }
  /* the best five of up to seven cards: { cat, score, keys, five (positions in `cards`), name } */
  function best(cards) {
    var n = cards.length, b = null, a, c, d, e, f;
    if (n < 5) return partial(cards);
    for (a = 0; a < n; a++) for (c = a + 1; c < n; c++) for (d = c + 1; d < n; d++) for (e = d + 1; e < n; e++) for (f = e + 1; f < n; f++) {
      var x = eval5([cards[a], cards[c], cards[d], cards[e], cards[f]]);
      if (!b || x.score > b.score) { b = x; b.five = [a, c, d, e, f]; }
    }
    b.name = handName(b);
    return b;
  }
  function partial(cards) {
    var cnt = {}, g;
    cards.map(rankOf).forEach(function (r) { cnt[r] = (cnt[r] || 0) + 1; });
    g = Object.keys(cnt).map(Number).sort(function (a, b) { return cnt[b] - cnt[a] || b - a; });
    var cat = cnt[g[0]] >= 3 ? CAT.TRIPS : cnt[g[0]] === 2 ? (g[1] && cnt[g[1]] === 2 ? CAT.TWO : CAT.PAIR) : CAT.HIGH;
    var out = { cat: cat, score: 0, keys: g, five: cards.map(function (x, i) { return i; }) };
    out.name = handName(out);
    return out;
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  /* the hand in plain words: "Pair of kings", "Two pair, aces and fives", "King high", "Full house, kings over fives" */
  function handName(x) {
    var k = x.keys;
    switch (x.cat) {
      case CAT.ROYAL: return 'Royal flush';
      case CAT.SF: return 'Straight flush, ' + RANK_ONE[k[0]] + ' high';
      case CAT.QUADS: return 'Four ' + RANK_MANY[k[0]];
      case CAT.FULL: return 'Full house, ' + RANK_MANY[k[0]] + ' over ' + RANK_MANY[k[1]];
      case CAT.FLUSH: return 'Flush, ' + RANK_ONE[k[0]] + ' high';
      case CAT.STRAIGHT: return 'Straight, ' + RANK_ONE[k[0]] + ' high';
      case CAT.TRIPS: return 'Three ' + RANK_MANY[k[0]];
      case CAT.TWO: return 'Two pair, ' + RANK_MANY[k[0]] + ' and ' + RANK_MANY[k[1]];
      case CAT.PAIR: return 'Pair of ' + RANK_MANY[k[0]];
      default: return cap(RANK_ONE[k[0]]) + ' high';
    }
  }
  /* the ante table: profit on the ante, to 1 (GAMES_SPEC 4) */
  var ANTE_TABLE = [[CAT.ROYAL, 100, 'Royal flush'], [CAT.SF, 20, 'Straight flush'], [CAT.QUADS, 10, 'Four of a kind'], [CAT.FULL, 3, 'Full house'], [CAT.FLUSH, 2, 'Flush'], [-1, 1, 'Anything else']];
  function anteRow(cat) { for (var i = 0; i < ANTE_TABLE.length; i++) if (ANTE_TABLE[i][0] === cat || ANTE_TABLE[i][0] === -1) return i; return ANTE_TABLE.length - 1; }
  /* the dealer qualifies with a pair of fours or better (any two pair or better) */
  function qualifies(x) { return x.cat >= CAT.TWO || (x.cat === CAT.PAIR && x.keys[0] >= 4); }
  /* a game's end from its nine cards; the open held 3 x ante (ADDENDA E, F): payout is all that comes back.
     outcome: 'fold' | 'noqual' | 'win' | 'tie' | 'lose' */
  function hmSettle(nine, ante6, called) {
    var A = BigInt(ante6), board = nine.slice(4, 9), you = best([nine[0], nine[1]].concat(board)), dealer = best([nine[2], nine[3]].concat(board)), held = 3n * A;
    var q = qualifies(dealer), row = anteRow(you.cat), T = BigInt(ANTE_TABLE[row][1]), out, pay;
    if (!called) { out = 'fold'; pay = 2n * A; row = -1; }
    else if (!q) { out = 'noqual'; pay = (3n + T) * A; }
    else if (you.score > dealer.score) { out = 'win'; pay = (5n + T) * A; }
    else if (you.score === dealer.score) { out = 'tie'; pay = 3n * A; row = -1; }
    else { out = 'lose'; pay = 0n; row = -1; }
    return { outcome: out, payout: pay, held: held, net: pay - held, you: you, dealer: dealer, qual: q, anteRow: row };
  }
  function hmReplay(serverSeed, playerSeed, gameId, ante6, kinds) {
    var nine = hmDeck(serverSeed, playerSeed, gameId), k = kinds && kinds.length ? kinds[0] : null, called = k === 'call' || k === 1;
    return { nine: nine, finished: !!(kinds && kinds.length), result: hmSettle(nine, ante6, called) };
  }

  /* ==== THE TABLE LIMIT (the second hold'em contract, HoldemCapped.sol; games3) ====
     The table pays at most payCap of PROFIT on one hand (the limit the hand opened with). The rules' payout is the one
     above; only what is above the three antes held is cut to the limit, and the rest is owed by confetti, by hand. A
     fold, a tie, a loss and every win within the limit are untouched. */
  function hmCap(rulePayout6, ante6, payCap6) {
    var held = 3n * BigInt(ante6), rp = BigInt(rulePayout6);
    if (payCap6 == null) return { payout: rp, rulePayout: rp, shortfall: 0n, ruleProfit: rp > held ? rp - held : 0n, paidProfit: rp > held ? rp - held : 0n, cut: false };
    var cap = BigInt(payCap6), cut = rp > held && rp - held > cap, pay = cut ? held + cap : rp;
    return { payout: pay, rulePayout: rp, shortfall: rp - pay, ruleProfit: rp > held ? rp - held : 0n, paidProfit: pay > held ? pay - held : 0n, cut: cut };
  }
  /* the profit each row of the ante table wins at an ante, beating a dealer who qualifies (row + 2: the call's 1 to 1
     too) and when he does not qualify (the row alone) */
  function hmRowWins(ante6) {
    var A = BigInt(ante6);
    return ANTE_TABLE.map(function (r, i) { var t = BigInt(r[1]); return { row: i, name: r[2], mult: r[1], beat: (t + 2n) * A, noQual: t * A }; });
  }
  /* the rows of the ante table a limit cuts at this ante (their biggest win over it), best first */
  function hmRowsOver(ante6, payCap6) {
    if (payCap6 == null) return [];
    var cap = BigInt(payCap6);
    return hmRowWins(ante6).filter(function (r) { return r.beat > cap; });
  }
  /* where a limit starts to cut each row: the largest ante paid in full, beating a qualifying dealer and not */
  function hmCapRows(payCap6) {
    var cap = BigInt(payCap6);
    return ANTE_TABLE.map(function (r) { var t = BigInt(r[1]); return { name: r[2], mult: r[1], beat: cap / (t + 2n), noQual: cap / t }; });
  }

  /* ==== THE LIMITS: the largest stake a game may have, and what sets it. The contracts' own rules: a game sets aside
     its largest possible profit when it opens (GameBase._fits: all open games together at most maxOpenPayoutBps of the
     bankroll); a plinko ball's is stake x (its table's edge - 1) (Plinko.maxStake); a blackjack hand's is 1.5 stakes alone
     or one stake for each stake it holds (Blackjack.reserveOf); a hold'em hand's is 102 antes (a royal flush that beats a
     qualifying dealer). The same shape bounds a stake by maxWin (the most one game may win) and by the house's room. ==== */
  function profitBound6(game, cap6, rows, risk, units) {
    if (cap6 == null) return null;
    var w = BigInt(cap6);
    if (w < 0n) w = 0n;
    if (game === 'plinko') return plinkoMaxStake6(rows, risk, w);
    if (game === 'blackjack') return !units || units <= 1 ? (w * 2n + 1n) / 3n : w / BigInt(units);      /* (a lone hand's 1.5 stakes rounded down) */
    if (game === 'holdem') return w / 102n;
    return null;
  }
  /* the largest stake that fits: the smallest of maxBet, maxWin's bound and the room's bound (each may be unknown) */
  function fitFor(game, maxBet6, maxWin6, room6, rows, risk, units) {
    var out = maxBet6 != null ? BigInt(maxBet6) : null;
    [profitBound6(game, maxWin6, rows, risk, units), profitBound6(game, room6, rows, risk, units)].forEach(function (b) { if (b != null && (out == null || b < out)) out = b; });
    return out;
  }
  /* what sets a limit: 'bet' (maxBet), 'win' (the most one game may win), 'room' (what the house can cover right now),
     'none' (not even the least stake fits now) */
  function limitWhy(fit6, min6, maxBet6, win6) {
    if (fit6 == null) return '';
    fit6 = BigInt(fit6);
    if (min6 != null && fit6 < BigInt(min6)) return 'none';
    if (maxBet6 != null && fit6 >= BigInt(maxBet6)) return 'bet';
    if (win6 != null && fit6 >= BigInt(win6)) return 'win';
    return 'room';
  }

  /* ==== THE WIRE (ADDENDA H): one adapter per game between the socket's frames and the pages. The pages and the demo
     server go through these and never name a field themselves. Amounts cross as decimal strings of USDC units. ==== */
  function s6(v) { return String(BigInt(v)); }
  function b6(v) { try { return v == null || v === '' ? null : BigInt(v); } catch (e) { return null; } }
  /* a hand the table's limit cut: what the rules' profit was, what the table paid, what is owed by hand (or null) */
  function readCut(c) {
    if (!c || typeof c !== 'object') return null;
    var o = { ruleProfit: b6(c.ruleProfit), paidProfit: b6(c.paidProfit), shortfall: b6(c.shortfall) };
    return o.shortfall != null && o.shortfall > 0n ? o : null;
  }
  function hex32(v) { return isHex32(v) ? v.toLowerCase() : ''; }
  /* the largest stake that fits RIGHT NOW (maxBet, maxWin, and the house's room: what all open games may set aside, less
     what they have): the status frame's fields since the kit's 12:00 line (ADDENDA H), the only place they are read:
       plinko     "maxStakes": {"8": ["<low>", "<medium>", "<high>"], "12": [...], "16": [...]}   per table (the bigger
                  boards: every row count from "8" to "24")
       blackjack  "maxStake": the largest hand that opens now; "maxStakeFull": the largest with its split and both doubles
                  held (a hand of 2 or 3 held stakes lies between: worked out here from the room that sets maxStakeFull)
       holdem     "maxAnte": the largest ante
     -> fitNow: { tables: {8: [b, b, b], ...} } | { units: [1 held, 2, 3, 4] } | { one: b }, or null when there is none */
  function readFit(game, m) {
    if (game === 'plinko' && m.maxStakes && typeof m.maxStakes === 'object') {
      var t = {}, ok = false;
      ROWS2.forEach(function (r) { var a = m.maxStakes[r] || m.maxStakes[String(r)]; if (Array.isArray(a) && a.length === 3) { t[r] = a.map(b6); ok = true; } });      /* (every board the server names: three of them, or all seventeen) */
      return ok ? { tables: t } : null;
    }
    if (game === 'blackjack' && m.maxStake != null) {
      var one = b6(m.maxStake), full = b6(m.maxStakeFull), mb = b6(m.maxBet), mw = b6(m.maxWin), u = [one, null, null, full];
      if (one == null) return null;
      if (full != null) {
        /* the full hand set by the house's room (under maxBet and a quarter of maxWin): the room is four times it */
        var room = mb != null && mw != null && full < mb && full * 4n < mw ? full * 4n : null;
        u[1] = fitFor('blackjack', mb, mw, room, 0, 0, 2); u[2] = fitFor('blackjack', mb, mw, room, 0, 0, 3);
      }
      return { units: u };
    }
    if (game === 'holdem' && m.maxAnte != null) { var a6 = b6(m.maxAnte); return a6 == null ? null : { one: a6 }; }
    return null;
  }
  var COMMON = {
    hello: function (game, player) { return { t: 'hello', game: game, player: player }; },
    ping: function (id) { return { t: 'ping', id: id }; },
    /* server -> page, in the page's own terms (null: another game's, or not understood) */
    read: function (game, m) {
      if (!m || typeof m !== 'object' || typeof m.t !== 'string') return null;
      if (m.game && m.game !== game) return null;
      switch (m.t) {
        case 'pong': return { t: 'pong', id: Number(m.id), serverMs: Number(m.serverMs) };
        /* (games3: the second hold'em contract's table limit, read here only: "tablePayCap" in the status, the hand's own
            "payCap" in opened, result, settled and game, and in result and settled of a hand the limit cut, "capped":
            {ruleProfit, paidProfit, shortfall}; with none of them a frame reads exactly as before) */
        case 'status': return { t: 'status', paused: !!m.paused, minBet: b6(m.minBet), maxBet: b6(m.maxBet), maxWin: b6(m.maxWin), decisionMs: Number(m.decisionMs) || 90000,
          refundDelayS: Number(m.refundDelayS) || 600, notice: typeof m.notice === 'string' ? m.notice.slice(0, 160) : '', contract: m.contract || '', tables: m.tables || null,
          maxStakes: m.maxStakes || null, maxUnits: Number(m.maxUnits) || 4, maxAnte: b6(m.maxAnte), fitNow: readFit(game, m), tablePayCap: b6(m.tablePayCap), wholeBank: m.wholeBank === true, cappedWin: m.cappedWin === true, capNow: b6(m.capNow), winCap: b6(m.winCap), shareBps: Number(m.shareBps) || 0, limitNow: b6(m.limitNow), payCap: b6(m.payCap),
          /* (plinko-big: the second plinko contract says so, with the most balls of one burst, the most one player may
              have waiting for the chain, and how many commits he is kept; without them a frame reads as before) */
          second: !!m.second, maxBatch: Number(m.maxBatch) || 0, maxBalls: Number(m.maxBalls) || 0, commitsKept: Number(m.commits) || 0 };
        case 'next': return { t: 'next', commit: hex32(m.commit), commits: Array.isArray(m.commits) ? m.commits.map(hex32).filter(Boolean) : null };
        case 'accepted': return { t: 'accepted', nonce: String(m.nonce) };
        case 'refused': return { t: 'refused', why: String(m.why || ''), nonce: m.nonce != null ? String(m.nonce) : '', gameId: m.gameId != null ? String(m.gameId) : '', step: m.step != null ? Number(m.step) : null, maxStake: b6(m.maxStake), tablePayCap: b6(m.tablePayCap) };
        case 'opened': return { t: 'opened', gameId: String(m.gameId), nonce: m.nonce != null ? String(m.nonce) : '', stake: b6(m.stake != null ? m.stake : m.ante), held: b6(m.held), units: Number(m.units) || 1, tx: m.tx || '', payCap: b6(m.payCap) };
        case 'draw': return { t: 'draw', raw: m };
        case 'turn': return { t: 'turn', gameId: String(m.gameId), step: Number(m.step) || 0, hand: Number(m.hand) || 0, can: Array.isArray(m.can) ? m.can.map(String) : [], deadline: Number(m.deadlineMs) || 0 };
        case 'result': return { t: 'result', gameId: String(m.gameId), payout: b6(m.payout), outcome: String(m.outcome || ''), abandoned: !!m.abandoned, raw: m, payCap: b6(m.payCap), rulePayout: b6(m.rulePayout), capped: readCut(m.capped), emptied: m.emptied === true, cut: m.cut === true };
        case 'settled': return { t: 'settled', gameId: String(m.gameId), payout: b6(m.payout), serverSeed: hex32(m.serverSeed), tx: m.tx || '', payCap: b6(m.payCap), capped: readCut(m.capped), emptied: m.emptied === true, cut: m.cut === true, winCapped: m.winCapped === true, rulePayout: b6(m.rulePayout) };
        case 'refunding': return { t: 'refunding', gameId: String(m.gameId), at: Number(m.refundAtMs) || 0 };
        case 'refunded': return { t: 'refunded', gameId: String(m.gameId), tx: m.tx || '' };
        case 'game': return { t: 'game', gameId: String(m.gameId), stake: b6(m.stake != null ? m.stake : m.ante), held: b6(m.held), units: Number(m.units) || 1, cards: Array.isArray(m.cards) ? m.cards : [],
          actions: Array.isArray(m.actions) ? m.actions : [], turn: m.turn || null, result: m.result || null, payCap: b6(m.payCap) };
        case 'recent': return { t: 'recent', items: Array.isArray(m.items) ? m.items : [] };
        case 'error': return { t: 'error', why: String(m.why || '') };
        default: return null;
      }
    }
  };
  var WIRE = {
    plinko: {
      /* (the third contract: the limit the player was shown, signed with the ball) */
      bet: function (b) { var f = { t: 'bet', game: 'plinko', player: b.player, stake: s6(b.stake), rows: b.rows, risk: b.risk, commit: b.commit, playerSeed: b.playerSeed, nonce: String(b.nonce), sig: b.sig }; if (b.payCap != null) f.payCap = s6(b.payCap); return f; },
      /* a burst (the second plinko contract only): several balls in one frame, at most the status frame's maxBatch, each
         its own signed bet with its own commit and nonce; they go on chain together, each answered by its nonce */
      bets: function (player, list) { return { t: 'bets', game: 'plinko', player: player, balls: list.map(function (b) { var f = { stake: s6(b.stake), rows: b.rows, risk: b.risk, commit: b.commit, playerSeed: b.playerSeed, nonce: String(b.nonce), sig: b.sig }; if (b.payCap != null) f.payCap = s6(b.payCap); return f; }) }; },
      /* the whole path in one frame */
      draw: function (m) { return { gameId: String(m.gameId), rows: Number(m.rows), risk: Number(m.risk), pathBits: m.pathBits != null ? Number(m.pathBits) : null, path: String(m.path || ''), slot: Number(m.slot), x100: Number(m.multX100) }; },
      mkDraw: function (gameId, rows, risk, r) { return { t: 'draw', game: 'plinko', gameId: String(gameId), i: 0, rows: rows, risk: risk, path: r.path, pathBits: r.pathBits, slot: r.slot, multX100: r.x100 }; }
    },
    blackjack: {
      bet: function (b) { return { t: 'bet', game: 'blackjack', player: b.player, stake: s6(b.stake), commit: b.commit, playerSeed: b.playerSeed, nonce: String(b.nonce), sig: b.sig }; },
      act: function (a) { return { t: 'act', game: 'blackjack', player: a.player, gameId: String(a.gameId), step: a.step, kind: KINDS.blackjack[a.kind], sig: a.sig }; },
      /* one card: draw i, the card, where it goes ('p0' the first hand, 'p1' the second, 'd' the dealer) */
      draw: function (m) { return { gameId: String(m.gameId), i: Number(m.i), card: Number(m.card), to: m.to === 'dealer' ? 'd' : Number(m.hand) === 1 ? 'p1' : 'p0' }; },
      mkDraw: function (gameId, ev) { return { t: 'draw', game: 'blackjack', gameId: String(gameId), i: ev.i, card: ev.card, to: ev.to === 'd' ? 'dealer' : 'player', hand: ev.to === 'd' ? null : ev.to === 'p1' ? 1 : 0 }; }
    },
    holdem: {
      /* (games3: on the capped table the bet carries the limit the player was shown, signed with it) */
      bet: function (b) { var f = { t: 'bet', game: 'holdem', player: b.player, ante: s6(b.ante), commit: b.commit, playerSeed: b.playerSeed, nonce: String(b.nonce), sig: b.sig }; if (b.payCap != null) f.payCap = s6(b.payCap); return f; },
      act: function (a) { return { t: 'act', game: 'holdem', player: a.player, gameId: String(a.gameId), step: a.step, kind: KINDS.holdem[a.kind], sig: a.sig }; },
      /* one card: its place in the deal (0, 1 yours; 2, 3 the dealer's; 4-6 the flop; 7 the turn; 8 the river) */
      draw: function (m) { return { gameId: String(m.gameId), pos: Number(m.i), card: Number(m.card) }; },
      mkDraw: function (gameId, pos, card) { return { t: 'draw', game: 'holdem', gameId: String(gameId), i: pos, card: card, to: pos < 2 ? 'player' : pos < 4 ? 'dealer' : 'board' }; }
    }
  };

  var api = {
    keccak256: keccak256, keccakHex: keccakHex, bytesOf: bytesOf, hexOf: hexOf, isHex32: isHex32, word: word, randomHex32: randomHex32,
    commitOf: commitOf, drawHash: drawHash, drawer: drawer,
    MSG: MSG, KINDS: KINDS, kindName: kindName, domainSeparator: domainSeparator, betDigest: betDigest, actDigest: actDigest,
    ROWS: ROWS, RISKS: RISKS, TABLES: TABLES, plinkoTable: plinkoTable, setTables: setTables, pathOf: pathOf, plinkoBits: plinkoBits, plinkoPathBits: plinkoPathBits, plinkoSlot: plinkoSlot,
    plinkoPay: plinkoPay, plinkoReturn: plinkoReturn, plinkoMaxStake6: plinkoMaxStake6, slotChance: slotChance, plinkoGame: plinkoGame,
    ROWS2: ROWS2, TABLES2: TABLES2, PLINKO2_DRAW_ID: PLINKO2_DRAW_ID, plinkoUse: plinkoUse, plinkoRows: plinkoRows, plinko2Hash: plinko2Hash, plinko2Table: plinko2Table, plinko2Game: plinko2Game, plinkoReturnExact: plinkoReturnExact,
    rankOf: rankOf, suitOf: suitOf, cardFromHash: cardFromHash, cardName: cardName, cardShort: cardShort, cardCode: cardCode, RANK_CH: RANK_CH, RANK_ONE: RANK_ONE, RANK_MANY: RANK_MANY, SUIT_NAME: SUIT_NAME,
    bjValue: bjValue, bjTotal: bjTotal, BJGame: BJGame, bjReplay: bjReplay, twentyOneOfTwo: twentyOneOfTwo,
    CAT: CAT, hmDeck: hmDeck, eval5: eval5, best: best, handName: handName, ANTE_TABLE: ANTE_TABLE, anteRow: anteRow, qualifies: qualifies, hmSettle: hmSettle, hmReplay: hmReplay,
    hmCap: hmCap, hmRowWins: hmRowWins, hmRowsOver: hmRowsOver, hmCapRows: hmCapRows,
    profitBound6: profitBound6, fitFor: fitFor, limitWhy: limitWhy, readFit: readFit,
    COMMON: COMMON, WIRE: WIRE
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ConfettiGamesMath = api;
})(typeof window !== 'undefined' ? window : globalThis);
