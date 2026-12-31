/**
 * Coset codes for the wiretap channel (Wyner 1975; Ozarow and Wyner, "Wire-Tap
 * Channel II", 1984).
 *
 * The secret s (k bits) is the SYNDROME of the transmitted word: Alice picks x
 * uniformly at random among all n-bit words with H x = s. Bob, whose channel
 * here is noiseless, computes H x and reads s. Eve sees only some positions of
 * x. The words with a given syndrome form a coset of the code
 * C = {x : H x = 0}, whose generator G spans the null space of H.
 *
 * Leakage when Eve sees the positions E (for x uniform, which it is when s is
 * uniform):
 *     I(S; X_E) = |E| - rank(G restricted to the columns E)
 * because X_E is uniform on |E| bits, and given S it is uniform on a copy of
 * the projection of C onto E.
 */
import { bitsOf, mulVec, nullspace, rank, solve, type Bit, type Matrix } from './gf2';

export type CodeId = 'plain' | 'parity' | 'rm13';

export interface CosetCode {
  readonly id: CodeId;
  readonly name: string;
  readonly n: number;
  readonly k: number;
  /** k x n parity-check matrix: s = H x. */
  readonly H: Matrix;
  /** (n - k) x n generator of the code {x : H x = 0}. */
  readonly G: Matrix;
  readonly blurb: string;
}

const N = 8;
const ident = (n: number): Matrix => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)) as Bit[]);

/** Rows of the first-order Reed–Muller code RM(1,3): the [8,4,4] extended Hamming code, which is its own dual. */
export const RM13: Matrix = [
  [1, 1, 1, 1, 1, 1, 1, 1],
  [0, 0, 0, 0, 1, 1, 1, 1],
  [0, 0, 1, 1, 0, 0, 1, 1],
  [0, 1, 0, 1, 0, 1, 0, 1],
];

function code(id: CodeId, name: string, H: Matrix, blurb: string): CosetCode {
  const G = nullspace(H, N);
  if (rank(H) !== H.length) throw new Error(`${id}: H must have full row rank.`);
  return { id, name, n: N, k: H.length, H, G, blurb };
}

export const CODES: Readonly<Record<CodeId, CosetCode>> = {
  plain: code('plain', 'No coding: send the 8 secret bits as they are', ident(N), 'k = 8, n = 8. Every bit Eve sees is a bit of the secret.'),
  parity: code('parity', 'Parity coset: 1 secret bit spread over 8', [[1, 1, 1, 1, 1, 1, 1, 1]], 'k = 1, n = 8. The secret is the parity of all 8 bits; Eve learns nothing unless she sees every one.'),
  rm13: code('rm13', 'Reed–Muller [8,4,4] coset: 4 secret bits over 8', RM13, 'k = 4, n = 8. Any 3 positions are independent of the secret; Eve needs at least 4, in the right pattern.'),
};

export const CODE_IDS: readonly CodeId[] = ['plain', 'parity', 'rm13'];

/** Positions Eve sees, as indices. */
export const seenIndices = (seen: readonly boolean[]): number[] => seen.flatMap((s, i) => (s ? [i] : []));

/** I(S; X_E) in bits for a given set of observed positions. */
export function leakage(c: CosetCode, seen: readonly boolean[]): number {
  const E = seenIndices(seen);
  if (E.length === 0) return 0;
  const GE = c.G.map((row) => E.map((j) => row[j]));
  return E.length - (c.G.length === 0 ? 0 : rank(GE));
}

/** Encode: a uniformly random word in the coset of syndrome s. `randomBit` supplies the coset member. */
export function encode(c: CosetCode, s: readonly Bit[], randomBit: () => Bit): Bit[] {
  if (s.length !== c.k) throw new RangeError(`The secret must have ${c.k} bits.`);
  const x0 = solve(c.H, s, c.n);
  if (!x0) throw new Error('H has full row rank, so every syndrome has a solution.');
  const x = [...x0];
  for (const g of c.G) {
    if (randomBit()) for (let j = 0; j < c.n; j++) x[j] = (x[j] ^ g[j]) as Bit;
  }
  return x;
}

/** Bob's decoder for a noiseless main channel: the syndrome. */
export const decode = (c: CosetCode, x: readonly Bit[]): Bit[] => mulVec(c.H, x);

/** Eve's view: the bits she saw, null where her channel erased. */
export type EveView = (Bit | null)[];

/**
 * Every secret consistent with Eve's view. There are exactly 2^(k - leakage)
 * of them, all equally likely to Eve, so her best guess succeeds with
 * probability 2^-(k - leakage).
 */
export function candidates(c: CosetCode, z: EveView): number[] {
  const E = z.flatMap((b, i) => (b === null ? [] : [i]));
  const out: number[] = [];
  for (let v = 0; v < 1 << c.k; v++) {
    const s = bitsOf(v, c.k);
    // Is there an x with H x = s and x_E = z_E?
    const rows: Matrix = [...c.H.map((r) => [...r]), ...E.map((i) => Array.from({ length: c.n }, (_, j) => (j === i ? 1 : 0)) as Bit[])];
    const rhs: Bit[] = [...s, ...E.map((i) => z[i] as Bit)];
    if (solve(rows, rhs, c.n)) out.push(v);
  }
  return out;
}

export interface LeakageProfile {
  /** E[I(S; X_E)] in bits when each position is erased independently with probability eps. */
  readonly expected: number;
  /** Probability that Eve learns the whole secret. */
  readonly pFull: number;
  /** Probability that Eve learns nothing at all. */
  readonly pNothing: number;
  /** Eve's best success probability at guessing all k bits: E[2^-(k - leakage)]. */
  readonly pRecover: number;
}

/** Exact, by enumerating all 2^n observation patterns. */
export function leakageProfile(c: CosetCode, eps: number): LeakageProfile {
  let expected = 0;
  let pFull = 0;
  let pNothing = 0;
  let pRecover = 0;
  for (let mask = 0; mask < 1 << c.n; mask++) {
    const seen = Array.from({ length: c.n }, (_, i) => ((mask >> i) & 1) === 1);
    const m = seen.filter(Boolean).length;
    const p = (1 - eps) ** m * eps ** (c.n - m);
    const l = leakage(c, seen);
    expected += p * l;
    if (l === c.k) pFull += p;
    if (l === 0) pNothing += p;
    pRecover += p * 2 ** (l - c.k);
  }
  return { expected, pFull, pNothing, pRecover };
}

/** Wire-tap channel II: Eve CHOOSES mu positions. The worst case over all choices. */
export function worstCase(c: CosetCode, mu: number): { leak: number; positions: number[] } {
  let best = { leak: -1, positions: [] as number[] };
  for (let mask = 0; mask < 1 << c.n; mask++) {
    const seen = Array.from({ length: c.n }, (_, i) => ((mask >> i) & 1) === 1);
    if (seen.filter(Boolean).length !== mu) continue;
    const l = leakage(c, seen);
    if (l > best.leak) best = { leak: l, positions: seenIndices(seen) };
  }
  return best;
}
