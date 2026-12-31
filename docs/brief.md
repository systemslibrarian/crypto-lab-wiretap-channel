# NEW DEMO BRIEF — Wiretap Channel

Written 31 Dec 2026 from the roadmap "Crypto Lab — labs still to build" (item 1, with the
Kimi and ChatGPT reviews folded in), and built in the same session against
`audits/_MASTER-TEMPLATE.md`.

| Field | Value |
|---|---|
| Repo | `crypto-lab-wiretap-channel` |
| Short name (H1) | Wiretap Channel |
| Subtitle | The science of unconditional secrecy · Shannon · Wyner · Maurer · quantum key distribution |
| One-liner | Secrecy with no computational assumption — a key as long as the message, an eavesdropper on a noisier line, or shared noise turned into a key — and the one assumption each rests on. |
| Concept to teach | Information-theoretic secrecy is real and provable, and each route to it pays with something: key length (Shannon), a channel advantage (Wyner), or public discussion over an authenticated channel (Maurer). None of them can check its own assumption about Eve from the inside. |
| Primitives / spec | Exact rational posteriors (BigInt); GF(2) linear algebra; coset coding with the identity, parity and Reed–Muller [8,4,4] codes; BEC/BSC capacities; Maurer's repetition-code advantage distillation with exact maximum-likelihood odds; Cascade (Brassard–Salvail) with backtracking; Toeplitz universal hashing and the leftover-hash length rule; simulated BB84 intercept-resend statistics. |
| `--accent` | `#6ec8f5` (dark); `#1272a0` (light) |
| Favicon | 📡 |
| In scope | The four experiments above, the negative-claim fixture, a Python Challenge where the student plays Eve on the coset code. |
| Non-goals | Real radio channels; finite-length secrecy codes beyond 8 bits; polar or LDPC wiretap codes; a QKD implementation (Crypto Lab's BB84 lab covers the protocol); authentication of the public channel. |

Papers: Master Catalog TP021 (Shannon 1949), CL25755 (Wyner 1975), CL30105 (Csiszár–Körner 1978),
CL17212 (Ozarow–Wyner, Wire-Tap Channel II), TP204 (Maurer 1993), CL20234 (Brassard–Salvail,
Cascade), TP062 (Bennett–Brassard–Crépeau–Maurer 1995), CL21360 (BB84, 2014 reprint),
ARX-quant-ph-0003004v2 (Shor–Preskill 2000). Ideas, figures and tables may be recreated from the
papers' concepts and the lab's own computed data in the lab's own design; quote minimally.

## 1. Scope

Six exhibits and the Challenge:

1. **Shannon: perfect secrecy** — eight 3-bit messages with an uneven prior; for a uniform, a
   short (4-key) and a biased key, the exact posterior table for any ciphertext. Break it: reuse the
   key and Eve gets m1 ⊕ m2.
2. **Wyner: the noisier channel** — Bob's and Eve's capacities and the secrecy capacity for erasure
   and flip channels, with a chart; zero when Eve hears better.
3. **Coset codes: what Eve sees** — the secret is the syndrome of a random word. Exact leakage
   profile over all 256 erasure patterns, the worst case when Eve chooses μ positions, and one live
   transmission.
4. **Maurer: a key from shared noise** — a satellite source, Eve's channel the best of the three;
   exact odds for block lengths 1–N and a seeded run on 2,000,000 bits.
5. **Reconcile and amplify** — Cascade on the kept bits, the min-entropy account, a Toeplitz hash
   to a shared key.
6. **What each guarantee rests on** — a table of the four foundations, the negative-claim fixture
   (a better antenna than assumed), and simulated BB84 interception.
7. **Challenge** — Recover, Tier A: play Eve on the three codes at erasure 0.3.

## 2. Security / correctness invariants

- Every probability in exhibit 01 is an exact fraction; nothing rounds before the comparison.
- Leakage is `|E| − rank(G_E)` and is cross-checked against a direct mutual-information count over
  all 2^8 words.
- RM(1,3): any 3 positions leak 0; the expected leakage at erasure 1/2 is exactly 154/256.
- Maurer's odds are exact and cross-checked by brute force for N = 1..4; the simulated Eve uses the
  maximum-likelihood rule, so she is the best Eve of the model.
- Every public parity is charged to the key; the key length is `floor(H_min − 2 × 20)`.
- The Challenge oracle never reveals the secret or erased bits; one call; sticky failure; scored once;
  randomness from `crypto.getRandomValues` (`secrets` in the kit).

## 3. Architecture

`src/shannon/` (rationals, OTP tables) · `src/wiretap/` (GF(2), codes, capacities, the assumption
check) · `src/maurer/` (distillation, Cascade, amplification) · `src/quantum/bb84.ts` (simulated
statistics) · `src/challenge/eve-game.ts` (the game) · `src/ui/` (one file per panel, lazy) ·
`python/` (native mirror of the game, sharing fixtures with the page).

## 4. UI

Standard page order (§3.1a): top bar → hero → challenge callout → exhibit strip → exhibits →
Further reading → Related demos → scripture footer. Every result is retired when an input changes.

## 5. Visual semantics

Pass/alarm/fail verdicts carry icon + word + colour. Bit rows: solid cells for received bits,
dashed "?" cells for erased ones. The capacity chart marks Bob's noise with a dashed guide.

## 6. Edge cases

Out-of-range noise refused (aria-invalid + REFUSED verdict); a ciphertext that cannot occur under a
short key explains itself; block length 1–12 only; a run on too few bits yields "no key" rather than a
negative length; a failed final check aborts rather than producing a key.

## 7. Extension seams

Polar wiretap codes; finite-length (second-order) key rates; two-way advantage distillation beyond
repetition codes; a degraded-vs-less-noisy comparison for Csiszár–Körner.

## Acceptance checks (written from the papers, not the implementation)

- Uniform key: every posterior equals the prior (Shannon). Short key: ciphertext 101 leaves only
  {101, 100, 111, 110}.
- Erasure Cs = εE − εB when positive; flip Cs = h(pE) − h(pB); clean main channel gives h(p0) (Wyner).
- RM(1,3) worst-case leakage row 0,0,0,0,… (Ozarow–Wyner, Lemma 4.1 with w′ = 4).
- Bob overtakes Eve from N = 2 at 0.2 / 0.2 / 0.18 (Maurer's claim that a worse-off pair can win).
- Negative claim (§4.1d): Bob decodes ✓, design check passes ✓, real leakage > budget, limitation shown.
- Mutations break the mechanism behind each verdict (scripts/mutate.mjs, mutations/check-student-challenge.mjs).
