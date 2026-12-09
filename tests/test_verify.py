# Graduate check by recomputing the pool address (spec 02).
# Fixtures were taken from real migration transactions on 2026-12-09.
import json

import pytest

from conftest import load, ROOT
from config import WSOL
from verify import is_pumpswap_graduate, pumpswap_expected_pool, is_damm_v2_graduate, damm_v2_graduate_config

PUMP = load("pumpswap_graduates.json")
DAMM = load("damm_v2_graduates.json")
CONFIGS = json.loads((ROOT / "data/reference/dbc_configs.json").read_text())["configs"]


@pytest.mark.parametrize("g", PUMP["graduates_sol"], ids=lambda g: g["pool"][:8])
def test_pumpswap_sol_graduates_match(g):
    assert g["quote"] == WSOL
    assert pumpswap_expected_pool(g["base"]) == g["pool"]
    assert is_pumpswap_graduate(g["pool"], g["base"])


@pytest.mark.parametrize("g", PUMP["graduates_non_sol"], ids=lambda g: g["pool"][:8])
def test_pumpswap_non_sol_graduates_are_not_covered(g):
    assert not is_pumpswap_graduate(g["pool"], g["base"], g["quote"])


@pytest.mark.parametrize("g", PUMP["non_graduates"], ids=lambda g: g["pool"][:8])
def test_pumpswap_non_graduates_fail(g):
    assert not is_pumpswap_graduate(g["pool"], g["base"])


def test_seven_dbc_configs():
    assert len(CONFIGS) == 7


@pytest.mark.parametrize("g", DAMM["graduates"], ids=lambda g: g["pool"][:8])
def test_damm_v2_graduates_match_their_config(g):
    assert damm_v2_graduate_config(g["pool"], g["mint_a"], g["mint_b"], CONFIGS) == g["config"]
    # Mint order must not matter
    assert damm_v2_graduate_config(g["pool"], g["mint_b"], g["mint_a"], CONFIGS) == g["config"]
    assert is_damm_v2_graduate(g["pool"], g["mint_a"], g["mint_b"], CONFIGS) == g["sol"]


@pytest.mark.parametrize("g", DAMM["non_graduates"], ids=lambda g: g["pool"][:8])
def test_damm_v2_direct_pools_fail(g):
    assert not is_damm_v2_graduate(g["pool"], g["mint_a"], g["mint_b"], CONFIGS)


# Parsers, on real migration transactions (2026-12-08/09)
from graduates import parse_pump_migration, parse_dbc_migration, sample, address_hash

TXS = load("migration_transactions.json")


def test_parse_pump_migration():
    rows = parse_pump_migration(TXS["transactions"]["pump_migration"])
    exp = TXS["expected"]["pump_migration"]
    assert [(r["pool"], r["base"], r["quote"]) for r in rows] == [(exp["pool"], exp["base"], WSOL)]


def test_already_migrated_noop_is_ignored():
    assert parse_pump_migration(TXS["transactions"]["pump_already_migrated"]) == []


@pytest.mark.parametrize("kind", [k for k in ("dbc_dynamic", "dbc_static") if k in TXS["expected"]])
def test_parse_dbc_migration(kind):
    rows = parse_dbc_migration(TXS["transactions"][kind])
    exp = TXS["expected"][kind]
    assert [(r["pool"], r["config"]) for r in rows] == [(exp["pool"], exp["config"])]
    assert parse_pump_migration(TXS["transactions"][kind]) == []


def test_sample_two_per_hour_by_hash():
    pools = [{"pool": f"P{i}", "block_time": 3600 * (i % 3) + i} for i in range(10)]
    picked = sample(pools)
    assert len(picked) == 6
    for h in range(3):
        hour = [p for p in pools if p["block_time"] // 3600 == h]
        want = sorted(hour, key=lambda p: address_hash(p["pool"]))[:2]
        assert [p["pool"] for p in picked if p["block_time"] // 3600 == h] == [p["pool"] for p in want]


def test_sample_short_hour_is_not_topped_up():
    assert len(sample([{"pool": "A", "block_time": 0}])) == 1
