# Claims and their evidence — Wiretap Channel

Every claim the page makes, how it is produced, the test that pins it, the source, and how far it can be read.

| Claim | Execution mode | Evidence (test name) | Source | Interpretation limit |
|---|---|---|---|---|
| A uniform 3-bit key leaves every posterior equal to the prior, for all 8 ciphertexts | computed, exact fractions | unit `a uniform 3-bit key is perfectly secret…`; claims `Shannon: a uniform 3-bit key leaves every posterior equal to the prior…` | Shannon 1949 | Eight messages; the theorem is general |
| A 4-key space or a biased key is not perfectly secret | computed, exact | unit `a 4-key space (\|K\| < \|M\|) is not perfectly secret…`, `a biased key…`; claims (same Shannon test) | Shannon 1949 (|K| ≥ |M| is necessary) | — |
| Reusing a key gives Eve m1 ⊕ m2 | computed | unit `key reuse: c1 xor c2 = m1 xor m2…`; claims `Shannon: reusing a key hands Eve m1 ⊕ m2` | Shannon 1949 | Also shown: the pad gives no integrity |
| Secrecy capacity: εE − εB for erasure, h(pE) − h(pB) for flip, zero when Eve hears better; h(p0) with a clean main line | computed | unit `erasure channels…`, `flip channels…`; claims `Wyner: the secrecy capacity is the difference…` | Wyner 1975 (Theorem 3, opening example); Csiszár–Körner 1978 | Asymptotic rates, Eve's channel degraded |
| Coset coding: Eve learns exactly \|E\| − rank(G_E) bits | computed | unit `leakage = \|E\| - rank(G_E) matches a direct mutual-information count…`; claims `Coset codes: one transmission…` | Ozarow–Wyner, Section 4 | — |
| RM(1,3) hides its secret from any 3 positions; worst-case leakage row 0,0,0,0,1,1,2,3,4 | computed | unit `RM(1,3): any 3 observed positions leak nothing…`; claims `Coset codes: the Reed–Muller worst-case leakage row…` | Ozarow–Wyner, Lemma 4.1 and the K = 4, N = 8 example | 8-bit code |
| Expected leakage of RM(1,3) at erasure 1/2 is exactly 154/256 | computed, KAT | unit `exact expected leakage KAT…`; claims (worst-case row test) | the lab's own count | — |
| The encoder sends a uniformly random word of the secret's coset | computed | unit `the encoder reaches every word of the coset…` | Wyner 1975; Ozarow–Wyner | — |
| Maurer odds stay finite at the edges: with clean channels for Alice and Bob the impossible disagreement contributes nothing, and Eve errs at her flip rate | computed | unit `clean channels for Alice and Bob…`; claims `Maurer with clean channels…` | — | — |
| Maurer: with 0.2 / 0.2 / 0.18 Eve starts ahead, and Bob overtakes her from N = 2 | computed, exact odds | unit `at N = 1…`, `matches a literal brute-force run…`, `on the page channels Bob overtakes Eve from N = 2…`; claims `Maurer: Bob overtakes Eve from N = 2…` | Maurer 1993 | Repetition-code protocol; the best Eve of this model |
| A seeded run on 2,000,000 bits lands inside the 95% intervals of the exact odds | simulated, seeded | unit `a seeded run lands inside the 95% interval…` | — | A sample, not a proof |
| Cascade corrects every error and every announced parity is charged | computed | unit `Cascade passes remove the differences and count every announced parity`, `the final subset check notices errors…`; claims `Reconcile and amplify…` | Brassard–Salvail, Section 7.1 | Leaked count is an upper bound on what Eve learns |
| Key length = floor(min-entropy − 2s), s from 8 to 64 (default 20), key within statistical distance 2^−s of uniform given Eve's view, under the page's leakage accounting (one bit per announced parity; the full adaptive transcript is not separately charged); Alice's and Bob's keys identical; the verdict state is never `key` when the keys differ | computed | unit `min-entropy and output length follow the stated formulas`, `0.2 / 0.2 / 0.18 with N = 8 on 2,000,000 seeded bits…`; claims `Reconcile and amplify…` | Bennett–Brassard–Crépeau–Maurer 1995 (collision entropy ≥ min-entropy) | Asymptotic-style accounting; no finite-size corrections |
| Intercept-resend on a fraction f of photons gives an error rate near f / 4; at or above the Shor–Preskill threshold (root of 1 − 2h(e), ≈ 11.0%) the verdict is “error threshold exceeded — abort”, never “eavesdropper detected”; below it, key is possible only asymptotically | simulated, labelled | unit `the abort threshold is the Shor–Preskill root…`, `intercept-resend on every photon…`, `no eavesdropper: no errors…`; claims `BB84 intercept-resend…` | Bennett–Brassard 1984; Shor–Preskill 2000 | No photons: statistics only; no finite-key analysis |
| Secrecy-capacity map: shaded exactly where Eve's noise exceeds Bob's (780 of 1,600 cell centres), zero on and below the diagonal, for both binary models | computed | claims `Wyner map: the zero region is exactly on and below the diagonal…` | Wyner 1975; Csiszár–Körner 1978 | Ideal binary erasure and symmetric channels; asymptotic |
| One traced block draws exactly what the protocol run draws; Bob accepts iff every Y ⊕ C agrees | computed, seeded | unit `one traced block draws exactly what the protocol run draws…`; claims `Maurer step-through…` | Maurer 1993 | — |
| Entropy budget: start = Cascade parities + check parities + margin + key; each step of s costs two key bits | computed | unit `the entropy budget adds up…`; claims `Entropy budget…` | Bennett–Brassard–Crépeau–Maurer 1995 | Every public bit charged as one bit of min-entropy |
| Challenge: the fill-and-read program reaches the exact best success; the control is blind | computed + simulated | unit `a reference Eve reaches the exact optimal success probability…`; Python `test_worked_program_reaches_the_exact_best…`; claims `the worked Python program lands on the exact best success…` | Ozarow–Wyner, Section 4 | Erasure 0.3, 8-bit codes |
| Negative claim | computed | claims `the negative claim: Bob decodes, the design check passes, and the secret leaks…` | Wyner 1975 (Eve's channel is a model input) | See below |

## Negative claim

> A wiretap code is secret only relative to the channel it assumes Eve has. Nothing Alice and Bob can measure checks that assumption: if Eve's real channel is better, Bob still decodes, the design check still passes, and the secret leaks.

Fixture: exhibit 06, assumed erasure 0.5, real erasure 0.05. Bob decodes ✓; design check (0.602 bits at the assumed channel, within the 0.75-bit budget) ✓; expected leakage at the real channel ≈ 3.6 of 4 bits — **DELIVERED — AND LEAKED**.

## Mutations

`scripts/mutate.mjs`: 17 of 17 killed (`mutations/observed.json`). `mutations/check-student-challenge.mjs`: 12 of 12 killed (`docs/evidence/student-challenge-mutations.json`).
