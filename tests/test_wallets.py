# Wallet labels (spec 04): rule order and the one-pool cycle rule
from wallets import label, cycles, is_lp_bot


def ev(kind, minute, wallet="W", day=1):
    return {"kind": kind, "tx_from_address": wallet,
            "block_timestamp": f"2026-12-{day:02d}T{minute // 60:02d}:{minute % 60:02d}:00Z"}


def pull(pool, tx="t"):
    return {"pool": pool, "tx_hash": tx}


def test_single_add_then_remove_is_not_lp_bot():
    assert not is_lp_bot({"P": [ev("add", 0), ev("remove", 5)]}, "W")


def test_three_cycles_spread_across_pools_is_not_lp_bot():
    by_pool = {p: [ev("add", 0), ev("remove", 5)] for p in ("A", "B", "C")}
    assert not is_lp_bot(by_pool, "W")


def test_three_fast_cycles_in_one_pool_is_lp_bot():
    e = [ev("add", 0), ev("remove", 10), ev("add", 20), ev("remove", 40), ev("add", 50), ev("remove", 100)]
    assert cycles(e, "W") == [10, 20, 50]
    assert is_lp_bot({"P": e}, "W")


def test_slow_cycles_are_not_lp_bot():
    e = [ev("add", 0), ev("remove", 100), ev("add", 200), ev("remove", 400), ev("add", 500), ev("remove", 700)]
    assert not is_lp_bot({"P": e}, "W")


def test_other_wallets_events_are_ignored():
    e = [ev("add", 0, "X"), ev("remove", 1, "W"), ev("add", 2, "X"), ev("remove", 3, "W")]
    assert cycles(e, "W") == []


def test_rule_order_deployer_before_router_before_bot():
    bot = {"P": [ev("add", 0), ev("remove", 1), ev("add", 2), ev("remove", 3), ev("add", 4), ev("remove", 5)]}
    routers = {"R111": "Some router"}
    progs = {"t": {"R111"}}
    assert label("W", [pull("P")], {"P": "W"}, progs, routers, bot)[0] == "deployer"
    assert label("W", [pull("P")], {"P": "Z"}, progs, routers, bot)[0] == "router"
    assert label("W", [pull("P")], {"P": None}, {}, routers, bot)[0] == "lp_bot"
    assert label("W", [pull("P")], {}, {}, routers, {"P": []})[0] == "unclassified"
