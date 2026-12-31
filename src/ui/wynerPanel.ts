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

/** Where a point sits against the diagonal Eve's noise = Bob's noise. */
export function sideOfDiagonal(bob: number, eve: number): 'above' | 'on' | 'below' {
  return eve > bob ? 'above' : eve === bob ? 'on' : 'below';
}

/**
 * The whole landscape: secrecy capacity over every pair (Bob's noise, Eve's noise),
 * Bob across, Eve up. Every shaded cell is capacities() at the cell's centre; the
 * zero region is hatched as well as unshaded, so it does not rest on colour alone.
 */
function secrecyMap(kind: ChannelKind, bob: number, eve: number): SVGElement {
  const W = 320;
  const pad = 44;
  const top = 12;
  const size = W - pad - top;
  const H = size + top + pad;
  const max = kind === 'flip' ? 0.5 : 1;
  const n = 40;
  const X = (x: number): number => pad + (size * x) / max;
  const Y = (y: number): number => top + size - (size * y) / max;
  const side = sideOfDiagonal(bob, eve);
  const cs = capacities(kind, bob, eve).secrecy;
  const svg = s('svg', {
    viewBox: `0 0 ${W} ${H}`,
    class: 'chart',
    role: 'img',
    id: 'wy-map',
    'aria-label': `Map of secrecy capacity for ${kind === 'flip' ? 'flip' : 'erasure'} channels, Bob's noise across and Eve's noise up. It is zero on and below the diagonal, where Eve hears at least as well as Bob, and grows with the gap above it. Your point, Bob ${bob} and Eve ${eve}, is ${side} the diagonal, at ${fmt3(cs)} bits per channel use.`,
  });
  const defs = s('defs', {});
  const pattern = s('pattern', { id: 'wy-hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' });
  pattern.append(s('line', { x1: 0, y1: 0, x2: 0, y2: 6, class: 'hatch' }));
  defs.append(pattern);
  svg.append(defs);
  const cell = size / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const v = capacities(kind, (max * (i + 0.5)) / n, (max * (j + 0.5)) / n).secrecy;
      if (v <= 0) continue;
      svg.append(s('rect', { x: (pad + i * cell).toFixed(2), y: (top + size - (j + 1) * cell).toFixed(2), width: (cell + 0.6).toFixed(2), height: (cell + 0.6).toFixed(2), class: 'map-cell', 'shape-rendering': 'crispEdges', 'fill-opacity': (0.12 + 0.88 * v).toFixed(3) }));
    }
  }
  svg.append(
    s('polygon', { points: `${X(0)},${Y(0)} ${X(max)},${Y(0)} ${X(max)},${Y(max)}`, fill: 'url(#wy-hatch)', class: 'map-zero' }),
    s('line', { x1: X(0), y1: Y(0), x2: X(max), y2: Y(max), class: 'guide' }),
    s('rect', { x: pad, y: top, width: size, height: size, class: 'map-frame', fill: 'none' }),
    s('circle', { cx: X(bob), cy: Y(eve), r: 7, class: 'map-marker' }),
  );
  const label = (x: number, y: number, text: string, anchor = 'middle', cls = 'chart-label', rotate = false): void => {
    const t = s('text', { x, y, 'text-anchor': anchor, class: cls, ...(rotate ? { transform: `rotate(-90 ${x} ${y})` } : {}) });
    t.textContent = text;
    svg.append(t);
  };
  label(X(max * 0.72), Y(max * 0.2), 'Cs = 0', 'middle', 'chart-label map-region');
  label(X(max * 0.26), Y(max * 0.84), 'Cs > 0', 'middle', 'chart-label map-region');
  label(X(0), H - 26, '0');
  label(X(max), H - 26, String(max));
  label(pad + size / 2, H - 8, "Bob's noise");
  label(pad - 6, Y(0) + 4, '0', 'end');
  label(pad - 6, Y(max) + 8, String(max), 'end');
  label(14, top + size / 2, "Eve's noise", 'middle', 'chart-label', true);
  return svg;
}

