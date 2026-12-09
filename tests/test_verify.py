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
