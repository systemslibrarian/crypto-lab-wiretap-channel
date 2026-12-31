/**
 * Exhibit 6, quantum row — BB84 measurement STATISTICS, simulated classically.
 *
 * A browser has no qubits. This module draws the outcomes quantum mechanics
 * predicts for BB84 with an intercept-resend eavesdropper: a photon measured
 * in its own basis gives its bit; measured in the other basis it gives a fair
 * coin. That rule is all the simulation uses. It demonstrates the bookkeeping
 * of the protocol, not the physics: nothing here could detect a real
 * eavesdropper.
 *
 * Exact expectation: if Eve intercepts a fraction f of photons, the error rate
 * Alice and Bob measure on their sifted bits is f / 4.
 */
import type { Rng } from '../rng';

export type B = 0 | 1;

export interface Bb84Run {
  readonly photons: number;
  readonly sifted: number;
  readonly errors: number;
  /** Sifted bits whose value Eve knows exactly (she measured in Alice's basis). */
  readonly eveKnows: number;
  readonly qber: number;
}

/**
 * The Shor–Preskill threshold: one-way post-processing yields key at rate
 * 1 - 2 h(e) in the asymptotic limit, positive exactly when h(e) < 1/2, that is
 * e < 0.1100279... The page aborts at or above this value.
 */
export const SHOR_PRESKILL_QBER = 0.1100279;

export const expectedQber = (interceptFraction: number): number => interceptFraction / 4;

export function runBb84(photons: number, interceptFraction: number, rng: Rng): Bb84Run {
  if (!(interceptFraction >= 0 && interceptFraction <= 1)) throw new RangeError('The intercepted fraction must be between 0 and 1.');
  const bit = (): B => (rng() < 0.5 ? 1 : 0);
  let sifted = 0;
  let errors = 0;
  let eveKnows = 0;
  for (let i = 0; i < photons; i++) {
    const a = bit();
    const aBasis = bit();
    let photonBit = a;
    let photonBasis = aBasis;
    let eveExact = false;
    if (rng() < interceptFraction) {
      const eBasis = bit();
      const eBit = eBasis === photonBasis ? photonBit : bit();
      eveExact = eBasis === aBasis;
      photonBit = eBit; // Eve resends what she measured, in her basis
      photonBasis = eBasis;
    }
    const bBasis = bit();
    const b = bBasis === photonBasis ? photonBit : bit();
    if (bBasis !== aBasis) continue; // sifting: bases compared in public, mismatches dropped
    sifted++;
    if (b !== a) errors++;
    if (eveExact) eveKnows++;
  }
  return { photons, sifted, errors, eveKnows, qber: sifted ? errors / sifted : 0 };
}
