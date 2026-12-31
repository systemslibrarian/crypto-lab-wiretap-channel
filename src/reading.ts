import {
  readingEntries,
  withReadingNotes,
  type ReadingData,
  type ReadingPaper,
  type StudentExerciseCard,
} from 'crypto-lab-hidden-bit/experiments';
import readingList from './reading.json';

/** One record of src/reading.json, the page's Further reading list. That list is written into
 * index.html and README.md by scripts/reading-sync.mjs (npm run reading:write). */
export interface ReadingRecord {
  readonly label: string;
  readonly citation: string;
  readonly doi: string | null;
  readonly catalogId: string | null;
  readonly checkedUtc: string;
  readonly officialSource?: string;
  readonly linkLabel?: string;
  readonly noDoiReason?: string;
  readonly note: string;
}

export const READING_LIST: readonly ReadingRecord[] = readingList;

/** The Scope & sources panel and the Challenge card also point at papers from inside their own
 * panels. They name each paper by its DOI (or official source) in the Further reading list, with
 * the short name the card's links show. */

const SHANNON = '10.1002/j.1538-7305.1949.tb00928.x';
const WYNER = '10.1002/j.1538-7305.1975.tb02040.x';
const CSISZAR_KORNER = '10.1109/tit.1978.1055892';
const WIRETAP_II = '10.1007/3-540-39757-4_5';
const MAURER = '10.1109/18.256484';
const CASCADE = '10.1007/3-540-48285-7_35';
const BBCM = '10.1109/18.476316';
const BB84 = '10.1016/j.tcs.2014.05.025';
const SHOR_PRESKILL = '10.1103/PhysRevLett.85.441';
const SHORT_NAMES: Readonly<Record<string, string>> = {
  [SHANNON]: 'Shannon (Bell System Technical Journal 1949)',
  [WYNER]: 'Wyner (Bell System Technical Journal 1975)',
  [CSISZAR_KORNER]: 'Csiszár and Körner (IEEE Trans. IT 1978)',
  [WIRETAP_II]: 'Ozarow and Wyner (EUROCRYPT 1984)',
  [MAURER]: 'Maurer (IEEE Trans. IT 1993)',
  [CASCADE]: 'Brassard and Salvail (EUROCRYPT 1993)',
  [BBCM]: 'Bennett, Brassard, Crépeau and Maurer (IEEE Trans. IT 1995)',
  [BB84]: 'Bennett and Brassard (BB84, reprinted 2014)',
  [SHOR_PRESKILL]: 'Shor and Preskill (Physical Review Letters 2000)',
};

const keyOf = (record: ReadingRecord): string => record.doi ?? record.officialSource ?? '';

function paperFromList(key: string): ReadingPaper {
  const record = READING_LIST.find((entry) => keyOf(entry) === key);
  const short = SHORT_NAMES[key];
  if (!record || !short) throw new Error(`An exhibit cites ${key}, which is not in src/reading.json.`);
  return {
    ...(record.doi ? { doi: record.doi } : { url: record.officialSource }),
    cite: record.citation.replace(/\.$/, ''),
    short,
    library: record.catalogId ?? key,
    checkedUtc: record.checkedUtc,
  };
}

/** Exhibit id (an element id on the page) to the Further reading entries its panel cites, with the
 * panel's own sentence. The same sentences, each after its exhibit label, make up those entries'
 * notes in src/reading.json. */
