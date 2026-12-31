/**
 * Exact rational arithmetic over BigInt. Exhibit 1 compares a posterior with a
 * prior for EQUALITY; floating point would turn "exactly equal" into "within
 * 1e-16", which is the opposite of the lesson.
 */
export interface Q {
  readonly n: bigint;
  readonly d: bigint;
}

const abs = (x: bigint): bigint => (x < 0n ? -x : x);
function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export function q(n: bigint | number, d: bigint | number = 1n): Q {
  let nn = BigInt(n);
  let dd = BigInt(d);
  if (dd === 0n) throw new RangeError('A fraction cannot have denominator 0.');
  if (dd < 0n) {
    nn = -nn;
    dd = -dd;
  }
  const g = gcd(nn, dd) || 1n;
  return { n: nn / g, d: dd / g };
}

export const ZERO = q(0);
export const ONE = q(1);
export const add = (a: Q, b: Q): Q => q(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Q, b: Q): Q => q(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Q, b: Q): Q => q(a.n * b.n, a.d * b.d);
export const div = (a: Q, b: Q): Q => {
  if (b.n === 0n) throw new RangeError('Division by zero.');
  return q(a.n * b.d, a.d * b.n);
};
export const eq = (a: Q, b: Q): boolean => a.n === b.n && a.d === b.d;
export const isZero = (a: Q): boolean => a.n === 0n;
export const toNumber = (a: Q): number => Number(a.n) / Number(a.d);
export const fmt = (a: Q): string => (a.d === 1n ? a.n.toString() : `${a.n}/${a.d}`);
export const sum = (xs: readonly Q[]): Q => xs.reduce(add, ZERO);
