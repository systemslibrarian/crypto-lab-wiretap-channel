import { describe, expect, it } from 'vitest';
import { advantageFrom, distillationOdds, runDistillation, traceBlock, type Channels } from './satellite';
import { reconcile, type B } from './reconcile';
import { amplifyState, entropyBudget, minEntropy, outputLength, toeplitzHash, toeplitzSeed } from './amplify';
import { expectedQber, runBb84, SHOR_PRESKILL_QBER } from '../quantum/bb84';
import { h2 } from '../wiretap/capacity';
import { seeded } from '../testing/seeded';
import { wilson } from '../rng';

const PAGE: Channels = { epsA: 0.2, epsB: 0.2, epsE: 0.15 };

/**
 * Independent route for advantage distillation: enumerate every assignment of
 * V, the source bits R and the three noise bits per position, weight it, run
 * the protocol literally, and let Eve pick the likelier V given her whole view
 * (not just a count). Exponential, so only small N.
 */
function bruteForce(ch: Channels, N: number): { accept: number; bobError: number; eveError: number } {
  const p = (bit: number, eps: number) => (bit ? eps : 1 - eps);
  let accept = 0;
  let bobWrong = 0;
  const eveView = new Map<string, [number, number]>(); // view -> [P(view, V=0, accept), P(view, V=1, accept)]
  const patterns = 1 << (3 * N);
  for (let v = 0; v < 2; v++) {
    for (let pat = 0; pat < patterns; pat++) {
      let w = 0.5; // V
      let agree = true;
      let first = -1;
      const eve: number[] = [];
      for (let i = 0; i < N; i++) {
        const a = (pat >> (3 * i)) & 1;
        const b = (pat >> (3 * i + 1)) & 1;
        const e = (pat >> (3 * i + 2)) & 1;
        w *= p(a, ch.epsA) * p(b, ch.epsB) * p(e, ch.epsE);
        // R cancels: Bob reads V ^ a ^ b, Eve reads V ^ a ^ e
        const bobBit = v ^ a ^ b;
        if (first < 0) first = bobBit;
        else if (bobBit !== first) agree = false;
        eve.push(v ^ a ^ e);
      }
      if (!agree) continue;
      accept += w;
      if (first !== v) bobWrong += w;
      const key = eve.join('');
      const cur = eveView.get(key) ?? [0, 0];
      cur[v] += w;
      eveView.set(key, cur);
    }
  }
  let eveRight = 0;
  for (const [w0, w1] of eveView.values()) eveRight += Math.max(w0, w1);
  return { accept, bobError: bobWrong / accept, eveError: 1 - eveRight / accept };
}

