/**
 * Information reconciliation with Cascade (Brassard and Salvail, 1993).
 * Alice and Bob correct the remaining differences in their distilled bits by
 * comparing parities over the public channel. Every parity Alice announces is
 * counted, because Eve hears it too.
 *
 * Each pass shuffles the positions with a public random permutation (the first
 * pass keeps the natural order), splits them into blocks, and compares each
 * block's parity. A block whose parities differ holds an odd number of errors;
 * a binary search over announced sub-block parities finds one and Bob flips
 * it. The cascade: that flip changes the parity of the block holding the same
 * position in every OTHER pass, so any such block that now disagrees is
 * searched too, until no announced block disagrees. Block sizes start near
 * 0.73 / errorRate and double each pass.
 *
 * After the passes, a public check on random subsets either confirms equality
 * or reports that errors remain. Nothing here claims to have corrected what
 * it did not: the page also counts the true residual, which only it can see.
 */
import type { Rng } from '../rng';

export type B = 0 | 1;

export interface ReconcileResult {
  /** Bob's string after correction. */
  readonly bob: B[];
  /** Parity bits Alice announced publicly, including the final check. */
  readonly leaked: number;
  /** Errors corrected by binary searches. */
  readonly corrected: number;
  /** Differences left. Only the page (which sees both strings) knows this; Alice and Bob see the check below. */
  readonly residual: number;
  /** The final random-subset parity check: true when every checked parity matched. */
  readonly checkPassed: boolean;
  readonly checkBits: number;
  readonly passes: { readonly blockSize: number; readonly blocks: number; readonly mismatches: number }[];
}

function permutation(n: number, rng: Rng): number[] {
  const p = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}

interface Pass {
  readonly order: number[];
  readonly size: number;
  /** blockOf[position] = block index in this pass */
  readonly blockOf: number[];
  /** Alice's announced parity of each block */
  readonly aliceParity: B[];
}

/**
 * @param errorRate the error rate Alice and Bob expect (they know the channel
 *   parameters).
 */
export function reconcile(alice: readonly B[], bobIn: readonly B[], errorRate: number, rng: Rng, opts: { passes?: number; checkBits?: number } = {}): ReconcileResult {
  if (alice.length !== bobIn.length) throw new RangeError('Alice and Bob must hold strings of the same length.');
  const n = alice.length;
  const bob = [...bobIn];
  const passCount = opts.passes ?? 4;
  const checkBits = opts.checkBits ?? 32;
  let leaked = 0;
  let corrected = 0;
  const done: Pass[] = [];
  const summary: { blockSize: number; blocks: number; mismatches: number }[] = [];

  const blockRange = (p: Pass, b: number): [number, number] => [b * p.size, Math.min(n, (b + 1) * p.size)];
  const parityOf = (bits: readonly B[], p: Pass, lo: number, hi: number): B => {
    let x = 0;
    for (let i = lo; i < hi; i++) x ^= bits[p.order[i]];
    return x as B;
  };
  const bobBlockParity = (p: Pass, b: number): B => parityOf(bob, p, ...blockRange(p, b));

  /** Binary search an odd-error block; flip one error; return its position. */
  const search = (p: Pass, b: number): number => {
    let [lo, hi] = blockRange(p, b);
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      leaked++; // Alice announces the parity of the left half
      if (parityOf(alice, p, lo, mid) !== parityOf(bob, p, lo, mid)) hi = mid;
      else lo = mid;
    }
    const pos = p.order[lo];
    bob[pos] = (bob[pos] ^ 1) as B;
    corrected++;
    return pos;
  };

  /** Fix one error in (pass, block), then cascade the flip through every other pass. */
  const fix = (start: Pass, block: number): void => {
    const queue: [Pass, number][] = [[start, block]];
    while (queue.length) {
      const [p, b] = queue.shift()!;
      if (bobBlockParity(p, b) === p.aliceParity[b]) continue; // already even again
      const pos = search(p, b);
      for (const other of done) {
        if (other === p) continue;
        const ob = other.blockOf[pos];
        if (bobBlockParity(other, ob) !== other.aliceParity[ob]) queue.push([other, ob]);
      }
    }
  };

  let size = Math.max(2, Math.round(0.73 / Math.max(errorRate, 1e-6)));
  for (let i = 0; i < passCount && n > 0; i++) {
    const order = i === 0 ? Array.from({ length: n }, (_, j) => j) : permutation(n, rng);
    const blocks = Math.ceil(n / size);
    const blockOf = Array<number>(n);
    order.forEach((pos, idx) => {
      blockOf[pos] = Math.floor(idx / size);
    });
    const pass: Pass = { order, size, blockOf, aliceParity: [] };
    for (let b = 0; b < blocks; b++) {
      const [lo, hi] = [b * size, Math.min(n, (b + 1) * size)];
      pass.aliceParity.push(parityOf(alice, pass, lo, hi));
      leaked++;
    }
    done.push(pass);
    let mismatches = 0;
    for (let b = 0; b < blocks; b++) {
      if (bobBlockParity(pass, b) !== pass.aliceParity[b]) {
        mismatches++;
        fix(pass, b);
      }
    }
    summary.push({ blockSize: size, blocks, mismatches });
    size *= 2;
  }

  // Final check: parities of random subsets, each announced by Alice.
  let checkPassed = true;
  for (let c = 0; c < checkBits && n > 0; c++) {
    let pa = 0;
    let pb = 0;
    for (let i = 0; i < n; i++) {
      if (rng() < 0.5) {
        pa ^= alice[i];
        pb ^= bob[i];
      }
    }
    leaked++;
    if (pa !== pb) checkPassed = false;
  }
  const residual = alice.reduce((acc: number, v, i) => acc + (v !== bob[i] ? 1 : 0), 0);
  return { bob, leaked, corrected, residual, checkPassed, checkBits: n > 0 ? checkBits : 0, passes: summary };
}
