def recover(oracle) -> list:
    v = oracle.observe()
    # Any word that matches what Eve saw has a syndrome that is a possible secret,
    # and every possible secret is equally likely. So fill each erased bit
    # (None) with 0 and compute s = H x, one row of H at a time.
    x = [0 if b is None else b for b in v["view"]]
    return [sum(h & xi for h, xi in zip(row, x)) % 2 for row in v["H"]]
