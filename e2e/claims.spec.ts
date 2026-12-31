import { expect, test, type Page } from '@playwright/test';
import { boot } from './gate';

/**
 * The claims suite (§4.1b): what the page SAYS, re-derived here by separate code.
 * Posteriors are recomputed by counting keys with integer arithmetic, capacities
 * from the binary entropy function, leakage by brute-force enumeration of the code,
 * and the Maurer odds by summing over every bit pattern of a block.
 */
const PRIOR = [13, 8, 4, 2, 2, 1, 1, 1]; // out of 32
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
const frac = (n: number, d: number): string => {
  const g = gcd(n, d);
  return d / g === 1 ? String(n / g) : `${n / g}/${d / g}`;
};
const h2 = (p: number): number => (p <= 0 || p >= 1 ? 0 : -p * Math.log2(p) - (1 - p) * Math.log2(1 - p));
const pct = (x: number): string => `${(x * 100).toFixed(2)}%`;

/** RM(1,3): the 16 codewords, used both as H's row space and as the code Eve faces. */
const RM_ROWS = ['11111111', '00001111', '00110011', '01010101'].map((r) => [...r].map(Number));
const span = (rows: number[][]): number[][] => {
  const out: number[][] = [];
  for (let m = 0; m < 1 << rows.length; m++) {
    out.push(rows.reduce((acc, row, i) => ((m >> i) & 1 ? acc.map((v, j) => v ^ row[j]) : acc), Array(8).fill(0)));
  }
  return out;
};
/** Bits Eve learns from positions `seen`: log2 of 16 over the number of secrets consistent with any view. */
function leakBrute(seen: number[]): number {
  // The code H x = 0 is RM(1,3) itself (self-dual). Words agreeing with 0 on `seen` form a coset class;
  // the number of codewords that are 0 on `seen` is 2^(4 − rank G_E), and leakage is |E| − rank(G_E) = 4 − log2(16 / that).
  const zeroOnSeen = span(RM_ROWS).filter((w) => seen.every((j) => w[j] === 0)).length;
  return seen.length - Math.log2(16 / zeroOnSeen);
}

async function openTab(page: Page, name: RegExp): Promise<void> {
  await page.getByRole('tab', { name }).click();
  await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
}
const field = (page: Page, scope: string, name: string) => page.locator(`${scope} [data-field="${name}"]`).first();