export const EXHIBIT_NOTES = {
  'panel-shannon': [
    { paper: SHANNON, why: 'Defines perfect secrecy as a posterior equal to the prior for every cryptogram, and proves that it needs at least as many keys as messages. The exhibit’s eight-message table is a small instance: a uniform 3-bit key passes, and a shorter or biased key fails.' },
  ],
  'panel-wyner': [
    { paper: WYNER, why: 'Introduces the wire-tap channel: Eve sees Bob’s channel output through a second noisy channel, and the code books are public. Theorem 3 gives a secrecy capacity Cs greater than zero in nearly every case. The paper’s opening example, a clean line to Bob and a binary symmetric line to Eve with flip probability p0, has Cs = h(p0): the exhibit’s flip curve with Bob’s noise set to 0.' },
    { paper: CSISZAR_KORNER, why: 'Generalizes Wyner to two channels with a common input, giving the secrecy capacity of a broadcast channel. For the binary erasure and flip channels the exhibit plots, with Eve’s channel the noisier one, that capacity is the difference of the two channel capacities; when Eve’s channel is the better one it is zero.' },
  ],
  'panel-coset': [
    { paper: WIRETAP_II, why: 'Eve chooses which μ of the N sent bits she reads, and the encoder sends a random member of the coset of a group code that carries the data. Section 4 works the example this exhibit uses: 4 data bits in 8 with the self-dual length-8 Hamming code, whose code and dual both have minimum weight 4, so by Lemma 4.1 any 3 positions tell Eve nothing.' },
  ],
  'panel-maurer': [
    { paper: MAURER, why: 'Shows that two parties can agree on a secret key by public discussion even when the enemy’s channel from a common binary source is better than both of theirs. The exhibit runs the repetition-code protocol on such a source and computes, exactly, when Bob’s error rate falls below Eve’s.' },
  ],
  'panel-amplify': [
    { paper: CASCADE, why: 'Section 7.1 describes Cascade: Alice sends the parity of each block, Bob finds one error in each block that disagrees by binary search, and from the second pass on the positions are shuffled at random and the blocks doubled, so that each correction exposes an error in an earlier pass. Every parity sent is public, so the exhibit subtracts each one from what remains secret.' },
    { paper: BBCM, why: 'Privacy amplification by universal hashing: a hash chosen at random and announced in public turns a string Eve knows partly into a shorter one she knows almost nothing about. The theorem is stated in collision entropy, which is never smaller than the min-entropy the exhibit charges, so the exhibit’s key length is the more cautious one.' },
  ],
  'panel-limits': [
    { paper: BB84, why: 'Quantum key distribution with polarized photons: an eavesdropper who measures disturbs the transmission and can be detected. The exhibit simulates only the intercept-resend attack, which disturbs a quarter of the sifted bits Eve touches.' },
    { paper: SHOR_PRESKILL, why: 'Proves BB84 secure using Calderbank–Shor–Steane codes, without quantum computation by the users. In the asymptotic limit the proof gives key at rate 1 − 2h(e), positive when the bit and phase error rates are both below about 11%, where that rate reaches zero; the exhibit aborts at or above that point.' },
  ],
  challenge: [
    { paper: WIRETAP_II, why: 'Section 4 shows that, given the data and the positions Eve reads, the bits she does not read are the solutions of a linear system, all equally likely. Counting them gives Eve’s remaining uncertainty; the Challenge’s predicted success rates use the same count, written as |E| − rank(G_E) bits learned.' },
    { paper: WYNER, why: 'The wire-tap model the game plays: the coding matrix is public, the encoder adds randomness, and Eve’s only handicap is the noise on her line.' },
  ],
} as const;

/** The exhibit names that head each note in the Further reading list. */
export const EXHIBIT_LABELS: Readonly<Record<keyof typeof EXHIBIT_NOTES, string>> = {
  'panel-shannon': 'Shannon: perfect secrecy',
  'panel-wyner': 'Wyner: the noisier channel',
  'panel-coset': 'Coset codes',
  'panel-maurer': 'Maurer: a key from shared noise',
  'panel-amplify': 'Reconcile and amplify',
  'panel-limits': 'What each guarantee rests on',
  challenge: 'Challenge',
};

const EXHIBIT_READING: ReadingData = {
  papers: Object.fromEntries(Object.keys(SHORT_NAMES).map((key) => [key, paperFromList(key)])),
  exhibits: EXHIBIT_NOTES,
  labels: EXHIBIT_LABELS,
};

export function withReading(id: keyof typeof EXHIBIT_NOTES, card: StudentExerciseCard): StudentExerciseCard {
  return withReadingNotes(EXHIBIT_READING, id, card);
}

/** The papers the exhibits cite, each with its exhibit notes. */
export function readingSources() {
  return readingEntries(EXHIBIT_READING);
}