export function renderWynerPanel(root: HTMLElement): void {
  const kindSel = select('wy-kind', [['erasure', 'Erasure channels (bits lost)'], ['flip', 'Flip channels (bits inverted)']], 'erasure');
  const bobIn = numberInput('wy-bob', '0.1');
  const eveIn = numberInput('wy-eve', '0.45');
  const out = h('div', { id: 'wy-out', 'aria-live': 'polite' });
  const mapOut = h('div', { id: 'wy-map-out' });
  const slider = (id: string, name: string, value: string): HTMLInputElement => h('input', { id, type: 'range', class: 'range', min: '0', max: '1', step: '0.01', value, 'aria-label': name }) as HTMLInputElement;
  const bobRange = slider('wy-bob-range', "Bob's noise, slider", '0.1');
  const eveRange = slider('wy-eve-range', "Eve's noise, slider", '0.45');
  function syncRanges(): void {
    const max = kindSel.value === 'flip' ? '0.5' : '1';
    for (const [r, t] of [[bobRange, bobIn], [eveRange, eveIn]] as const) {
      r.max = max;
      const v = Number(t.value);
      if (Number.isFinite(v)) r.value = String(v);
    }
  }
  for (const [r, t] of [[bobRange, bobIn], [eveRange, eveIn]] as const) {
    r.addEventListener('input', () => {
      t.value = Number(r.value).toFixed(2);
      render();
    });
  }

  function render(): void {
    const kind = kindSel.value as ChannelKind;
    const max = kind === 'flip' ? 0.5 : 1;
    const bob = readNumber(bobIn, 0, max);
    const eve = readNumber(eveIn, 0, max);
    if (bob === null || eve === null) {
      mapOut.replaceChildren();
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
        ? verdict('pass', `SECRECY CAPACITY ${fmt3(c.secrecy)} — in this ideal binary model, codes of growing length can send secret bits at any rate below this, reliable for Bob and with Eve’s information per bit going to zero. That is a limit, not a property of any one short code.`)
        : verdict('alarm', 'ZERO SECRECY CAPACITY — Eve’s channel is at least as good as Bob’s, so no one-way wiretap code sends a secret at a positive rate here. Talking back and forth in public can still help: that is exhibit 04.'),
    );
    out.querySelector('.verdict')?.setAttribute('data-verdict', c.secrecy > 0 ? 'positive' : 'zero');
    const side = sideOfDiagonal(bob, eve);
    mapOut.replaceChildren(
      h('h3', {}, 'The whole landscape'),
      h('p', {}, 'The chart above fixes Bob’s noise. This map varies both: Bob’s noise across, Eve’s noise up. Darker shading means more secret bits per channel use, from 0 to 1. The hatched triangle on and below the diagonal is where Eve hears at least as well as Bob.'),
      secrecyMap(kind, bob, eve),
      h('p', { id: 'wy-map-text', 'data-side': side }, side === 'above' ? `Your point is above the diagonal: Eve’s line is noisier than Bob’s, and the gap is worth ${fmt3(c.secrecy)} bits per channel use.` : side === 'on' ? 'Your point is on the diagonal: the two lines are equally noisy, and the secrecy capacity is exactly zero.' : 'Your point is below the diagonal: Eve’s line is cleaner than Bob’s, and the secrecy capacity is zero.'),
    );
  }
  for (const el of [kindSel, bobIn, eveIn]) el.addEventListener('input', () => {
    syncRanges();
    render();
  });
  kindSel.addEventListener('change', () => {
    if (kindSel.value === 'flip') {
      bobIn.value = '0.05';
      eveIn.value = '0.2';
    } else {
      bobIn.value = '0.1';
      eveIn.value = '0.45';
    }
    syncRanges();
    render();
  });

  root.replaceChildren(
    panelIntro(
      'Wyner: secrecy from a noisier channel',
      'Aaron Wyner (1975) found a second source of secrecy: no shared key at all, only the fact that the eavesdropper hears worse than the receiver. If Eve’s channel loses more than Bob’s, Alice can code her message so Bob decodes it and Eve is left almost completely uncertain.',
      'The best rate is the secrecy capacity. For two binary erasure channels it is max(0, εE − εB); for two binary flip channels it is max(0, h₂(pE) − h₂(pB)), where h₂ is the binary entropy. These two formulas belong to these ideal binary models (Csiszár and Körner, 1978, give the general case); they are not a formula for every channel.',
    ),
    h('div', { class: 'controls' }, control('wy-kind', 'Channel type', selectWrap(kindSel)), control('wy-bob', "Bob's noise", h('div', { class: 'range-pair' }, bobIn, bobRange), 'Probability that one bit is lost (or flipped) on the way to Bob.'), control('wy-eve', "Eve's noise", h('div', { class: 'range-pair' }, eveIn, eveRange), 'Probability that one bit is lost (or flipped) on the way to Eve.')),
    out,
    mapOut,
    note('caveat', 'These capacities are limits for codes whose length grows without bound. They do not certify any single finite transmission, and they hold only if Eve’s channel really is as noisy as assumed. The next exhibit uses an 8-bit code you can inspect exactly.'),
  );
  for (const [input, wrap] of [[bobIn, 'wy-bob'], [eveIn, 'wy-eve']] as const) {
    input.setAttribute('aria-describedby', `${wrap}-help`);
    input.parentElement?.removeAttribute('aria-describedby');
  }
  syncRanges();
  render();
}
