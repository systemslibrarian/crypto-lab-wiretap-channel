"""Native mirror of the Wiretap Channel Challenge: play Eve on a coset code.

For this classroom game only. The coding below re-derives, in plain Python,
what the page computes in src/wiretap/ and src/challenge/eve-game.ts: the same
three codes, the same encoder and the same use of the random bytes, so a game
built from given bytes is the same game in both places.
"""

import secrets

N = 8
EPS = 0.3
CODE_IDS = ("plain", "parity", "rm13")

# The same refusal texts as the page (src/challenge/eve-game.ts).
ONCE_MESSAGE = "This game lets Eve observe one transmission."
ARGS_MESSAGE = "observe takes no arguments."
CLOSED_MESSAGE = "This game is already closed."


def return_message(k):
    return f"Return a list of exactly {k} bits, each 0 or 1."


class GameError(Exception):
    """A fail-closed game contract violation."""


# ─── GF(2) ──────────────────────────────────────────────────────────────────

def rref(matrix):
    rows = [list(row) for row in matrix]
    cols = len(rows[0]) if rows else 0
    pivots = []
    r = 0
    for c in range(cols):
        if r >= len(rows):
            break
        p = r
        while p < len(rows) and rows[p][c] == 0:
            p += 1
        if p == len(rows):
            continue
        rows[r], rows[p] = rows[p], rows[r]
        for i in range(len(rows)):
            if i != r and rows[i][c] == 1:
                rows[i] = [a ^ b for a, b in zip(rows[i], rows[r])]
        pivots.append(c)
        r += 1
    return rows, pivots


def rank(matrix):
    return len(rref(matrix)[1]) if matrix else 0


def nullspace(matrix, cols):
    rows, pivots = rref(matrix)
    basis = []
    for f in (c for c in range(cols) if c not in pivots):
        v = [0] * cols
        v[f] = 1
        for i, pc in enumerate(pivots):
            v[pc] = rows[i][f]
        basis.append(v)
    return basis


def solve(a, b, cols):
    rows, pivots = rref([list(row) + [b[i]] for i, row in enumerate(a)])
    if cols in pivots:
        return None
    x = [0] * cols
    for i, pc in enumerate(pivots):
        x[pc] = rows[i][cols]
    return x


def mul_vec(m, x):
    return [sum(a & b for a, b in zip(row, x)) % 2 for row in m]


# ─── the three codes ────────────────────────────────────────────────────────

RM13 = [
    [1, 1, 1, 1, 1, 1, 1, 1],
    [0, 0, 0, 0, 1, 1, 1, 1],
    [0, 0, 1, 1, 0, 0, 1, 1],
    [0, 1, 0, 1, 0, 1, 0, 1],
]
H_MATRICES = {
    "plain": [[1 if i == j else 0 for j in range(N)] for i in range(N)],
    "parity": [[1] * N],
    "rm13": RM13,
}


def code(code_id):
    if code_id not in CODE_IDS:
        raise GameError("Unknown construction.")
    h = H_MATRICES[code_id]
    return {"id": code_id, "n": N, "k": len(h), "H": h, "G": nullspace(h, N)}


def encode(c, secret, random_bit):
    """A uniformly random word x with H x = secret: one solution plus a random codeword."""
    x = solve(c["H"], secret, c["n"])
    for g in c["G"]:
        if random_bit():
            x = [a ^ b for a, b in zip(x, g)]
    return x


def leakage(c, seen):
    """Secret bits Eve learns from the positions in seen: |E| - rank(G_E)."""
    if not seen:
        return 0
    g_e = [[row[j] for j in seen] for row in c["G"]]
    return len(seen) - rank(g_e)


def best_success(code_id, eps=EPS):
    """Exact best success probability: the average over erasure patterns of 2^-(k - leakage)."""
    c = code(code_id)
    total = 0.0
    for mask in range(1 << N):
        seen = [j for j in range(N) if mask >> (N - 1 - j) & 1]
        p = (1 - eps) ** len(seen) * eps ** (N - len(seen))
        total += p * 2.0 ** -(c["k"] - leakage(c, seen))
    return total


# ─── one game ───────────────────────────────────────────────────────────────

def draw_game(code_id, random_bytes):
    """Secret, sent word and Eve's view, drawn from random_bytes as the page does."""
    c = code(code_id)
    length = 4 * (c["k"] + len(c["G"]) + c["n"])
    words = random_bytes(length)
    if not isinstance(words, (bytes, bytearray)) or len(words) != length:
        raise GameError("Random source returned an invalid byte string.")
    at = [0]

    def draw():
        value = int.from_bytes(bytes(words[at[0]:at[0] + 4]), "big")
        at[0] += 4
        return value / 2**32

    secret = [1 if draw() < 0.5 else 0 for _ in range(c["k"])]
    sent = encode(c, secret, lambda: 1 if draw() < 0.5 else 0)
    view = [None if draw() < EPS else b for b in sent]
    return c, secret, sent, view


class EveGame:
    """One game with a one-call, sticky-failure oracle.

    Your program never receives this object: run_game.py gives it an oracle
    with the method observe and nothing else, as the page does.
    """

    def __init__(self, code_id="plain", random_bytes=None):
        self._code, self._secret, self._sent, self._view = draw_game(code_id, random_bytes or secrets.token_bytes)
        self._used = False
        self._closed = False
        self._failure = None

    def _fail(self, error):
        if self._failure is None:
            self._failure = error if isinstance(error, GameError) else GameError(str(error))
        raise self._failure

    def _check_open(self):
        if self._failure is not None:
            raise self._failure
        if self._closed:
            raise GameError(CLOSED_MESSAGE)

    def observe(self, argument=None):
        """observe() -> dict: the public matrix and Eve's view (None where erased). Once per game."""
        self._check_open()
        try:
            # oracle.observe() reaches the game as an empty list, as on the page.
            if argument is not None and argument != []:
                raise GameError(ARGS_MESSAGE)
            if self._used:
                raise GameError(ONCE_MESSAGE)
            self._used = True
        except Exception as error:
            return self._fail(error)
        c = self._code
        return {"code": c["id"], "n": c["n"], "k": c["k"], "H": [list(row) for row in c["H"]], "view": list(self._view)}

    def finish(self, answer):
        """Score the answer once: True when every bit equals the secret."""
        self._check_open()
        k = self._code["k"]
        if type(answer) not in (list, tuple) or len(answer) != k or any(type(b) is not int or b not in (0, 1) for b in answer):
            self._fail(GameError(return_message(k)))
        self._closed = True
        return list(answer) == self._secret


def fixture_result(case):
    """Run one shared deterministic fixture: the game drawn from the given bytes."""
    data = bytes.fromhex(case["bytes"])
    _, secret, sent, view = draw_game(case["code"], lambda length: data[:length] if len(data) == length else b"")
    return {"secret": secret, "sent": sent, "view": view}
