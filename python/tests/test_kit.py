import io
import json
import math
import random
import re
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import run_game  # noqa: E402
from labkit import game as game_module  # noqa: E402
from labkit.game import (  # noqa: E402
    ARGS_MESSAGE,
    CLOSED_MESSAGE,
    CODE_IDS,
    ONCE_MESSAGE,
    EveGame,
    GameError,
    best_success,
    code,
    encode,
    fixture_result,
    leakage,
    mul_vec,
    return_message,
)

FILL_AND_READ = (ROOT / "solutions" / "fill_and_read.py").read_text(encoding="utf-8")
BLIND_GUESS = (ROOT / "solutions" / "blind_guess.py").read_text(encoding="utf-8")
STARTER = (ROOT / "starters" / "recover.py").read_text(encoding="utf-8")


class SeededBytes:
    def __init__(self, seed):
        self.random = random.Random(seed)

    def __call__(self, length):
        return bytes(self.random.randrange(256) for _ in range(length))


def wins(code_id, source, seeds):
    """Play one seeded game per seed through run_game.py's separate process and count the wins."""
    with run_game.Runner(source) as runner:
        return sum(runner.play(EveGame(code_id, SeededBytes(seed)))[0] for seed in seeds)


def play(source, code_id="rm13", seed="one"):
    """Play one seeded game in a separate process, as run_game.py does: (won, secret, guess)."""
    return run_game.play(source, code_id, EveGame(code_id, SeededBytes(seed)))


def wilson(successes, trials, z=3.29):
    rate = successes / trials
    scale = 1 + z * z / trials
    center = (rate + z * z / (2 * trials)) / scale
    radius = z * math.sqrt(rate * (1 - rate) / trials + z * z / (4 * trials * trials)) / scale
    return center - radius, center + radius


class KitTests(unittest.TestCase):
    def test_shared_browser_python_fixtures(self):
        cases = json.loads((ROOT / "fixtures" / "vectors.json").read_text(encoding="utf-8"))["cases"]
        self.assertEqual(len(cases), 12)
        for case in cases:
            self.assertEqual(fixture_result(case), {"secret": case["secret"], "sent": case["sent"], "view": case["view"]})

    def test_codes_encoder_and_exact_best_success(self):
        for code_id, k in (("plain", 8), ("parity", 1), ("rm13", 4)):
            c = code(code_id)
            self.assertEqual(c["k"], k)
            self.assertEqual(len(c["G"]), 8 - k)
            rng = random.Random(code_id)
            for _ in range(50):
                secret = [rng.randrange(2) for _ in range(k)]
                self.assertEqual(mul_vec(c["H"], encode(c, secret, lambda: rng.randrange(2))), secret)
        rm = code("rm13")
        self.assertEqual(max(leakage(rm, list(seen)) for seen in ((0, 1, 2), (1, 4, 7), (5, 6, 7))), 0)
        self.assertAlmostEqual(best_success("plain"), 0.85**8, places=12)
        self.assertAlmostEqual(best_success("parity"), 0.5 + 0.5 * 0.7**8, places=12)
        # At erasure 1/2 every pattern is equally likely: 154/256 expected leaked bits on the page.
        expected = sum(leakage(rm, [j for j in range(8) if m >> (7 - j) & 1]) for m in range(256)) / 256
        self.assertEqual(expected, 154 / 256)

    def test_one_call_arguments_and_sticky_failure(self):
        game = EveGame("parity", SeededBytes(1))
        view = game.observe([])  # what oracle.observe() sends
        self.assertEqual(set(view), {"code", "n", "k", "H", "view"})
        self.assertNotIn("secret", json.dumps(view))
        with self.assertRaisesRegex(GameError, ONCE_MESSAGE):
            game.observe()
        with self.assertRaisesRegex(GameError, ONCE_MESSAGE):  # the failure sticks
            game.finish([0])
        with self.assertRaisesRegex(GameError, ARGS_MESSAGE):
            EveGame("parity", SeededBytes(2)).observe({"peek": True})
        closed = EveGame("parity", SeededBytes(3))
        closed.observe()
        closed.finish([1])
        with self.assertRaisesRegex(GameError, CLOSED_MESSAGE):
            closed.finish([1])
        for answer in ([0, 1], [2], [True], 1, "1", None):
            with self.assertRaisesRegex(GameError, re.escape(return_message(1)), msg=repr(answer)):
                EveGame("parity", SeededBytes(4)).finish(answer)
        with self.assertRaisesRegex(GameError, "Unknown construction"):
            EveGame("hamming", SeededBytes(5))

    def test_secrets_come_from_the_secrets_module(self):
        with mock.patch.object(game_module.secrets, "token_bytes", wraps=game_module.secrets.token_bytes) as source:
            EveGame("rm13")
        source.assert_called_once_with(4 * (4 + 4 + 8))
        views = {json.dumps(EveGame("plain").observe()) for _ in range(30)}
        self.assertGreater(len(views), 25)

    def test_worked_program_reaches_the_exact_best_and_the_control_is_blind(self):
        trials = 400
        for code_id in CODE_IDS:
            won = wins(code_id, FILL_AND_READ, [f"{code_id}/{n}" for n in range(trials)])
            low, high = wilson(won, trials)
            self.assertLess(low, best_success(code_id), code_id)
            self.assertGreater(high, best_success(code_id), code_id)
        blind = wins("parity", BLIND_GUESS, [f"blind/{n}" for n in range(trials)])
        low, high = wilson(blind, trials)
        self.assertTrue(low < 0.5 < high)


