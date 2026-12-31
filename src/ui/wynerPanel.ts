import { capacities, type ChannelKind } from '../wiretap/capacity';
import { control, h, note, numberInput, panelIntro, readNumber, select, selectWrap, verdict } from './dom';

const SVG = 'http://www.w3.org/2000/svg';
const s = (tag: string, attrs: Record<string, string | number>): SVGElement => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

const fmt3 = (x: number): string => x.toFixed(3);

/** Secrecy capacity against Eve's noise, Bob's noise fixed. A line plus the current point. */
function chart(kind: ChannelKind, bob: number, eve: number): SVGElement {
  const W = 320;
  const H = 180;
  const pad = 34;
  const xmax = kind === 'flip' ? 0.5 : 1;
  const X = (x: number): number => pad + ((W - pad - 10) * x) / xmax;
  const Y = (y: number): number => H - pad - (H - pad - 10) * y;
  const pts: string[] = [];
  for (let i = 0; i <= 100; i++) {
    const x = (xmax * i) / 100;
    pts.push(`${X(x).toFixed(1)},${Y(capacities(kind, bob, x).secrecy).toFixed(1)}`);
  }
  const cs = capacities(kind, bob, eve).secrecy;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `Secrecy capacity against Eve's noise, with Bob's noise fixed at ${bob}. It is zero until Eve's noise passes Bob's, then rises. At Eve's noise ${eve} it is ${fmt3(cs)} bits per channel use.`, id: 'wy-chart' });
  svg.append(
    s('line', { x1: pad, y1: Y(0), x2: W - 10, y2: Y(0), class: 'axis' }),
    s('line', { x1: pad, y1: Y(0), x2: pad, y2: Y(1), class: 'axis' }),
    s('line', { x1: X(bob), y1: Y(0), x2: X(bob), y2: Y(1), class: 'guide' }),
    s('polyline', { points: pts.join(' '), class: 'curve', fill: 'none' }),
    s('circle', { cx: X(eve), cy: Y(cs), r: 5, class: 'marker' }),
  );
  const label = (x: number, y: number, text: string, anchor = 'middle'): void => {
    const t = s('text', { x, y, 'text-anchor': anchor, class: 'chart-label' });
    t.textContent = text;
    svg.append(t);
  };
  label(X(0), H - 14, '0');
  label(X(xmax), H - 14, String(xmax));
  label((pad + W) / 2, H - 2, kind === 'flip' ? "Eve's flip probability" : "Eve's erasure probability");
  label(pad - 6, Y(0) + 4, '0', 'end');
  label(pad - 6, Y(1) + 4, '1', 'end');
  label(X(bob) + 4, Y(1) + 10, "Bob's noise", 'start');
  return svg;
}

export function renderWynerPanel(root: HTMLElement): void {
  const kindSel = select('wy-kind', [['erasure', 'Erasure channels (bits lost)'], ['flip', 'Flip channels (bits inverted)']], 'erasure');
  const bobIn = numberInput('wy-bob', '0.1');
  const eveIn = numberInput('wy-eve', '0.45');
  const out = h('div', { id: 'wy-out', 'aria-live': 'polite' });

  function render(): void {
    const kind = kindSel.value as ChannelKind;
    const max = kind === 'flip' ? 0.5 : 1;
    const bob = readNumber(bobIn, 0, max);
    const eve = readNumber(eveIn, 0, max);
    if (bob === null || eve === null) {
      out.replaceChildren(verdict('fail', `REFUSED — each noise level must be a number from 0 to ${max} for ${kind === 'flip' ? 'flip' : 'erasure'} channels.`));
      out.querySelector('.verdict')?.setAttribute('data-verdict', 'refused');
      return;
    }
    const c = capacities(kind, bob, eve);
    out.replaceChildren(
      h(
        'dl',
        { class: 'readout' },
        h('dt', {}, "Bob's capacity"), h('dd', {}, h('code', { 'data-field': 'cb' }, fmt3(c.bob)), ' bits per channel use'),
        h('dt', {}, "Eve's capacity"), h('dd', {}, h('code', { 'data-field': 'ce' }, fmt3(c.eve)), ' bits per channel use'),
        h('dt', {}, 'Secrecy capacity'), h('dd', {}, h('code', { 'data-field': 'cs' }, fmt3(c.secrecy)), kind === 'erasure' ? ' = Eve’s erasure − Bob’s erasure, when positive' : ' = h(Eve’s flip) − h(Bob’s flip), when positive'),
      ),
      chart(kind, bob, eve),
      c.secrecy > 0
        ? verdict('pass', `SECRECY POSSIBLE — below ${fmt3(c.secrecy)} secret bits per channel use, long codes can be reliable for Bob and nearly useless to Eve.`)
        : verdict('alarm', 'NO SECRECY CAPACITY — Eve’s channel is at least as good as Bob’s, so no code sends a secret this way.'),
    );
    out.querySelector('.verdict')?.setAttribute('data-verdict', c.secrecy > 0 ? 'positive' : 'zero');
  }
  for (const el of [kindSel, bobIn, eveIn]) el.addEventListener('input', render);
  kindSel.addEventListener('change', () => {
    if (kindSel.value === 'flip') {
      bobIn.value = '0.05';
      eveIn.value = '0.2';
    } else {
      bobIn.value = '0.1';
      eveIn.value = '0.45';
    }
    render();
  });

  root.replaceChildren(
    panelIntro(
      'Wyner: secrecy from a noisier channel',
      'Aaron Wyner (1975) found a second source of secrecy: no shared key at all, only the fact that the eavesdropper hears worse than the receiver. If Eve’s channel loses more than Bob’s, Alice can code her message so Bob decodes it and Eve is left almost completely uncertain.',
      'The best rate is the secrecy capacity. For erasure channels it is the difference of the erasure probabilities; for flip channels it is a difference of binary entropies (Csiszár and Körner, 1978, for the general case).',
    ),
    h('div', { class: 'controls' }, control('wy-kind', 'Channel type', selectWrap(kindSel)), control('wy-bob', "Bob's noise", bobIn, 'Probability that one bit is lost (or flipped) on the way to Bob.'), control('wy-eve', "Eve's noise", eveIn, 'Probability that one bit is lost (or flipped) on the way to Eve.')),
    out,
    note('caveat', 'These capacities are limits for codes whose length grows without bound. They do not certify any single finite transmission, and they hold only if Eve’s channel really is as noisy as assumed. The next exhibit uses an 8-bit code you can inspect exactly.'),
  );
  render();
}
