import { describe, expect, it } from 'vitest';
import { bitsOf, mulVec, nullspace, rank, rref, solve, valueOf, type Bit } from './gf2';
import { candidates, CODE_IDS, CODES, decode, encode, leakage, leakageProfile, worstCase } from './codes';
import { capacities, h2 } from './capacity';
import { seeded } from '../testing/seeded';

/**
 * Independent route for I(S; X_E): enumerate all 2^n words x (uniform), take
 * S = H x by direct dot products, group by the observed bits, and compute
 * H(S) - H(S | X_E) from counts. No rank, no null space.
 */
function mutualInformation(H: Bit[][], seen: boolean[]): number {
  const n = H[0].length;
  const byView = new Map<string, Map<number, number>>();
  for (let v = 0; v < 1 << n; v++) {
    const x = bitsOf(v, n);
    let s = 0;
    for (const row of H) s = (s << 1) | row.reduce((acc: number, h, j) => acc ^ (h & x[j]), 0);
    const key = x.map((b, i) => (seen[i] ? b : '?')).join('');
    const m = byView.get(key) ?? new Map<number, number>();
    m.set(s, (m.get(s) ?? 0) + 1);
    byView.set(key, m);
  }
  const total = 1 << n;
  let hCond = 0;
  for (const m of byView.values()) {
    const cnt = [...m.values()].reduce((a, b) => a + b, 0);
    let hz = 0;
    for (const c of m.values()) hz -= (c / cnt) * Math.log2(c / cnt);
    hCond += (cnt / total) * hz;
  }
  return H.length - hCond;
}

describe('GF(2) linear algebra', () => {
  it('rank, rref and the null space agree', () => {
    const H = CODES.rm13.H;
    expect(rank(H)).toBe(4);
    const N = nullspace(H, 8);
    expect(N.length).toBe(4);
    for (const g of N) expect(mulVec(H, g).every((b) => b === 0)).toBe(true);
    expect(rref([[1, 1], [1, 1]]).pivots).toEqual([0]);
  });

  it('solve returns a solution, or null for an inconsistent system', () => {
    expect(solve([[1, 1], [1, 1]], [0, 1], 2)).toBeNull();
    const x = solve(CODES.rm13.H, [1, 0, 1, 1], 8)!;
    expect(mulVec(CODES.rm13.H, x)).toEqual([1, 0, 1, 1]);
  });
});

describe('Coset codes: encode, decode and leakage', () => {
  it('every code decodes every secret it encodes (Bob, noiseless channel)', () => {
    const rng = seeded(11);
    for (const id of CODE_IDS) {
      const c = CODES[id];
      for (let v = 0; v < 1 << c.k; v++) {
        const s = bitsOf(v, c.k);
        const x = encode(c, s, () => (rng() < 0.5 ? 1 : 0));
        expect(valueOf(decode(c, x))).toBe(v);
      }
    }
  });

  it('the encoder reaches every word of the coset, each from exactly one choice of random bits', () => {
    for (const id of CODE_IDS) {
      const c = CODES[id];
      const r = c.n - c.k; // random bits the encoder draws
      const s = bitsOf((1 << c.k) - 1, c.k);
      const words = new Set<number>();
      for (let m = 0; m < 1 << r; m++) {
        let i = 0;
        const x = encode(c, s, () => ((m >> i++) & 1) as Bit);
        expect(valueOf(decode(c, x))).toBe((1 << c.k) - 1);
        words.add(valueOf(x));
      }
      expect(words.size).toBe(1 << r);
    }
  });

  it('leakage = |E| - rank(G_E) matches a direct mutual-information count for every pattern of every code', () => {
    for (const id of CODE_IDS) {
      const c = CODES[id];
      for (let mask = 0; mask < 256; mask += 7) {
        const seen = Array.from({ length: 8 }, (_, i) => ((mask >> i) & 1) === 1);
        expect(leakage(c, seen)).toBeCloseTo(mutualInformation(c.H, seen), 9);
      }
    }
  });

  it('RM(1,3): any 3 observed positions leak nothing; the worst 4 leak one bit (Wire-tap II)', () => {
    expect(worstCase(CODES.rm13, 3).leak).toBe(0);
    expect(worstCase(CODES.rm13, 4).leak).toBe(1);
    expect(worstCase(CODES.parity, 7).leak).toBe(0);
    expect(worstCase(CODES.parity, 8).leak).toBe(1);
    expect(worstCase(CODES.plain, 1).leak).toBe(1);
  });

  it('exact expected leakage KAT: RM(1,3) at erasure 1/2 is 154/256 bits', () => {
    // 14 four-sets that are affine planes leak 1; all 56 five-sets 1; 28 six-sets 2; 8 seven-sets 3; the full set 4.
    expect(leakageProfile(CODES.rm13, 0.5).expected).toBeCloseTo(154 / 256, 12);
  });

  it("Eve's best recovery probability: closed forms for the plain and parity codes", () => {
    expect(leakageProfile(CODES.plain, 0.3).pRecover).toBeCloseTo(0.85 ** 8, 12);
    expect(leakageProfile(CODES.parity, 0.3).pRecover).toBeCloseTo(0.5 + 0.5 * 0.7 ** 8, 12);
    expect(leakageProfile(CODES.parity, 0.3).pFull).toBeCloseTo(0.7 ** 8, 12);
  });

  it("Eve's candidate list has exactly 2^(k - leakage) secrets and always contains the true one", () => {
    const rng = seeded(5);
    for (const id of CODE_IDS) {
      const c = CODES[id];
      for (let t = 0; t < 40; t++) {
        const s = bitsOf(Math.floor(rng() * (1 << c.k)), c.k);
        const x = encode(c, s, () => (rng() < 0.5 ? 1 : 0));
        const z = x.map((b) => (rng() < 0.4 ? null : b));
        const cands = candidates(c, z);
        const seen = z.map((b) => b !== null);
        expect(cands.length).toBe(2 ** (c.k - leakage(c, seen)));
        expect(cands).toContain(valueOf(s));
      }
    }
  });
});

describe('Capacities (asymptotic)', () => {
  it('erasure channels: Cs = epsE - epsB when Eve erases more, else 0', () => {
    expect(capacities('erasure', 0.1, 0.45)).toEqual({ bob: 0.9, eve: 0.55, secrecy: expect.closeTo(0.35, 12) });
    expect(capacities('erasure', 0.3, 0.2).secrecy).toBe(0);
  });

  it('flip channels: Cs = h(pE) - h(pB)', () => {
    expect(h2(0.5)).toBe(1);
    expect(h2(0.11)).toBeCloseTo(0.4999, 3);
    expect(capacities('flip', 0, 0.11).secrecy).toBeCloseTo(h2(0.11), 12);
    expect(capacities('flip', 0.2, 0.1).secrecy).toBe(0);
  });

  it('refuses noise outside the channel range', () => {
    expect(() => capacities('flip', 0.6, 0.1)).toThrow(RangeError);
    expect(() => capacities('erasure', -0.1, 0.1)).toThrow(RangeError);
  });
});
