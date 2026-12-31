import { assumptionCheck } from '../wiretap/assumption';
import { bitString } from '../wiretap/gf2';
import { expectedQber, runBb84, SHOR_PRESKILL_QBER } from '../quantum/bb84';
import { DEFAULT_RNG, wilson } from '../rng';
import { checkRow, control, evidenceRetired, h, note, numberInput, panelIntro, readNumber, verdict } from './dom';

const pct = (x: number): string => `${(x * 100).toFixed(2)}%`;
export const DESIGN_BUDGET = 0.75; // bits of the 4-bit secret the designers accept, in expectation

export const NEGATIVE_CLAIM = 'A wiretap code is secret only relative to the channel it assumes Eve has. Nothing Alice and Bob can measure checks that assumption: if Eve’s real channel is better, Bob still decodes, the design check still passes, and the secret leaks.';

const FOUNDATIONS: readonly [string, string, string, string][] = [
  ['Shannon (one-time pad)', 'A shared secret key: uniform, as long as the message, used once', 'Assumed. Nothing in the ciphertext shows a reused or short key.', 'Exhibit 01: reuse the key'],
  ['Wyner (wiretap code)', 'Eve’s channel is noisier than Bob’s, by a known amount', 'Assumed. Alice and Bob cannot measure Eve’s channel.', 'Below: give Eve a better antenna'],
  ['Maurer (public discussion)', 'Correlated noisy observations, independent channels, and an authenticated public channel', 'Assumed. An Eve who can alter public messages runs the protocol with each side separately.', 'Exhibit 04 threat model'],
  ['QKD (BB84)', 'Quantum measurement disturbs what it measures, and an authenticated public channel', 'Measured. Interception raises an error rate Alice and Bob can estimate. They cannot tell Eve’s errors from noise, so the proof charges every error to Eve.', 'Below: intercept photons'],
];