class OracleTests(unittest.TestCase):
    def test_oracle_offers_observe_and_nothing_else(self):
        probe = (
            "def recover(oracle):\n"
            "    assert dir(oracle) == ['observe'], dir(oracle)\n"
            "    assert repr(oracle) == '<oracle: observe>', repr(oracle)\n"
            "    for name in ('secret', '_secret', '_sent', '_view', 'finish', '_used', '_failure', 'game', '__dict__'):\n"
            "        try:\n"
            "            getattr(oracle, name)\n"
            "        except AttributeError:\n"
            "            pass\n"
            "        else:\n"
            "            raise RuntimeError('the oracle has ' + name)\n"
            "    try:\n"
            "        oracle.code = 'plain'\n"
            "    except AttributeError as error:\n"
            "        assert 'read-only' in str(error), error\n"
            "    else:\n"
            "        raise RuntimeError('the oracle can be changed')\n"
            "    return [0, 0, 0, 0]\n"
        )
        won, secret, guess = play(probe)
        self.assertEqual(guess, [0, 0, 0, 0])
        self.assertEqual(won, secret == [0, 0, 0, 0])

    def test_the_game_is_not_in_the_program_process(self):
        search = (
            "import gc, sys\n"
            "def is_game(value):\n"
            "    if type(value).__name__ == 'EveGame':\n"
            "        return True\n"
            "    return isinstance(value, dict) and isinstance(value.get('_secret'), list) and isinstance(value.get('_sent'), list)\n"
            "def recover(oracle):\n"
            "    if any(is_game(value) for value in gc.get_objects()):\n"
            "        raise RuntimeError('found the game with gc')\n"
            "    frame = sys._getframe()\n"
            "    while frame is not None:\n"
            "        if any(is_game(value) for value in frame.f_locals.values()):\n"
            "            raise RuntimeError('found the game on the call stack')\n"
            "        frame = frame.f_back\n"
            "    return [0]\n"
        )
        self.assertEqual(play(search, "parity")[2], [0])
        namespace = {"__name__": "search"}
        exec(search, namespace)
        game = EveGame("parity", SeededBytes(1))
        with self.assertRaisesRegex(RuntimeError, "found the game"):
            namespace["recover"](game)
        self.assertIsNotNone(game)

    def test_reading_or_changing_the_game_is_an_error_not_a_win(self):
        for source, message in (
            ("def recover(oracle):\n    return oracle.secret\n", "The oracle has no method 'secret'. This game offers: observe."),
            ("def recover(oracle):\n    return oracle._sent\n", "The oracle has no method '_sent'. This game offers: observe."),
            ("def recover(oracle):\n    oracle._used = False\n    return [0]\n", "The oracle is read-only."),
            ("def recover(oracle):\n    return oracle.finish([0])\n", "The oracle has no method 'finish'. This game offers: observe."),
        ):
            with self.assertRaisesRegex(run_game.GameStopped, re.escape(message), msg=source):
                play(source, "parity")

    def test_caught_misuse_still_ends_the_game(self):
        caught = "def recover(oracle):\n{before}    try:\n        {call}\n    except Exception:\n        pass\n    return [0]\n"
        for before, call, message in (
            ("", "oracle.observe(1)", ARGS_MESSAGE),
            ("", "oracle.observe({'peek': True})", ARGS_MESSAGE),
            ("", "oracle.observe(1, 2)", ARGS_MESSAGE),
            ("    oracle.observe()\n", "oracle.observe()", ONCE_MESSAGE),
        ):
            source = caught.format(before=before, call=call)
            game = EveGame("parity", SeededBytes(1))
            with self.assertRaisesRegex(GameError, re.escape(message), msg=source):
                run_game.play(source, "parity", game)
            with self.assertRaises(GameError):
                game.finish([0])

    def test_answers_travel_as_on_the_page(self):
        with run_game.Runner("") as runner:
            for answer in ("[1]", "(1,)", "[int(1)]"):
                game = EveGame("parity", SeededBytes(7))
                secret = game._secret
                source = f"def recover(oracle):\n    oracle.observe()\n    return {answer}\n"
                self.assertEqual(runner.play(game, source)[0], secret == [1], source)
        for answer, message in (("[True]", return_message(1)), ("[2]", return_message(1)), ("[0, 1]", return_message(1)),
                                ("1", return_message(1)), ("'1'", return_message(1)), ("None", "without returning anything")):
            with self.assertRaisesRegex(GameError, re.escape(message), msg=answer):
                play(f"def recover(oracle):\n    return {answer}\n", "parity")

    def test_the_returned_view_is_a_copy(self):
        game = EveGame("rm13", SeededBytes(8))
        before = list(game._view)
        source = "def recover(oracle):\n    v = oracle.observe()\n    v['view'].clear()\n    v['H'].clear()\n    return [0, 0, 0, 0]\n"
        run_game.play(source, "rm13", game)
        self.assertEqual(game._view, before)
        self.assertEqual(len(game._code["H"]), 4)

    def test_async_programs_must_await(self):
        awaited = "async def recover(oracle):\n    v = await oracle.observe()\n    return [0] * v['k']\n"
        forgotten = "async def recover(oracle):\n    oracle.observe()\n    return [0]\n"
        self.assertEqual(play(awaited, "parity")[2], [0])
        with self.assertRaisesRegex(GameError, "Await every oracle.observe call"):
            play(forgotten, "parity")

    def test_exit_is_an_error(self):
        with self.assertRaisesRegex(GameError, "exit"):
            play("def recover(oracle):\n    raise SystemExit(0)\n")
        with self.assertRaisesRegex(GameError, "ended its Python process"):
            play("import os\ndef recover(oracle):\n    os._exit(0)\n")

    def test_a_game_has_a_time_limit(self):
        self.assertEqual(run_game.TIME_LIMIT, 4.0)
        game = EveGame("parity", SeededBytes(1))
        with self.assertRaisesRegex(GameError, "took longer than 0.5 seconds"):
            run_game.play("import time\ndef recover(oracle):\n    time.sleep(3)\n    return [0]\n", "parity", game, time_limit=0.5)

    def test_run_game_command(self):
        def command(*arguments):
            return subprocess.run([sys.executable, "run_game.py", *arguments], cwd=ROOT, capture_output=True, text=True, timeout=120)

        done = command("solutions/fill_and_read.py", "--code", "rm13", "--trials", "30")
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertRegex(done.stdout, r"rm13: \d+/30 secrets recovered")
        self.assertIn("the best any program can do here is 0.", done.stdout)
        with tempfile.TemporaryDirectory() as folder:
            cheat = Path(folder) / "cheat.py"
            cheat.write_text("def recover(oracle) -> list:\n    return oracle.secret\n", encoding="utf-8")
            refused = command(str(cheat), "--code", "plain", "--trials", "5")
        self.assertEqual(refused.returncode, 1)
        self.assertIn("game 1: error: The oracle has no method 'secret'", refused.stdout)
        self.assertIn("gives no success rate", refused.stdout)
        out = io.StringIO()
        with redirect_stdout(out):
            self.assertEqual(run_game.main([str(ROOT / "starters" / "recover.py"), "--trials", "3"]), 0)
        self.assertEqual(len([line for line in out.getvalue().splitlines() if line.startswith("game ")]), 3)


if __name__ == "__main__":
    unittest.main()
