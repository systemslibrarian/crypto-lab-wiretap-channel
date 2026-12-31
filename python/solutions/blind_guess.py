def recover(oracle) -> list:
    v = oracle.observe()
    # Ignore the view entirely: always answer all zeros.
    return [0] * v["k"]