describe('Maurer: advantage distillation odds', () => {
  it('at N = 1 the odds are the raw disagreement rates', () => {
    const o = distillationOdds(PAGE, 1);
    expect(o.accept).toBe(1);
    expect(o.bobError).toBeCloseTo(0.32, 12);
    expect(o.eveError).toBeCloseTo(0.29, 12);
    expect(o.pAE).toBeLessThan(o.pAB); // Eve starts with the better channel
  });

  it('matches a literal brute-force run of the protocol for N = 1..4', () => {
    for (const ch of [PAGE, { epsA: 0.1, epsB: 0.3, epsE: 0.2 }, { epsA: 0.25, epsB: 0.25, epsE: 0.05 }]) {
      for (let N = 1; N <= 4; N++) {
        const o = distillationOdds(ch, N);
        const bf = bruteForce(ch, N);
        expect(o.accept).toBeCloseTo(bf.accept, 12);
        expect(o.bobError).toBeCloseTo(bf.bobError, 12);
        expect(o.eveError).toBeCloseTo(bf.eveError, 12);
      }
    }
  });

  it('clean channels for Alice and Bob: the impossible disagreement contributes nothing, and Eve errs at her own flip rate', () => {
    for (const N of [1, 2, 3, 8]) {
      const o = distillationOdds({ epsA: 0, epsB: 0, epsE: 0.18 }, N);
      expect(o.accept).toBe(1);
      expect(o.bobError).toBe(0);
      expect(Number.isFinite(o.eveError)).toBe(true);
    }
    // N = 2: both copies flipped (0.0324) or one flipped, a tie Eve loses half the time (0.1476).
    expect(distillationOdds({ epsA: 0, epsB: 0, epsE: 0.18 }, 2).eveError).toBeCloseTo(0.18, 12);
    expect(distillationOdds({ epsA: 0, epsB: 0, epsE: 0.18 }, 1).eveError).toBeCloseTo(0.18, 12);
    expect(advantageFrom({ epsA: 0, epsB: 0, epsE: 0.18 })).toBe(1);
  });

  it('on the page channels Bob overtakes Eve from N = 2, although Eve hears the satellite better', () => {
    expect(advantageFrom(PAGE)).toBe(2);
    const o4 = distillationOdds(PAGE, 4);
    expect(o4.bobError).toBeLessThan(o4.eveError);
  });

  it('one traced block draws exactly what the protocol run draws, and its accept rule and views are consistent', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const t = traceBlock(PAGE, 4, seeded(seed));
      const run = runDistillation(PAGE, 4, 4, seeded(seed));
      expect(run.accepted).toBe(t.accepted ? 1 : 0);
      if (t.accepted) {
        expect(run.alice[0]).toBe(t.v);
        expect(run.bob[0]).toBe(t.bobV);
        expect(run.eve[0]).toBe(t.eveGuess);
      }
      t.c.forEach((c, i) => {
        expect(c).toBe(t.x[i] ^ t.v);
        expect(t.bobView[i]).toBe(t.y[i] ^ c);
        expect(t.eveView[i]).toBe(t.z[i] ^ c);
      });
      expect(t.accepted).toBe(t.bobView.every((b) => b === t.bobView[0]));
    }
  });

  it('a seeded run lands inside the 95% interval of the exact odds', () => {
    const N = 4;
    const o = distillationOdds(PAGE, N);
    const run = runDistillation(PAGE, N, 200_000, seeded(42));
    const acc = wilson(run.accepted, run.blocks);
    expect(o.accept).toBeGreaterThan(acc.lo);
    expect(o.accept).toBeLessThan(acc.hi);
    const bob = wilson(run.bobErrors, run.accepted);
    expect(o.bobError).toBeGreaterThan(bob.lo);
    expect(o.bobError).toBeLessThan(bob.hi);
    const eve = wilson(run.eveErrors, run.accepted);
    expect(o.eveError).toBeGreaterThan(eve.lo);
    expect(o.eveError).toBeLessThan(eve.hi);
    expect(run.rawEveErrors / run.rawBits).toBeLessThan(run.rawBobErrors / run.rawBits);
  });
});

describe('Reconciliation and privacy amplification', () => {
  const rng = seeded(7);
  const alice: B[] = Array.from({ length: 2000 }, () => (rng() < 0.5 ? 1 : 0));
  const bob: B[] = alice.map((b) => (rng() < 0.05 ? ((b ^ 1) as B) : b));
  const before = alice.reduce((n: number, b, i) => n + (b !== bob[i] ? 1 : 0), 0);

  it('Cascade passes remove the differences and count every announced parity', () => {
    const r = reconcile(alice, bob, 0.05, seeded(8));
    expect(before).toBeGreaterThan(50);
    expect(r.residual).toBe(0);
    expect(r.checkPassed).toBe(true);
    expect(r.corrected).toBeGreaterThanOrEqual(before - 0); // every original error fixed once
    expect(r.leaked).toBeGreaterThan(r.corrected);
    // A lower bound counted independently of the bookkeeping: every block parity of every pass,
    // at least floor(log2 of the first block size) parities for each binary search that corrected
    // an error (later blocks are never smaller), and every final check bit.
    const blockParities = r.passes.reduce((n, p) => n + p.blocks, 0);
    const searchSteps = r.corrected * Math.floor(Math.log2(r.passes[0].blockSize));
    expect(r.leaked).toBeGreaterThanOrEqual(blockParities + searchSteps + r.checkBits);
  });

  it('the final subset check notices errors that the passes left behind', () => {
    const r = reconcile(alice, bob, 0.05, seeded(8), { passes: 0, checkBits: 32 });
    expect(r.residual).toBe(before);
    expect(r.checkPassed).toBe(false);
  });

  it('Toeplitz hashing is linear over GF(2) and agrees on equal inputs', () => {
    const t = toeplitzSeed(16, 64, seeded(3));
    const r = seeded(4);
    const x: B[] = Array.from({ length: 64 }, () => (r() < 0.5 ? 1 : 0));
    const y: B[] = Array.from({ length: 64 }, () => (r() < 0.5 ? 1 : 0));
    const xy = x.map((b, i) => (b ^ y[i]) as B);
    const hx = toeplitzHash(t, x);
    const hy = toeplitzHash(t, y);
    expect(toeplitzHash(t, xy)).toEqual(hx.map((b, i) => b ^ hy[i]));
    expect(toeplitzHash(t, [...x])).toEqual(hx);
    expect(t.diag.length).toBe(16 + 64 - 1);
  });

  it('min-entropy and output length follow the stated formulas', () => {
    expect(minEntropy(100, 0.5, 0)).toBeCloseTo(100, 12);
    expect(minEntropy(100, 0.25, 10)).toBeCloseTo(100 * -Math.log2(0.75) - 10, 12);
    expect(outputLength(80.7, 20)).toBe(40);
    expect(outputLength(30, 20)).toBe(0);
  });

  it('the verdict state follows the facts: a failed check aborts, no length means no key, and differing keys are never reported as a key', () => {
    expect(amplifyState(false, 300, true)).toBe('abort');
    expect(amplifyState(true, 0, true)).toBe('no-key');
    expect(amplifyState(true, 300, true)).toBe('key');
    expect(amplifyState(true, 300, false)).toBe('keys-differ');
  });

  it('the entropy budget adds up: start = Cascade + check + margin + key, and the key is outputLength', () => {
    for (const [bits, e, c, k, s] of [[5000, 0.3, 900, 32, 20], [5000, 0.3, 900, 32, 64], [200, 0.1, 150, 32, 20], [1000, 0.5, 0, 0, 8]] as const) {
      const b = entropyBudget(bits, e, c, k, s);
      expect(b.start).toBeCloseTo(minEntropy(bits, e, 0), 9);
      expect(b.hmin).toBeCloseTo(minEntropy(bits, e, c + k), 9);
      expect(b.key).toBe(outputLength(b.hmin, s));
      expect(b.margin).toBeGreaterThanOrEqual(Math.min(b.hmin, 2 * s) - 1e-9);
      if (b.hmin > 0) expect(b.cascade + b.check + b.margin + b.key).toBeCloseTo(b.start, 9);
    }
    // A bigger margin never gives a longer key; too little entropy gives none.
    expect(entropyBudget(5000, 0.3, 900, 32, 64).key).toBeLessThan(entropyBudget(5000, 0.3, 900, 32, 20).key);
    expect(entropyBudget(200, 0.1, 150, 32, 20).key).toBe(0);
  });
});

