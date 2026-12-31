/**
 * Exhibit 4 — Maurer (1993): a secret key from correlated randomness and
 * public discussion, even when Eve hears the source better than Alice or Bob.
 *
 * The satellite model: a source broadcasts uniform random bits R_i. Alice,
 * Bob and Eve each receive them through their own binary symmetric channel,
 * with independent flip probabilities epsA, epsB, epsE.
 *
 * Advantage distillation (Maurer's repetition-code protocol): Alice takes a
 * block of N of her bits X_1..X_N, picks a secret bit V, and announces
 * C_i = X_i XOR V over an authenticated public channel. Bob computes
 * Y_i XOR C_i. If all N values agree he accepts and keeps that value as V';
 * otherwise both discard the block. Bob announces accept or reject.
 *
 * Every probability below is computed exactly from the three parameters. The
 * simulation draws real random bits and must land near these numbers.
 */
import type { Rng } from '../rng';

export interface Channels {
  readonly epsA: number;
  readonly epsB: number;
  readonly epsE: number;
}

/** Probability that two independent BSC outputs of the same bit differ. */
export const disagree = (a: number, b: number): number => a * (1 - b) + b * (1 - a);

const choose = (n: number, k: number): number => {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
};

export interface DistillationOdds {
  /** P(A and B disagree on one raw bit). */
  readonly pAB: number;
  /** P(A and E disagree on one raw bit): Eve's raw error against Alice. */
  readonly pAE: number;
  /** P(Bob accepts a block). */
  readonly accept: number;
  /** P(Bob's V' differs from V | accept). */
  readonly bobError: number;
  /** Eve's lowest possible error probability on V | accept (maximum-likelihood decoding). */
  readonly eveError: number;
  /** Eve's decision rule: guess V = 1 when this many of her N comparison bits are 1, for each count 0..N. */
  readonly eveGuess: readonly (0 | 1)[];
}

/**
 * Eve sees W_i = V XOR A_i XOR E_i, where A_i and E_i are Alice's and Eve's
 * channel flips. Bob accepts exactly when A_i XOR B_i takes one value d for
 * the whole block; given d, the positions are independent and
 *     q_d = P(A_i XOR E_i = 1 | A_i XOR B_i = d).
 * Eve does not learn d. Her likelihood for a count t of ones in W is
 *     L_v(t) = sum_d P(d | accept) q_d^mis (1 - q_d)^(N - mis),
 * with mis = t if v = 0 and N - t if v = 1. With V uniform, her best error is
 *     1/2 sum_t C(N, t) min(L_0(t), L_1(t)).
 */
export function distillationOdds(ch: Channels, N: number): DistillationOdds {
  if (!Number.isInteger(N) || N < 1) throw new RangeError('The block length must be a whole number from 1.');
  const { epsA, epsB, epsE } = ch;
  const pAB = disagree(epsA, epsB);
  const pAE = disagree(epsA, epsE);
  const accept = pAB ** N + (1 - pAB) ** N;
  const bobError = pAB ** N / accept;
  const pd = [(1 - pAB) ** N / accept, pAB ** N / accept];
  const qd = [0, 1].map((d) => {
    // P(A = a | A xor B = d) ∝ P(A = a) P(B = a xor d)
    const w0 = (1 - epsA) * (d === 0 ? 1 - epsB : epsB); // a = 0
    const w1 = epsA * (d === 0 ? epsB : 1 - epsB); // a = 1
    // An impossible d (both of Alice's and Bob's channels clean, d = 1) has no conditional
    // distribution. Its weight pd[d] is 0, so any finite q_d gives the same sum; 0 avoids 0 / 0.
    if (w0 + w1 === 0) return 0;
    const pa1 = w1 / (w0 + w1);
    // A xor E = 1: E differs from A
    return (1 - pa1) * epsE + pa1 * (1 - epsE);
  });
  const L = (v: 0 | 1, t: number): number => {
    const mis = v === 0 ? t : N - t;
    return pd[0] * qd[0] ** mis * (1 - qd[0]) ** (N - mis) + pd[1] * qd[1] ** mis * (1 - qd[1]) ** (N - mis);
  };
  let eveError = 0;
  const eveGuess: (0 | 1)[] = [];
  for (let t = 0; t <= N; t++) {
    const l0 = L(0, t);
    const l1 = L(1, t);
    eveError += 0.5 * choose(N, t) * Math.min(l0, l1);
    eveGuess.push(l1 > l0 ? 1 : 0);
  }
  return { pAB, pAE, accept, bobError, eveError, eveGuess };
}

/** The smallest block length at which Bob's error falls below Eve's, or null up to maxN. */
export function advantageFrom(ch: Channels, maxN = 40): number | null {
  for (let N = 1; N <= maxN; N++) {
    const o = distillationOdds(ch, N);
    if (o.bobError < o.eveError) return N;
  }
  return null;
}

