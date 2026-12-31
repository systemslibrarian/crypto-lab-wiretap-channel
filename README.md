# Wiretap Channel

**The science of unconditional secrecy · Shannon · Wyner · Maurer · quantum key distribution**

Browser-based information-theoretic secrecy — Shannon’s one-time pad, Wyner’s wiretap code and Maurer’s key from shared noise side by side, with exact posteriors, Reed–Muller coset leakage, Cascade and privacy amplification, and a better antenna that leaks the secret while every check passes.

## What It Is

Most cryptography rests on problems believed to be hard. This lab is about secrecy that rests on no such belief: an eavesdropper with unlimited computing power, quantum or not, learns nothing. Three routes reach it, and each pays with something else.

- **Shannon (1949):** a key as long as the message, uniform, used once. The lab computes, as exact fractions, what Eve believes about eight messages before and after she sees a ciphertext, for a uniform, a short and a biased key — and shows what a reused key hands her.
- **Wyner (1975):** no key at all, but Eve's line is noisier than Bob's. The lab plots the secrecy capacity for erasure and flip channels, and then builds a real 8-bit wiretap code: the secret is the syndrome of a random word, and Eve learns exactly `|E| − rank(G_E)` bits from the positions `E` she receives. The Reed–Muller [8,4,4] code — the example Ozarow and Wyner work in *Wire-Tap Channel II* — hides its 4 bits from any 3 positions.
- **Maurer (1993):** Eve may even hear better than both Alice and Bob, if they can talk in public over an authenticated channel. The lab runs the repetition-code protocol on 2,000,000 noisy satellite bits, computes exactly when Bob overtakes Eve, then corrects Bob's remaining errors with Cascade and hashes the result with a Toeplitz matrix into a shared key, charging every public parity.

A last exhibit sets the four foundations side by side (with BB84, simulated) and makes the point the whole lab turns on: a wiretap code's secrecy is relative to the channel it **assumes** Eve has, and nothing Alice and Bob can measure checks that.

What is real: every number in exhibits 01–05, computed exactly or by seeded simulation and checked against independent derivations. What is simulated, and labelled: the channels and the BB84 photon statistics. **Not production software — a teaching demo.**

## Exhibits

