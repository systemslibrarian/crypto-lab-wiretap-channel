/**
 * The Challenge: play Eve and recover the secret from a wiretapped coset code.
 *
 * In each game the challenger draws a fresh uniform secret s (k bits), sends a
 * uniformly random word x with H x = s, and passes x to Eve through a binary
 * erasure channel that erases each bit independently with probability EPS.
 * The program may call oracle.observe() once and receives the public matrix H
 * and Eve's view (null where a bit was erased). It must return the k bits of s.
 *
 * Win: the returned bits equal s exactly. The best possible success
 * probability is E[2^-(k - leakage)], computed exactly in codes.ts; a program
 * that solves the linear system and guesses the free part reaches it.
 */
import type { StudentGame, StudentQuery, WireValue } from 'crypto-lab-hidden-bit/experiments';
import { CODES, encode, type CodeId } from '../wiretap/codes';
import { bitString, type Bit } from '../wiretap/gf2';

export const EPS = 0.3;
export const CHALLENGE_CODES: readonly CodeId[] = ['plain', 'parity', 'rm13'];

export interface GamePlatform {
  randomBytes(length: number): Uint8Array;
}
const webPlatform: GamePlatform = { randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)) };

export const RETURN_MESSAGE = (k: number): string => `Return a list of exactly ${k} bits, each 0 or 1.`;
export const ONCE_MESSAGE = 'This game lets Eve observe one transmission.';
export const ARGS_MESSAGE = 'observe takes no arguments.';
export const CLOSED_MESSAGE = 'This game is already closed.';

export async function createEveGame(codeId: CodeId, platform: GamePlatform = webPlatform): Promise<StudentGame<Bit[]>> {
  if (!CHALLENGE_CODES.includes(codeId)) throw new TypeError('Unknown construction.');
  const code = CODES[codeId];
  // One fresh random 32-bit word per draw: secret bits, coset member, erasures.
  const words = platform.randomBytes(4 * (code.k + code.G.length + code.n));
  if (!(words instanceof Uint8Array) || words.length !== 4 * (code.k + code.G.length + code.n)) throw new Error('Random source returned an invalid byte string.');
  let at = 0;
  const draw = (): number => {
    const v = ((words[at] << 24) | (words[at + 1] << 16) | (words[at + 2] << 8) | words[at + 3]) >>> 0;
    at += 4;
    return v / 2 ** 32;
  };
  const secret: Bit[] = Array.from({ length: code.k }, () => (draw() < 0.5 ? 1 : 0));
  const sent = encode(code, secret, () => (draw() < 0.5 ? 1 : 0));
  const view: (Bit | null)[] = sent.map((b) => (draw() < EPS ? null : b));
  const transcript: StudentQuery[] = [];
  let used = 0;
  let closed = false;
  let failure: Error | undefined;
  const fail = (cause: unknown): never => {
    failure ??= cause instanceof Error ? cause : new Error('The oracle failed.');
    throw failure;
  };
  const checkOpen = (): void => {
    if (failure) throw failure;
    if (closed) throw new Error(CLOSED_MESSAGE);
  };
  const parseResult = (raw: unknown): Bit[] => {
    checkOpen();
    if (!Array.isArray(raw) || raw.length !== code.k || !raw.every((b) => b === 0 || b === 1)) return fail(new TypeError(RETURN_MESSAGE(code.k)));
    return raw.map((b) => b as Bit);
  };
  return {
    oracles: Object.freeze({
      observe: async (argument: unknown) => {
        checkOpen();
        try {
          // Python's oracle.observe() arrives as [] (the runner sends a call's arguments as a list).
          const noArguments = argument === undefined || argument === null || (Array.isArray(argument) && argument.length === 0);
          if (!noArguments) throw new TypeError(ARGS_MESSAGE);
          if (used >= 1) throw new RangeError(ONCE_MESSAGE);
          used += 1;
        } catch (error) {
          return fail(error);
        }
        await Promise.resolve();
        checkOpen();
        transcript.push({ method: 'observe', input: '', output: `view ${view.map((b) => (b === null ? '?' : String(b))).join('')}` });
        const response: WireValue = { code: code.id, n: code.n, k: code.k, H: code.H.map((r) => [...r]), view: [...view] };
        return response;
      },
    }),
    parseResult,
    finish: (answer: Bit[]) => {
      const guess = parseResult(answer);
      closed = true;
      const won = guess.every((b, i) => b === secret[i]);
      return {
        won,
        title: won ? 'Secret recovered' : 'Wrong secret',
        detail: `You returned ${bitString(guess)}; the secret was ${bitString(secret)}.`,
        queries: transcript.map((q) => ({ ...q })),
        record: { construction: code.id, erased: view.filter((b) => b === null).length },
      };
    },
    dispose: () => {
      closed = true;
    },
  };
}
