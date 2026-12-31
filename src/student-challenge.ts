import { mountStudentWorkspace, type StudentExercise } from 'crypto-lab-hidden-bit/experiments';
import 'crypto-lab-hidden-bit/experiments/style.css';
import { createEveGame, EPS } from './challenge/eve-game';
import { CODES, leakageProfile, type CodeId } from './wiretap/codes';
import type { Bit } from './wiretap/gf2';
import { withReading } from './reading';

const pct = (x: number): string => `${(x * 100).toFixed(2)}%`;

/** Fill every erased bit with 0 and read the syndrome: the result is always one of the secrets consistent with Eve's view. */
export const FILL_AND_READ = `async function recover(oracle) {
  const v = await oracle.observe();
  const x = v.view.map((b) => (b === null ? 0 : b));
  return v.H.map((row) => row.reduce((acc, h, j) => acc ^ (h & x[j]), 0));
}`;

export const PYTHON_FILL_AND_READ = `def recover(oracle) -> list:
    v = oracle.observe()
    # Any word that matches what Eve saw has a syndrome that is a possible secret,
    # and every possible secret is equally likely. So fill each erased bit
    # (None) with 0 and compute s = H x, one row of H at a time.
    x = [0 if b is None else b for b in v["view"]]
    return [sum(h & xi for h, xi in zip(row, x)) % 2 for row in v["H"]]
`;

export const PYTHON_BLIND_GUESS = `def recover(oracle) -> list:
    v = oracle.observe()
    # Ignore the view entirely: always answer all zeros.
    return [0] * v["k"]
`;

const BLIND_GUESS = `async function recover(oracle) {
  const v = await oracle.observe();
  return new Array(v.k).fill(0);
}`;

const starter = `async function recover(oracle) {
  const v = await oracle.observe();
  void v;
  return [];
}`;

export const PYTHON_STARTER = `def recover(oracle) -> list:
    v = oracle.observe()
    # v["H"]: the public k x n matrix (a list of rows of 0s and 1s).
    # v["view"]: the n bits Eve received; None where her channel erased one.
    # v["k"], v["n"]: the secret length and the word length.
    # The secret is s = H x, computed mod 2, for the word x Alice sent.
    # TODO: return your guess at s, a list of k bits.
    return [0] * v["k"]
`;

const apiHint = 'async function recover(oracle) returns k bits. await oracle.observe() takes no argument and returns { code, n, k, H, view }.';
const pythonApiHint = 'def recover(oracle) -> list: return the k secret bits, each 0 or 1. Call oracle.observe() once, with no argument. It returns {"code": ..., "n": 8, "k": k, "H": [[...]], "view": [0, 1, None, ...]}.';

/** Lines of the shared quick reference that describe other games' oracles. */
const QUICK_REFERENCE: readonly [string, string][] = [
  ['Follow the starter', 'Your function is <code>def recover(oracle) -&gt; list</code>. It returns the secret as a list of <code>k</code> integers, each <code>0</code> or <code>1</code>.'],
  ['Synchronous functions', 'Call the oracle without <code>await</code>: <code>v = oracle.observe()</code>. A program that starts with <code>async def</code> must write <code>await oracle.observe()</code>.'],
  ['Return shapes', 'Arithmetic mod 2: <code>a ^ b</code> is XOR, <code>a &amp; b</code> is AND, and <code>sum(...) % 2</code> is a parity. An erased bit arrives as <code>None</code>.'],
  ['Bytes:', ''],
  ['Helpers:', ''],
  ['Compare bytes', ''],
];

function adaptQuickReference(panel: HTMLElement): void {
  const helpers = panel.querySelector<HTMLElement>('#student-python-helpers-help');
  if (helpers) {
    helpers.textContent = 'This game deals in bits, not bytes: H and view are lists of 0s and 1s (None for an erased bit), and your answer is a list of k integers. The byte helpers the shared workspace offers are not needed here.';
    helpers.dataset.labReference = 'wiretap-channel';
  }
  for (const item of panel.querySelectorAll<HTMLLIElement>('#student-python-reference li')) {
    const text = item.textContent ?? '';
    const match = QUICK_REFERENCE.find(([start]) => text.startsWith(start));
    if (!match) continue;
    if (match[1]) {
      item.innerHTML = match[1];
      item.dataset.labReference = 'wiretap-channel';
    } else item.remove();
  }
}

const EXPLAIN: Readonly<Record<CodeId, string>> = {
  plain: 'With no coding, each bit Eve sees is a bit of the secret and each erased bit is a coin flip for her. Filling it with 0 is right half the time, so the success probability is the product over the 8 positions of (0.7 + 0.3/2) = 0.85, that is 0.85^8.',
  parity: 'The parity code hides its one bit unless Eve sees all 8 positions (probability 0.7^8). When any bit is erased, every parity is equally likely and her answer is right half the time: 1/2 + 1/2 × 0.7^8.',
  rm13: 'Reed–Muller hides the secret completely whenever Eve sees 3 positions or fewer, and partially for most 4- and 5-position patterns. The exact value sums 2^-(4 - leakage) over all 256 erasure patterns, the number exhibit 03 prints.',
};

