import { bin3, KEY_SCHEMES, MESSAGES, reusePosterior, ruledOut, secrecyTable, SIZE, type KeyScheme } from '../shannon/otp';
import { eq, fmt, toNumber } from '../shannon/rational';
import { DEFAULT_RNG } from '../rng';
import { control, evidenceRetired, h, note, panelIntro, select, selectWrap, verdict } from './dom';

const pct = (x: number): string => `${(x * 100).toFixed(2)}%`;

function messageOptions(): [string, string][] {
  return MESSAGES.map((m, i) => [String(i), `${bin3(i)} — ${m}`]);
}

export function renderShannonPanel(root: HTMLElement): void {
  const schemeSel = select('sh-scheme', Object.entries(KEY_SCHEMES) as [string, string][], 'uniform');
  const cSel = select('sh-c', Array.from({ length: SIZE }, (_, c) => [String(c), bin3(c)]), '0');
  const tableOut = h('div', { id: 'sh-out' });

  function renderTable(): void {
    const scheme = schemeSel.value as KeyScheme;
    const c = Number(cSel.value);
    const t = secrecyTable(scheme);
    const post = t.posterior[c];
    tableOut.replaceChildren();
    if (!post) {
      tableOut.append(note('info', `With this key, ciphertext ${bin3(c)} never occurs, so there is nothing to condition on. Pick another ciphertext.`));
      return;
    }
    const rows = MESSAGES.map((name, m) => {
      const same = eq(post[m], t.prior[m]);
      return h(
        'tr',
        { 'data-m': String(m), 'data-same': String(same) },
        h('th', { scope: 'row' }, `${bin3(m)} ${name}`),
        h('td', { class: 'num' }, fmt(t.prior[m])),
        h('td', { class: 'num' }, fmt(post[m])),
        h('td', {}, h('span', { class: same ? 'pill pill-ok' : 'pill pill-bad' }, h('span', { 'aria-hidden': 'true' }, same ? '= ' : '≠ '), same ? 'unchanged' : 'moved')),
      );
    });
    const gone = ruledOut(t, c);
    tableOut.append(
      h(
        'div',
        { class: 'table-wrap', role: 'region', 'aria-label': 'Prior and posterior for each message', tabindex: '0' },
        h(
          'table',
          { class: 'compare-table', id: 'sh-table' },
          h('caption', { class: 'sr-caption' }, `What Eve believes about the message after seeing ciphertext ${bin3(c)}`),
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Message m'), h('th', { scope: 'col' }, 'Before: P(m)'), h('th', { scope: 'col' }, `After: P(m | c = ${bin3(c)})`), h('th', { scope: 'col' }, 'Change'))),
          h('tbody', {}, ...rows),
        ),
      ),
      t.perfect
        ? verdict('pass', `PERFECTLY SECRET — every posterior equals the prior exactly, for all ${SIZE} ciphertexts.`)
        : verdict('alarm', `NOT PERFECTLY SECRET — ${t.leakyCiphertexts.length} of ${SIZE} ciphertexts change what Eve believes${gone.length ? `; this one rules out ${gone.map((m) => MESSAGES[m]).join(', ')}` : ''}.`),
    );
    tableOut.querySelector('.verdict')?.setAttribute('data-verdict', t.perfect ? 'perfect' : 'leaky');
  }

  schemeSel.addEventListener('change', renderTable);
  cSel.addEventListener('change', renderTable);

  // ── key reuse ──
  const m1Sel = select('sh-m1', messageOptions(), '1');
  const m2Sel = select('sh-m2', messageOptions(), '0');
  const reuseOut = h('div', { id: 'sh-reuse-out', 'aria-live': 'polite' });
  let reuseShown = false;
  function retireReuse(): void {
    if (!reuseShown) return;
    reuseShown = false;
    reuseOut.replaceChildren(evidenceRetired('The messages changed, so the reuse result above no longer matches them. Press “Encrypt both with one key” again.'));
  }
  m1Sel.addEventListener('change', retireReuse);
  m2Sel.addEventListener('change', retireReuse);
  const reuseBtn = h('button', { class: 'btn btn-primary', type: 'button', id: 'sh-reuse-run' }, 'Encrypt both with one key');
  reuseBtn.addEventListener('click', () => {
    const m1 = Number(m1Sel.value);
    const m2 = Number(m2Sel.value);
    const k = Math.floor(DEFAULT_RNG() * SIZE);
    const c1 = m1 ^ k;
    const c2 = m2 ^ k;
    const r = reusePosterior(c1, c2);
    reuseShown = true;
    reuseOut.replaceChildren(
      h(
        'dl',
        { class: 'readout' },
        h('dt', {}, 'Key k (secret, fresh random)'), h('dd', {}, h('code', { 'data-field': 'k' }, bin3(k))),
        h('dt', {}, 'c1 = m1 ⊕ k'), h('dd', {}, h('code', { 'data-field': 'c1' }, bin3(c1))),
        h('dt', {}, 'c2 = m2 ⊕ k'), h('dd', {}, h('code', { 'data-field': 'c2' }, bin3(c2))),
        h('dt', {}, 'Eve computes c1 ⊕ c2'), h('dd', {}, h('code', { 'data-field': 'xor' }, bin3(r.xor)), ' = m1 ⊕ m2, whatever the key was'),
      ),
      h(
        'div',
        { class: 'table-wrap', role: 'region', 'aria-label': 'Eve’s belief about the first message after key reuse', tabindex: '0' },
        h(
          'table',
          { class: 'compare-table', id: 'sh-reuse-table' },
          h('caption', { class: 'sr-caption' }, 'Eve’s belief about m1 before and after seeing both ciphertexts'),
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'm1'), h('th', { scope: 'col' }, 'Before'), h('th', { scope: 'col' }, 'After both ciphertexts'))),
          h('tbody', {}, ...MESSAGES.map((name, m) => h('tr', { 'data-m': String(m) }, h('th', { scope: 'row' }, `${bin3(m)} ${name}`), h('td', { class: 'num' }, pct(toNumber(secrecyTable('uniform').prior[m]))), h('td', { class: 'num' }, pct(toNumber(r.posterior[m])))))),
        ),
      ),
      verdict('alarm', `KEY REUSED — Eve learned m1 ⊕ m2 = ${bin3(r.xor)} without the key, and her belief about m1 moved.`),
    );
    reuseOut.querySelector('.verdict')?.setAttribute('data-verdict', 'reuse');
  });

  root.replaceChildren(
    panelIntro(
      'Shannon: perfect secrecy from a shared key',
      'Claude Shannon (1949) asked what it would mean for a ciphertext to tell an eavesdropper nothing at all. His answer: after seeing the ciphertext, her belief about each possible message must be exactly what it was before. He proved the one-time pad achieves this, and that nothing cheaper can: the key must be at least as long as the message, uniform, and never reused.',
      'In entropy terms: perfect secrecy together with correct decryption forces H(K) ≥ H(M) — the key must carry at least as much uncertainty as the message — and there must be at least as many keys as possible messages. The pad meets both bounds exactly when its key is uniform and as long as the message.',
      'Here every message is 3 bits, so the whole table fits on screen and every probability is an exact fraction, computed by listing every key.',
    ),
    h(
      'div',
      { class: 'controls' },
      control('sh-scheme', 'Key', selectWrap(schemeSel), 'Each key is used once. Change it to break the conditions Shannon proved necessary.'),
      control('sh-c', 'Ciphertext Eve sees', selectWrap(cSel)),
    ),
    tableOut,
    h('h3', {}, 'Break it: use the key twice'),
    h('p', {}, 'The pad is secret only if each key encrypts one message. Pick two messages and encrypt both with the same fresh random key.'),
    h('div', { class: 'controls' }, control('sh-m1', 'Message m1', selectWrap(m1Sel)), control('sh-m2', 'Message m2', selectWrap(m2Sel))),
    h('div', { class: 'action-row' }, reuseBtn),
    reuseOut,
    note('caveat', 'Perfect secrecy says nothing about integrity: an attacker who flips a ciphertext bit flips the same message bit, and the pad cannot notice.'),
    h(
      'p',
      { class: 'help', id: 'sh-more' },
      'Elsewhere: ',
      h('a', { href: 'https://shannonpad.app/model/' }, 'ShannonPad’s model'),
      ' runs the pad byte by byte, and the Cipher Museum’s ',
      h('a', { href: 'https://ciphermuseum.com/ciphers/venona.html' }, 'Venona exhibit'),
      ' tells how reused Soviet pad pages were read — this exhibit’s key-reuse break, in history.',
    ),
  );
  renderTable();
}