export function renderLimitsPanel(root: HTMLElement): void {
  // ── the negative-claim fixture ──
  const assumedIn = numberInput('li-assumed', '0.5');
  const actualIn = numberInput('li-actual', '0.05');
  const fixOut = h('div', { id: 'li-fixture-out', 'aria-live': 'polite' });
  let fixShown = false;
  const retireFix = (): void => {
    if (!fixShown) return;
    fixShown = false;
    fixOut.replaceChildren(evidenceRetired('The channel numbers changed, so the transmission above no longer matches them. Press “Send through Eve’s real channel” again.'));
  };
  assumedIn.addEventListener('input', retireFix);
  actualIn.addEventListener('input', retireFix);
  const fixBtn = h('button', { class: 'btn btn-primary', type: 'button', id: 'li-fixture-run' }, 'Send through Eve’s real channel');
  fixBtn.addEventListener('click', () => {
    const assumed = readNumber(assumedIn, 0, 1);
    const actual = readNumber(actualIn, 0, 1);
    if (assumed === null || actual === null) {
      fixShown = true;
      fixOut.replaceChildren(verdict('fail', 'REFUSED — both erasure probabilities must be numbers from 0 to 1.'));
      fixOut.querySelector('.verdict')?.setAttribute('data-verdict', 'refused');
      return;
    }
    const r = assumptionCheck({ assumedEps: assumed, actualEps: actual, budget: DESIGN_BUDGET, rng: DEFAULT_RNG });
    fixShown = true;
    const allGreen = r.delivered && r.designOk;
    const leaked = r.actualExpectedLeak > r.budget;
    fixOut.replaceChildren(
      h(
        'ul',
        { class: 'check-list', role: 'list', 'aria-label': 'The checks Alice and Bob can perform' },
        checkRow(r.delivered, `Bob decoded the secret: H x = ${bitString(r.bobRead)}, the secret Alice sent`, 'delivered'),
        checkRow(r.designOk, `Design check: expected leakage at the ASSUMED erasure ${assumed} is ${r.designedLeak.toFixed(3)} bits, within the ${DESIGN_BUDGET}-bit budget`, 'design'),
      ),
      h(
        'dl',
        { class: 'readout' },
        h('dt', {}, 'Eve’s view this time (? = erased)'), h('dd', {}, h('code', { 'data-field': 'eve' }, r.eve.map((b) => (b === null ? '?' : String(b))).join(''))),
        h('dt', {}, 'Secrets still possible to Eve'), h('dd', {}, h('code', { 'data-field': 'cands' }, String(r.eveCandidates.length)), ' of 16'),
        h('dt', {}, 'Bits Eve learned this time'), h('dd', {}, h('code', { 'data-field': 'this-time' }, (4 - Math.log2(r.eveCandidates.length)).toFixed(3)), ' of 4 — one transmission; the next may differ'),
        h('dt', {}, `Expected leakage at Eve’s REAL erasure ${actual}`), h('dd', {}, h('code', { 'data-field': 'actual' }, r.actualExpectedLeak.toFixed(3)), ' of 4 bits, averaged over transmissions'),
      ),
      allGreen && leaked
        ? verdict('alarm', 'DELIVERED — AND LEAKED. Every check Alice and Bob can run passed. Eve’s real channel is better than they assumed, and nothing they measured could show it.')
        : allGreen
          ? verdict('pass', 'DELIVERED, WITHIN BUDGET — at this real channel the expected leakage stays within the design budget.')
          : verdict('fail', 'A CHECK FAILED — the assumed channel is too clean for the design budget, so the designers would not ship this code.'),
      h('div', { class: 'negative-claim', 'data-claim': 'negative' }, h('p', { class: 'negative-claim-title' }, 'What this code does NOT guarantee'), h('p', {}, NEGATIVE_CLAIM)),
    );
    fixOut.querySelector('.verdict')?.setAttribute('data-verdict', allGreen && leaked ? 'delivered-and-leaked' : allGreen ? 'within-budget' : 'check-failed');
  });

  // ── the quantum row: simulated BB84 statistics ──
  const fIn = numberInput('li-f', '1');
  const qOut = h('div', { id: 'li-qkd-out', 'aria-live': 'polite' });
  let qShown = false;
  fIn.addEventListener('input', () => {
    if (!qShown) return;
    qShown = false;
    qOut.replaceChildren(evidenceRetired('The intercepted fraction changed, so the error rate above no longer matches it. Press “Simulate 20,000 photons” again.'));
  });
  const qBtn = h('button', { class: 'btn btn-primary', type: 'button', id: 'li-qkd-run' }, 'Simulate 20,000 photons');
  qBtn.addEventListener('click', () => {
    const f = readNumber(fIn, 0, 1);
    if (f === null) return;
    const r = runBb84(20_000, f, DEFAULT_RNG);
    const w = wilson(r.errors, r.sifted);
    qShown = true;
    const alarm = r.qber >= SHOR_PRESKILL_QBER;
    qOut.replaceChildren(
      h(
        'dl',
        { class: 'readout' },
        h('dt', {}, 'Sifted bits (bases matched)'), h('dd', {}, h('code', { 'data-field': 'sifted' }, String(r.sifted))),
        h('dt', {}, 'Error rate Alice and Bob measure'), h('dd', {}, h('code', { 'data-field': 'qber' }, pct(r.qber)), ` (95%: ${pct(w.lo)}–${pct(w.hi)}; expected ${pct(expectedQber(f))} = f / 4)`),
        h('dt', {}, 'Sifted bits Eve knows exactly'), h('dd', {}, h('code', { 'data-field': 'eveknows' }, String(r.eveKnows))),
        h('dt', {}, 'Ground truth (this page knows it; Alice and Bob do not)'), h('dd', {}, h('code', { 'data-field': 'truth' }, f === 0 ? 'no interception' : `Eve intercepted ${pct(f)} of photons`)),
      ),
      alarm
        ? verdict('alarm', `ERROR THRESHOLD EXCEEDED — ABORT. The measured error rate, ${pct(r.qber)}, is at or above the ${pct(SHOR_PRESKILL_QBER)} that the Shor–Preskill proof tolerates, so Alice and Bob make no key. They cannot tell whether the errors came from Eve or from ordinary noise; the rule is the same either way.`)
        : verdict('pass', `BELOW THE THRESHOLD — the measured error rate, ${pct(r.qber)}, is under ${pct(SHOR_PRESKILL_QBER)}. Under the Shor–Preskill proof, which is asymptotic (many signals, one-way error correction and privacy amplification), a key can then be extracted at a positive rate, with every error charged to Eve. A finite run also needs a finite-key analysis: this rate alone does not guarantee a key.`),
      note('caveat', 'Simulated: this browser draws the outcomes quantum mechanics predicts (same basis gives the bit, other basis a fair coin). It has no photons and could not detect a real eavesdropper.'),
    );
    qOut.querySelector('.verdict')?.setAttribute('data-verdict', alarm ? 'abort' : 'below-threshold');
  });

  root.replaceChildren(
    panelIntro(
      'What each guarantee rests on',
      'All four methods give information-theoretic secrecy: no amount of computing power helps Eve. But each rests on an assumption the mathematics cannot supply. The difference that matters is whether Alice and Bob can check that assumption, or must simply trust it.',
    ),
    h(
      'div',
      { class: 'table-wrap', role: 'region', 'aria-label': 'What each method rests on', tabindex: '0' },
      h(
        'table',
        { class: 'compare-table', id: 'li-table' },
        h('caption', {}, 'Four foundations of secrecy'),
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Method'), h('th', { scope: 'col' }, 'Rests on'), h('th', { scope: 'col' }, 'Measured or assumed?'), h('th', { scope: 'col' }, 'Break it'))),
        h('tbody', {}, ...FOUNDATIONS.map(([m, r, a, b]) => h('tr', {}, h('th', { scope: 'row' }, m), h('td', {}, r), h('td', {}, a), h('td', {}, b)))),
      ),
    ),
    h('h3', { id: 'li-fixture-title' }, 'Give Eve a better antenna'),
    h('p', {}, 'Alice and Bob chose the Reed–Muller code for an Eve who loses half her bits, and accepted 0.75 bits of expected leakage. Change Eve’s real erasure rate and send a secret.'),
    h('div', { class: 'controls' }, control('li-assumed', 'Erasure rate Alice and Bob assume for Eve', assumedIn), control('li-actual', 'Eve’s real erasure rate', actualIn, 'Alice and Bob never see this number.')),
    h('div', { class: 'action-row' }, fixBtn),
    fixOut,
    h('h3', { id: 'li-qkd-title' }, 'The quantum difference: interception shows up'),
    h('p', {}, 'In BB84 Alice sends single photons in one of two bases. If Eve measures a photon in the wrong basis she disturbs it, so interception raises the error rate Alice and Bob measure when they compare a sample. Here Eve intercepts a fraction f of the photons and resends what she measured.'),
    h('div', { class: 'controls' }, control('li-f', 'Fraction of photons Eve intercepts', fIn, 'A number from 0 to 1.')),
    h('div', { class: 'action-row' }, qBtn),
    qOut,
    h('h3', {}, 'Where this lesson stops'),
    h(
      'ul',
      { class: 'plain-list', role: 'list' },
      h('li', {}, 'Capacities are asymptotic. The finite codes here are 8 bits long and show the mechanism, not a deployable rate.'),
      h('li', {}, 'Every model here assumes independent channels with known noise. Real radio channels fade, correlate and change.'),
      h('li', {}, 'Maurer’s protocol and QKD both need an authenticated public channel. Authenticating with a short shared secret key (a Wegman–Carter MAC) keeps the whole guarantee information-theoretic. Authenticating with digital signatures does not: it rests on the signature being unforgeable while the protocol runs.'),
      h('li', {}, 'Noise by itself creates no secrecy. What matters is how Eve’s information is limited under the stated model: a key she lacks, a line worse than Bob’s, or independent errors that public discussion can exploit. Correlate Eve’s noise with Bob’s, or let her see the source directly, and these guarantees fail.'),
      h('li', {}, 'The BB84 rows are a classical simulation of measurement statistics, labelled as such. ', h('a', { href: 'https://systemslibrarian.github.io/crypto-lab-quantum-link/' }, 'Quantum Link'), ' runs BB84 end to end, including finite-key sizing.'),
    ),
  );
}
