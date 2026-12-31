import { distillationOdds } from '../maurer/satellite';
import { reconcile, type B } from '../maurer/reconcile';
import { amplifyState, entropyBudget, MARGIN_RANGE, toeplitzHash, toeplitzSeed, type EntropyBudget } from '../maurer/amplify';
import { DEFAULT_RNG } from '../rng';
import { control, evidenceRetired, h, note, numberInput, panelIntro, readNumber, verdict } from './dom';
import { store } from './store';

const hexOf = (bits: readonly B[]): string => {
  let out = '';
  for (let i = 0; i < bits.length; i += 4) {
    const nib = bits.slice(i, i + 4);
    while (nib.length < 4) nib.push(0);
    out += parseInt(nib.join(''), 2).toString(16);
  }
  return out;
};

const SVG = 'http://www.w3.org/2000/svg';
const sv = (tag: string, attrs: Record<string, string | number>): SVGElement => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

/**
 * Eve's starting min-entropy as one bar, split into what each public step and the
 * margin take and what is left for the key. Drawn from the same EntropyBudget that
 * sizes the key; the list under it carries the numbers as text.
 */
function budgetBar(b: EntropyBudget, s: number): HTMLElement {
  const total = Math.max(b.start, b.cascade + b.check, 1);
  const W = 640;
  const H = 34;
  const segs: [string, number, string][] = [
    ['cascade', Math.min(b.cascade, total), 'Cascade parities'],
    ['check', Math.min(b.check, Math.max(0, total - b.cascade)), 'Final check parities'],
    ['margin', b.margin, `Security margin (2 × ${s}, plus rounding)`],
    ['key', b.key, 'Key'],
  ];
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart budget-bar', 'aria-hidden': 'true' });
  let x = 0;
  for (const [cls, v] of segs) {
    const w = (W * v) / total;
    if (w > 0) svg.append(sv('rect', { x: x.toFixed(2), y: 4, width: w.toFixed(2), height: H - 8, class: `seg seg-${cls}` }));
    x += w;
  }
  return h(
    'figure',
    { class: 'budget', id: 'am-budget' },
    h('figcaption', {}, `Where Eve’s ${b.start.toFixed(1)} bits of uncertainty go`),
    svg,
    h(
      'ul',
      { class: 'budget-legend plain-list', role: 'list' },
      ...segs.map(([cls, v, label]) => h('li', { 'data-seg': cls }, h('span', { class: `swatch seg-${cls}`, 'aria-hidden': 'true' }), `${label}: `, h('code', {}, cls === 'margin' ? v.toFixed(1) : String(Math.round(v))), ' bits')),
    ),
  );
}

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
      last = null;
      out.replaceChildren(evidenceRetired('Exhibit 04 has a new run (or none), so the key above no longer matches the bits on hand. Press “Reconcile and amplify” again.'));
    }
  }

  const marginIn = numberInput('am-margin', String(MARGIN_RANGE.initial), 4);
  const marginRange = h('input', { id: 'am-margin-range', type: 'range', class: 'range', min: String(MARGIN_RANGE.min), max: String(MARGIN_RANGE.max), step: '1', value: String(MARGIN_RANGE.initial), 'aria-label': 'Security parameter s, slider' }) as HTMLInputElement;
  let last: { rec: ReturnType<typeof reconcile>; eveError: number; alice: readonly B[]; bobBefore: readonly B[] } | null = null;

  function renderResult(): void {
    if (!last) return;
    const s = readNumber(marginIn, MARGIN_RANGE.min, MARGIN_RANGE.max, true);
    if (s === null) {
      out.replaceChildren(verdict('fail', `REFUSED — the security parameter s must be a whole number from ${MARGIN_RANGE.min} to ${MARGIN_RANGE.max}.`));
      out.querySelector('.verdict')?.setAttribute('data-verdict', 'refused');
      return;
    }
    const { rec, eveError, alice, bobBefore } = last;
    const cascade = rec.leaked - rec.checkBits;
    const b = entropyBudget(alice.length, eveError, cascade, rec.checkBits, s);
    const ell = b.key;
    let keysEqual = true;
    const rows = rec.passes.map((p, i) => h('tr', { 'data-pass': String(i + 1) }, h('th', { scope: 'row' }, String(i + 1)), h('td', { class: 'num' }, String(p.blockSize)), h('td', { class: 'num' }, String(p.blocks)), h('td', { class: 'num' }, String(p.mismatches))));
    const before = alice.reduce((n: number, v, i) => n + (v !== bobBefore[i] ? 1 : 0), 0);
    const parts: HTMLElement[] = [
      h(
        'dl',
        { class: 'readout' },
        h('dt', {}, 'Kept bits from exhibit 04'), h('dd', {}, h('code', { 'data-field': 'L' }, String(alice.length))),
        h('dt', {}, 'Bob’s errors before reconciliation'), h('dd', {}, h('code', { 'data-field': 'before' }, String(before)), ' (only this page can count them)'),
        h('dt', {}, 'Errors corrected by Cascade'), h('dd', {}, h('code', { 'data-field': 'corrected' }, String(rec.corrected))),
        h('dt', {}, 'Errors left'), h('dd', {}, h('code', { 'data-field': 'residual' }, String(rec.residual))),
        h('dt', {}, `Public check on ${rec.checkBits} random subsets`), h('dd', {}, h('code', { 'data-field': 'check' }, rec.checkPassed ? 'all parities match' : 'a parity differs')),
        h('dt', {}, 'Parities announced (Eve heard them)'), h('dd', {}, h('code', { 'data-field': 'leaked' }, String(rec.leaked)), ` = ${cascade} from Cascade + ${rec.checkBits} from the check`),
        h('dt', {}, 'Eve’s uncertainty, min-entropy'), h('dd', {}, h('code', { 'data-field': 'hmin' }, b.hmin.toFixed(1)), ` bits = ${alice.length} × −log₂(1 − ${eveError.toFixed(4)}) − ${rec.leaked}`),
        h('dt', {}, 'Key length'), h('dd', {}, h('code', { 'data-field': 'ell' }, String(ell)), ` bits = min-entropy − 2 × ${s}, rounded down`),
      ),
      budgetBar(b, s),
      h(
        'div',
        { class: 'table-wrap', role: 'region', 'aria-label': 'Cascade passes', tabindex: '0' },
        h('table', { class: 'compare-table', id: 'am-passes' }, h('caption', {}, 'Cascade passes'), h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Pass'), h('th', { scope: 'col' }, 'Block size'), h('th', { scope: 'col' }, 'Blocks'), h('th', { scope: 'col' }, 'Blocks that disagreed'))), h('tbody', {}, ...rows)),
      ),
    ];
    if (!rec.checkPassed) {
      parts.push(verdict('fail', 'ABORT — the public check found a difference, so Alice and Bob do not hold the same string. No key is produced.'));
    } else if (ell === 0) {
      parts.push(verdict('alarm', `NO KEY — after the ${rec.leaked} announced parities and the security margin of 2 × ${s} bits, nothing is left that Eve is certain not to know. Lower s, or run exhibit 04 with more bits or a longer block.`));
    } else {
      const seed = toeplitzSeed(ell, alice.length, DEFAULT_RNG);
      const ka = toeplitzHash(seed, alice);
      const kb = toeplitzHash(seed, rec.bob);
      const same = ka.every((bit, i) => bit === kb[i]);
      keysEqual = same;
      parts.push(
        h(
          'dl',
          { class: 'readout' },
          h('dt', {}, 'Alice’s key (Toeplitz hash, public random seed)'), h('dd', {}, h('code', { 'data-field': 'ka', class: 'wrap' }, hexOf(ka))),
          h('dt', {}, 'Bob’s key'), h('dd', {}, h('code', { 'data-field': 'kb', class: 'wrap' }, hexOf(kb))),
        ),
        same
          ? verdict('pass', `SHARED KEY — ${ell} bits, identical for Alice and Bob, and within statistical distance 2^−${s} of a uniform key given what Eve saw, by the leftover hash lemma under this page’s leakage accounting (below).`)
          : verdict('fail', 'KEYS DIFFER — reconciliation left an error the check missed.'),
      );
    }
    out.replaceChildren(...parts);
    out.querySelector('.verdict')?.setAttribute('data-verdict', amplifyState(rec.checkPassed, ell, keysEqual));
  }

  marginIn.addEventListener('input', () => {
    const v = Number(marginIn.value);
    if (Number.isInteger(v)) marginRange.value = String(v);
    renderResult();
  });
  marginRange.addEventListener('input', () => {
    marginIn.value = marginRange.value;
    renderResult();
  });

  const btn = h('button', { class: 'btn btn-primary', type: 'button', id: 'am-run' }, 'Reconcile and amplify') as HTMLButtonElement;
  btn.addEventListener('click', () => {
    const m = store.maurer;
    if (!m) return;
    const odds = distillationOdds(m.channels, m.N);
    const rec = reconcile(m.run.alice, m.run.bob, Math.max(odds.bobError, 1e-3), DEFAULT_RNG);
    usedId = m.id;
    last = { rec, eveError: odds.eveError, alice: m.run.alice, bobBefore: m.run.bob };
    renderResult();
  });

  store.onChange(renderStatus);
  root.replaceChildren(
    panelIntro(
      'Reconcile, then amplify',
      'After distillation Bob is ahead of Eve, but his bits still differ from Alice’s here and there, and Eve still knows something. Two public steps finish the job. Reconciliation: Alice and Bob compare parities of blocks and binary-search the blocks that disagree (Cascade, Brassard and Salvail). Privacy amplification: both hash the corrected string with a publicly chosen universal hash, shrinking it until Eve’s partial knowledge is worthless (Bennett, Brassard, Crépeau and Maurer).',
      'Every parity Alice announces is counted against the key, because Eve hears it too.',
    ),
    status,
    h('div', { class: 'controls' }, control('am-margin', 'Security parameter s', h('div', { class: 'range-pair' }, marginIn, marginRange), `The key will be within 2^−s of uniform to Eve. A whole number from ${MARGIN_RANGE.min} to ${MARGIN_RANGE.max}; each step up costs two key bits.`)),
    h('div', { class: 'action-row' }, btn),
    out,
    h('h3', {}, 'What the numbers promise'),
    h(
      'ul',
      { class: 'plain-list', role: 'list', id: 'am-metric' },
      h('li', {}, h('strong', {}, 'Secrecy. '), 'The key together with everything Eve saw — her own satellite bits and every public message, the hash seed included — is within statistical distance 2^−s of a uniformly random key with that same view. The leftover hash lemma gives this for an ℓ-bit Toeplitz hash when ℓ = H∞ − 2s, where H∞ is Eve’s min-entropy about the reconciled string.'),
      h('li', {}, h('strong', {}, 'Leakage. '), 'H∞ starts from Eve’s exact best guess at each kept bit and loses one bit for every parity announced, Cascade’s and the final check’s alike: a public bit can lower min-entropy by at most one bit.'),
      h('li', {}, h('strong', {}, 'Agreement is a separate promise. '), 'Before hashing, Alice announces the parities of k random subsets and Bob compares. Two different strings pass all k checks with probability 2^−k. If any differs, both abort; if too little entropy is left, no key is made.'),
      h('li', {}, h('strong', {}, 'What this accounting leaves out. '), 'It charges one bit for each parity Alice announces — the textbook accounting for Cascade. A proof-grade bound must charge the whole adaptive transcript: Bob’s replies too, a length that varies from run to run (for example by charging its maximum), and the conditioning on the protocol not aborting. Read the distance shown as this page’s accounting, not as a certified bound.'),
      h('li', {}, h('strong', {}, 'One key per run. '), 'Changing s re-hashes the same reconciled string. Each result is an alternative choice of key from one run, not an extra, independent key: keep one.'),
    ),
    note('caveat', 'Eve’s min-entropy here comes from her exact best per-bit guess in this model; the kept bits come from independent blocks, so the per-bit values add. A real system must also account for finite-size effects and must authenticate every public message.'),
  );
  renderStatus();
}
