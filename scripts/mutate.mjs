#!/usr/bin/env node
/*
 * Mutation runner (§4.1c). Every mutation is a CONCRETE PATCH — file, an anchor
 * that must occur exactly once, its replacement — never a sentence. A KILL is
 * defined by four rules, all enforced here:
 *   1. the owning test PASSED unmutated, in this same run;
 *   2. the patch actually CHANGED the file (anchor found exactly once);
 *   3. the run served the MUTATED code — the built bundle's hash moved;
 *   4. a patch that does not compile is DOES NOT BUILD, never a kill.
 * A red run whose output is a build error, a server that never started or a
 * refused connection is classified, not counted. Playwright runs with CI=1 so
 * `reuseExistingServer` is off and no stale server can answer.
 *
 * The records in mutations/observed.json are written by this script from what
 * it ran. Nothing in that file is typed by hand.
 *
 * Usage: node scripts/mutate.mjs            all mutations
 *        node scripts/mutate.mjs M03 M07    selected ids
 */
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

// Both runners treat the name as a REGULAR EXPRESSION. An unescaped "[00]" in a
// test name once matched nothing, ran zero tests and passed — the §4.1e hazard —
// so names are escaped here AND every owner run must report a nonzero count.
const re = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const UNIT = (name) => `npx vitest run -t ${JSON.stringify(re(name))}`;
// --retries=0: a retry that passes on a lucky draw would read as a survivor.
const CLAIM = (name) => `npx playwright test --project=claims --retries=0 -g ${JSON.stringify(re(name))}`;
const A11Y = `npx playwright test --project=a11y --retries=0 -g "dark theme$"`;

