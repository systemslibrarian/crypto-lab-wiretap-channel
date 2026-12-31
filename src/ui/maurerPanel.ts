import { advantageFrom, distillationOdds, runDistillation, type Channels } from '../maurer/satellite';
import { DEFAULT_RNG, wilson } from '../rng';
import { control, evidenceRetired, h, note, numberInput, panelIntro, readNumber, threatModel, verdict } from './dom';
import { store } from './store';

const pct = (x: number): string => `${(x * 100).toFixed(2)}%`;
/** Enough raw bits that a key survives the min-entropy accounting at the default settings. */
export const SAT_BITS = 2_000_000;

export function renderMaurerPanel(root: HTMLElement): void {
  const aIn = numberInput('mu-a', '0.2');
  const bIn = numberInput('mu-b', '0.2');
  const eIn = numberInput('mu-e', '0.18');
  const nIn = numberInput('mu-n', '8', 4);
  const oddsOut = h('div', { id: 'mu-odds', 'aria-live': 'polite' });
  const runOut = h('div', { id: 'mu-run', 'aria-live': 'polite' });

  function read(): { ch: Channels; N: number } | null {
    const a = readNumber(aIn, 0, 0.5);
    const b = readNumber(bIn, 0, 0.5);
    const e = readNumber(eIn, 0, 0.5);
    const N = readNumber(nIn, 1, 12, true);
    if (a === null || b === null || e === null || N === null) return null;
    return { ch: { epsA: a, epsB: b, epsE: e }, N };
  }

  function renderOdds(): void {
    const p = read();
    if (!p) {
      oddsOut.replaceChildren(verdict('fail', 'REFUSED — each flip probability must be from 0 to 0.5, and the block length a whole number from 1 to 12.'));
      oddsOut.querySelector('.verdict')?.setAttribute('data-verdict', 'refused');
      return;
    }
    const raw = distillationOdds(p.ch, 1);
    const from = advantageFrom(p.ch);
    const rows = Array.from({ length: 8 }, (_, i) => {
      const N = i + 1;
      const o = distillationOdds(p.ch, N);
      const bobAhead = o.bobError < o.eveError;
      return h(
        'tr',
        { 'data-n': String(N), class: N === p.N ? 'row-mine' : undefined },
        h('th', { scope: 'row' }, String(N)),
        h('td', { class: 'num' }, pct(o.accept)),
        h('td', { class: 'num' }, pct(o.bobError)),
        h('td', { class: 'num' }, pct(o.eveError)),
        h('td', {}, h('span', { class: bobAhead ? 'pill pill-ok' : 'pill pill-bad' }, h('span', { 'aria-hidden': 'true' }, bobAhead ? '✓ ' : '✕ '), bobAhead ? 'Bob ahead' : 'Eve ahead')),
      );
    });
    oddsOut.replaceChildren(
      h(
        'dl',
        { class: 'readout' },
        h('dt', {}, 'Raw disagreement, Alice and Bob'), h('dd', {}, h('code', { 'data-field': 'pab' }, pct(raw.pAB))),
        h('dt', {}, 'Raw disagreement, Alice and Eve'), h('dd', {}, h('code', { 'data-field': 'pae' }, pct(raw.pAE))),
      ),
      raw.pAE < raw.pAB ? verdict('alarm', 'EVE STARTS AHEAD — she agrees with Alice more often than Bob does. Ordinary error correction would help her as much as Bob.') : verdict('pass', 'BOB STARTS AHEAD — he agrees with Alice at least as often as Eve does.'),
      h(
        'div',
        { class: 'table-wrap', role: 'region', 'aria-label': 'Exact error rates after advantage distillation, by block length', tabindex: '0' },
        h(
          'table',
          { class: 'compare-table', id: 'mu-table' },
          h('caption', {}, 'Exact, for each block length N: how often Bob accepts, and the error rates on the kept bit.'),
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'N'), h('th', { scope: 'col' }, 'Bob accepts'), h('th', { scope: 'col' }, 'Bob’s error'), h('th', { scope: 'col' }, 'Eve’s best error'), h('th', { scope: 'col' }, 'Who leads'))),
          h('tbody', {}, ...rows),
        ),
      ),
      h('p', { 'data-field': 'from' }, from === null ? 'Bob never overtakes Eve for N up to 40 with these channels.' : `Bob overtakes Eve from N = ${from}.`),
    );
  }

  let shown = false;
  function retire(): void {
    renderOdds();
    if (!shown) return;
    shown = false;
    store.clearMaurer();
    runOut.replaceChildren(evidenceRetired('The channels or block length changed, so the simulated run above no longer matches them. Press “Run the protocol” again.'));
  }
  for (const el of [aIn, bIn, eIn, nIn]) el.addEventListener('input', retire);

  const runBtn = h('button', { class: 'btn btn-primary', type: 'button', id: 'mu-run-btn' }, `Run the protocol on ${SAT_BITS.toLocaleString('en-US')} satellite bits`);
  runBtn.addEventListener('click', () => {
    const p = read();
    if (!p) return;
    const odds = distillationOdds(p.ch, p.N);
    const run = runDistillation(p.ch, p.N, SAT_BITS, DEFAULT_RNG);
    store.setMaurer({ channels: p.ch, N: p.N, run });
    shown = true;
    const ci = (k: number, n: number): string => {
      const w = wilson(k, n);
      return `${pct(n ? k / n : 0)} (95%: ${pct(w.lo)}–${pct(w.hi)})`;
    };
    const bobAhead = run.bobErrors / Math.max(1, run.accepted) < run.eveErrors / Math.max(1, run.accepted);
    runOut.replaceChildren(
      h(
        'div',
        { class: 'table-wrap', role: 'region', 'aria-label': 'Simulated run compared with the exact values', tabindex: '0' },
        h(
          'table',
          { class: 'compare-table', id: 'mu-run-table' },
          h('caption', {}, `One run: ${run.rawBits.toLocaleString('en-US')} raw bits, ${run.blocks.toLocaleString('en-US')} blocks of ${p.N}, ${run.accepted.toLocaleString('en-US')} kept.`),
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Quantity'), h('th', { scope: 'col' }, 'Measured in this run'), h('th', { scope: 'col' }, 'Exact'))),
          h(
            'tbody',
            {},
            h('tr', { 'data-row': 'raw-bob' }, h('th', { scope: 'row' }, 'Raw: Bob disagrees with Alice'), h('td', {}, ci(run.rawBobErrors, run.rawBits)), h('td', { class: 'num' }, pct(odds.pAB))),
            h('tr', { 'data-row': 'raw-eve' }, h('th', { scope: 'row' }, 'Raw: Eve disagrees with Alice'), h('td', {}, ci(run.rawEveErrors, run.rawBits)), h('td', { class: 'num' }, pct(odds.pAE))),
            h('tr', { 'data-row': 'accept' }, h('th', { scope: 'row' }, 'Blocks Bob accepts'), h('td', {}, ci(run.accepted, run.blocks)), h('td', { class: 'num' }, pct(odds.accept))),
            h('tr', { 'data-row': 'bob' }, h('th', { scope: 'row' }, 'Kept: Bob’s error'), h('td', {}, ci(run.bobErrors, run.accepted)), h('td', { class: 'num' }, pct(odds.bobError))),
            h('tr', { 'data-row': 'eve' }, h('th', { scope: 'row' }, 'Kept: Eve’s error (best decoder)'), h('td', {}, ci(run.eveErrors, run.accepted)), h('td', { class: 'num' }, pct(odds.eveError))),
          ),
        ),
      ),
      bobAhead
        ? verdict('pass', `BOB NOW AHEAD — on the ${run.accepted.toLocaleString('en-US')} kept bits Bob errs less often than the best possible Eve. Exhibit 5 turns them into a key.`)
        : verdict('alarm', 'EVE STILL AHEAD — on the kept bits Eve errs no more often than Bob. Try a longer block.'),
    );
    runOut.querySelector('.verdict')?.setAttribute('data-verdict', bobAhead ? 'bob-ahead' : 'eve-ahead');
  });

  root.replaceChildren(
    panelIntro(
      'Maurer: a key from shared noise',
      'Ueli Maurer (1993) showed that Wyner’s condition is not needed. A satellite broadcasts random bits; Alice, Bob and Eve each receive them with independent errors. Even when Eve’s reception is the best of the three, Alice and Bob can talk in public and end with bits Eve knows less about than they do.',
      'Advantage distillation: Alice takes N of her bits, picks a secret bit V, and announces each bit XOR V. Bob XORs the announcement into his own bits. If all N results agree he keeps that value; otherwise both throw the block away. Bob keeps only blocks where his bits most likely matched Alice’s all the way through — and Eve cannot choose which blocks those are.',
    ),
    h('div', { class: 'controls' }, control('mu-a', "Alice's flip probability", aIn), control('mu-b', "Bob's flip probability", bIn), control('mu-e', "Eve's flip probability", eIn, 'Lower than Alice’s and Bob’s by default: Eve has the best antenna.'), control('mu-n', 'Block length N', nIn, 'A whole number from 1 to 12.')),
    oddsOut,
    h('div', { class: 'action-row' }, runBtn),
    runOut,
    threatModel({
      attacker: 'Eve receives the satellite bits through her own noisy channel and hears every public message.',
      access: 'Read-only. The public channel is AUTHENTICATED: Eve cannot change or inject messages.',
      trusted: 'The three channels are independent binary symmetric channels with the stated flip probabilities.',
      success: 'Eve guesses Alice’s kept bit V at least as often as Bob does.',
      notShown: 'Security against an Eve who can alter public messages; correlated channels; finite-key effects beyond this run.',
    }),
    note('caveat', 'The simulated Eve uses the exact maximum-likelihood rule for this model, so she is the strongest Eve the model allows. That is a claim about this model, not about every possible eavesdropper.'),
  );
  renderOdds();
}