function exercise(id: CodeId): StudentExercise<Bit[]> {
  const code = CODES[id];
  const p = leakageProfile(code, EPS).pRecover;
  return {
    id: `recover-${id}`,
    label: code.name,
    description: `Eve receives the 8 sent bits through an erasure channel that loses each one with probability ${EPS}. Return the ${code.k}-bit secret.`,
    inputHint: `oracle.observe() returns {"code": "${id}", "n": 8, "k": ${code.k}, "H": [...], "view": [...]}. H is public; view has None where a bit was erased.`,
    apiHint,
    metric: {
      kind: 'recovery',
      explanation: `Success rate = games in which every returned bit equals the secret ÷ games. Each game draws a new uniform secret, a new random word with that syndrome and a new erasure pattern. The 95% interval is the Wilson interval. No program can beat ${pct(p)} on this code at erasure ${EPS}; a blind guess gets ${pct(2 ** -code.k)}.`,
    },
    card: withReading('challenge', {
      construction: code.name,
      game: `Alice sends a random 8-bit word x whose syndrome H x is the secret. You are Eve: you see x through an erasure channel (each bit lost with probability ${EPS}) and know H. Return the secret.`,
      budget: 'One call of oracle.observe in each game. Your program never sees the secret or the erased bits.',
      predict: `What success rate can the best possible Eve reach here? Work it out before you run: it is the average over erasure patterns of 2^-(k − leaked bits).`,
    }),
    starter,
    python: { starter: PYTHON_STARTER, apiHint: pythonApiHint },
    worked: {
      source: FILL_AND_READ,
      pythonSource: PYTHON_FILL_AND_READ,
      title: 'Fill the erased bits with 0 and read the syndrome',
      prediction: `Success probability ${pct(p)}, the best any program can reach on this code.`,
      explanation: `${EXPLAIN[id]} Filling the gaps with anything gives one of the secrets still consistent with Eve's view, and all of those are equally likely, so no cleverer decoder does better.`,
      extension: {
        source: BLIND_GUESS,
        pythonSource: PYTHON_BLIND_GUESS,
        title: 'Control: ignore the view and answer all zeros',
        prediction: `Success probability ${pct(2 ** -code.k)}: a fixed guess at a uniform ${code.k}-bit secret.`,
        explanation: 'The gap between this control and the worked program is what Eve’s view is worth on this code.',
      },
    },
    createGame: () => createEveGame(id),
  };
}

export const eveExercises: readonly StudentExercise<Bit[]>[] = (['plain', 'parity', 'rm13'] as const).map(exercise);

export function mountEveChallenge(panel: HTMLElement): void {
  mountStudentWorkspace(panel, {
    exercises: eveExercises,
    kind: 'Recover',
    level: 'Intermediate',
    goal: 'Play Eve on a wiretap channel: write a Python program that recovers the secret from the bits your noisy line let through.',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    intro: 'You are the eavesdropper. Alice codes a secret into 8 bits with a public matrix H and sends them; your line loses some of them. Recover the secret. Three codes show how much a good wiretap code takes away from you, at the same noisy line.',
    rules: `In each game the page draws a new uniform secret s, a new random 8-bit word x with H x = s (mod 2), and erases each bit of x independently with probability ${EPS}. Your program may call oracle.observe() once and must return the k bits of s, each 0 or 1. A second call, a wrong return value, an error or a timeout stops the whole batch.`,
    runtimeHint: 'Each game runs your program again from the start, with a new secret, word and erasure pattern. Python runs in a separate worker. A game that takes longer than 4 seconds stops the worker; the next Run starts a new one.',
    traceHint: 'The record shows Eve’s view in each game (? for an erased bit). It never shows the secret before your answer is checked.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Before running, compute by hand the best success rate for the uncoded and parity versions at erasure 0.3.',
        'Run the starter, the worked program and the all-zeros control on each code. Do the 95% intervals contain your predictions?',
        'Explain why filling the erased bits with 0 is as good as any decoder, using exhibit 03’s count of consistent secrets.',
        'Exhibit 06 makes Eve’s line cleaner than Alice assumed. Say what happens to your success rate, and why Alice cannot tell.',
      ],
      handIn: 'Hand in your Python program, your predictions, the measured success rates with their 95% intervals, and one paragraph on why a wiretap code’s secrecy depends on Eve’s channel.',
      link: { href: 'https://github.com/systemslibrarian/crypto-lab-wiretap-channel/blob/main/docs/attack-challenge.md', label: 'Instructor and student worksheet' },
    },
    defaultTrials: 200,
    maxTrials: 1000,
    pythonKit: { href: 'wiretap-channel-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'wiretap-channel-eve-experiment.json',
    onMount: adaptQuickReference,
  });
}
