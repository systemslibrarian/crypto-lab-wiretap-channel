# Challenge: play Eve on a wiretap code

The Challenge tab and the Python kit run the same game. You are the
eavesdropper. Alice codes a secret with a public matrix, sends it, and your
line loses some of the bits. Your Python program returns the secret.

## Game contract

- **Codes.** Three public parity-check matrices `H` over GF(2), each with 8
  columns: `plain` (the 8 × 8 identity, `k = 8`), `parity` (one row of 1s,
  `k = 1`) and `rm13` (the Reed–Muller [8,4,4] code, `k = 4`; it is self-dual,
  so its codewords also generate it).
- **One game.** The challenger draws a uniform secret `s` of `k` bits, a
  uniformly random word `x` with `H x = s` (one solution plus a uniformly
  random codeword of the code `H x = 0`), and erases each bit of `x`
  independently with probability 0.3. Every draw takes 4 bytes from
  `crypto.getRandomValues` on the page and from `secrets.token_bytes` in the
  kit; the shared fixtures fix the bytes and check that both sides draw the
  same game.
- **Oracle.** `oracle.observe()`, once per game, no argument, returns
  `{code, n, k, H, view}`; `view` has `None` (on the page `null`) for each
  erased bit. Nothing else is reachable: the secret and the erased bits stay
  with the challenger.
- **Answer.** A list of exactly `k` integers, each 0 or 1. The game is won
  when every bit equals the secret.
- **Fail-closed.** A second call, an argument, a malformed answer, an
  exception or a time-out (4 seconds per game) stops the batch, and the batch
  gives no success rate.

## Predictions derived before implementation

Let `E` be the set of positions Eve receives and `G` a generator of the code
`H x = 0`. Given her view, the secrets still possible form a coset of size
`2^(k − ℓ)`, where `ℓ = |E| − rank(G_E)` is the number of secret bits she has
learned, and all of them are equally likely. So the best possible success is
the average of `2^−(k − ℓ)` over erasure patterns, and any program that
returns one of the possible secrets reaches it.

- **plain:** `ℓ = |E|`, so the best is `(0.7 + 0.3/2)^8 = 0.85^8 ≈ 0.2725`.
- **parity:** `ℓ = 1` only when all 8 bits arrive, so the best is
  `1/2 + 1/2 × 0.7^8 ≈ 0.5288`.
- **rm13:** `ℓ = 0` whenever `|E| ≤ 3` (the dual distance is 4); summing over
  all 256 patterns gives `≈ 0.2762`, the value exhibit 03 prints.
- **Worked program** (fill every erased bit with 0, return `H x`): reaches the
  best value on every code, because the filled word is a possible `x`.
- **Control** (return all zeros): `2^−k`, that is 1/256, 1/2 and 1/16.

The unit suite checks the browser game against these values over 6000 seeded
games per code (99.9% Wilson band); the Python suite checks the kit over 400
games per code through the separate-process runner.

## Negative controls and interpretation

- The parity code at this erasure rate leaves Eve almost exactly at a coin
  flip, but it carries one secret bit in eight. The Reed–Muller code carries
  four, and Eve's best is close to the uncoded case at a quarter of the
  secret length: coding costs rate.
- Run the control program on `parity`: a finite batch fluctuates around 1/2
  and need not contain exactly half wins.
- An argument to `observe`, a second call, a wrong answer type, a Python
  exception or a time-out ends the run and is never counted as a wrong guess.
- These results concern this erasure model with a known erasure rate. They
  say nothing about a real radio channel, where Eve's channel is unknown —
  exhibit 06 shows that leak.

## Further reading

- **Shannon: perfect secrecy.** Claude E. Shannon, “Communication Theory of Secrecy Systems,” Bell System Technical Journal 28(4), 1949, pp. 656–715. [doi:10.1002/j.1538-7305.1949.tb00928.x](https://doi.org/10.1002/j.1538-7305.1949.tb00928.x)
- **Wyner: the noisier channel, Challenge.** Aaron D. Wyner, “The Wire-Tap Channel,” Bell System Technical Journal 54(8), 1975, pp. 1355–1387. [doi:10.1002/j.1538-7305.1975.tb02040.x](https://doi.org/10.1002/j.1538-7305.1975.tb02040.x)
- **Wyner: the noisier channel.** Imre Csiszár and János Körner, “Broadcast Channels with Confidential Messages,” IEEE Transactions on Information Theory 24(3), 1978, pp. 339–348. [doi:10.1109/tit.1978.1055892](https://doi.org/10.1109/tit.1978.1055892)
- **Coset codes, Challenge.** Lawrence H. Ozarow and Aaron D. Wyner, “Wire-Tap Channel II,” Advances in Cryptology — EUROCRYPT ’84, LNCS 209, 1985, pp. 33–50. [doi:10.1007/3-540-39757-4_5](https://doi.org/10.1007/3-540-39757-4_5)
- **Maurer: a key from shared noise.** Ueli M. Maurer, “Secret Key Agreement by Public Discussion from Common Information,” IEEE Transactions on Information Theory 39(3), 1993, pp. 733–742. [doi:10.1109/18.256484](https://doi.org/10.1109/18.256484)
- **Reconcile and amplify.** Gilles Brassard and Louis Salvail, “Secret-Key Reconciliation by Public Discussion,” Advances in Cryptology — EUROCRYPT ’93, LNCS 765, 1994, pp. 410–423. [doi:10.1007/3-540-48285-7_35](https://doi.org/10.1007/3-540-48285-7_35)
- **Reconcile and amplify.** Charles H. Bennett, Gilles Brassard, Claude Crépeau and Ueli M. Maurer, “Generalized Privacy Amplification,” IEEE Transactions on Information Theory 41(6), 1995, pp. 1915–1923. [doi:10.1109/18.476316](https://doi.org/10.1109/18.476316)
- **What each guarantee rests on.** Charles H. Bennett and Gilles Brassard, “Quantum Cryptography: Public Key Distribution and Coin Tossing,” Theoretical Computer Science 560, 2014, pp. 7–11 (reprint of the 1984 Bangalore proceedings paper). [doi:10.1016/j.tcs.2014.05.025](https://doi.org/10.1016/j.tcs.2014.05.025)
- **What each guarantee rests on.** Peter W. Shor and John Preskill, “Simple Proof of Security of the BB84 Quantum Key Distribution Protocol,” Physical Review Letters 85(2), 2000, pp. 441–444. [doi:10.1103/PhysRevLett.85.441](https://doi.org/10.1103/PhysRevLett.85.441)
