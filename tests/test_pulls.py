# Pull share (spec 03, ADR 0004). Vault fixtures are real removals.
import pytest

from conftest import load
from config import WSOL
from pulls import sol_vault, pull_share, pull_metrics

REMOVALS = load("removal_vaults.json")["removals"]


def fake_tx(balances, err=None):
    keys = [{"pubkey": "Other1111111111111111111111111111111111111"}] + [{"pubkey": a} for a, _, _ in balances]
    pre = [{"accountIndex": i + 1, "mint": WSOL, "uiTokenAmount": {"amount": str(p)}} for i, (_, p, _) in enumerate(balances)]
    post = [{"accountIndex": i + 1, "mint": WSOL, "uiTokenAmount": {"amount": str(q)}}
            for i, (_, _, q) in enumerate(balances) if q is not None]
    return {"transaction": {"message": {"accountKeys": keys}},
            "meta": {"err": err, "preTokenBalances": pre, "postTokenBalances": post}}


@pytest.mark.parametrize("r", REMOVALS, ids=lambda r: r["venue"][:5] + r["pool"][:6])
def test_vault_is_the_account_that_lost_the_removed_sol(r):
    vault = sol_vault(r["venue"], r["pool"])
    tx = fake_tx([(w["acct"], int(w["pre"]), int(w["post"])) for w in r["wsol"]])
    share, reason = pull_share(tx, vault)
    assert reason is None
    w = next(w for w in r["wsol"] if w["acct"] == vault)
    removed = int(w["pre"]) - int(w["post"])
    assert removed == round(float(r["quote_amt"]) * 1e9)
    assert share == pytest.approx(removed / int(w["pre"]))


def test_missing_vault_and_empty_pre():
    assert pull_share(fake_tx([("A" * 43, 5, 1)]), "B" * 43) == (None, "vault_not_found")
    assert pull_share(fake_tx([("A" * 43, 0, 0)]), "A" * 43) == (None, "vault_not_found")
    assert pull_share(None, "A") == (None, "tx_not_found")
    assert pull_share(fake_tx([("A" * 43, 5, 1)], err={"x": 1}), "A" * 43) == (None, "tx_failed")


def test_closed_vault_counts_as_full_pull():
    assert pull_share(fake_tx([("A" * 43, 100, None)]), "A" * 43) == (1.0, None)


def s(minutes, share, wallet="W"):
    t = f"2026-12-01T00:{minutes:02d}:00Z" if minutes < 60 else f"2026-12-01T{minutes // 60:02d}:{minutes % 60:02d}:00Z"
    return {"tx_hash": f"t{minutes}", "block_timestamp": t, "wallet": wallet, "volume_in_usd": 1.0,
            "pull_share": share, "reason": None if share is not None else "vault_not_found"}


def test_pull_metrics_thresholds_and_windows():
    created, now = "2026-12-01T00:00:00Z", "2026-12-03T00:00:00Z"
    m = pull_metrics([s(10, 0.3), s(90, 0.6, "X"), s(100, None)], created, now)
    assert m["removals_any"] == 3 and m["pull_shares_unknown"] == 1
    assert m["pull_25"] and m["pull_50"] and not m["pull_90"]
    assert m["first_pull_min"] == 90 and m["first_pull_wallet"] == "X"
    assert m["pulled_within_1h"] is False and m["pulled_within_24h"] is True


def test_young_pool_window_is_blank():
    m = pull_metrics([s(10, 0.9)], "2026-12-01T00:00:00Z", "2026-12-01T00:30:00Z")
    assert m["pulled_within_1h"] is None and m["pulled_within_24h"] is None


def test_no_removals():
    m = pull_metrics([], "2026-12-01T00:00:00Z", "2026-12-03T00:00:00Z")
    assert m["removals_any"] == 0 and not m["pull_50"] and m["max_pull_share"] is None
    assert m["pulled_within_24h"] is False