export const MUTATIONS = [
  {
    id: 'M01', what: 'a short key treated as uniform: the 4-key scheme spreads over all 8 keys',
    file: 'src/shannon/otp.ts',
    anchor: '(k < SIZE / 2 ? q(1, SIZE / 2) : ZERO)',
    replace: '(k < SIZE ? q(1, SIZE) : ZERO)',
    owner: UNIT('a 4-key space (|K| < |M|) is not perfectly secret'),
  },
  {
    id: 'M02', what: 'leakage miscounted: the rank of G restricted to E taken one too small',
    file: 'src/wiretap/codes.ts',
    anchor: '  return E.length - (c.G.length === 0 ? 0 : rank(GE));',
    replace: '  return E.length - (c.G.length === 0 ? 0 : Math.max(0, rank(GE) - 1));',
    owner: UNIT('leakage = |E| - rank(G_E) matches a direct mutual-information count'),
  },
  {
    id: 'M03', what: 'the encoder drops its randomness: every secret is sent as one fixed word',
    file: 'src/wiretap/codes.ts',
    anchor: '    if (randomBit()) for (let j = 0; j < c.n; j++) x[j] = (x[j] ^ g[j]) as Bit;',
    replace: '    if (randomBit() && g.length < 0) for (let j = 0; j < c.n; j++) x[j] = (x[j] ^ g[j]) as Bit;',
    owner: UNIT('the encoder reaches every word of the coset'),
  },
  {
    id: 'M04', what: 'erasure secrecy capacity no longer clamped at zero when Eve hears better',
    file: 'src/wiretap/capacity.ts',
    anchor: 'secrecy: Math.max(0, eveNoise - bobNoise)',
    replace: 'secrecy: eveNoise - bobNoise',
    owner: UNIT('erasure channels: Cs = epsE - epsB when Eve erases more, else 0'),
  },
  {
    id: 'M05', what: 'flip secrecy capacity with the channels swapped (shown on the page)',
    file: 'src/wiretap/capacity.ts',
    anchor: 'secrecy: Math.max(0, bob - eve)',
    replace: 'secrecy: Math.max(0, eve - bob)',
    owner: CLAIM('Wyner: the secrecy capacity is the difference of the two capacities'),
  },
  {
    id: 'M06', what: 'Eve’s decoder picks the less likely value: the simulated Eve is no longer the best Eve',
    file: 'src/maurer/satellite.ts',
    anchor: '    eveGuess.push(l1 > l0 ? 1 : 0);',
    replace: '    eveGuess.push(l1 > l0 ? 0 : 1);',
    owner: UNIT('a seeded run lands inside the 95% interval of the exact odds'),
  },
  {
    id: 'M07', what: 'Cascade’s binary search announces parities without charging them to the key',
    file: 'src/maurer/reconcile.ts',
    anchor: '      leaked++; // Alice announces the parity of the left half',
    replace: '      // Alice announces the parity of the left half',
    owner: UNIT('Cascade passes remove the differences and count every announced parity'),
  },
  {
    id: 'M08', what: 'privacy amplification drops the security margin of 2 × 20 bits',
    file: 'src/maurer/amplify.ts',
    anchor: '  return Math.max(0, Math.floor(minEnt - 2 * securityBits));',
    replace: '  return Math.max(0, Math.floor(minEnt + 0 * securityBits));',
    owner: UNIT('min-entropy and output length follow the stated formulas'),
  },
  {
    id: 'M09', what: 'BB84: Eve’s measurement leaves the photon as Alice sent it (no disturbance)',
    file: 'src/quantum/bb84.ts',
    anchor: '      photonBit = eBit; // Eve resends what she measured, in her basis\n      photonBasis = eBasis;',
    replace: '      void eBit; // a measurement that does not disturb: the photon is resent as Alice sent it',
    owner: UNIT('intercept-resend on every photon: the error rate is near 1/4'),
  },
  {
    id: 'M10', what: 'negative-claim statement removed from the fixture (§4.1d bite, assertion 3)',
    file: 'src/ui/limitsPanel.ts',
    anchor: "      h('div', { class: 'negative-claim', 'data-claim': 'negative' }, h('p', { class: 'negative-claim-title' }, 'What this code does NOT guarantee'), h('p', {}, NEGATIVE_CLAIM)),\n",
    replace: '',
    owner: CLAIM('the negative claim: Bob decodes, the design check passes'),
  },
  {
    id: 'M11', what: 'a check inside the fixture broken: the design check judged at the real channel (§4.1d bite, assertion 2)',
    file: 'src/wiretap/assumption.ts',
    anchor: '    designOk: designedLeak <= opts.budget,',
    replace: '    designOk: designedLeak <= opts.budget && opts.actualEps >= opts.assumedEps,',
    owner: CLAIM('the negative claim: Bob decodes, the design check passes'),
  },
  {
    id: 'M13', what: 'entropy budget forgets the final check: its 32 public parities are not charged',
    file: 'src/maurer/amplify.ts',
    anchor: '  const hmin = minEntropy(bits, eveError, cascadeParities + checkParities);',
    replace: '  const hmin = minEntropy(bits, eveError, cascadeParities);',
    owner: UNIT('the entropy budget adds up'),
  },
  {
    id: 'M14', what: 'BB84 abort threshold moved from Shor–Preskill to 25%: full interception no longer aborts',
    file: 'src/ui/limitsPanel.ts',
    anchor: '    const alarm = r.qber >= SHOR_PRESKILL_QBER;',
    replace: '    const alarm = r.qber >= 0.3;',
    owner: CLAIM('BB84 intercept-resend: full interception gives an error rate near f / 4 = 25%'),
  },
  {
    id: 'M15', what: 'secrecy map: the diagonal counted as positive (Eve as noisy as Bob read as an advantage)',
    file: 'src/ui/wynerPanel.ts',
    anchor: "  return eve > bob ? 'above' : eve === bob ? 'on' : 'below';",
    replace: "  return eve >= bob ? 'above' : 'below';",
    owner: CLAIM('Wyner map: the zero region is exactly on and below the diagonal'),
  },
  {
    id: 'M16', what: 'Maurer odds: the impossible disagreement is weighted in, so clean channels give NaN',
    file: 'src/maurer/satellite.ts',
    anchor: '    if (w0 + w1 === 0) return 0;\n',
    replace: '',
    owner: UNIT('clean channels for Alice and Bob'),
  },
  {
    id: 'M17', what: 'differing keys reported as a key',
    file: 'src/maurer/amplify.ts',
    anchor: "  return keysEqual ? 'key' : 'keys-differ';",
    replace: "  return keysEqual || true ? 'key' : 'keys-differ';",
    owner: UNIT('the verdict state follows the facts'),
  },
  {
    id: 'M12', what: 'gate bite: muted text token darkened below 4.5:1',
    file: 'src/style.css',
    anchor: '--text-dim: #b3bdc8;',
    replace: '--text-dim: #4a525c;',
    owner: A11Y,
  },
];