test.describe('displayed claims', () => {
  test('Shannon: a uniform 3-bit key leaves every posterior equal to the prior; a short key moves them, counted here by integer arithmetic', async ({ page }) => {
    await boot(page, 'dark');
    const rows = page.locator('#sh-table tbody tr');
    for (let m = 0; m < 8; m++) {
      await expect(rows.nth(m).locator('td').nth(0)).toHaveText(frac(PRIOR[m], 32));
      await expect(rows.nth(m).locator('td').nth(1)).toHaveText(frac(PRIOR[m], 32));
    }
    await expect(page.locator('#sh-out .verdict[data-verdict="perfect"]')).toBeVisible();
    // Short key: only keys 000..011. Ciphertext 101 arises from m = c ⊕ k with k < 4, so m ∈ {101, 100, 111, 110}.
    await page.locator('#sh-scheme').selectOption('short');
    await page.locator('#sh-c').selectOption('5');
    const possible = [0, 1, 2, 3].map((k) => 5 ^ k);
    const total = possible.reduce((n, m) => n + PRIOR[m], 0);
    for (let m = 0; m < 8; m++) {
      const expected = possible.includes(m) ? frac(PRIOR[m], total) : '0';
      await expect(rows.nth(m).locator('td').nth(1)).toHaveText(expected);
    }
    await expect(page.locator('#sh-out .verdict[data-verdict="leaky"]')).toBeVisible();
  });

  test('Shannon: reusing a key hands Eve m1 ⊕ m2', async ({ page }) => {
    await boot(page, 'dark');
    await page.locator('#sh-reuse-run').click();
    const k = parseInt(await field(page, '#sh-reuse-out', 'k').innerText(), 2);
    const c1 = parseInt(await field(page, '#sh-reuse-out', 'c1').innerText(), 2);
    const c2 = parseInt(await field(page, '#sh-reuse-out', 'c2').innerText(), 2);
    expect(c1 ^ k).toBe(1); // default m1 = 001
    expect(c2 ^ k).toBe(0); // default m2 = 000
    await expect(field(page, '#sh-reuse-out', 'xor')).toHaveText('001');
  });

  test('Wyner: the secrecy capacity is the difference of the two capacities, and zero when Eve hears better', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Wyner/);
    await page.locator('#wy-bob').fill('0.1');
    await page.locator('#wy-eve').fill('0.45');
    await expect(field(page, '#wy-out', 'cs')).toHaveText((0.45 - 0.1).toFixed(3));
    await page.locator('#wy-kind').selectOption('flip');
    await page.locator('#wy-bob').fill('0.05');
    await page.locator('#wy-eve').fill('0.2');
    await expect(field(page, '#wy-out', 'cb')).toHaveText((1 - h2(0.05)).toFixed(3));
    await expect(field(page, '#wy-out', 'cs')).toHaveText((h2(0.2) - h2(0.05)).toFixed(3));
    // Wyner's own example: a clean line to Bob gives Cs = h(p0).
    await page.locator('#wy-bob').fill('0');
    await expect(field(page, '#wy-out', 'cs')).toHaveText(h2(0.2).toFixed(3));
    await page.locator('#wy-eve').fill('0.01');
    await page.locator('#wy-bob').fill('0.05');
    await expect(field(page, '#wy-out', 'cs')).toHaveText('0.000');
    await expect(page.locator('#wy-out .verdict[data-verdict="zero"]')).toBeVisible();
  });

  test('Coset codes: the Reed–Muller worst-case leakage row, re-derived by enumerating all 16 codewords', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Coset codes/);
    const worst: number[] = [];
    for (let mu = 0; mu <= 8; mu++) {
      let best = 0;
      for (let m = 0; m < 256; m++) {
        const seen = [0, 1, 2, 3, 4, 5, 6, 7].filter((j) => (m >> j) & 1);
        if (seen.length === mu) best = Math.max(best, leakBrute(seen));
      }
      worst.push(best);
    }
    expect(worst.slice(0, 4)).toEqual([0, 0, 0, 0]);
    await expect(page.locator('#co-worst tbody td')).toHaveText(worst.map(String));
    // Expected leakage at erasure 1/2: every pattern weighs 1/256; 154/256 = 0.6016.
    await page.locator('#co-eps').fill('0.5');
    let sum = 0;
    for (let m = 0; m < 256; m++) sum += leakBrute([0, 1, 2, 3, 4, 5, 6, 7].filter((j) => (m >> j) & 1));
    expect(sum).toBe(154);
    await expect(field(page, '#co-profile', 'expected')).toHaveText((154 / 256).toFixed(4));
  });

  test('Coset codes: one transmission — Bob reads the secret, and Eve’s count of possible secrets is 2^(4 − leaked bits)', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Coset codes/);
    await page.locator('#co-send').click();
    const secret = (await field(page, '#co-run', 's').innerText()).trim();
    await expect(field(page, '#co-run', 'bob')).toHaveText(secret);
    const view = await page.locator('#co-run ol.bit-row').nth(1).locator('li').allInnerTexts();
    const seen = view.flatMap((b, j) => (b.trim() === '?' ? [] : [j]));
    const leaked = leakBrute(seen);
    await expect(field(page, '#co-run', 'cands')).toHaveText(String(2 ** (4 - leaked)));
    await expect(field(page, '#co-run', 'cands').locator('xpath=..')).toContainText(`of 16 = 2^(4 − ${leaked})`);
  });

  test('Maurer: Bob overtakes Eve from N = 2 at 0.2 / 0.2 / 0.18, with block odds summed here over every pattern', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Maurer/);
    const [a, b, e] = [0.2, 0.2, 0.18];
    const pab = a * (1 - b) + b * (1 - a);
    const pae = a * (1 - e) + e * (1 - a);
    await expect(field(page, '#panel-maurer', 'pab')).toHaveText(pct(pab));
    await expect(field(page, '#panel-maurer', 'pae')).toHaveText(pct(pae));
    // N = 2 by enumeration: the source bit x and Alice's/Bob's/Eve's 2-bit flips. Alice sends a_i ⊕ v.
    // Bob accepts iff b_i ⊕ a_i ⊕ v agree; Eve guesses v by maximum likelihood from z_i ⊕ a_i ⊕ v.
    const N = 2;
    let accept = 0;
    let bobWrong = 0;
    const evePost = new Map<string, [number, number]>();
    const p = (flip: number, prob: number) => (flip ? prob : 1 - prob);
    for (let fa = 0; fa < 1 << N; fa++) for (let fb = 0; fb < 1 << N; fb++) for (let fe = 0; fe < 1 << N; fe++) for (const v of [0, 1]) {
      const w = 0.5 * [0, 1].reduce((acc, i) => acc * p((fa >> i) & 1, a) * p((fb >> i) & 1, b) * p((fe >> i) & 1, e), 1);
      const bobBits = [0, 1].map((i) => ((fa >> i) & 1) ^ ((fb >> i) & 1) ^ v);
      if (bobBits[0] !== bobBits[1]) continue;
      accept += w;
      if (bobBits[0] !== v) bobWrong += w;
      const eveBits = [0, 1].map((i) => ((fa >> i) & 1) ^ ((fe >> i) & 1) ^ v).join('');
      const cur = evePost.get(eveBits) ?? [0, 0];
      cur[v] += w;
      evePost.set(eveBits, cur);
    }
    const eveWrong = [...evePost.values()].reduce((n, [p0, p1]) => n + Math.min(p0, p1), 0);
    const row = page.locator('#mu-table tbody tr').nth(1);
    await expect(row).toContainText(pct(accept));
    await expect(row).toContainText(pct(bobWrong / accept));
    await expect(row).toContainText(pct(eveWrong / accept));
    expect(bobWrong / accept).toBeLessThan(eveWrong / accept);
    await expect(field(page, '#panel-maurer', 'from')).toHaveText('Bob overtakes Eve from N = 2.');
  });

  test('Reconcile and amplify: Cascade leaves no errors, and the key length is min-entropy − 40 with identical keys', async ({ page }) => {
    test.setTimeout(120_000);
    await boot(page, 'dark');
    await openTab(page, /Maurer/);
    await page.locator('#mu-run-btn').click();
    await expect(page.locator('#mu-run .verdict[data-verdict="bob-ahead"]')).toBeVisible({ timeout: 60_000 });
    await openTab(page, /Reconcile and amplify/);
    await page.locator('#am-run').click();
    await expect(page.locator('#am-out .verdict[data-verdict="key"]')).toBeVisible({ timeout: 60_000 });
    await expect(field(page, '#am-out', 'residual')).toHaveText('0');
    const hmin = parseFloat(await field(page, '#am-out', 'hmin').innerText());
    const ell = parseInt(await field(page, '#am-out', 'ell').innerText(), 10);
    // The page shows min-entropy to one decimal, so the floor may sit either side of a rounding.
    expect([Math.floor(hmin - 0.05 - 40), Math.floor(hmin + 0.05 - 40)]).toContain(ell);
    expect(ell).toBeGreaterThan(64);
    const ka = (await field(page, '#am-out', 'ka').innerText()).replace(/\s/g, '');
    expect((await field(page, '#am-out', 'kb').innerText()).replace(/\s/g, '')).toBe(ka);
    expect(ka).toMatch(new RegExp(`^[0-9a-f]{${Math.ceil(ell / 4)}}$`));
  });

  test('the negative claim: Bob decodes, the design check passes, and the secret leaks through a better channel', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /What each guarantee rests on/);
    await page.locator('#li-fixture-run').click();
    const out = page.locator('#li-fixture-out');
    // 1. Reached.
    await expect(out.locator('.verdict[data-verdict="delivered-and-leaked"]')).toBeVisible();
    // 2. Every check Alice and Bob can run is green.
    const checks = out.locator('[data-check]');
    await expect(checks).toHaveCount(2);
    for (const key of ['delivered', 'design']) await expect(out.locator(`[data-check="${key}"]`)).toHaveAttribute('data-ok', 'true');
    // The design number, re-derived: expected leakage of RM(1,3) at erasure 1/2 is 154/256.
    await expect(out.locator('[data-check="design"]')).toContainText((154 / 256).toFixed(3));
    // ... while at the real erasure 0.05 the expected leakage, summed here over all patterns, is far above budget.
    let real = 0;
    for (let m = 0; m < 256; m++) {
      const seen = [0, 1, 2, 3, 4, 5, 6, 7].filter((j) => (m >> j) & 1);
      real += 0.95 ** seen.length * 0.05 ** (8 - seen.length) * leakBrute(seen);
    }
    await expect(field(page, '#li-fixture-out', 'actual')).toHaveText(real.toFixed(3));
    expect(real).toBeGreaterThan(0.75);
    // 3. The limitation is stated, visibly.
    const claim = out.locator('.negative-claim[data-claim="negative"]');
    await expect(claim).toBeVisible();
    await expect(claim).toContainText('A wiretap code is secret only relative to the channel it assumes Eve has.');
  });

  test('BB84 intercept-resend: full interception gives an error rate near f / 4 = 25%, above the Shor–Preskill threshold', async ({ page }) => {
    // The threshold, re-derived: the root of 1 − 2 h(e) by bisection.
    let lo = 0;
    let hi = 0.5;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (1 - 2 * h2(mid) > 0) lo = mid;
      else hi = mid;
    }
    await boot(page, 'dark');
    await openTab(page, /What each guarantee rests on/);
    await page.locator('#li-qkd-run').click();
    const q = parseFloat(await field(page, '#li-qkd-out', 'qber').innerText()) / 100;
    expect(Math.abs(q - 0.25)).toBeLessThan(0.02);
    const abort = page.locator('#li-qkd-out .verdict[data-verdict="abort"]');
    await expect(abort).toBeVisible();
    await expect(abort).toContainText(pct(lo));
    // An abort is not a claim that Eve was found: noise and Eve look the same to Alice and Bob.
    await expect(abort).toContainText('cannot tell whether the errors came from Eve or from ordinary noise');
    await expect(page.locator('#li-qkd-out')).not.toContainText(/detected/i);
    await expect(field(page, '#li-qkd-out', 'truth')).toHaveText('Eve intercepted 100.00% of photons');
    await page.locator('#li-f').fill('0');
    await page.locator('#li-qkd-run').click();
    await expect(field(page, '#li-qkd-out', 'qber')).toHaveText('0.00%');
    const below = page.locator('#li-qkd-out .verdict[data-verdict="below-threshold"]');
    await expect(below).toBeVisible();
    await expect(below).toContainText('asymptotic');
    await expect(below).toContainText('finite-key analysis');
    // Just above the threshold, in expectation: f / 4 = 0.12 aborts.
    await page.locator('#li-f').fill('0.48');
    await page.locator('#li-qkd-run').click();
    const q2 = parseFloat(await field(page, '#li-qkd-out', 'qber').innerText()) / 100;
    await expect(page.locator(`#li-qkd-out .verdict[data-verdict="${q2 >= lo ? 'abort' : 'below-threshold'}"]`)).toBeVisible();
  });

  test('Wyner map: the zero region is exactly on and below the diagonal, and the sliders drive the same numbers', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Wyner/);
    // 40 × 40 cells, shaded only where Eve's noise exceeds Bob's at the cell centre: 40 · 39 / 2 of them.
    await expect(page.locator('#wy-map .map-cell')).toHaveCount(780);
    await expect(page.locator('#wy-map-text')).toHaveAttribute('data-side', 'above');
    await expect(page.locator('#wy-map-text')).toContainText((0.45 - 0.1).toFixed(3));
    await page.locator('#wy-eve').fill('0.1');
    await expect(page.locator('#wy-map-text')).toHaveAttribute('data-side', 'on');
    await expect(field(page, '#wy-out', 'cs')).toHaveText('0.000');
    await page.locator('#wy-eve').fill('0.02');
    await expect(page.locator('#wy-map-text')).toHaveAttribute('data-side', 'below');
    await page.locator('#wy-kind').selectOption('flip');
    await expect(page.locator('#wy-map .map-cell')).toHaveCount(780);
    // A slider moves the typed value and the capacity with it.
    await page.locator('#wy-eve-range').fill('0.3');
    await expect(page.locator('#wy-eve')).toHaveValue('0.30');
    await expect(field(page, '#wy-out', 'cs')).toHaveText((h2(0.3) - h2(0.05)).toFixed(3));
    await expect(page.locator('#wy-out .verdict[data-verdict="positive"]')).toContainText('not a property of any one short code');
  });

  test('Maurer with clean channels for Alice and Bob: every number is finite, and Eve errs at her own flip rate', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Maurer/);
    await page.locator('#mu-a').fill('0');
    await page.locator('#mu-b').fill('0');
    await expect(page.locator('#mu-table tr[data-n="2"] td').nth(2)).toHaveText(pct(0.18));
    await expect(page.locator('#mu-table tr[data-n="2"] td').nth(0)).toHaveText(pct(1));
    await expect(page.locator('#mu-odds')).not.toContainText('NaN');
  });

  test('Maurer step-through: one block, every bit, and the accept rule applied as stated', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Maurer/);
    const rowBits = async (key: string): Promise<number[]> => (await page.locator(`#mu-step-table tr[data-row="${key}"] td`).allInnerTexts()).map(Number);
    for (const want of ['accept', 'reject'] as const) {
      await page.locator(`#mu-step-${want}`).click();
      await expect(page.locator(`#mu-step-out .verdict[data-verdict="${want}ed"]`)).toBeVisible();
      const [r, x, y, z, c, b, e] = await Promise.all(['source', 'x', 'y', 'z', 'c', 'bob', 'eve'].map(rowBits));
      expect(r).toHaveLength(8);
      const v = Number(await field(page, '#mu-step-out', 'v').innerText());
      x.forEach((xi, i) => {
        expect(c[i]).toBe(xi ^ v);
        expect(b[i]).toBe(y[i] ^ c[i]);
        expect(e[i]).toBe(z[i] ^ c[i]);
      });
      expect(b.every((bit) => bit === b[0])).toBe(want === 'accept');
      await expect(field(page, '#mu-step-out', 'eve-ones')).toHaveText(`${e.reduce((n, bit) => n + bit, 0)} of 8`);
    }
    await page.locator('#mu-n').fill('6');
    await expect(page.locator('#mu-step-out .evidence-retired')).toBeVisible();
  });

  test('Entropy budget: the parts add up to Eve’s starting uncertainty, and each step of s costs exactly two key bits', async ({ page }) => {
    test.setTimeout(120_000);
    await boot(page, 'dark');
    await openTab(page, /Maurer/);
    await page.locator('#mu-run-btn').click();
    await page.locator('#mu-next').click();
    await expect(page.getByRole('tab', { name: /Reconcile and amplify/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#am-run')).toBeFocused();
    await page.locator('#am-run').click();
    await expect(page.locator('#am-out .verdict[data-verdict="key"]')).toBeVisible({ timeout: 60_000 });
    const seg = async (k: string): Promise<number> => parseFloat(await page.locator(`#am-budget [data-seg="${k}"] code`).innerText());
    const leaked = parseInt(await field(page, '#am-out', 'leaked').innerText(), 10);
    const hmin = parseFloat(await field(page, '#am-out', 'hmin').innerText());
    const ell = parseInt(await field(page, '#am-out', 'ell').innerText(), 10);
    expect((await seg('cascade')) + (await seg('check'))).toBe(leaked);
    expect(await seg('check')).toBe(32);
    expect(await seg('key')).toBe(ell);
    expect(Math.abs((await seg('margin')) + ell - hmin)).toBeLessThan(0.11);
    await page.locator('#am-margin').fill('30');
    await expect(field(page, '#am-out', 'ell')).toHaveText(String(ell - 20));
    await expect(page.locator('#am-out .verdict[data-verdict="key"]')).toContainText('2^−30');
    await page.locator('#am-margin').fill('x');
    await expect(page.locator('#am-out .verdict[data-verdict="refused"]')).toBeVisible();
    await expect(page.locator('#am-metric')).toContainText('statistical distance 2^−s');
    await expect(page.locator('#am-metric')).toContainText('probability 2^−k');
  });

  test('Hero routes open their exhibits and put focus there', async ({ page }) => {
    await boot(page, 'dark');
    await expect(page.locator('.routes button.route')).toHaveCount(4);
    await page.getByRole('button', { name: /A noisier line — Wyner/ }).click();
    await expect(page.getByRole('tab', { name: /Wyner/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#panel-wyner')).toBeFocused();
    await page.getByRole('button', { name: /Featured experiment: give Eve a better antenna/ }).click();
    await expect(page.getByRole('tab', { name: /What each guarantee rests on/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#li-fixture-title')).toBeFocused();
    await expect(page.locator('#li-fixture-title')).toBeInViewport();
  });

  test('changing an input retires an old result instead of leaving it next to new numbers', async ({ page }) => {
    await boot(page, 'dark');
    await openTab(page, /Coset codes/);
    await page.locator('#co-send').click();
    await expect(page.locator('#co-run .verdict')).toHaveCount(1);
    await page.locator('#co-code').selectOption('parity');
    await expect(page.locator('#co-run .verdict')).toHaveCount(0);
    await expect(page.locator('#co-run .evidence-retired')).toBeVisible();
  });
});
