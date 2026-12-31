/**
 * Asymptotic capacities (Wyner 1975; Csiszár and Körner 1978).
 *
 * These are LIMITS as the block length grows: the best rate at which a secret
 * can be sent reliably to Bob while Eve's information per transmitted bit goes
 * to zero. They say nothing about any one finite transmission.
 *
 *   Binary erasure channels: C = 1 - eps. When Eve's erasure rate is at least
 *   Bob's, her channel is a degraded version of his and Cs = epsE - epsB;
 *   otherwise Cs = 0.
 *   Binary symmetric channels with crossover p <= 1/2: C = 1 - h(p), and
 *   Cs = h(pE) - h(pB) when pE >= pB; otherwise 0.
 */
export function h2(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  return -p * Math.log2(p) - (1 - p) * Math.log2(1 - p);
}

export type ChannelKind = 'erasure' | 'flip';

export interface Capacities {
  readonly bob: number;
  readonly eve: number;
  readonly secrecy: number;
}

export function capacities(kind: ChannelKind, bobNoise: number, eveNoise: number): Capacities {
  for (const x of [bobNoise, eveNoise]) {
    if (!(x >= 0 && x <= (kind === 'flip' ? 0.5 : 1))) throw new RangeError(kind === 'flip' ? 'A flip probability must be between 0 and 0.5.' : 'An erasure probability must be between 0 and 1.');
  }
  if (kind === 'erasure') {
    const bob = 1 - bobNoise;
    const eve = 1 - eveNoise;
    return { bob, eve, secrecy: Math.max(0, eveNoise - bobNoise) };
  }
  const bob = 1 - h2(bobNoise);
  const eve = 1 - h2(eveNoise);
  return { bob, eve, secrecy: Math.max(0, bob - eve) };
}