// Vitest colours its summary even through a pipe, and the colour codes sit between
// "Tests" and the count. Strip them here, before anything parses the output.
const sh = (cmd) => {
  try {
    return { ok: true, out: stripVTControlCharacters(execSync(cmd, { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, CI: '1' }, maxBuffer: 64 << 20 })) };
  } catch (e) {
    return { ok: false, out: stripVTControlCharacters(`${e.stdout ?? ''}${e.stderr ?? ''}`) };
  }
};
const bundleHash = () => {
  const dir = join('dist', 'assets');
  const h = createHash('md5');
  for (const f of readdirSync(dir).sort()) h.update(f).update(readFileSync(join(dir, f)));
  return h.digest('hex');
};
/** Tests actually executed, from the runner's own summary line; 0 means the run proved nothing. */
const testsRan = (out) => {
  const v = /Tests\s+(?:\d+ failed \| )?(\d+) passed/.exec(out) ?? /Tests\s+(\d+) failed/.exec(out);
  const p = /(\d+) passed \(/.exec(out) ?? /(\d+) failed/.exec(out);
  return Number((v ?? p)?.[1] ?? 0);
};
const INFRA = /webServer|ECONNREFUSED|was not able to start|Error: Cannot find module|error TS\d+/;

const wanted = process.argv.slice(2);
const list = wanted.length ? MUTATIONS.filter((m) => wanted.includes(m.id)) : MUTATIONS;

const build0 = sh('npm run build');
if (!build0.ok) throw new Error('baseline build fails; refusing to mutate');
const baseHash = bundleHash();
const ownerBaseline = new Map();
for (const owner of new Set(list.map((m) => m.owner))) {
  const r = sh(owner);
  const n = testsRan(r.out);
  ownerBaseline.set(owner, r.ok && n > 0);
  console.log(`baseline ${r.ok ? 'PASS' : 'FAIL'} (${n} test${n === 1 ? '' : 's'})  ${owner}`);
}

const records = [];
for (const m of list) {
  const src = readFileSync(m.file, 'utf8');
  const count = src.split(m.anchor).length - 1;
  const rec = { id: m.id, what: m.what, file: m.file, owner: m.owner, ownerPassedUnmutated: ownerBaseline.get(m.owner) };
  if (count !== 1) {
    records.push({ ...rec, result: `ANCHOR FOUND ${count} TIMES` });
    console.log(`${m.id} ANCHOR FOUND ${count} TIMES`);
    continue;
  }
  let mutated = src.replace(m.anchor, m.replace);
  if (m.prelude) mutated = mutated.replace(m.prelude.anchor, m.prelude.replace);
  writeFileSync(m.file, mutated);
  try {
    const b = sh('npm run build');
    if (!b.ok) {
      records.push({ ...rec, result: 'DOES NOT BUILD' });
      console.log(`${m.id} DOES NOT BUILD`);
      continue;
    }
    const h = bundleHash();
    const t = sh(m.owner);
    const infra = !t.ok && INFRA.test(t.out);
    const killed = rec.ownerPassedUnmutated && h !== baseHash && !t.ok && !infra;
    const result = killed ? 'KILLED' : infra ? 'INCONCLUSIVE (infrastructure failure)' : h === baseHash ? 'INCONCLUSIVE (bundle unchanged)' : 'SURVIVED';
    const failLine = t.out.split('\n').find((l) => /✘|FAIL|AssertionError|Expected|expect\(/.test(l)) ?? '';
    records.push({ ...rec, bundleHashChanged: h !== baseHash, ownerFailedMutated: !t.ok, result, evidence: failLine.trim().slice(0, 240) });
    console.log(`${m.id} ${result}  ${m.what}`);
  } finally {
    writeFileSync(m.file, src);
  }
}
const restored = sh('npm run build');
const restoredHash = restored.ok ? bundleHash() : 'BUILD FAILED';
const summary = {
  ranAt: new Date().toISOString(),
  baselineBundle: baseHash,
  restoredBundleMatches: restoredHash === baseHash,
  killed: records.filter((r) => r.result === 'KILLED').length,
  total: records.length,
  records,
};
mkdirSync('mutations', { recursive: true });
if (!wanted.length) writeFileSync('mutations/observed.json', JSON.stringify(summary, null, 2) + '\n');
console.log(`\n${summary.killed}/${summary.total} killed; restored bundle matches baseline: ${summary.restoredBundleMatches}`);
if (summary.killed !== summary.total || !summary.restoredBundleMatches) process.exit(1);
