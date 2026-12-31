import { candidates, CODE_IDS, CODES, decode, encode, leakage, leakageProfile, worstCase, type CodeId } from '../wiretap/codes';
import { bitString, bitsOf, type Bit } from '../wiretap/gf2';
import { DEFAULT_RNG } from '../rng';
import { control, evidenceRetired, h, note, numberInput, panelIntro, readNumber, select, selectWrap, verdict } from './dom';

const pct = (x: number): string => `${(x * 100).toFixed(2)}%`;
const bitCells = (bits: readonly (Bit | null)[], id: string, label: string): HTMLElement =>
  h('ol', { class: 'bit-row', id, 'aria-label': label }, ...bits.map((b) => h('li', { class: b === null ? 'bit bit-erased' : 'bit', 'data-bit': b === null ? '?' : String(b) }, b === null ? '?' : String(b))));

export function renderCosetPanel(root: HTMLElement): void {
  const codeSel = select('co-code', CODE_IDS.map((id) => [id, CODES[id].name]), 'rm13');
  const epsIn = numberInput('co-eps', '0.3');
  const profileOut = h('div', { id: 'co-profile', 'aria-live': 'polite' });
  const runOut = h('div', { id: 'co-run', 'aria-live': 'polite' });
  let shown = false;

  function renderProfile(): void {
    const code = CODES[codeSel.value as CodeId];
    const eps = readNumber(epsIn, 0, 1);
    if (eps === null) {
      profileOut.replaceChildren(verdict('fail', 'REFUSED — the erasure probability must be a number from 0 to 1.'));
      profileOut.querySelector('.verdict')?.setAttribute('data-verdict', 'refused');
      return;
    }
    const p = leakageProfile(code, eps);
    const worst = Array.from({ length: code.n + 1 }, (_, mu) => worstCase(code, mu).leak);
    profileOut.replaceChildren(
      h('p', { class: 'help' }, code.blurb),
      h(
        'dl',
        { class: 'readout' },
        h('dt', {}, 'Rate (secret bits per sent bit)'), h('dd', {}, h('code', { 'data-field': 'rate' }, `${code.k}/${code.n}`)),
        h('dt', {}, 'Expected leakage to Eve'), h('dd', {}, h('code', { 'data-field': 'expected' }, p.expected.toFixed(4)), ` of ${code.k} secret bits`),
        h('dt', {}, 'Eve learns the whole secret'), h('dd', {}, h('code', { 'data-field': 'pfull' }, pct(p.pFull))),
        h('dt', {}, 'Eve learns nothing at all'), h('dd', {}, h('code', { 'data-field': 'pnothing' }, pct(p.pNothing))),
        h('dt', {}, 'Eve’s best chance to guess the secret'), h('dd', {}, h('code', { 'data-field': 'precover' }, pct(p.pRecover)), ` (a blind guess: ${pct(2 ** -code.k)})`),
      ),
      h(
        'div',
        { class: 'table-wrap', role: 'region', 'aria-label': 'Worst-case leakage when Eve chooses which positions to read', tabindex: '0' },
        h(
          'table',
          { class: 'compare-table', id: 'co-worst' },
          h('caption', {}, 'Wire-tap channel II: Eve chooses μ positions to read. Worst-case leakage in bits.'),
          h('thead', {}, h('tr', {}, h('th', { scope: 'row' }, 'μ'), ...worst.map((_, mu) => h('th', { scope: 'col' }, String(mu))))),
          h('tbody', {}, h('tr', {}, h('th', { scope: 'row' }, 'leak'), ...worst.map((l) => h('td', { class: 'num', 'data-leak': String(l) }, String(l))))),
        ),
      ),
    );
  }

  function retire(): void {
    renderProfile();
    if (!shown) return;
    shown = false;
    runOut.replaceChildren(evidenceRetired('The code or Eve’s channel changed, so the transmission above no longer matches it. Press “Send a fresh secret” again.'));
  }
  codeSel.addEventListener('change', retire);
  epsIn.addEventListener('input', retire);

  const send = h('button', { class: 'btn btn-primary', type: 'button', id: 'co-send' }, 'Send a fresh secret');
  send.addEventListener('click', () => {
    const code = CODES[codeSel.value as CodeId];
    const eps = readNumber(epsIn, 0, 1);
    if (eps === null) return;
    const rng = DEFAULT_RNG;
    const bit = (): Bit => (rng() < 0.5 ? 1 : 0);
    const s = bitsOf(Math.floor(rng() * (1 << code.k)), code.k);
    const x = encode(code, s, bit);
    const z = x.map((b) => (rng() < eps ? null : b));
    const bobRead = decode(code, x);
    const seen = z.map((b) => b !== null);
    const leak = leakage(code, seen);
    const cands = candidates(code, z);
    shown = true;
    runOut.replaceChildren(
      h(
        'dl',
        { class: 'readout' },
        h('dt', {}, `Secret s (${code.k} bits)`), h('dd', {}, h('code', { 'data-field': 's' }, bitString(s))),
        h('dt', {}, 'Sent word x (random, with H x = s)'), h('dd', {}, bitCells(x, 'co-x', 'Sent word')),
        h('dt', {}, 'Bob reads H x'), h('dd', {}, h('code', { 'data-field': 'bob' }, bitString(bobRead))),
        h('dt', {}, 'Eve’s view (? = erased)'), h('dd', {}, bitCells(z, 'co-z', 'Eve’s view')),
        h('dt', {}, 'Secrets consistent with Eve’s view'), h('dd', {}, h('code', { 'data-field': 'cands' }, String(cands.length)), ` of ${2 ** code.k} = 2^(${code.k} − ${leak}): Eve learned ${leak} bit${leak === 1 ? '' : 's'}`),
      ),
      bitString(bobRead) === bitString(s)
        ? leak === 0
          ? verdict('pass', `DELIVERED, NOTHING LEAKED — Bob read the secret; every one of the ${cands.length} secrets is still equally likely to Eve.`)
          : verdict('alarm', `DELIVERED — AND ${leak} OF ${code.k} BITS LEAKED — Eve saw ${seen.filter(Boolean).length} positions in a pattern this code does not hide.`)
        : verdict('fail', 'NOT DELIVERED — Bob’s reading differs from the secret.'),
    );
    runOut.querySelector('.verdict')?.setAttribute('data-verdict', leak === 0 ? 'hidden' : 'leaked');
  });

  root.replaceChildren(
    panelIntro(
      'Coset codes: what Eve actually sees',
      'Here is a real wiretap code small enough to inspect. The secret is not sent directly. Alice picks a random 8-bit word whose syndrome H x equals the secret, so many different words carry the same secret. Bob, on a clean line, computes H x. Eve’s line erases each bit with some probability.',
      'Eve learns exactly |E| − rank(G_E) bits, where E is the set of positions she saw and G generates the words with syndrome 0 (Ozarow and Wyner’s wire-tap channel II). Every number below is computed by listing all 256 erasure patterns.',
    ),
    h('div', { class: 'controls' }, control('co-code', 'Code', selectWrap(codeSel)), control('co-eps', 'Eve’s erasure probability', epsIn, 'Each bit Eve receives is lost independently with this probability. Bob’s line is clean in this exhibit.')),
    profileOut,
    h('div', { class: 'action-row' }, send),
    runOut,
    note('info', 'Compare the codes at the same channel: no coding leaks every bit Eve sees; the parity code hides one bit almost perfectly but sends only 1 bit per 8; Reed–Muller sends 4 and hides them against any 3 observed positions.'),
  );
  renderProfile();
}