1. **Shannon: perfect secrecy** — prior and posterior tables as exact fractions; break it by reusing the key.
2. **Wyner: the noisier channel** — Bob's, Eve's and the secrecy capacity, with a chart against Eve's noise and a map over both noise levels, zero on and below the diagonal.
3. **Coset codes: what Eve sees** — the exact leakage profile over all 256 erasure patterns, the worst case when Eve picks μ positions, and one live transmission.
4. **Maurer: a key from shared noise** — exact odds for each block length, one block stepped through bit by bit (accepted or rejected), and a 2,000,000-bit run.
5. **Reconcile and amplify** — Cascade, an entropy budget (Cascade parities, check parities, security margin, key) with an adjustable security parameter, and a Toeplitz hash to a shared key. The page states the secrecy metric (statistical distance 2^−s given Eve's whole view) separately from agreement (the 2^−k subset check).
6. **What each guarantee rests on** — the four foundations, the negative-claim fixture (featured from the hero) and simulated BB84 interception, judged against the Shor–Preskill threshold: “error threshold exceeded — abort”, since Alice and Bob cannot tell Eve's errors from noise.
7. **Challenge** — play Eve in Python: recover the secret from your noisy view of three codes.

## When to Use It

- To see what "perfect secrecy" means as numbers, and why the key must be as long as the message.
- To see how a code, not a key, can hide a secret from an eavesdropper with a worse line.
- To see how public discussion turns shared noise into a key even when Eve's reception is best.
- **Do NOT** use these 8-bit codes, or this key-length accounting, to protect anything: the codes are teaching sizes and the accounting has no finite-size corrections.

## Live Demo

https://systemslibrarian.github.io/crypto-lab-wiretap-channel/

## What Can Go Wrong

Every guarantee here holds only under its assumption: a pad that is reused or short leaks; a wiretap code designed for a noisier Eve than the real one leaks while Bob decodes perfectly and every design check passes; Maurer's protocol and QKD fall to an attacker who can alter the public messages, so that channel must be authenticated.

## Real-World Usage

- One-time pads with physically exchanged key material have carried diplomatic and military traffic, most famously on the Moscow–Washington hotline.
- Physical-layer security research builds wiretap codes (polar and LDPC constructions) for radio links, under explicit channel models.
- Cascade-style reconciliation and universal-hash privacy amplification are the classical post-processing steps of quantum key distribution systems.

## How to Run Locally

```bash
npm ci
npm run dev          # http://localhost:5173/crypto-lab-wiretap-channel/
npm test             # unit tests and KATs (Vitest)
npm run test:e2e:all # accessibility gate + claims suite (Playwright, builds first)
npm run test:python  # native Python kit and shared fixtures
npm run test:mutations
npm run test:student-mutations
```

## Build & Verify

- **Unit tests (Vitest): 62 tests in 7 files**, including:
  - Shannon tables as exact rationals, cross-checked by integer counting; the joint-table KAT 13/256.
  - Leakage `|E| − rank(G_E)` against a direct mutual-information count over all 2^8 words for every pattern of every code; the KAT 154/256 for RM(1,3) at erasure 1/2; closed forms 0.85^8 and 1/2 + 0.7^8/2.
  - Maurer's odds against a literal brute-force run for N = 1..4; a seeded 2,000,000-bit run inside its 95% intervals; Cascade with zero residual errors and a lower bound on the parities it must charge; the end-to-end key.
  - The Challenge game: the reference Eve at the exact optimum over 6,000 games per code (99.9% band), fail-closed rules, scoring once, `crypto.getRandomValues`, and 12 shared fixtures that the Python kit also checks.
- **Native Python kit: 15 tests** — the same codes, encoder and game; shared fixtures; the worked program at the exact optimum; an oracle that offers `observe` and nothing else, in a separate process; caught misuse; answers sent as on the page; async programs; the 4-second limit; the `run_game.py` command.
- **Claims suite (Playwright): 30 tests** — fifteen displayed-claim tests that re-derive the page's numbers independently (posteriors by integer counting, capacities from the entropy function, leakage by enumerating codewords, Maurer's odds by summing every pattern, the secrecy map, the block step-through, the entropy budget, the BB84 threshold and the hero routes), the reading section, and the Challenge's identity, exact-optimum runs, fail-closed paths, lifecycle, sharing and accessibility states.
- **Maintenance controls: 12 tests** on the workflow, pinning and provenance, run before every build.
- **Mutation ledgers: 29 of 29 killed** — 17 in `scripts/mutate.mjs` (the short key, leakage rank, encoder randomness, both capacity formulas, Eve's decoder, Cascade's parity charge, the security margin, BB84 disturbance, both §4.1d bites, an accessibility bite, the check parities in the entropy budget, the BB84 abort threshold, the secrecy map's diagonal, the clean-channel odds and the differing-keys verdict) and 12 in `mutations/check-student-challenge.mjs` (scorer, last bit, erasures, secret in the view, one call, arguments, sticky failure, answer shape, scoring once, randomness source, coset member, secret bias). Evidence in `mutations/observed.json` and `docs/evidence/student-challenge-mutations.json`.
- **Accessibility gate: 4 full-drive tests**, plus the Challenge state tests — axe-core WCAG 2.1 A/AA, arithmetic and non-text contrast, reflow at 380px, scroll-region and focus oracles over every driven state in dark and light. Zero violations.

## Claim-to-evidence table

The full table is in [claims.md](claims.md).

## Negative claim

> A wiretap code is secret only relative to the channel it assumes Eve has. Nothing Alice and Bob can measure checks that assumption: if Eve's real channel is better, Bob still decodes, the design check still passes, and the secret leaks.

Evidence fixture (exhibit 06): designed for erasure 0.5, sent past an Eve with erasure 0.05. Bob decodes ✓, the design check passes ✓, and the expected leakage at the real channel is about 3.6 of 4 bits — **DELIVERED — AND LEAKED**.

## Notes on the brief

The brief is in [docs/brief.md](docs/brief.md). Notes that cite a section, lemma or theorem were checked against the papers in the Master Catalog; the DOI checks are in [docs/doi-verification.json](docs/doi-verification.json).

## Performance

Everything runs on the main thread. The exact tables are instant; the 2,000,000-bit Maurer run and Cascade take well under a second on a laptop.

## Non-goals

Real radio channels; codes longer than 8 bits; polar or LDPC wiretap codes; finite-length key rates; a QKD implementation (see the BB84 lab); authentication of the public channel.

## Further Reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Origin of perfect secrecy.** Claude E. Shannon, “Communication Theory of Secrecy Systems,” Bell System Technical Journal 28(4), 1949, pp. 656–715. [doi:10.1002/j.1538-7305.1949.tb00928.x](https://doi.org/10.1002/j.1538-7305.1949.tb00928.x). Shannon: perfect secrecy: Defines perfect secrecy as a posterior equal to the prior for every cryptogram, and proves that it needs at least as many keys as messages. The exhibit’s eight-message table is a small instance: a uniform 3-bit key passes, and a shorter or biased key fails.
- **Origin of the wire-tap channel.** Aaron D. Wyner, “The Wire-Tap Channel,” Bell System Technical Journal 54(8), 1975, pp. 1355–1387. [doi:10.1002/j.1538-7305.1975.tb02040.x](https://doi.org/10.1002/j.1538-7305.1975.tb02040.x). Wyner: the noisier channel: Introduces the wire-tap channel: Eve sees Bob’s channel output through a second noisy channel, and the code books are public. Theorem 3 gives a secrecy capacity Cs greater than zero in nearly every case. The paper’s opening example, a clean line to Bob and a binary symmetric line to Eve with flip probability p0, has Cs = h(p0): the exhibit’s flip curve with Bob’s noise set to 0. Challenge: The wire-tap model the game plays: the coding matrix is public, the encoder adds randomness, and Eve’s only handicap is the noise on her line.
- **Secrecy capacity of broadcast channels.** Imre Csiszár and János Körner, “Broadcast Channels with Confidential Messages,” IEEE Transactions on Information Theory 24(3), 1978, pp. 339–348. [doi:10.1109/tit.1978.1055892](https://doi.org/10.1109/tit.1978.1055892). Wyner: the noisier channel: Generalizes Wyner to two channels with a common input, giving the secrecy capacity of a broadcast channel. For the binary erasure and flip channels the exhibit plots, with Eve’s channel the noisier one, that capacity is the difference of the two channel capacities; when Eve’s channel is the better one it is zero.
- **Coset coding against a chosen-position eavesdropper.** Lawrence H. Ozarow and Aaron D. Wyner, “Wire-Tap Channel II,” Advances in Cryptology — EUROCRYPT ’84, LNCS 209, 1985, pp. 33–50. [doi:10.1007/3-540-39757-4_5](https://doi.org/10.1007/3-540-39757-4_5). Coset codes: Eve chooses which μ of the N sent bits she reads, and the encoder sends a random member of the coset of a group code that carries the data. Section 4 works the example this exhibit uses: 4 data bits in 8 with the self-dual length-8 Hamming code, whose code and dual both have minimum weight 4, so by Lemma 4.1 any 3 positions tell Eve nothing. Challenge: Section 4 shows that, given the data and the positions Eve reads, the bits she does not read are the solutions of a linear system, all equally likely. Counting them gives Eve’s remaining uncertainty; the Challenge’s predicted success rates use the same count, written as |E| − rank(G_E) bits learned.
- **Key agreement from shared noise.** Ueli M. Maurer, “Secret Key Agreement by Public Discussion from Common Information,” IEEE Transactions on Information Theory 39(3), 1993, pp. 733–742. [doi:10.1109/18.256484](https://doi.org/10.1109/18.256484). Maurer: a key from shared noise: Shows that two parties can agree on a secret key by public discussion even when the enemy’s channel from a common binary source is better than both of theirs. The exhibit runs the repetition-code protocol on such a source and computes, exactly, when Bob’s error rate falls below Eve’s.
- **Information reconciliation (Cascade).** Gilles Brassard and Louis Salvail, “Secret-Key Reconciliation by Public Discussion,” Advances in Cryptology — EUROCRYPT ’93, LNCS 765, 1994, pp. 410–423. [doi:10.1007/3-540-48285-7_35](https://doi.org/10.1007/3-540-48285-7_35). Reconcile and amplify: Section 7.1 describes Cascade: Alice sends the parity of each block, Bob finds one error in each block that disagrees by binary search, and from the second pass on the positions are shuffled at random and the blocks doubled, so that each correction exposes an error in an earlier pass. Every parity sent is public, so the exhibit subtracts each one from what remains secret.
- **Privacy amplification.** Charles H. Bennett, Gilles Brassard, Claude Crépeau and Ueli M. Maurer, “Generalized Privacy Amplification,” IEEE Transactions on Information Theory 41(6), 1995, pp. 1915–1923. [doi:10.1109/18.476316](https://doi.org/10.1109/18.476316). Reconcile and amplify: Privacy amplification by universal hashing: a hash chosen at random and announced in public turns a string Eve knows partly into a shorter one she knows almost nothing about. The theorem is stated in collision entropy, which is never smaller than the min-entropy the exhibit charges, so the exhibit’s key length is the more cautious one.
- **Origin of quantum key distribution (BB84).** Charles H. Bennett and Gilles Brassard, “Quantum Cryptography: Public Key Distribution and Coin Tossing,” Theoretical Computer Science 560, 2014, pp. 7–11 (reprint of the 1984 Bangalore proceedings paper). [doi:10.1016/j.tcs.2014.05.025](https://doi.org/10.1016/j.tcs.2014.05.025). What each guarantee rests on: Quantum key distribution with polarized photons: an eavesdropper who measures disturbs the transmission and can be detected. The exhibit simulates only the intercept-resend attack, which disturbs a quarter of the sifted bits Eve touches.
- **Security proof for BB84.** Peter W. Shor and John Preskill, “Simple Proof of Security of the BB84 Quantum Key Distribution Protocol,” Physical Review Letters 85(2), 2000, pp. 441–444. [doi:10.1103/PhysRevLett.85.441](https://doi.org/10.1103/PhysRevLett.85.441). What each guarantee rests on: Proves BB84 secure using Calderbank–Shor–Steane codes, without quantum computation by the users. In the asymptotic limit the proof gives key at rate 1 − 2h(e), positive when the bit and phase error rates are both below about 11%, where that rate reaches zero; the exhibit aborts at or above that point.

<!-- END GENERATED FURTHER READING -->

## Related Demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [BB84](https://systemslibrarian.github.io/crypto-lab-bb84/)
- [Quantum Link](https://systemslibrarian.github.io/crypto-lab-quantum-link/)
- [OTP Vault](https://systemslibrarian.github.io/crypto-lab-otp-vault/)
- [E91](https://systemslibrarian.github.io/crypto-lab-e91/)
- [Drift Key](https://systemslibrarian.github.io/crypto-lab-drift-key/)
- [Hostile Paths](https://systemslibrarian.github.io/crypto-lab-hostile-paths/)

<!-- END GENERATED RELATED DEMOS -->

## Challenge and Python kit

The final tab uses the shared Challenge component and self-hosted Pyodide. You play Eve: each game draws a new secret, a random word in its coset and an erasure pattern at 0.3, and your Python `recover(oracle)` returns the secret from one call of `oracle.observe()`.

- **No coding:** the best possible is 0.85^8 ≈ 27.25%.
- **Parity code:** 1/2 + 0.7^8/2 ≈ 52.88% — barely better than a coin, for one secret bit in eight.
- **Reed–Muller [8,4,4]:** ≈ 27.62%, against a blind guess of 1/16.

Filling every erased bit with 0 and returning `H x` reaches the best value on every code. Download `wiretap-channel-python-kit.zip` from the panel for `oracle.py`, `run_game.py`, the starter, worked solutions, shared fixtures and native tests. The contract and derivations are in [docs/attack-challenge.md](docs/attack-challenge.md).

---

*One of the browser demos in the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
