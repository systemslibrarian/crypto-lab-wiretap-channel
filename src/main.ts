import './style.css';
import { renderShannonPanel } from './ui/shannonPanel';
import { renderWynerPanel } from './ui/wynerPanel';
import { renderCosetPanel } from './ui/cosetPanel';
import { renderMaurerPanel } from './ui/maurerPanel';
import { renderAmplifyPanel } from './ui/amplifyPanel';
import { renderLimitsPanel } from './ui/limitsPanel';

type PanelKey = 'shannon' | 'wyner' | 'coset' | 'maurer' | 'amplify' | 'limits' | 'challenge';

const renderers: Record<PanelKey, (root: HTMLElement) => void> = {
  shannon: renderShannonPanel,
  wyner: renderWynerPanel,
  coset: renderCosetPanel,
  maurer: renderMaurerPanel,
  amplify: renderAmplifyPanel,
  limits: renderLimitsPanel,
  challenge: (root) => {
    void import('./student-challenge').then(({ mountEveChallenge }) => mountEveChallenge(root));
  },
};
const rendered = new Set<PanelKey>();

function panelEl(key: PanelKey): HTMLElement {
  return document.getElementById(key === 'challenge' ? 'challenge' : `panel-${key}`) as HTMLElement;
}

function ensureRendered(key: PanelKey): void {
  if (rendered.has(key)) return;
  renderers[key](panelEl(key));
  rendered.add(key);
}

function selectTab(key: PanelKey): void {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'));
  for (const tab of tabs) {
    const isActive = tab.dataset.panel === key;
    tab.setAttribute('aria-selected', String(isActive));
    tab.tabIndex = isActive ? 0 : -1;
    tab.classList.toggle('active', isActive);
    panelEl(tab.dataset.panel as PanelKey).hidden = !isActive;
  }
  ensureRendered(key);
}

/**
 * A pointer click on a cell of the exhibit strip brings the top of the panel it opened
 * to just under the sticky top bar. Keyboard activation (Enter or Space, a click with
 * `detail` 0) and the arrow keys do not scroll, so the focused tab stays in view.
 */
function showPanelTop(key: PanelKey): void {
  const bar = document.querySelector<HTMLElement>('.cl-topbar')?.offsetHeight ?? 0;
  const top = panelEl(key).getBoundingClientRect().top + window.scrollY - bar - 12;
  window.scrollTo({ top: Math.max(0, top) });
}

function wireTabs(): void {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('.tab-btn'));
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', (e) => {
      selectTab(tab.dataset.panel as PanelKey);
      if (e.detail > 0) showPanelTop(tab.dataset.panel as PanelKey);
    });
    // Roving-tabindex arrow-key navigation across the tablist (WAI-ARIA pattern).
    tab.addEventListener('keydown', (e) => {
      let next = -1;
      if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      if (next >= 0) {
        e.preventDefault();
        tabs[next].focus();
        selectTab(tabs[next].dataset.panel as PanelKey);
      }
    });
  });
}

wireTabs();
selectTab('shannon');

/**
 * Open an exhibit from elsewhere on the page (the hero's route cards, an exhibit's
 * “next” button) and bring a heading or control inside it into view, moving focus
 * there so keyboard and screen-reader users land where the eye does.
 */
function goto(panel: PanelKey, target?: string): void {
  selectTab(panel);
  const el = (target && document.getElementById(target)) || panelEl(panel);
  if (!el.matches('button, input, select, a, [tabindex]')) el.setAttribute('tabindex', '-1');
  const bar = document.querySelector<HTMLElement>('.cl-topbar')?.offsetHeight ?? 0;
  window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - bar - 12) });
  el.focus({ preventScroll: true });
}
for (const b of document.querySelectorAll<HTMLButtonElement>('button[data-goto]')) {
  b.addEventListener('click', () => goto(b.dataset.goto as PanelKey, b.dataset.target));
}
document.addEventListener('wiretap:goto', (e) => {
  const d = (e as CustomEvent<{ panel: PanelKey; target?: string }>).detail;
  goto(d.panel, d.target);
});

const challengeHashes = new Set(['#challenge', '#attack-challenge', '#student-adversary']);
function activateChallengeHash(): void {
  const sharedProgram = location.hash.startsWith('#share=');
  if (!sharedProgram && !challengeHashes.has(location.hash)) return;
  if (!sharedProgram && location.hash !== '#challenge') history.replaceState(null, '', '#challenge');
  selectTab('challenge');
  requestAnimationFrame(() => panelEl('challenge').scrollIntoView({ block: 'start' }));
}

document.querySelector<HTMLAnchorElement>('.challenge-callout a')?.addEventListener('click', () => selectTab('challenge'));
activateChallengeHash();
window.addEventListener('hashchange', activateChallengeHash);
