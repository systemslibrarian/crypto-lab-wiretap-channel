"""Public constructor and shared fixture adapter."""

from labkit.game import EveGame, best_success, fixture_result


def create_game(code="plain", random_bytes=None):
    """Create one fresh wiretap game: you play Eve."""
    return EveGame(code) if random_bytes is None else EveGame(code, random_bytes)


__all__ = ["create_game", "best_success", "fixture_result"]
