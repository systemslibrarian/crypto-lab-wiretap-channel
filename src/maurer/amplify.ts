/**
 * Privacy amplification (Bennett, Brassard, Crépeau and Maurer, 1995):
 * compress the reconciled string with a randomly chosen universal hash
 * function, announced publicly. If Eve's min-entropy about the string is H and
 * the output has l bits, the output is within 2^-(H - l)/2 / 2 of uniform to
 * her (the leftover hash lemma), so choosing l = H - 2 log2(1/eps) gives an
 * eps-close key.
 *
 * The hash family here is Toeplitz matrices over GF(2): an l x L matrix with
 * constant diagonals, described by L + l - 1 public random bits. Toeplitz
 * matrices form a universal family.
 */
import type { Rng } from '../rng';

export type B = 0 | 1;

export interface ToeplitzSeed {
  readonly rows: number;
  readonly cols: number;
  /** L + l - 1 bits; entry (i, j) is diag[i - j + cols - 1]. */
  readonly diag: B[];
}

export function toeplitzSeed(rows: number, cols: number, rng: Rng): ToeplitzSeed {
  if (rows < 0 || cols < 1) throw new RangeError('A Toeplitz matrix needs at least one column.');
  return { rows, cols, diag: Array.from({ length: Math.max(0, rows + cols - 1) }, () => (rng() < 0.5 ? 1 : 0) as B) };
}

export const toeplitzEntry = (t: ToeplitzSeed, i: number, j: number): B => t.diag[i - j + t.cols - 1];

export function toeplitzHash(t: ToeplitzSeed, x: readonly B[]): B[] {
  if (x.length !== t.cols) throw new RangeError(`The input must have ${t.cols} bits.`);
  return Array.from({ length: t.rows }, (_, i) => {
    let acc = 0;
    for (let j = 0; j < t.cols; j++) acc ^= toeplitzEntry(t, i, j) & x[j];
    return acc as B;
  });
}

/**
 * Eve's min-entropy about the distilled string, from her best per-bit guess.
 * The distilled bits come from independent blocks, so her best guess at the
 * whole string succeeds with probability (1 - e)^L and the min-entropy is
 * L * -log2(1 - e). Every announced parity can cost at most one bit.
 */
export function minEntropy(bits: number, eveError: number, leakedParities: number): number {
  const perBit = -Math.log2(1 - Math.min(Math.max(eveError, 0), 0.5));
  return Math.max(0, bits * perBit - leakedParities);
}

/** Output length for security parameter eps = 2^-securityBits. */
export function outputLength(minEnt: number, securityBits: number): number {
  return Math.max(0, Math.floor(minEnt - 2 * securityBits));
}

/**
 * The entropy budget the page draws, from the same numbers that size the key.
 * Eve starts with `start` bits of min-entropy about the distilled string; each
 * public parity (Cascade's and the final check's) can lower it by one bit; the
 * leftover hash lemma then needs a margin of 2s bits for a key within 2^-s of
 * uniform. `margin` is what the margin actually takes (it includes the floor
 * remainder, and all of what is left when there is too little for a key).
 */
export interface EntropyBudget {
  readonly start: number;
  readonly cascade: number;
  readonly check: number;
  readonly hmin: number;
  readonly margin: number;
  readonly key: number;
}

export function entropyBudget(bits: number, eveError: number, cascadeParities: number, checkParities: number, securityBits: number): EntropyBudget {
  const start = minEntropy(bits, eveError, 0);
  const hmin = minEntropy(bits, eveError, cascadeParities + checkParities);
  const key = outputLength(hmin, securityBits);
  return { start, cascade: cascadeParities, check: checkParities, hmin, margin: hmin - key, key };
}

/** The range the page lets the reader choose the security parameter s from. */
export const MARGIN_RANGE = { min: 8, max: 64, initial: 20 } as const;

/** The exhibit's verdict, from the three facts that decide it; the page's data-verdict is `state`. */
export type AmplifyState = 'abort' | 'no-key' | 'key' | 'keys-differ';
export function amplifyState(checkPassed: boolean, keyLength: number, keysEqual: boolean): AmplifyState {
  if (!checkPassed) return 'abort';
  if (keyLength === 0) return 'no-key';
  return keysEqual ? 'key' : 'keys-differ';
}
