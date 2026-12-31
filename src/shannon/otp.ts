/**
 * Exhibit 1 — Shannon (1949): perfect secrecy from a shared secret key.
 *
 * Three-bit messages, three-bit ciphertexts, c = m XOR k. Every probability is
 * computed EXACTLY by enumeration, so "the posterior equals the prior" is an
 * equality of fractions, not a tolerance.
 *
 * Perfect secrecy (Shannon's definition): P(M = m | C = c) = P(M = m) for every
 * m and every c with P(C = c) > 0. A uniform key as long as the message gives
 * it; a key space smaller than the message space cannot (|K| >= |M| is
 * necessary), and neither can a biased key.
 */
import { add, div, eq, isZero, mul, q, sub, sum, toNumber, ZERO, type Q } from './rational';

export const BITS = 3;
export const SIZE = 1 << BITS; // 8 messages, 8 keys, 8 ciphertexts

/** Short orders a field unit might send; index = the 3-bit message value. */
export const MESSAGES: readonly string[] = ['hold', 'advance', 'retreat', 'north', 'south', 'east', 'west', 'wait'];

/** The prior Eve and everyone else knows: some orders are far more likely than others. Weights out of 32. */
export const PRIOR_WEIGHTS: readonly number[] = [13, 8, 4, 2, 2, 1, 1, 1];

export type KeyScheme = 'uniform' | 'short' | 'biased';

export const KEY_SCHEMES: Readonly<Record<KeyScheme, string>> = {
  uniform: 'Uniform 3-bit key (8 keys, each 1/8)',
  short: 'Short key: only 4 keys (top bit always 0)',
  biased: 'Biased key: each key bit is 1 with probability 1/4',
};

export function prior(): Q[] {
  const total = PRIOR_WEIGHTS.reduce((a, b) => a + b, 0);
  return PRIOR_WEIGHTS.map((w) => q(w, total));
}

/** P(K = k) for each of the 8 keys. */
export function keyDistribution(scheme: KeyScheme): Q[] {
  if (scheme === 'uniform') return Array.from({ length: SIZE }, () => q(1, SIZE));
  if (scheme === 'short') return Array.from({ length: SIZE }, (_, k) => (k < SIZE / 2 ? q(1, SIZE / 2) : ZERO));
  // Each of the three bits independently 1 with probability 1/4.
  return Array.from({ length: SIZE }, (_, k) => {
    let p = q(1);
    for (let i = 0; i < BITS; i++) p = mul(p, (k >> i) & 1 ? q(1, 4) : q(3, 4));
    return p;
  });
}

export interface SecrecyTable {
  /** joint[m][c] = P(M = m, C = c) */
  readonly joint: Q[][];
  /** P(C = c) */
  readonly pc: Q[];
  /** posterior[c][m] = P(M = m | C = c); null where P(C = c) = 0 */
  readonly posterior: (Q[] | null)[];
  readonly prior: Q[];
  /** Ciphertexts whose posterior differs from the prior. Empty iff perfectly secret. */
  readonly leakyCiphertexts: number[];
  readonly perfect: boolean;
}

export function secrecyTable(scheme: KeyScheme, p: Q[] = prior()): SecrecyTable {
  const pk = keyDistribution(scheme);
  const joint = p.map((pm, m) => Array.from({ length: SIZE }, (_, c) => mul(pm, pk[m ^ c])));
  const pc = Array.from({ length: SIZE }, (_, c) => sum(joint.map((row) => row[c])));
  const posterior = pc.map((pcc, c) => (isZero(pcc) ? null : joint.map((row) => div(row[c], pcc))));
  const leakyCiphertexts = posterior.flatMap((post, c) => (post && post.some((x, m) => !eq(x, p[m])) ? [c] : []));
  return { joint, pc, posterior, prior: p, leakyCiphertexts, perfect: leakyCiphertexts.length === 0 };
}

/** Largest |P(m|c) - P(m)| over all m and observable c, as a number for display. */
export function maxDeviation(t: SecrecyTable): number {
  let best = 0;
  t.posterior.forEach((post) => {
    if (!post) return;
    post.forEach((x, m) => {
      const d = Math.abs(toNumber(sub(x, t.prior[m])));
      if (d > best) best = d;
    });
  });
  return best;
}

/** Messages Eve can rule out after seeing c (posterior exactly 0 although the prior was not). */
export function ruledOut(t: SecrecyTable, c: number): number[] {
  const post = t.posterior[c];
  if (!post) return [];
  return post.flatMap((x, m) => (isZero(x) && !isZero(t.prior[m]) ? [m] : []));
}

/**
 * Key reuse. Two messages encrypted under the SAME uniform key: c1 = m1^k,
 * c2 = m2^k. Then c1 ^ c2 = m1 ^ m2 whatever the key was, and Eve's posterior
 * on m1 is P(m1 | c1, c2) ∝ P(m1) P(m2 = m1 ^ c1 ^ c2) — no longer the prior.
 */
export function reusePosterior(c1: number, c2: number, p: Q[] = prior()): { posterior: Q[]; xor: number; perfect: boolean } {
  const xor = c1 ^ c2;
  // Messages are drawn independently from the prior; the key is uniform and shared.
  const weights = p.map((pm1, m1) => mul(pm1, p[m1 ^ xor]));
  const total = sum(weights);
  const posterior = weights.map((w) => div(w, total));
  return { posterior, xor, perfect: posterior.every((x, m) => eq(x, p[m])) };
}

export const xorBits = (a: number, b: number): number => (a ^ b) & (SIZE - 1);
export const bin3 = (v: number): string => v.toString(2).padStart(BITS, '0');

/** Total probability check used by tests: a distribution sums to exactly 1. */
export const isDistribution = (xs: readonly Q[]): boolean => eq(xs.reduce(add, ZERO), q(1));
