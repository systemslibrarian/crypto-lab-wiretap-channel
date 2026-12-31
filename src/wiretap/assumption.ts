/**
 * The negative claim's fixture (template §4.1d).
 *
 * A wiretap code is secret only RELATIVE TO A CHANNEL MODEL. Alice and Bob
 * choose the code for the erasure rate they assume Eve suffers. Nothing they
 * can measure tells them Eve's real channel: if her antenna is better than
 * assumed, Bob still decodes perfectly, the design check still passes, and the
 * secret leaks.
 */
import { CODES, candidates, decode, encode, leakageProfile, leakage, type CosetCode, type EveView } from './codes';
import { bitsOf, valueOf, type Bit } from './gf2';
import type { Rng } from '../rng';

export interface AssumptionCheck {
  readonly code: CosetCode;
  readonly assumedEps: number;
  readonly actualEps: number;
  /** Leakage budget in bits the designers accept at the assumed channel. */
  readonly budget: number;
  readonly secret: Bit[];
  readonly sent: Bit[];
  readonly bobRead: Bit[];
  readonly eve: EveView;
  /** Check Bob performs: the syndrome he computes equals the secret Alice sent (they compare later by a separate route). */
  readonly delivered: boolean;
  /** Check the designers performed: expected leakage at the ASSUMED channel is within budget. */
  readonly designedLeak: number;
  readonly designOk: boolean;
  /** What actually happened, which only an observer who sees Eve's channel can compute. */
  readonly actualExpectedLeak: number;
  readonly thisRunLeak: number;
  readonly eveCandidates: number[];
}

export function assumptionCheck(opts: { assumedEps: number; actualEps: number; budget: number; rng: Rng; codeId?: keyof typeof CODES }): AssumptionCheck {
  const code = CODES[opts.codeId ?? 'rm13'];
  const bit = (): Bit => (opts.rng() < 0.5 ? 1 : 0);
  const secret = bitsOf(Math.floor(opts.rng() * (1 << code.k)), code.k);
  const sent = encode(code, secret, bit);
  const bobRead = decode(code, sent);
  const eve: EveView = sent.map((b) => (opts.rng() < opts.actualEps ? null : b));
  const designedLeak = leakageProfile(code, opts.assumedEps).expected;
  const seen = eve.map((b) => b !== null);
  return {
    code,
    assumedEps: opts.assumedEps,
    actualEps: opts.actualEps,
    budget: opts.budget,
    secret,
    sent,
    bobRead,
    eve,
    delivered: valueOf(bobRead) === valueOf(secret),
    designedLeak,
    designOk: designedLeak <= opts.budget,
    actualExpectedLeak: leakageProfile(code, opts.actualEps).expected,
    thisRunLeak: leakage(code, seen),
    eveCandidates: candidates(code, eve),
  };
}
