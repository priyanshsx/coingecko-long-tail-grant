#--------------------------------------------------------------#
# verify.py
# Graduate check by recomputing the pool address (spec 02).
# Pure maths: no RPC call. A pool is a graduate if and only if its
# address equals the address the launchpad's migration would create.
#--------------------------------------------------------------#

# Imports libraries
import struct

from solders.pubkey import Pubkey

from config import (WSOL, PUMP_PROGRAM, PUMPSWAP_PROGRAM, DAMM_V2_PROGRAM)
#--------------------------------------------------------------#

_PUMP = Pubkey.from_string(PUMP_PROGRAM)
_PUMPSWAP = Pubkey.from_string(PUMPSWAP_PROGRAM)
_DAMM_V2 = Pubkey.from_string(DAMM_V2_PROGRAM)
_WSOL = Pubkey.from_string(WSOL)
#--------------------------------------------------------------#

# pump.fun → PumpSwap. The pool a SOL-quoted migration creates for `mint`.
def pumpswap_expected_pool(mint):
    m = Pubkey.from_string(mint)
    authority, _ = Pubkey.find_program_address([b"pool-authority", bytes(m)], _PUMP)
    pool, _ = Pubkey.find_program_address(
        [b"pool", struct.pack("<H", 0), bytes(authority), bytes(m), bytes(_WSOL)], _PUMPSWAP)
    return str(pool)


def is_pumpswap_graduate(pool, base_mint, quote_mint=WSOL):
    if quote_mint != WSOL:
        return False
    return pumpswap_expected_pool(base_mint) == pool
#--------------------------------------------------------------#

# Meteora DBC → DAMM v2. The pool a migration through `config` creates.
# Seeds order the two mints by their bytes, larger first.
def damm_v2_pool(config, mint_a, mint_b):
    a, b = Pubkey.from_string(mint_a), Pubkey.from_string(mint_b)
    first, second = (a, b) if bytes(a) > bytes(b) else (b, a)
    pool, _ = Pubkey.find_program_address(
        [b"pool", bytes(Pubkey.from_string(config)), bytes(first), bytes(second)], _DAMM_V2)
    return str(pool)


# Returns the matching config, or None. `configs` is the list of
# DBC-restricted DAMM v2 configs (data/reference/dbc_configs.json).
def damm_v2_graduate_config(pool, mint_a, mint_b, configs):
    for c in configs:
        if damm_v2_pool(c, mint_a, mint_b) == pool:
            return c
    return None


def is_damm_v2_graduate(pool, mint_a, mint_b, configs, sol_only=True):
    if sol_only and WSOL not in (mint_a, mint_b):
        return False
    return damm_v2_graduate_config(pool, mint_a, mint_b, configs) is not None
#--------------------------------------------------------------#
