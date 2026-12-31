# Wiretap Channel Challenge kit

This kit runs the page's Challenge games on your own computer. It needs
Python 3.10 or newer and nothing else.

## Start here

Unzip the kit, open a terminal in the folder `wiretap-channel-python-kit`, and
run:

```bash
python run_game.py starters/recover.py --code plain
python run_game.py solutions/fill_and_read.py --code plain --trials 500
python run_game.py solutions/fill_and_read.py --code parity --trials 500
python run_game.py solutions/fill_and_read.py --code rm13 --trials 500
python run_game.py solutions/blind_guess.py --code rm13 --trials 500
python -m unittest discover -s tests
```

Write your program in a copy of `starters/recover.py`. The programs in
`solutions/` are the worked programs from the page; try your own idea first.

## The game

You play Eve, the eavesdropper. Alice wants to send a secret `s` of `k` bits.
She does not send it directly: she picks a random 8-bit word `x` whose
syndrome `H x` (mod 2) equals `s`, and sends `x`. The matrix `H` is public.
Bob's line is clean, so he computes `H x` and has the secret. Your line erases
each of the 8 bits independently with probability 0.3.

In each game:

1. The kit draws a new uniform secret, a new random word `x` with `H x = s`,
   and a new erasure pattern.
2. Your program calls `oracle.observe()` once. It returns
   `{"code": ..., "n": 8, "k": k, "H": [[...], ...], "view": [...]}`, where
   `view` holds the 8 bits you received and `None` where a bit was erased.
3. Your program returns its guess at `s`, a list of `k` bits. You win the
   game when every bit is right.

Choose the code with `--code`:

- `plain`: no coding, `H` is the 8 × 8 identity, so `s = x` and `k = 8`.
- `parity`: `H` is one row of eight 1s, so the secret is the parity of all
  8 bits and `k = 1`.
- `rm13`: the Reed–Muller [8,4,4] code (the self-dual length-8 Hamming code),
  `k = 4`. Any 3 positions are independent of the secret.

## Your program

Write `def recover(oracle) -> list:`.

- Call `oracle.observe()` once in a game, with no argument.
- Return a list (or tuple) of exactly `k` integers, each `0` or `1`. `True`
  and `False` are refused here, as on the page, where they arrive as booleans.
- Your program runs in a separate Python process, as on the page. Its oracle
  has the method `observe` and nothing else. The secret, the sent word and the
  erased bits stay in the process of `run_game.py`.
- A second call, an argument, a wrong answer or an error in your program ends
  the whole run, even if your program catches the error. This is the same
  rule as on the page, where it ends the batch.
- A program that starts with `async def recover(oracle)` must write
  `v = await oracle.observe()`, as on the page.
- The byte helpers the page's editor offers (`hex`, `xor`, `blocks`,
  `concat`, `equal`, `complement`) are in scope here too, but this game uses
  lists of bits, not bytes.

As on the page, a game that takes longer than 4 seconds stops the run.

## Results

`run_game.py` prints the number of secrets recovered, the success rate, its
95% Wilson interval and the exact best success rate for that code. With 20
games or fewer it also prints each game. Exact best success at erasure 0.3,
which `fill_and_read.py` reaches:

| Code | Best possible | Blind guess |
|---|---|---|
| `plain` | 0.85^8 ≈ 0.2725 | 1/256 |
| `parity` | 1/2 + 1/2 × 0.7^8 ≈ 0.5288 | 1/2 |
| `rm13` | ≈ 0.2762 | 1/16 |

A run gives a rate near these values, not exactly equal to them.

## What is in the kit

- `run_game.py`: plays fresh games, runs your program in a separate Python
  process, and counts the wins.
- `labkit/game.py`: the codes, the encoder and the game, with the same rules,
  messages and use of random bytes as the page.
- `oracle.py`: makes a fresh game.
- `starters/recover.py`: the page's starter program.
- `solutions/`: the page's worked program and its all-zeros control.
- `fixtures/vectors.json`: games drawn from fixed bytes, which the page's tests
  and the kit's tests both check.
- `tests/test_kit.py`: tests of the game, the oracle and `run_game.py`.

The kit never writes secrets, sent words or erasure patterns to a file, a link
or persistent storage.
