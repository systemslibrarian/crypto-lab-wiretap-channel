import { distillationOdds } from '../maurer/satellite';
import { reconcile, type B } from '../maurer/reconcile';
import { minEntropy, outputLength, toeplitzHash, toeplitzSeed } from '../maurer/amplify';
import { DEFAULT_RNG } from '../rng';
import { evidenceRetired, h, note, panelIntro, verdict } from './dom';
import { store } from './store';

const SECURITY_BITS = 20; // eps = 2^-20
const hexOf = (bits: readonly B[]): string => {
  let out = '';
  for (let i = 0; i < bits.length; i += 4) {
    const nib = bits.slice(i, i + 4);
    while (nib.length < 4) nib.push(0);
    out += parseInt(nib.join(''), 2).toString(16);
  }
  return out;
};

export function renderAmplifyPanel(root: HTMLElement): void {
  const status = h('div', { id: 'am-status', 'aria-live': 'polite' });
  const out = h('div', { id: 'am-out', 'aria-live': 'polite' });
  let usedId: number | null = null;

  function renderStatus(): void {
    const m = store.maurer;
    if (!m) {
      status.replaceChildren(h('p', { class: 'help', 'data-field': 'source' }, 'No distilled bits yet. Run the protocol in exhibit 04 first; this exhibit uses the bits that run kept.'));
      btn.disabled = true;
    } else {
      status.replaceChildren(h('p', { class: 'help', 'data-field': 'source' }, `Using the last run from exhibit 04: ${m.run.accepted.toLocaleString('en-US')} kept bits, block length ${m.N}.`));
      btn.disabled = false;
    }
    if (usedId !== null && (!m || m.id !== usedId)) {
      usedId = null;
      out.replaceChildren(evidenceRetired('Exhibit 04 has a new run (or none), so the key above no longer matches the bits on hand. Press “Reconcile and amplify” again.'));
    }
  }

  const btn = h('button', { class: 'btn btn-primary', type: 'button', id: 'am-run' }, 'Reconcile and amplify') as HTMLButtonElement;
  btn.addEventListener('click', () => {
    const m = store.maurer;
    if (!m) return;
    const odds = distillationOdds(m.channels, m.N);
    const alice = m.run.alice;
    const before = alice.reduce((n: number, v, i) => n + (v !== m.run.bob[i] ? 1 : 0), 0);
    const rec = reconcile(alice, m.run.bob, Math.max(odds.bobError, 1e-3), DEFAULT_RNG);
    const hmin = minEntropy(alice.length, odds.eveError, rec.leaked);
    const ell = outputLength(hmin, SECURITY_BITS);
    usedId = m.id;
    const rows = rec.passes.map((p, i) => h('tr', { 'data-pass': String(i + 1) }, h('th', { scope: 'row' }, String(i + 1)), h('td', { class: 'num' }, String(p.blockSize)), h('td', { class: 'num' }, String(p.blocks)), h('td', { class: 'num' }, String(p.mismatches))));
    const parts: (HTMLElement | null)[] = [
      h(
        'dl',
        { class: 'readout' },
        h('dt', {}, 'Kept bits from exhibit 04'), h('dd', {}, h('code', { 'data-field': 'L' }, String(alice.length))),
        h('dt', {}, 'Bob’s errors before reconciliation'), h('dd', {}, h('code', { 'data-field': 'before' }, String(before)), ' (only this page can count them)'),
        h('dt', {}, 'Errors corrected by Cascade'), h('dd', {}, h('code', { 'data-field': 'corrected' }, String(rec.corrected))),
        h('dt', {}, 'Errors left'), h('dd', {}, h('code', { 'data-field': 'residual' }, String(rec.residual))),
        h('dt', {}, `Public check on ${rec.checkBits} random subsets`), h('dd', {}, h('code', { 'data-field': 'check' }, rec.checkPassed ? 'all parities match' : 'a parity differs')),
        h('dt', {}, 'Parities announced (Eve heard them)'), h('dd', {}, h('code', { 'data-field': 'leaked' }, String(rec.leaked))),
        h('dt', {}, 'Eve’s uncertainty, min-entropy'), h('dd', {}, h('code', { 'data-field': 'hmin' }, hmin.toFixed(1)), ` bits = ${alice.length} × −log₂(1 − ${odds.eveError.toFixed(4)}) − ${rec.leaked}`),
        h('dt', {}, 'Key length'), h('dd', {}, h('code', { 'data-field': 'ell' }, String(ell)), ` bits = min-entropy − 2 × ${SECURITY_BITS}`),
      ),
      h(
        'div',
        { class: 'table-wrap', role: 'region', 'aria-label': 'Cascade passes', tabindex: '0' },
        h('table', { class: 'compare-table', id: 'am-passes' }, h('caption', {}, 'Cascade passes'), h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Pass'), h('th', { scope: 'col' }, 'Block size'), h('th', { scope: 'col' }, 'Blocks'), h('th', { scope: 'col' }, 'Blocks that disagreed'))), h('tbody', {}, ...rows)),
      ),
    ];
    if (!rec.checkPassed) {
      parts.push(verdict('fail', 'ABORT — the public check found a difference, so Alice and Bob do not hold the same string. No key is produced.'));
    } else if (ell === 0) {
      parts.push(verdict('alarm', `NO KEY — after the ${rec.leaked} announced parities and the security margin, Eve may know too much. Run with more satellite bits or a longer block.`));
    } else {
      const seed = toeplitzSeed(ell, alice.length, DEFAULT_RNG);
      const ka = toeplitzHash(seed, alice);
      const kb = toeplitzHash(seed, rec.bob);
      const same = ka.every((b, i) => b === kb[i]);
      parts.push(
        h(
          'dl',
          { class: 'readout' },
          h('dt', {}, 'Alice’s key (Toeplitz hash, public random seed)'), h('dd', {}, h('code', { 'data-field': 'ka', class: 'wrap' }, hexOf(ka))),
          h('dt', {}, 'Bob’s key'), h('dd', {}, h('code', { 'data-field': 'kb', class: 'wrap' }, hexOf(kb))),
        ),
        same
          ? verdict('pass', `SHARED KEY — ${ell} bits, identical for Alice and Bob, and within 2^−${SECURITY_BITS} of uniform to Eve in this model.`)
          : verdict('fail', 'KEYS DIFFER — reconciliation left an error the check missed.'),
      );
    }
    out.replaceChildren(...parts.filter((p): p is HTMLElement => p !== null));
    const v = out.querySelector('.verdict');
    v?.setAttribute('data-verdict', !rec.checkPassed ? 'abort' : ell === 0 ? 'no-key' : 'key');
  });

  store.onChange(renderStatus);
  root.replaceChildren(
    panelIntro(
      'Reconcile, then amplify',
      'After distillation Bob is ahead of Eve, but his bits still differ from Alice’s here and there, and Eve still knows something. Two public steps finish the job. Reconciliation: Alice and Bob compare parities of blocks and binary-search the blocks that disagree (Cascade, Brassard and Salvail). Privacy amplification: both hash the corrected string with a publicly chosen universal hash, shrinking it until Eve’s partial knowledge is worthless (Bennett, Brassard, Crépeau and Maurer).',
      'Every parity Alice announces is counted against the key, because Eve hears it too.',
    ),
    status,
    h('div', { class: 'action-row' }, btn),
    out,
    note('caveat', 'Eve’s min-entropy here comes from her exact best per-bit guess in this model; the kept bits come from independent blocks, so the per-bit values add. A real system must also account for finite-size effects and must authenticate every public message.'),
  );
  renderStatus();
}
