/**
 * Linear algebra over GF(2) for small matrices (n <= 16). Rows are arrays of
 * 0/1. Everything here is exact; there is no rounding in GF(2).
 */
export type Bit = 0 | 1;
export type Matrix = Bit[][];

export const copy = (m: readonly (readonly Bit[])[]): Matrix => m.map((r) => [...r]);

/** Row-reduce a copy; returns the reduced rows and the pivot columns. */
export function rref(m: readonly (readonly Bit[])[]): { rows: Matrix; pivots: number[] } {
  const rows = copy(m);
  const cols = rows[0]?.length ?? 0;
  const pivots: number[] = [];
  let r = 0;
  for (let c = 0; c < cols && r < rows.length; c++) {
    let p = r;
    while (p < rows.length && rows[p][c] === 0) p++;
    if (p === rows.length) continue;
    [rows[r], rows[p]] = [rows[p], rows[r]];
    for (let i = 0; i < rows.length; i++) {
      if (i !== r && rows[i][c] === 1) {
        for (let j = 0; j < cols; j++) rows[i][j] = (rows[i][j] ^ rows[r][j]) as Bit;
      }
    }
    pivots.push(c);
    r++;
  }
  return { rows, pivots };
}

export const rank = (m: readonly (readonly Bit[])[]): number => (m.length === 0 ? 0 : rref(m).pivots.length);

/** Basis of the null space {x : M x = 0}, as rows. */
export function nullspace(m: readonly (readonly Bit[])[], cols: number): Matrix {
  if (m.length === 0) return Array.from({ length: cols }, (_, i) => Array.from({ length: cols }, (_, j) => (i === j ? 1 : 0)) as Bit[]);
  const { rows, pivots } = rref(m);
  const free = Array.from({ length: cols }, (_, c) => c).filter((c) => !pivots.includes(c));
  return free.map((f) => {
    const v = Array<Bit>(cols).fill(0);
    v[f] = 1;
    pivots.forEach((pc, i) => {
      v[pc] = rows[i][f];
    });
    return v;
  });
}

/** M x over GF(2). */
export function mulVec(m: readonly (readonly Bit[])[], x: readonly Bit[]): Bit[] {
  return m.map((row) => (row.reduce<number>((acc, a, j) => acc ^ (a & x[j]), 0) as Bit));
}

/**
 * Solve A x = b. Returns one solution (free variables set to 0) or null when
 * the system is inconsistent.
 */
export function solve(a: readonly (readonly Bit[])[], b: readonly Bit[], cols: number): Bit[] | null {
  const aug: Matrix = a.map((row, i) => [...row, b[i]] as Bit[]);
  const { rows, pivots } = rref(aug);
  if (pivots.includes(cols)) return null; // a row reads 0 = 1
  const x = Array<Bit>(cols).fill(0);
  pivots.forEach((pc, i) => {
    x[pc] = rows[i][cols];
  });
  return x;
}

/** Columns `keep` of M (in order). */
export const columns = (m: readonly (readonly Bit[])[], keep: readonly number[]): Matrix => m.map((row) => keep.map((j) => row[j]));

export const bitsOf = (v: number, len: number): Bit[] => Array.from({ length: len }, (_, i) => ((v >> (len - 1 - i)) & 1) as Bit);
export const valueOf = (bits: readonly Bit[]): number => bits.reduce((acc: number, b) => (acc << 1) | b, 0);
export const bitString = (bits: readonly Bit[]): string => bits.join('');
