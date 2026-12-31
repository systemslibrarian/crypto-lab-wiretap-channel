import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createEveGame } from './eve-game';
import { CODES, decode, type CodeId } from '../wiretap/codes';
import type { Bit } from '../wiretap/gf2';

interface Case { code: CodeId; bytes: string; secret: Bit[]; sent: Bit[]; view: (Bit | null)[] }
const { cases } = JSON.parse(readFileSync(resolve('python/fixtures/vectors.json'), 'utf8')) as { cases: Case[] };
const bytesOf = (hex: string) => () => Uint8Array.from(hex.match(/../g)!.map((b) => parseInt(b, 16)));

describe('shared browser/Python fixtures', () => {
  it('has four cases for each Challenge code', () => {
    expect(cases.map((c) => c.code)).toEqual(['plain', 'parity', 'rm13'].flatMap((id) => [id, id, id, id]));
  });

  it.each(cases.map((c, i) => [i, c] as const))('case %i: the page draws the same game from the same bytes', async (_, c) => {
    expect(decode(CODES[c.code], c.sent)).toEqual(c.secret);
    c.view.forEach((b, j) => expect(b === null || b === c.sent[j]).toBe(true));
    const game = await createEveGame(c.code, { randomBytes: bytesOf(c.bytes) });
    const v = (await game.oracles.observe([])) as unknown as { view: (Bit | null)[] };
    expect(v.view).toEqual(c.view);
    expect((await game.finish(c.secret)).won).toBe(true);
  });
});