describe('BB84 statistics (simulated, labelled as such on the page)', () => {
  it('the abort threshold is the Shor–Preskill root of 1 - 2 h(e) = 0', () => {
    expect(1 - 2 * h2(SHOR_PRESKILL_QBER)).toBeCloseTo(0, 6);
    expect(1 - 2 * h2(SHOR_PRESKILL_QBER - 1e-4)).toBeGreaterThan(0);
    expect(1 - 2 * h2(SHOR_PRESKILL_QBER + 1e-4)).toBeLessThan(0);
  });

  it('no eavesdropper: no errors on the sifted bits', () => {
    const r = runBb84(4000, 0, seeded(1));
    expect(r.errors).toBe(0);
    expect(r.sifted).toBeGreaterThan(1800);
  });

  it('intercept-resend on every photon: the error rate is near 1/4', () => {
    const r = runBb84(40_000, 1, seeded(2));
    const w = wilson(r.errors, r.sifted);
    expect(expectedQber(1)).toBeGreaterThan(w.lo);
    expect(expectedQber(1)).toBeLessThan(w.hi);
  });
});

describe('The page defaults produce a key (exhibits 04 and 05 end to end)', () => {
  it('0.2 / 0.2 / 0.18 with N = 8 on 2,000,000 seeded bits: Eve starts ahead, ends behind, and a shared key survives', () => {
    const ch: Channels = { epsA: 0.2, epsB: 0.2, epsE: 0.18 };
    const odds = distillationOdds(ch, 8);
    expect(odds.pAE).toBeLessThan(odds.pAB);
    expect(odds.bobError).toBeLessThan(odds.eveError);
    const run = runDistillation(ch, 8, 2_000_000, seeded(2026));
    const rec = reconcile(run.alice, run.bob, odds.bobError, seeded(2027));
    expect(rec.checkPassed).toBe(true);
    expect(rec.residual).toBe(0);
    const ell = outputLength(minEntropy(run.accepted, odds.eveError, rec.leaked), 20);
    expect(ell).toBeGreaterThan(64);
    const seed = toeplitzSeed(ell, run.accepted, seeded(2028));
    expect(toeplitzHash(seed, run.alice)).toEqual(toeplitzHash(seed, rec.bob));
  }, 120_000);
});
