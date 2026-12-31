import { describe, expect, it } from 'vitest';
import { eq, fmt, q, toNumber } from './rational';
import { isDistribution, keyDistribution, prior, reusePosterior, ruledOut, secrecyTable, SIZE, PRIOR_WEIGHTS } from './otp';

/**
 * Independent route: integer weights instead of fractions. Count every (m, k)
 * pair with weight prior[m] * keyWeight[k] and compare ratios by
 * cross-multiplication. Nothing here calls the module's posterior code.
 */
function bruteForcePerfect(keyWeights: number[]): boolean {
  for (let c = 0; c < SIZE; c++) {
    const joint = PRIOR_WEIGHTS.map((pw, m) => pw * keyWeights[m ^ c]);
    const pc = joint.reduce((a, b) => a + b, 0);
    if (pc === 0) continue;
    const totalPrior = PRIOR_WEIGHTS.reduce((a, b) => a + b, 0);
    // P(m|c) = joint[m]/pc must equal P(m) = pw/total  <=>  joint[m]*total == pw*pc
    for (let m = 0; m < SIZE; m++) if (joint[m] * totalPrior !== PRIOR_WEIGHTS[m] * pc) return false;
  }
  return true;
}

describe('Shannon: exact secrecy tables', () => {
  it('the prior and every key distribution sum to exactly 1', () => {
    expect(isDistribution(prior())).toBe(true);
    for (const s of ['uniform', 'short', 'biased'] as const) expect(isDistribution(keyDistribution(s))).toBe(true);
  });

  it('a uniform 3-bit key is perfectly secret: every posterior equals the prior exactly', () => {
    const t = secrecyTable('uniform');
    expect(t.perfect).toBe(true);
    expect(t.leakyCiphertexts).toEqual([]);
    for (const post of t.posterior) post!.forEach((x, m) => expect(eq(x, t.prior[m])).toBe(true));
    expect(bruteForcePerfect([1, 1, 1, 1, 1, 1, 1, 1])).toBe(true);
  });

  it('a 4-key space (|K| < |M|) is not perfectly secret: each ciphertext rules out half the messages', () => {
    const t = secrecyTable('short');
    expect(t.perfect).toBe(false);
    expect(t.leakyCiphertexts).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    // c reveals the top bit of m: messages with the other top bit get posterior exactly 0.
    expect(ruledOut(t, 0)).toEqual([4, 5, 6, 7]);
    expect(ruledOut(t, 5)).toEqual([0, 1, 2, 3]);
    expect(bruteForcePerfect([1, 1, 1, 1, 0, 0, 0, 0])).toBe(false);
  });

  it('a biased key (bits 1 with probability 1/4) is not perfectly secret, though it rules nothing out', () => {
    const t = secrecyTable('biased');
    expect(t.perfect).toBe(false);
    for (let c = 0; c < SIZE; c++) expect(ruledOut(t, c)).toEqual([]);
    // key weights out of 64: bits 1 w.p. 1/4 -> 27, 9, 9, 3, 9, 3, 3, 1
    expect(bruteForcePerfect([27, 9, 9, 3, 9, 3, 3, 1])).toBe(false);
  });

  it('the joint table KAT: P(hold, c = 0) under a uniform key is 13/32 * 1/8 = 13/256', () => {
    const t = secrecyTable('uniform');
    expect(fmt(t.joint[0][0])).toBe('13/256');
    expect(fmt(t.pc[0])).toBe('1/8');
  });

  it('key reuse: c1 xor c2 = m1 xor m2, and the posterior on m1 moves away from the prior', () => {
    // m1 = advance (1), m2 = hold (0), key 5: c1 = 4, c2 = 5.
    const r = reusePosterior(1 ^ 5, 0 ^ 5);
    expect(r.xor).toBe(1);
    expect(r.perfect).toBe(false);
    // With c1^c2 = 1 only pairs (m, m^1) remain; m1 = hold (0) needs m2 = advance (1):
    // weight 13*8, and the pair (advance, hold) the same; normalised over all eight m.
    const weights = PRIOR_WEIGHTS.map((w, m) => w * PRIOR_WEIGHTS[m ^ 1]);
    const total = weights.reduce((a, b) => a + b, 0);
    r.posterior.forEach((x, m) => expect(eq(x, q(weights[m], total))).toBe(true));
    expect(toNumber(r.posterior[0])).toBeCloseTo(104 / total, 12);
  });

  it('reuse with c1 = c2 tells Eve the two messages were the same', () => {
    const r = reusePosterior(3, 3);
    expect(r.xor).toBe(0);
    const weights = PRIOR_WEIGHTS.map((w) => w * w);
    const total = weights.reduce((a, b) => a + b, 0);
    r.posterior.forEach((x, m) => expect(eq(x, q(weights[m], total))).toBe(true));
  });
});
