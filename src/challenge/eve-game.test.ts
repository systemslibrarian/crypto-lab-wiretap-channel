import { describe, expect, it, vi } from 'vitest';
import { CLOSED_MESSAGE, createEveGame, EPS, RETURN_MESSAGE, ONCE_MESSAGE } from './eve-game';
import { CODES, leakageProfile, type CodeId } from '../wiretap/codes';
import { solve, type Bit } from '../wiretap/gf2';
import { seededBytes } from '../testing/seeded';
import { wilson } from '../rng';

type View = { code: string; n: number; k: number; H: Bit[][]; view: (Bit | null)[] };

/** A reference Eve: solve for the secret's determined part, guess the rest with fixed coins. */
function referenceEve(v: View, coin: () => Bit): Bit[] {
  // Unknowns: x (n bits). Equations: x_i = view_i for seen i. Then s = H x.
  // Find an x consistent with the view, then the secret's determined directions
  // follow; for undetermined ones we must guess. Simplest correct strategy:
  // enumerate candidate secrets and pick one at random.
  const k = v.k;
  const cands: Bit[][] = [];
  for (let s = 0; s < 1 << k; s++) {
    const sb = Array.from({ length: k }, (_, i) => ((s >> (k - 1 - i)) & 1) as Bit);
    const rows: Bit[][] = [...v.H.map((r) => [...r]), ...v.view.flatMap((b, i) => (b === null ? [] : [Array.from({ length: v.n }, (_, j) => (j === i ? 1 : 0)) as Bit[]]))];
    const rhs: Bit[] = [...sb, ...(v.view.filter((b) => b !== null) as Bit[])];
    if (solve(rows, rhs, v.n)) cands.push(sb);
  }
  let idx = 0;
  for (let i = 1; i < cands.length; i *= 2) idx = idx * 2 + coin();
  return cands[idx % cands.length];
}

describe('Challenge game: recover the secret from a wiretapped coset code', () => {
  it('a reference Eve reaches the exact optimal success probability for every code', async () => {
    for (const id of ['plain', 'parity', 'rm13'] as CodeId[]) {
      const bytes = seededBytes(100 + id.length);
      const coinBytes = seededBytes(7);
      let wins = 0;
      const games = 6000;
      for (let g = 0; g < games; g++) {
        const game = await createEveGame(id, { randomBytes: bytes });
        const view = (await game.oracles.observe(undefined)) as unknown as View;
        const guess = referenceEve(view, () => (coinBytes(1)[0] & 1) as Bit);
        if ((await game.finish(game.parseResult(guess))).won) wins++;
      }
      // 99.9% interval (z = 3.29): three codes share one fixed seed each, so a 95% band would fail by chance one run in seven.
      const w = wilson(wins, games, 3.29);
      const exact = leakageProfile(CODES[id], EPS).pRecover;
      expect(exact).toBeGreaterThan(w.lo);
      expect(exact).toBeLessThan(w.hi);
    }
  }, 180_000);

  it('the view never contains the secret, only H and the unerased bits of x', async () => {
    const game = await createEveGame('rm13', { randomBytes: seededBytes(1) });
    const view = (await game.oracles.observe(undefined)) as unknown as View;
    expect(Object.keys(view).sort()).toEqual(['H', 'code', 'k', 'n', 'view']);
    expect(view.view.length).toBe(8);
  });

  it('fails closed: a second observation, an argument, or a malformed answer', async () => {
    const g1 = await createEveGame('parity', { randomBytes: seededBytes(2) });
    await g1.oracles.observe(undefined);
    await expect(g1.oracles.observe(undefined)).rejects.toThrow(ONCE_MESSAGE);
    // The failure is sticky: no answer can be scored after it, not even a well-formed one.
    expect(() => g1.finish([0])).toThrow(ONCE_MESSAGE);
    expect(() => g1.finish([1])).toThrow(ONCE_MESSAGE);
    const g2 = await createEveGame('parity', { randomBytes: seededBytes(3) });
    await expect(g2.oracles.observe({ peek: true })).rejects.toThrow('no arguments');
    // A Python oracle.observe() call reaches the page as an empty list; one argument does not.
    const g5 = await createEveGame('parity', { randomBytes: seededBytes(5) });
    await expect(g5.oracles.observe([])).resolves.toBeTruthy();
    const g6 = await createEveGame('parity', { randomBytes: seededBytes(6) });
    await expect(g6.oracles.observe([0])).rejects.toThrow('no arguments');
    // Python's True and False reach the page as booleans and are refused, as are non-lists.
    const g7 = await createEveGame('parity', { randomBytes: seededBytes(7) });
    expect(() => g7.parseResult([true])).toThrow(RETURN_MESSAGE(1));
    expect(() => g7.parseResult(1)).toThrow(RETURN_MESSAGE(1));
    const g3 = await createEveGame('rm13', { randomBytes: seededBytes(4) });
    expect(() => g3.parseResult([0, 1, 1])).toThrow(RETURN_MESSAGE(4));
    const g4 = await createEveGame('rm13', { randomBytes: seededBytes(4) });
    expect(() => g4.parseResult([0, 1, 2, 0])).toThrow(RETURN_MESSAGE(4));
  });

  it('a wrong secret loses and a right one wins (the checker compares every bit)', async () => {
    const make = () => createEveGame('plain', { randomBytes: seededBytes(9) });
    const g = await make();
    const view = (await g.oracles.observe(undefined)) as unknown as View;
    void view;
    // Recreate the same game to learn the secret through finish's detail.
    const probe = await make();
    const out = await probe.finish([0, 0, 0, 0, 0, 0, 0, 0]);
    const secret = out.detail.match(/the secret was ([01]{8})/)![1].split('').map(Number) as Bit[];
    expect((await g.finish(secret)).won).toBe(true);
    const g2 = await make();
    const wrong = [...secret];
    wrong[7] = (wrong[7] ^ 1) as Bit;
    expect((await g2.finish(wrong)).won).toBe(false);
  });

  it('scores a game once and closes it', async () => {
    const g = await createEveGame('parity', { randomBytes: seededBytes(11) });
    await g.oracles.observe([]);
    g.finish([0]);
    expect(() => g.finish([0])).toThrow(CLOSED_MESSAGE);
    expect(() => g.finish([1])).toThrow(CLOSED_MESSAGE);
    await expect(g.oracles.observe([])).rejects.toThrow(CLOSED_MESSAGE);
  });

  it('draws the secret, the coset member and the erasures with crypto.getRandomValues', async () => {
    const spy = vi.spyOn(crypto, 'getRandomValues');
    try {
      await createEveGame('rm13');
      expect(spy).toHaveBeenCalledTimes(1);
      expect((spy.mock.calls[0][0] as Uint8Array).length).toBe(4 * (4 + 4 + 8));
    } finally {
      spy.mockRestore();
    }
  });
});