def test_in_horizon_keeps_only_the_first_30_days():
    from datetime import datetime, timezone
    from pulls import in_horizon
    created = datetime(2026, 11, 9, 12, 0, tzinfo=timezone.utc)
    ev = lambda ts: {"attributes": {"kind": "remove", "block_timestamp": ts}}
    events = [ev("2026-11-09T12:05:00Z"),      # minutes after graduating
              ev("2026-12-09T11:59:59Z"),      # last second of day 30
              ev("2026-12-09T12:00:00Z"),      # day 30 ends: outside
              ev("2026-12-09T20:06:09Z"),      # the 2026-12-09 dust sweep
              ev(None)]                        # no time: dropped
    kept = in_horizon(events, created)
    assert [e["attributes"]["block_timestamp"] for e in kept] == [
        "2026-11-09T12:05:00Z", "2026-12-09T11:59:59Z"]
    assert in_horizon(None, created) is None
    assert in_horizon([], created) == []


def test_any_removal_ignores_dust_but_not_unknown_shares():
    created, now = "2026-12-01T00:00:00Z", "2026-12-03T00:00:00Z"
    # The 2026-12-09 sweep: shares of 0. Below 1% never counts; exactly 1% does.
    m = pull_metrics([s(10, 0.0), s(20, 0.0099)], created, now)
    assert m["removals_any"] == 2 and m["removals_material"] == 0
    m = pull_metrics([s(10, 0.0), s(20, 0.01), s(30, None)], created, now)
    assert m["removals_any"] == 3 and m["removals_material"] == 2
    assert pull_metrics([], created, now)["removals_material"] == 0


# Split pulls (ADR 0012): one wallet, several transactions within an hour
def test_split_pull_compounds_one_wallets_removals():
    from pulls import max_split_share
    # 30% then 30% of what is left: 1 - 0.7 * 0.7 = 51%
    assert max_split_share([s(0, 0.3), s(20, 0.3)]) == pytest.approx(0.51)
    m = pull_metrics([s(0, 0.3), s(20, 0.3)], "2026-12-01T00:00:00Z", "2026-12-03T00:00:00Z")
    assert not m["pull_50"] and m["pull_50_split"] and m["pull_50_split_only"]
    assert m["max_split_share"] == pytest.approx(0.51)


def test_split_pull_needs_one_wallet_and_one_hour():
    from pulls import max_split_share
    assert max_split_share([s(0, 0.3), s(20, 0.3, "Other")]) is None        # two wallets
    assert max_split_share([s(0, 0.3), s(61, 0.3)]) is None                 # 61 minutes apart
    assert max_split_share([s(0, 0.3), s(60, 0.3)]) == pytest.approx(0.51)  # exactly an hour counts
    assert max_split_share([s(0, 0.4)]) is None                             # one transaction is not a split
    assert max_split_share([s(0, 0.3), s(20, None)]) is None                # unknown shares are left out


def test_split_pull_takes_the_best_window():
    from pulls import max_split_share
    # From 0 min the 90-minute removal is out of reach (1 - 0.9*0.8*0.8 = 42%);
    # from 30 min it is exactly an hour away (1 - 0.8*0.8*0.4 = 74%), the best
    got = max_split_share([s(0, 0.1), s(30, 0.2), s(50, 0.2), s(90, 0.6)])
    assert got == pytest.approx(1 - 0.8 * 0.8 * 0.4)
    m = pull_metrics([s(0, 0.1), s(30, 0.2), s(50, 0.2), s(90, 0.6)], "2026-12-01T00:00:00Z", "2026-12-03T00:00:00Z")
    assert m["pull_50"] and m["pull_50_split"] and not m["pull_50_split_only"]


def test_no_split_without_removals():
    m = pull_metrics([], "2026-12-01T00:00:00Z", "2026-12-03T00:00:00Z")
    assert m["max_split_share"] is None and not m["pull_50_split"] and not m["pull_50_split_only"]