export type B = 0 | 1;
const flip = (rng: Rng, eps: number): B => (rng() < eps ? 1 : 0);
const coin = (rng: Rng): B => (rng() < 0.5 ? 1 : 0);

export interface DistillationRun {
  readonly blocks: number;
  readonly accepted: number;
  /** Alice's secret bits V for accepted blocks. */
  readonly alice: B[];
  /** Bob's V' for accepted blocks. */
  readonly bob: B[];
  /** Eve's maximum-likelihood guesses for accepted blocks. */
  readonly eve: B[];
  readonly bobErrors: number;
  readonly eveErrors: number;
  /** Raw bit-level error counts before distillation, for the same draws. */
  readonly rawBits: number;
  readonly rawBobErrors: number;
  readonly rawEveErrors: number;
}

/**
 * Run the protocol on `bits` fresh satellite bits. Eve decodes with the exact
 * maximum-likelihood rule from distillationOdds, so the simulated Eve is the
 * strongest Eve this model allows.
 */
export function runDistillation(ch: Channels, N: number, bits: number, rng: Rng): DistillationRun {
  const odds = distillationOdds(ch, N);
  const alice: B[] = [];
  const bob: B[] = [];
  const eve: B[] = [];
  let blocks = 0;
  let rawBobErrors = 0;
  let rawEveErrors = 0;
  let rawBits = 0;
  for (let start = 0; start + N <= bits; start += N) {
    blocks++;
    const v = coin(rng);
    let bobFirst: B | null = null;
    let agree = true;
    let eveOnes = 0;
    for (let i = 0; i < N; i++) {
      const r = coin(rng);
      const x = (r ^ flip(rng, ch.epsA)) as B;
      const y = (r ^ flip(rng, ch.epsB)) as B;
      const z = (r ^ flip(rng, ch.epsE)) as B;
      rawBits++;
      if (x !== y) rawBobErrors++;
      if (x !== z) rawEveErrors++;
      const c = (x ^ v) as B; // public
      const b = (y ^ c) as B;
      if (bobFirst === null) bobFirst = b;
      else if (b !== bobFirst) agree = false;
      eveOnes += z ^ c;
    }
    if (!agree || bobFirst === null) continue;
    alice.push(v);
    bob.push(bobFirst);
    eve.push(odds.eveGuess[eveOnes]);
  }
  const bobErrors = alice.reduce<number>((n, v, i) => n + (v !== bob[i] ? 1 : 0), 0);
  const eveErrors = alice.reduce<number>((n, v, i) => n + (v !== eve[i] ? 1 : 0), 0);
  return { blocks, accepted: alice.length, alice, bob, eve, bobErrors, eveErrors, rawBits, rawBobErrors, rawEveErrors };
}

/** One block of the protocol, every bit visible: the step-by-step view on the page. */
export interface BlockTrace {
  readonly N: number;
  /** The satellite's bits R_i. */
  readonly source: B[];
  /** What Alice, Bob and Eve received. */
  readonly x: B[];
  readonly y: B[];
  readonly z: B[];
  /** Alice's secret bit V for this block. */
  readonly v: B;
  /** The public announcement C_i = X_i XOR V. */
  readonly c: B[];
  /** Bob's Y_i XOR C_i: all equal means accept. */
  readonly bobView: B[];
  /** Eve's Z_i XOR C_i, and how many of them are 1. */
  readonly eveView: B[];
  readonly eveOnes: number;
  readonly accepted: boolean;
  /** Bob's V' (meaningful only when accepted). */
  readonly bobV: B;
  /** Eve's maximum-likelihood guess at V from her count of ones. */
  readonly eveGuess: B;
}

/**
 * Draw one block exactly as runDistillation draws it (same order of random
 * draws), and keep every intermediate bit.
 */
export function traceBlock(ch: Channels, N: number, rng: Rng): BlockTrace {
  const odds = distillationOdds(ch, N);
  const v = coin(rng);
  const source: B[] = [];
  const x: B[] = [];
  const y: B[] = [];
  const z: B[] = [];
  const c: B[] = [];
  const bobView: B[] = [];
  const eveView: B[] = [];
  for (let i = 0; i < N; i++) {
    const r = coin(rng);
    source.push(r);
    x.push((r ^ flip(rng, ch.epsA)) as B);
    y.push((r ^ flip(rng, ch.epsB)) as B);
    z.push((r ^ flip(rng, ch.epsE)) as B);
    c.push((x[i] ^ v) as B);
    bobView.push((y[i] ^ c[i]) as B);
    eveView.push((z[i] ^ c[i]) as B);
  }
  const eveOnes = eveView.reduce<number>((n, b) => n + b, 0);
  const accepted = bobView.every((b) => b === bobView[0]);
  return { N, source, x, y, z, v, c, bobView, eveView, eveOnes, accepted, bobV: bobView[0], eveGuess: odds.eveGuess[eveOnes] };
}
