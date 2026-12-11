/* confetti_ — poker-client.js
   The poker client library for a page: ops/poker/client/poker-client.browser.js of the game repository, copied as it is
   (branch games/poker-tourney, 2026-12-09: the library also carries a tournament room's reader, calls and rules; a cash room plays as before). Do not edit here: build it there
   and copy it again. Global: ConfettiPoker. Phase 2: the dealers deal; the library checks every piece. */
// confetti poker, the client library for a page. MADE BY ops/poker/tools/build-client.js: do not edit by hand.
// Defines the global ConfettiPoker (the same object as require('ops/poker/client') in Node).
// Holds @noble/curves 1.2.0 and @noble/hashes 1.3.2 (MIT, Paul Miller).
(function (root) {
'use strict';
var defs = [];
// ---- poker/client/index.js
defs[0] = [{"./sign":1,"./eip712":16,"./seeds":17,"./hand":18,"./cards":22,"./chain":24,"./abi":25,"./player":26,"../lib/rules":19,"./tourney":27,"../lib/rulesT":21,"../lib/deck":23,"../lib/keccak":15,"../../games/lib/handrank":20}, function (module, exports, require) {
'use strict';

const keys = require('./sign');
const eip712 = require('./eip712');
const seeds = require('./seeds');
const hand = require('./hand');
const cards = require('./cards');
const chain = require('./chain');
const abi = require('./abi');
const player = require('./player');
const rules = require('../lib/rules');
const tourney = require('./tourney');
const rulesT = require('../lib/rulesT');
const deck = require('../lib/deck');
const keccak = require('../lib/keccak');
const handrank = require('../../games/lib/handrank');


const str = (v) => BigInt(v).toString();

/** With the player's OWN key: name the session key. Sent as { t: 'set_session', msg, sig }. */
function signSetSession(domain, m, ownKey) {
  const msg = { player: m.player, key: m.key, expiry: str(m.expiry), maxStakeTotal: str(m.maxStakeTotal), nonce: str(m.nonce), deadline: str(m.deadline) };
  return { msg, sig: keys.sign(eip712.setSessionDigest(domain, msg), ownKey).sig };
}

function signRevokeSession(domain, m, ownKey) {
  const msg = { player: m.player, nonce: str(m.nonce), deadline: str(m.deadline) };
  return { msg, sig: keys.sign(eip712.revokeSessionDigest(domain, msg), ownKey).sig };
}

/** With the SESSION key: a buy-in. `seedCommit` is the tip of a fresh SeedChain. Sent as { t: 'sit', msg, sig, permit? }. */
function signSit(domain, m, sessionKey) {
  const msg = { player: m.player, table: str(m.table), seat: Number(m.seat), amount: str(m.amount), seedCommit: m.seedCommit, nonce: str(m.nonce), deadline: str(m.deadline) };
  return { msg, sig: keys.sign(eip712.sitDigest(domain, msg), sessionKey).sig };
}

/** With the SESSION key: a top-up. */
function signTopUp(domain, m, sessionKey) {
  const msg = { player: m.player, table: str(m.table), amount: str(m.amount), nonce: str(m.nonce), deadline: str(m.deadline) };
  return { msg, sig: keys.sign(eip712.topUpDigest(domain, msg), sessionKey).sig };
}

/** With the SEAT's key (the session key that signed the buy-in): a new seed chain over the commit it replaces. */
function signReseed(domain, m, seatKey) {
  const msg = { player: m.player, table: str(m.table), sitId: Number(m.sitId), oldCommit: m.oldCommit, seedCommit: m.seedCommit, deadline: str(m.deadline) };
  return { msg, sig: keys.sign(eip712.reseedDigest(domain, msg), seatKey).sig };
}

/** With the player's OWN key: leave the table; the stack is paid to `to` (himself, or an address he names). */
function signLeave(domain, m, ownKey) {
  const msg = { player: m.player, table: str(m.table), to: m.to, nonce: str(m.nonce), deadline: str(m.deadline) };
  return { msg, sig: keys.sign(eip712.leaveDigest(domain, msg), ownKey).sig };
}

/** With the player's OWN key: collect a payout the token refused earlier. */
function signClaim(domain, m, ownKey) {
  const msg = { player: m.player, to: m.to, nonce: str(m.nonce), deadline: str(m.deadline) };
  return { msg, sig: keys.sign(eip712.claimDigest(domain, msg), ownKey).sig };
}

/** With the session key (or the key of a seat he holds): open the connection. Sent as { t: 'login', player, sig }. */
function signLogin(domain, player, challenge, key) {
  const g = keys.sign(eip712.loginDigest(domain, { player, challenge }), key);
  return { player, r: g.r, vs: g.vs };
}

/**
 * With the player's OWN key: the money token's EIP-2612 permit to the table contract, for a buy-in or a top-up with
 * no approve transaction. tokenDomain: { name, version, chainId, verifyingContract } (GET /config gives it);
 * m: { owner, spender, value, nonce, deadline }. Returns the `permit` object of a sit / topup message.
 */
function signPermit(tokenDomain, m, ownKey) {
  const g = keys.sign(eip712.permitDigest(tokenDomain, m), ownKey);
  return { value: str(m.value), deadline: str(m.deadline), v: g.v, r: g.r, s: g.s };
}

module.exports = {
  ...keys, ...eip712, ...seeds, ...hand, ...cards, ...player,
  chain, abi, rules, deck, keccak, handrank, tourney, rulesT,
  signSetSession, signRevokeSession, signSit, signTopUp, signReseed, signLeave, signClaim, signLogin, signPermit,
};

}];
// ---- poker/client/sign.js
defs[1] = [{"@noble/curves/secp256k1":2,"../lib/keccak":15}, function (module, exports, require) {
'use strict';

const { secp256k1 } = require('@noble/curves/secp256k1');
const { keccak256Bytes, fromHex, toHex, word } = require('../lib/keccak');

const N = secp256k1.CURVE.n;
const HALF_N = N >> 1n;
const TOP = 1n << 255n;

const bytesOf = (x) => (typeof x === 'string' ? fromHex(x) : x);
const hex32 = (v) => toHex(word(v));

/** A fresh private key (0x hex, 32 bytes) from the platform's random source. */
function newKey() {
  return toHex(secp256k1.utils.randomPrivateKey());
}

/** 32 random bytes as 0x hex (seed chain roots). */
function randomBytes32() {
  const b = new Uint8Array(32);
  globalThis.crypto.getRandomValues(b);
  return toHex(b);
}

function addressOfPublicKey(pub65) {
  return toHex(keccak256Bytes(pub65.subarray(1)).subarray(12));
}

/** The address of a private key, lower-case 0x hex. */
function addressOf(privateKey) {
  return addressOfPublicKey(secp256k1.getPublicKey(bytesOf(privateKey), false));
}

/** Sign a 32-byte digest. Returns { r, s, v, vs, sig }: all 0x hex but v (27 or 28); always low-s. */
function sign(digest, privateKey) {
  const d = bytesOf(digest);
  if (d.length !== 32) throw new Error('a digest is 32 bytes');
  const sg = secp256k1.sign(d, bytesOf(privateKey), { lowS: true });
  if (sg.s > HALF_N) throw new Error('signature is not low-s');
  const r = hex32(sg.r);
  const s = hex32(sg.s);
  const v = 27 + sg.recovery;
  const vs = hex32(sg.recovery ? sg.s | TOP : sg.s);
  return { r, s, v, vs, sig: r + s.slice(2) + v.toString(16) };
}

function recoverRSV(digest, r, s, recovery) {
  if (r === 0n || r >= N || s === 0n || s > HALF_N) return null; // high-s is refused, as the contract refuses it
  try {
    const pub = new secp256k1.Signature(r, s).addRecoveryBit(recovery).recoverPublicKey(bytesOf(digest)).toRawBytes(false);
    return addressOfPublicKey(pub);
  } catch (e) {
    return null;
  }
}

/** The address that signed `digest` with (r, vs), or null when the pair is not a valid low-s signature. */
function recover(digest, r, vs) {
  let rb;
  let vb;
  try { rb = BigInt(toHex(bytesOf(r))); vb = BigInt(toHex(bytesOf(vs))); } catch (e) { return null; }
  if (bytesOf(r).length !== 32 || bytesOf(vs).length !== 32) return null;
  return recoverRSV(digest, rb, vb & (TOP - 1n), vb >= TOP ? 1 : 0);
}

/** The address that signed `digest` with a 65-byte signature (v 27 / 28), or null. */
function recover65(digest, sig) {
  let b;
  try { b = bytesOf(sig); } catch (e) { return null; }
  if (b.length !== 65 || (b[64] !== 27 && b[64] !== 28)) return null;
  return recoverRSV(digest, BigInt(toHex(b.subarray(0, 32))), BigInt(toHex(b.subarray(32, 64))), b[64] - 27);
}

/** A 65-byte signature as (r, vs), or null when it is not low-s. */
function toCompact(sig) {
  const b = bytesOf(sig);
  if (b.length !== 65 || (b[64] !== 27 && b[64] !== 28)) return null;
  const s = BigInt(toHex(b.subarray(32, 64)));
  if (s === 0n || s > HALF_N) return null;
  return { r: toHex(b.subarray(0, 32)), vs: hex32(b[64] === 28 ? s | TOP : s) };
}

/**
 * A WALLET's 65-byte signature made fit for the contract: v as 27 / 28 (some wallets answer 0 / 1) and low-s (a high
 * s is turned into its twin, which is the same signature). Returns { r, s, v, vs, sig } as `sign` does.
 */
function fromWallet(sig) {
  const b = bytesOf(sig);
  if (b.length !== 65) throw new Error('a signature is 65 bytes');
  const r = BigInt(toHex(b.subarray(0, 32)));
  let s = BigInt(toHex(b.subarray(32, 64)));
  let rec = b[64] >= 27 ? b[64] - 27 : b[64];
  if (rec !== 0 && rec !== 1) throw new Error('a signature ends in 27 or 28');
  if (s > HALF_N) { s = N - s; rec ^= 1; }
  const rh = hex32(r);
  const sh = hex32(s);
  return { r: rh, s: sh, v: 27 + rec, vs: hex32(rec ? s | TOP : s), sig: rh + sh.slice(2) + (27 + rec).toString(16) };
}

const sameAddress = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();

module.exports = { newKey, randomBytes32, addressOf, sign, recover, recover65, toCompact, fromWallet, sameAddress, N, HALF_N };

}];
// ---- poker/node_modules/@noble/curves/secp256k1.js
defs[2] = [{"@noble/hashes/sha256":3,"@noble/hashes/utils":6,"./abstract/modular.js":8,"./abstract/weierstrass.js":10,"./abstract/utils.js":9,"./abstract/hash-to-curve.js":12,"./_shortw_utils.js":13}, function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.encodeToCurve = exports.hashToCurve = exports.schnorr = exports.secp256k1 = void 0;
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
const sha256_1 = require("@noble/hashes/sha256");
const utils_1 = require("@noble/hashes/utils");
const modular_js_1 = require("./abstract/modular.js");
const weierstrass_js_1 = require("./abstract/weierstrass.js");
const utils_js_1 = require("./abstract/utils.js");
const hash_to_curve_js_1 = require("./abstract/hash-to-curve.js");
const _shortw_utils_js_1 = require("./_shortw_utils.js");
const secp256k1P = BigInt('0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2f');
const secp256k1N = BigInt('0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141');
const _1n = BigInt(1);
const _2n = BigInt(2);
const divNearest = (a, b) => (a + b / _2n) / b;
/**
 * √n = n^((p+1)/4) for fields p = 3 mod 4. We unwrap the loop and multiply bit-by-bit.
 * (P+1n/4n).toString(2) would produce bits [223x 1, 0, 22x 1, 4x 0, 11, 00]
 */
function sqrtMod(y) {
    const P = secp256k1P;
    const _3n = BigInt(3), _6n = BigInt(6), _11n = BigInt(11), _22n = BigInt(22);
    const _23n = BigInt(23), _44n = BigInt(44), _88n = BigInt(88);
    const b2 = (y * y * y) % P; // x^3, 11
    const b3 = (b2 * b2 * y) % P; // x^7
    const b6 = ((0, modular_js_1.pow2)(b3, _3n, P) * b3) % P;
    const b9 = ((0, modular_js_1.pow2)(b6, _3n, P) * b3) % P;
    const b11 = ((0, modular_js_1.pow2)(b9, _2n, P) * b2) % P;
    const b22 = ((0, modular_js_1.pow2)(b11, _11n, P) * b11) % P;
    const b44 = ((0, modular_js_1.pow2)(b22, _22n, P) * b22) % P;
    const b88 = ((0, modular_js_1.pow2)(b44, _44n, P) * b44) % P;
    const b176 = ((0, modular_js_1.pow2)(b88, _88n, P) * b88) % P;
    const b220 = ((0, modular_js_1.pow2)(b176, _44n, P) * b44) % P;
    const b223 = ((0, modular_js_1.pow2)(b220, _3n, P) * b3) % P;
    const t1 = ((0, modular_js_1.pow2)(b223, _23n, P) * b22) % P;
    const t2 = ((0, modular_js_1.pow2)(t1, _6n, P) * b2) % P;
    const root = (0, modular_js_1.pow2)(t2, _2n, P);
    if (!Fp.eql(Fp.sqr(root), y))
        throw new Error('Cannot find square root');
    return root;
}
const Fp = (0, modular_js_1.Field)(secp256k1P, undefined, undefined, { sqrt: sqrtMod });
exports.secp256k1 = (0, _shortw_utils_js_1.createCurve)({
    a: BigInt(0),
    b: BigInt(7),
    Fp,
    n: secp256k1N,
    Gx: BigInt('55066263022277343669578718895168534326250603453777594175500187360389116729240'),
    Gy: BigInt('32670510020758816978083085130507043184471273380659243275938904335757337482424'),
    h: BigInt(1),
    lowS: true,
    /**
     * secp256k1 belongs to Koblitz curves: it has efficiently computable endomorphism.
     * Endomorphism uses 2x less RAM, speeds up precomputation by 2x and ECDH / key recovery by 20%.
     * For precomputed wNAF it trades off 1/2 init time & 1/3 ram for 20% perf hit.
     * Explanation: https://gist.github.com/paulmillr/eb670806793e84df628a7c434a873066
     */
    endo: {
        beta: BigInt('0x7ae96a2b657c07106e64479eac3434e99cf0497512f58995c1396c28719501ee'),
        splitScalar: (k) => {
            const n = secp256k1N;
            const a1 = BigInt('0x3086d221a7d46bcde86c90e49284eb15');
            const b1 = -_1n * BigInt('0xe4437ed6010e88286f547fa90abfe4c3');
            const a2 = BigInt('0x114ca50f7a8e2f3f657c1108d9d44cfd8');
            const b2 = a1;
            const POW_2_128 = BigInt('0x100000000000000000000000000000000'); // (2n**128n).toString(16)
            const c1 = divNearest(b2 * k, n);
            const c2 = divNearest(-b1 * k, n);
            let k1 = (0, modular_js_1.mod)(k - c1 * a1 - c2 * a2, n);
            let k2 = (0, modular_js_1.mod)(-c1 * b1 - c2 * b2, n);
            const k1neg = k1 > POW_2_128;
            const k2neg = k2 > POW_2_128;
            if (k1neg)
                k1 = n - k1;
            if (k2neg)
                k2 = n - k2;
            if (k1 > POW_2_128 || k2 > POW_2_128) {
                throw new Error('splitScalar: Endomorphism failed, k=' + k);
            }
            return { k1neg, k1, k2neg, k2 };
        },
    },
}, sha256_1.sha256);
const _0n = BigInt(0);
const fe = (x) => typeof x === 'bigint' && _0n < x && x < secp256k1P;
const ge = (x) => typeof x === 'bigint' && _0n < x && x < secp256k1N;
/** An object mapping tags to their tagged hash prefix of [SHA256(tag) | SHA256(tag)] */
const TAGGED_HASH_PREFIXES = {};
function taggedHash(tag, ...messages) {
    let tagP = TAGGED_HASH_PREFIXES[tag];
    if (tagP === undefined) {
        const tagH = (0, sha256_1.sha256)(Uint8Array.from(tag, (c) => c.charCodeAt(0)));
        tagP = (0, utils_js_1.concatBytes)(tagH, tagH);
        TAGGED_HASH_PREFIXES[tag] = tagP;
    }
    return (0, sha256_1.sha256)((0, utils_js_1.concatBytes)(tagP, ...messages));
}
const pointToBytes = (point) => point.toRawBytes(true).slice(1);
const numTo32b = (n) => (0, utils_js_1.numberToBytesBE)(n, 32);
const modP = (x) => (0, modular_js_1.mod)(x, secp256k1P);
const modN = (x) => (0, modular_js_1.mod)(x, secp256k1N);
const Point = exports.secp256k1.ProjectivePoint;
const GmulAdd = (Q, a, b) => Point.BASE.multiplyAndAddUnsafe(Q, a, b);
function schnorrGetExtPubKey(priv) {
    let d_ = exports.secp256k1.utils.normPrivateKeyToScalar(priv); // same method executed in fromPrivateKey
    let p = Point.fromPrivateKey(d_); // P = d'⋅G; 0 < d' < n check is done inside
    const scalar = p.hasEvenY() ? d_ : modN(-d_);
    return { scalar: scalar, bytes: pointToBytes(p) };
}
/**
 * lift_x from BIP340. Convert 32-byte x coordinate to elliptic curve point.
 * @returns valid point checked for being on-curve
 */
function lift_x(x) {
    if (!fe(x))
        throw new Error('bad x: need 0 < x < p'); // Fail if x ≥ p.
    const xx = modP(x * x);
    const c = modP(xx * x + BigInt(7)); // Let c = x³ + 7 mod p.
    let y = sqrtMod(c); // Let y = c^(p+1)/4 mod p.
    if (y % _2n !== _0n)
        y = modP(-y); // Return the unique point P such that x(P) = x and
    const p = new Point(x, y, _1n); // y(P) = y if y mod 2 = 0 or y(P) = p-y otherwise.
    p.assertValidity();
    return p;
}
/**
 * Create tagged hash, convert it to bigint, reduce modulo-n.
 */
function challenge(...args) {
    return modN((0, utils_js_1.bytesToNumberBE)(taggedHash('BIP0340/challenge', ...args)));
}
/**
 * Schnorr public key is just `x` coordinate of Point as per BIP340.
 */
function schnorrGetPublicKey(privateKey) {
    return schnorrGetExtPubKey(privateKey).bytes; // d'=int(sk). Fail if d'=0 or d'≥n. Ret bytes(d'⋅G)
}
/**
 * Creates Schnorr signature as per BIP340. Verifies itself before returning anything.
 * auxRand is optional and is not the sole source of k generation: bad CSPRNG won't be dangerous.
 */
function schnorrSign(message, privateKey, auxRand = (0, utils_1.randomBytes)(32)) {
    const m = (0, utils_js_1.ensureBytes)('message', message);
    const { bytes: px, scalar: d } = schnorrGetExtPubKey(privateKey); // checks for isWithinCurveOrder
    const a = (0, utils_js_1.ensureBytes)('auxRand', auxRand, 32); // Auxiliary random data a: a 32-byte array
    const t = numTo32b(d ^ (0, utils_js_1.bytesToNumberBE)(taggedHash('BIP0340/aux', a))); // Let t be the byte-wise xor of bytes(d) and hash/aux(a)
    const rand = taggedHash('BIP0340/nonce', t, px, m); // Let rand = hash/nonce(t || bytes(P) || m)
    const k_ = modN((0, utils_js_1.bytesToNumberBE)(rand)); // Let k' = int(rand) mod n
    if (k_ === _0n)
        throw new Error('sign failed: k is zero'); // Fail if k' = 0.
    const { bytes: rx, scalar: k } = schnorrGetExtPubKey(k_); // Let R = k'⋅G.
    const e = challenge(rx, px, m); // Let e = int(hash/challenge(bytes(R) || bytes(P) || m)) mod n.
    const sig = new Uint8Array(64); // Let sig = bytes(R) || bytes((k + ed) mod n).
    sig.set(rx, 0);
    sig.set(numTo32b(modN(k + e * d)), 32);
    if (!schnorrVerify(sig, m, px))
        throw new Error('sign: Invalid signature produced');
    return sig;
}
/**
 * Verifies Schnorr signature.
 * Will swallow errors & return false except for initial type validation of arguments.
 */
function schnorrVerify(signature, message, publicKey) {
    const sig = (0, utils_js_1.ensureBytes)('signature', signature, 64);
    const m = (0, utils_js_1.ensureBytes)('message', message);
    const pub = (0, utils_js_1.ensureBytes)('publicKey', publicKey, 32);
    try {
        const P = lift_x((0, utils_js_1.bytesToNumberBE)(pub)); // P = lift_x(int(pk)); fail if that fails
        const r = (0, utils_js_1.bytesToNumberBE)(sig.subarray(0, 32)); // Let r = int(sig[0:32]); fail if r ≥ p.
        if (!fe(r))
            return false;
        const s = (0, utils_js_1.bytesToNumberBE)(sig.subarray(32, 64)); // Let s = int(sig[32:64]); fail if s ≥ n.
        if (!ge(s))
            return false;
        const e = challenge(numTo32b(r), pointToBytes(P), m); // int(challenge(bytes(r)||bytes(P)||m))%n
        const R = GmulAdd(P, s, modN(-e)); // R = s⋅G - e⋅P
        if (!R || !R.hasEvenY() || R.toAffine().x !== r)
            return false; // -eP == (n-e)P
        return true; // Fail if is_infinite(R) / not has_even_y(R) / x(R) ≠ r.
    }
    catch (error) {
        return false;
    }
}
exports.schnorr = (() => ({
    getPublicKey: schnorrGetPublicKey,
    sign: schnorrSign,
    verify: schnorrVerify,
    utils: {
        randomPrivateKey: exports.secp256k1.utils.randomPrivateKey,
        lift_x,
        pointToBytes,
        numberToBytesBE: utils_js_1.numberToBytesBE,
        bytesToNumberBE: utils_js_1.bytesToNumberBE,
        taggedHash,
        mod: modular_js_1.mod,
    },
}))();
const isoMap = /* @__PURE__ */ (() => (0, hash_to_curve_js_1.isogenyMap)(Fp, [
    [
        '0x8e38e38e38e38e38e38e38e38e38e38e38e38e38e38e38e38e38e38daaaaa8c7',
        '0x7d3d4c80bc321d5b9f315cea7fd44c5d595d2fc0bf63b92dfff1044f17c6581',
        '0x534c328d23f234e6e2a413deca25caece4506144037c40314ecbd0b53d9dd262',
        '0x8e38e38e38e38e38e38e38e38e38e38e38e38e38e38e38e38e38e38daaaaa88c',
    ],
    [
        '0xd35771193d94918a9ca34ccbb7b640dd86cd409542f8487d9fe6b745781eb49b',
        '0xedadc6f64383dc1df7c4b2d51b54225406d36b641f5e41bbc52a56612a8c6d14',
        '0x0000000000000000000000000000000000000000000000000000000000000001', // LAST 1
    ],
    [
        '0x4bda12f684bda12f684bda12f684bda12f684bda12f684bda12f684b8e38e23c',
        '0xc75e0c32d5cb7c0fa9d0a54b12a0a6d5647ab046d686da6fdffc90fc201d71a3',
        '0x29a6194691f91a73715209ef6512e576722830a201be2018a765e85a9ecee931',
        '0x2f684bda12f684bda12f684bda12f684bda12f684bda12f684bda12f38e38d84',
    ],
    [
        '0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffff93b',
        '0x7a06534bb8bdb49fd5e9e6632722c2989467c1bfc8e8d978dfb425d2685c2573',
        '0x6484aa716545ca2cf3a70c3fa8fe337e0a3d21162f0d6299a7bf8192bfd2a76f',
        '0x0000000000000000000000000000000000000000000000000000000000000001', // LAST 1
    ],
].map((i) => i.map((j) => BigInt(j)))))();
const mapSWU = /* @__PURE__ */ (() => (0, weierstrass_js_1.mapToCurveSimpleSWU)(Fp, {
    A: BigInt('0x3f8731abdd661adca08a5558f0f5d272e953d363cb6f0e5d405447c01a444533'),
    B: BigInt('1771'),
    Z: Fp.create(BigInt('-11')),
}))();
const htf = /* @__PURE__ */ (() => (0, hash_to_curve_js_1.createHasher)(exports.secp256k1.ProjectivePoint, (scalars) => {
    const { x, y } = mapSWU(Fp.create(scalars[0]));
    return isoMap(x, y);
}, {
    DST: 'secp256k1_XMD:SHA-256_SSWU_RO_',
    encodeDST: 'secp256k1_XMD:SHA-256_SSWU_NU_',
    p: Fp.ORDER,
    m: 1,
    k: 128,
    expand: 'xmd',
    hash: sha256_1.sha256,
}))();
exports.hashToCurve = (() => htf.hashToCurve)();
exports.encodeToCurve = (() => htf.encodeToCurve)();
}];
// ---- poker/node_modules/@noble/hashes/sha256.js
defs[3] = [{"./_sha2.js":4,"./utils.js":6}, function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sha224 = exports.sha256 = void 0;
const _sha2_js_1 = require("./_sha2.js");
const utils_js_1 = require("./utils.js");
const Chi = (a, b, c) => (a & b) ^ (~a & c);
const Maj = (a, b, c) => (a & b) ^ (a & c) ^ (b & c);
const SHA256_K = /* @__PURE__ */ new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);
const IV = /* @__PURE__ */ new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
]);
const SHA256_W = /* @__PURE__ */ new Uint32Array(64);
class SHA256 extends _sha2_js_1.SHA2 {
    constructor() {
        super(64, 32, 8, false);
        this.A = IV[0] | 0;
        this.B = IV[1] | 0;
        this.C = IV[2] | 0;
        this.D = IV[3] | 0;
        this.E = IV[4] | 0;
        this.F = IV[5] | 0;
        this.G = IV[6] | 0;
        this.H = IV[7] | 0;
    }
    get() {
        const { A, B, C, D, E, F, G, H } = this;
        return [A, B, C, D, E, F, G, H];
    }
    set(A, B, C, D, E, F, G, H) {
        this.A = A | 0;
        this.B = B | 0;
        this.C = C | 0;
        this.D = D | 0;
        this.E = E | 0;
        this.F = F | 0;
        this.G = G | 0;
        this.H = H | 0;
    }
    process(view, offset) {
        for (let i = 0; i < 16; i++, offset += 4)
            SHA256_W[i] = view.getUint32(offset, false);
        for (let i = 16; i < 64; i++) {
            const W15 = SHA256_W[i - 15];
            const W2 = SHA256_W[i - 2];
            const s0 = (0, utils_js_1.rotr)(W15, 7) ^ (0, utils_js_1.rotr)(W15, 18) ^ (W15 >>> 3);
            const s1 = (0, utils_js_1.rotr)(W2, 17) ^ (0, utils_js_1.rotr)(W2, 19) ^ (W2 >>> 10);
            SHA256_W[i] = (s1 + SHA256_W[i - 7] + s0 + SHA256_W[i - 16]) | 0;
        }
        let { A, B, C, D, E, F, G, H } = this;
        for (let i = 0; i < 64; i++) {
            const sigma1 = (0, utils_js_1.rotr)(E, 6) ^ (0, utils_js_1.rotr)(E, 11) ^ (0, utils_js_1.rotr)(E, 25);
            const T1 = (H + sigma1 + Chi(E, F, G) + SHA256_K[i] + SHA256_W[i]) | 0;
            const sigma0 = (0, utils_js_1.rotr)(A, 2) ^ (0, utils_js_1.rotr)(A, 13) ^ (0, utils_js_1.rotr)(A, 22);
            const T2 = (sigma0 + Maj(A, B, C)) | 0;
            H = G;
            G = F;
            F = E;
            E = (D + T1) | 0;
            D = C;
            C = B;
            B = A;
            A = (T1 + T2) | 0;
        }
        A = (A + this.A) | 0;
        B = (B + this.B) | 0;
        C = (C + this.C) | 0;
        D = (D + this.D) | 0;
        E = (E + this.E) | 0;
        F = (F + this.F) | 0;
        G = (G + this.G) | 0;
        H = (H + this.H) | 0;
        this.set(A, B, C, D, E, F, G, H);
    }
    roundClean() {
        SHA256_W.fill(0);
    }
    destroy() {
        this.set(0, 0, 0, 0, 0, 0, 0, 0);
        this.buffer.fill(0);
    }
}
class SHA224 extends SHA256 {
    constructor() {
        super();
        this.A = 0xc1059ed8 | 0;
        this.B = 0x367cd507 | 0;
        this.C = 0x3070dd17 | 0;
        this.D = 0xf70e5939 | 0;
        this.E = 0xffc00b31 | 0;
        this.F = 0x68581511 | 0;
        this.G = 0x64f98fa7 | 0;
        this.H = 0xbefa4fa4 | 0;
        this.outputLen = 28;
    }
}
/**
 * SHA2-256 hash function
 * @param message - data that would be hashed
 */
exports.sha256 = (0, utils_js_1.wrapConstructor)(() => new SHA256());
exports.sha224 = (0, utils_js_1.wrapConstructor)(() => new SHA224());
}];
// ---- poker/node_modules/@noble/hashes/_sha2.js
defs[4] = [{"./_assert.js":5,"./utils.js":6}, function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SHA2 = void 0;
const _assert_js_1 = require("./_assert.js");
const utils_js_1 = require("./utils.js");
function setBigUint64(view, byteOffset, value, isLE) {
    if (typeof view.setBigUint64 === 'function')
        return view.setBigUint64(byteOffset, value, isLE);
    const _32n = BigInt(32);
    const _u32_max = BigInt(0xffffffff);
    const wh = Number((value >> _32n) & _u32_max);
    const wl = Number(value & _u32_max);
    const h = isLE ? 4 : 0;
    const l = isLE ? 0 : 4;
    view.setUint32(byteOffset + h, wh, isLE);
    view.setUint32(byteOffset + l, wl, isLE);
}
class SHA2 extends utils_js_1.Hash {
    constructor(blockLen, outputLen, padOffset, isLE) {
        super();
        this.blockLen = blockLen;
        this.outputLen = outputLen;
        this.padOffset = padOffset;
        this.isLE = isLE;
        this.finished = false;
        this.length = 0;
        this.pos = 0;
        this.destroyed = false;
        this.buffer = new Uint8Array(blockLen);
        this.view = (0, utils_js_1.createView)(this.buffer);
    }
    update(data) {
        (0, _assert_js_1.exists)(this);
        const { view, buffer, blockLen } = this;
        data = (0, utils_js_1.toBytes)(data);
        const len = data.length;
        for (let pos = 0; pos < len;) {
            const take = Math.min(blockLen - this.pos, len - pos);
            if (take === blockLen) {
                const dataView = (0, utils_js_1.createView)(data);
                for (; blockLen <= len - pos; pos += blockLen)
                    this.process(dataView, pos);
                continue;
            }
            buffer.set(data.subarray(pos, pos + take), this.pos);
            this.pos += take;
            pos += take;
            if (this.pos === blockLen) {
                this.process(view, 0);
                this.pos = 0;
            }
        }
        this.length += data.length;
        this.roundClean();
        return this;
    }
    digestInto(out) {
        (0, _assert_js_1.exists)(this);
        (0, _assert_js_1.output)(out, this);
        this.finished = true;
        const { buffer, view, blockLen, isLE } = this;
        let { pos } = this;
        buffer[pos++] = 0b10000000;
        this.buffer.subarray(pos).fill(0);
        if (this.padOffset > blockLen - pos) {
            this.process(view, 0);
            pos = 0;
        }
        for (let i = pos; i < blockLen; i++)
            buffer[i] = 0;
        setBigUint64(view, blockLen - 8, BigInt(this.length * 8), isLE);
        this.process(view, 0);
        const oview = (0, utils_js_1.createView)(out);
        const len = this.outputLen;
        if (len % 4)
            throw new Error('_sha2: outputLen should be aligned to 32bit');
        const outLen = len / 4;
        const state = this.get();
        if (outLen > state.length)
            throw new Error('_sha2: outputLen bigger than state');
        for (let i = 0; i < outLen; i++)
            oview.setUint32(4 * i, state[i], isLE);
    }
    digest() {
        const { buffer, outputLen } = this;
        this.digestInto(buffer);
        const res = buffer.slice(0, outputLen);
        this.destroy();
        return res;
    }
    _cloneInto(to) {
        to || (to = new this.constructor());
        to.set(...this.get());
        const { blockLen, buffer, length, finished, destroyed, pos } = this;
        to.length = length;
        to.pos = pos;
        to.finished = finished;
        to.destroyed = destroyed;
        if (length % blockLen)
            to.buffer.set(buffer);
        return to;
    }
}
exports.SHA2 = SHA2;
}];
// ---- poker/node_modules/@noble/hashes/_assert.js
defs[5] = [{}, function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.output = exports.exists = exports.hash = exports.bytes = exports.bool = exports.number = void 0;
function number(n) {
    if (!Number.isSafeInteger(n) || n < 0)
        throw new Error(`Wrong positive integer: ${n}`);
}
exports.number = number;
function bool(b) {
    if (typeof b !== 'boolean')
        throw new Error(`Expected boolean, not ${b}`);
}
exports.bool = bool;
function bytes(b, ...lengths) {
    if (!(b instanceof Uint8Array))
        throw new Error('Expected Uint8Array');
    if (lengths.length > 0 && !lengths.includes(b.length))
        throw new Error(`Expected Uint8Array of length ${lengths}, not of length=${b.length}`);
}
exports.bytes = bytes;
function hash(hash) {
    if (typeof hash !== 'function' || typeof hash.create !== 'function')
        throw new Error('Hash should be wrapped by utils.wrapConstructor');
    number(hash.outputLen);
    number(hash.blockLen);
}
exports.hash = hash;
function exists(instance, checkFinished = true) {
    if (instance.destroyed)
        throw new Error('Hash instance has been destroyed');
    if (checkFinished && instance.finished)
        throw new Error('Hash#digest() has already been called');
}
exports.exists = exists;
function output(out, instance) {
    bytes(out);
    const min = instance.outputLen;
    if (out.length < min) {
        throw new Error(`digestInto() expects output buffer of length at least ${min}`);
    }
}
exports.output = output;
const assert = { number, bool, bytes, hash, exists, output };
exports.default = assert;
}];
// ---- poker/node_modules/@noble/hashes/utils.js
defs[6] = [{"@noble/hashes/crypto":7}, function (module, exports, require) {
"use strict";
/*! noble-hashes - MIT License (c) 2022 Paul Miller (paulmillr.com) */
Object.defineProperty(exports, "__esModule", { value: true });
exports.randomBytes = exports.wrapXOFConstructorWithOpts = exports.wrapConstructorWithOpts = exports.wrapConstructor = exports.checkOpts = exports.Hash = exports.concatBytes = exports.toBytes = exports.utf8ToBytes = exports.asyncLoop = exports.nextTick = exports.hexToBytes = exports.bytesToHex = exports.isLE = exports.rotr = exports.createView = exports.u32 = exports.u8 = void 0;
const crypto_1 = require("@noble/hashes/crypto");
const u8a = (a) => a instanceof Uint8Array;
const u8 = (arr) => new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
exports.u8 = u8;
const u32 = (arr) => new Uint32Array(arr.buffer, arr.byteOffset, Math.floor(arr.byteLength / 4));
exports.u32 = u32;
const createView = (arr) => new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
exports.createView = createView;
const rotr = (word, shift) => (word << (32 - shift)) | (word >>> shift);
exports.rotr = rotr;
exports.isLE = new Uint8Array(new Uint32Array([0x11223344]).buffer)[0] === 0x44;
if (!exports.isLE)
    throw new Error('Non little-endian hardware is not supported');
const hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
/**
 * @example bytesToHex(Uint8Array.from([0xca, 0xfe, 0x01, 0x23])) // 'cafe0123'
 */
function bytesToHex(bytes) {
    if (!u8a(bytes))
        throw new Error('Uint8Array expected');
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
        hex += hexes[bytes[i]];
    }
    return hex;
}
exports.bytesToHex = bytesToHex;
/**
 * @example hexToBytes('cafe0123') // Uint8Array.from([0xca, 0xfe, 0x01, 0x23])
 */
function hexToBytes(hex) {
    if (typeof hex !== 'string')
        throw new Error('hex string expected, got ' + typeof hex);
    const len = hex.length;
    if (len % 2)
        throw new Error('padded hex string expected, got unpadded hex of length ' + len);
    const array = new Uint8Array(len / 2);
    for (let i = 0; i < array.length; i++) {
        const j = i * 2;
        const hexByte = hex.slice(j, j + 2);
        const byte = Number.parseInt(hexByte, 16);
        if (Number.isNaN(byte) || byte < 0)
            throw new Error('Invalid byte sequence');
        array[i] = byte;
    }
    return array;
}
exports.hexToBytes = hexToBytes;
const nextTick = async () => { };
exports.nextTick = nextTick;
async function asyncLoop(iters, tick, cb) {
    let ts = Date.now();
    for (let i = 0; i < iters; i++) {
        cb(i);
        const diff = Date.now() - ts;
        if (diff >= 0 && diff < tick)
            continue;
        await (0, exports.nextTick)();
        ts += diff;
    }
}
exports.asyncLoop = asyncLoop;
/**
 * @example utf8ToBytes('abc') // new Uint8Array([97, 98, 99])
 */
function utf8ToBytes(str) {
    if (typeof str !== 'string')
        throw new Error(`utf8ToBytes expected string, got ${typeof str}`);
    return new Uint8Array(new TextEncoder().encode(str)); // https://bugzil.la/1681809
}
exports.utf8ToBytes = utf8ToBytes;
/**
 * Normalizes (non-hex) string or Uint8Array to Uint8Array.
 * Warning: when Uint8Array is passed, it would NOT get copied.
 * Keep in mind for future mutable operations.
 */
function toBytes(data) {
    if (typeof data === 'string')
        data = utf8ToBytes(data);
    if (!u8a(data))
        throw new Error(`expected Uint8Array, got ${typeof data}`);
    return data;
}
exports.toBytes = toBytes;
/**
 * Copies several Uint8Arrays into one.
 */
function concatBytes(...arrays) {
    const r = new Uint8Array(arrays.reduce((sum, a) => sum + a.length, 0));
    let pad = 0; // walk through each item, ensure they have proper type
    arrays.forEach((a) => {
        if (!u8a(a))
            throw new Error('Uint8Array expected');
        r.set(a, pad);
        pad += a.length;
    });
    return r;
}
exports.concatBytes = concatBytes;
class Hash {
    clone() {
        return this._cloneInto();
    }
}
exports.Hash = Hash;
const toStr = {}.toString;
function checkOpts(defaults, opts) {
    if (opts !== undefined && toStr.call(opts) !== '[object Object]')
        throw new Error('Options should be object or undefined');
    const merged = Object.assign(defaults, opts);
    return merged;
}
exports.checkOpts = checkOpts;
function wrapConstructor(hashCons) {
    const hashC = (msg) => hashCons().update(toBytes(msg)).digest();
    const tmp = hashCons();
    hashC.outputLen = tmp.outputLen;
    hashC.blockLen = tmp.blockLen;
    hashC.create = () => hashCons();
    return hashC;
}
exports.wrapConstructor = wrapConstructor;
function wrapConstructorWithOpts(hashCons) {
    const hashC = (msg, opts) => hashCons(opts).update(toBytes(msg)).digest();
    const tmp = hashCons({});
    hashC.outputLen = tmp.outputLen;
    hashC.blockLen = tmp.blockLen;
    hashC.create = (opts) => hashCons(opts);
    return hashC;
}
exports.wrapConstructorWithOpts = wrapConstructorWithOpts;
function wrapXOFConstructorWithOpts(hashCons) {
    const hashC = (msg, opts) => hashCons(opts).update(toBytes(msg)).digest();
    const tmp = hashCons({});
    hashC.outputLen = tmp.outputLen;
    hashC.blockLen = tmp.blockLen;
    hashC.create = (opts) => hashCons(opts);
    return hashC;
}
exports.wrapXOFConstructorWithOpts = wrapXOFConstructorWithOpts;
/**
 * Secure PRNG. Uses `crypto.getRandomValues`, which defers to OS.
 */
function randomBytes(bytesLength = 32) {
    if (crypto_1.crypto && typeof crypto_1.crypto.getRandomValues === 'function') {
        return crypto_1.crypto.getRandomValues(new Uint8Array(bytesLength));
    }
    throw new Error('crypto.getRandomValues must be defined');
}
exports.randomBytes = randomBytes;
}];
// ---- poker/node_modules/@noble/hashes/crypto.js
defs[7] = [{}, function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.crypto = void 0;
exports.crypto = typeof globalThis === 'object' && 'crypto' in globalThis ? globalThis.crypto : undefined;
}];
// ---- poker/node_modules/@noble/curves/abstract/modular.js
defs[8] = [{"./utils.js":9}, function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mapHashToField = exports.getMinHashLength = exports.getFieldBytesLength = exports.hashToPrivateScalar = exports.FpSqrtEven = exports.FpSqrtOdd = exports.Field = exports.nLength = exports.FpIsSquare = exports.FpDiv = exports.FpInvertBatch = exports.FpPow = exports.validateField = exports.isNegativeLE = exports.FpSqrt = exports.tonelliShanks = exports.invert = exports.pow2 = exports.pow = exports.mod = void 0;
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
const utils_js_1 = require("./utils.js");
const _0n = BigInt(0), _1n = BigInt(1), _2n = BigInt(2), _3n = BigInt(3);
const _4n = BigInt(4), _5n = BigInt(5), _8n = BigInt(8);
const _9n = BigInt(9), _16n = BigInt(16);
function mod(a, b) {
    const result = a % b;
    return result >= _0n ? result : b + result;
}
exports.mod = mod;
/**
 * Efficiently raise num to power and do modular division.
 * Unsafe in some contexts: uses ladder, so can expose bigint bits.
 * @example
 * pow(2n, 6n, 11n) // 64n % 11n == 9n
 */
function pow(num, power, modulo) {
    if (modulo <= _0n || power < _0n)
        throw new Error('Expected power/modulo > 0');
    if (modulo === _1n)
        return _0n;
    let res = _1n;
    while (power > _0n) {
        if (power & _1n)
            res = (res * num) % modulo;
        num = (num * num) % modulo;
        power >>= _1n;
    }
    return res;
}
exports.pow = pow;
function pow2(x, power, modulo) {
    let res = x;
    while (power-- > _0n) {
        res *= res;
        res %= modulo;
    }
    return res;
}
exports.pow2 = pow2;
function invert(number, modulo) {
    if (number === _0n || modulo <= _0n) {
        throw new Error(`invert: expected positive integers, got n=${number} mod=${modulo}`);
    }
    let a = mod(number, modulo);
    let b = modulo;
    let x = _0n, y = _1n, u = _1n, v = _0n;
    while (a !== _0n) {
        const q = b / a;
        const r = b % a;
        const m = x - u * q;
        const n = y - v * q;
        b = a, a = r, x = u, y = v, u = m, v = n;
    }
    const gcd = b;
    if (gcd !== _1n)
        throw new Error('invert: does not exist');
    return mod(x, modulo);
}
exports.invert = invert;
/**
 * Tonelli-Shanks square root search algorithm.
 * 1. https://eprint.iacr.org/2012/685.pdf (page 12)
 * 2. Square Roots from 1; 24, 51, 10 to Dan Shanks
 * Will start an infinite loop if field order P is not prime.
 * @param P field order
 * @returns function that takes field Fp (created from P) and number n
 */
function tonelliShanks(P) {
    const legendreC = (P - _1n) / _2n;
    let Q, S, Z;
    for (Q = P - _1n, S = 0; Q % _2n === _0n; Q /= _2n, S++)
        ;
    for (Z = _2n; Z < P && pow(Z, legendreC, P) !== P - _1n; Z++)
        ;
    if (S === 1) {
        const p1div4 = (P + _1n) / _4n;
        return function tonelliFast(Fp, n) {
            const root = Fp.pow(n, p1div4);
            if (!Fp.eql(Fp.sqr(root), n))
                throw new Error('Cannot find square root');
            return root;
        };
    }
    const Q1div2 = (Q + _1n) / _2n;
    return function tonelliSlow(Fp, n) {
        if (Fp.pow(n, legendreC) === Fp.neg(Fp.ONE))
            throw new Error('Cannot find square root');
        let r = S;
        let g = Fp.pow(Fp.mul(Fp.ONE, Z), Q); // will update both x and b
        let x = Fp.pow(n, Q1div2); // first guess at the square root
        let b = Fp.pow(n, Q); // first guess at the fudge factor
        while (!Fp.eql(b, Fp.ONE)) {
            if (Fp.eql(b, Fp.ZERO))
                return Fp.ZERO; // https://en.wikipedia.org/wiki/Tonelli%E2%80%93Shanks_algorithm (4. If t = 0, return r = 0)
            let m = 1;
            for (let t2 = Fp.sqr(b); m < r; m++) {
                if (Fp.eql(t2, Fp.ONE))
                    break;
                t2 = Fp.sqr(t2); // t2 *= t2
            }
            const ge = Fp.pow(g, _1n << BigInt(r - m - 1)); // ge = 2^(r-m-1)
            g = Fp.sqr(ge); // g = ge * ge
            x = Fp.mul(x, ge); // x *= ge
            b = Fp.mul(b, g); // b *= g
            r = m;
        }
        return x;
    };
}
exports.tonelliShanks = tonelliShanks;
function FpSqrt(P) {
    if (P % _4n === _3n) {
        const p1div4 = (P + _1n) / _4n;
        return function sqrt3mod4(Fp, n) {
            const root = Fp.pow(n, p1div4);
            if (!Fp.eql(Fp.sqr(root), n))
                throw new Error('Cannot find square root');
            return root;
        };
    }
    if (P % _8n === _5n) {
        const c1 = (P - _5n) / _8n;
        return function sqrt5mod8(Fp, n) {
            const n2 = Fp.mul(n, _2n);
            const v = Fp.pow(n2, c1);
            const nv = Fp.mul(n, v);
            const i = Fp.mul(Fp.mul(nv, _2n), v);
            const root = Fp.mul(nv, Fp.sub(i, Fp.ONE));
            if (!Fp.eql(Fp.sqr(root), n))
                throw new Error('Cannot find square root');
            return root;
        };
    }
    if (P % _16n === _9n) {
    }
    return tonelliShanks(P);
}
exports.FpSqrt = FpSqrt;
const isNegativeLE = (num, modulo) => (mod(num, modulo) & _1n) === _1n;
exports.isNegativeLE = isNegativeLE;
const FIELD_FIELDS = [
    'create', 'isValid', 'is0', 'neg', 'inv', 'sqrt', 'sqr',
    'eql', 'add', 'sub', 'mul', 'pow', 'div',
    'addN', 'subN', 'mulN', 'sqrN'
];
function validateField(field) {
    const initial = {
        ORDER: 'bigint',
        MASK: 'bigint',
        BYTES: 'isSafeInteger',
        BITS: 'isSafeInteger',
    };
    const opts = FIELD_FIELDS.reduce((map, val) => {
        map[val] = 'function';
        return map;
    }, initial);
    return (0, utils_js_1.validateObject)(field, opts);
}
exports.validateField = validateField;
/**
 * Same as `pow` but for Fp: non-constant-time.
 * Unsafe in some contexts: uses ladder, so can expose bigint bits.
 */
function FpPow(f, num, power) {
    if (power < _0n)
        throw new Error('Expected power > 0');
    if (power === _0n)
        return f.ONE;
    if (power === _1n)
        return num;
    let p = f.ONE;
    let d = num;
    while (power > _0n) {
        if (power & _1n)
            p = f.mul(p, d);
        d = f.sqr(d);
        power >>= _1n;
    }
    return p;
}
exports.FpPow = FpPow;
/**
 * Efficiently invert an array of Field elements.
 * `inv(0)` will return `undefined` here: make sure to throw an error.
 */
function FpInvertBatch(f, nums) {
    const tmp = new Array(nums.length);
    const lastMultiplied = nums.reduce((acc, num, i) => {
        if (f.is0(num))
            return acc;
        tmp[i] = acc;
        return f.mul(acc, num);
    }, f.ONE);
    const inverted = f.inv(lastMultiplied);
    nums.reduceRight((acc, num, i) => {
        if (f.is0(num))
            return acc;
        tmp[i] = f.mul(acc, tmp[i]);
        return f.mul(acc, num);
    }, inverted);
    return tmp;
}
exports.FpInvertBatch = FpInvertBatch;
function FpDiv(f, lhs, rhs) {
    return f.mul(lhs, typeof rhs === 'bigint' ? invert(rhs, f.ORDER) : f.inv(rhs));
}
exports.FpDiv = FpDiv;
function FpIsSquare(f) {
    const legendreConst = (f.ORDER - _1n) / _2n; // Integer arithmetic
    return (x) => {
        const p = f.pow(x, legendreConst);
        return f.eql(p, f.ZERO) || f.eql(p, f.ONE);
    };
}
exports.FpIsSquare = FpIsSquare;
function nLength(n, nBitLength) {
    const _nBitLength = nBitLength !== undefined ? nBitLength : n.toString(2).length;
    const nByteLength = Math.ceil(_nBitLength / 8);
    return { nBitLength: _nBitLength, nByteLength };
}
exports.nLength = nLength;
/**
 * Initializes a finite field over prime. **Non-primes are not supported.**
 * Do not init in loop: slow. Very fragile: always run a benchmark on a change.
 * Major performance optimizations:
 * * a) denormalized operations like mulN instead of mul
 * * b) same object shape: never add or remove keys
 * * c) Object.freeze
 * @param ORDER prime positive bigint
 * @param bitLen how many bits the field consumes
 * @param isLE (def: false) if encoding / decoding should be in little-endian
 * @param redef optional faster redefinitions of sqrt and other methods
 */
function Field(ORDER, bitLen, isLE = false, redef = {}) {
    if (ORDER <= _0n)
        throw new Error(`Expected Field ORDER > 0, got ${ORDER}`);
    const { nBitLength: BITS, nByteLength: BYTES } = nLength(ORDER, bitLen);
    if (BYTES > 2048)
        throw new Error('Field lengths over 2048 bytes are not supported');
    const sqrtP = FpSqrt(ORDER);
    const f = Object.freeze({
        ORDER,
        BITS,
        BYTES,
        MASK: (0, utils_js_1.bitMask)(BITS),
        ZERO: _0n,
        ONE: _1n,
        create: (num) => mod(num, ORDER),
        isValid: (num) => {
            if (typeof num !== 'bigint')
                throw new Error(`Invalid field element: expected bigint, got ${typeof num}`);
            return _0n <= num && num < ORDER; // 0 is valid element, but it's not invertible
        },
        is0: (num) => num === _0n,
        isOdd: (num) => (num & _1n) === _1n,
        neg: (num) => mod(-num, ORDER),
        eql: (lhs, rhs) => lhs === rhs,
        sqr: (num) => mod(num * num, ORDER),
        add: (lhs, rhs) => mod(lhs + rhs, ORDER),
        sub: (lhs, rhs) => mod(lhs - rhs, ORDER),
        mul: (lhs, rhs) => mod(lhs * rhs, ORDER),
        pow: (num, power) => FpPow(f, num, power),
        div: (lhs, rhs) => mod(lhs * invert(rhs, ORDER), ORDER),
        sqrN: (num) => num * num,
        addN: (lhs, rhs) => lhs + rhs,
        subN: (lhs, rhs) => lhs - rhs,
        mulN: (lhs, rhs) => lhs * rhs,
        inv: (num) => invert(num, ORDER),
        sqrt: redef.sqrt || ((n) => sqrtP(f, n)),
        invertBatch: (lst) => FpInvertBatch(f, lst),
        cmov: (a, b, c) => (c ? b : a),
        toBytes: (num) => (isLE ? (0, utils_js_1.numberToBytesLE)(num, BYTES) : (0, utils_js_1.numberToBytesBE)(num, BYTES)),
        fromBytes: (bytes) => {
            if (bytes.length !== BYTES)
                throw new Error(`Fp.fromBytes: expected ${BYTES}, got ${bytes.length}`);
            return isLE ? (0, utils_js_1.bytesToNumberLE)(bytes) : (0, utils_js_1.bytesToNumberBE)(bytes);
        },
    });
    return Object.freeze(f);
}
exports.Field = Field;
function FpSqrtOdd(Fp, elm) {
    if (!Fp.isOdd)
        throw new Error(`Field doesn't have isOdd`);
    const root = Fp.sqrt(elm);
    return Fp.isOdd(root) ? root : Fp.neg(root);
}
exports.FpSqrtOdd = FpSqrtOdd;
function FpSqrtEven(Fp, elm) {
    if (!Fp.isOdd)
        throw new Error(`Field doesn't have isOdd`);
    const root = Fp.sqrt(elm);
    return Fp.isOdd(root) ? Fp.neg(root) : root;
}
exports.FpSqrtEven = FpSqrtEven;
/**
 * "Constant-time" private key generation utility.
 * Same as mapKeyToField, but accepts less bytes (40 instead of 48 for 32-byte field).
 * Which makes it slightly more biased, less secure.
 * @deprecated use mapKeyToField instead
 */
function hashToPrivateScalar(hash, groupOrder, isLE = false) {
    hash = (0, utils_js_1.ensureBytes)('privateHash', hash);
    const hashLen = hash.length;
    const minLen = nLength(groupOrder).nByteLength + 8;
    if (minLen < 24 || hashLen < minLen || hashLen > 1024)
        throw new Error(`hashToPrivateScalar: expected ${minLen}-1024 bytes of input, got ${hashLen}`);
    const num = isLE ? (0, utils_js_1.bytesToNumberLE)(hash) : (0, utils_js_1.bytesToNumberBE)(hash);
    return mod(num, groupOrder - _1n) + _1n;
}
exports.hashToPrivateScalar = hashToPrivateScalar;
/**
 * Returns total number of bytes consumed by the field element.
 * For example, 32 bytes for usual 256-bit weierstrass curve.
 * @param fieldOrder number of field elements, usually CURVE.n
 * @returns byte length of field
 */
function getFieldBytesLength(fieldOrder) {
    if (typeof fieldOrder !== 'bigint')
        throw new Error('field order must be bigint');
    const bitLength = fieldOrder.toString(2).length;
    return Math.ceil(bitLength / 8);
}
exports.getFieldBytesLength = getFieldBytesLength;
/**
 * Returns minimal amount of bytes that can be safely reduced
 * by field order.
 * Should be 2^-128 for 128-bit curve such as P256.
 * @param fieldOrder number of field elements, usually CURVE.n
 * @returns byte length of target hash
 */
function getMinHashLength(fieldOrder) {
    const length = getFieldBytesLength(fieldOrder);
    return length + Math.ceil(length / 2);
}
exports.getMinHashLength = getMinHashLength;
/**
 * "Constant-time" private key generation utility.
 * Can take (n + n/2) or more bytes of uniform input e.g. from CSPRNG or KDF
 * and convert them into private scalar, with the modulo bias being negligible.
 * Needs at least 48 bytes of input for 32-byte private key.
 * https://research.kudelskisecurity.com/2020/07/28/the-definitive-guide-to-modulo-bias-and-how-to-avoid-it/
 * FIPS 186-5, A.2 https://csrc.nist.gov/publications/detail/fips/186/5/final
 * RFC 9380, https://www.rfc-editor.org/rfc/rfc9380#section-5
 * @param hash hash output from SHA3 or a similar function
 * @param groupOrder size of subgroup - (e.g. secp256k1.CURVE.n)
 * @param isLE interpret hash bytes as LE num
 * @returns valid private scalar
 */
function mapHashToField(key, fieldOrder, isLE = false) {
    const len = key.length;
    const fieldLen = getFieldBytesLength(fieldOrder);
    const minLen = getMinHashLength(fieldOrder);
    if (len < 16 || len < minLen || len > 1024)
        throw new Error(`expected ${minLen}-1024 bytes of input, got ${len}`);
    const num = isLE ? (0, utils_js_1.bytesToNumberBE)(key) : (0, utils_js_1.bytesToNumberLE)(key);
    const reduced = mod(num, fieldOrder - _1n) + _1n;
    return isLE ? (0, utils_js_1.numberToBytesLE)(reduced, fieldLen) : (0, utils_js_1.numberToBytesBE)(reduced, fieldLen);
}
exports.mapHashToField = mapHashToField;
}];
// ---- poker/node_modules/@noble/curves/abstract/utils.js
defs[9] = [{}, function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateObject = exports.createHmacDrbg = exports.bitMask = exports.bitSet = exports.bitGet = exports.bitLen = exports.utf8ToBytes = exports.equalBytes = exports.concatBytes = exports.ensureBytes = exports.numberToVarBytesBE = exports.numberToBytesLE = exports.numberToBytesBE = exports.bytesToNumberLE = exports.bytesToNumberBE = exports.hexToBytes = exports.hexToNumber = exports.numberToHexUnpadded = exports.bytesToHex = void 0;
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
const _0n = BigInt(0);
const _1n = BigInt(1);
const _2n = BigInt(2);
const u8a = (a) => a instanceof Uint8Array;
const hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
/**
 * @example bytesToHex(Uint8Array.from([0xca, 0xfe, 0x01, 0x23])) // 'cafe0123'
 */
function bytesToHex(bytes) {
    if (!u8a(bytes))
        throw new Error('Uint8Array expected');
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
        hex += hexes[bytes[i]];
    }
    return hex;
}
exports.bytesToHex = bytesToHex;
function numberToHexUnpadded(num) {
    const hex = num.toString(16);
    return hex.length & 1 ? `0${hex}` : hex;
}
exports.numberToHexUnpadded = numberToHexUnpadded;
function hexToNumber(hex) {
    if (typeof hex !== 'string')
        throw new Error('hex string expected, got ' + typeof hex);
    return BigInt(hex === '' ? '0' : `0x${hex}`);
}
exports.hexToNumber = hexToNumber;
/**
 * @example hexToBytes('cafe0123') // Uint8Array.from([0xca, 0xfe, 0x01, 0x23])
 */
function hexToBytes(hex) {
    if (typeof hex !== 'string')
        throw new Error('hex string expected, got ' + typeof hex);
    const len = hex.length;
    if (len % 2)
        throw new Error('padded hex string expected, got unpadded hex of length ' + len);
    const array = new Uint8Array(len / 2);
    for (let i = 0; i < array.length; i++) {
        const j = i * 2;
        const hexByte = hex.slice(j, j + 2);
        const byte = Number.parseInt(hexByte, 16);
        if (Number.isNaN(byte) || byte < 0)
            throw new Error('Invalid byte sequence');
        array[i] = byte;
    }
    return array;
}
exports.hexToBytes = hexToBytes;
function bytesToNumberBE(bytes) {
    return hexToNumber(bytesToHex(bytes));
}
exports.bytesToNumberBE = bytesToNumberBE;
function bytesToNumberLE(bytes) {
    if (!u8a(bytes))
        throw new Error('Uint8Array expected');
    return hexToNumber(bytesToHex(Uint8Array.from(bytes).reverse()));
}
exports.bytesToNumberLE = bytesToNumberLE;
function numberToBytesBE(n, len) {
    return hexToBytes(n.toString(16).padStart(len * 2, '0'));
}
exports.numberToBytesBE = numberToBytesBE;
function numberToBytesLE(n, len) {
    return numberToBytesBE(n, len).reverse();
}
exports.numberToBytesLE = numberToBytesLE;
function numberToVarBytesBE(n) {
    return hexToBytes(numberToHexUnpadded(n));
}
exports.numberToVarBytesBE = numberToVarBytesBE;
/**
 * Takes hex string or Uint8Array, converts to Uint8Array.
 * Validates output length.
 * Will throw error for other types.
 * @param title descriptive title for an error e.g. 'private key'
 * @param hex hex string or Uint8Array
 * @param expectedLength optional, will compare to result array's length
 * @returns
 */
function ensureBytes(title, hex, expectedLength) {
    let res;
    if (typeof hex === 'string') {
        try {
            res = hexToBytes(hex);
        }
        catch (e) {
            throw new Error(`${title} must be valid hex string, got "${hex}". Cause: ${e}`);
        }
    }
    else if (u8a(hex)) {
        res = Uint8Array.from(hex);
    }
    else {
        throw new Error(`${title} must be hex string or Uint8Array`);
    }
    const len = res.length;
    if (typeof expectedLength === 'number' && len !== expectedLength)
        throw new Error(`${title} expected ${expectedLength} bytes, got ${len}`);
    return res;
}
exports.ensureBytes = ensureBytes;
/**
 * Copies several Uint8Arrays into one.
 */
function concatBytes(...arrays) {
    const r = new Uint8Array(arrays.reduce((sum, a) => sum + a.length, 0));
    let pad = 0; // walk through each item, ensure they have proper type
    arrays.forEach((a) => {
        if (!u8a(a))
            throw new Error('Uint8Array expected');
        r.set(a, pad);
        pad += a.length;
    });
    return r;
}
exports.concatBytes = concatBytes;
function equalBytes(b1, b2) {
    if (b1.length !== b2.length)
        return false;
    for (let i = 0; i < b1.length; i++)
        if (b1[i] !== b2[i])
            return false;
    return true;
}
exports.equalBytes = equalBytes;
/**
 * @example utf8ToBytes('abc') // new Uint8Array([97, 98, 99])
 */
function utf8ToBytes(str) {
    if (typeof str !== 'string')
        throw new Error(`utf8ToBytes expected string, got ${typeof str}`);
    return new Uint8Array(new TextEncoder().encode(str)); // https://bugzil.la/1681809
}
exports.utf8ToBytes = utf8ToBytes;
/**
 * Calculates amount of bits in a bigint.
 * Same as `n.toString(2).length`
 */
function bitLen(n) {
    let len;
    for (len = 0; n > _0n; n >>= _1n, len += 1)
        ;
    return len;
}
exports.bitLen = bitLen;
/**
 * Gets single bit at position.
 * NOTE: first bit position is 0 (same as arrays)
 * Same as `!!+Array.from(n.toString(2)).reverse()[pos]`
 */
function bitGet(n, pos) {
    return (n >> BigInt(pos)) & _1n;
}
exports.bitGet = bitGet;
/**
 * Sets single bit at position.
 */
const bitSet = (n, pos, value) => {
    return n | ((value ? _1n : _0n) << BigInt(pos));
};
exports.bitSet = bitSet;
/**
 * Calculate mask for N bits. Not using ** operator with bigints because of old engines.
 * Same as BigInt(`0b${Array(i).fill('1').join('')}`)
 */
const bitMask = (n) => (_2n << BigInt(n - 1)) - _1n;
exports.bitMask = bitMask;
const u8n = (data) => new Uint8Array(data); // creates Uint8Array
const u8fr = (arr) => Uint8Array.from(arr); // another shortcut
/**
 * Minimal HMAC-DRBG from NIST 800-90 for RFC6979 sigs.
 * @returns function that will call DRBG until 2nd arg returns something meaningful
 * @example
 *   const drbg = createHmacDRBG<Key>(32, 32, hmac);
 *   drbg(seed, bytesToKey); // bytesToKey must return Key or undefined
 */
function createHmacDrbg(hashLen, qByteLen, hmacFn) {
    if (typeof hashLen !== 'number' || hashLen < 2)
        throw new Error('hashLen must be a number');
    if (typeof qByteLen !== 'number' || qByteLen < 2)
        throw new Error('qByteLen must be a number');
    if (typeof hmacFn !== 'function')
        throw new Error('hmacFn must be a function');
    let v = u8n(hashLen); // Minimal non-full-spec HMAC-DRBG from NIST 800-90 for RFC6979 sigs.
    let k = u8n(hashLen); // Steps B and C of RFC6979 3.2: set hashLen, in our case always same
    let i = 0; // Iterations counter, will throw when over 1000
    const reset = () => {
        v.fill(1);
        k.fill(0);
        i = 0;
    };
    const h = (...b) => hmacFn(k, v, ...b); // hmac(k)(v, ...values)
    const reseed = (seed = u8n()) => {
        k = h(u8fr([0x00]), seed); // k = hmac(k || v || 0x00 || seed)
        v = h(); // v = hmac(k || v)
        if (seed.length === 0)
            return;
        k = h(u8fr([0x01]), seed); // k = hmac(k || v || 0x01 || seed)
        v = h(); // v = hmac(k || v)
    };
    const gen = () => {
        if (i++ >= 1000)
            throw new Error('drbg: tried 1000 values');
        let len = 0;
        const out = [];
        while (len < qByteLen) {
            v = h();
            const sl = v.slice();
            out.push(sl);
            len += v.length;
        }
        return concatBytes(...out);
    };
    const genUntil = (seed, pred) => {
        reset();
        reseed(seed); // Steps D-G
        let res = undefined; // Step H: grind until k is in [1..n-1]
        while (!(res = pred(gen())))
            reseed();
        reset();
        return res;
    };
    return genUntil;
}
exports.createHmacDrbg = createHmacDrbg;
const validatorFns = {
    bigint: (val) => typeof val === 'bigint',
    function: (val) => typeof val === 'function',
    boolean: (val) => typeof val === 'boolean',
    string: (val) => typeof val === 'string',
    stringOrUint8Array: (val) => typeof val === 'string' || val instanceof Uint8Array,
    isSafeInteger: (val) => Number.isSafeInteger(val),
    array: (val) => Array.isArray(val),
    field: (val, object) => object.Fp.isValid(val),
    hash: (val) => typeof val === 'function' && Number.isSafeInteger(val.outputLen),
};
function validateObject(object, validators, optValidators = {}) {
    const checkField = (fieldName, type, isOptional) => {
        const checkVal = validatorFns[type];
        if (typeof checkVal !== 'function')
            throw new Error(`Invalid validator "${type}", expected function`);
        const val = object[fieldName];
        if (isOptional && val === undefined)
            return;
        if (!checkVal(val, object)) {
            throw new Error(`Invalid param ${String(fieldName)}=${val} (${typeof val}), expected ${type}`);
        }
    };
    for (const [fieldName, type] of Object.entries(validators))
        checkField(fieldName, type, false);
    for (const [fieldName, type] of Object.entries(optValidators))
        checkField(fieldName, type, true);
    return object;
}
exports.validateObject = validateObject;
}];
// ---- poker/node_modules/@noble/curves/abstract/weierstrass.js
defs[10] = [{"./modular.js":8,"./utils.js":9,"./curve.js":11}, function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mapToCurveSimpleSWU = exports.SWUFpSqrtRatio = exports.weierstrass = exports.weierstrassPoints = exports.DER = void 0;
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
// Short Weierstrass curve. The formula is: y² = x³ + ax + b
const mod = require("./modular.js");
const ut = require("./utils.js");
const utils_js_1 = require("./utils.js");
const curve_js_1 = require("./curve.js");
function validatePointOpts(curve) {
    const opts = (0, curve_js_1.validateBasic)(curve);
    ut.validateObject(opts, {
        a: 'field',
        b: 'field',
    }, {
        allowedPrivateKeyLengths: 'array',
        wrapPrivateKey: 'boolean',
        isTorsionFree: 'function',
        clearCofactor: 'function',
        allowInfinityPoint: 'boolean',
        fromBytes: 'function',
        toBytes: 'function',
    });
    const { endo, Fp, a } = opts;
    if (endo) {
        if (!Fp.eql(a, Fp.ZERO)) {
            throw new Error('Endomorphism can only be defined for Koblitz curves that have a=0');
        }
        if (typeof endo !== 'object' ||
            typeof endo.beta !== 'bigint' ||
            typeof endo.splitScalar !== 'function') {
            throw new Error('Expected endomorphism with beta: bigint and splitScalar: function');
        }
    }
    return Object.freeze({ ...opts });
}
// ASN.1 DER encoding utilities
const { bytesToNumberBE: b2n, hexToBytes: h2b } = ut;
exports.DER = {
    // asn.1 DER encoding utils
    Err: class DERErr extends Error {
        constructor(m = '') {
            super(m);
        }
    },
    _parseInt(data) {
        const { Err: E } = exports.DER;
        if (data.length < 2 || data[0] !== 0x02)
            throw new E('Invalid signature integer tag');
        const len = data[1];
        const res = data.subarray(2, len + 2);
        if (!len || res.length !== len)
            throw new E('Invalid signature integer: wrong length');
        // https://crypto.stackexchange.com/a/57734 Leftmost bit of first byte is 'negative' flag,
        // since we always use positive integers here. It must always be empty:
        // - add zero byte if exists
        // - if next byte doesn't have a flag, leading zero is not allowed (minimal encoding)
        if (res[0] & 0b10000000)
            throw new E('Invalid signature integer: negative');
        if (res[0] === 0x00 && !(res[1] & 0b10000000))
            throw new E('Invalid signature integer: unnecessary leading zero');
        return { d: b2n(res), l: data.subarray(len + 2) }; // d is data, l is left
    },
    toSig(hex) {
        // parse DER signature
        const { Err: E } = exports.DER;
        const data = typeof hex === 'string' ? h2b(hex) : hex;
        if (!(data instanceof Uint8Array))
            throw new Error('ui8a expected');
        let l = data.length;
        if (l < 2 || data[0] != 0x30)
            throw new E('Invalid signature tag');
        if (data[1] !== l - 2)
            throw new E('Invalid signature: incorrect length');
        const { d: r, l: sBytes } = exports.DER._parseInt(data.subarray(2));
        const { d: s, l: rBytesLeft } = exports.DER._parseInt(sBytes);
        if (rBytesLeft.length)
            throw new E('Invalid signature: left bytes after parsing');
        return { r, s };
    },
    hexFromSig(sig) {
        // Add leading zero if first byte has negative bit enabled. More details in '_parseInt'
        const slice = (s) => (Number.parseInt(s[0], 16) & 0b1000 ? '00' + s : s);
        const h = (num) => {
            const hex = num.toString(16);
            return hex.length & 1 ? `0${hex}` : hex;
        };
        const s = slice(h(sig.s));
        const r = slice(h(sig.r));
        const shl = s.length / 2;
        const rhl = r.length / 2;
        const sl = h(shl);
        const rl = h(rhl);
        return `30${h(rhl + shl + 4)}02${rl}${r}02${sl}${s}`;
    },
};
// Be friendly to bad ECMAScript parsers by not using bigint literals
// prettier-ignore
const _0n = BigInt(0), _1n = BigInt(1), _2n = BigInt(2), _3n = BigInt(3), _4n = BigInt(4);
function weierstrassPoints(opts) {
    const CURVE = validatePointOpts(opts);
    const { Fp } = CURVE; // All curves has same field / group length as for now, but they can differ
    const toBytes = CURVE.toBytes ||
        ((_c, point, _isCompressed) => {
            const a = point.toAffine();
            return ut.concatBytes(Uint8Array.from([0x04]), Fp.toBytes(a.x), Fp.toBytes(a.y));
        });
    const fromBytes = CURVE.fromBytes ||
        ((bytes) => {
            // const head = bytes[0];
            const tail = bytes.subarray(1);
            // if (head !== 0x04) throw new Error('Only non-compressed encoding is supported');
            const x = Fp.fromBytes(tail.subarray(0, Fp.BYTES));
            const y = Fp.fromBytes(tail.subarray(Fp.BYTES, 2 * Fp.BYTES));
            return { x, y };
        });
    /**
     * y² = x³ + ax + b: Short weierstrass curve formula
     * @returns y²
     */
    function weierstrassEquation(x) {
        const { a, b } = CURVE;
        const x2 = Fp.sqr(x); // x * x
        const x3 = Fp.mul(x2, x); // x2 * x
        return Fp.add(Fp.add(x3, Fp.mul(x, a)), b); // x3 + a * x + b
    }
    // Validate whether the passed curve params are valid.
    // We check if curve equation works for generator point.
    // `assertValidity()` won't work: `isTorsionFree()` is not available at this point in bls12-381.
    // ProjectivePoint class has not been initialized yet.
    if (!Fp.eql(Fp.sqr(CURVE.Gy), weierstrassEquation(CURVE.Gx)))
        throw new Error('bad generator point: equation left != right');
    // Valid group elements reside in range 1..n-1
    function isWithinCurveOrder(num) {
        return typeof num === 'bigint' && _0n < num && num < CURVE.n;
    }
    function assertGE(num) {
        if (!isWithinCurveOrder(num))
            throw new Error('Expected valid bigint: 0 < bigint < curve.n');
    }
    // Validates if priv key is valid and converts it to bigint.
    // Supports options allowedPrivateKeyLengths and wrapPrivateKey.
    function normPrivateKeyToScalar(key) {
        const { allowedPrivateKeyLengths: lengths, nByteLength, wrapPrivateKey, n } = CURVE;
        if (lengths && typeof key !== 'bigint') {
            if (key instanceof Uint8Array)
                key = ut.bytesToHex(key);
            // Normalize to hex string, pad. E.g. P521 would norm 130-132 char hex to 132-char bytes
            if (typeof key !== 'string' || !lengths.includes(key.length))
                throw new Error('Invalid key');
            key = key.padStart(nByteLength * 2, '0');
        }
        let num;
        try {
            num =
                typeof key === 'bigint'
                    ? key
                    : ut.bytesToNumberBE((0, utils_js_1.ensureBytes)('private key', key, nByteLength));
        }
        catch (error) {
            throw new Error(`private key must be ${nByteLength} bytes, hex or bigint, not ${typeof key}`);
        }
        if (wrapPrivateKey)
            num = mod.mod(num, n); // disabled by default, enabled for BLS
        assertGE(num); // num in range [1..N-1]
        return num;
    }
    const pointPrecomputes = new Map();
    function assertPrjPoint(other) {
        if (!(other instanceof Point))
            throw new Error('ProjectivePoint expected');
    }
    /**
     * Projective Point works in 3d / projective (homogeneous) coordinates: (x, y, z) ∋ (x=x/z, y=y/z)
     * Default Point works in 2d / affine coordinates: (x, y)
     * We're doing calculations in projective, because its operations don't require costly inversion.
     */
    class Point {
        constructor(px, py, pz) {
            this.px = px;
            this.py = py;
            this.pz = pz;
            if (px == null || !Fp.isValid(px))
                throw new Error('x required');
            if (py == null || !Fp.isValid(py))
                throw new Error('y required');
            if (pz == null || !Fp.isValid(pz))
                throw new Error('z required');
        }
        // Does not validate if the point is on-curve.
        // Use fromHex instead, or call assertValidity() later.
        static fromAffine(p) {
            const { x, y } = p || {};
            if (!p || !Fp.isValid(x) || !Fp.isValid(y))
                throw new Error('invalid affine point');
            if (p instanceof Point)
                throw new Error('projective point not allowed');
            const is0 = (i) => Fp.eql(i, Fp.ZERO);
            // fromAffine(x:0, y:0) would produce (x:0, y:0, z:1), but we need (x:0, y:1, z:0)
            if (is0(x) && is0(y))
                return Point.ZERO;
            return new Point(x, y, Fp.ONE);
        }
        get x() {
            return this.toAffine().x;
        }
        get y() {
            return this.toAffine().y;
        }
        /**
         * Takes a bunch of Projective Points but executes only one
         * inversion on all of them. Inversion is very slow operation,
         * so this improves performance massively.
         * Optimization: converts a list of projective points to a list of identical points with Z=1.
         */
        static normalizeZ(points) {
            const toInv = Fp.invertBatch(points.map((p) => p.pz));
            return points.map((p, i) => p.toAffine(toInv[i])).map(Point.fromAffine);
        }
        /**
         * Converts hash string or Uint8Array to Point.
         * @param hex short/long ECDSA hex
         */
        static fromHex(hex) {
            const P = Point.fromAffine(fromBytes((0, utils_js_1.ensureBytes)('pointHex', hex)));
            P.assertValidity();
            return P;
        }
        // Multiplies generator point by privateKey.
        static fromPrivateKey(privateKey) {
            return Point.BASE.multiply(normPrivateKeyToScalar(privateKey));
        }
        // "Private method", don't use it directly
        _setWindowSize(windowSize) {
            this._WINDOW_SIZE = windowSize;
            pointPrecomputes.delete(this);
        }
        // A point on curve is valid if it conforms to equation.
        assertValidity() {
            if (this.is0()) {
                // (0, 1, 0) aka ZERO is invalid in most contexts.
                // In BLS, ZERO can be serialized, so we allow it.
                // (0, 0, 0) is wrong representation of ZERO and is always invalid.
                if (CURVE.allowInfinityPoint && !Fp.is0(this.py))
                    return;
                throw new Error('bad point: ZERO');
            }
            // Some 3rd-party test vectors require different wording between here & `fromCompressedHex`
            const { x, y } = this.toAffine();
            // Check if x, y are valid field elements
            if (!Fp.isValid(x) || !Fp.isValid(y))
                throw new Error('bad point: x or y not FE');
            const left = Fp.sqr(y); // y²
            const right = weierstrassEquation(x); // x³ + ax + b
            if (!Fp.eql(left, right))
                throw new Error('bad point: equation left != right');
            if (!this.isTorsionFree())
                throw new Error('bad point: not in prime-order subgroup');
        }
        hasEvenY() {
            const { y } = this.toAffine();
            if (Fp.isOdd)
                return !Fp.isOdd(y);
            throw new Error("Field doesn't support isOdd");
        }
        /**
         * Compare one point to another.
         */
        equals(other) {
            assertPrjPoint(other);
            const { px: X1, py: Y1, pz: Z1 } = this;
            const { px: X2, py: Y2, pz: Z2 } = other;
            const U1 = Fp.eql(Fp.mul(X1, Z2), Fp.mul(X2, Z1));
            const U2 = Fp.eql(Fp.mul(Y1, Z2), Fp.mul(Y2, Z1));
            return U1 && U2;
        }
        /**
         * Flips point to one corresponding to (x, -y) in Affine coordinates.
         */
        negate() {
            return new Point(this.px, Fp.neg(this.py), this.pz);
        }
        // Renes-Costello-Batina exception-free doubling formula.
        // There is 30% faster Jacobian formula, but it is not complete.
        // https://eprint.iacr.org/2015/1060, algorithm 3
        // Cost: 8M + 3S + 3*a + 2*b3 + 15add.
        double() {
            const { a, b } = CURVE;
            const b3 = Fp.mul(b, _3n);
            const { px: X1, py: Y1, pz: Z1 } = this;
            let X3 = Fp.ZERO, Y3 = Fp.ZERO, Z3 = Fp.ZERO; // prettier-ignore
            let t0 = Fp.mul(X1, X1); // step 1
            let t1 = Fp.mul(Y1, Y1);
            let t2 = Fp.mul(Z1, Z1);
            let t3 = Fp.mul(X1, Y1);
            t3 = Fp.add(t3, t3); // step 5
            Z3 = Fp.mul(X1, Z1);
            Z3 = Fp.add(Z3, Z3);
            X3 = Fp.mul(a, Z3);
            Y3 = Fp.mul(b3, t2);
            Y3 = Fp.add(X3, Y3); // step 10
            X3 = Fp.sub(t1, Y3);
            Y3 = Fp.add(t1, Y3);
            Y3 = Fp.mul(X3, Y3);
            X3 = Fp.mul(t3, X3);
            Z3 = Fp.mul(b3, Z3); // step 15
            t2 = Fp.mul(a, t2);
            t3 = Fp.sub(t0, t2);
            t3 = Fp.mul(a, t3);
            t3 = Fp.add(t3, Z3);
            Z3 = Fp.add(t0, t0); // step 20
            t0 = Fp.add(Z3, t0);
            t0 = Fp.add(t0, t2);
            t0 = Fp.mul(t0, t3);
            Y3 = Fp.add(Y3, t0);
            t2 = Fp.mul(Y1, Z1); // step 25
            t2 = Fp.add(t2, t2);
            t0 = Fp.mul(t2, t3);
            X3 = Fp.sub(X3, t0);
            Z3 = Fp.mul(t2, t1);
            Z3 = Fp.add(Z3, Z3); // step 30
            Z3 = Fp.add(Z3, Z3);
            return new Point(X3, Y3, Z3);
        }
        // Renes-Costello-Batina exception-free addition formula.
        // There is 30% faster Jacobian formula, but it is not complete.
        // https://eprint.iacr.org/2015/1060, algorithm 1
        // Cost: 12M + 0S + 3*a + 3*b3 + 23add.
        add(other) {
            assertPrjPoint(other);
            const { px: X1, py: Y1, pz: Z1 } = this;
            const { px: X2, py: Y2, pz: Z2 } = other;
            let X3 = Fp.ZERO, Y3 = Fp.ZERO, Z3 = Fp.ZERO; // prettier-ignore
            const a = CURVE.a;
            const b3 = Fp.mul(CURVE.b, _3n);
            let t0 = Fp.mul(X1, X2); // step 1
            let t1 = Fp.mul(Y1, Y2);
            let t2 = Fp.mul(Z1, Z2);
            let t3 = Fp.add(X1, Y1);
            let t4 = Fp.add(X2, Y2); // step 5
            t3 = Fp.mul(t3, t4);
            t4 = Fp.add(t0, t1);
            t3 = Fp.sub(t3, t4);
            t4 = Fp.add(X1, Z1);
            let t5 = Fp.add(X2, Z2); // step 10
            t4 = Fp.mul(t4, t5);
            t5 = Fp.add(t0, t2);
            t4 = Fp.sub(t4, t5);
            t5 = Fp.add(Y1, Z1);
            X3 = Fp.add(Y2, Z2); // step 15
            t5 = Fp.mul(t5, X3);
            X3 = Fp.add(t1, t2);
            t5 = Fp.sub(t5, X3);
            Z3 = Fp.mul(a, t4);
            X3 = Fp.mul(b3, t2); // step 20
            Z3 = Fp.add(X3, Z3);
            X3 = Fp.sub(t1, Z3);
            Z3 = Fp.add(t1, Z3);
            Y3 = Fp.mul(X3, Z3);
            t1 = Fp.add(t0, t0); // step 25
            t1 = Fp.add(t1, t0);
            t2 = Fp.mul(a, t2);
            t4 = Fp.mul(b3, t4);
            t1 = Fp.add(t1, t2);
            t2 = Fp.sub(t0, t2); // step 30
            t2 = Fp.mul(a, t2);
            t4 = Fp.add(t4, t2);
            t0 = Fp.mul(t1, t4);
            Y3 = Fp.add(Y3, t0);
            t0 = Fp.mul(t5, t4); // step 35
            X3 = Fp.mul(t3, X3);
            X3 = Fp.sub(X3, t0);
            t0 = Fp.mul(t3, t1);
            Z3 = Fp.mul(t5, Z3);
            Z3 = Fp.add(Z3, t0); // step 40
            return new Point(X3, Y3, Z3);
        }
        subtract(other) {
            return this.add(other.negate());
        }
        is0() {
            return this.equals(Point.ZERO);
        }
        wNAF(n) {
            return wnaf.wNAFCached(this, pointPrecomputes, n, (comp) => {
                const toInv = Fp.invertBatch(comp.map((p) => p.pz));
                return comp.map((p, i) => p.toAffine(toInv[i])).map(Point.fromAffine);
            });
        }
        /**
         * Non-constant-time multiplication. Uses double-and-add algorithm.
         * It's faster, but should only be used when you don't care about
         * an exposed private key e.g. sig verification, which works over *public* keys.
         */
        multiplyUnsafe(n) {
            const I = Point.ZERO;
            if (n === _0n)
                return I;
            assertGE(n); // Will throw on 0
            if (n === _1n)
                return this;
            const { endo } = CURVE;
            if (!endo)
                return wnaf.unsafeLadder(this, n);
            // Apply endomorphism
            let { k1neg, k1, k2neg, k2 } = endo.splitScalar(n);
            let k1p = I;
            let k2p = I;
            let d = this;
            while (k1 > _0n || k2 > _0n) {
                if (k1 & _1n)
                    k1p = k1p.add(d);
                if (k2 & _1n)
                    k2p = k2p.add(d);
                d = d.double();
                k1 >>= _1n;
                k2 >>= _1n;
            }
            if (k1neg)
                k1p = k1p.negate();
            if (k2neg)
                k2p = k2p.negate();
            k2p = new Point(Fp.mul(k2p.px, endo.beta), k2p.py, k2p.pz);
            return k1p.add(k2p);
        }
        /**
         * Constant time multiplication.
         * Uses wNAF method. Windowed method may be 10% faster,
         * but takes 2x longer to generate and consumes 2x memory.
         * Uses precomputes when available.
         * Uses endomorphism for Koblitz curves.
         * @param scalar by which the point would be multiplied
         * @returns New point
         */
        multiply(scalar) {
            assertGE(scalar);
            let n = scalar;
            let point, fake; // Fake point is used to const-time mult
            const { endo } = CURVE;
            if (endo) {
                const { k1neg, k1, k2neg, k2 } = endo.splitScalar(n);
                let { p: k1p, f: f1p } = this.wNAF(k1);
                let { p: k2p, f: f2p } = this.wNAF(k2);
                k1p = wnaf.constTimeNegate(k1neg, k1p);
                k2p = wnaf.constTimeNegate(k2neg, k2p);
                k2p = new Point(Fp.mul(k2p.px, endo.beta), k2p.py, k2p.pz);
                point = k1p.add(k2p);
                fake = f1p.add(f2p);
            }
            else {
                const { p, f } = this.wNAF(n);
                point = p;
                fake = f;
            }
            // Normalize `z` for both points, but return only real one
            return Point.normalizeZ([point, fake])[0];
        }
        /**
         * Efficiently calculate `aP + bQ`. Unsafe, can expose private key, if used incorrectly.
         * Not using Strauss-Shamir trick: precomputation tables are faster.
         * The trick could be useful if both P and Q are not G (not in our case).
         * @returns non-zero affine point
         */
        multiplyAndAddUnsafe(Q, a, b) {
            const G = Point.BASE; // No Strauss-Shamir trick: we have 10% faster G precomputes
            const mul = (P, a // Select faster multiply() method
            ) => (a === _0n || a === _1n || !P.equals(G) ? P.multiplyUnsafe(a) : P.multiply(a));
            const sum = mul(this, a).add(mul(Q, b));
            return sum.is0() ? undefined : sum;
        }
        // Converts Projective point to affine (x, y) coordinates.
        // Can accept precomputed Z^-1 - for example, from invertBatch.
        // (x, y, z) ∋ (x=x/z, y=y/z)
        toAffine(iz) {
            const { px: x, py: y, pz: z } = this;
            const is0 = this.is0();
            // If invZ was 0, we return zero point. However we still want to execute
            // all operations, so we replace invZ with a random number, 1.
            if (iz == null)
                iz = is0 ? Fp.ONE : Fp.inv(z);
            const ax = Fp.mul(x, iz);
            const ay = Fp.mul(y, iz);
            const zz = Fp.mul(z, iz);
            if (is0)
                return { x: Fp.ZERO, y: Fp.ZERO };
            if (!Fp.eql(zz, Fp.ONE))
                throw new Error('invZ was invalid');
            return { x: ax, y: ay };
        }
        isTorsionFree() {
            const { h: cofactor, isTorsionFree } = CURVE;
            if (cofactor === _1n)
                return true; // No subgroups, always torsion-free
            if (isTorsionFree)
                return isTorsionFree(Point, this);
            throw new Error('isTorsionFree() has not been declared for the elliptic curve');
        }
        clearCofactor() {
            const { h: cofactor, clearCofactor } = CURVE;
            if (cofactor === _1n)
                return this; // Fast-path
            if (clearCofactor)
                return clearCofactor(Point, this);
            return this.multiplyUnsafe(CURVE.h);
        }
        toRawBytes(isCompressed = true) {
            this.assertValidity();
            return toBytes(Point, this, isCompressed);
        }
        toHex(isCompressed = true) {
            return ut.bytesToHex(this.toRawBytes(isCompressed));
        }
    }
    Point.BASE = new Point(CURVE.Gx, CURVE.Gy, Fp.ONE);
    Point.ZERO = new Point(Fp.ZERO, Fp.ONE, Fp.ZERO);
    const _bits = CURVE.nBitLength;
    const wnaf = (0, curve_js_1.wNAF)(Point, CURVE.endo ? Math.ceil(_bits / 2) : _bits);
    // Validate if generator point is on curve
    return {
        CURVE,
        ProjectivePoint: Point,
        normPrivateKeyToScalar,
        weierstrassEquation,
        isWithinCurveOrder,
    };
}
exports.weierstrassPoints = weierstrassPoints;
function validateOpts(curve) {
    const opts = (0, curve_js_1.validateBasic)(curve);
    ut.validateObject(opts, {
        hash: 'hash',
        hmac: 'function',
        randomBytes: 'function',
    }, {
        bits2int: 'function',
        bits2int_modN: 'function',
        lowS: 'boolean',
    });
    return Object.freeze({ lowS: true, ...opts });
}
function weierstrass(curveDef) {
    const CURVE = validateOpts(curveDef);
    const { Fp, n: CURVE_ORDER } = CURVE;
    const compressedLen = Fp.BYTES + 1; // e.g. 33 for 32
    const uncompressedLen = 2 * Fp.BYTES + 1; // e.g. 65 for 32
    function isValidFieldElement(num) {
        return _0n < num && num < Fp.ORDER; // 0 is banned since it's not invertible FE
    }
    function modN(a) {
        return mod.mod(a, CURVE_ORDER);
    }
    function invN(a) {
        return mod.invert(a, CURVE_ORDER);
    }
    const { ProjectivePoint: Point, normPrivateKeyToScalar, weierstrassEquation, isWithinCurveOrder, } = weierstrassPoints({
        ...CURVE,
        toBytes(_c, point, isCompressed) {
            const a = point.toAffine();
            const x = Fp.toBytes(a.x);
            const cat = ut.concatBytes;
            if (isCompressed) {
                return cat(Uint8Array.from([point.hasEvenY() ? 0x02 : 0x03]), x);
            }
            else {
                return cat(Uint8Array.from([0x04]), x, Fp.toBytes(a.y));
            }
        },
        fromBytes(bytes) {
            const len = bytes.length;
            const head = bytes[0];
            const tail = bytes.subarray(1);
            // this.assertValidity() is done inside of fromHex
            if (len === compressedLen && (head === 0x02 || head === 0x03)) {
                const x = ut.bytesToNumberBE(tail);
                if (!isValidFieldElement(x))
                    throw new Error('Point is not on curve');
                const y2 = weierstrassEquation(x); // y² = x³ + ax + b
                let y = Fp.sqrt(y2); // y = y² ^ (p+1)/4
                const isYOdd = (y & _1n) === _1n;
                // ECDSA
                const isHeadOdd = (head & 1) === 1;
                if (isHeadOdd !== isYOdd)
                    y = Fp.neg(y);
                return { x, y };
            }
            else if (len === uncompressedLen && head === 0x04) {
                const x = Fp.fromBytes(tail.subarray(0, Fp.BYTES));
                const y = Fp.fromBytes(tail.subarray(Fp.BYTES, 2 * Fp.BYTES));
                return { x, y };
            }
            else {
                throw new Error(`Point of length ${len} was invalid. Expected ${compressedLen} compressed bytes or ${uncompressedLen} uncompressed bytes`);
            }
        },
    });
    const numToNByteStr = (num) => ut.bytesToHex(ut.numberToBytesBE(num, CURVE.nByteLength));
    function isBiggerThanHalfOrder(number) {
        const HALF = CURVE_ORDER >> _1n;
        return number > HALF;
    }
    function normalizeS(s) {
        return isBiggerThanHalfOrder(s) ? modN(-s) : s;
    }
    // slice bytes num
    const slcNum = (b, from, to) => ut.bytesToNumberBE(b.slice(from, to));
    /**
     * ECDSA signature with its (r, s) properties. Supports DER & compact representations.
     */
    class Signature {
        constructor(r, s, recovery) {
            this.r = r;
            this.s = s;
            this.recovery = recovery;
            this.assertValidity();
        }
        // pair (bytes of r, bytes of s)
        static fromCompact(hex) {
            const l = CURVE.nByteLength;
            hex = (0, utils_js_1.ensureBytes)('compactSignature', hex, l * 2);
            return new Signature(slcNum(hex, 0, l), slcNum(hex, l, 2 * l));
        }
        // DER encoded ECDSA signature
        // https://bitcoin.stackexchange.com/questions/57644/what-are-the-parts-of-a-bitcoin-transaction-input-script
        static fromDER(hex) {
            const { r, s } = exports.DER.toSig((0, utils_js_1.ensureBytes)('DER', hex));
            return new Signature(r, s);
        }
        assertValidity() {
            // can use assertGE here
            if (!isWithinCurveOrder(this.r))
                throw new Error('r must be 0 < r < CURVE.n');
            if (!isWithinCurveOrder(this.s))
                throw new Error('s must be 0 < s < CURVE.n');
        }
        addRecoveryBit(recovery) {
            return new Signature(this.r, this.s, recovery);
        }
        recoverPublicKey(msgHash) {
            const { r, s, recovery: rec } = this;
            const h = bits2int_modN((0, utils_js_1.ensureBytes)('msgHash', msgHash)); // Truncate hash
            if (rec == null || ![0, 1, 2, 3].includes(rec))
                throw new Error('recovery id invalid');
            const radj = rec === 2 || rec === 3 ? r + CURVE.n : r;
            if (radj >= Fp.ORDER)
                throw new Error('recovery id 2 or 3 invalid');
            const prefix = (rec & 1) === 0 ? '02' : '03';
            const R = Point.fromHex(prefix + numToNByteStr(radj));
            const ir = invN(radj); // r^-1
            const u1 = modN(-h * ir); // -hr^-1
            const u2 = modN(s * ir); // sr^-1
            const Q = Point.BASE.multiplyAndAddUnsafe(R, u1, u2); // (sr^-1)R-(hr^-1)G = -(hr^-1)G + (sr^-1)
            if (!Q)
                throw new Error('point at infinify'); // unsafe is fine: no priv data leaked
            Q.assertValidity();
            return Q;
        }
        // Signatures should be low-s, to prevent malleability.
        hasHighS() {
            return isBiggerThanHalfOrder(this.s);
        }
        normalizeS() {
            return this.hasHighS() ? new Signature(this.r, modN(-this.s), this.recovery) : this;
        }
        // DER-encoded
        toDERRawBytes() {
            return ut.hexToBytes(this.toDERHex());
        }
        toDERHex() {
            return exports.DER.hexFromSig({ r: this.r, s: this.s });
        }
        // padded bytes of r, then padded bytes of s
        toCompactRawBytes() {
            return ut.hexToBytes(this.toCompactHex());
        }
        toCompactHex() {
            return numToNByteStr(this.r) + numToNByteStr(this.s);
        }
    }
    const utils = {
        isValidPrivateKey(privateKey) {
            try {
                normPrivateKeyToScalar(privateKey);
                return true;
            }
            catch (error) {
                return false;
            }
        },
        normPrivateKeyToScalar: normPrivateKeyToScalar,
        /**
         * Produces cryptographically secure private key from random of size
         * (groupLen + ceil(groupLen / 2)) with modulo bias being negligible.
         */
        randomPrivateKey: () => {
            const length = mod.getMinHashLength(CURVE.n);
            return mod.mapHashToField(CURVE.randomBytes(length), CURVE.n);
        },
        /**
         * Creates precompute table for an arbitrary EC point. Makes point "cached".
         * Allows to massively speed-up `point.multiply(scalar)`.
         * @returns cached point
         * @example
         * const fast = utils.precompute(8, ProjectivePoint.fromHex(someonesPubKey));
         * fast.multiply(privKey); // much faster ECDH now
         */
        precompute(windowSize = 8, point = Point.BASE) {
            point._setWindowSize(windowSize);
            point.multiply(BigInt(3)); // 3 is arbitrary, just need any number here
            return point;
        },
    };
    /**
     * Computes public key for a private key. Checks for validity of the private key.
     * @param privateKey private key
     * @param isCompressed whether to return compact (default), or full key
     * @returns Public key, full when isCompressed=false; short when isCompressed=true
     */
    function getPublicKey(privateKey, isCompressed = true) {
        return Point.fromPrivateKey(privateKey).toRawBytes(isCompressed);
    }
    /**
     * Quick and dirty check for item being public key. Does not validate hex, or being on-curve.
     */
    function isProbPub(item) {
        const arr = item instanceof Uint8Array;
        const str = typeof item === 'string';
        const len = (arr || str) && item.length;
        if (arr)
            return len === compressedLen || len === uncompressedLen;
        if (str)
            return len === 2 * compressedLen || len === 2 * uncompressedLen;
        if (item instanceof Point)
            return true;
        return false;
    }
    /**
     * ECDH (Elliptic Curve Diffie Hellman).
     * Computes shared public key from private key and public key.
     * Checks: 1) private key validity 2) shared key is on-curve.
     * Does NOT hash the result.
     * @param privateA private key
     * @param publicB different public key
     * @param isCompressed whether to return compact (default), or full key
     * @returns shared public key
     */
    function getSharedSecret(privateA, publicB, isCompressed = true) {
        if (isProbPub(privateA))
            throw new Error('first arg must be private key');
        if (!isProbPub(publicB))
            throw new Error('second arg must be public key');
        const b = Point.fromHex(publicB); // check for being on-curve
        return b.multiply(normPrivateKeyToScalar(privateA)).toRawBytes(isCompressed);
    }
    // RFC6979: ensure ECDSA msg is X bytes and < N. RFC suggests optional truncating via bits2octets.
    // FIPS 186-4 4.6 suggests the leftmost min(nBitLen, outLen) bits, which matches bits2int.
    // bits2int can produce res>N, we can do mod(res, N) since the bitLen is the same.
    // int2octets can't be used; pads small msgs with 0: unacceptatble for trunc as per RFC vectors
    const bits2int = CURVE.bits2int ||
        function (bytes) {
            // For curves with nBitLength % 8 !== 0: bits2octets(bits2octets(m)) !== bits2octets(m)
            // for some cases, since bytes.length * 8 is not actual bitLength.
            const num = ut.bytesToNumberBE(bytes); // check for == u8 done here
            const delta = bytes.length * 8 - CURVE.nBitLength; // truncate to nBitLength leftmost bits
            return delta > 0 ? num >> BigInt(delta) : num;
        };
    const bits2int_modN = CURVE.bits2int_modN ||
        function (bytes) {
            return modN(bits2int(bytes)); // can't use bytesToNumberBE here
        };
    // NOTE: pads output with zero as per spec
    const ORDER_MASK = ut.bitMask(CURVE.nBitLength);
    /**
     * Converts to bytes. Checks if num in `[0..ORDER_MASK-1]` e.g.: `[0..2^256-1]`.
     */
    function int2octets(num) {
        if (typeof num !== 'bigint')
            throw new Error('bigint expected');
        if (!(_0n <= num && num < ORDER_MASK))
            throw new Error(`bigint expected < 2^${CURVE.nBitLength}`);
        // works with order, can have different size than numToField!
        return ut.numberToBytesBE(num, CURVE.nByteLength);
    }
    // Steps A, D of RFC6979 3.2
    // Creates RFC6979 seed; converts msg/privKey to numbers.
    // Used only in sign, not in verify.
    // NOTE: we cannot assume here that msgHash has same amount of bytes as curve order, this will be wrong at least for P521.
    // Also it can be bigger for P224 + SHA256
    function prepSig(msgHash, privateKey, opts = defaultSigOpts) {
        if (['recovered', 'canonical'].some((k) => k in opts))
            throw new Error('sign() legacy options not supported');
        const { hash, randomBytes } = CURVE;
        let { lowS, prehash, extraEntropy: ent } = opts; // generates low-s sigs by default
        if (lowS == null)
            lowS = true; // RFC6979 3.2: we skip step A, because we already provide hash
        msgHash = (0, utils_js_1.ensureBytes)('msgHash', msgHash);
        if (prehash)
            msgHash = (0, utils_js_1.ensureBytes)('prehashed msgHash', hash(msgHash));
        // We can't later call bits2octets, since nested bits2int is broken for curves
        // with nBitLength % 8 !== 0. Because of that, we unwrap it here as int2octets call.
        // const bits2octets = (bits) => int2octets(bits2int_modN(bits))
        const h1int = bits2int_modN(msgHash);
        const d = normPrivateKeyToScalar(privateKey); // validate private key, convert to bigint
        const seedArgs = [int2octets(d), int2octets(h1int)];
        // extraEntropy. RFC6979 3.6: additional k' (optional).
        if (ent != null) {
            // K = HMAC_K(V || 0x00 || int2octets(x) || bits2octets(h1) || k')
            const e = ent === true ? randomBytes(Fp.BYTES) : ent; // generate random bytes OR pass as-is
            seedArgs.push((0, utils_js_1.ensureBytes)('extraEntropy', e)); // check for being bytes
        }
        const seed = ut.concatBytes(...seedArgs); // Step D of RFC6979 3.2
        const m = h1int; // NOTE: no need to call bits2int second time here, it is inside truncateHash!
        // Converts signature params into point w r/s, checks result for validity.
        function k2sig(kBytes) {
            // RFC 6979 Section 3.2, step 3: k = bits2int(T)
            const k = bits2int(kBytes); // Cannot use fields methods, since it is group element
            if (!isWithinCurveOrder(k))
                return; // Important: all mod() calls here must be done over N
            const ik = invN(k); // k^-1 mod n
            const q = Point.BASE.multiply(k).toAffine(); // q = Gk
            const r = modN(q.x); // r = q.x mod n
            if (r === _0n)
                return;
            // Can use scalar blinding b^-1(bm + bdr) where b ∈ [1,q−1] according to
            // https://tches.iacr.org/index.php/TCHES/article/view/7337/6509. We've decided against it:
            // a) dependency on CSPRNG b) 15% slowdown c) doesn't really help since bigints are not CT
            const s = modN(ik * modN(m + r * d)); // Not using blinding here
            if (s === _0n)
                return;
            let recovery = (q.x === r ? 0 : 2) | Number(q.y & _1n); // recovery bit (2 or 3, when q.x > n)
            let normS = s;
            if (lowS && isBiggerThanHalfOrder(s)) {
                normS = normalizeS(s); // if lowS was passed, ensure s is always
                recovery ^= 1; // // in the bottom half of N
            }
            return new Signature(r, normS, recovery); // use normS, not s
        }
        return { seed, k2sig };
    }
    const defaultSigOpts = { lowS: CURVE.lowS, prehash: false };
    const defaultVerOpts = { lowS: CURVE.lowS, prehash: false };
    /**
     * Signs message hash with a private key.
     * ```
     * sign(m, d, k) where
     *   (x, y) = G × k
     *   r = x mod n
     *   s = (m + dr)/k mod n
     * ```
     * @param msgHash NOT message. msg needs to be hashed to `msgHash`, or use `prehash`.
     * @param privKey private key
     * @param opts lowS for non-malleable sigs. extraEntropy for mixing randomness into k. prehash will hash first arg.
     * @returns signature with recovery param
     */
    function sign(msgHash, privKey, opts = defaultSigOpts) {
        const { seed, k2sig } = prepSig(msgHash, privKey, opts); // Steps A, D of RFC6979 3.2.
        const C = CURVE;
        const drbg = ut.createHmacDrbg(C.hash.outputLen, C.nByteLength, C.hmac);
        return drbg(seed, k2sig); // Steps B, C, D, E, F, G
    }
    // Enable precomputes. Slows down first publicKey computation by 20ms.
    Point.BASE._setWindowSize(8);
    // utils.precompute(8, ProjectivePoint.BASE)
    /**
     * Verifies a signature against message hash and public key.
     * Rejects lowS signatures by default: to override,
     * specify option `{lowS: false}`. Implements section 4.1.4 from https://www.secg.org/sec1-v2.pdf:
     *
     * ```
     * verify(r, s, h, P) where
     *   U1 = hs^-1 mod n
     *   U2 = rs^-1 mod n
     *   R = U1⋅G - U2⋅P
     *   mod(R.x, n) == r
     * ```
     */
    function verify(signature, msgHash, publicKey, opts = defaultVerOpts) {
        const sg = signature;
        msgHash = (0, utils_js_1.ensureBytes)('msgHash', msgHash);
        publicKey = (0, utils_js_1.ensureBytes)('publicKey', publicKey);
        if ('strict' in opts)
            throw new Error('options.strict was renamed to lowS');
        const { lowS, prehash } = opts;
        let _sig = undefined;
        let P;
        try {
            if (typeof sg === 'string' || sg instanceof Uint8Array) {
                // Signature can be represented in 2 ways: compact (2*nByteLength) & DER (variable-length).
                // Since DER can also be 2*nByteLength bytes, we check for it first.
                try {
                    _sig = Signature.fromDER(sg);
                }
                catch (derError) {
                    if (!(derError instanceof exports.DER.Err))
                        throw derError;
                    _sig = Signature.fromCompact(sg);
                }
            }
            else if (typeof sg === 'object' && typeof sg.r === 'bigint' && typeof sg.s === 'bigint') {
                const { r, s } = sg;
                _sig = new Signature(r, s);
            }
            else {
                throw new Error('PARSE');
            }
            P = Point.fromHex(publicKey);
        }
        catch (error) {
            if (error.message === 'PARSE')
                throw new Error(`signature must be Signature instance, Uint8Array or hex string`);
            return false;
        }
        if (lowS && _sig.hasHighS())
            return false;
        if (prehash)
            msgHash = CURVE.hash(msgHash);
        const { r, s } = _sig;
        const h = bits2int_modN(msgHash); // Cannot use fields methods, since it is group element
        const is = invN(s); // s^-1
        const u1 = modN(h * is); // u1 = hs^-1 mod n
        const u2 = modN(r * is); // u2 = rs^-1 mod n
        const R = Point.BASE.multiplyAndAddUnsafe(P, u1, u2)?.toAffine(); // R = u1⋅G + u2⋅P
        if (!R)
            return false;
        const v = modN(R.x);
        return v === r;
    }
    return {
        CURVE,
        getPublicKey,
        getSharedSecret,
        sign,
        verify,
        ProjectivePoint: Point,
        Signature,
        utils,
    };
}
exports.weierstrass = weierstrass;
/**
 * Implementation of the Shallue and van de Woestijne method for any weierstrass curve.
 * TODO: check if there is a way to merge this with uvRatio in Edwards; move to modular.
 * b = True and y = sqrt(u / v) if (u / v) is square in F, and
 * b = False and y = sqrt(Z * (u / v)) otherwise.
 * @param Fp
 * @param Z
 * @returns
 */
function SWUFpSqrtRatio(Fp, Z) {
    // Generic implementation
    const q = Fp.ORDER;
    let l = _0n;
    for (let o = q - _1n; o % _2n === _0n; o /= _2n)
        l += _1n;
    const c1 = l; // 1. c1, the largest integer such that 2^c1 divides q - 1.
    // We need 2n ** c1 and 2n ** (c1-1). We can't use **; but we can use <<.
    // 2n ** c1 == 2n << (c1-1)
    const _2n_pow_c1_1 = _2n << (c1 - _1n - _1n);
    const _2n_pow_c1 = _2n_pow_c1_1 * _2n;
    const c2 = (q - _1n) / _2n_pow_c1; // 2. c2 = (q - 1) / (2^c1)  # Integer arithmetic
    const c3 = (c2 - _1n) / _2n; // 3. c3 = (c2 - 1) / 2            # Integer arithmetic
    const c4 = _2n_pow_c1 - _1n; // 4. c4 = 2^c1 - 1                # Integer arithmetic
    const c5 = _2n_pow_c1_1; // 5. c5 = 2^(c1 - 1)                  # Integer arithmetic
    const c6 = Fp.pow(Z, c2); // 6. c6 = Z^c2
    const c7 = Fp.pow(Z, (c2 + _1n) / _2n); // 7. c7 = Z^((c2 + 1) / 2)
    let sqrtRatio = (u, v) => {
        let tv1 = c6; // 1. tv1 = c6
        let tv2 = Fp.pow(v, c4); // 2. tv2 = v^c4
        let tv3 = Fp.sqr(tv2); // 3. tv3 = tv2^2
        tv3 = Fp.mul(tv3, v); // 4. tv3 = tv3 * v
        let tv5 = Fp.mul(u, tv3); // 5. tv5 = u * tv3
        tv5 = Fp.pow(tv5, c3); // 6. tv5 = tv5^c3
        tv5 = Fp.mul(tv5, tv2); // 7. tv5 = tv5 * tv2
        tv2 = Fp.mul(tv5, v); // 8. tv2 = tv5 * v
        tv3 = Fp.mul(tv5, u); // 9. tv3 = tv5 * u
        let tv4 = Fp.mul(tv3, tv2); // 10. tv4 = tv3 * tv2
        tv5 = Fp.pow(tv4, c5); // 11. tv5 = tv4^c5
        let isQR = Fp.eql(tv5, Fp.ONE); // 12. isQR = tv5 == 1
        tv2 = Fp.mul(tv3, c7); // 13. tv2 = tv3 * c7
        tv5 = Fp.mul(tv4, tv1); // 14. tv5 = tv4 * tv1
        tv3 = Fp.cmov(tv2, tv3, isQR); // 15. tv3 = CMOV(tv2, tv3, isQR)
        tv4 = Fp.cmov(tv5, tv4, isQR); // 16. tv4 = CMOV(tv5, tv4, isQR)
        // 17. for i in (c1, c1 - 1, ..., 2):
        for (let i = c1; i > _1n; i--) {
            let tv5 = i - _2n; // 18.    tv5 = i - 2
            tv5 = _2n << (tv5 - _1n); // 19.    tv5 = 2^tv5
            let tvv5 = Fp.pow(tv4, tv5); // 20.    tv5 = tv4^tv5
            const e1 = Fp.eql(tvv5, Fp.ONE); // 21.    e1 = tv5 == 1
            tv2 = Fp.mul(tv3, tv1); // 22.    tv2 = tv3 * tv1
            tv1 = Fp.mul(tv1, tv1); // 23.    tv1 = tv1 * tv1
            tvv5 = Fp.mul(tv4, tv1); // 24.    tv5 = tv4 * tv1
            tv3 = Fp.cmov(tv2, tv3, e1); // 25.    tv3 = CMOV(tv2, tv3, e1)
            tv4 = Fp.cmov(tvv5, tv4, e1); // 26.    tv4 = CMOV(tv5, tv4, e1)
        }
        return { isValid: isQR, value: tv3 };
    };
    if (Fp.ORDER % _4n === _3n) {
        // sqrt_ratio_3mod4(u, v)
        const c1 = (Fp.ORDER - _3n) / _4n; // 1. c1 = (q - 3) / 4     # Integer arithmetic
        const c2 = Fp.sqrt(Fp.neg(Z)); // 2. c2 = sqrt(-Z)
        sqrtRatio = (u, v) => {
            let tv1 = Fp.sqr(v); // 1. tv1 = v^2
            const tv2 = Fp.mul(u, v); // 2. tv2 = u * v
            tv1 = Fp.mul(tv1, tv2); // 3. tv1 = tv1 * tv2
            let y1 = Fp.pow(tv1, c1); // 4. y1 = tv1^c1
            y1 = Fp.mul(y1, tv2); // 5. y1 = y1 * tv2
            const y2 = Fp.mul(y1, c2); // 6. y2 = y1 * c2
            const tv3 = Fp.mul(Fp.sqr(y1), v); // 7. tv3 = y1^2; 8. tv3 = tv3 * v
            const isQR = Fp.eql(tv3, u); // 9. isQR = tv3 == u
            let y = Fp.cmov(y2, y1, isQR); // 10. y = CMOV(y2, y1, isQR)
            return { isValid: isQR, value: y }; // 11. return (isQR, y) isQR ? y : y*c2
        };
    }
    // No curves uses that
    // if (Fp.ORDER % _8n === _5n) // sqrt_ratio_5mod8
    return sqrtRatio;
}
exports.SWUFpSqrtRatio = SWUFpSqrtRatio;
/**
 * Simplified Shallue-van de Woestijne-Ulas Method
 * https://www.rfc-editor.org/rfc/rfc9380#section-6.6.2
 */
function mapToCurveSimpleSWU(Fp, opts) {
    mod.validateField(Fp);
    if (!Fp.isValid(opts.A) || !Fp.isValid(opts.B) || !Fp.isValid(opts.Z))
        throw new Error('mapToCurveSimpleSWU: invalid opts');
    const sqrtRatio = SWUFpSqrtRatio(Fp, opts.Z);
    if (!Fp.isOdd)
        throw new Error('Fp.isOdd is not implemented!');
    // Input: u, an element of F.
    // Output: (x, y), a point on E.
    return (u) => {
        // prettier-ignore
        let tv1, tv2, tv3, tv4, tv5, tv6, x, y;
        tv1 = Fp.sqr(u); // 1.  tv1 = u^2
        tv1 = Fp.mul(tv1, opts.Z); // 2.  tv1 = Z * tv1
        tv2 = Fp.sqr(tv1); // 3.  tv2 = tv1^2
        tv2 = Fp.add(tv2, tv1); // 4.  tv2 = tv2 + tv1
        tv3 = Fp.add(tv2, Fp.ONE); // 5.  tv3 = tv2 + 1
        tv3 = Fp.mul(tv3, opts.B); // 6.  tv3 = B * tv3
        tv4 = Fp.cmov(opts.Z, Fp.neg(tv2), !Fp.eql(tv2, Fp.ZERO)); // 7.  tv4 = CMOV(Z, -tv2, tv2 != 0)
        tv4 = Fp.mul(tv4, opts.A); // 8.  tv4 = A * tv4
        tv2 = Fp.sqr(tv3); // 9.  tv2 = tv3^2
        tv6 = Fp.sqr(tv4); // 10. tv6 = tv4^2
        tv5 = Fp.mul(tv6, opts.A); // 11. tv5 = A * tv6
        tv2 = Fp.add(tv2, tv5); // 12. tv2 = tv2 + tv5
        tv2 = Fp.mul(tv2, tv3); // 13. tv2 = tv2 * tv3
        tv6 = Fp.mul(tv6, tv4); // 14. tv6 = tv6 * tv4
        tv5 = Fp.mul(tv6, opts.B); // 15. tv5 = B * tv6
        tv2 = Fp.add(tv2, tv5); // 16. tv2 = tv2 + tv5
        x = Fp.mul(tv1, tv3); // 17.   x = tv1 * tv3
        const { isValid, value } = sqrtRatio(tv2, tv6); // 18. (is_gx1_square, y1) = sqrt_ratio(tv2, tv6)
        y = Fp.mul(tv1, u); // 19.   y = tv1 * u  -> Z * u^3 * y1
        y = Fp.mul(y, value); // 20.   y = y * y1
        x = Fp.cmov(x, tv3, isValid); // 21.   x = CMOV(x, tv3, is_gx1_square)
        y = Fp.cmov(y, value, isValid); // 22.   y = CMOV(y, y1, is_gx1_square)
        const e1 = Fp.isOdd(u) === Fp.isOdd(y); // 23.  e1 = sgn0(u) == sgn0(y)
        y = Fp.cmov(Fp.neg(y), y, e1); // 24.   y = CMOV(-y, y, e1)
        x = Fp.div(x, tv4); // 25.   x = x / tv4
        return { x, y };
    };
}
exports.mapToCurveSimpleSWU = mapToCurveSimpleSWU;
}];
// ---- poker/node_modules/@noble/curves/abstract/curve.js
defs[11] = [{"./modular.js":8,"./utils.js":9}, function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateBasic = exports.wNAF = void 0;
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
const modular_js_1 = require("./modular.js");
const utils_js_1 = require("./utils.js");
const _0n = BigInt(0);
const _1n = BigInt(1);
function wNAF(c, bits) {
    const constTimeNegate = (condition, item) => {
        const neg = item.negate();
        return condition ? neg : item;
    };
    const opts = (W) => {
        const windows = Math.ceil(bits / W) + 1; // +1, because
        const windowSize = 2 ** (W - 1); // -1 because we skip zero
        return { windows, windowSize };
    };
    return {
        constTimeNegate,
        unsafeLadder(elm, n) {
            let p = c.ZERO;
            let d = elm;
            while (n > _0n) {
                if (n & _1n)
                    p = p.add(d);
                d = d.double();
                n >>= _1n;
            }
            return p;
        },
        /**
         * Creates a wNAF precomputation window. Used for caching.
         * Default window size is set by `utils.precompute()` and is equal to 8.
         * Number of precomputed points depends on the curve size:
         * 2^(𝑊−1) * (Math.ceil(𝑛 / 𝑊) + 1), where:
         * - 𝑊 is the window size
         * - 𝑛 is the bitlength of the curve order.
         * For a 256-bit curve and window size 8, the number of precomputed points is 128 * 33 = 4224.
         * @returns precomputed point tables flattened to a single array
         */
        precomputeWindow(elm, W) {
            const { windows, windowSize } = opts(W);
            const points = [];
            let p = elm;
            let base = p;
            for (let window = 0; window < windows; window++) {
                base = p;
                points.push(base);
                for (let i = 1; i < windowSize; i++) {
                    base = base.add(p);
                    points.push(base);
                }
                p = base.double();
            }
            return points;
        },
        /**
         * Implements ec multiplication using precomputed tables and w-ary non-adjacent form.
         * @param W window size
         * @param precomputes precomputed tables
         * @param n scalar (we don't check here, but should be less than curve order)
         * @returns real and fake (for const-time) points
         */
        wNAF(W, precomputes, n) {
            const { windows, windowSize } = opts(W);
            let p = c.ZERO;
            let f = c.BASE;
            const mask = BigInt(2 ** W - 1); // Create mask with W ones: 0b1111 for W=4 etc.
            const maxNumber = 2 ** W;
            const shiftBy = BigInt(W);
            for (let window = 0; window < windows; window++) {
                const offset = window * windowSize;
                let wbits = Number(n & mask);
                n >>= shiftBy;
                if (wbits > windowSize) {
                    wbits -= maxNumber;
                    n += _1n;
                }
                const offset1 = offset;
                const offset2 = offset + Math.abs(wbits) - 1; // -1 because we skip zero
                const cond1 = window % 2 !== 0;
                const cond2 = wbits < 0;
                if (wbits === 0) {
                    f = f.add(constTimeNegate(cond1, precomputes[offset1]));
                }
                else {
                    p = p.add(constTimeNegate(cond2, precomputes[offset2]));
                }
            }
            return { p, f };
        },
        wNAFCached(P, precomputesMap, n, transform) {
            const W = P._WINDOW_SIZE || 1;
            let comp = precomputesMap.get(P);
            if (!comp) {
                comp = this.precomputeWindow(P, W);
                if (W !== 1) {
                    precomputesMap.set(P, transform(comp));
                }
            }
            return this.wNAF(W, comp, n);
        },
    };
}
exports.wNAF = wNAF;
function validateBasic(curve) {
    (0, modular_js_1.validateField)(curve.Fp);
    (0, utils_js_1.validateObject)(curve, {
        n: 'bigint',
        h: 'bigint',
        Gx: 'field',
        Gy: 'field',
    }, {
        nBitLength: 'isSafeInteger',
        nByteLength: 'isSafeInteger',
    });
    return Object.freeze({
        ...(0, modular_js_1.nLength)(curve.n, curve.nBitLength),
        ...curve,
        ...{ p: curve.Fp.ORDER },
    });
}
exports.validateBasic = validateBasic;
}];
// ---- poker/node_modules/@noble/curves/abstract/hash-to-curve.js
defs[12] = [{"./modular.js":8,"./utils.js":9}, function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createHasher = exports.isogenyMap = exports.hash_to_field = exports.expand_message_xof = exports.expand_message_xmd = void 0;
const modular_js_1 = require("./modular.js");
const utils_js_1 = require("./utils.js");
function validateDST(dst) {
    if (dst instanceof Uint8Array)
        return dst;
    if (typeof dst === 'string')
        return (0, utils_js_1.utf8ToBytes)(dst);
    throw new Error('DST must be Uint8Array or string');
}
const os2ip = utils_js_1.bytesToNumberBE;
function i2osp(value, length) {
    if (value < 0 || value >= 1 << (8 * length)) {
        throw new Error(`bad I2OSP call: value=${value} length=${length}`);
    }
    const res = Array.from({ length }).fill(0);
    for (let i = length - 1; i >= 0; i--) {
        res[i] = value & 0xff;
        value >>>= 8;
    }
    return new Uint8Array(res);
}
function strxor(a, b) {
    const arr = new Uint8Array(a.length);
    for (let i = 0; i < a.length; i++) {
        arr[i] = a[i] ^ b[i];
    }
    return arr;
}
function isBytes(item) {
    if (!(item instanceof Uint8Array))
        throw new Error('Uint8Array expected');
}
function isNum(item) {
    if (!Number.isSafeInteger(item))
        throw new Error('number expected');
}
function expand_message_xmd(msg, DST, lenInBytes, H) {
    isBytes(msg);
    isBytes(DST);
    isNum(lenInBytes);
    if (DST.length > 255)
        DST = H((0, utils_js_1.concatBytes)((0, utils_js_1.utf8ToBytes)('H2C-OVERSIZE-DST-'), DST));
    const { outputLen: b_in_bytes, blockLen: r_in_bytes } = H;
    const ell = Math.ceil(lenInBytes / b_in_bytes);
    if (ell > 255)
        throw new Error('Invalid xmd length');
    const DST_prime = (0, utils_js_1.concatBytes)(DST, i2osp(DST.length, 1));
    const Z_pad = i2osp(0, r_in_bytes);
    const l_i_b_str = i2osp(lenInBytes, 2); // len_in_bytes_str
    const b = new Array(ell);
    const b_0 = H((0, utils_js_1.concatBytes)(Z_pad, msg, l_i_b_str, i2osp(0, 1), DST_prime));
    b[0] = H((0, utils_js_1.concatBytes)(b_0, i2osp(1, 1), DST_prime));
    for (let i = 1; i <= ell; i++) {
        const args = [strxor(b_0, b[i - 1]), i2osp(i + 1, 1), DST_prime];
        b[i] = H((0, utils_js_1.concatBytes)(...args));
    }
    const pseudo_random_bytes = (0, utils_js_1.concatBytes)(...b);
    return pseudo_random_bytes.slice(0, lenInBytes);
}
exports.expand_message_xmd = expand_message_xmd;
function expand_message_xof(msg, DST, lenInBytes, k, H) {
    isBytes(msg);
    isBytes(DST);
    isNum(lenInBytes);
    if (DST.length > 255) {
        const dkLen = Math.ceil((2 * k) / 8);
        DST = H.create({ dkLen }).update((0, utils_js_1.utf8ToBytes)('H2C-OVERSIZE-DST-')).update(DST).digest();
    }
    if (lenInBytes > 65535 || DST.length > 255)
        throw new Error('expand_message_xof: invalid lenInBytes');
    return (H.create({ dkLen: lenInBytes })
        .update(msg)
        .update(i2osp(lenInBytes, 2))
        .update(DST)
        .update(i2osp(DST.length, 1))
        .digest());
}
exports.expand_message_xof = expand_message_xof;
/**
 * Hashes arbitrary-length byte strings to a list of one or more elements of a finite field F
 * https://www.rfc-editor.org/rfc/rfc9380#section-5.2
 * @param msg a byte string containing the message to hash
 * @param count the number of elements of F to output
 * @param options `{DST: string, p: bigint, m: number, k: number, expand: 'xmd' | 'xof', hash: H}`, see above
 * @returns [u_0, ..., u_(count - 1)], a list of field elements.
 */
function hash_to_field(msg, count, options) {
    (0, utils_js_1.validateObject)(options, {
        DST: 'stringOrUint8Array',
        p: 'bigint',
        m: 'isSafeInteger',
        k: 'isSafeInteger',
        hash: 'hash',
    });
    const { p, k, m, hash, expand, DST: _DST } = options;
    isBytes(msg);
    isNum(count);
    const DST = validateDST(_DST);
    const log2p = p.toString(2).length;
    const L = Math.ceil((log2p + k) / 8); // section 5.1 of ietf draft link above
    const len_in_bytes = count * m * L;
    let prb; // pseudo_random_bytes
    if (expand === 'xmd') {
        prb = expand_message_xmd(msg, DST, len_in_bytes, hash);
    }
    else if (expand === 'xof') {
        prb = expand_message_xof(msg, DST, len_in_bytes, k, hash);
    }
    else if (expand === '_internal_pass') {
        prb = msg;
    }
    else {
        throw new Error('expand must be "xmd" or "xof"');
    }
    const u = new Array(count);
    for (let i = 0; i < count; i++) {
        const e = new Array(m);
        for (let j = 0; j < m; j++) {
            const elm_offset = L * (j + i * m);
            const tv = prb.subarray(elm_offset, elm_offset + L);
            e[j] = (0, modular_js_1.mod)(os2ip(tv), p);
        }
        u[i] = e;
    }
    return u;
}
exports.hash_to_field = hash_to_field;
function isogenyMap(field, map) {
    const COEFF = map.map((i) => Array.from(i).reverse());
    return (x, y) => {
        const [xNum, xDen, yNum, yDen] = COEFF.map((val) => val.reduce((acc, i) => field.add(field.mul(acc, x), i)));
        x = field.div(xNum, xDen); // xNum / xDen
        y = field.mul(y, field.div(yNum, yDen)); // y * (yNum / yDev)
        return { x, y };
    };
}
exports.isogenyMap = isogenyMap;
function createHasher(Point, mapToCurve, def) {
    if (typeof mapToCurve !== 'function')
        throw new Error('mapToCurve() must be defined');
    return {
        hashToCurve(msg, options) {
            const u = hash_to_field(msg, 2, { ...def, DST: def.DST, ...options });
            const u0 = Point.fromAffine(mapToCurve(u[0]));
            const u1 = Point.fromAffine(mapToCurve(u[1]));
            const P = u0.add(u1).clearCofactor();
            P.assertValidity();
            return P;
        },
        encodeToCurve(msg, options) {
            const u = hash_to_field(msg, 1, { ...def, DST: def.encodeDST, ...options });
            const P = Point.fromAffine(mapToCurve(u[0])).clearCofactor();
            P.assertValidity();
            return P;
        },
    };
}
exports.createHasher = createHasher;
}];
// ---- poker/node_modules/@noble/curves/_shortw_utils.js
defs[13] = [{"@noble/hashes/hmac":14,"@noble/hashes/utils":6,"./abstract/weierstrass.js":10}, function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createCurve = exports.getHash = void 0;
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
const hmac_1 = require("@noble/hashes/hmac");
const utils_1 = require("@noble/hashes/utils");
const weierstrass_js_1 = require("./abstract/weierstrass.js");
function getHash(hash) {
    return {
        hash,
        hmac: (key, ...msgs) => (0, hmac_1.hmac)(hash, key, (0, utils_1.concatBytes)(...msgs)),
        randomBytes: utils_1.randomBytes,
    };
}
exports.getHash = getHash;
function createCurve(curveDef, defHash) {
    const create = (hash) => (0, weierstrass_js_1.weierstrass)({ ...curveDef, ...getHash(hash) });
    return Object.freeze({ ...create(defHash), create });
}
exports.createCurve = createCurve;
}];
// ---- poker/node_modules/@noble/hashes/hmac.js
defs[14] = [{"./_assert.js":5,"./utils.js":6}, function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hmac = exports.HMAC = void 0;
const _assert_js_1 = require("./_assert.js");
const utils_js_1 = require("./utils.js");
class HMAC extends utils_js_1.Hash {
    constructor(hash, _key) {
        super();
        this.finished = false;
        this.destroyed = false;
        (0, _assert_js_1.hash)(hash);
        const key = (0, utils_js_1.toBytes)(_key);
        this.iHash = hash.create();
        if (typeof this.iHash.update !== 'function')
            throw new Error('Expected instance of class which extends utils.Hash');
        this.blockLen = this.iHash.blockLen;
        this.outputLen = this.iHash.outputLen;
        const blockLen = this.blockLen;
        const pad = new Uint8Array(blockLen);
        pad.set(key.length > blockLen ? hash.create().update(key).digest() : key);
        for (let i = 0; i < pad.length; i++)
            pad[i] ^= 0x36;
        this.iHash.update(pad);
        this.oHash = hash.create();
        for (let i = 0; i < pad.length; i++)
            pad[i] ^= 0x36 ^ 0x5c;
        this.oHash.update(pad);
        pad.fill(0);
    }
    update(buf) {
        (0, _assert_js_1.exists)(this);
        this.iHash.update(buf);
        return this;
    }
    digestInto(out) {
        (0, _assert_js_1.exists)(this);
        (0, _assert_js_1.bytes)(out, this.outputLen);
        this.finished = true;
        this.iHash.digestInto(out);
        this.oHash.update(out);
        this.oHash.digestInto(out);
        this.destroy();
    }
    digest() {
        const out = new Uint8Array(this.oHash.outputLen);
        this.digestInto(out);
        return out;
    }
    _cloneInto(to) {
        to || (to = Object.create(Object.getPrototypeOf(this), {}));
        const { oHash, iHash, finished, destroyed, blockLen, outputLen } = this;
        to = to;
        to.finished = finished;
        to.destroyed = destroyed;
        to.blockLen = blockLen;
        to.outputLen = outputLen;
        to.oHash = oHash._cloneInto(to.oHash);
        to.iHash = iHash._cloneInto(to.iHash);
        return to;
    }
    destroy() {
        this.destroyed = true;
        this.oHash.destroy();
        this.iHash.destroy();
    }
}
exports.HMAC = HMAC;
/**
 * HMAC: RFC2104 message authentication code.
 * @param hash - function that would be used e.g. sha256
 * @param key - message key
 * @param message - message data
 */
const hmac = (hash, key, message) => new HMAC(hash, key).update(message).digest();
exports.hmac = hmac;
exports.hmac.create = (hash, key) => new HMAC(hash, key);
}];
// ---- poker/lib/keccak.js
defs[15] = [{}, function (module, exports, require) {
'use strict';

const MASK = (1n << 64n) - 1n;
const RC = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n, 0x000000000000808bn,
  0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n, 0x000000000000008an, 0x0000000000000088n,
  0x0000000080008009n, 0x000000008000000an, 0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n,
  0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];
const ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14];
const rol = (x, n) => (n === 0 ? x : ((x << BigInt(n)) | (x >> BigInt(64 - n))) & MASK);

function permute(a) {
  for (let round = 0; round < 24; round++) {
    const c = [0n, 0n, 0n, 0n, 0n];
    for (let x = 0; x < 5; x++) c[x] = a[x] ^ a[x + 5] ^ a[x + 10] ^ a[x + 15] ^ a[x + 20];
    for (let x = 0; x < 5; x++) {
      const d = c[(x + 4) % 5] ^ rol(c[(x + 1) % 5], 1);
      for (let y = 0; y < 25; y += 5) a[x + y] ^= d;
    }
    const b = new Array(25);
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) b[y + 5 * ((2 * x + 3 * y) % 5)] = rol(a[x + 5 * y], ROT[x + 5 * y]);
    }
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 25; y += 5) a[x + y] = b[x + y] ^ (~b[((x + 1) % 5) + y] & MASK & b[((x + 2) % 5) + y]);
    }
    a[0] ^= RC[round];
  }
}

/** bytes (Uint8Array or a 0x hex string) -> the 32-byte hash as a Uint8Array. */
function keccak256Bytes(input) {
  const data = typeof input === 'string' ? fromHex(input) : input;
  const rate = 136;
  const padded = new Uint8Array(Math.ceil((data.length + 1) / rate) * rate);
  padded.set(data);
  padded[data.length] ^= 0x01;
  padded[padded.length - 1] ^= 0x80;
  const a = new Array(25).fill(0n);
  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < rate / 8; i++) {
      let w = 0n;
      for (let k = 7; k >= 0; k--) w = (w << 8n) | BigInt(padded[off + 8 * i + k]);
      a[i] ^= w;
    }
    permute(a);
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 4; i++) {
    let w = a[i];
    for (let k = 0; k < 8; k++) { out[8 * i + k] = Number(w & 0xffn); w >>= 8n; }
  }
  return out;
}

function fromHex(h) {
  const s = h.startsWith('0x') ? h.slice(2) : h;
  if (s.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(s)) throw new Error('not hex');
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(2 * i, 2), 16);
  return out;
}

function toHex(bytes) {
  let s = '0x';
  for (const b of bytes) s += b.toString(16).padStart(2, '0');
  return s;
}

/** bytes -> the hash as a 0x hex string. */
function keccak256(input) {
  return toHex(keccak256Bytes(input));
}

/** A number as a 32-byte big-endian word. */
function word(n) {
  let v = BigInt(n);
  if (v < 0n || v >= 1n << 256n) throw new Error('out of range');
  const b = new Uint8Array(32);
  for (let k = 31; k >= 0; k--) { b[k] = Number(v & 0xffn); v >>= 8n; }
  return b;
}

function bytes32(x) {
  const b = typeof x === 'string' ? fromHex(x) : x;
  if (b.length !== 32) throw new Error('must be 32 bytes');
  return b;
}

function concat(parts) {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

module.exports = { keccak256, keccak256Bytes, fromHex, toHex, word, bytes32, concat };

}];
// ---- poker/client/eip712.js
defs[16] = [{"../lib/keccak":15}, function (module, exports, require) {
'use strict';

const { keccak256, keccak256Bytes, fromHex, word, bytes32, concat } = require('../lib/keccak');

const utf8 = (s) => new TextEncoder().encode(s);
const typeHash = (s) => keccak256Bytes(utf8(s));
const addr = (a) => {
  const b = fromHex(a);
  if (b.length !== 20) throw new Error('an address is 20 bytes');
  return concat([new Uint8Array(12), b]);
};

const TYPES = {
  EIP712Domain: 'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)',
  SitBet: 'SitBet(address player,uint256 table,uint8 seat,uint256 amount,bytes32 seedCommit,uint64 nonce,uint64 deadline)',
  TopUp: 'TopUp(address player,uint256 table,uint256 amount,uint64 nonce,uint64 deadline)',
  SetSession: 'SetSession(address player,address key,uint64 expiry,uint256 maxStakeTotal,uint64 nonce,uint64 deadline)',
  RevokeSession: 'RevokeSession(address player,uint64 nonce,uint64 deadline)',
  Leave: 'Leave(address player,uint256 table,address to,uint64 nonce,uint64 deadline)',
  Claim: 'Claim(address player,address to,uint64 nonce,uint64 deadline)',
  DealIn: 'DealIn(uint256 table,uint256 handId,bytes32 commit,bytes32 playerSeed,uint256 stackBefore,uint8 seat,uint32 sitId,bytes32 lineup)',
  Reseed: 'Reseed(address player,uint256 table,uint32 sitId,bytes32 oldCommit,bytes32 seedCommit,uint64 deadline)',
  Action: 'Action(uint256 table,uint256 handId,uint256 index,uint8 kind,uint256 amount,bytes32 prev)',
  Enter: 'Enter(address player,uint256 level,uint256 amount,bytes32 seedCommit,uint64 nonce,uint64 deadline)',
  LeaveQueue: 'LeaveQueue(uint256 table,uint32 sitId,uint64 deadline)',
  Away: 'Away(uint256 table,uint256 handId,uint256 seat,uint32 sitId,uint64 until)',
  Here: 'Here(uint256 table,uint256 handId,uint32 sitId)',
  Cards: 'Cards(uint256 table,uint256 handId,bytes32 commit,bytes32 lineup,uint8 seat,uint32 sitId,uint8 first,bytes cards)',
  Login: 'Login(address player,bytes32 challenge)',
  Permit: 'Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)',
};

const NAME = 'confetti poker';
const VERSION = '1';

/** The contract's domain separator (PokerTable.domainSeparator()). */
function domainSeparator(domain) {
  return keccak256(concat([
    typeHash(TYPES.EIP712Domain), typeHash(NAME), typeHash(VERSION), word(domain.chainId), addr(domain.contract),
  ]));
}

/** Any EIP-712 domain with the four usual fields (the money token's, for a permit). */
function domainSeparatorOf({ name, version, chainId, verifyingContract }) {
  return keccak256(concat([typeHash(TYPES.EIP712Domain), typeHash(name), typeHash(version), word(chainId), addr(verifyingContract)]));
}

function typed(separator, structHash) {
  return keccak256(concat([new Uint8Array([0x19, 0x01]), bytes32(separator), structHash]));
}

const digestOf = (domain, parts) => typed(domainSeparator(domain), keccak256Bytes(concat(parts)));

function sitDigest(domain, m) {
  return digestOf(domain, [typeHash(TYPES.SitBet), addr(m.player), word(m.table), word(m.seat), word(m.amount), bytes32(m.seedCommit), word(m.nonce), word(m.deadline)]);
}

function topUpDigest(domain, m) {
  return digestOf(domain, [typeHash(TYPES.TopUp), addr(m.player), word(m.table), word(m.amount), word(m.nonce), word(m.deadline)]);
}

function setSessionDigest(domain, m) {
  return digestOf(domain, [typeHash(TYPES.SetSession), addr(m.player), addr(m.key), word(m.expiry), word(m.maxStakeTotal), word(m.nonce), word(m.deadline)]);
}

function revokeSessionDigest(domain, m) {
  return digestOf(domain, [typeHash(TYPES.RevokeSession), addr(m.player), word(m.nonce), word(m.deadline)]);
}

function leaveDigest(domain, m) {
  return digestOf(domain, [typeHash(TYPES.Leave), addr(m.player), word(m.table), addr(m.to), word(m.nonce), word(m.deadline)]);
}

function claimDigest(domain, m) {
  return digestOf(domain, [typeHash(TYPES.Claim), addr(m.player), addr(m.to), word(m.nonce), word(m.deadline)]);
}

function reseedDigest(domain, m) {
  return digestOf(domain, [typeHash(TYPES.Reseed), addr(m.player), word(m.table), word(m.sitId), bytes32(m.oldCommit), bytes32(m.seedCommit), word(m.deadline)]);
}

/** m: { table, handId, commit, playerSeed, stackBefore, seat, sitId, lineup }. */
function dealInDigest(domain, m) {
  return digestOf(domain, [typeHash(TYPES.DealIn), word(m.table), word(m.handId), bytes32(m.commit), bytes32(m.playerSeed), word(m.stackBefore), word(m.seat), word(m.sitId), bytes32(m.lineup)]);
}

/** m: { table, handId, index, kind, amount, prev }. */
function actionDigest(domain, m) {
  return digestOf(domain, [typeHash(TYPES.Action), word(m.table), word(m.handId), word(m.index), word(m.kind), word(m.amount), bytes32(m.prev)]);
}


/** m: { player, level, amount, seedCommit, nonce, deadline }: an entry into a level's queue (buy-in + fee). */
function enterDigest(domain, m) {
  return digestOf(domain, [typeHash(TYPES.Enter), addr(m.player), word(m.level), word(m.amount), bytes32(m.seedCommit), word(m.nonce), word(m.deadline)]);
}

/** m: { table, sitId, deadline }: the seat's key leaves a queue (the money goes to the seat's player only). */
function leaveQueueDigest(domain, m) {
  return digestOf(domain, [typeHash(TYPES.LeaveQueue), word(m.table), word(m.sitId), word(m.deadline)]);
}

/** m: { table, handId, seat, sitId, until }: what two dealers sign to say a seat gave no deal-in for the pending hand. */
function awayDigest(domain, m) {
  return digestOf(domain, [typeHash(TYPES.Away), word(m.table), word(m.handId), word(m.seat), word(m.sitId), word(m.until)]);
}

/** m: { table, handId, sitId }: the seat's key says it is here for the table's pending hand. */
function hereDigest(domain, m) {
  return digestOf(domain, [typeHash(TYPES.Here), word(m.table), word(m.handId), word(m.sitId)]);
}

/** m: { table, handId, commit, lineup, seat, sitId, first, cards: [0..51, ...] }. The server's card message. */
function cardsDigest(domain, m) {
  return digestOf(domain, [typeHash(TYPES.Cards), word(m.table), word(m.handId), bytes32(m.commit), bytes32(m.lineup), word(m.seat), word(m.sitId), word(m.first), keccak256Bytes(Uint8Array.from(m.cards))]);
}

function loginDigest(domain, m) {
  return digestOf(domain, [typeHash(TYPES.Login), addr(m.player), bytes32(m.challenge)]);
}

/** tokenDomain: { name, version, chainId, verifyingContract }; m: { owner, spender, value, nonce, deadline }. */
function permitDigest(tokenDomain, m) {
  return typed(domainSeparatorOf(tokenDomain), keccak256Bytes(concat([typeHash(TYPES.Permit), addr(m.owner), addr(m.spender), word(m.value), word(m.nonce), word(m.deadline)])));
}


/** 'Name(type a,type b)' -> [{ name: 'a', type }, { name: 'b', type }]. */
function fieldsOf(typeString) {
  return typeString.slice(typeString.indexOf('(') + 1, -1).split(',').map((f) => { const [type, name] = f.split(' '); return { name, type }; });
}

/** The contract's domain as a wallet wants it: { name, version, chainId, verifyingContract }. */
const walletDomain = (domain) => ({ name: NAME, version: VERSION, chainId: Number(domain.chainId), verifyingContract: domain.contract });

/**
 * One of the messages above as the object a wallet signs (EIP-712 typed data, eth_signTypedData_v4): what a page
 * whose player's own key lives in a wallet hands to it for SetSession, RevokeSession, Leave, Claim (the table's
 * domain: pass { chainId, contract }) and Permit (the token's: pass { name, version, chainId, verifyingContract }).
 * The wallet's signature is over exactly the digest the function of the same name above computes (the tests hold
 * the two together). Numbers go as decimal strings.
 */
function typedData(primaryType, domain, message) {
  if (!TYPES[primaryType] || primaryType === 'EIP712Domain') throw new Error('no such message: ' + primaryType);
  const fields = fieldsOf(TYPES[primaryType]);
  const msg = {};
  for (const f of fields) {
    if (message[f.name] === undefined) throw new Error(primaryType + ' needs ' + f.name);
    msg[f.name] = /^u?int/.test(f.type) ? BigInt(message[f.name]).toString() : String(message[f.name]);
  }
  const d = domain.verifyingContract ? { name: domain.name, version: domain.version, chainId: Number(domain.chainId), verifyingContract: domain.verifyingContract } : walletDomain(domain);
  return { types: { EIP712Domain: fieldsOf(TYPES.EIP712Domain), [primaryType]: fields }, primaryType, domain: d, message: msg };
}


/** One seat's part of a line-up (PokerHands.lineupItem), as bytes. */
function lineupItem(s) {
  return keccak256Bytes(concat([word(s.seat), word(s.sitId), bytes32(s.seedCommit), word(s.seedHand), word(s.stack)]));
}

/** The line-up of a hand: seats ascending, each { seat, sitId, seedCommit, seedHand, stack } AS THE CHAIN HOLDS THEM. */
function lineupOf(seats) {
  for (let i = 1; i < seats.length; i++) {
    if (Number(seats[i].seat) <= Number(seats[i - 1].seat)) throw new Error('the seats of a line-up are ascending');
  }
  return keccak256(concat(seats.map(lineupItem)));
}

/** The first action's `prev`: the hash of the hand's deal-in digests, in seat order (PokerTable.chainStart). */
function chainStart(dealInDigests) {
  return keccak256(concat(dealInDigests.map(bytes32)));
}

/** The next action's `prev` (PokerTable.chainNext); a time-out counts with kind 7 and amount 0. */
function chainNext(prev, kind, amount) {
  return keccak256(concat([bytes32(prev), word(kind), word(amount)]));
}

module.exports = {
  TYPES, NAME, VERSION, domainSeparator, domainSeparatorOf,
  sitDigest, topUpDigest, setSessionDigest, revokeSessionDigest, leaveDigest, claimDigest, reseedDigest,
  dealInDigest, actionDigest, cardsDigest, loginDigest, permitDigest, enterDigest, leaveQueueDigest, awayDigest, hereDigest,
  lineupItem, lineupOf, chainStart, chainNext, typedData, walletDomain, fieldsOf,
};

}];
// ---- poker/client/seeds.js
defs[17] = [{"../lib/keccak":15,"./sign":1}, function (module, exports, require) {
'use strict';

const { keccak256Bytes, toHex, bytes32 } = require('../lib/keccak');
const { randomBytes32 } = require('./sign');

const MAX_SEED_GAP = 64;
const DEFAULT_LENGTH = 512;

class SeedChain {
  /** root: 0x hex (32 bytes, SECRET); length: how many hand numbers the chain can serve. */
  constructor(root, length = DEFAULT_LENGTH, tipHand = null) {
    if (!Number.isInteger(length) || length < 1 || length > 100000) throw new Error('bad chain length');
    this.root = toHex(bytes32(root));
    this.length = length;
    this.tipHand = tipHand;
    let b = bytes32(root);
    this.values = [this.root];
    for (let k = 0; k < length; k++) {
      b = keccak256Bytes(b);
      this.values.push(toHex(b));
    }
  }

  /** A fresh chain from the platform's random source. */
  static random(length = DEFAULT_LENGTH) {
    return new SeedChain(randomBytes32(), length);
  }

  /** What the buy-in or the reseed commits (`seedCommit`). */
  get tip() {
    return this.values[this.length];
  }

  /**
   * Tie the chain to what the chain holds for the seat: (seedCommit, seedHand) from getSeat / SeatTaken / Reseeded.
   * Returns false when that commit is not an element of this chain (the seat holds another chain).
   */
  attach(seedCommit, seedHand) {
    const j = this.values.lastIndexOf(String(seedCommit).toLowerCase());
    if (j < 0) return false;
    this.tipHand = Number(seedHand) - (this.length - j);
    return true;
  }

  /** The seed for hand number `handId` (the chain must be attached). */
  seedFor(handId) {
    if (this.tipHand === null) throw new Error('the chain is not attached to a seat yet');
    const depth = Number(handId) - this.tipHand;
    if (!Number.isInteger(depth) || depth < 1) throw new Error('that hand is not after the tip of the chain');
    if (depth > this.length) throw new Error('the chain is used up');
    return this.values[this.length - depth];
  }

  /** How many hand numbers from `handId` on (itself included) the chain can still serve. */
  left(handId) {
    if (this.tipHand === null) return this.length;
    return Math.max(0, this.length - (Number(handId) - this.tipHand) + 1);
  }

  /**
   * Whether the seat must give a new chain before it can be dealt into `handId`: the chain is used up, or the seat's
   * commit on chain (seedHand) lies more than 64 hand numbers behind.
   */
  needsReseed(handId, seatSeedHand) {
    return this.left(handId) < 1 || Number(handId) - Number(seatSeedHand) > MAX_SEED_GAP;
  }

  toJSON() {
    return { root: this.root, length: this.length, tipHand: this.tipHand };
  }

  static fromJSON(j) {
    return new SeedChain(j.root, j.length, j.tipHand === undefined ? null : j.tipHand);
  }
}

/** H applied `times` times, as 0x hex. */
function hashTimes(x, times) {
  let b = bytes32(x);
  for (let i = 0; i < times; i++) b = keccak256Bytes(b);
  return toHex(b);
}

/**
 * Whether `playerSeed` is the seed the seat (seedCommit, seedHand as the chain holds them) must give to hand `handId`:
 * hashed (handId - seedHand) times it is the commit, the gap between 1 and 64 (PokerHands._seats).
 */
function seedFits(playerSeed, seedCommit, seedHand, handId) {
  const gap = Number(handId) - Number(seedHand);
  if (!Number.isInteger(gap) || gap < 1 || gap > MAX_SEED_GAP) return false;
  let h;
  try { h = hashTimes(playerSeed, gap); } catch (e) { return false; }
  return h === String(seedCommit).toLowerCase();
}

module.exports = { SeedChain, hashTimes, seedFits, MAX_SEED_GAP, DEFAULT_LENGTH };

}];
// ---- poker/client/hand.js
defs[18] = [{"../lib/rules":19,"../lib/rulesT":21,"./eip712":16,"./sign":1,"./seeds":17}, function (module, exports, require) {
'use strict';

const R = require('../lib/rules');
const RT = require('../lib/rulesT');
const E = require('./eip712');
const { sign, recover, sameAddress } = require('./sign');
const { seedFits } = require('./seeds');

/** The button: the index (into the line-up) of the first seat dealt in after the last button's seat, going round. */
function buttonOf(seatNumbers, lastButton) {
  for (let i = 0; i < seatNumbers.length; i++) {
    if (Number(seatNumbers[i]) > Number(lastButton)) return i;
  }
  return 0;
}

function cloneState(s) {
  return { ...s, stack: s.stack.slice(), roundBet: s.roundBet.slice(), committed: s.committed.slice() };
}

class HandError extends Error {
  constructor(code, message) {
    super(message || code);
    this.code = code;
  }
}

class HandView {
  /**
   * o: { domain: { chainId, contract }, table, handId, commit, smallBlind, bigBlind, rakeBps, rakeCap, lastButton,
   *      seats: [{ seat, sitId, seedCommit, seedHand, stack, key }] }   the seats dealt in, ascending, FROM THE CHAIN.
   *      rules: 'T' for a tournament's hand (lib/rulesT.js: a blind is posted short); else the cash table's rules.
   */
  constructor(o) {
    this.domain = o.domain;
    this.R = o.rules === 'T' ? RT : R;
    this.table = BigInt(o.table);
    this.handId = BigInt(o.handId);
    this.commit = String(o.commit).toLowerCase();
    this.cfg = { smallBlind: BigInt(o.smallBlind), bigBlind: BigInt(o.bigBlind), rakeBps: BigInt(o.rakeBps || 0), rakeCap: BigInt(o.rakeCap || 0) };
    this.seats = o.seats.map((s) => ({
      seat: Number(s.seat), sitId: Number(s.sitId), seedCommit: String(s.seedCommit).toLowerCase(), seedHand: Number(s.seedHand),
      stack: BigInt(s.stack), key: String(s.key).toLowerCase(), player: s.player ? String(s.player).toLowerCase() : undefined,
    }));
    const n = this.seats.length;
    if (n < R.MIN_PLAYERS || n > R.MAX_PLAYERS) throw new HandError('BadPlayerCount');
    this.lineup = E.lineupOf(this.seats);
    this.button = buttonOf(this.seats.map((s) => s.seat), o.lastButton);
    this.stacks = this.seats.map((s) => s.stack);
    this.deals = null;
    this.start = null;
    this.prev = null;
    this.state = null;
    this.actions = []; // { kind, amount, r, vs, seat }
  }

  indexOfSeat(seat) {
    return this.seats.findIndex((s) => s.seat === Number(seat));
  }

  dealInMessage(seat, playerSeed) {
    const s = this.seats[this.indexOfSeat(seat)];
    if (!s) throw new HandError('NotInLineup', 'seat ' + seat + ' is not in the line-up');
    return { table: this.table, handId: this.handId, commit: this.commit, playerSeed, stackBefore: s.stack, seat: s.seat, sitId: s.sitId, lineup: this.lineup };
  }

  dealInDigest(seat, playerSeed) {
    return E.dealInDigest(this.domain, this.dealInMessage(seat, playerSeed));
  }

  /** Sign this seat's deal-in. The seed must be the next of the seat's chain for this hand number. */
  signDealIn(seat, playerSeed, privateKey) {
    const s = this.seats[this.indexOfSeat(seat)];
    if (!s) throw new HandError('NotInLineup');
    if (!seedFits(playerSeed, s.seedCommit, s.seedHand, this.handId)) throw new HandError('WrongPlayerSeed', 'that seed is not the next of the seat\'s chain');
    const g = sign(this.dealInDigest(seat, playerSeed), privateKey);
    return { seat: s.seat, playerSeed: String(playerSeed).toLowerCase(), r: g.r, vs: g.vs };
  }

  /** Check one deal-in ({ seat, playerSeed, r, vs }) against the chain's seat: throws a HandError when it is not good. */
  checkDeal(d) {
    const s = this.seats[this.indexOfSeat(d.seat)];
    if (!s) throw new HandError('NotInLineup', 'seat ' + d.seat + ' is not in the line-up');
    if (!seedFits(d.playerSeed, s.seedCommit, s.seedHand, this.handId)) throw new HandError('WrongPlayerSeed', 'seat ' + d.seat + ': the seed is not the next of its chain');
    const digest = this.dealInDigest(d.seat, d.playerSeed);
    if (!sameAddress(recover(digest, d.r, d.vs), s.key)) throw new HandError('BadDealInSignature', 'seat ' + d.seat + ': the deal-in is not signed by the seat\'s key');
    return digest;
  }

  /** Take the hand's deal-ins (one for every seat of the line-up, any order): every one is checked. */
  begin(deals) {
    if (this.deals) throw new HandError('AlreadyBegun');
    if (deals.length !== this.seats.length) throw new HandError('BadDeals', 'one deal-in for every seat of the line-up');
    const ordered = this.seats.map((s) => {
      const d = deals.filter((x) => Number(x.seat) === s.seat);
      if (d.length !== 1) throw new HandError('BadDeals', 'one deal-in for every seat of the line-up');
      return d[0];
    });
    const digests = ordered.map((d) => this.checkDeal(d));
    this.deals = ordered.map((d) => ({ seat: Number(d.seat), playerSeed: String(d.playerSeed).toLowerCase(), r: d.r, vs: d.vs }));
    this.start = E.chainStart(digests);
    this.prev = this.start;
    this.state = this.R.start(this.cfg, this.stacks, this.button);
    return this;
  }

  get playerSeeds() {
    return this.deals.map((d) => d.playerSeed);
  }

  get over() {
    return this.state.over;
  }

  get index() {
    return this.state.count;
  }

  /** The seat number whose turn it is (null when the hand is over). */
  get toAct() {
    return this.state.over ? null : this.seats[this.state.next].seat;
  }

  /** What the seat to act may do: [{ kind, min?, max? }] (rules.legal). */
  legal() {
    return this.R.legal(this.state);
  }

  owes() {
    return this.state.over ? 0n : this.R.owes(this.state);
  }

  actionMessage(kind, amount) {
    return { table: this.table, handId: this.handId, index: this.state.count, kind: Number(kind), amount: BigInt(amount || 0), prev: this.prev };
  }

  /** Whether (kind, amount) is a legal next action: throws the rules' own error when it is not. */
  probe(kind, amount) {
    if (Number(kind) === R.TIMEOUT) throw new R.RulesError('BadKind', this.state.count);
    this.R.act(cloneState(this.state), kind, amount || 0n);
  }

  /** Sign the next action for the seat whose turn it is. Refuses an action that is not legal. */
  signAction(kind, amount, privateKey) {
    if (this.state.over) throw new HandError('HandOver');
    this.probe(kind, amount);
    const m = this.actionMessage(kind, amount);
    const g = sign(E.actionDigest(this.domain, m), privateKey);
    return { index: m.index, kind: m.kind, amount: m.amount, r: g.r, vs: g.vs };
  }

  /** Whether (kind, amount, r, vs) is the signed action of the seat to act for this very spot. */
  isSignedByActor(a) {
    if (this.state.over) return false;
    const key = this.seats[this.state.next].key;
    return sameAddress(recover(E.actionDigest(this.domain, this.actionMessage(a.kind, a.amount)), a.r, a.vs), key);
  }

  /**
   * Take the next entry of the hand: { kind, amount, r, vs }. A signed action must be legal and signed by the key of
   * the seat whose turn it is, over this history. A TIME-OUT (kind 7) carries no signature: it is the operator's
   * entry and stands only if it was announced on chain (the caller checks `clockOf`); pass { timeout: true }.
   * Returns the seat number it belongs to.
   */
  apply(a, opts = {}) {
    if (this.state.over) throw new HandError('HandOver');
    const kind = Number(a.kind);
    const amount = BigInt(a.amount || 0);
    if (a.index !== undefined && Number(a.index) !== this.state.count) throw new HandError('WrongIndex', 'entry ' + a.index + ' where ' + this.state.count + ' is next');
    const seat = this.seats[this.state.next].seat;
    let entry;
    if (kind === R.TIMEOUT) {
      if (!opts.timeout) throw new HandError('TimeoutNotChecked', 'a time-out stands only when it was announced on chain');
      if (amount !== 0n) throw new R.RulesError('BadAmount', this.state.count);
      entry = { kind, amount: 0n, r: '0x' + '00'.repeat(32), vs: '0x' + '00'.repeat(32), seat };
    } else {
      if (!this.isSignedByActor({ kind, amount, r: a.r, vs: a.vs })) throw new HandError('BadActionSignature', 'entry ' + this.state.count + ' is not signed by seat ' + seat);
      entry = { kind, amount, r: a.r, vs: a.vs, seat };
    }
    const next = cloneState(this.state);
    this.R.act(next, kind, amount); // throws the rules' error when it is not legal: nothing changed
    this.state = next;
    this.prev = E.chainNext(this.prev, kind, amount);
    this.actions.push(entry);
    return seat;
  }

  /** The board cards the betting has reached (0, 3, 4 or 5), for a hand still in play. */
  get boardCount() {
    const st = this.state.street;
    return st === 0 ? 0 : st + 2;
  }

  /** The finished hand's result by the rules (needs the 2n + 5 cards). */
  result(cards) {
    return this.R.finish(cloneState(this.state), this.cfg, this.stacks, cards);
  }

  /** The seats still in the hand (not folded), as seat numbers. */
  liveSeats() {
    return this.seats.filter((_, i) => (this.state.folded & (1 << i)) === 0).map((s) => s.seat);
  }

  /** The `Hand` struct of a settle, with the server seed. */
  toHand(serverSeed) {
    return {
      table: this.table, handId: this.handId, serverSeed,
      deals: this.deals.map((d) => ({ seat: d.seat, playerSeed: d.playerSeed, r: d.r, vs: d.vs })),
      actions: this.actions.map((a) => ({ kind: a.kind, amount: a.amount, r: a.r, vs: a.vs })),
    };
  }

  kinds() {
    return this.actions.map((a) => a.kind);
  }

  amounts() {
    return this.actions.map((a) => a.amount);
  }
}

module.exports = { HandView, HandError, buttonOf };

}];
// ---- poker/lib/rules.js
defs[19] = [{"../../games/lib/handrank":20}, function (module, exports, require) {
'use strict';

const { rank7 } = require('../../games/lib/handrank');

const FOLD = 1;
const CHECK = 2;
const CALL = 3;
const BET = 4;
const RAISE = 5;
const ALLIN = 6;
const TIMEOUT = 7;
const KINDS = { fold: FOLD, check: CHECK, call: CALL, bet: BET, raise: RAISE, allin: ALLIN, timeout: TIMEOUT };
const KIND_NAMES = { 1: 'fold', 2: 'check', 3: 'call', 4: 'bet', 5: 'raise', 6: 'allin', 7: 'timeout' };

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 6;
const MAX_RAISES_PER_ROUND = 4;
const MAX_ACTIONS = 104;
const BPS = 10000n;

const FLAGS = {
  vpip: 1 << 0, pfr: 1 << 1, threeBet: 1 << 2, sawFlop: 1 << 3, sawTurn: 1 << 4, sawRiver: 1 << 5,
  showdown: 1 << 6, wonShowdown: 1 << 7, wonNoShowdown: 1 << 8, allIn: 1 << 9, folded: 1 << 10, timedOut: 1 << 11,
  smallBlind: 1 << 12, bigBlind: 1 << 13, button: 1 << 14,
};

/** The names of the bits set in a player's flags. */
function flagNames(f) {
  return Object.keys(FLAGS).filter((k) => (f & FLAGS[k]) !== 0);
}

class RulesError extends Error {
  constructor(name, index) {
    super(index === undefined ? name : name + '(' + index + ')');
    this.name = name;
    this.index = index;
  }
}

const count = (mask) => { let c = 0; for (; mask !== 0; mask >>= 1) c += mask & 1; return c; };
const liveOf = (s) => ((1 << s.n) - 1) & ~s.folded;

function put(s, i, x) {
  s.stack[i] -= x;
  s.roundBet[i] += x;
  s.committed[i] += x;
  if (s.stack[i] === 0n) s.allIn |= 1 << i;
}

function advance(s, from) {
  const n = s.n;
  for (;;) {
    const live = liveOf(s);
    if (count(live) === 1) { s.over = true; return; }
    const active = live & ~s.allIn;
    const many = count(active) >= 2;
    let again = false;
    for (let k = 0; k < n; k++) {
      const i = (from + k) % n;
      const bit = 1 << i;
      if ((active & bit) === 0) continue;
      if (s.roundBet[i] < s.currentBet || (many && (s.acted & bit) === 0)) {
        if ((s.timedOut & bit) !== 0) { s.folded |= bit; again = true; break; }
        s.next = i;
        return;
      }
    }
    if (again) continue;
    if (s.street === 3 || !many) { s.over = true; return; }
    s.street++;
    s.seen |= live << (6 * s.street);
    for (let i = 0; i < n; i++) s.roundBet[i] = 0n;
    s.currentBet = 0n;
    s.lastRaise = s.bigBlind;
    s.raises = 0;
    s.acted = 0;
    s.timedOut = 0;
    s.open = (1 << n) - 1;
    from = (s.button + 1) % n;
  }
}

/** cfg: { smallBlind, bigBlind, rakeBps, rakeCap }. The hand after the blinds. */
function start(cfg, stacks, button) {
  const n = stacks.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new RulesError('BadPlayerCount');
  if (!Number.isInteger(button) || button < 0 || button >= n) throw new RulesError('BadButton');
  const smallBlind = BigInt(cfg.smallBlind);
  const bigBlind = BigInt(cfg.bigBlind);
  if (smallBlind <= 0n || smallBlind > bigBlind) throw new RulesError('BadBlinds');
  if (BigInt(cfg.rakeBps) > BPS || BigInt(cfg.rakeBps) < 0n) throw new RulesError('BadRake');
  const s = {
    n, button, bigBlind, street: 0, over: false, next: 0, currentBet: 0n, lastRaise: 0n, raises: 0,
    folded: 0, allIn: 0, acted: 0, open: 0, timedOut: 0, count: 0,
    vpip: 0, pfr: 0, threeBet: 0, everTimedOut: 0, seen: 0,
    stack: [], roundBet: [], committed: [],
  };
  for (let i = 0; i < n; i++) {
    const x = BigInt(stacks[i]);
    if (x < bigBlind) throw new RulesError('StackBelowBigBlind', i);
    s.stack.push(x);
    s.roundBet.push(0n);
    s.committed.push(0n);
  }
  const sb = n === 2 ? button : (button + 1) % n;
  const bb = (sb + 1) % n;
  put(s, sb, smallBlind);
  put(s, bb, bigBlind);
  s.currentBet = bigBlind;
  s.lastRaise = bigBlind;
  s.open = (1 << n) - 1;
  advance(s, n === 2 ? button : (bb + 1) % n);
  return s;
}

/** Apply the next action; returns the player it belongs to. */
function act(s, kind, amount = 0n) {
  kind = Number(kind);
  amount = BigInt(amount);
  const idx = s.count;
  if (s.over) throw new RulesError('HandAlreadyOver', idx);
  if (idx >= MAX_ACTIONS) throw new RulesError('TooManyActions', idx);
  const i = s.next;
  const bit = 1 << i;
  const toCall = s.currentBet - s.roundBet[i];
  if (kind === TIMEOUT) {
    if ((s.timedOut & bit) !== 0) throw new RulesError('SecondTimeout', idx);
    s.timedOut |= bit;
    s.everTimedOut |= bit;
    kind = toCall === 0n ? CHECK : FOLD;
  }
  if (kind === FOLD) {
    if (amount !== 0n) throw new RulesError('BadAmount', idx);
    s.folded |= bit;
  } else if (kind === CHECK) {
    if (amount !== 0n) throw new RulesError('BadAmount', idx);
    if (toCall !== 0n) throw new RulesError('CannotCheck', idx);
  } else if (kind === CALL) {
    if (amount !== 0n) throw new RulesError('BadAmount', idx);
    if (toCall === 0n) throw new RulesError('NothingToCall', idx);
    put(s, i, toCall < s.stack[i] ? toCall : s.stack[i]);
    if (s.street === 0) s.vpip |= bit;
  } else if (kind === BET || kind === RAISE || kind === ALLIN) {
    let to;
    if (kind === ALLIN) {
      if (amount !== 0n) throw new RulesError('BadAmount', idx);
      to = s.roundBet[i] + s.stack[i];
    } else {
      if (kind === BET && s.currentBet !== 0n) throw new RulesError('CannotBet', idx);
      if (kind === RAISE && s.currentBet === 0n) throw new RulesError('NothingToRaise', idx);
      to = amount;
      if (to > s.roundBet[i] + s.stack[i]) throw new RulesError('BetAboveStack', idx);
      if (to < s.currentBet + s.lastRaise) throw new RulesError('BetBelowMinimum', idx);
    }
    if (to <= s.currentBet) {
      put(s, i, s.stack[i]);
      if (s.street === 0) s.vpip |= bit;
    } else {
      if ((s.open & bit) === 0) throw new RulesError('BettingNotReopened', idx);
      if (s.raises >= MAX_RAISES_PER_ROUND) throw new RulesError('RaiseCapReached', idx);
      if ((liveOf(s) & ~s.allIn & ~bit) === 0) throw new RulesError('NobodyToRaise', idx);
      if (s.street === 0) {
        s.vpip |= bit;
        s.pfr |= bit;
        if (s.raises !== 0) s.threeBet |= bit;
      }
      const size = to - s.currentBet;
      put(s, i, to - s.roundBet[i]);
      if (size >= s.lastRaise) {
        s.lastRaise = size;
        s.open = (1 << s.n) - 1;
      }
      s.currentBet = to;
      s.raises++;
    }
  } else {
    throw new RulesError('BadKind', idx);
  }
  s.acted |= bit;
  s.open &= ~bit;
  s.count = idx + 1;
  advance(s, (i + 1) % s.n);
  return i;
}

function checkCards(cards, n) {
  if (cards.length !== 2 * n + 5) throw new RulesError('BadDeck');
  const seen = new Set();
  for (const c of cards) {
    if (!Number.isInteger(c) || c < 0 || c > 51 || seen.has(c)) throw new RulesError('BadDeck');
    seen.add(c);
  }
}

/** The finished hand's result. `stacks`: what the hand started with. */
function finish(s, cfg, stacks, cards) {
  if (!s.over) throw new RulesError('HandNotFinished', s.count);
  const n = s.n;
  checkCards(cards, n);
  const live = liveOf(s);
  const showdown = count(live) > 1;
  const street = showdown ? 3 : s.street;
  const boardCount = street === 0 ? 0 : street + 2;
  const shownMask = showdown ? live : 0;

  const got = new Array(n).fill(0n);
  const c = [];
  let putIn = 0n;
  let top = 0n;
  let topAt = 0;
  let second = 0n;
  for (let i = 0; i < n; i++) {
    const x = s.committed[i];
    c.push(x);
    putIn += x;
    if (x > top) { second = top; top = x; topAt = i; } else if (x > second) { second = x; }
  }
  if (top > second) { got[topAt] = top - second; c[topAt] = second; }
  const pot = putIn - (top - second);
  let rake = 0n;
  if (showdown || s.street !== 0) {
    rake = pot * BigInt(cfg.rakeBps) / BPS;
    if (rake > BigInt(cfg.rakeCap)) rake = BigInt(cfg.rakeCap);
  }

  const score = new Array(n).fill(0);
  if (showdown) {
    const board = cards.slice(2 * n, 2 * n + 5);
    for (let i = 0; i < n; i++) {
      if ((live & (1 << i)) === 0) continue;
      score[i] = rank7([cards[2 * i], cards[2 * i + 1], ...board]) + 1;
    }
  }

  const pots = [];
  let won = 0;
  let prev = 0n;
  let cum = 0n;
  let rakeCum = 0n;
  for (;;) {
    let level = null;
    let highest = 0n;
    for (let i = 0; i < n; i++) {
      if ((live & (1 << i)) === 0) continue;
      const x = c[i];
      if (x > prev && (level === null || x < level)) level = x;
      if (x > highest) highest = x;
    }
    if (level === null) break;
    let amount = 0n;
    let eligible = 0;
    let best = 0;
    for (let i = 0; i < n; i++) {
      const x = c[i];
      const upTo = (level === highest || x < level) ? x : level;
      if (upTo > prev) amount += upTo - prev;
      if ((live & (1 << i)) !== 0 && x >= level) {
        eligible |= 1 << i;
        if (score[i] > best) best = score[i];
      }
    }
    cum += amount;
    const upToHere = rake * cum / pot;
    const potRake = upToHere - rakeCum;
    amount -= potRake;
    rakeCum = upToHere;
    let winners = 0;
    let w = 0n;
    for (let i = 0; i < n; i++) {
      if ((eligible & (1 << i)) !== 0 && score[i] === best) { winners |= 1 << i; w++; }
    }
    won |= winners;
    const share = amount / w;
    let oddGiven = false;
    for (let k = 1; k <= n; k++) {
      const i = (s.button + k) % n;
      if ((winners & (1 << i)) === 0) continue;
      got[i] += share;
      if (!oddGiven) { got[i] += amount - share * w; oddGiven = true; }
    }
    pots.push({ level, amount, rake: potRake, eligible, winners });
    prev = level;
  }

  const stacksAfter = [];
  const deltas = [];
  let back = 0n;
  for (let i = 0; i < n; i++) {
    back += got[i];
    stacksAfter.push(s.stack[i] + got[i]);
    deltas.push(stacksAfter[i] - BigInt(stacks[i]));
    if (s.stack[i] + s.committed[i] !== BigInt(stacks[i])) throw new RulesError('ChipsNotConserved');
  }
  if (back + rake !== putIn) throw new RulesError('ChipsNotConserved');
  const flags = [];
  const sb = n === 2 ? s.button : (s.button + 1) % n;
  for (let i = 0; i < n; i++) {
    const bit = 1 << i;
    let f = 0;
    if (s.vpip & bit) f |= FLAGS.vpip;
    if (s.pfr & bit) f |= FLAGS.pfr;
    if (s.threeBet & bit) f |= FLAGS.threeBet;
    for (let k = 1; k <= street; k++) {
      if (((s.seen >> (6 * k)) & bit) !== 0 || (showdown && (live & bit) !== 0)) f |= FLAGS.sawFlop << (k - 1);
    }
    if (showdown && (live & bit) !== 0) f |= FLAGS.showdown;
    if (won & bit) f |= showdown ? FLAGS.wonShowdown : FLAGS.wonNoShowdown;
    if (s.allIn & bit) f |= FLAGS.allIn;
    if (s.folded & bit) f |= FLAGS.folded;
    if (s.everTimedOut & bit) f |= FLAGS.timedOut;
    if (i === sb) f |= FLAGS.smallBlind;
    if (i === (sb + 1) % n) f |= FLAGS.bigBlind;
    if (i === s.button) f |= FLAGS.button;
    flags.push(f);
  }
  return { stacksAfter, deltas, rake, pot, boardCount, shownMask, showdown, street, putIn: c, flags, pots, uncalled: top - second };
}

/**
 * A whole hand. hand: { smallBlind, bigBlind, rakeBps, rakeCap, stacks, button, cards, actions: [{ kind, amount }] }.
 * cards: player i holds cards[2i], cards[2i + 1]; the board is the five after the last player's.
 */
function play(hand) {
  const s = start(hand, hand.stacks, hand.button);
  const actors = [];
  for (const a of hand.actions) actors.push(act(s, a.kind, a.amount || 0n));
  const r = finish(s, hand, hand.stacks, hand.cards);
  r.actors = actors;
  return r;
}

/**
 * Whether (kind, amount) is a legal next action after `actions` (PokerRules.probe): returns when it is, throws the
 * rules' own error when it is not. The contract asks this of a player's answer to an announced time-out.
 * hand: { smallBlind, bigBlind, rakeBps, rakeCap, stacks, button, actions }.
 */
function probe(hand, kind, amount = 0n) {
  const s = start(hand, hand.stacks, hand.button);
  for (const a of hand.actions) act(s, a.kind, a.amount || 0n);
  if (Number(kind) === TIMEOUT) throw new RulesError('BadKind', hand.actions.length);
  act(s, kind, amount);
}

/** What the player to act must add to call (0n: a check is free). */
function owes(s) {
  return s.currentBet - s.roundBet[s.next];
}

/** Whether the player to act may bet or raise, and the bounds of a BET / RAISE "to" (min > max: ALLIN only). */
function raiseBounds(s) {
  const i = s.next;
  const bit = 1 << i;
  const max = s.roundBet[i] + s.stack[i];
  const min = s.currentBet + s.lastRaise;
  const can = !s.over && max > s.currentBet && (s.open & bit) !== 0 && s.raises < MAX_RAISES_PER_ROUND
    && (liveOf(s) & ~s.allIn & ~bit) !== 0;
  return { can, min, max };
}

/** Every legal action for the player to act, for the server and the page: [{ kind, min?, max? }]. */
function legal(s) {
  if (s.over) return [];
  const out = [{ kind: FOLD }];
  const call = owes(s);
  if (call === 0n) out.push({ kind: CHECK }); else out.push({ kind: CALL });
  const { can, min, max } = raiseBounds(s);
  if (can) {
    if (min <= max) out.push({ kind: s.currentBet === 0n ? BET : RAISE, min, max });
    out.push({ kind: ALLIN });
  } else if (call !== 0n && s.stack[s.next] <= call) {
    out.push({ kind: ALLIN });
  }
  return out;
}

module.exports = {
  FOLD, CHECK, CALL, BET, RAISE, ALLIN, TIMEOUT, KINDS, KIND_NAMES,
  FLAGS, flagNames, MIN_PLAYERS, MAX_PLAYERS, MAX_RAISES_PER_ROUND, MAX_ACTIONS,
  RulesError, start, act, finish, play, probe, owes, raiseBounds, legal,
};

}];
// ---- games/lib/handrank.js
defs[20] = [{}, function (module, exports, require) {
'use strict';

const CAT_NAMES = ['high card', 'one pair', 'two pair', 'three of a kind', 'straight', 'flush', 'full house', 'four of a kind', 'straight flush'];

function valueOf(card) {
  const r = card % 13;
  return r === 0 ? 14 : r + 1;
}

/** The top of the highest five-in-a-row in a mask of values (bit v set = value v present), 5 for the wheel, else 0. */
function straightTop(mask) {
  for (let top = 14; top >= 6; top--) {
    const run = 0x1f << (top - 4);
    if ((mask & run) === run) return top;
  }
  const wheel = (1 << 14) | (1 << 2) | (1 << 3) | (1 << 4) | (1 << 5);
  return (mask & wheel) === wheel ? 5 : 0;
}

/** The highest `n` values of a mask, packed from bit 16 down (r1 << 16 | r2 << 12 ...). */
function topN(mask, n, skipA = 0, skipB = 0) {
  let out = 0;
  let shift = 16;
  let got = 0;
  for (let v = 14; v >= 2 && got < n; v--) {
    if (v === skipA || v === skipB) continue;
    if (mask & (1 << v)) {
      out |= v << shift;
      shift -= 4;
      got++;
    }
  }
  return out;
}

const CNT = new Int8Array(16);
const SUIT_MASK = new Int32Array(4);
const SUIT_CNT = new Int8Array(4);

/** The score of the best five of these seven cards (numbers 0..51, all different). */
function rank7(cards) {
  if (cards.length !== 7) throw new Error('rank7 takes seven cards');
  const cnt = CNT;
  const suitMask = SUIT_MASK;
  const suitCnt = SUIT_CNT;
  cnt.fill(0);
  suitMask.fill(0);
  suitCnt.fill(0);
  let mask = 0;
  for (let i = 0; i < 7; i++) {
    const c = cards[i];
    const r = c % 13;
    const v = r === 0 ? 14 : r + 1;
    const s = (c / 13) | 0;
    cnt[v]++;
    mask |= 1 << v;
    suitMask[s] |= 1 << v;
    suitCnt[s]++;
  }
  let fs = -1;
  for (let s = 0; s < 4; s++) if (suitCnt[s] >= 5) fs = s;
  if (fs >= 0) {
    const sf = straightTop(suitMask[fs]);
    if (sf) return (8 << 20) | (sf << 16);
  }
  let quad = 0;
  let trip = 0;
  let pair1 = 0;
  let pair2 = 0;
  for (let v = 14; v >= 2; v--) {
    if (cnt[v] === 4) { if (!quad) quad = v; }
    else if (cnt[v] === 3) { if (!trip) trip = v; else if (!pair1) pair1 = v; else if (!pair2) pair2 = v; }
    else if (cnt[v] === 2) { if (!pair1) pair1 = v; else if (!pair2) pair2 = v; }
  }
  if (quad) return (7 << 20) | (quad << 16) | (topN(mask, 1, quad) >> 4);
  if (trip && pair1) return (6 << 20) | (trip << 16) | (pair1 << 12);
  if (fs >= 0) return (5 << 20) | topN(suitMask[fs], 5);
  const st = straightTop(mask);
  if (st) return (4 << 20) | (st << 16);
  if (trip) return (3 << 20) | (trip << 16) | (topN(mask, 2, trip) >> 4);
  if (pair1 && pair2) return (2 << 20) | (pair1 << 16) | (pair2 << 12) | (topN(mask, 1, pair1, pair2) >> 8);
  if (pair1) return (1 << 20) | (pair1 << 16) | (topN(mask, 3, pair1) >> 4);
  return topN(mask, 5);
}


/** Five cards scored the plain way: sort by (count, value), look for a flush and a straight. */
function rank5Brute(five) {
  const vals = five.map(valueOf).sort((a, b) => b - a);
  const suits = five.map((c) => Math.floor(c / 13));
  const flush = suits.every((s) => s === suits[0]);
  const distinct = [...new Set(vals)];
  let straight = 0;
  if (distinct.length === 5) {
    if (vals[0] - vals[4] === 4) straight = vals[0];
    else if (vals[0] === 14 && vals[1] === 5 && vals[2] === 4 && vals[3] === 3 && vals[4] === 2) straight = 5;
  }
  const counts = new Map();
  for (const v of vals) counts.set(v, (counts.get(v) || 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const shape = groups.map((g) => g[1]).join('');
  const order = groups.map((g) => g[0]);
  let cat;
  let ranks;
  if (straight && flush) { cat = 8; ranks = [straight]; }
  else if (shape === '41') { cat = 7; ranks = order; }
  else if (shape === '32') { cat = 6; ranks = order; }
  else if (flush) { cat = 5; ranks = vals; }
  else if (straight) { cat = 4; ranks = [straight]; }
  else if (shape === '311') { cat = 3; ranks = order; }
  else if (shape === '221') { cat = 2; ranks = order; }
  else if (shape === '2111') { cat = 1; ranks = order; }
  else { cat = 0; ranks = vals; }
  let score = cat * 2 ** 20;
  ranks.forEach((r, i) => { score += r * 2 ** (16 - 4 * i); });
  return score;
}

function best7Brute(cards) {
  let best = -1;
  for (let a = 0; a < 7; a++) {
    for (let b = a + 1; b < 7; b++) {
      const five = cards.filter((_, i) => i !== a && i !== b);
      const s = rank5Brute(five);
      if (s > best) best = s;
    }
  }
  return best;
}

/** A score in words: { category, name, ranks: [r1..r5 without the zeros], royal }. */
function describe(score) {
  const cat = score >> 20;
  const ranks = [];
  for (let i = 0; i < 5; i++) {
    const r = (score >> (16 - 4 * i)) & 15;
    if (r) ranks.push(r);
  }
  const royal = cat === 8 && ranks[0] === 14;
  return { category: cat, name: royal ? 'royal flush' : CAT_NAMES[cat], ranks, royal };
}

module.exports = { CAT_NAMES, valueOf, straightTop, rank7, rank5Brute, best7Brute, describe };

}];
// ---- poker/lib/rulesT.js
defs[21] = [{"../../games/lib/handrank":20}, function (module, exports, require) {
'use strict';

const { rank7 } = require('../../games/lib/handrank');

const FOLD = 1;
const CHECK = 2;
const CALL = 3;
const BET = 4;
const RAISE = 5;
const ALLIN = 6;
const TIMEOUT = 7;
const KINDS = { fold: FOLD, check: CHECK, call: CALL, bet: BET, raise: RAISE, allin: ALLIN, timeout: TIMEOUT };
const KIND_NAMES = { 1: 'fold', 2: 'check', 3: 'call', 4: 'bet', 5: 'raise', 6: 'allin', 7: 'timeout' };

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 6;
const MAX_RAISES_PER_ROUND = 4;
const MAX_ACTIONS = 104;
const BPS = 10000n;

const FLAGS = {
  vpip: 1 << 0, pfr: 1 << 1, threeBet: 1 << 2, sawFlop: 1 << 3, sawTurn: 1 << 4, sawRiver: 1 << 5,
  showdown: 1 << 6, wonShowdown: 1 << 7, wonNoShowdown: 1 << 8, allIn: 1 << 9, folded: 1 << 10, timedOut: 1 << 11,
  smallBlind: 1 << 12, bigBlind: 1 << 13, button: 1 << 14,
};

/** The names of the bits set in a player's flags. */
function flagNames(f) {
  return Object.keys(FLAGS).filter((k) => (f & FLAGS[k]) !== 0);
}

class RulesError extends Error {
  constructor(name, index) {
    super(index === undefined ? name : name + '(' + index + ')');
    this.name = name;
    this.index = index;
  }
}

const count = (mask) => { let c = 0; for (; mask !== 0; mask >>= 1) c += mask & 1; return c; };
const liveOf = (s) => ((1 << s.n) - 1) & ~s.folded;

function put(s, i, x) {
  s.stack[i] -= x;
  s.roundBet[i] += x;
  s.committed[i] += x;
  if (s.stack[i] === 0n) s.allIn |= 1 << i;
}

/** T: the bet player i has to match: the round's bet, but never more than the largest bet of the players still in
 *  when every one of them is all-in (PokerRulesT._bet). */
function betOf(s, i) {
  let bet = s.currentBet;
  const others = liveOf(s) & ~(1 << i);
  if ((others & ~s.allIn) !== 0) return bet;
  let top = 0n;
  for (let j = 0; j < s.n; j++) {
    if ((others & (1 << j)) !== 0 && s.roundBet[j] > top) top = s.roundBet[j];
  }
  if (top < bet) bet = top;
  return bet;
}

function advance(s, from) {
  const n = s.n;
  for (;;) {
    const live = liveOf(s);
    if (count(live) === 1) { s.over = true; return; }
    const active = live & ~s.allIn;
    const many = count(active) >= 2;
    let again = false;
    for (let k = 0; k < n; k++) {
      const i = (from + k) % n;
      const bit = 1 << i;
      if ((active & bit) === 0) continue;
      if (s.roundBet[i] < betOf(s, i) || (many && (s.acted & bit) === 0)) { // T
        if ((s.timedOut & bit) !== 0) { s.folded |= bit; again = true; break; }
        s.next = i;
        return;
      }
    }
    if (again) continue;
    if (s.street === 3 || !many) { s.over = true; return; }
    s.street++;
    s.seen |= live << (6 * s.street);
    for (let i = 0; i < n; i++) s.roundBet[i] = 0n;
    s.currentBet = 0n;
    s.lastRaise = s.bigBlind;
    s.raises = 0;
    s.acted = 0;
    s.timedOut = 0;
    s.open = (1 << n) - 1;
    from = (s.button + 1) % n;
  }
}

/** cfg: { smallBlind, bigBlind, rakeBps, rakeCap }. The hand after the blinds. */
function start(cfg, stacks, button) {
  const n = stacks.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new RulesError('BadPlayerCount');
  if (!Number.isInteger(button) || button < 0 || button >= n) throw new RulesError('BadButton');
  const smallBlind = BigInt(cfg.smallBlind);
  const bigBlind = BigInt(cfg.bigBlind);
  if (smallBlind <= 0n || smallBlind > bigBlind) throw new RulesError('BadBlinds');
  if (BigInt(cfg.rakeBps) > BPS || BigInt(cfg.rakeBps) < 0n) throw new RulesError('BadRake');
  const s = {
    n, button, bigBlind, street: 0, over: false, next: 0, currentBet: 0n, lastRaise: 0n, raises: 0,
    folded: 0, allIn: 0, acted: 0, open: 0, timedOut: 0, count: 0,
    vpip: 0, pfr: 0, threeBet: 0, everTimedOut: 0, seen: 0,
    stack: [], roundBet: [], committed: [],
  };
  for (let i = 0; i < n; i++) {
    const x = BigInt(stacks[i]);
    if (x <= 0n) throw new RulesError('StackBelowBigBlind', i); // T: every seat with chips is dealt
    s.stack.push(x);
    s.roundBet.push(0n);
    s.committed.push(0n);
  }
  const sb = n === 2 ? button : (button + 1) % n;
  const bb = (sb + 1) % n;
  put(s, sb, smallBlind < s.stack[sb] ? smallBlind : s.stack[sb]);
  put(s, bb, bigBlind < s.stack[bb] ? bigBlind : s.stack[bb]);
  s.currentBet = bigBlind;
  s.lastRaise = bigBlind;
  s.open = (1 << n) - 1;
  advance(s, n === 2 ? button : (bb + 1) % n);
  return s;
}

/** Apply the next action; returns the player it belongs to. */
function act(s, kind, amount = 0n) {
  kind = Number(kind);
  amount = BigInt(amount);
  const idx = s.count;
  if (s.over) throw new RulesError('HandAlreadyOver', idx);
  if (idx >= MAX_ACTIONS) throw new RulesError('TooManyActions', idx);
  const i = s.next;
  const bit = 1 << i;
  const toCall = betOf(s, i) - s.roundBet[i]; // T
  if (kind === TIMEOUT) {
    if ((s.timedOut & bit) !== 0) throw new RulesError('SecondTimeout', idx);
    s.timedOut |= bit;
    s.everTimedOut |= bit;
    kind = toCall === 0n ? CHECK : FOLD;
  }
  if (kind === FOLD) {
    if (amount !== 0n) throw new RulesError('BadAmount', idx);
    s.folded |= bit;
  } else if (kind === CHECK) {
    if (amount !== 0n) throw new RulesError('BadAmount', idx);
    if (toCall !== 0n) throw new RulesError('CannotCheck', idx);
  } else if (kind === CALL) {
    if (amount !== 0n) throw new RulesError('BadAmount', idx);
    if (toCall === 0n) throw new RulesError('NothingToCall', idx);
    put(s, i, toCall < s.stack[i] ? toCall : s.stack[i]);
    if (s.street === 0) s.vpip |= bit;
  } else if (kind === BET || kind === RAISE || kind === ALLIN) {
    let to;
    if (kind === ALLIN) {
      if (amount !== 0n) throw new RulesError('BadAmount', idx);
      to = s.roundBet[i] + s.stack[i];
    } else {
      if (kind === BET && s.currentBet !== 0n) throw new RulesError('CannotBet', idx);
      if (kind === RAISE && s.currentBet === 0n) throw new RulesError('NothingToRaise', idx);
      to = amount;
      if (to > s.roundBet[i] + s.stack[i]) throw new RulesError('BetAboveStack', idx);
      if (to < s.currentBet + s.lastRaise) throw new RulesError('BetBelowMinimum', idx);
    }
    if (to <= s.currentBet) {
      put(s, i, s.stack[i]);
      if (s.street === 0) s.vpip |= bit;
    } else {
      if ((s.open & bit) === 0) throw new RulesError('BettingNotReopened', idx);
      if (s.raises >= MAX_RAISES_PER_ROUND) throw new RulesError('RaiseCapReached', idx);
      if ((liveOf(s) & ~s.allIn & ~bit) === 0) throw new RulesError('NobodyToRaise', idx);
      if (s.street === 0) {
        s.vpip |= bit;
        s.pfr |= bit;
        if (s.raises !== 0) s.threeBet |= bit;
      }
      const size = to - s.currentBet;
      put(s, i, to - s.roundBet[i]);
      if (size >= s.lastRaise) {
        s.lastRaise = size;
        s.open = (1 << s.n) - 1;
      }
      s.currentBet = to;
      s.raises++;
    }
  } else {
    throw new RulesError('BadKind', idx);
  }
  s.acted |= bit;
  s.open &= ~bit;
  s.count = idx + 1;
  advance(s, (i + 1) % s.n);
  return i;
}

function checkCards(cards, n) {
  if (cards.length !== 2 * n + 5) throw new RulesError('BadDeck');
  const seen = new Set();
  for (const c of cards) {
    if (!Number.isInteger(c) || c < 0 || c > 51 || seen.has(c)) throw new RulesError('BadDeck');
    seen.add(c);
  }
}

/** The finished hand's result. `stacks`: what the hand started with. */
function finish(s, cfg, stacks, cards) {
  if (!s.over) throw new RulesError('HandNotFinished', s.count);
  const n = s.n;
  checkCards(cards, n);
  const live = liveOf(s);
  const showdown = count(live) > 1;
  const street = showdown ? 3 : s.street;
  const boardCount = street === 0 ? 0 : street + 2;
  const shownMask = showdown ? live : 0;

  const got = new Array(n).fill(0n);
  const c = [];
  let putIn = 0n;
  let top = 0n;
  let topAt = 0;
  let second = 0n;
  for (let i = 0; i < n; i++) {
    const x = s.committed[i];
    c.push(x);
    putIn += x;
    if (x > top) { second = top; top = x; topAt = i; } else if (x > second) { second = x; }
  }
  if (top > second) { got[topAt] = top - second; c[topAt] = second; }
  const pot = putIn - (top - second);
  let rake = 0n;
  if (showdown || s.street !== 0) {
    rake = pot * BigInt(cfg.rakeBps) / BPS;
    if (rake > BigInt(cfg.rakeCap)) rake = BigInt(cfg.rakeCap);
  }

  const score = new Array(n).fill(0);
  if (showdown) {
    const board = cards.slice(2 * n, 2 * n + 5);
    for (let i = 0; i < n; i++) {
      if ((live & (1 << i)) === 0) continue;
      score[i] = rank7([cards[2 * i], cards[2 * i + 1], ...board]) + 1;
    }
  }

  const pots = [];
  let won = 0;
  let prev = 0n;
  let cum = 0n;
  let rakeCum = 0n;
  for (;;) {
    let level = null;
    let highest = 0n;
    for (let i = 0; i < n; i++) {
      if ((live & (1 << i)) === 0) continue;
      const x = c[i];
      if (x > prev && (level === null || x < level)) level = x;
      if (x > highest) highest = x;
    }
    if (level === null) break;
    let amount = 0n;
    let eligible = 0;
    let best = 0;
    for (let i = 0; i < n; i++) {
      const x = c[i];
      const upTo = (level === highest || x < level) ? x : level;
      if (upTo > prev) amount += upTo - prev;
      if ((live & (1 << i)) !== 0 && x >= level) {
        eligible |= 1 << i;
        if (score[i] > best) best = score[i];
      }
    }
    cum += amount;
    const upToHere = rake * cum / pot;
    const potRake = upToHere - rakeCum;
    amount -= potRake;
    rakeCum = upToHere;
    let winners = 0;
    let w = 0n;
    for (let i = 0; i < n; i++) {
      if ((eligible & (1 << i)) !== 0 && score[i] === best) { winners |= 1 << i; w++; }
    }
    won |= winners;
    const share = amount / w;
    let oddGiven = false;
    for (let k = 1; k <= n; k++) {
      const i = (s.button + k) % n;
      if ((winners & (1 << i)) === 0) continue;
      got[i] += share;
      if (!oddGiven) { got[i] += amount - share * w; oddGiven = true; }
    }
    pots.push({ level, amount, rake: potRake, eligible, winners });
    prev = level;
  }

  const stacksAfter = [];
  const deltas = [];
  let back = 0n;
  for (let i = 0; i < n; i++) {
    back += got[i];
    stacksAfter.push(s.stack[i] + got[i]);
    deltas.push(stacksAfter[i] - BigInt(stacks[i]));
    if (s.stack[i] + s.committed[i] !== BigInt(stacks[i])) throw new RulesError('ChipsNotConserved');
  }
  if (back + rake !== putIn) throw new RulesError('ChipsNotConserved');
  const flags = [];
  const sb = n === 2 ? s.button : (s.button + 1) % n;
  for (let i = 0; i < n; i++) {
    const bit = 1 << i;
    let f = 0;
    if (s.vpip & bit) f |= FLAGS.vpip;
    if (s.pfr & bit) f |= FLAGS.pfr;
    if (s.threeBet & bit) f |= FLAGS.threeBet;
    for (let k = 1; k <= street; k++) {
      if (((s.seen >> (6 * k)) & bit) !== 0 || (showdown && (live & bit) !== 0)) f |= FLAGS.sawFlop << (k - 1);
    }
    if (showdown && (live & bit) !== 0) f |= FLAGS.showdown;
    if (won & bit) f |= showdown ? FLAGS.wonShowdown : FLAGS.wonNoShowdown;
    if (s.allIn & bit) f |= FLAGS.allIn;
    if (s.folded & bit) f |= FLAGS.folded;
    if (s.everTimedOut & bit) f |= FLAGS.timedOut;
    if (i === sb) f |= FLAGS.smallBlind;
    if (i === (sb + 1) % n) f |= FLAGS.bigBlind;
    if (i === s.button) f |= FLAGS.button;
    flags.push(f);
  }
  return { stacksAfter, deltas, rake, pot, boardCount, shownMask, showdown, street, putIn: c, flags, pots, uncalled: top - second };
}

/**
 * A whole hand. hand: { smallBlind, bigBlind, rakeBps, rakeCap, stacks, button, cards, actions: [{ kind, amount }] }.
 * cards: player i holds cards[2i], cards[2i + 1]; the board is the five after the last player's.
 */
function play(hand) {
  const s = start(hand, hand.stacks, hand.button);
  const actors = [];
  for (const a of hand.actions) actors.push(act(s, a.kind, a.amount || 0n));
  const r = finish(s, hand, hand.stacks, hand.cards);
  r.actors = actors;
  return r;
}

/**
 * Whether (kind, amount) is a legal next action after `actions` (PokerRules.probe): returns when it is, throws the
 * rules' own error when it is not. The contract asks this of a player's answer to an announced time-out.
 * hand: { smallBlind, bigBlind, rakeBps, rakeCap, stacks, button, actions }.
 */
function probe(hand, kind, amount = 0n) {
  const s = start(hand, hand.stacks, hand.button);
  for (const a of hand.actions) act(s, a.kind, a.amount || 0n);
  if (Number(kind) === TIMEOUT) throw new RulesError('BadKind', hand.actions.length);
  act(s, kind, amount);
}

/** What the player to act must add to call (0n: a check is free). */
function owes(s) {
  return betOf(s, s.next) - s.roundBet[s.next]; // T
}

/** Whether the player to act may bet or raise, and the bounds of a BET / RAISE "to" (min > max: ALLIN only). */
function raiseBounds(s) {
  const i = s.next;
  const bit = 1 << i;
  const max = s.roundBet[i] + s.stack[i];
  const min = s.currentBet + s.lastRaise;
  const can = !s.over && max > s.currentBet && (s.open & bit) !== 0 && s.raises < MAX_RAISES_PER_ROUND
    && (liveOf(s) & ~s.allIn & ~bit) !== 0;
  return { can, min, max };
}

/** Every legal action for the player to act, for the server and the page: [{ kind, min?, max? }]. */
function legal(s) {
  if (s.over) return [];
  const out = [{ kind: FOLD }];
  const call = owes(s);
  if (call === 0n) out.push({ kind: CHECK }); else out.push({ kind: CALL });
  const { can, min, max } = raiseBounds(s);
  if (can) {
    if (min <= max) out.push({ kind: s.currentBet === 0n ? BET : RAISE, min, max });
    out.push({ kind: ALLIN });
  } else if (call !== 0n && s.stack[s.next] <= call) {
    out.push({ kind: ALLIN });
  }
  return out;
}

module.exports = {
  FOLD, CHECK, CALL, BET, RAISE, ALLIN, TIMEOUT, KINDS, KIND_NAMES,
  FLAGS, flagNames, MIN_PLAYERS, MAX_PLAYERS, MAX_RAISES_PER_ROUND, MAX_ACTIONS,
  RulesError, start, act, finish, play, probe, owes, raiseBounds, legal,
};

}];
// ---- poker/client/cards.js
defs[22] = [{"./eip712":16,"./sign":1,"../lib/deck":23,"./seeds":17}, function (module, exports, require) {
'use strict';

const E = require('./eip712');
const { sign, recover, sameAddress } = require('./sign');
const { deal, commitOf } = require('../lib/deck');
const { seedFits } = require('./seeds');

const WATCHER_SEAT = 255;

function cleanCards(cards) {
  const out = Array.from(cards, Number);
  for (const c of out) {
    if (!Number.isInteger(c) || c < 0 || c > 51) throw new Error('a card is 0..51');
  }
  return out;
}

/** The server's side: sign a card message. m: { table, handId, commit, lineup, seat, sitId, first, cards }. */
function signCards(domain, m, operatorKey) {
  const msg = {
    table: String(m.table), handId: String(m.handId), commit: String(m.commit).toLowerCase(), lineup: String(m.lineup).toLowerCase(),
    seat: Number(m.seat), sitId: Number(m.sitId), first: Number(m.first), cards: cleanCards(m.cards),
  };
  const g = typeof operatorKey === 'function' ? operatorKey(E.cardsDigest(domain, msg)) : sign(E.cardsDigest(domain, msg), operatorKey);
  msg.r = g.r;
  msg.vs = g.vs;
  return msg;
}

/** Whether `msg` is a card message signed by `operator` (an address). */
function verifyCards(domain, msg, operator) {
  let digest;
  try { digest = E.cardsDigest(domain, { ...msg, cards: cleanCards(msg.cards) }); } catch (e) { return false; }
  return sameAddress(recover(digest, msg.r, msg.vs), operator);
}

/**
 * What a player keeps of one hand: every signed card message he was sent. `add` refuses a message that is not signed
 * by the operator or is not for this hand, this line-up and this seat.
 */
class CardBook {
  /** o: { domain, operator, table, handId, commit, lineup, seat, sitId, n } (n: the seats dealt in). */
  constructor(o) {
    Object.assign(this, {
      domain: o.domain, operator: o.operator, table: String(o.table), handId: String(o.handId), commit: String(o.commit).toLowerCase(),
      lineup: String(o.lineup).toLowerCase(), seat: Number(o.seat), sitId: Number(o.sitId), n: Number(o.n),
    });
    this.messages = [];
    this.known = new Map(); // place in the deal -> card
    this.conflicts = []; // two signed messages that tell two cards for one place: a proof by themselves
  }

  add(msg) {
    if (!msg || msg.r === undefined || msg.vs === undefined) throw new Error('a card message that is not signed: refuse to play on');
    if (String(msg.table) !== this.table || String(msg.handId) !== this.handId || String(msg.commit).toLowerCase() !== this.commit
      || String(msg.lineup).toLowerCase() !== this.lineup || Number(msg.seat) !== this.seat || Number(msg.sitId) !== this.sitId) {
      throw new Error('a card message for another hand, line-up or seat');
    }
    if (!verifyCards(this.domain, msg, this.operator)) throw new Error('a card message the operator did not sign: refuse to play on');
    const cards = cleanCards(msg.cards);
    const first = Number(msg.first);
    if (first + cards.length > 2 * this.n + 5) throw new Error('a card message past the end of the deal');
    this.messages.push(msg);
    cards.forEach((c, k) => {
      const place = first + k;
      if (this.known.has(place) && this.known.get(place) !== c) this.conflicts.push({ place, a: this.known.get(place), b: c, message: msg });
      else this.known.set(place, c);
    });
    return cards;
  }

  /** The cards told for the places from..from + count - 1 (undefined where none was told). */
  cardsAt(from, count) {
    const out = [];
    for (let k = 0; k < count; k++) out.push(this.known.get(from + k));
    return out;
  }

  /** The two hole cards of line-up index i. */
  hole(i) {
    return this.cardsAt(2 * i, 2);
  }

  /** The board cards told so far. */
  board() {
    return this.cardsAt(2 * this.n, 5).filter((c) => c !== undefined);
  }

  /**
   * AFTER THE SETTLE: deal the deck again from the seeds and compare every card that was shown.
   * Returns { ok, deck, falseCards: [{ place, shown, dealt, message }] }: every entry of falseCards is a signed
   * message that told a card the deck does not have at that place (`makeProof` turns one into something to publish).
   */
  check(serverSeed, playerSeeds) {
    if (commitOf(serverSeed) !== this.commit) throw new Error('that is not the server seed of this hand: its hash is not the commit');
    if (playerSeeds.length !== this.n) throw new Error('one seed for every seat dealt in');
    const deck = deal(serverSeed, playerSeeds, this.table, this.handId);
    const falseCards = [];
    for (const message of this.messages) {
      message.cards.forEach((c, k) => {
        const place = Number(message.first) + k;
        if (deck[place] !== Number(c)) falseCards.push({ place, shown: Number(c), dealt: deck[place], message });
      });
    }
    return { ok: falseCards.length === 0 && this.conflicts.length === 0, deck, falseCards };
  }
}

/**
 * A false card, ready to publish: the signed message, the seed that opens its commit, and the line-up's seats with
 * each one's seed (the seats exactly as the deal-ins signed them: { seat, sitId, seedCommit, seedHand, stack }).
 */
function makeProof(message, serverSeed, lineupSeats, playerSeeds) {
  return {
    message,
    serverSeed,
    seats: lineupSeats.map((s) => ({ seat: Number(s.seat), sitId: Number(s.sitId), seedCommit: s.seedCommit, seedHand: Number(s.seedHand), stack: String(s.stack) })),
    playerSeeds: playerSeeds.slice(),
  };
}

/**
 * ANYONE'S CHECK OF A PUBLISHED PROOF, with nothing but the operator's address (PokerTable.operator() at the time)
 * and the domain (chain id, contract). Returns { valid, reason?, falseCards? }: `valid` true means the operator
 * signed a card that is not in the deck its own commit and the line-up fix.
 */
function checkProof(domain, operator, proof) {
  const m = proof.message;
  if (!verifyCards(domain, m, operator)) return { valid: false, reason: 'the message is not signed by the operator' };
  if (commitOf(proof.serverSeed) !== String(m.commit).toLowerCase()) return { valid: false, reason: 'the seed does not open the message\'s commit' };
  let lineup;
  try { lineup = E.lineupOf(proof.seats); } catch (e) { return { valid: false, reason: 'bad line-up' }; }
  if (lineup !== String(m.lineup).toLowerCase()) return { valid: false, reason: 'the seats are not the message\'s line-up' };
  if (proof.playerSeeds.length !== proof.seats.length) return { valid: false, reason: 'one seed for every seat' };
  for (let i = 0; i < proof.seats.length; i++) {
    const s = proof.seats[i];
    if (!seedFits(proof.playerSeeds[i], s.seedCommit, s.seedHand, m.handId)) return { valid: false, reason: 'seat ' + s.seat + ': the seed does not fit its chain' };
  }
  const deck = deal(proof.serverSeed, proof.playerSeeds, m.table, m.handId);
  const falseCards = [];
  m.cards.forEach((c, k) => {
    const place = Number(m.first) + k;
    if (place >= deck.length || deck[place] !== Number(c)) falseCards.push({ place, shown: Number(c), dealt: deck[place] });
  });
  if (falseCards.length === 0) return { valid: false, reason: 'every card of the message is the deck\'s' };
  return { valid: true, falseCards };
}

module.exports = { signCards, verifyCards, CardBook, makeProof, checkProof, WATCHER_SEAT };

}];
// ---- poker/lib/deck.js
defs[23] = [{"./keccak":15}, function (module, exports, require) {
'use strict';

const { keccak256, keccak256Bytes, word, bytes32, concat, toHex } = require('./keccak');

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['s', 'h', 'd', 'c'];

/** The commit of a server seed: keccak256 of its 32 bytes. */
function commitOf(serverSeed) {
  return keccak256(bytes32(serverSeed));
}


/** H applied `times` times to a 32-byte value. */
function hashTimes(x, times) {
  let b = bytes32(x);
  for (let i = 0; i < times; i++) b = keccak256Bytes(b);
  return toHex(b);
}

/** The tip of the chain of `length` hashes on `root`: what is committed. */
function chainTip(root, length) {
  return hashTimes(root, length);
}

/** The seed for hand number `handId` of a chain whose tip stands for hand number `tipHand`. */
function seedOfHand(root, length, handId, tipHand = 0) {
  const depth = handId - tipHand;
  if (!Number.isInteger(depth) || depth < 1) throw new Error('that hand is not after the tip of the chain');
  if (depth > length) throw new Error('the chain is used up');
  return hashTimes(root, length - depth);
}

/** The 2n + 5 cards of a hand. */
function deal(serverSeed, playerSeeds, table, handId) {
  const n = playerSeeds.length;
  const mix = keccak256Bytes(concat(playerSeeds.map(bytes32)));
  const game = keccak256Bytes(concat([word(table), word(handId)]));
  const buf = new Uint8Array(100);
  buf.set(bytes32(serverSeed), 0);
  buf.set(mix, 32);
  buf.set(game, 64);
  const deck = [];
  for (let k = 0; k < 52; k++) deck.push(k);
  const count = 2 * n + 5;
  for (let p = 0; p < count; p++) {
    buf[96] = (p >>> 24) & 0xff;
    buf[97] = (p >>> 16) & 0xff;
    buf[98] = (p >>> 8) & 0xff;
    buf[99] = p & 0xff;
    const j = p + Number(BigInt(keccak256(buf)) % BigInt(52 - p));
    const t = deck[p];
    deck[p] = deck[j];
    deck[j] = t;
  }
  return deck.slice(0, count);
}

/** "As", "10h", "Kd", "2c". */
function cardName(card) {
  return RANKS[card % 13] + SUITS[Math.floor(card / 13)];
}

/** "As" / "10h" / "Th" -> 0..51. */
function cardOf(name) {
  const suit = SUITS.indexOf(name.slice(-1));
  let r = name.slice(0, -1).toUpperCase();
  if (r === 'T') r = '10';
  const rank = RANKS.indexOf(r);
  if (suit < 0 || rank < 0) throw new Error('no such card ' + name);
  return suit * 13 + rank;
}

module.exports = { commitOf, deal, cardName, cardOf, hashTimes, chainTip, seedOfHand, RANKS, SUITS };

}];
// ---- poker/client/chain.js
defs[24] = [{"./abi":25,"../lib/keccak":15}, function (module, exports, require) {
'use strict';

const A = require('./abi');
const { toHex } = require('../lib/keccak');

const SEAT = { tup: ['address', 'uint', 'uint', 'address', 'uint', 'uint', 'uint', 'address', 'uint', 'bytes32'] };
const TABLE = { tup: ['uint', 'uint', 'uint', 'uint', 'bytes32'] };
const U8S = { arr: 'uint' };
const DEAL = { tup: ['uint', 'bytes32', 'bytes32', 'bytes32'] };
const ENTRY = { tup: ['uint', 'uint', 'bytes32', 'bytes32'] };
const HAND = { tup: ['uint', 'uint', 'bytes32', { arr: DEAL }, { arr: ENTRY }] };
const ANSWER = { tup: ['uint', 'uint', 'bytes32', U8S, U8S, 'uint', 'uint', 'bytes32', 'bytes32'] };
const ANNOUNCE = { tup: ['uint', 'uint', 'uint', U8S, 'bytes32', U8S, U8S, 'bytes32', 'bytes32', 'bytes32'] };

const SIG = {
  getTable: 'getTable(uint256)',
  getSeat: 'getSeat(uint256,uint256)',
  status: 'status()',
  sessions: 'sessions(address)',
  clockOf: 'clockOf(uint256,uint256,uint256,bytes32)',
  domainSeparator: 'domainSeparator()',
  operator: 'operator()',
  lineupOf: 'lineupOf(uint256,uint8[])',
  owed: 'owed(address)',
  usdc: 'usdc()',
  minBuyIn: 'minBuyIn()',
  maxBuyIn: 'maxBuyIn()',
  exitDelay: 'EXIT_DELAY()',
  noticeSeconds: 'TIMEOUT_NOTICE()',
  answerTimeout: 'answerTimeout((uint256,uint256,bytes32,uint8[],uint64[],uint8,uint64,bytes32,bytes32))',
  announceTimeout: 'announceTimeout((uint256,uint256,uint256,uint8[],bytes32,uint8[],uint64[],bytes32,bytes32,bytes32))',
  announceTimeout2: 'announceTimeout((uint256,uint256,uint256,uint8[],bytes32,uint8[],uint64[],bytes32,bytes32,bytes32),uint64,bytes[])',
  settle: 'settle((uint256,uint256,bytes32,(uint8,bytes32,bytes32,bytes32)[],(uint8,uint64,bytes32,bytes32)[]))',
  settle2: 'settle((uint256,uint256,(uint8,bytes32,bytes32,bytes32)[],(uint8,uint64,bytes32,bytes32)[],uint8[],bytes32,bytes[]))',
  leave: 'leave(uint256)',
  exit: 'exit(uint256,uint256)',
  claim: 'claim()',
  dealersOf: 'dealersOf(uint256)',
  book: 'book()',
  dealerOf: 'dealerOf(address)',
  registry: 'registry()',
  operatorOf: 'operatorOf(address)',
  operatorOwner: 'operatorOwner(bytes32)',
  isActiveSigner: 'isActiveSigner(address)',
  describe: 'describe(address)',
  proveBadPiece: 'proveBadPiece((address,bytes32,address[],(uint256,uint256)[],bytes32,bytes32,bytes,uint256,(uint256,uint256),(uint256,uint256),bytes32[],(uint256,uint256),bytes,bytes))',
};
const PT = { tup: ['uint', 'uint'] };
const PIECE_PROOF = { tup: ['address', 'bytes32', { arr: 'address' }, { arr: PT }, 'bytes32', 'bytes32', 'bytes', 'uint', PT, PT, { arr: 'bytes32' }, PT, 'bytes', 'bytes'] };
const pt = (p) => [BigInt(p.x), BigInt(p.y)];

function seatOf(v, i) {
  return {
    seat: i, player: v[0], stack: v[1], seedHand: Number(v[2]), key: v[3], sitId: Number(v[4]), leaveAt: Number(v[5]),
    leaveHand: Number(v[6]), payTo: v[7], noticeUntil: Number(v[8]), seedCommit: v[9],
    taken: v[0] !== '0x' + '00'.repeat(20),
  };
}

const parse = {
  /** -> { table: { handId, lastButton, rakeBps, rakeCap, commit }, seats: [6 seats] } */
  getTable(ret) {
    const [t, seats] = A.decode([TABLE, { arr: SEAT, n: 6 }], ret);
    return {
      table: { handId: Number(t[0]), lastButton: Number(t[1]), rakeBps: Number(t[2]), rakeCap: t[3], commit: t[4] },
      seats: seats.map(seatOf),
    };
  },
  getSeat(ret, seat) {
    return seatOf(A.decode([SEAT], ret)[0], seat);
  },
  status(ret) {
    const [s] = A.decode([{ tup: ['address', 'bool', 'uint', 'uint', 'uint', 'uint', 'uint', 'uint', 'uint', 'uint'] }], ret);
    return {
      operator: s[0], paused: s[1], rakeBps: Number(s[2]), rakeCap: s[3], smallBlind: s[4], bigBlind: s[5], lastTable: Number(s[6]),
      totalStacks: s[7], rakeAccrued: s[8], owedTotal: s[9],
    };
  },
  sessions(ret) {
    const v = A.decode(['address', 'uint', 'uint', 'uint', 'uint'], ret);
    return { key: v[0], expiry: Number(v[1]), stakeLeft: v[2], nonce: Number(v[3]), sigNonce: Number(v[4]) };
  },
  clockOf(ret) {
    const [c] = A.decode([{ tup: ['uint', 'uint', 'uint', 'uint', 'uint', 'uint', 'bool'] }], ret);
    return { at: Number(c[0]), seat: Number(c[1]), sitId: Number(c[2]), mask: Number(c[3]), kind: Number(c[4]), amount: c[5], legal: c[6] };
  },
};

const calls = {
  getTable: (table) => A.callData(SIG.getTable, ['uint'], [table]),
  getSeat: (table, seat) => A.callData(SIG.getSeat, ['uint', 'uint'], [table, seat]),
  status: () => A.callData(SIG.status, [], []),
  sessions: (player) => A.callData(SIG.sessions, ['address'], [player]),
  clockOf: (table, handId, index, prev) => A.callData(SIG.clockOf, ['uint', 'uint', 'uint', 'bytes32'], [table, handId, index, prev]),
  domainSeparator: () => A.callData(SIG.domainSeparator, [], []),
  operator: () => A.callData(SIG.operator, [], []),
  lineupOf: (table, seats) => A.callData(SIG.lineupOf, ['uint', U8S], [table, seats]),
  owed: (player) => A.callData(SIG.owed, ['address'], [player]),
  usdc: () => A.callData(SIG.usdc, [], []),
  minBuyIn: () => A.callData(SIG.minBuyIn, [], []),
  maxBuyIn: () => A.callData(SIG.maxBuyIn, [], []),
  exitDelay: () => A.callData(SIG.exitDelay, [], []),
  noticeSeconds: () => A.callData(SIG.noticeSeconds, [], []),
  /**
   * PHASE 2: a: the Announce { table, handId, seat, seats, start, kinds, amounts, playerSeed, r, vs }; until: the last
   * second (chain time) the two dealers' Timeout signatures allow; sigs: one a dealer of the set, in its order ('0x':
   * none). Anyone may send it.
   */
  announceTimeout2: (a, until, sigs) => A.callData(SIG.announceTimeout2, [ANNOUNCE, 'uint', { arr: 'bytes' }], [[a.table, a.handId, a.seat, a.seats, a.start, a.kinds, a.amounts, a.playerSeed, a.r, a.vs], until, sigs]),
  /** a: { table, handId, start, kinds, amounts, kind, amount, r, vs }: the seat's own signed action for an announced spot. */
  answerTimeout: (a) => A.callData(SIG.answerTimeout, [ANSWER], [[a.table, a.handId, a.start, a.kinds, a.amounts, a.kind, a.amount, a.r, a.vs]]),
  leave: (table) => A.callData(SIG.leave, ['uint'], [table]),
  exit: (table, seat) => A.callData(SIG.exit, ['uint', 'uint'], [table, seat]),
  claim: () => A.callData(SIG.claim, [], []),
  dealersOf: (table) => A.callData(SIG.dealersOf, ['uint'], [table]),
  book: () => A.callData(SIG.book, [], []),
  dealerOf: (dealer) => A.callData(SIG.dealerOf, ['address'], [dealer]),
  registry: () => A.callData(SIG.registry, [], []),
  operatorOf: (signer) => A.callData(SIG.operatorOf, ['address'], [signer]),
  operatorOwner: (id) => A.callData(SIG.operatorOwner, ['bytes32'], [id]),
  isActiveSigner: (signer) => A.callData(SIG.isActiveSigner, ['address'], [signer]),
  describe: (dealer) => A.callData(SIG.describe, ['address'], [dealer]),
  /** p: the argument ConfettiPokerP2.badPieceProof makes (points as { x, y }): a false piece taken to the dealers' book. */
  proveBadPiece: (p) => A.callData(SIG.proveBadPiece, [PIECE_PROOF], [[
    p.dealer, p.deckKey, p.dealers, p.keys.map(pt), p.root, p.shufflesHash, p.deckSig, BigInt(p.index), pt(p.a), pt(p.b), p.proof, pt(p.y), p.piece, p.pieceSig,
  ]]),
};

/** Read the table contract through any eth_call function. */
function reader(ethCall, contract) {
  const call = (data) => ethCall(contract, data);
  return {
    getTable: async (table) => parse.getTable(await call(calls.getTable(table))),
    getSeat: async (table, seat) => parse.getSeat(await call(calls.getSeat(table, seat)), Number(seat)),
    status: async () => parse.status(await call(calls.status())),
    sessions: async (player) => parse.sessions(await call(calls.sessions(player))),
    clockOf: async (table, handId, index, prev) => parse.clockOf(await call(calls.clockOf(table, handId, index, prev))),
    domainSeparator: async () => A.decode(['bytes32'], await call(calls.domainSeparator()))[0],
    operator: async () => A.decode(['address'], await call(calls.operator()))[0],
    lineupOf: async (table, seats) => A.decode(['bytes32'], await call(calls.lineupOf(table, seats)))[0],
    owed: async (player) => A.decode(['uint'], await call(calls.owed(player)))[0],
    usdc: async () => A.decode(['address'], await call(calls.usdc()))[0],
    minBuyIn: async () => A.decode(['uint'], await call(calls.minBuyIn()))[0],
    maxBuyIn: async () => A.decode(['uint'], await call(calls.maxBuyIn()))[0],
    exitDelay: async () => Number(A.decode(['uint'], await call(calls.exitDelay()))[0]),
    noticeSeconds: async () => Number(A.decode(['uint'], await call(calls.noticeSeconds()))[0]),
    /** phase 2: -> { dealers: [address], setId, deckNo, proposedAt, queuedAt } */
    dealersOf: async (table) => {
      const v = A.decode([{ arr: 'address' }, 'uint', 'uint', 'uint', 'uint'], await call(calls.dealersOf(table)));
      return { dealers: v[0].map((a) => String(a).toLowerCase()), setId: Number(v[1]), deckNo: Number(v[2]), proposedAt: Number(v[3]), queuedAt: Number(v[4]) };
    },
    book: async () => String(A.decode(['address'], await call(calls.book()))[0]).toLowerCase(),
  };
}

/** Read the dealers' book (PokerDealers) through any eth_call function: a dealer's registered key, and who it is. */
function bookReader(ethCall, book) {
  const call = (data) => ethCall(book, data);
  const w = (v) => BigInt(v).toString(16).padStart(64, '0');
  return {
    /** -> the dealer's BN254 key as 0x + x + y (64 bytes of hex), the form a deck's info names it in */
    keyOf: async (dealer) => { const v = A.decode(['uint', 'uint'], await call(calls.dealerOf(dealer))); return '0x' + w(v[0]) + w(v[1]); },
    /** -> { operatorId, owner, bond, active } */
    describe: async (dealer) => {
      const d = A.decode(['uint', 'uint', 'address', 'uint'], await call(calls.dealerOf(dealer)));
      const reg = A.decode(['address'], await call(calls.registry()))[0];
      const operatorId = A.decode(['bytes32'], await ethCall(reg, calls.operatorOf(dealer)))[0];
      const owner = A.decode(['address'], await ethCall(reg, calls.operatorOwner(operatorId)))[0];
      const active = A.decode(['bool'], await ethCall(reg, calls.isActiveSigner(dealer)))[0];
      return { operatorId, owner: String(owner).toLowerCase(), bond: d[3], active };
    },
  };
}

const nums = (a) => a.map(Number);

const events = {
  HandSettled: {
    topic: A.topic('HandSettled(uint256,uint256,bytes32,uint256,uint256,uint256,uint256,uint8[],uint8[],address[],uint256[],int256[],uint256[],uint256[],uint8[])'),
    /** log: { topics, data } -> everything the event carries (the statistics an indexer reads). */
    parse(log) {
      const v = A.decode(['bytes32', 'uint', 'uint', 'uint', 'uint', U8S, U8S, { arr: 'address' }, U8S, { arr: 'int' }, U8S, U8S, U8S], log.data);
      return {
        table: BigInt(log.topics[1]), handId: BigInt(log.topics[2]), serverSeed: v[0], button: Number(v[1]), street: Number(v[2]), pot: v[3], rake: v[4],
        board: nums(v[5]), seats: nums(v[6]), players: v[7], stacksBefore: v[8], deltas: v[9], putIn: v[10], flags: nums(v[11]), shown: nums(v[12]),
      };
    },
  },
  HandSkipped: {
    topic: A.topic('HandSkipped(uint256,uint256,bytes32,uint16,uint64)'),
    parse(log) {
      const v = A.decode(['bytes32', 'uint', 'uint'], log.data);
      return { table: BigInt(log.topics[1]), handId: BigInt(log.topics[2]), serverSeed: v[0], nextRakeBps: Number(v[1]), nextRakeCap: v[2] };
    },
  },
  HandPassed: {
    topic: A.topic('HandPassed(uint256,uint256)'),
    parse: (log) => ({ table: BigInt(log.topics[1]), handId: BigInt(log.topics[2]) }),
  },
  TimeoutAnnounced: {
    topic: A.topic('TimeoutAnnounced(uint256,uint256,uint256,uint256,bytes32,bytes32,uint8[],uint8[],uint64[],uint256)'),
    parse(log) {
      const v = A.decode(['uint', 'uint', 'bytes32', 'bytes32', U8S, U8S, U8S, 'uint'], log.data);
      return {
        table: BigInt(log.topics[1]), handId: BigInt(log.topics[2]), seat: Number(v[0]), index: Number(v[1]), prev: v[2], start: v[3],
        seats: nums(v[4]), kinds: nums(v[5]), amounts: v[6], until: Number(v[7]),
      };
    },
  },
  HandVoided: {
    topic: A.topic('HandVoided(uint256,uint256)'),
    parse: (log) => ({ table: BigInt(log.topics[1]), handId: BigInt(log.topics[2]) }),
  },
  TableClosed: {
    topic: A.topic('TableClosed(uint256,uint256)'),
    parse: (log) => ({ table: BigInt(log.topics[1]), handId: BigInt(log.topics[2]) }),
  },
  TimeoutAnswered: {
    topic: A.topic('TimeoutAnswered(uint256,uint256,uint256,uint256,bytes32,uint8,uint64,bool,bytes32,bytes32)'),
    parse(log) {
      const v = A.decode(['uint', 'uint', 'bytes32', 'uint', 'uint', 'bool', 'bytes32', 'bytes32'], log.data);
      return {
        table: BigInt(log.topics[1]), handId: BigInt(log.topics[2]), seat: Number(v[0]), index: Number(v[1]), prev: v[2], kind: Number(v[3]),
        amount: v[4], legal: v[5], r: v[6], vs: v[7],
      };
    },
  },
};

/** The Hand of a `settle` transaction's input (0x hex): { table, handId, serverSeed, deals, actions }. */
function decodeSettle(input) {
  const hex = String(input).toLowerCase();
  if (hex.slice(0, 10) !== toHex(A.selector(SIG.settle))) throw new Error('not a settle');
  const [h] = A.decode([HAND], '0x' + hex.slice(10));
  return {
    table: h[0], handId: h[1], serverSeed: h[2],
    deals: h[3].map((d) => ({ seat: Number(d[0]), playerSeed: d[1], r: d[2], vs: d[3] })),
    actions: h[4].map((e) => ({ kind: Number(e[0]), amount: e[1], r: e[2], vs: e[3] })),
  };
}

/**
 * PHASE 2: the Hand2 of a PokerTable2 `settle` transaction's input: { table, handId, deals, actions, cards (255: not
 * shown), next (the next deck's commit), sigs (one a dealer) }.
 */
function decodeSettle2(input) {
  const hex = String(input).toLowerCase();
  if (hex.slice(0, 10) !== toHex(A.selector(SIG.settle2))) throw new Error('not a settle');
  const [h] = A.decode([{ tup: ['uint', 'uint', { arr: DEAL }, { arr: ENTRY }, U8S, 'bytes32', { arr: 'bytes' }] }], '0x' + hex.slice(10));
  return {
    table: h[0], handId: h[1],
    deals: h[2].map((d) => ({ seat: Number(d[0]), playerSeed: d[1], r: d[2], vs: d[3] })),
    actions: h[3].map((e) => ({ kind: Number(e[0]), amount: e[1], r: e[2], vs: e[3] })),
    cards: h[4].map(Number), next: h[5], sigs: h[6],
  };
}

module.exports = { decodeSettle2, reader, bookReader, calls, parse, events, decodeSettle, SIG, TYPES: { SEAT, TABLE, HAND, ANSWER, ANNOUNCE, DEAL, ENTRY } };

}];
// ---- poker/client/abi.js
defs[25] = [{"../lib/keccak":15}, function (module, exports, require) {
'use strict';

const { keccak256, fromHex, toHex, word, concat } = require('../lib/keccak');

const TWO256 = 1n << 256n;

function isDyn(t) {
  if (t === 'bytes') return true;
  if (typeof t === 'string') return false;
  if (t.arr) return t.n === undefined || isDyn(t.arr);
  return t.tup.some(isDyn);
}

function headSize(t) {
  if (typeof t === 'string' || isDyn(t)) return 32;
  if (t.arr) return t.n * headSize(t.arr);
  return t.tup.reduce((s, x) => s + headSize(x), 0);
}

function encTuple(types, vals) {
  if (types.length !== vals.length) throw new Error('abi: ' + vals.length + ' values for ' + types.length + ' types');
  const heads = [];
  const tails = [];
  let off = types.reduce((s, t) => s + headSize(t), 0);
  for (let i = 0; i < types.length; i++) {
    const e = enc(types[i], vals[i]);
    if (isDyn(types[i])) {
      heads.push(word(off));
      tails.push(e);
      off += e.length;
    } else {
      heads.push(e);
    }
  }
  return concat([...heads, ...tails]);
}

function enc(t, v) {
  if (t === 'uint') return word(v);
  if (t === 'int') { const x = BigInt(v); return word(x < 0n ? TWO256 + x : x); }
  if (t === 'bool') return word(v ? 1 : 0);
  if (t === 'address') {
    const b = fromHex(v);
    if (b.length !== 20) throw new Error('abi: an address is 20 bytes');
    return concat([new Uint8Array(12), b]);
  }
  if (t === 'bytes32') {
    const b = typeof v === 'string' ? fromHex(v) : v;
    if (b.length !== 32) throw new Error('abi: bytes32 is 32 bytes');
    return b;
  }
  if (t === 'bytes') {
    const b = typeof v === 'string' ? fromHex(v) : v;
    const padded = new Uint8Array(Math.ceil(b.length / 32) * 32);
    padded.set(b);
    return concat([word(b.length), padded]);
  }
  if (t.arr) {
    if (t.n !== undefined && v.length !== t.n) throw new Error('abi: wrong length of a fixed array');
    const body = encTuple(new Array(v.length).fill(t.arr), v);
    return t.n === undefined ? concat([word(v.length), body]) : body;
  }
  if (t.tup) return encTuple(t.tup, v);
  throw new Error('abi: no such type ' + t);
}

function readWord(data, at) {
  if (at + 32 > data.length) throw new Error('abi: data too short');
  let v = 0n;
  for (let k = 0; k < 32; k++) v = (v << 8n) | BigInt(data[at + k]);
  return v;
}

function decTuple(types, data, base) {
  const out = [];
  let pos = base;
  for (const t of types) {
    if (isDyn(t)) out.push(dec(t, data, base + Number(readWord(data, pos))));
    else out.push(dec(t, data, pos));
    pos += headSize(t);
  }
  return out;
}

function dec(t, data, at) {
  if (t === 'uint') return readWord(data, at);
  if (t === 'int') { const x = readWord(data, at); return x >= TWO256 / 2n ? x - TWO256 : x; }
  if (t === 'bool') return readWord(data, at) !== 0n;
  if (t === 'address') { readWord(data, at); return toHex(data.subarray(at + 12, at + 32)); }
  if (t === 'bytes32') { readWord(data, at); return toHex(data.subarray(at, at + 32)); }
  if (t === 'bytes') {
    const len = Number(readWord(data, at));
    if (at + 32 + len > data.length) throw new Error('abi: data too short');
    return toHex(data.subarray(at + 32, at + 32 + len));
  }
  if (t.arr) {
    if (t.n !== undefined) return decTuple(new Array(t.n).fill(t.arr), data, at);
    const len = Number(readWord(data, at));
    if (len > 100000) throw new Error('abi: array too long');
    return decTuple(new Array(len).fill(t.arr), data, at + 32);
  }
  if (t.tup) return decTuple(t.tup, data, at);
  throw new Error('abi: no such type ' + t);
}

/** abi.encode(values) of these types, as bytes. */
function encode(types, values) {
  return encTuple(types, values);
}

/** The values of these types in `data` (bytes or 0x hex). */
function decode(types, data) {
  return decTuple(types, typeof data === 'string' ? fromHex(data) : data, 0);
}

/** The four bytes of a function's signature, e.g. selector('getTable(uint256)'), as bytes. */
function selector(signature) {
  return fromHex(keccak256(new TextEncoder().encode(signature))).subarray(0, 4);
}

/** Calldata as 0x hex. */
function callData(signature, types, values) {
  return toHex(concat([selector(signature), encode(types, values)]));
}

/** An event's topic 0. */
function topic(signature) {
  return keccak256(new TextEncoder().encode(signature));
}

module.exports = { encode, decode, selector, callData, topic };

}];
// ---- poker/client/player.js
defs[26] = [{"./eip712":16,"./sign":1,"./seeds":17,"./hand":18,"./cards":22,"./chain":24,"./tourney":27,"./abi":25,"../lib/rules":19,"../lib/deck":23,"./p2":28,"./book2":32}, function (module, exports, require) {
'use strict';

const E = require('./eip712');
const K = require('./sign');
const { SeedChain } = require('./seeds');
const { HandView } = require('./hand');
const { CardBook, makeProof, WATCHER_SEAT } = require('./cards');
const chainLib = require('./chain');
const tourneyLib = require('./tourney');
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const A = require('./abi');
const R = require('../lib/rules');
const { commitOf, deal: dealIndexes } = require('../lib/deck');
const P2 = require('./p2');
const { PieceBook } = require('./book2');

const str = (v) => BigInt(v).toString();
const ADDR = /^0x[0-9a-fA-F]{40}$/;
const HEX32 = /^0x[0-9a-fA-F]{64}$/;

function tableIsSound(m) {
  if (!m || !Number.isSafeInteger(Number(m.table)) || !Array.isArray(m.seats) || m.seats.length > 6) return false;
  return m.seats.every((s) => s && typeof s === 'object' && Number.isInteger(s.seat) && s.seat >= 0 && s.seat < 6
    && (s.free === true || (ADDR.test(String(s.player)) && (s.key === undefined || ADDR.test(String(s.key))))));
}

class Player {
  /**
   * o: { url, pin: { chainId, contract, operator? }, ethCall, ownKey, sessionKey?, decide?, chainLength?, WebSocket?,
   *      ethLogs?, sendTransaction?, chainTime?, state?, name? }
   *   A PAGE WHOSE PLAYER'S OWN KEY LIVES IN A WALLET gives, instead of ownKey: { address, signTyped }, where
   *   signTyped(typedData) -> the wallet's 65-byte signature (eth_signTypedData_v4). The wallet is asked for exactly
   *   three kinds of message: the session (SetSession), a buy-in's or top-up's Permit, and Leave / Claim.
   *   decide(ctx) -> { kind, amount } | null   (null: do not act; the clock runs)
   *   ethLogs({ address, topics, fromBlock }) -> logs       (optional: to watch the chain for announcements)
   *   sendTransaction(to, data) -> anything                  (optional: the player's own gas: to answer a time-out on
   *                                                           chain, to leave and to take the stack with no server)
   *   chainTime() -> the latest block's time, in seconds      (optional: the chain's own clock)
   *   state: what exportState() gave an earlier page of this player (its seed chains, the deal-ins it signed)
   */
  constructor(o) {
    this.o = o;
    this.url = o.url;
    this.ethCall = async (to, data) => {
      for (let i = 0; ; i++) {
        try { return await o.ethCall(to, data); } catch (e) {
          if (i > 5 || e.data || /revert/i.test(String(e.message))) throw e;
          await nap(400 * (i + 1));
        }
      }
    };
    const pin = o.pin || {};
    if (!Number.isSafeInteger(Number(pin.chainId)) || Number(pin.chainId) <= 0 || !ADDR.test(String(pin.contract || ''))) {
      throw new Error('a Player needs pin: { chainId, contract } from the page\'s own settings (never from the server)');
    }
    if (pin.operator !== undefined && pin.operator !== null && !ADDR.test(String(pin.operator))) throw new Error('pin.operator is not an address');
    this.pin = { chainId: Number(pin.chainId), contract: String(pin.contract).toLowerCase(), operator: pin.operator ? String(pin.operator).toLowerCase() : null };
    this.phase2 = Number(pin.phase) !== 1;
    this.tourney = pin.tourney === true;
    this.domain = { chainId: this.pin.chainId, contract: this.pin.contract };
    this.read = chainLib.reader(this.ethCall, this.domain.contract);
    this.readT = this.tourney ? tourneyLib.reader(this.ethCall, this.domain.contract) : null;
    this.facts = null; // the level's facts, read from the pinned contract at the first connection
    this.ownKey = o.ownKey;
    this.address = o.ownKey ? K.addressOf(o.ownKey) : String(o.address).toLowerCase();
    this.sessionKey = o.sessionKey || K.newKey();
    this.sessionAddress = K.addressOf(this.sessionKey);
    this.decide = o.decide || null;
    this.chainLength = o.chainLength || 512;
    this.WS = o.WebSocket || globalThis.WebSocket;
    this.name = o.name || this.address.slice(0, 8);
    this.listeners = new Map();
    this.pending = new Map(); // request id -> { resolve, reject }
    this.nextId = 1;
    this.sittings = new Map(); // table -> { table, seat, sitId, chain, nextChain }
    this.hands = new Map(); // table -> the hand in play there
    this.signed = new Map(); // table:handId -> { lineup, deal }: never a second deal-in for one hand number
    for (const k of (o.state && Array.isArray(o.state.signed) ? o.state.signed : [])) {
      if (!k || !k.deal || typeof k.lineup !== 'string') continue;
      const hole = k.hole && typeof k.hole.y === 'string' && k.hole.holeKey ? { y: k.hole.y, holeKey: k.hole.holeKey } : null;
      this.signed.set(Number(k.table) + ':' + Number(k.handId), { table: Number(k.table), handId: Number(k.handId), lineup: k.lineup, deal: { seat: Number(k.deal.seat), playerSeed: k.deal.playerSeed, r: k.deal.r, vs: k.deal.vs }, view: null, played: !!k.played, hole, deck: k.deck || null });
    }
    this.loginIds = new Set(); // the ids of the logins this page sent and has no answer to yet
    this.gate = null; // the connection's gate: nothing is handled before its login is answered
    this.stats = { dealIns: 0, played: 0, neverPlayed: 0, announcements: 0, settledOk: 0, falseCards: [], violations: [], falsePieces: [], opened: 0, voids: 0 };
    this.ended = new Map(); // table -> the hand that ended there last (phase 2), until the next deal: for showing cards
    this.decks = new Map(); // table:handId -> the deck info of a hand this page followed (for auditDeck and a report)
    this.mute = false; // true: stop answering (the clock runs out)
    this.inbox = Promise.resolve();
    this.closed = false;
    this.ws = null;
    this.snapshots = new Map();
  }

  /**
   * A signature of the player's OWN key: made here when the key is held (a bot, a test), else asked of the wallet
   * (o.signTyped) and checked to be this player's before it is used.
   */
  async ownSign(digest, type, domain, message) {
    if (this.ownKey) return K.sign(digest, this.ownKey);
    if (!this.o.signTyped) throw new Error('no key of the player\'s own and no wallet to ask');
    const g = K.fromWallet(await this.o.signTyped(E.typedData(type, domain, message)));
    if (!K.sameAddress(K.recover65(digest, g.sig), this.address)) throw Object.assign(new Error('the wallet signed with another account'), { code: 'wrong_account' });
    return g;
  }

  on(name, fn) {
    if (!this.listeners.has(name)) this.listeners.set(name, []);
    this.listeners.get(name).push(fn);
    return this;
  }

  emit(name, arg) {
    for (const fn of this.listeners.get(name) || []) { try { fn(arg); } catch (e) { /* a listener's own trouble */ } }
  }

  violation(what, detail) {
    this.stats.violations.push({ what, detail });
    this.emit('violation', { what, detail });
  }


  async connect() {
    this.closed = false;
    this.replaced = false;
    for (const h of this.hands.values()) h.acting = -1; // after a reconnect an action that was on its way is signed again
    const ws = new this.WS(this.url);
    this.ws = ws;
    const gate = { open: false, id: null, welcomed: false, dropped: 0 };
    this.gate = gate;
    const welcome = await new Promise((resolve, reject) => {
      const fail = () => reject(Object.assign(new Error('no connection to the poker server'), { code: 'closed' }));
      ws.addEventListener('error', fail);
      ws.addEventListener('close', fail);
      ws.addEventListener('message', (ev) => {
        let m;
        try { m = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString()); } catch (e) { return; }
        if (!m || typeof m !== 'object') return;
        if (!gate.welcomed) { if (m.t === 'welcome') { gate.welcomed = true; resolve(m); } return; }
        if (m.t === 'welcome') return; // (one welcome a connection)
        if (!gate.open) {
          if (!((m.t === 'ok' || m.t === 'error') && gate.id !== null && m.id === gate.id)) { gate.dropped += 1; return; }
          gate.open = true;
        }
        this.inbox = this.inbox.then(() => this.onMessage(m)).catch((e) => this.violation('handler', String(e && e.message || e)));
      });
    });
    const refuse = (why) => {
      this.closed = true; // (no coming back to a server that is not the site's)
      try { ws.close(); } catch (e) { /* closed */ }
      const err = Object.assign(new Error('this server is not the one this page was set up for: ' + why), { code: 'wrong_server' });
      this.emit('wrong_server', err);
      return err;
    };
    const c = welcome.config;
    if (!c || typeof c !== 'object' || !HEX32.test(String(welcome.challenge || ''))) throw refuse('its welcome cannot be read');
    if (Number(c.chainId) !== this.pin.chainId || String(c.contract).toLowerCase() !== this.pin.contract) throw refuse('it names another contract or chain');
    if (this.pin.operator && c.operator !== undefined && String(c.operator).toLowerCase() !== this.pin.operator) throw refuse('it names another operator');
    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      for (const p of this.pending.values()) p.reject(Object.assign(new Error('the connection closed'), { code: 'closed' }));
      this.pending.clear();
      this.loginIds.clear();
      this.loggedIn = false;
      this.emit('close');
      if (!this.closed && this.o.reconnect) this.reconnectSoon();
    });
    if (!this.facts && this.tourney) {
      const [operator, usdc, noticeSeconds, book] = await Promise.all([this.read.operator(), this.read.usdc(), this.read.noticeSeconds(), this.read.book()]);
      this.facts = { operator, smallBlind: 0n, bigBlind: 0n, usdc, minBuyIn: 0n, maxBuyIn: 0n, exitDelay: 10800, noticeSeconds, book };
    }
    if (!this.facts) {
      const [operator, st, usdc, minBuyIn, maxBuyIn, exitDelay, noticeSeconds] = await Promise.all([
        this.read.operator(), this.read.status(), this.read.usdc(), this.read.minBuyIn(), this.read.maxBuyIn(), this.read.exitDelay(), this.read.noticeSeconds(),
      ]);
      this.facts = { operator, smallBlind: st.smallBlind, bigBlind: st.bigBlind, usdc, minBuyIn, maxBuyIn, exitDelay, noticeSeconds };
      if (this.phase2) this.facts.book = await this.read.book();
    }
    if (this.phase2) {
      this.bookDomain = { chainId: this.pin.chainId, contract: this.facts.book };
      this.readBook = chainLib.bookReader(this.ethCall, this.facts.book);
    }
    const f = this.facts;
    if (this.pin.operator && f.operator !== this.pin.operator) throw refuse('the chain names another operator than this page was given');
    this.operator = f.operator;
    this.smallBlind = f.smallBlind;
    this.bigBlind = f.bigBlind;
    this.minBuyIn = f.minBuyIn;
    this.maxBuyIn = f.maxBuyIn;
    this.exitDelay = f.exitDelay;
    this.noticeSeconds = f.noticeSeconds;
    const td = c.tokenDomain && typeof c.tokenDomain === 'object' ? c.tokenDomain : {};
    this.config = {
      ...c, chainId: this.pin.chainId, contract: this.pin.contract, operator: f.operator, usdc: f.usdc,
      smallBlind: f.smallBlind.toString(), bigBlind: f.bigBlind.toString(), minBuyIn: f.minBuyIn.toString(), maxBuyIn: f.maxBuyIn.toString(),
      noticeSeconds: f.noticeSeconds, exitDelaySeconds: f.exitDelay,
      tokenDomain: { name: String(td.name === undefined ? 'USDC' : td.name), version: String(td.version === undefined ? '2' : td.version), chainId: this.pin.chainId, verifyingContract: f.usdc },
    };
    if (this.ws !== ws || ws.readyState !== 1) throw Object.assign(new Error('the connection closed'), { code: 'closed' });
    this.challenge = welcome.challenge;
    try {
      await this.login(gate);
    } catch (e) {
      if (e.code !== 'bad_login') throw e;
      this.loggedIn = false; // no session on chain yet: ensureSession, then login again
    }
    return this;
  }

  /** The connection dropped (o.reconnect): come back, as a page does; the server then sends the hand in play again. */
  reconnectSoon() {
    if (this.reconnecting || this.closed) return;
    this.reconnecting = true;
    const again = async () => {
      if (this.closed) { this.reconnecting = false; return; }
      try {
        await this.connect();
        this.reconnecting = false;
        this.emit('reconnected');
      } catch (e) {
        setTimeout(again, this.o.reconnectMs || 500);
      }
    };
    setTimeout(again, this.o.reconnectMs || 500);
  }

  /**
   * The seats the server says I hold (the answer to login). A PAGE THAT WAS RELOADED has its keys and, when it kept
   * them (`state`), its seed chains; it has no memory of the table. A seat it finds here and has no chain for gets a
   * new chain (a reseed needs only the seat's key); the hand in play is sent again by the server and needs no chain.
   */
  adoptSeats(seats) {
    for (const s of seats) {
      if (!s || !Number.isSafeInteger(s.table) || !Number.isInteger(s.seat) || s.seat < 0 || s.seat > 5 || !Number.isSafeInteger(s.sitId)) continue;
      const have = this.sittings.get(s.table);
      if (have && (have.sitId === null || have.sitId === s.sitId) && have.seat === s.seat) { have.sitId = s.sitId; continue; }
      const kept = (this.o.state && this.o.state.sittings || []).find((k) => k.table === s.table && k.sitId === s.sitId);
      const sitting = { table: s.table, seat: s.seat, sitId: s.sitId, chain: kept ? SeedChain.fromJSON(kept.chain) : null, nextChain: null };
      this.sittings.set(s.table, sitting);
      if (!sitting.chain) setTimeout(() => { if (!this.closed && this.sittings.get(s.table) === sitting && !sitting.chain) this.reseed(s.table).catch((e) => this.emit('error', e)); }, 300);
    }
  }

  /** What a page keeps (in its own storage) to come back after a reload: the seed chains of its sittings. SECRET. */
  exportState() {
    return {
      sittings: [...this.sittings.values()].filter((s) => s.chain && s.sitId !== null).map((s) => ({ table: s.table, seat: s.seat, sitId: s.sitId, chain: s.chain.toJSON() })),
      signed: [...this.signed.values()].map((r) => ({ table: r.table, handId: r.handId, lineup: r.lineup, deal: { seat: r.deal.seat, playerSeed: r.deal.playerSeed, r: r.deal.r, vs: r.deal.vs }, played: !!r.played, hole: r.hole || undefined, deck: r.deck || undefined })),
    };
  }

  async login(gate) {
    const g = K.sign(E.loginDigest(this.domain, { player: this.address, challenge: this.challenge }), this.sessionKey);
    const id = this.nextId;
    this.loginIds.add(id);
    if (gate) gate.id = id;
    try {
      await this.request({ t: 'login', player: this.address, r: g.r, vs: g.vs });
    } finally {
      this.loginIds.delete(id);
    }
    this.loggedIn = true;
  }

  close() {
    this.closed = true;
    if (this.ws) { try { this.ws.close(); } catch (e) { /* closed */ } }
  }

  send(m) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(m, (k, v) => (typeof v === 'bigint' ? v.toString() : v)));
  }

  request(m) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.send({ ...m, id });
    });
  }

  now() {
    return Math.floor(Date.now() / 1000);
  }


  /** Name the session key on chain (signed by the player's own key, brought by the server) when it is not the one. */
  async ensureSession(maxStakeTotal, seconds = 43200) {
    const s = await this.read.sessions(this.address);
    if (!(s.key === this.sessionAddress && s.expiry > this.now() + 600 && s.stakeLeft >= BigInt(maxStakeTotal))) {
      const m = { player: this.address, key: this.sessionAddress, expiry: str(this.now() + seconds), maxStakeTotal: str(maxStakeTotal), nonce: str(s.sigNonce), deadline: str(this.now() + 3600) };
      await this.request({ t: 'set_session', msg: m, sig: (await this.ownSign(E.setSessionDigest(this.domain, m), 'SetSession', this.domain, m)).sig });
    }
    if (!this.loggedIn) await this.login();
  }

  async tokenNonce() {
    const ret = await this.ethCall(this.facts.usdc, A.callData('nonces(address)', ['address'], [this.address]));
    return A.decode(['uint'], ret)[0];
  }

  async permitFor(value) {
    const m = { owner: this.address, spender: this.domain.contract, value: str(value), nonce: await this.tokenNonce(), deadline: str(this.now() + 3600) };
    const g = await this.ownSign(E.permitDigest(this.config.tokenDomain, m), 'Permit', this.config.tokenDomain, m);
    return { value: m.value, deadline: m.deadline, v: g.v, r: g.r, s: g.s };
  }

  /**
   * Take a seat: the server names the table and the seat; the buy-in is signed by the session key and carries the
   * tip of a FRESH seed chain (MUST 9). opts.permit: also sign the token's permit (no approve transaction needed).
   */
  async sit(amount, opts = {}) {
    if (this.buyingIn) throw Object.assign(new Error('a buy-in is on its way'), { code: 'already_sitting' });
    this.buyingIn = true;
    try { return await this.sitOnce(amount, opts); } finally { this.buyingIn = false; }
  }

  async sitOnce(amount, opts) {
    const permit = opts.permit ? await this.permitFor(opts.permitValue || amount) : null;
    const r = await this.request({ t: 'reserve', table: opts.table, seat: opts.seat }); // nothing named: the Play key's table
    const chain = SeedChain.random(opts.chainLength || this.chainLength);
    const s = await this.read.sessions(this.address);
    const msg = { player: this.address, table: str(r.table), seat: r.seat, amount: str(amount), seedCommit: chain.tip, nonce: str(s.nonce), deadline: str(this.now() + 3600) };
    const req = { t: 'sit', msg, sig: K.sign(E.sitDigest(this.domain, msg), this.sessionKey).sig };
    if (permit) req.permit = permit;
    if (opts.out) req.out = true;
    if (this.sittings.has(r.table)) throw Object.assign(new Error('seated there already'), { code: 'already_seated' });
    const sitting = { table: r.table, seat: r.seat, sitId: null, chain, nextChain: null };
    this.sittings.set(r.table, sitting); // before the answer: the first deal-in request may come right behind it
    let out;
    try {
      out = await this.request(req);
    } catch (e) {
      if (await this.buyInLanded(sitting, e).catch(() => false)) { this.emit('seated', sitting); return sitting; }
      if (this.sittings.get(r.table) === sitting) this.sittings.delete(r.table);
      throw e;
    }
    sitting.sitId = out.sitId;
    await this.attach(sitting);
    this.emit('seated', sitting);
    return sitting;
  }

  /** Whether a buy-in whose answer was an error took its seat after all (the seat holds this sitting's fresh commit). */
  async buyInLanded(sitting, err) {
    const late = err && ['closed', 'chain_timeout', 'chain_rpc', 'server_error'].includes(err.code);
    for (let i = 0; i < (late ? 6 : 1); i++) {
      if (i) await nap(1500);
      const seat = await this.read.getSeat(sitting.table, sitting.seat);
      if (seat.taken && seat.player === this.address && String(seat.seedCommit).toLowerCase() === String(sitting.chain.tip).toLowerCase()) {
        return !!await this.attach(sitting);
      }
    }
    return false;
  }

  /** Tie the sitting's chain to what the chain holds for the seat. */
  async attach(sitting) {
    const seat = await this.read.getSeat(sitting.table, sitting.seat);
    if (!seat.taken || seat.player !== this.address) return null;
    sitting.sitId = seat.sitId;
    if (!sitting.chain || !sitting.chain.attach(seat.seedCommit, seat.seedHand)) {
      if (sitting.nextChain && sitting.nextChain.attach(seat.seedCommit, seat.seedHand)) {
        sitting.chain = sitting.nextChain;
        sitting.nextChain = null;
      } else {
        return null;
      }
    }
    return seat;
  }

  async topUp(table, amount, opts = {}) {
    const s = await this.read.sessions(this.address);
    const msg = { player: this.address, table: str(table), amount: str(amount), nonce: str(s.nonce), deadline: str(this.now() + 3600) };
    const req = { t: 'topup', msg, sig: K.sign(E.topUpDigest(this.domain, msg), this.sessionKey).sig };
    if (opts.permit) req.permit = await this.permitFor(amount);
    return this.request(req);
  }

  /**
   * A new seed chain for the seat (MUST 9: fresh randomness), signed over the commit it replaces.
   * WHICH COMMIT. The server brings a reseed only between hands, and the message names the commit the seat holds AT
   * THAT MOMENT. A seat that is dealt into the hand in play will hold its seed of that hand once it is settled, so
   * that is the commit to sign over; a seat that is in no hand signs over the commit it holds now. When the guess
   * turns out wrong (the hand was skipped, or a deal began meanwhile) the server answers stale_commit and nothing
   * was sent to the chain: the message is made again.
   */
  async reseed(table) {
    table = Number(table);
    const sitting = this.sittings.get(table);
    if (!sitting || sitting.reseeding) return null;
    sitting.reseeding = true;
    try {
      for (let attempt = 0; ; attempt++) {
        const st = await this.read.getTable(table);
        const seat = st.seats[sitting.seat];
        if (!seat.taken || seat.player !== this.address || this.sittings.get(table) !== sitting) return null;
        const dealt = this.signed.get(table + ':' + st.table.handId);
        const hand = this.hands.get(table); // (a reloaded page knows its deal-in from the hand the server sent again)
        const inPlay = hand && hand.me >= 0 && Number(hand.view.handId) === st.table.handId ? hand.view.deals[hand.me].playerSeed : null;
        const oldCommit = dealt ? dealt.deal.playerSeed : (inPlay || seat.seedCommit);
        const fresh = SeedChain.random(this.chainLength);
        sitting.nextChain = fresh;
        const msg = { player: this.address, table: str(table), sitId: seat.sitId, oldCommit, seedCommit: fresh.tip, deadline: str(this.now() + 3600) };
        try {
          const out = await this.request({ t: 'reseed', msg, sig: K.sign(E.reseedDigest(this.domain, msg), this.sessionKey).sig });
          await this.attach(sitting);
          this.emit('reseeded', { table, seedHand: out.seedHand });
          return out;
        } catch (e) {
          if (e.code !== 'stale_commit' || attempt >= 12) throw e;
          await nap(50 + 50 * attempt); // (a deal is starting: after my deal-in I know)
        }
      }
    } finally {
      sitting.reseeding = false;
    }
  }


  /** The blinds and the rules a hand of `table` is played with: a cash room's own, or a tournament table's for its pending hand, FROM THE CHAIN. */
  async handTerms(table) {
    if (!this.tourney) return { smallBlind: this.smallBlind, bigBlind: this.bigBlind };
    const b = await this.readT.blindsOf(table);
    return { smallBlind: b.smallBlind, bigBlind: b.bigBlind, rules: 'T' };
  }

  /**
   * ENTER A LEVEL'S QUEUE: the session key signs Enter(player, level, amount, seedCommit, nonce, deadline) with the
   * price READ FROM THE CHAIN (buy-in + fee: the whole amount paid) and the tip of a fresh seed chain; the server brings
   * it, the contract names the table and the seat, and the entry that fills the queue starts the tournament.
   * opts.permit: also sign the token's permit (no approve transaction). Resolves the sitting, with `tourney`, `entered`,
   * `seats` and `started`.
   */
  async enter(level, opts = {}) {
    if (!this.tourney) throw Object.assign(new Error('not a tournament room'), { code: 'not_tourney' });
    if (this.buyingIn) throw Object.assign(new Error('an entry is on its way'), { code: 'already_sitting' });
    this.buyingIn = true;
    try {
      const L = await this.readT.levelOf(level);
      if (!L.version) throw Object.assign(new Error('no such level'), { code: 'NoSuchLevel' });
      const permit = opts.permit ? await this.permitFor(opts.permitValue || L.price) : null;
      const chain = SeedChain.random(opts.chainLength || this.chainLength);
      const s = await this.read.sessions(this.address);
      const msg = { player: this.address, level: str(level), amount: str(L.price), seedCommit: chain.tip, nonce: str(s.nonce), deadline: str(this.now() + 3600) };
      const req = { t: 'enter', msg, sig: K.sign(E.enterDigest(this.domain, msg), this.sessionKey).sig };
      if (permit) req.permit = permit;
      let out;
      try {
        out = await this.request(req);
      } catch (e) {
        out = await this.entryLanded(chain, e).catch(() => null);
        if (!out) throw e;
      }
      const sitting = { table: out.table, seat: out.seat, sitId: out.sitId, chain, nextChain: null, tourney: out.tourney, level: Number(level) };
      this.sittings.set(out.table, sitting);
      await this.attach(sitting);
      this.emit('seated', sitting);
      return { ...sitting, entered: out.entered, seats: out.seats || L.seats, started: !!out.started, tx: out.tx, price: L.price };
    } finally {
      this.buyingIn = false;
    }
  }

  /** Whether an entry whose answer was an error took a seat after all: the seat that holds this entry's fresh commit (the newest tables are looked at). */
  async entryLanded(chain, err) {
    const late = err && ['closed', 'chain_timeout', 'chain_rpc', 'server_error'].includes(err.code);
    for (let i = 0; i < (late ? 6 : 1); i++) {
      if (i) await nap(1500);
      const last = (await this.readT.room()).lastTable;
      for (let table = last; table >= Math.max(1, last - 5); table--) {
        const st = await this.read.getTable(table);
        const seat = st.seats.find((s) => s.taken && s.player === this.address && String(s.seedCommit).toLowerCase() === String(chain.tip).toLowerCase());
        if (seat) return { table, seat: seat.seat, sitId: seat.sitId, tourney: (await this.readT.tableOf(table)).tourney };
      }
    }
    return null;
  }

  /**
   * LEAVE A QUEUE before it started: the seat's key signs LeaveQueue(table, sitting, deadline), the server brings it,
   * and buy-in and fee come back to the player's wallet in full. (With no server: `leaveQueueOnChain`.)
   */
  async leaveQueue(table) {
    table = Number(table);
    const sitting = this.sittings.get(table);
    if (!sitting) throw Object.assign(new Error('no seat at that table'), { code: 'NotSeated' });
    const seat = await this.read.getSeat(table, sitting.seat);
    if (!seat.taken || seat.player !== this.address) throw Object.assign(new Error('no seat at that table'), { code: 'NotSeated' });
    const deadline = str(this.now() + 3600);
    const sig = K.sign(E.leaveQueueDigest(this.domain, { table, sitId: seat.sitId, deadline }), this.sessionKey).sig;
    const out = await this.request({ t: 'leave_queue', table, seat: sitting.seat, deadline, sig });
    await this.checkSeat(table);
    return out;
  }

  /** `leaveQueue(table)` as the player's own transaction: needs no server, and no signature but the transaction's. */
  leaveQueueOnChain(table) { return this.ownTransaction(tourneyLib.calls.leaveQueue(table)); }

  /**
   * "I AM HERE" for the table's pending hand (read from the chain): the seat's key signs Here(table, hand, sitting). It
   * cancels an away notice that runs against the seat; opts.force: bring an away seat's return on chain too.
   */
  async here(table, opts = {}) {
    table = Number(table);
    const sitting = this.sittings.get(table);
    if (!sitting) return null;
    const st = await this.read.getTable(table);
    const seat = st.seats[sitting.seat];
    if (!seat.taken || seat.player !== this.address) return null;
    const g = K.sign(E.hereDigest(this.domain, { table, handId: st.table.handId, sitId: seat.sitId }), this.sessionKey);
    return this.request({ t: 'here', table, handId: st.table.handId, r: g.r, vs: g.vs, force: opts.force === true ? true : undefined });
  }

  /** `here` as the player's own transaction (the server is silent or will not carry it): once a tournament for a return. */
  async hereOnChain(table) {
    const sitting = this.sittings.get(Number(table));
    if (!sitting) throw Object.assign(new Error('no seat at that table'), { code: 'NotSeated' });
    const st = await this.read.getTable(table);
    return this.ownTransaction(tourneyLib.calls.here(table, sitting.seat, st.table.handId));
  }

  /**
   * An away notice was announced against a seat (two dealers signed that it gave no deal-in). When it is mine, it is
   * true on chain and this page is playing, the page answers at once: the notice is cancelled and the seat is dealt.
   */
  async onAwayAnnounced(m) {
    this.emit('away_announced', m);
    const sitting = this.sittings.get(m.table);
    if (!this.tourney || !sitting || sitting.seat !== Number(m.seat) || this.mute || this.o.autoHere === false) return;
    const key = m.table + ':' + m.handId;
    if (sitting.hereFor === key) return;
    const n = await this.readT.noticeOf(m.table, sitting.seat);
    if (n.handId !== Number(m.handId) || n.at === 0 || n.answeredHand === n.handId) return; // (no notice the chain shows, or one that cannot be answered)
    sitting.hereFor = key;
    try { await this.here(m.table); } catch (e) { this.emit('error', e); }
  }

  /** The contract moved my seat to another table of the tournament (its own rule): the chain says where I sit now. */
  async onMoved(m) {
    const sitting = this.sittings.get(m.table);
    if (!this.tourney || !sitting) return;
    const seat = await this.read.getSeat(m.toTable, m.toSeat);
    if (!seat.taken || seat.player !== this.address || (sitting.sitId !== null && seat.sitId !== sitting.sitId)) return;
    this.sittings.delete(m.table);
    const now = { ...sitting, table: Number(m.toTable), seat: Number(m.toSeat), sitId: seat.sitId };
    this.sittings.set(now.table, now);
    if (now.chain) now.chain.attach(seat.seedCommit, seat.seedHand);
    this.emit('moved', { from: Number(m.table), table: now.table, seat: now.seat, sitId: now.sitId });
  }

  /** Leave a table: the player's own key signs where the stack goes (himself unless `to`). */
  async leave(table, to) {
    const s = await this.read.sessions(this.address);
    const msg = { player: this.address, table: str(table), to: to || this.address, nonce: str(s.sigNonce), deadline: str(this.now() + 3600) };
    const out = await this.request({ t: 'leave', msg, sig: (await this.ownSign(E.leaveDigest(this.domain, msg), 'Leave', this.domain, msg)).sig });
    const sitting = this.sittings.get(Number(table));
    if (sitting) sitting.leaving = true;
    return out;
  }

  async holdLeave(table, days = 7) {
    if (!this.config || this.config.autocash !== true) throw Object.assign(new Error('no auto cash-out here'), { code: 'autocash_off' });
    const s = await this.read.sessions(this.address);
    const msg = { player: this.address, table: str(table), to: this.address, nonce: str(s.sigNonce), deadline: str(this.now() + days * 86400) };
    const sig = (await this.ownSign(E.leaveDigest(this.domain, msg), 'Leave', this.domain, msg)).sig;
    return this.request({ t: 'hold_leave', table: Number(table), msg, sig });
  }

  bye(table) { this.send({ t: 'bye', table: Number(table) }); }


  async chainNow() {
    if (this.o.chainTime) return Number(await this.o.chainTime());
    return this.now();
  }

  ownTransaction(data) {
    if (!this.o.sendTransaction) throw Object.assign(new Error('no sendTransaction: this needs a transaction of the player\'s own'), { code: 'no_wallet' });
    return this.o.sendTransaction(this.domain.contract, data);
  }

  async exitInfo(table) {
    const [st, chainNow, exitDelay] = await Promise.all([this.read.getTable(table), this.chainNow(), this.exitDelay === undefined ? this.read.exitDelay() : this.exitDelay]);
    const seat = st.seats.find((x) => x.taken && x.player === this.address);
    if (!seat) return { seated: false, seat: -1, stack: 0n, leaving: false, exitAt: 0, exitDelay, chainNow, open: false };
    const leaving = seat.leaveAt !== 0;
    return { seated: true, seat: seat.seat, sitId: seat.sitId, stack: seat.stack, key: seat.key, leaving, exitAt: seat.leaveAt, exitDelay, chainNow, open: leaving && chainNow >= seat.leaveAt };
  }

  async leaveOnChain(table) {
    const out = await this.ownTransaction(chainLib.calls.leave(table));
    const sitting = this.sittings.get(Number(table));
    if (sitting) sitting.leaving = true;
    return out;
  }

  async exitOnChain(table) {
    const info = await this.exitInfo(table);
    if (!info.seated) throw Object.assign(new Error('no seat at that table'), { code: 'NotSeated' });
    return this.ownTransaction(chainLib.calls.exit(table, info.seat));
  }

  /** Collect a payout the token refused earlier (`owed` on chain): the player's own key signs where it goes. */
  async claim(to) {
    const s = await this.read.sessions(this.address);
    const msg = { player: this.address, to: to || this.address, nonce: str(s.sigNonce), deadline: str(this.now() + 3600) };
    return this.request({ t: 'claim', msg, sig: (await this.ownSign(E.claimDigest(this.domain, msg), 'Claim', this.domain, msg)).sig });
  }

  sitOut(table) {
    const s = this.sittings.get(Number(table));
    if (s) s.askedOut = true;
    return this.request({ t: 'sit_out', table });
  }

  sitIn(table) {
    const s = this.sittings.get(Number(table));
    if (s) s.askedOut = false;
    return this.request({ t: 'sit_in', table });
  }

  /**
   * o.autoSitIn (a bot; a page shows an "I am back" key instead): the server sat my seat out (a missed deal-in, a
   * time-out) and I did not ask for it: say that I am back, as soon as the server takes it.
   */
  comeBack(m) {
    if (!this.o.autoSitIn || this.mute) return;
    const sitting = this.sittings.get(m.table);
    if (!sitting || sitting.askedOut || sitting.comingBack || sitting.leaving) return;
    const seat = m.seats[sitting.seat];
    if (!seat || seat.free || seat.sitId !== sitting.sitId || !seat.out) return;
    sitting.comingBack = true;
    const again = () => {
      if (this.closed || this.sittings.get(m.table) !== sitting || sitting.askedOut) { sitting.comingBack = false; return; }
      this.request({ t: 'sit_in', table: m.table }).then(() => { sitting.comingBack = false; }, (e) => {
        if (e.code === 'too_soon') setTimeout(again, Math.min(5000, Math.max(200, Number(e.retryMs) || 1000))); else sitting.comingBack = false;
      });
    };
    setTimeout(again, 200);
  }
  watch(table) { return this.request({ t: 'watch', table }); }


  async onMessage(m) {
    if (m.t === 'ok' || m.t === 'error') {
      if (m.t === 'ok' && this.loginIds.has(m.id)) this.adoptSeats(Array.isArray(m.seats) ? m.seats : []); // before anything that follows the answer
      const p = this.pending.get(m.id);
      if (p) {
        this.pending.delete(m.id);
        if (m.t === 'ok') p.resolve(m); else p.reject(Object.assign(new Error(m.message), { code: m.code, retryMs: m.retryMs }));
      } else if (m.t === 'error') {
        this.emit('error', m);
      }
      return;
    }
    switch (m.t) {
      case 'table':
        if (!tableIsSound(m)) { this.violation('table', 'a table whose seats cannot be read (a player that is not an address)'); break; }
        this.snapshots.set(m.table, m); this.emit('table', m); this.comeBack(m); break;
      case 'replaced':
        this.replaced = true;
        this.closed = true;
        this.emit('replaced', m);
        try { this.ws.close(); } catch (e) { /* closed */ }
        break;
      case 'dealin_request': await this.onDealInRequest(m); break;
      case 'hand_start': await this.onHandStart(m); break;
      case 'cards': this.onCards(m); break;
      case 'hole': await this.onHole(m); break;
      case 'open': await this.onOpen(m); break;
      case 'void': this.onVoid(m); break;
      case 'action': await this.onAction(m); break;
      case 'turn': this.onTurn(m).catch((e) => this.violation('turn', String(e && e.message || e))); break; // not awaited: a slow decision holds nothing up
      case 'timeout_announced': this.onAnnounced(m); break;
      case 'hand_end': this.emit('hand_end', m); break;
      case 'settled': await this.onSettled(m); break;
      case 'shown': this.onShown(m); break;
      case 'hand_skipped': await this.onSkipped(m); break;
      case 'unseated': await this.checkSeat(m.table); break;
      case 'reseed_needed': this.reseed(m.table).catch((e) => this.emit('error', e)); break;
      case 'away_announced': this.onAwayAnnounced(m).catch((e) => this.violation('away', String(e && e.message || e))); break; // (not awaited: it answers on its own)
      case 'moved': await this.onMoved(m); break;
      default: this.emit(m.t, m);
    }
  }

  /**
   * MUST 9 + 10: the server asks for a deal-in. Everything signed is read from the chain here: the pending hand
   * number, the commit, every seat of the line-up. One deal-in a hand number, ever.
   */
  async onDealInRequest(m) {
    const sitting = this.sittings.get(m.table);
    if (!sitting || this.mute) return;
    const key = m.table + ':' + m.handId;
    const st = await this.readTableAt(m.table, Number(m.handId));
    if (!st) { this.emit('chain_unread', { table: m.table, handId: Number(m.handId) }); return undefined; }
    const refuse = (why) => { this.violation('dealin_request', why); };
    if (st.table.handId !== Number(m.handId)) return refuse('the chain\'s pending hand is ' + st.table.handId + ', the server asked for ' + m.handId);
    this.sweepSigned(m.table, st.table.handId);
    const numbers = m.seats.map((s) => Number(s.seat));
    const seats = numbers.map((n) => st.seats[n]);
    if (seats.some((s) => !s || !s.taken)) return refuse('a seat of the line-up is empty on chain');
    const mine = st.seats[sitting.seat];
    if (!mine.taken || mine.player !== this.address || !numbers.includes(sitting.seat)) return refuse('my seat is not in the line-up');
    sitting.sitId = mine.sitId;
    const view = new HandView({
      domain: this.domain, table: m.table, handId: st.table.handId, commit: st.table.commit, ...(await this.handTerms(m.table)),
      rakeBps: st.table.rakeBps, rakeCap: st.table.rakeCap, lastButton: st.table.lastButton, seats,
    });
    const before = this.signed.get(key);
    if (before) {
      if (before.lineup !== view.lineup) return refuse('a second deal-in for hand ' + m.handId + ' with another line-up was asked for');
      if (this.phase2 && before.deck && m.deck && String(m.deck.commit).toLowerCase() !== String(before.deck.commit).toLowerCase()) return refuse('a second deal-in for hand ' + m.handId + ' over another deck was asked for');
      this.send({ t: 'dealin', table: m.table, handId: m.handId, playerSeed: before.deal.playerSeed, r: before.deal.r, vs: before.deal.vs, holeKey: before.hole ? before.hole.holeKey : undefined });
      return undefined;
    }
    let deck = null;
    if (this.phase2) {
      try { deck = await this.checkDeck(m.table, st.table.commit, m.deck); } catch (e) { return refuse('the deck is not the one the chain names: ' + (e.code || e.message)); }
    }
    if (!sitting.chain || !sitting.chain.attach(mine.seedCommit, mine.seedHand)) {
      if (!(await this.attach(sitting))) {
        if (sitting.chain) return refuse('the seat\'s commit on chain is not of my chain');
        this.send({ t: 'dealin_decline', table: m.table, handId: m.handId });
        this.reseed(m.table).catch((e) => this.emit('error', e));
        return undefined;
      }
    }
    if (sitting.chain.needsReseed(st.table.handId, mine.seedHand)) {
      this.send({ t: 'dealin_decline', table: m.table, handId: m.handId });
      this.reseed(m.table).catch((e) => this.emit('error', e));
      return undefined;
    }
    const deal = view.signDealIn(sitting.seat, sitting.chain.seedFor(st.table.handId), this.sessionKey);
    let hole = null;
    if (this.phase2) {
      const hk = P2.makeHoleKey(this.domain, m.table, st.table.handId, mine.sitId, this.sessionKey);
      hole = { y: '0x' + hk.y.toString(16), holeKey: { Y: hk.Y, r: hk.r, vs: hk.vs, proof: hk.proof } };
    }
    this.signed.set(key, { table: m.table, handId: Number(m.handId), lineup: view.lineup, deal, view, played: false, hole, deck });
    this.stats.dealIns += 1;
    this.emit('signed', { table: m.table, handId: Number(m.handId) }); // (a page writes its state down NOW, before the deal-in leaves)
    if (this.o.holdDealIn) await this.o.holdDealIn(m); // (tests: a seat that is slow to answer)
    this.send({ t: 'dealin', table: m.table, handId: m.handId, playerSeed: deal.playerSeed, r: deal.r, vs: deal.vs, holeKey: hole ? hole.holeKey : undefined });
    return undefined;
  }

  /**
   * PHASE 2: a deck's info against the chain: the table's dealing set and deck number (PokerTable2.dealersOf), every
   * dealer's key (PokerDealers.keyOf), the table's pending commit, and every dealer's signature over it.
   */
  async checkDeck(table, commit, info) {
    if (!info || typeof info !== 'object' || !Array.isArray(info.dealers) || !Array.isArray(info.keys)) throw Object.assign(new Error('no deck'), { code: 'NoDeck' });
    const set = await this.read.dealersOf(table);
    const keys = await Promise.all(set.dealers.map((d) => this.readBook.keyOf(d)));
    if (!Array.isArray(info.attestations) || info.attestations.length !== set.dealers.length) throw Object.assign(new Error('the deck is not signed by every dealer'), { code: 'DeckNotSigned' });
    P2.checkDeckInfo(info, { chainId: this.pin.chainId, tableContract: this.pin.contract, table, deckNo: set.deckNo, commit, dealers: set.dealers, keys });
    return info;
  }

  /**
   * MUST 11, the count: a deal-in I signed (so my seed of that hand is shown) for a hand number the chain has gone
   * past without my hearing of its end (the server was away, or said nothing): it was never played.
   */
  sweepSigned(table, pendingHandId) {
    for (const [key, rec] of this.signed) {
      if (rec.table !== table || rec.handId >= pendingHandId) continue;
      this.signed.delete(key);
      const hand = this.hands.get(table);
      if (hand && Number(hand.view.handId) === rec.handId) this.hands.delete(table);
      if (rec.played) { this.emit('end_not_heard', { table, handId: rec.handId }); continue; }
      this.stats.neverPlayed += 1;
      this.emit('never_played', { table, handId: rec.handId });
    }
  }

  /** MUST 10: the hand's deal-ins, each checked against the chain's seat (seed chain and key), and `start` computed here. */
  async onHandStart(m) {
    const sitting = this.sittings.get(m.table);
    const key = m.table + ':' + m.handId;
    const cur = this.hands.get(m.table);
    if (cur && Number(cur.view.handId) === Number(m.handId)) return; // a resync of a hand already followed
    let rec = this.signed.get(key);
    let view = rec ? rec.view : null;
    let mySeat = sitting ? sitting.seat : WATCHER_SEAT;
    if (!view) {
      const st = await this.read.getTable(m.table);
      if (st.table.handId !== Number(m.handId)) return;
      const seats = m.seats.map((s) => st.seats[Number(s.seat)]);
      if (seats.some((s) => !s.taken)) return;
      view = new HandView({
        domain: this.domain, table: m.table, handId: m.handId, commit: st.table.commit, ...(await this.handTerms(m.table)),
        rakeBps: st.table.rakeBps, rakeCap: st.table.rakeCap, lastButton: st.table.lastButton, seats,
      });
    }
    if (m.lineup !== view.lineup || m.commit !== view.commit) { this.violation('hand_start', 'the server\'s hand is not the one on chain'); return; }
    try {
      if (!view.deals) view.begin(m.deals);
    } catch (e) {
      this.violation('hand_start', 'a deal-in does not check: ' + e.message);
      return;
    }
    const i = view.indexOfSeat(mySeat);
    if (rec && (i < 0 || view.deals[i].playerSeed !== rec.deal.playerSeed)) { this.violation('hand_start', 'my deal-in is not the one I signed'); return; }
    if (rec) { if (!rec.played) this.stats.played += 1; rec.played = true; }
    const me = i >= 0 ? view.seats[i] : null;
    if (this.phase2) {
      let info = rec && rec.deck;
      try {
        if (!info || String(info.commit).toLowerCase() !== String(m.deck && m.deck.commit).toLowerCase()) info = await this.checkDeck(m.table, view.commit, m.deck);
      } catch (e) { this.violation('hand_start', 'the deck is not the one the chain names: ' + (e.code || e.message)); return; }
      const index = dealIndexes(view.commit, view.playerSeeds, m.table, Number(m.handId));
      const p2 = { info, y: rec && rec.hole ? BigInt(rec.hole.y) : null, holeKey: rec && rec.hole ? rec.hole.holeKey : null, index, deckNo: m.deckNo, setId: m.setId, dealers: info.dealers };
      this.ended.delete(m.table); // (a show is for the hand before the next deal, and for none after it)
      const hand = { table: m.table, view, book: new PieceBook({ n: view.seats.length }), me: i, announced: null, acting: -1, p2 };
      this.hands.set(m.table, hand);
      this.decks.set(m.table + ':' + Number(m.handId), info);
      if (this.decks.size > 50) this.decks.delete(this.decks.keys().next().value);
      this.emit('hand_start', hand);
      return;
    }
    const book = new CardBook({
      domain: this.domain, operator: this.operator, table: m.table, handId: m.handId, commit: view.commit, lineup: view.lineup,
      seat: me ? me.seat : WATCHER_SEAT, sitId: me ? me.sitId : 0, n: view.seats.length,
    });
    const hand = { table: m.table, view, book, me: i, announced: null, acting: -1 };
    this.hands.set(m.table, hand);
    this.emit('hand_start', hand);
  }

  /**
   * PHASE 2: my two hole cards, every dealer's piece wrapped for my one-hand key. Each piece's proof is checked against
   * that dealer's key on chain, the locked cards against the deck's root and the places the players' seeds chose; then
   * the cards are joined. A false piece is evidence (false_piece) and the table is told, so it asks on chain.
   */
  async onHole(m) {
    const hand = this.hands.get(m.table);
    if (!this.phase2 || !hand || !hand.p2 || Number(hand.view.handId) !== Number(m.handId) || hand.me < 0) return;
    if (hand.p2.y === null) { this.violation('hole', 'this page has no one-hand key for this hand (it was not kept)'); return; }
    const i = hand.me;
    try {
      if (!Array.isArray(m.locked) || m.locked.length !== 2 || !Array.isArray(m.pieces)) throw Object.assign(new Error('a hole message that cannot be read'), { code: 'BadMessage' });
      const cards = [0, 1].map((k) => {
        const place = 2 * i + k;
        if (Number(m.locked[k].index) !== hand.p2.index[place]) throw Object.assign(new Error('a locked card that is not the one the seeds chose for my place'), { code: 'WrongIndex' });
        return P2.openCard(hand.p2.info, this.bookDomain, m.locked[k], hand.p2.index[place], m.pieces.map((ps) => ps && ps[k]), hand.p2.y);
      });
      cards.forEach((c, k) => hand.book.add(2 * i + k, c));
      hand.p2.hole = { locked: m.locked, pieces: m.pieces }; // (kept: what shows these cards to the table after the hand, if the player wants)
      this.stats.opened += 2;
      this.send({ t: 'hole_reply', table: m.table, handId: Number(m.handId), ok: true });
      this.emit('cards', { hand, message: { t: 'hole', table: m.table, handId: Number(m.handId), first: 2 * i, cards } });
    } catch (e) {
      if (e.code === 'FalsePiece' && e.evidence) {
        this.falsePiece(hand, e.evidence);
        this.send({ t: 'hole_reply', table: m.table, handId: Number(m.handId), error: 'FalsePiece', evidence: e.evidence });
        return;
      }
      this.violation('hole', e.message);
    }
  }

  /** PHASE 2: a street (or the hands shown at a showdown) opened to everyone: every piece checked, then joined. */
  async onOpen(m) {
    const hand = this.hands.get(m.table);
    if (!this.phase2 || !hand || !hand.p2 || Number(hand.view.handId) !== Number(m.handId)) return;
    const v = hand.view;
    const n = v.seats.length;
    const places = Array.isArray(m.places) ? m.places.map(Number) : [];
    try {
      const cards = places.map((place, k) => {
        const over = v.over;
        const live = v.seats.map((_, q) => (v.state.folded & (1 << q)) === 0);
        const showdown = over && live.filter(Boolean).length > 1;
        if (place >= 2 * n) {
          if (place - 2 * n >= (showdown ? 5 : v.boardCount)) throw Object.assign(new Error('a board card that is not due'), { code: 'NotDue' });
        } else if (!(showdown && live[place >> 1])) {
          throw Object.assign(new Error('a hole card that is not due'), { code: 'NotDue' });
        }
        if (Number(m.locked[k].index) !== hand.p2.index[place]) throw Object.assign(new Error('a locked card that is not the one the seeds chose'), { code: 'WrongIndex' });
        return P2.openCard(hand.p2.info, this.bookDomain, m.locked[k], hand.p2.index[place], m.pieces[k], null);
      });
      cards.forEach((c, k) => hand.book.add(places[k], c));
      this.stats.opened += cards.length;
      this.emit('cards', { hand, message: { t: 'open', table: m.table, handId: Number(m.handId), places, cards } });
    } catch (e) {
      if (e.code === 'FalsePiece' && e.evidence) { this.falsePiece(hand, e.evidence); return; }
      this.violation('open', e.message);
    }
  }

  canShowCards(table) {
    const e = this.ended.get(Number(table));
    return !!(e && e.mine && !e.shows.has(e.view.seats[e.me].seat) && this.config && this.config.shows === true);
  }

  async showCards(table) {
    table = Number(table);
    if (!this.canShowCards(table)) throw Object.assign(new Error('nothing to show'), { code: 'not_now' });
    const e = this.ended.get(table);
    const seat = e.view.seats[e.me].seat;
    const h = e.p2.hole;
    const show = {
      t: 'show', table, handId: e.handId, seat, y: '0x' + e.p2.y.toString(16), holeKey: e.p2.holeKey,
      locked: h.locked, pieces: [0, 1].map((k) => h.pieces.map((ps) => (ps ? ps[k] : null))),
    };
    await this.request(show);
    const shown = this.onShown({ ...show, t: 'shown' });
    return { table, handId: e.handId, seat, cards: shown ? shown.cards : null };
  }

  onShown(m) {
    if (!this.phase2) return null;
    const e = this.ended.get(Number(m.table));
    if (!e || e.handId !== Number(m.handId)) return null;
    const seat = Number(m.seat);
    if (e.shows.has(seat)) return e.shows.get(seat);
    const i = e.view.seats.findIndex((s) => s.seat === seat);
    if (i < 0) { this.violation('shown', 'seat ' + seat + ' not in hand ' + e.handId); return null; }
    if (e.cards[2 * i] !== 255) return null; // (turned over by the hand itself already: nothing to show)
    let cards;
    try {
      cards = P2.checkShow(m, { domain: this.domain, bookDomain: this.bookDomain, table: e.table, handId: e.handId, info: e.p2.info, index: e.p2.index, seats: e.view.seats });
    } catch (err) {
      this.violation('shown', 'seat ' + seat + ', hand ' + e.handId + ': ' + (err.code || err.message));
      return null;
    }
    const out = { table: e.table, handId: e.handId, seat, index: i, cards, mine: i === e.me };
    e.shows.set(seat, out);
    this.emit('shown', out);
    return out;
  }

  falsePiece(hand, evidence) {
    const f = { table: hand.table, handId: Number(hand.view.handId), dealer: evidence.dealer, index: evidence.index, evidence };
    hand.book.falsePieces.push(f);
    this.stats.falsePieces.push(f);
    this.emit('false_piece', f);
  }

  /**
   * PHASE 2: a false piece taken to the dealers' book (PokerDealers.proveBadPiece) as calldata, from its evidence and
   * the hand's deck (with every dealer's signature): it strikes the dealer and pays the reporter a fifth of the strike.
   */
  reportCalldata(f) {
    const info = this.decks.get(f.table + ':' + f.handId);
    if (!info) throw Object.assign(new Error('this page does not hold that hand\'s deck'), { code: 'no_deck' });
    return chainLib.calls.proveBadPiece(P2.badPieceProof(info, f.evidence));
  }

  /** Send the report with the player's own gas (o.sendTransaction). Anyone may: a proof that does not hold costs only the gas. */
  async reportFalsePiece(f) {
    if (!this.o.sendTransaction) throw Object.assign(new Error('no sendTransaction: a report needs gas of the player\'s own'), { code: 'no_wallet' });
    return this.o.sendTransaction(this.facts.book, this.reportCalldata(f));
  }

  /**
   * PHASE 2, the Verify sheet (never in play): the whole deck of a hand this page followed, with every dealer's shuffle
   * proof, fetched from the server (GET /deck/<deckKey>, public data) and checked here from the public starting deck
   * on. Seconds of work. Resolves { ok: true, deckKey } or throws (FalseShuffle carries what proves it).
   */
  async auditDeck(table, handId) {
    const info = this.decks.get(Number(table) + ':' + Number(handId));
    if (!info) throw Object.assign(new Error('this page did not follow that hand'), { code: 'no_deck' });
    const base = this.o.httpUrl || String(this.url).replace(/^ws/, 'http');
    const res = await fetch(base.replace(/\/+$/, '') + '/deck/' + info.deckKey);
    if (res.status !== 200) throw Object.assign(new Error('the deck could not be fetched (' + res.status + ')'), { code: 'no_deck' });
    P2.auditDeck(await res.json(), info, this.bookDomain);
    return { ok: true, deckKey: info.deckKey };
  }

  onVoid(m) {
    const hand = this.hands.get(m.table);
    if (hand && Number(hand.view.handId) === Number(m.handId)) this.hands.delete(m.table);
    this.signed.delete(m.table + ':' + m.handId);
    this.stats.voids += 1;
    this.emit('void', m);
  }

  /** MUST 13: a card message that is not signed by the chain's operator for this hand, line-up and seat is refused. */
  onCards(m) {
    if (this.phase2) return; // (phase 2 has no operator-signed card message: an old server's is ignored)
    const hand = this.hands.get(m.table);
    if (!hand || Number(hand.view.handId) !== Number(m.handId)) return;
    try {
      hand.book.add(m);
    } catch (e) {
      hand.refused = true; // the page plays no further on this hand
      this.violation('cards', e.message);
      return;
    }
    this.emit('cards', { hand, message: m });
  }

  async onAction(m) {
    const hand = this.hands.get(m.table);
    if (!hand || Number(hand.view.handId) !== Number(m.handId)) return;
    const v = hand.view;
    if (Number(m.index) < v.index) return; // already have it (a resync, or my own)
    try {
      if (Number(m.kind) === R.TIMEOUT) {
        const clock = await this.read.clockOf(m.table, m.handId, v.index, v.prev);
        const s = v.seats[v.state.next];
        if (clock.at === 0 || clock.seat !== s.seat || clock.sitId !== s.sitId || (clock.kind !== 0 && clock.legal)) {
          this.violation('timeout', 'a time-out entry that was not announced on chain for this spot');
          hand.refused = true;
          return;
        }
        v.apply(m, { timeout: true });
      } else {
        v.apply({ index: m.index, kind: m.kind, amount: m.amount, r: m.r, vs: m.vs });
      }
    } catch (e) {
      this.violation('action', 'entry ' + m.index + ' does not check: ' + e.message);
      hand.refused = true;
      return;
    }
    hand.announced = null;
    this.emit('action', { hand, message: m });
  }

  /** What `decide` is given. */
  context(hand) {
    const v = hand.view;
    const st = v.state;
    const i = hand.me;
    return {
      table: hand.table, handId: Number(v.handId), index: v.index, seat: v.seats[i].seat, hole: hand.book.hole(i), board: hand.book.board(),
      street: st.street, toCall: v.owes(), legal: v.legal(), stack: st.stack[i], bet: st.roundBet[i], pot: st.committed.reduce((a, b) => a + b, 0n),
      bigBlind: v.cfg.bigBlind, view: v, R,
    };
  }

  async onTurn(m) {
    const hand = this.hands.get(m.table);
    if (!hand || hand.refused || hand.me < 0 || Number(hand.view.handId) !== Number(m.handId)) return;
    const v = hand.view;
    if (v.over || v.toAct !== v.seats[hand.me].seat || Number(m.index) !== v.index) return;
    if (hand.acting === v.index) return; // already answering this spot
    if (!m.fromChain && m.prev !== v.prev) { this.violation('turn', 'the server\'s running hash is not mine'); return; }
    if (!m.fromChain && (hand.book.hole(hand.me).includes(undefined) || hand.book.board().length < v.boardCount)) return;
    this.emit('turn', { hand, message: m });
    if (this.mute || !this.decide) return;
    hand.acting = v.index;
    const index = v.index;
    const choice = await this.decide(this.context(hand));
    if (!choice || this.mute || v.index !== index) { hand.acting = -1; return; }
    await this.act(m.table, choice.kind, choice.amount || 0n);
  }

  /** Sign the next action of my seat and send it. */
  async act(table, kind, amount = 0n) {
    const hand = this.hands.get(table);
    const v = hand.view;
    const a = v.signAction(kind, amount, this.sessionKey);
    try {
      await this.request({ t: 'action', table, handId: Number(v.handId), index: a.index, kind: a.kind, amount: a.amount.toString(), r: a.r, vs: a.vs });
    } catch (e) {
      hand.acting = -1;
      if (e.code === 'chain_only') { this.emit('chain_only', { table, handId: Number(v.handId), index: a.index, kind: a.kind, amount: a.amount }); return; }
      if (e.code !== 'wrong_index' && e.code !== 'closed' && e.code !== 'no_such_hand') throw e;
    }
  }

  /** The signed action for my spot, as calldata of answerTimeout: for the player's own gas (MUST 11). */
  answerCalldata(table, kind, amount = 0n) {
    const v = this.hands.get(table).view;
    const a = v.signAction(kind, amount, this.sessionKey);
    return chainLib.calls.answerTimeout({ table, handId: v.handId, start: v.start, kinds: v.kinds(), amounts: v.amounts(), kind: a.kind, amount: a.amount, r: a.r, vs: a.vs });
  }

  /** Answer an announced time-out ON CHAIN with the player's own transaction (o.sendTransaction). */
  async answerOnChain(table, kind, amount = 0n) {
    if (!this.o.sendTransaction) throw Object.assign(new Error('no sendTransaction: the player needs gas of his own, or a relayer that is not the operator'), { code: 'no_wallet' });
    return this.o.sendTransaction(this.domain.contract, this.answerCalldata(table, kind, amount));
  }

  onAnnounced(m) {
    const hand = this.hands.get(m.table);
    if (!hand || hand.me < 0 || m.seat !== hand.view.seats[hand.me].seat) { this.emit('timeout_announced', m); return; }
    this.noteAnnouncement(hand, m);
  }

  noteAnnouncement(hand, m) {
    const key = m.index + ':' + m.prev;
    if (hand.announced === key) return;
    hand.announced = key;
    this.stats.announcements += 1;
    this.emit('announced', { hand, message: m });
    if (m.fromChain) this.onTurn({ t: 'turn', table: hand.table, handId: Number(hand.view.handId), index: m.index, prev: m.prev, fromChain: true }).catch((e) => this.violation('turn', String(e && e.message || e)));
  }

  /**
   * MUST 11: look at the CHAIN for a time-out announced against my seat in the hand in play (call it every second or
   * two while seated; it needs o.ethLogs). The announcement found there is the truth, whatever the server said.
   */
  async pollAnnouncements(table, fromBlock = 0) {
    const hand = this.hands.get(table);
    if (!hand || hand.me < 0 || !this.o.ethLogs) return [];
    const ev = chainLib.events.TimeoutAnnounced;
    const topicOf = (x) => '0x' + BigInt(x).toString(16).padStart(64, '0');
    const logs = await this.o.ethLogs({ address: this.domain.contract, topics: [ev.topic, topicOf(table), topicOf(hand.view.handId)], fromBlock });
    const v = hand.view;
    const all = logs.map((l) => ev.parse(l));
    for (const a of all) {
      if (a.index < v.index) await this.answerStale(hand, a).catch((e) => this.violation('answer', String(e && e.message || e)));
    }
    const mine = all.filter((a) => a.seat === v.seats[hand.me].seat);
    for (const a of mine) {
      if (a.index === v.index && a.prev === v.prev) {
        this.noteAnnouncement(hand, { table, handId: Number(a.handId), seat: a.seat, index: a.index, prev: a.prev, until: a.until, fromChain: true });
      } else if (a.index > v.index || (a.index === v.index && a.prev !== v.prev)) {
        if (!hand.unseen) hand.unseen = new Set();
        const key = a.index + ':' + a.prev;
        if (!hand.unseen.has(key)) {
          hand.unseen.add(key);
          this.stats.announcements += 1;
          this.violation('announced_unseen', 'my clock was called on chain at a spot the server did not show me (entry ' + a.index + ')');
        }
      }
    }
    return mine;
  }

  /**
   * A time-out announced on chain at entry `a.index` of the hand in play, which this page has passed: when the entry it
   * holds there is that seat's signed action over the same running hash, the action is sent on chain as the answer
   * (answerTimeout: anyone may, within the notice) with the player's own gas (o.sendTransaction; without it the page
   * only hears `stale_announcement`). Each spot once. Returns true when an answer was sent.
   */
  async answerStale(hand, a) {
    const v = hand.view;
    const key = Number(v.handId) + ':' + a.index + ':' + String(a.prev).toLowerCase();
    hand.answeredStale = hand.answeredStale || new Set();
    if (hand.answeredStale.has(key)) return false;
    const e = v.actions[a.index];
    if (!e || Number(e.kind) === R.TIMEOUT || Number(a.seat) !== Number(e.seat)) return false;
    let prev = v.start;
    for (let i = 0; i < a.index; i++) prev = E.chainNext(prev, v.actions[i].kind, v.actions[i].amount);
    if (String(prev).toLowerCase() !== String(a.prev).toLowerCase()) return false;
    hand.answeredStale.add(key);
    const clock = await this.read.clockOf(hand.table, v.handId, a.index, a.prev);
    if (clock.at === 0 || clock.kind !== 0) return false; // answered already (or not announced at all)
    this.stats.staleAnswered = (this.stats.staleAnswered || 0) + 1;
    this.emit('stale_announcement', { table: hand.table, handId: Number(v.handId), seat: a.seat, index: a.index, until: a.until });
    if (!this.o.sendTransaction) return false;
    const before = v.actions.slice(0, a.index);
    const data = chainLib.calls.answerTimeout({
      table: hand.table, handId: v.handId, start: v.start, kinds: before.map((x) => x.kind), amounts: before.map((x) => x.amount),
      kind: e.kind, amount: e.amount, r: e.r, vs: e.vs,
    });
    await this.o.sendTransaction(this.domain.contract, data);
    return true;
  }

  /**
   * Whether the CHAIN is past hand `handId` of a table (settled, skipped or void: its hand number moved on). The
   * server's word that a hand ended is never taken alone (R3-1, R3-8): a page that believed a false "skipped" could be
   * asked to deal in again for the same number. Read a few times (a node a block behind), then no.
   */
  async chainPast(table, handId) {
    let read = false;
    for (let i = 0; i < 6; i++) {
      try {
        const st = await this.read.getTable(table);
        read = true;
        if (st.table.handId > Number(handId)) return true;
      } catch (e) { read = read || false; }
      if (i < 5) await nap(400 * (i + 1));
    }
    return read ? false : null;
  }

  async readTableAt(table, handId) {
    let st = null;
    const end = Date.now() + 6000;
    for (let i = 1; Date.now() < end; i++) {
      try { st = await this.read.getTable(table); if (st.table.handId !== handId - 1) return st; } catch (e) { st = null; }
      await nap(300 * i);
    }
    return st;
  }

  recheckSettled(m, readOnce) {
    const t0 = Date.now();
    const limit = this.o.recheckMs || 90000;
    let read = readOnce;
    const again = async () => {
      if (this.closed) return;
      let past = null;
      try { const st = await this.read.getTable(m.table); read = true; past = st.table.handId > Number(m.handId); } catch (e) { past = null; }
      if (past === true) { this.inbox = this.inbox.then(() => this.onSettled({ ...m, chainChecked: true })).catch((e) => this.violation('handler', String(e && e.message || e))); return; }
      if (Date.now() - t0 < limit) { setTimeout(again, 3000); return; }
      if (read) this.violation('settled', 'hand ' + m.handId + ' settled, the chain still at it');
      else this.emit('chain_unread', { table: m.table, handId: Number(m.handId) });
    };
    setTimeout(again, 2000);
  }

  /** MUST 13: the settle showed the seed: deal the deck again and compare every card the server showed. */
  async onSettled(m) {
    if (!m.chainChecked) {
      const past = await this.chainPast(m.table, m.handId);
      if (past !== true) { this.recheckSettled(m, past === false); return; }
    }
    const hand = this.hands.get(m.table);
    const rec = this.signed.get(m.table + ':' + m.handId);
    if (rec) this.signed.delete(m.table + ':' + m.handId);
    if (hand && Number(hand.view.handId) === Number(m.handId) && this.phase2) {
      this.hands.delete(m.table);
      const v = hand.view;
      const cards = Array.isArray(m.cards) ? m.cards.map(Number) : [];
      const wrong = [];
      hand.book.known.forEach((card, place) => { if (cards[place] !== undefined && cards[place] !== 255 && cards[place] !== card) wrong.push(place); });
      const missing = [];
      cards.forEach((c, place) => { if (c !== 255 && !hand.book.known.has(place)) missing.push(place); });
      const ok = wrong.length === 0 && missing.length === 0 && cards.length === 2 * v.seats.length + 5;
      const report = { table: m.table, handId: Number(m.handId), ok, tx: m.tx, cards, checked: { deck: true, cards: hand.book.known.size, wrong, missing }, deckKey: hand.p2.info.deckKey };
      if (!ok) this.violation('settled', 'the settle names cards this page did not open from the dealers\' pieces');
      else this.stats.settledOk += 1;
      const unseen = hand.me >= 0 && cards[2 * hand.me] === 255 && cards[2 * hand.me + 1] === 255;
      this.ended.set(m.table, { table: m.table, handId: Number(m.handId), view: v, p2: hand.p2, me: hand.me, cards, shows: new Map(), mine: unseen && hand.p2.y !== null && !!hand.p2.hole && !!hand.p2.holeKey });
      report.canShow = this.canShowCards(m.table);
      if (v.over && cards.length === 2 * v.seats.length + 5) {
        const used = new Set(cards.filter((x) => x !== 255));
        let free = 0;
        const full = cards.map((x) => { if (x !== 255) return x; while (used.has(free)) free++; return free++; });
        const res = v.result(full);
        report.delta = hand.me >= 0 ? res.deltas[hand.me] : 0n;
        report.result = res;
      }
      this.emit('settled', report);
    } else if (hand && Number(hand.view.handId) === Number(m.handId)) {
      this.hands.delete(m.table);
      const v = hand.view;
      let report = { table: m.table, handId: Number(m.handId), ok: false, tx: m.tx };
      if (commitOf(m.serverSeed) !== v.commit) {
        this.violation('settled', 'the seed shown is not the one the hand\'s commit fixed');
      } else {
        const chk = hand.book.check(m.serverSeed, v.playerSeeds);
        report = { ...report, ok: chk.ok, deck: chk.deck, falseCards: chk.falseCards };
        if (chk.ok) this.stats.settledOk += 1;
        for (const f of chk.falseCards) {
          const proof = makeProof(f.message, m.serverSeed, v.seats, v.playerSeeds);
          this.stats.falseCards.push(proof);
          this.emit('false_card', { place: f.place, shown: f.shown, dealt: f.dealt, proof });
        }
        if (v.over) {
          const res = v.result(chk.deck);
          report.delta = hand.me >= 0 ? res.deltas[hand.me] : 0n;
          report.result = res;
        }
      }
      this.emit('settled', report);
    }
    const sitting = await this.checkSeat(m.table);
    if (sitting && this.o.autoTopUp) this.fillUp(sitting);
    if (sitting && !sitting.leaving && sitting.chain && sitting.chain.tipHand !== null && sitting.chain.left(Number(m.handId) + 1) <= 2) {
      this.reseed(m.table).catch((e) => this.emit('error', e)); // the chain is nearly used up: a new one, in good time
    }
  }

  /**
   * o.autoTopUp (a bot; a page asks the player): a stack under one big blind can be dealt nothing; top it up to
   * o.autoTopUp (an amount, micro-USDC). The server brings a top-up between hands.
   */
  async fillUp(sitting) {
    if (sitting.leaving || sitting.filling) return;
    sitting.filling = true;
    try {
      const seat = await this.read.getSeat(sitting.table, sitting.seat);
      const target = BigInt(this.o.autoTopUp);
      if (seat.taken && seat.sitId === sitting.sitId && seat.leaveAt === 0 && seat.stack < this.bigBlind && seat.stack < target) {
        await this.topUp(sitting.table, target - seat.stack);
      }
    } catch (e) {
      this.emit('error', e);
    } finally {
      sitting.filling = false;
    }
  }

  /** Is my seat still mine ON CHAIN? When it is gone (paid out, or emptied with nothing left) the sitting is over. */
  async checkSeat(table) {
    const sitting = this.sittings.get(Number(table));
    if (!sitting || sitting.sitId === null) return sitting || null;
    const seat = await this.read.getSeat(table, sitting.seat);
    if (this.sittings.get(Number(table)) !== sitting) return null;
    if (!seat.taken || seat.player !== this.address || seat.sitId !== sitting.sitId) {
      this.sittings.delete(Number(table));
      this.emit('unseated', { table: Number(table), seat: sitting.seat, sitId: sitting.sitId });
      return null;
    }
    return sitting;
  }

  async onSkipped(m) {
    if (!(await this.chainPast(m.table, m.handId))) {
      this.violation('hand_skipped', 'the server says hand ' + m.handId + ' was skipped, but the chain is still at that hand');
      return;
    }
    const key = m.table + ':' + m.handId;
    const rec = this.signed.get(key);
    if (rec) {
      this.stats.neverPlayed += 1;
      this.signed.delete(key);
    }
    const hand = this.hands.get(m.table);
    if (hand && Number(hand.view.handId) === Number(m.handId)) this.hands.delete(m.table);
    this.emit('hand_skipped', m);
  }
}

/** A JSON-RPC eth_call over fetch (a browser, or Node 18+): for the page's own reads of the chain. */
function rpcCaller(url) {
  let id = 1;
  const rpc = async (method, params) => {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: id++, method, params }) });
    const j = await res.json();
    if (j.error) throw Object.assign(new Error(j.error.message || 'rpc error'), { data: j.error.data });
    return j.result;
  };
  return {
    rpc,
    chainTime: async () => parseInt((await rpc('eth_getBlockByNumber', ['latest', false])).timestamp, 16),
    ethCall: (to, data) => rpc('eth_call', [{ to, data }, 'latest']),
    ethLogs: (f) => rpc('eth_getLogs', [{ address: f.address, topics: f.topics, fromBlock: '0x' + Number(f.fromBlock || 0).toString(16), toBlock: 'latest' }]),
  };
}

module.exports = { Player, rpcCaller };

}];
// ---- poker/client/tourney.js
defs[27] = [{"./abi":25}, function (module, exports, require) {
'use strict';

const A = require('./abi');

const U = 'uint';
const LEVEL = { tup: [U, U, U, U, U, U, U, 'bool', U, U, { arr: U }, { arr: U }] };
const TOURNEY = { tup: [U, U, U, U, U, U, U, U, U, U, U, U, U, U] };
const TBL = { tup: [U, U, U, U, U, 'bool', U] };
const ROOM = { tup: ['address', 'bool', 'address', U, U, U, U, U, U, U] };
const NOTICE = { tup: [U, U, U] };

const SIG = {
  room: 'room()',
  levelOf: 'levelOf(uint256)',
  levelAt: 'levelAt(uint256,uint256)',
  tourneyOf: 'tourneyOf(uint256)',
  tableOf: 'tableOf(uint256)',
  blindsOf: 'blindsOf(uint256)',
  noticeOf: 'noticeOf(uint256,uint256)',
  leaveQueue: 'leaveQueue(uint256)',
  here: 'here(uint256,uint256,uint256,bytes32,bytes32)',
  walk: 'walk(uint256)',
  abort: 'abort(uint256)',
  refundQueue: 'refundQueue(uint256)',
};

const STATES = ['none', 'queue', 'running', 'finished', 'aborted', 'refunded'];
const low = (a) => String(a).toLowerCase();

function levelOfTuple(v) {
  return {
    buyIn: v[0], fee: v[1], price: v[0] + v[1], chipUnit: v[2], startStack: Number(v[3]), levelSecs: Number(v[4]), startAt: Number(v[5]), seats: Number(v[6]),
    funded: v[7], added: v[8], guarantee: v[9], payoutBps: v[10].map(Number), blinds: v[11].map(Number),
  };
}

/** The prizes of `entered` players and this pool, first place first (PokerTourneyLib.prizeOf): BigInts. */
function prizesOf(payoutBps, pool, entered) {
  const paid = Math.min(payoutBps.length, Number(entered));
  const out = [];
  let rest = 0n;
  for (let p = 2; p <= paid; p++) {
    const x = (BigInt(pool) * BigInt(payoutBps[p - 1])) / 10000n;
    out[p - 1] = x;
    rest += x;
  }
  if (paid >= 1) out[0] = BigInt(pool) - rest;
  return out;
}

const calls = {
  room: () => A.callData(SIG.room, [], []),
  levelOf: (level) => A.callData(SIG.levelOf, [U], [level]),
  levelAt: (level, version) => A.callData(SIG.levelAt, [U, U], [level, version]),
  tourneyOf: (table) => A.callData(SIG.tourneyOf, [U], [table]),
  tableOf: (table) => A.callData(SIG.tableOf, [U], [table]),
  blindsOf: (table) => A.callData(SIG.blindsOf, [U], [table]),
  noticeOf: (table, seat) => A.callData(SIG.noticeOf, [U, U], [table, seat]),
  /** The player's own wallet leaves a queue: buy-in and fee back, with nobody's help. */
  leaveQueue: (table) => A.callData(SIG.leaveQueue, [U], [table]),
  /** Sent by the seat's player or key (r and vs may then be zero), or by anyone with the seat key's signature over Here. */
  here: (table, seat, handId, r, vs) => A.callData(SIG.here, [U, U, U, 'bytes32', 'bytes32'], [table, seat, handId, r || '0x' + '00'.repeat(32), vs || '0x' + '00'.repeat(32)]),
  walk: (table) => A.callData(SIG.walk, [U], [table]),
  abort: (table) => A.callData(SIG.abort, [U], [table]),
  refundQueue: (table) => A.callData(SIG.refundQueue, [U], [table]),
};

/** Read a PokerTourney through any eth_call function. */
function reader(ethCall, contract) {
  const call = (data) => ethCall(contract, data);
  return {
    /** -> { operator, paused, feeWallet, lastTable, lastLevel, queued, inPlay, eventHeld, feesAccrued, owedTotal } */
    room: async () => {
      const [r] = A.decode([ROOM], await call(calls.room()));
      return { operator: low(r[0]), paused: r[1], feeWallet: low(r[2]), lastTable: Number(r[3]), lastLevel: Number(r[4]), queued: r[5], inPlay: r[6], eventHeld: r[7], feesAccrued: r[8], owedTotal: r[9] };
    },
    /** A level as it is now -> { ...terms, version (0: no such level), open, queue (the tournament that is its open queue, 0: none) } */
    levelOf: async (level) => {
      const v = A.decode([LEVEL, U, 'bool', U], await call(calls.levelOf(level)));
      return { level: Number(level), ...levelOfTuple(v[0]), version: Number(v[1]), open: v[2], queue: Number(v[3]) };
    },
    /** One version of a level (what a queue or a tournament made with it keeps). */
    levelAt: async (level, version) => ({ level: Number(level), version: Number(version), ...levelOfTuple(A.decode([LEVEL], await call(calls.levelAt(level, version)))[0]) }),
    /** The tournament a table belongs to -> { tourney, level, version, state, entered, left, tables, pool, paid, fees, clock, lastAt, players, places, prizes ... } */
    tourneyOf: async (table) => {
      const v = A.decode([U, TOURNEY, { arr: U, n: 3 }, { arr: 'address', n: 18 }, { arr: U, n: 18 }, { arr: U, n: 18 }], await call(calls.tourneyOf(table)));
      const q = v[1];
      return {
        tourney: Number(v[0]), level: Number(q[0]), version: Number(q[1]), state: STATES[Number(q[2])] || 'none', entered: Number(q[3]), left: Number(q[4]),
        open: Number(q[6]), startedAt: Number(q[7]), lastAt: Number(q[8]), clock: Number(q[9]), hands: Number(q[10]), pool: q[11], paid: q[12], fees: q[13],
        tables: v[2].map(Number).filter((n) => n !== 0), players: v[3].map(low), places: v[4].map(Number), prizes: v[5],
      };
    },
    /** A table of a tournament -> { tourney, count, blind (the ladder step), awayMask, hereMask, closed, walkAt, smallBlind, bigBlind, entryOf, backAt } */
    tableOf: async (table) => {
      const v = A.decode([TBL, U, U, { arr: U, n: 6 }, { arr: U, n: 6 }], await call(calls.tableOf(table)));
      const b = v[0];
      return {
        tourney: Number(b[0]), count: Number(b[1]), blind: Number(b[2]), awayMask: Number(b[3]), hereMask: Number(b[4]), closed: b[5], walkAt: Number(b[6]),
        smallBlind: v[1], bigBlind: v[2], entryOf: v[3].map(Number), backAt: v[4].map(Number),
      };
    },
    /** The blinds of the table's pending hand, in stack units -> { smallBlind, bigBlind } */
    blindsOf: async (table) => { const v = A.decode([U, U], await call(calls.blindsOf(table))); return { smallBlind: v[0], bigBlind: v[1] }; },
    /** The away notice against a seat -> { handId, at (0: none runs), answeredHand } */
    noticeOf: async (table, seat) => { const [n] = A.decode([NOTICE], await call(calls.noticeOf(table, seat))); return { handId: Number(n[0]), at: Number(n[1]), answeredHand: Number(n[2]) }; },
  };
}

const events = {
  Entered: {
    topic: A.topic('Entered(uint256,uint256,uint256,address,uint256,uint256,uint256,uint256)'),
    parse(log) {
      const v = A.decode([U, U, U, U, U], log.data);
      return { tourney: BigInt(log.topics[1]), player: '0x' + log.topics[2].slice(26), level: BigInt(log.topics[3]), table: Number(v[0]), seat: Number(v[1]), buyIn: v[2], fee: v[3], entered: Number(v[4]) };
    },
  },
  LeftQueue: {
    topic: A.topic('LeftQueue(uint256,uint256,uint256,address,uint256)'),
    parse(log) {
      const v = A.decode([U, U, U], log.data);
      return { tourney: BigInt(log.topics[1]), player: '0x' + log.topics[2].slice(26), table: Number(v[0]), seat: Number(v[1]), amount: v[2] };
    },
  },
  PlayerOut: {
    topic: A.topic('PlayerOut(uint256,uint256,uint256,uint256,address,uint256,uint256)'),
    parse(log) {
      const v = A.decode([U, U, U, U, U], log.data);
      return { tourney: BigInt(log.topics[1]), player: '0x' + log.topics[2].slice(26), table: Number(v[0]), handId: Number(v[1]), seat: Number(v[2]), place: Number(v[3]), prize: v[4] };
    },
  },
  AwayCharged: {
    topic: A.topic('AwayCharged(uint256,uint256,uint256,uint256,uint256)'),
    parse(log) {
      const v = A.decode([U, U, U], log.data);
      return { table: BigInt(log.topics[1]), handId: BigInt(log.topics[2]), seat: Number(v[0]), amount: v[1], to: Number(v[2]) };
    },
  },
  AwayAnnounced: {
    topic: A.topic('AwayAnnounced(uint256,uint256,uint256,uint256)'),
    parse(log) {
      const v = A.decode([U, U], log.data);
      return { table: BigInt(log.topics[1]), handId: BigInt(log.topics[2]), seat: Number(v[0]), until: Number(v[1]) };
    },
  },
  BlindsSet: {
    topic: A.topic('BlindsSet(uint256,uint256,uint256,uint256,uint256)'),
    parse(log) {
      const v = A.decode([U, U, U], log.data);
      return { table: BigInt(log.topics[1]), handId: BigInt(log.topics[2]), step: Number(v[0]), smallBlind: v[1], bigBlind: v[2] };
    },
  },
  TournamentFinished: {
    topic: A.topic('TournamentFinished(uint256,uint256,uint256,uint256,uint256)'),
    parse(log) {
      const v = A.decode([U, U, U], log.data);
      return { tourney: BigInt(log.topics[1]), level: BigInt(log.topics[2]), pool: v[0], fees: v[1], hands: Number(v[2]) };
    },
  },
};

module.exports = { reader, calls, events, prizesOf, SIG, STATES };

}];
// ---- poker/client/p2.js
defs[28] = [{"../lib/mental":29,"../lib/hand2":31,"../lib/keccak":15,"./sign":1}, function (module, exports, require) {
'use strict';

const M = require('../lib/mental');
const H2 = require('../lib/hand2');
const { keccak256Bytes, fromHex, toHex, word, concat } = require('../lib/keccak');
const { sign, recover, recover65, sameAddress } = require('./sign');

class DealError extends Error {
  constructor(code, detail, evidence) {
    super(code + (detail === undefined ? '' : ': ' + detail));
    this.code = code;
    this.evidence = evidence;
  }
}

const lower = (a) => String(a).toLowerCase();

/**
 * Check a deck's info against the chain. chain: { chainId, tableContract, table, deckNo, commit, dealers: [address],
 * keys: [0x point] } (the table's pending commit and deck number, its dealing set, the dealers' registered keys: the
 * caller read them from PokerTable2 and PokerDealers itself). Throws when the info is not that deck.
 */
function checkDeckInfo(info, chain) {
  const deckKey = M.deckKeyOf(chain.chainId, chain.tableContract, chain.table, chain.deckNo);
  if (lower(info.deckKey) !== deckKey) throw new DealError('WrongDeckKey');
  if (info.dealers.length !== chain.dealers.length || info.dealers.some((d, i) => !sameAddress(d, chain.dealers[i]))) throw new DealError('WrongDealers');
  if (info.keys.some((k, i) => lower(k) !== lower(chain.keys[i]))) throw new DealError('WrongKeys');
  const keysHash = M.keysHashOf(info.dealers.map((d, i) => ({ dealer: d, key: M.dec(info.keys[i]) })));
  if (lower(info.keysHash) !== keysHash) throw new DealError('WrongKeysHash');
  if (M.commitOf(deckKey, keysHash, info.root, info.shufflesHash) !== lower(chain.commit)) throw new DealError('NotTheTablesDeck');
  if (info.attestations) {
    const digest = M.attestationDigest(deckKey, chain.commit);
    info.attestations.forEach((sig, j) => {
      if (!sameAddress(recover65(digest, sig), info.dealers[j])) throw new DealError('DeckNotSigned', j);
    });
  }
  return true;
}

/**
 * THE WHOLE AUDIT OF A DECK (the Verify sheet; seconds of work): a dealer's package (GET /deck/<deckKey>) is the
 * deck `info` names, every shuffle is signed by its dealer and its proof holds from the public starting deck on.
 * bookDomain: { chainId, contract: the PokerDealers address }.
 */
function auditDeck(pkg, info, bookDomain) {
  const points = info.keys.map((k) => M.dec(k));
  const PK = M.jointKey(points);
  if (pkg.shuffles.length !== info.dealers.length) throw new DealError('NotEveryDealerShuffled');
  let deck = M.deck0(PK);
  const digests = [];
  pkg.shuffles.forEach((s, j) => {
    const out = M.deckFromBytes(s.outDeck);
    const digest = M.shuffleDigest(bookDomain, info.deckKey, info.keysHash, j, s.proof);
    if (!sameAddress(recover65(digest, s.sig), info.dealers[j])) throw new DealError('ShuffleNotSigned', j);
    const v = M.verifyShuffle(deck, out, PK, info.deckKey, info.keysHash, j, s.proof);
    if (!v.ok) throw new DealError('FalseShuffle', j + ' ' + v.why, { dealer: info.dealers[j], index: j, shadow: v.shadow });
    digests.push(digest);
    deck = out;
  });
  if (M.deckRoot(deck) !== lower(info.root)) throw new DealError('WrongRoot');
  if (M.shufflesHashOf(digests) !== lower(info.shufflesHash)) throw new DealError('WrongShuffles');
  return true;
}

/**
 * A fresh one-hand key, signed by the seat's key, with the proof that its maker knows its secret (bound to the
 * chain, the table contract, the table, the hand and the sitting): { y (SECRET, BigInt), Y, r, vs, proof }.
 */
function makeHoleKey(domain, table, handId, sitId, seatKey) {
  const y = M.randScalar();
  const Y = M.mulG(y);
  const s = sign(M.holeKeyDigest(domain, table, handId, sitId, Y), seatKey);
  const proof = M.proveHoleKey(y, { chainId: domain.chainId, contract: domain.contract, table, handId, sitId });
  return { y, Y: toHex(M.enc(Y)), r: s.r, vs: s.vs, proof };
}

/**
 * A seat's one-hand key as sent ({ Y, r, vs, proof }) checked: a real point other than infinity, signed by the seat's
 * key, with a proof that holds. Returns the point, or throws BadHoleKey.
 */
function checkHoleKey(domain, table, handId, seat, hk) {
  let Y;
  try { Y = M.dec(hk.Y); } catch (e) { throw new DealError('BadHoleKey', seat.seat); }
  if (Y.equals(M.ZERO)) throw new DealError('BadHoleKey', seat.seat);
  const where = { chainId: domain.chainId, contract: domain.contract, table, handId, sitId: seat.sitId };
  if (!M.verifyHoleKey(Y, where, hk.proof)) throw new DealError('BadHoleKey', seat.seat);
  if (!sameAddress(recover(M.holeKeyDigest(domain, table, handId, seat.sitId, Y), hk.r, hk.vs), seat.key)) throw new DealError('BadHoleKey', seat.seat);
  return Y;
}

/** A locked card as sent, checked against the deck's root: { A, B } points. */
function lockedOf(info, c, index) {
  if (Number(c.index) !== Number(index)) throw new DealError('WrongIndex', c.index);
  const leaf = keccak256Bytes(concat([word(index), fromHex(c.a), fromHex(c.b)]));
  if (!M.merkleVerify(info.root, leaf, Number(index), c.proof)) throw new DealError('NotInTheDeck', index);
  return { A: M.dec(c.a), B: M.dec(c.b) };
}

/**
 * Open one card from every dealer's piece. `pieces`: one a dealer in the set's order. `y`: the one-hand secret for a
 * wrapped (hole) card, null for a public one. Every proof and every dealer's signature is checked; a piece that
 * fails throws FalsePiece with the evidence `proveBadPiece` needs.
 */
function openCard(info, bookDomain, locked, index, pieces, y) {
  const ct = lockedOf(info, locked, index);
  if (!Array.isArray(pieces) || pieces.length !== info.dealers.length) throw new DealError('PiecesMissing', index);
  const Y = y === null || y === undefined ? null : M.mulG(y);
  const to = Y ? M.toOfKey(Y) : M.PUBLIC_TO;
  const points = pieces.map((p, j) => {
    if (!p) throw new DealError('PieceMissing', j, { dealer: info.dealers[j], index });
    const signed = p.onChain ? true : sameAddress(recover65(M.pieceDigest(bookDomain, info.deckKey, index, to, p.piece), p.sig), info.dealers[j]);
    const key = M.dec(info.keys[j]);
    let point = null;
    if (Y) {
      const w = M.verifyWrapped(key, ct.A, Y, p.piece);
      if (w) point = M.unwrap(w, y);
    } else {
      point = M.verifyPiece(key, ct.A, p.piece);
    }
    if (!point) {
      throw new DealError('FalsePiece', 'dealer ' + j, signed && !p.onChain ? {
        dealer: info.dealers[j], deckKey: info.deckKey, index: Number(index), locked, piece: p.piece, pieceSig: p.sig, Y: Y ? toHex(M.enc(Y)) : null,
      } : null);
    }
    if (!signed) throw new DealError('PieceNotSigned', 'dealer ' + j);
    return point;
  });
  const card = M.openCard(ct, points);
  if (card < 0) throw new DealError('NotACard', index);
  return card;
}

function checkShow(show, hand) {
  if (!show || typeof show !== 'object' || !show.holeKey || typeof show.holeKey !== 'object') throw new DealError('BadShow');
  const i = hand.seats.findIndex((s) => Number(s.seat) === Number(show.seat));
  if (i < 0) throw new DealError('NotInTheHand', show.seat);
  if (typeof show.y !== 'string' || !/^0x[0-9a-fA-F]{1,64}$/.test(show.y)) throw new DealError('BadShow', 'y');
  const Y = checkHoleKey(hand.domain, hand.table, hand.handId, hand.seats[i], show.holeKey);
  const y = BigInt(show.y);
  if (y === 0n || !M.mulG(y).equals(Y)) throw new DealError('NotTheHoleKey', show.seat);
  if (!Array.isArray(show.locked) || show.locked.length !== 2 || !Array.isArray(show.pieces) || show.pieces.length !== 2) throw new DealError('BadShow', 'cards');
  return [0, 1].map((k) => {
    const place = 2 * i + k;
    const c = show.locked[k];
    if (!c || typeof c !== 'object' || Number(c.index) !== hand.index[place]) throw new DealError('WrongIndex', place);
    return openCard(hand.info, hand.bookDomain, c, hand.index[place], show.pieces[k], y);
  });
}

const xy = (hex) => { const b = fromHex(hex); return { x: toHex(b.subarray(0, 32)), y: toHex(b.subarray(32, 64)) }; };

/** The argument of PokerDealers.proveBadPiece from a FalsePiece's evidence and the deck's info (with attestations). */
function badPieceProof(info, evidence) {
  const j = info.dealers.map(lower).indexOf(lower(evidence.dealer));
  return {
    dealer: evidence.dealer, deckKey: info.deckKey, dealers: info.dealers, keys: info.keys.map(xy), root: info.root,
    shufflesHash: info.shufflesHash, deckSig: info.attestations[j], index: evidence.index, a: xy(evidence.locked.a), b: xy(evidence.locked.b),
    proof: evidence.locked.proof, y: evidence.Y ? xy(evidence.Y) : { x: '0x' + '00'.repeat(32), y: '0x' + '00'.repeat(32) },
    piece: evidence.piece, pieceSig: evidence.pieceSig,
  };
}

const ZERO32 = '0x' + '00'.repeat(32);
const entriesOf = (record) => (record.actions || []).map((a) => ({ kind: a.kind, amount: a.amount || 0n, r: a.r || ZERO32, vs: a.vs || ZERO32 }));

/**
 * A demand for cards that are due (the struct PokerTable2.demand takes ABI-encoded). kind: 0 a seat's hole cards
 * (holeKey: { Y, r, vs, proof }), 1 the flop, 2 the turn, 3 the river, 4 a seat's cards at a showdown. `locked`: the
 * locked cards asked for, in the order of their places. `vouch`: the dealers' Record signatures: { sigs } over the
 * record's end (one a dealer, '0x' where missing; at most one missing), { trusted, trustSigs } a checkpoint every
 * dealer signed (trusted = how many actions it covers; 0 = the deal).
 */
function demandOf(info, table, handId, record, kind, seat, holeKey, locked, vouch) {
  const proof = holeKey && holeKey.proof ? holeKey.proof : null;
  const pb = proof ? fromHex(proof) : null;
  return {
    table, handId, deals: record.deals, actions: entriesOf(record),
    kind, seat, y: holeKey ? xy(holeKey.Y) : { x: ZERO32, y: ZERO32 }, r: holeKey ? holeKey.r : ZERO32, vs: holeKey ? holeKey.vs : ZERO32,
    ye: pb ? toHex(pb.subarray(0, 32)) : 0n, yz: pb ? toHex(pb.subarray(32)) : 0n,
    deck: { keysHash: info.keysHash, root: info.root, shufflesHash: info.shufflesHash },
    cards: locked.map((c) => ({ a: xy(c.a), b: xy(c.b), proof: c.proof })),
    sigs: vouch.sigs, trusted: vouch.trusted || 0, trustSigs: vouch.trustSigs,
  };
}
const DEMAND_TYPE = 'tuple(uint256 table,uint256 handId,tuple(uint8 seat,bytes32 playerSeed,bytes32 r,bytes32 vs)[] deals,tuple(uint8 kind,uint64 amount,bytes32 r,bytes32 vs)[] actions,uint8 kind,uint8 seat,tuple(uint256 x,uint256 y) y,bytes32 r,bytes32 vs,uint256 ye,uint256 yz,tuple(bytes32 keysHash,bytes32 root,bytes32 shufflesHash) deck,tuple(tuple(uint256 x,uint256 y) a,tuple(uint256 x,uint256 y) b,bytes32[] proof)[] cards,bytes[] sigs,uint256 trusted,bytes[] trustSigs)';
const DEMAND_DATA_TYPE = 'tuple(uint256 table,uint256 handId,bytes32 start,bytes32 prev,uint256 count,bool wrapped,tuple(uint256 x,uint256 y) y,uint8[] places,tuple(uint256 x,uint256 y)[] a,tuple(uint256 x,uint256 y)[] b,uint256 pot,address[] players,address[] dealers,uint256 trusted,uint8 unsigned)';

/**
 * The evidence that closes a demand without fault (the struct PokerTable2.clear takes ABI-encoded): `mine` is the
 * dealer's record of the hand up to and including its entry at the index where the demand's record has another
 * entry; `theirs` the demand's entries from that index to its end ({ kind, amount } each). `recordSig`: the
 * signature over Record(table, handId, start, end of `mine`) of the dealer whose end signature the demand lacks
 * (data.unsigned): the contract takes a clear only on it (C1').
 */
function clearOf(id, data, mine, theirs, recordSig) {
  return {
    id, data, deals: mine.deals, actions: entriesOf(mine),
    kinds: theirs.map((e) => Number(e.kind)), amounts: theirs.map((e) => BigInt(e.amount || 0n)), recordSig: recordSig || '0x',
  };
}
const CLEAR_TYPE = 'tuple(uint256 id,' + DEMAND_DATA_TYPE + ' data,tuple(uint8 seat,bytes32 playerSeed,bytes32 r,bytes32 vs)[] deals,tuple(uint8 kind,uint64 amount,bytes32 r,bytes32 vs)[] actions,uint8[] kinds,uint64[] amounts,bytes recordSig)';

/** The locked cards of a deck package at these indexes, as they are sent: [{ index, a, b, proof }]. */
function lockedFrom(pkg, indexes) {
  const b = fromHex(pkg.deck);
  return indexes.map((i) => ({
    index: i, a: toHex(b.subarray(128 * i, 128 * i + 64)), b: toHex(b.subarray(128 * i + 64, 128 * i + 128)), proof: M.deckProofOfBytes(b, i),
  }));
}

module.exports = {
  DealError, checkDeckInfo, auditDeck, makeHoleKey, checkHoleKey, lockedOf, openCard, checkShow, badPieceProof, demandOf, DEMAND_TYPE, DEMAND_DATA_TYPE,
  clearOf, CLEAR_TYPE, lockedFrom,
  checkRecord: H2.checkRecord, factsOf: H2.factsOf, cardsOfSettle: H2.cardsOfSettle,
};

}];
// ---- poker/lib/mental.js
defs[29] = [{"@noble/curves/bn254":30,"./keccak":15}, function (module, exports, require) {
'use strict';

const { bn254 } = require('@noble/curves/bn254');
const { keccak256Bytes, fromHex, toHex, word, concat } = require('./keccak');

const Point = bn254.ProjectivePoint;
const Q = bn254.CURVE.n;
const FP = bn254.CURVE.Fp.ORDER;
const G = Point.BASE;
const ZERO = Point.ZERO;
/** Shadows in a shuffle proof: a false shuffle passes with chance 2^-SHADOWS. */
const SHADOWS = 64;
const CARDS = 52;

const utf8 = (s) => new TextEncoder().encode(s);
const big = (b) => BigInt(toHex(b));
const mod = (a) => ((a % Q) + Q) % Q;
const H = (...parts) => keccak256Bytes(concat(parts));
const hx = (b) => (typeof b === 'string' ? b : toHex(b));
const by = (h) => (typeof h === 'string' ? fromHex(h) : h);


function enc(p) {
  if (p.equals(ZERO)) return new Uint8Array(64);
  const a = p.toAffine();
  return concat([word(a.x), word(a.y)]);
}

/** Many points at once (one field inversion for all of them). */
function encMany(points) {
  const flat = Point.normalizeZ(points.map((p) => (p.equals(ZERO) ? G : p)));
  const out = new Uint8Array(64 * points.length);
  for (let i = 0; i < points.length; i++) {
    if (points[i].equals(ZERO)) continue;
    out.set(word(flat[i].px), 64 * i);
    out.set(word(flat[i].py), 64 * i + 32);
  }
  return out;
}

/** A point from 64 bytes; throws unless it is on the curve (BN254 G1 has no other subgroup). */
function dec(bytes) {
  const b = by(bytes);
  if (b.length !== 64) throw new Error('a point is 64 bytes');
  const x = big(b.subarray(0, 32));
  const y = big(b.subarray(32, 64));
  if (x === 0n && y === 0n) return ZERO;
  if (x >= FP || y >= FP) throw new Error('not a field element');
  const p = Point.fromAffine({ x, y });
  p.assertValidity();
  return p;
}

const mulG = (k) => { k = mod(k); return k === 0n ? ZERO : G.multiply(k); };
const mul = (p, k) => { k = mod(k); return k === 0n || p.equals(ZERO) ? ZERO : p.multiply(k); };
/** For a point not kept secret by the scalar's timing (checks of public values). */
const mulPub = (p, k) => { k = mod(k); return k === 0n || p.equals(ZERO) ? ZERO : p.multiplyUnsafe(k); };

/** Make later multiplies of this point fast (a table of its multiples). Use it for keys. */
function fast(p) {
  if (!p.equals(ZERO)) bn254.utils.precompute(8, p);
  return p;
}

const defaultRng = (n) => { const b = new Uint8Array(n); globalThis.crypto.getRandomValues(b); return b; };

/** A uniform scalar in 1..Q-1. */
function randScalar(rng = defaultRng) {
  for (;;) {
    const k = big(rng(48)) % Q;
    if (k !== 0n) return k;
  }
}

/** A uniform permutation of 0..n-1. */
function randPerm(n, rng = defaultRng) {
  const p = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    let j;
    for (;;) {
      const r = rng(2);
      const v = (r[0] << 8) | r[1];
      const lim = 65536 - (65536 % (i + 1));
      if (v < lim) { j = v % (i + 1); break; }
    }
    const t = p[i]; p[i] = p[j]; p[j] = t;
  }
  return p;
}

const isPerm = (p, n) => {
  if (p.length !== n) return false;
  const seen = new Uint8Array(n);
  for (const v of p) { if (!(v >= 0 && v < n) || seen[v]) return false; seen[v] = 1; }
  return true;
};

const challenge = (...parts) => big(H(...parts)) % Q;


function merkleLevels(leaves) {
  let size = 1;
  while (size < leaves.length) size *= 2;
  let level = leaves.slice();
  while (level.length < size) level.push(new Uint8Array(32));
  const levels = [level];
  while (level.length > 1) {
    const next = [];
    for (let i = 0; i < level.length; i += 2) next.push(H(level[i], level[i + 1]));
    levels.push(next);
    level = next;
  }
  return levels;
}
const merkleRoot = (leaves) => { const l = merkleLevels(leaves); return l[l.length - 1][0]; };
function merkleProof(leaves, index) {
  const levels = merkleLevels(leaves);
  const proof = [];
  for (let d = 0, i = index; d < levels.length - 1; d++, i >>= 1) proof.push(levels[d][i ^ 1]);
  return proof;
}
function merkleVerify(root, leaf, index, proof) {
  let h = by(leaf);
  for (let d = 0, i = index; d < proof.length; d++, i >>= 1) h = i & 1 ? H(by(proof[d]), h) : H(h, by(proof[d]));
  return hx(h) === hx(root);
}


/** Card c is the point (c + 1) G. */
const CARD_POINTS = [];
const CARD_BYTES = [];
const CARD_OF = new Map();
{
  let p = G;
  for (let c = 0; c < CARDS; c++) { CARD_POINTS.push(p); p = p.add(G); }
  const all = encMany(CARD_POINTS);
  for (let c = 0; c < CARDS; c++) {
    CARD_BYTES.push(all.subarray(64 * c, 64 * c + 64));
    CARD_OF.set(toHex(CARD_BYTES[c]), c);
  }
}
const cardLeaf = (c) => H(word(c), CARD_BYTES[c]);
const CARD_LEAVES = CARD_BYTES.map((_, c) => cardLeaf(c));
const CARD_ROOT = toHex(merkleRoot(CARD_LEAVES));
const cardProof = (c) => merkleProof(CARD_LEAVES, c).map(toHex);
/** The card a point is, or -1. */
const cardOfPoint = (p) => { const c = CARD_OF.get(toHex(enc(p))); return c === undefined ? -1 : c; };


/** A deck is 52 locked cards [{ A, B }]. Its bytes: 52 x (A, B), 128 bytes each. */
function deckBytes(deck) {
  const pts = [];
  for (const c of deck) { pts.push(c.A, c.B); }
  return encMany(pts);
}
function deckFromBytes(bytes) {
  const b = by(bytes);
  if (b.length !== CARDS * 128) throw new Error('a deck is 52 x 128 bytes');
  const deck = [];
  for (let i = 0; i < CARDS; i++) deck.push({ A: dec(b.subarray(128 * i, 128 * i + 64)), B: dec(b.subarray(128 * i + 64, 128 * i + 128)) });
  return deck;
}
const leavesOfBytes = (b) => Array.from({ length: CARDS }, (_, i) => H(word(i), b.subarray(128 * i, 128 * i + 128)));
/** The deck's fingerprint: the Merkle root over keccak(i, A, B). */
const deckRootOfBytes = (b) => toHex(merkleRoot(leavesOfBytes(by(b))));
const deckRoot = (deck) => deckRootOfBytes(deckBytes(deck));
const deckProofOfBytes = (b, i) => merkleProof(leavesOfBytes(by(b)), i).map(toHex);

const jointKey = (keys) => fast(keys.reduce((a, k) => a.add(k), ZERO));

/** The public starting deck: card c locked with the scalar 1. */
const deck0 = (PK) => CARD_POINTS.map((M) => ({ A: G, B: M.add(PK) }));

const relock = (c, s, PK) => ({ A: c.A.add(mulG(s)), B: c.B.add(mul(PK, s)) });


const answerBytes = (idx, sc) => concat([Uint8Array.from(idx), ...sc.map((s) => word(s))]);

function shuffleChallenge(deckKey, keysHash, index, inRoot, outRoot, shadowsHash) {
  return big(H(by(deckKey), by(keysHash), word(index), by(inRoot), by(outRoot), by(shadowsHash)));
}

/**
 * Shuffle `inDeck` (relock every card, reorder) and prove it. Returns { out, proof } where proof =
 * { inRoot, outRoot, shadows: [root of each shadow], answers: [0x: 52 index bytes, then 52 scalars] }.
 * `secret` (optional) fixes the permutation and scalars: only for vectors and attack tests.
 */
function shuffle(inDeck, PK, deckKey, keysHash, index, rng = defaultRng, secret = null) {
  const perm = secret ? secret.perm : randPerm(CARDS, rng);
  const s = secret ? secret.s : perm.map(() => randScalar(rng));
  const out = perm.map((src, i) => relock(inDeck[src], s[i], PK));
  const inRoot = deckRoot(inDeck);
  const outRoot = deckRoot(out);
  const us = [];
  const ts = [];
  const shadows = [];
  for (let k = 0; k < SHADOWS; k++) {
    const u = randPerm(CARDS, rng);
    const t = u.map(() => randScalar(rng));
    us.push(u); ts.push(t);
    shadows.push(deckRoot(u.map((src, i) => relock(inDeck[src], t[i], PK))));
  }
  const bits = shuffleChallenge(deckKey, keysHash, index, inRoot, outRoot, toHex(H(...shadows.map(by))));
  const answers = [];
  for (let k = 0; k < SHADOWS; k++) {
    if (((bits >> BigInt(k)) & 1n) === 0n) {
      answers.push(toHex(answerBytes(us[k], ts[k])));
    } else {
      const uinv = new Array(CARDS);
      us[k].forEach((src, m) => { uinv[src] = m; });
      const w = perm.map((src) => uinv[src]);
      const d = perm.map((_, i) => mod(s[i] - ts[k][w[i]]));
      answers.push(toHex(answerBytes(w, d)));
    }
  }
  return { out, perm, s, proof: { inRoot, outRoot, shadows, answers } };
}

function readAnswer(answer) {
  const b = by(answer);
  if (b.length !== CARDS * 33) return null;
  const idx = Array.from(b.subarray(0, CARDS));
  if (!isPerm(idx, CARDS)) return null;
  const sc = [];
  for (let i = 0; i < CARDS; i++) {
    const v = big(b.subarray(CARDS + 32 * i, CARDS + 32 * i + 32));
    if (v >= Q) return null;
    sc.push(v);
  }
  return { idx, sc };
}

/** The shadow a proof's answer k stands for, rebuilt from the input (bit 0) or back from the output (bit 1). */
function rebuildShadow(inDeck, outDeck, PK, bit, ans) {
  const sh = new Array(CARDS);
  if (bit === 0) {
    for (let i = 0; i < CARDS; i++) sh[i] = relock(inDeck[ans.idx[i]], ans.sc[i], PK);
  } else {
    for (let i = 0; i < CARDS; i++) sh[ans.idx[i]] = relock(outDeck[i], Q - ans.sc[i], PK);
  }
  return sh;
}

/**
 * Check a shuffle proof. Returns { ok: true } or { ok: false, why, shadow } (the first shadow that fails: what a
 * `proveBadShuffle` names).
 */
function verifyShuffle(inDeck, outDeck, PK, deckKey, keysHash, index, proof) {
  if (!proof || proof.shadows.length !== SHADOWS || proof.answers.length !== SHADOWS) return { ok: false, why: 'shape' };
  if (deckRoot(inDeck) !== hx(proof.inRoot)) return { ok: false, why: 'input' };
  if (deckRoot(outDeck) !== hx(proof.outRoot)) return { ok: false, why: 'output' };
  const bits = shuffleChallenge(deckKey, keysHash, index, proof.inRoot, proof.outRoot, toHex(H(...proof.shadows.map(by))));
  for (let k = 0; k < SHADOWS; k++) {
    const ans = readAnswer(proof.answers[k]);
    if (!ans) return { ok: false, why: 'answer', shadow: k };
    const bit = Number((bits >> BigInt(k)) & 1n);
    if (deckRoot(rebuildShadow(inDeck, outDeck, PK, bit, ans)) !== hx(proof.shadows[k])) return { ok: false, why: 'shadow', shadow: k };
  }
  return { ok: true };
}

const shadowsHashOf = (proof) => toHex(H(...proof.shadows.map(by)));
const answersHashOf = (proof) => toHex(H(...proof.answers.map((a) => H(by(a)))));


const TAG_KEY = utf8('confetti.poker.key');
const TAG_PIECE = utf8('confetti.poker.piece');
const TAG_WRAP = utf8('confetti.poker.wrapped');
const addr32 = (a) => concat([new Uint8Array(12), by(a)]);

const publicKey = (x) => fast(mulG(x));

/** Proof of knowing a key's secret, bound to the dealers' contract and the dealer's address: 64 bytes (e, z). */
function proveKey(x, book, dealer, rng = defaultRng) {
  const w = randScalar(rng);
  const P = mulG(x);
  const e = challenge(TAG_KEY, addr32(book), addr32(dealer), enc(P), enc(mulG(w)));
  return toHex(concat([word(e), word(mod(w + e * x))]));
}
function verifyKey(P, book, dealer, proof) {
  const b = by(proof);
  if (b.length !== 64 || P.equals(ZERO)) return false;
  const e = big(b.subarray(0, 32));
  const z = big(b.subarray(32));
  if (e >= Q || z >= Q) return false;
  const R = mulG(z).subtract(mulPub(P, e));
  return e === challenge(TAG_KEY, addr32(book), addr32(dealer), enc(P), enc(R));
}

const TAG_HOLE = utf8('confetti.poker.holekey');
const holeChallenge = (where, Y, R) => challenge(TAG_HOLE, word(where.chainId), addr32(where.contract), word(where.table), word(where.handId), word(where.sitId), enc(Y), enc(R));

/**
 * Proof that whoever made the one-hand key Y = y G knows y (BN254.verifyHoleKey): 64 bytes (e, z), bound to
 * where = { chainId, contract (the table contract), table, handId, sitId }. A demand for hole cards needs it, so no
 * player can name a key no dealer can wrap a piece for.
 */
function proveHoleKey(y, where, rng = defaultRng) {
  const w = randScalar(rng);
  const e = holeChallenge(where, mulG(y), mulG(w));
  return toHex(concat([word(e), word(mod(w + e * mod(y)))]));
}
/** Whether a one-hand key Y (a point) is a real point other than infinity and the proof holds for `where`. */
function verifyHoleKey(Y, where, proof) {
  let b;
  try { b = by(proof); } catch (err) { return false; }
  if (!b || b.length !== 64 || !Y || Y.equals(ZERO)) return false;
  const e = big(b.subarray(0, 32));
  const z = big(b.subarray(32));
  if (e >= Q || z >= Q) return false;
  return e === holeChallenge(where, Y, mulG(z).subtract(mulPub(Y, e)));
}

/** A dealer's public piece of the locked card with first half A: 128 bytes (S, e, z). */
function piece(x, A, rng = defaultRng) {
  const P = mulG(x);
  const S = mul(A, x);
  const w = randScalar(rng);
  const e = challenge(TAG_PIECE, enc(P), enc(A), enc(S), enc(mulG(w)), enc(mul(A, w)));
  return toHex(concat([enc(S), word(e), word(mod(w + e * x))]));
}
/** The piece's point when its proof holds for the dealer's key P, else null. */
function verifyPiece(P, A, pieceBytes) {
  let S; let e; let z;
  try {
    const b = by(pieceBytes);
    if (b.length !== 128) return null;
    S = dec(b.subarray(0, 64)); e = big(b.subarray(64, 96)); z = big(b.subarray(96));
  } catch (err) { return null; }
  if (e >= Q || z >= Q || S.equals(ZERO)) return null;
  const R1 = mulG(z).subtract(mulPub(P, e));
  const R2 = mulPub(A, z).subtract(mulPub(S, e));
  return e === challenge(TAG_PIECE, enc(P), enc(A), enc(S), enc(R1), enc(R2)) ? S : null;
}

/** A piece wrapped for the holder of Y = y G: 224 bytes (K, E, e, zx, zk). */
function wrapPiece(x, A, Y, rng = defaultRng) {
  const P = mulG(x);
  const k = randScalar(rng);
  const K = mulG(k);
  const E = mul(A, x).add(mul(Y, k));
  const a = randScalar(rng);
  const b = randScalar(rng);
  const e = challenge(TAG_WRAP, enc(P), enc(A), enc(Y), enc(K), enc(E), enc(mulG(a)), enc(mulG(b)), enc(mul(A, a).add(mul(Y, b))));
  return toHex(concat([enc(K), enc(E), word(e), word(mod(a + e * x)), word(mod(b + e * k))]));
}
/** { K, E } when the wrapped piece's proof holds, else null. Anyone can check it; only y opens it. */
function verifyWrapped(P, A, Y, wrapped) {
  let K; let E; let e; let zx; let zk;
  try {
    const b = by(wrapped);
    if (b.length !== 224) return null;
    K = dec(b.subarray(0, 64)); E = dec(b.subarray(64, 128));
    e = big(b.subarray(128, 160)); zx = big(b.subarray(160, 192)); zk = big(b.subarray(192));
  } catch (err) { return null; }
  if (e >= Q || zx >= Q || zk >= Q || Y.equals(ZERO)) return null;
  const A1 = mulG(zx).subtract(mulPub(P, e));
  const A2 = mulG(zk).subtract(mulPub(K, e));
  const A3 = mulPub(A, zx).add(mulPub(Y, zk)).subtract(mulPub(E, e));
  return e === challenge(TAG_WRAP, enc(P), enc(A), enc(Y), enc(K), enc(E), enc(A1), enc(A2), enc(A3)) ? { K, E } : null;
}
/** The piece inside a checked wrapped piece, for the holder of y. */
const unwrap = (w, y) => w.E.subtract(mul(w.K, y));

/** The card of a locked card given every dealer's piece (points), or -1 when they do not open to a card. */
const openCard = (ct, pieces) => cardOfPoint(pieces.reduce((m, S) => m.subtract(S), ct.B));


const DOMAIN_TYPE = 'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)';
const BOOK_NAME = 'confetti poker dealers';
const th = (s) => keccak256Bytes(utf8(s));
const TYPES = {
  Shuffle: 'Shuffle(bytes32 deckKey,bytes32 keysHash,uint256 index,bytes32 inRoot,bytes32 outRoot,bytes32 shadowsHash,bytes32 answersHash)',
  Piece: 'Piece(bytes32 deckKey,uint256 index,bytes32 to,bytes32 piece)',
  Attestation: 'Attestation(bytes32 packageId,bytes32 queryHash,bytes32 resultHash,uint64 blockNumber,bytes32 blockHash)',
  HoleKey: 'HoleKey(uint256 table,uint256 handId,uint32 sitId,bytes32 yx,bytes32 yy)',
  Result: 'Result(uint256 table,uint256 handId,bytes32 start,bytes32 last,bytes32 cards,bytes32 next)',
  Skip: 'Skip(uint256 table,uint256 handId,bytes32 commit,bytes32 next,uint64 until)',
  Timeout: 'Timeout(uint256 table,uint256 handId,uint256 seat,bytes32 seats,bytes32 start,bytes32 record,uint64 until)',
  Change: 'Change(uint256 table,uint256 handId,bytes32 commit,bytes32 dealers,bytes32 next)',
  Record: 'Record(uint256 table,uint256 handId,bytes32 start,bytes32 prev)',
};
const typed = (sep, structHash) => toHex(H(new Uint8Array([0x19, 0x01]), by(sep), structHash));
/** The dealers' contract's domain: { chainId, contract }. */
const bookDomain = (d) => toHex(H(th(DOMAIN_TYPE), th(BOOK_NAME), th('1'), word(d.chainId), addr32(d.contract)));
/** The table contract's domain (the same as phase 1's messages). */
const tableDomain = (d) => toHex(H(th(DOMAIN_TYPE), th('confetti poker'), th('1'), word(d.chainId), addr32(d.contract)));

/** The Blockfront domain: fixed, chain 999, no contract (BlockfrontTypes.DOMAIN_SEPARATOR). */
const BLOCKFRONT_DOMAIN = '0x4046155f5778e9054a1a3dda2b9d2c85f76fe5928d759d3cea2cb79de97cf0bb';
const DECK_PACKAGE = toHex(th('confetti.poker.deck.v1'));
const NO_BLOCK = (1n << 64n) - 1n;

const deckKeyOf = (chainId, tableContract, table, deckNo) => toHex(H(word(chainId), addr32(tableContract), word(table), word(deckNo)));
/** keys: [{ dealer, key: Point }] in the set's order. */
const keysHashOf = (keys) => toHex(H(...keys.map((k) => concat([addr32(k.dealer), enc(k.key)]))));
const dealersHashOf = (dealers) => toHex(H(...dealers.map(addr32)));
const commitOf = (deckKey, keysHash, root, shufflesHash) => toHex(H(by(deckKey), by(keysHash), by(root), by(shufflesHash)));
const shufflesHashOf = (digests) => toHex(H(...digests.map(by)));

const shuffleDigest = (domain, deckKey, keysHash, index, proof) => typed(bookDomain(domain), H(
  th(TYPES.Shuffle), by(deckKey), by(keysHash), word(index), by(proof.inRoot), by(proof.outRoot), by(shadowsHashOf(proof)), by(answersHashOf(proof))));
/** `to`: keccak of the player's one-hand key Y for a wrapped piece, 0 for a public one. */
const pieceDigest = (domain, deckKey, index, to, pieceBytes) => typed(bookDomain(domain), H(
  th(TYPES.Piece), by(deckKey), word(index), by(to), H(by(pieceBytes))));
const toOfKey = (Y) => toHex(H(enc(Y)));
const PUBLIC_TO = toHex(new Uint8Array(32));
/** What a dealer signs for a deck: a Blockfront attestation whose result is the deck's commit. */
const attestationDigest = (deckKey, commit) => typed(BLOCKFRONT_DOMAIN, H(
  th(TYPES.Attestation), by(DECK_PACKAGE), by(deckKey), by(commit), word(NO_BLOCK), new Uint8Array(32)));

const holeKeyDigest = (domain, table, handId, sitId, Y) => typed(tableDomain(domain), H(th(TYPES.HoleKey), word(table), word(handId), word(sitId), enc(Y)));
/** As the contract hashes a uint8[]: one 32-byte word a card. */
const cardsHash = (cards) => toHex(H(...Array.from(cards).map((c) => word(c))));
/** start: the hash of the hand's deal-ins; last: the running hash after its last entry (one history of the hand). */
const resultDigest = (domain, table, handId, start, last, cards, next) => typed(tableDomain(domain), H(
  th(TYPES.Result), word(table), word(handId), by(start), by(last), by(cardsHash(cards)), by(next)));
/**
 * What the table's operator signs to ask a dealer to shuffle or check a deck (M4): the dealer's endpoints for decks
 * answer only the operator, only for the table's next deck number or the one after. op: 'shuffle' or 'attest';
 * bodyHash: keccak of the shuffle's input deck (0 for the first dealer) or of the shuffles' signatures, in order.
 */
const requestDigest = (chainId, tableContract, op, table, deckNo, bodyHash) => toHex(H(th('confetti.poker.dealer.request.v1'), word(chainId), addr32(tableContract), th(op), word(table), word(deckNo), by(bodyHash)));

/** What a dealer signs for the first record of a hand it saw up to an entry: the start and the running hash after it. */
const recordDigest = (domain, table, handId, start, prev) => typed(tableDomain(domain), H(th(TYPES.Record), word(table), word(handId), by(start), by(prev)));
/** until: the last second (chain time) the skip may be sent; the dealer gives no piece of the hand before then (table-1). */
const skipDigest = (domain, table, handId, commit, next, until) => {
  if (until === undefined) throw new Error('skipDigest: until is required');
  return typed(tableDomain(domain), H(th(TYPES.Skip), word(table), word(handId), by(commit), by(next), word(until)));
};
/** record: keccak of each entry's kind, then each entry's amount, a 32-byte word each. */
const recordHash = (kinds, amounts) => toHex(H(...kinds.map((k) => word(k)), ...amounts.map((a) => word(a))));
/** The hash of a line-up as the contract hashes a uint8[] (abi.encodePacked: one 32-byte word a seat). */
const seatsHash = (seats) => toHex(H(...Array.from(seats).map((s) => word(s))));
/**
 * seats: the hand's line-up (ascending seat numbers; showdown-1: the dealers sign it). until: the last second (chain
 * time) the announcement may be sent; the dealer takes no entry of the seat at that spot but the chain's before then
 * (showdown-2).
 */
const timeoutDigest = (domain, table, handId, seat, seats, start, kinds, amounts, until) => {
  if (until === undefined || !Array.isArray(seats)) throw new Error('timeoutDigest: seats and until are required');
  return typed(tableDomain(domain), H(
    th(TYPES.Timeout), word(table), word(handId), word(seat), by(seatsHash(seats)), by(start), by(recordHash(kinds, amounts)), word(until)));
};
const changeDigest = (domain, table, handId, commit, dealers, next) => typed(tableDomain(domain), H(
  th(TYPES.Change), word(table), word(handId), by(commit), by(dealersHashOf(dealers)), by(next)));

module.exports = {
  Point, Q, FP, G, ZERO, SHADOWS, CARDS,
  enc, encMany, dec, mulG, mul, mulPub, fast, randScalar, randPerm, isPerm,
  merkleRoot, merkleProof, merkleVerify,
  CARD_POINTS, CARD_ROOT, cardLeaf, cardProof, cardOfPoint,
  deckBytes, deckFromBytes, deckRoot, deckRootOfBytes, deckProofOfBytes, jointKey, deck0, relock,
  shuffle, verifyShuffle, readAnswer, rebuildShadow, shuffleChallenge, shadowsHashOf, answersHashOf,
  publicKey, proveKey, verifyKey, proveHoleKey, verifyHoleKey, piece, verifyPiece, wrapPiece, verifyWrapped, unwrap, openCard,
  TYPES, bookDomain, tableDomain, BLOCKFRONT_DOMAIN, DECK_PACKAGE, NO_BLOCK,
  deckKeyOf, keysHashOf, dealersHashOf, commitOf, shufflesHashOf, shuffleDigest, pieceDigest, toOfKey, PUBLIC_TO,
  attestationDigest, holeKeyDigest, cardsHash, resultDigest, recordDigest, requestDigest, skipDigest, recordHash, seatsHash, timeoutDigest, changeDigest,
};

}];
// ---- poker/node_modules/@noble/curves/bn254.js
defs[30] = [{"@noble/hashes/sha256":3,"./abstract/weierstrass.js":10,"./_shortw_utils.js":13,"./abstract/modular.js":8}, function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bn254 = void 0;
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
const sha256_1 = require("@noble/hashes/sha256");
const weierstrass_js_1 = require("./abstract/weierstrass.js");
const _shortw_utils_js_1 = require("./_shortw_utils.js");
const modular_js_1 = require("./abstract/modular.js");
/**
 * bn254 pairing-friendly curve.
 * Previously known as alt_bn_128, when it had 128-bit security.
 * Recent research shown it's weaker, the naming has been adjusted to its prime bit count.
 * https://github.com/zcash/zcash/issues/2502
 */
exports.bn254 = (0, weierstrass_js_1.weierstrass)({
    a: BigInt(0),
    b: BigInt(3),
    Fp: (0, modular_js_1.Field)(BigInt('0x30644e72e131a029b85045b68181585d97816a916871ca8d3c208c16d87cfd47')),
    n: BigInt('0x30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001'),
    Gx: BigInt(1),
    Gy: BigInt(2),
    h: BigInt(1),
    ...(0, _shortw_utils_js_1.getHash)(sha256_1.sha256),
});
}];
// ---- poker/lib/hand2.js
defs[31] = [{"../client/eip712":16,"../client/sign":1,"../client/seeds":17,"./rules":19,"./rulesT":21,"./deck":23}, function (module, exports, require) {
'use strict';

const E = require('../client/eip712');
const { recover, sameAddress } = require('../client/sign');
const { seedFits } = require('../client/seeds');
const rules = require('./rules');
const rulesT = require('./rulesT');

/** The rules a hand is played by: the cash table's, or the tournament's (`facts.rules === 'T'`: a blind is posted short). */
const rulesOf = (facts) => (facts && facts.rules === 'T' ? rulesT : rules);
const deck = require('./deck');

class RecordError extends Error {
  constructor(code, detail) {
    super(code + (detail === undefined ? '' : ': ' + detail));
    this.code = code;
  }
}

/**
 * facts: { domain: { chainId, contract }, table, handId, commit, lastButton, smallBlind, bigBlind, rakeBps, rakeCap,
 *          rules ('T': a tournament's hand, PokerRulesT; else the cash table's),
 *          seats: [{ seat, sitId, key, player, stack, seedCommit, seedHand, leaving }] } (the chain's, for the seats
 *          of the line-up, ascending).
 * record: { deals: [{ seat, playerSeed, r, vs }], actions: [{ kind, amount, r, vs }] }.
 * opts.timeoutStands(index, prev, seat): for a time-out entry, whether its announcement stands on chain (default:
 *          no time-out is taken).
 * Returns { n, start, prev, state, actors, index, button, live, over, showdown, due, seats, digests, lineup }.
 */
function checkRecord(facts, record, opts = {}) {
  const deals = record.deals || [];
  const n = deals.length;
  if (n < rules.MIN_PLAYERS || n > rules.MAX_PLAYERS) throw new RecordError('BadPlayerCount');
  if (!facts.commit || BigInt(facts.commit) === 0n) throw new RecordError('NoDeck');
  const seats = [];
  let button = 0;
  let found = false;
  for (let i = 0; i < n; i++) {
    const d = deals[i];
    const s = (facts.seats || []).find((x) => Number(x.seat) === Number(d.seat));
    if (!s || BigInt(s.player) === 0n) throw new RecordError('SeatEmpty', d.seat);
    if (i > 0 && Number(d.seat) <= Number(deals[i - 1].seat)) throw new RecordError('BadSeats');
    if (s.leaving) throw new RecordError('PlayerLeaving', d.seat);
    if (!seedFits(d.playerSeed, s.seedCommit, s.seedHand, facts.handId)) throw new RecordError('WrongPlayerSeed', i);
    seats.push(s);
    if (!found && Number(d.seat) > Number(facts.lastButton)) { button = i; found = true; }
  }
  const lineup = E.lineupOf(seats.map((s) => ({ seat: s.seat, sitId: s.sitId, seedCommit: s.seedCommit, seedHand: s.seedHand, stack: s.stack })));
  const digests = deals.map((d, i) => E.dealInDigest(facts.domain, {
    table: facts.table, handId: facts.handId, commit: facts.commit, playerSeed: d.playerSeed, stackBefore: seats[i].stack,
    seat: d.seat, sitId: seats[i].sitId, lineup,
  }));
  deals.forEach((d, i) => {
    if (!sameAddress(recover(digests[i], d.r, d.vs), seats[i].key)) throw new RecordError('BadDealInSignature', i);
  });
  const start = E.chainStart(digests);
  const state = rulesOf(facts).start(facts, seats.map((s) => BigInt(s.stack)), button);
  const actors = [];
  const prevs = [start];
  let prev = start;
  (record.actions || []).forEach((a, i) => {
    let actor;
    try { actor = rulesOf(facts).act(state, a.kind, a.amount || 0n); } catch (e) { throw new RecordError('IllegalAction', i + ' ' + e.message); }
    if (Number(a.kind) === rules.TIMEOUT) {
      if (!opts.timeoutStands || !opts.timeoutStands(i, prev, seats[actor])) throw new RecordError('TimeoutNotAnnounced', i);
    } else {
      const digest = E.actionDigest(facts.domain, { table: facts.table, handId: facts.handId, index: i, kind: a.kind, amount: a.amount || 0n, prev });
      if (!sameAddress(recover(digest, a.r, a.vs), seats[actor].key)) throw new RecordError('BadActionSignature', i);
    }
    actors.push(actor);
    prev = E.chainNext(prev, a.kind, a.amount || 0n);
    prevs.push(prev);
  });
  const all = (1 << n) - 1;
  const live = all & ~state.folded;
  let liveCount = 0;
  for (let i = 0; i < n; i++) if (live & (1 << i)) liveCount++;
  const showdown = state.over && liveCount > 1;
  const index = deck.deal(facts.commit, deals.map((d) => d.playerSeed), facts.table, facts.handId);
  const street = showdown ? 3 : state.street;
  const due = { hole: [], board: [], shown: [] };
  for (let i = 0; i < n; i++) due.hole.push([2 * i, 2 * i + 1]);
  if (street >= 1) due.board.push(2 * n, 2 * n + 1, 2 * n + 2);
  if (street >= 2) due.board.push(2 * n + 3);
  if (street >= 3) due.board.push(2 * n + 4);
  if (showdown) for (let i = 0; i < n; i++) if (live & (1 << i)) due.shown.push(2 * i, 2 * i + 1);
  let pot = 0n;
  for (const c of state.committed) pot += c;
  return { n, start, prev, prevs, state, actors, index, button, live, liveCount, over: state.over, showdown, street, due, seats, digests, lineup, pot };
}

/** The cards array of a settle (255: not shown) from the cards known by place: { place: card }. */
function cardsOfSettle(n, showdown, live, known) {
  const cards = [];
  for (let p = 0; p < 2 * n + 5; p++) {
    const must = showdown && (p >= 2 * n || (live & (1 << (p >> 1))) !== 0);
    if (must && known[p] === undefined) throw new RecordError('CardMissing', p);
    cards.push(must ? known[p] : 255);
  }
  return cards;
}

/** The table's and its seats' facts from PokerTable2.getTable's answer (ethers result), for the seats dealt in. */
function factsOf(domain, level, table, got) {
  const t = got[0] || got.t;
  const ss = got[1] || got.seats;
  const handId = Number(t.handId);
  const seats = [];
  for (let i = 0; i < 6; i++) {
    const s = ss[i];
    if (BigInt(s.player) === 0n) continue;
    seats.push({
      seat: i, player: String(s.player).toLowerCase(), key: String(s.key).toLowerCase(), stack: BigInt(s.stack), sitId: Number(s.sitId),
      seedCommit: String(s.seedCommit).toLowerCase(), seedHand: Number(s.seedHand), leaving: Number(s.leaveAt) !== 0 && handId > Number(s.leaveHand),
      leaveAt: Number(s.leaveAt),
    });
  }
  return {
    domain, table: Number(table), handId, commit: String(t.commit).toLowerCase(), lastButton: Number(t.lastButton),
    rakeBps: Number(t.rakeBps), rakeCap: BigInt(t.rakeCap), smallBlind: BigInt(level.smallBlind), bigBlind: BigInt(level.bigBlind), seats,
    ...(level.rules ? { rules: level.rules } : {}),
  };
}

/**
 * For a record with time-outs: ask the chain about each one's announcement (clockOf(index, prev) -> the contract's
 * Clock; now: the chain's time) and return the `timeoutStands` checkRecord takes. A time-out stands when it was
 * announced for that seat's sitting UNDER THIS HAND'S LINE-UP (the clock's mask: showdown-1) at least 30 seconds ago
 * and was not answered with a legal action (PokerHands._stands).
 */
async function timeoutChecker(facts, record, clockOf, now) {
  const spots = [];
  if (!(record.actions || []).some((a) => Number(a.kind) === rules.TIMEOUT)) return () => false;
  checkRecord(facts, record, { timeoutStands: (index, prev, seat) => { spots.push({ index, prev, seat }); return true; } });
  const ok = new Set();
  const t = Number(await now());
  const mask = (record.deals || []).reduce((m, d) => m | (1 << Number(d.seat)), 0);
  for (const sp of spots) {
    const c = await clockOf(sp.index, sp.prev);
    const at = Number(c.at);
    if (at !== 0 && Number(c.seat) === Number(sp.seat.seat) && Number(c.sitId) === Number(sp.seat.sitId) && Number(c.mask) === mask && t >= at + 30 && !(Number(c.kind) !== 0 && c.legal)) {
      ok.add(sp.index + ':' + sp.prev);
    }
  }
  return (index, prev) => ok.has(index + ':' + prev);
}

module.exports = { checkRecord, cardsOfSettle, factsOf, timeoutChecker, RecordError, rulesOf };

}];
// ---- poker/client/book2.js
defs[32] = [{}, function (module, exports, require) {
'use strict';

class PieceBook {
  /** o: { n (players dealt in) } */
  constructor(o) {
    this.n = o.n;
    this.known = new Map(); // place in the deal -> card (opened and checked here)
    this.falsePieces = []; // { place, dealer, index, evidence }
  }

  add(place, card) {
    if (this.known.has(place) && this.known.get(place) !== card) throw new Error('place ' + place + ' was opened to two cards');
    this.known.set(place, card);
  }

  cardsAt(from, count) {
    const out = [];
    for (let k = 0; k < count; k++) out.push(this.known.get(from + k));
    return out;
  }

  hole(i) { return this.cardsAt(2 * i, 2); }

  board() {
    const out = [];
    for (let k = 0; k < 5; k++) { const c = this.known.get(2 * this.n + k); if (c === undefined) break; out.push(c); }
    return out;
  }
}

module.exports = { PieceBook };

}];
var cache = [];
function load(id) {
  if (cache[id]) return cache[id].exports;
  var module = cache[id] = { exports: {} };
  var deps = defs[id][0];
  defs[id][1].call(module.exports, module, module.exports, function (request) { return load(deps[request]); });
  return module.exports;
}
root.ConfettiPoker = load(0);
})(typeof globalThis !== 'undefined' ? globalThis : self);
