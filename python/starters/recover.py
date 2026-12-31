def recover(oracle) -> list:
    v = oracle.observe()
    # v["H"]: the public k x n matrix (a list of rows of 0s and 1s).
    # v["view"]: the n bits Eve received; None where her channel erased one.
    # v["k"], v["n"]: the secret length and the word length.
    # The secret is s = H x, computed mod 2, for the word x Alice sent.
    # TODO: return your guess at s, a list of k bits.
    return [0] * v["k"]
