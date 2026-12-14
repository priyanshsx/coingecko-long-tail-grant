#--------------------------------------------------------------#
# pulls.py
# Pull share per removal transaction (spec 03, ADR 0004).
#
#   pull share = (SOL in the pool's SOL vault before the transaction
#                 - SOL after) / SOL before
#
# A pull is a share of at least PULL_SHARE (0.50); 0.25 and 0.90 are
# also reported. Each transaction stands on its own; split pulls (one
# wallet, several transactions within an hour, ADR 0012) are reported
# beside them and never change what counts as a pull.
#
# The pool's SOL vault (confirmed on real removals, 2026-12-09,
# tests/fixtures/removal_vaults.json):
#   PumpSwap  the pool's wSOL associated token account (owner = pool)
#   DAMM v2   PDA(["token_vault", wSOL, pool]); its owner is the DAMM v2
#             pool authority shared by every pool, so owner is no test
#--------------------------------------------------------------#

# Imports libraries
import pandas as pd
from solders.pubkey import Pubkey

from datetime import timedelta

from config import (WSOL, DAMM_V2_PROGRAM, PULL_SHARE, PULL_SHARE_SENSITIVITY,
                    PULL_WINDOWS_MIN, HORIZON_DAYS, ANY_REMOVAL_MIN_SHARE, SPLIT_WINDOW_MIN)
from discover import parse_ts
#--------------------------------------------------------------#

_TOKEN_PROGRAM = Pubkey.from_string("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")
_ATA_PROGRAM = Pubkey.from_string("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL")
_WSOL = Pubkey.from_string(WSOL)
_DAMM_V2 = Pubkey.from_string(DAMM_V2_PROGRAM)
#--------------------------------------------------------------#

# The pool's SOL vault address, by venue
def sol_vault(venue, pool):
    p = Pubkey.from_string(pool)
    if venue == "pumpswap":
        addr, _ = Pubkey.find_program_address(
            [bytes(p), bytes(_TOKEN_PROGRAM), bytes(_WSOL)], _ATA_PROGRAM)
    elif venue == "meteora-damm-v2":
        addr, _ = Pubkey.find_program_address([b"token_vault", bytes(_WSOL), bytes(p)], _DAMM_V2)
    else:
        raise ValueError(f"unknown venue {venue}")
    return str(addr)
#--------------------------------------------------------------#

def _account_keys(tx):
    keys = tx["transaction"]["message"]["accountKeys"]
    return [k["pubkey"] if isinstance(k, dict) else k for k in keys]


def _raw_amount(balances, index):
    for b in balances or []:
        if b.get("accountIndex") == index and b.get("mint") == WSOL:
            return int(b["uiTokenAmount"]["amount"])
    return None
#--------------------------------------------------------------#

# Pull share of one transaction for one vault.
# Returns (share, reason). share is None when it cannot be measured.
def pull_share(tx, vault):
    if not tx:
        return None, "tx_not_found"
    if (tx.get("meta") or {}).get("err") is not None:
        return None, "tx_failed"

    keys = _account_keys(tx)
    if vault not in keys:
        return None, "vault_not_found"
    i = keys.index(vault)

    pre = _raw_amount(tx["meta"].get("preTokenBalances"), i)
    post = _raw_amount(tx["meta"].get("postTokenBalances"), i)
    if not pre:
        return None, "vault_not_found"
    # A closed vault has no post balance: everything left
    post = post or 0
    return max(0.0, (pre - post) / pre), None
#--------------------------------------------------------------#

# Liquidity events inside the study horizon: from graduation up to (not
# including) day HORIZON_DAYS. Removals after day 30 are outside the study,
# like every other figure (decided 2026-12-10, after a sweep of dust removals
# from 49 long-dead pools on 2026-12-09). Events without a time are dropped.
def in_horizon(events, created, now=None):
    if events is None:
        return None
    end = created + timedelta(days=HORIZON_DAYS)
    if now is not None:   # nothing after the measuring time (the freeze)
        end = min(end, now)
    out = []
    for e in events:
        t = parse_ts(e.get("attributes", e).get("block_timestamp"))
        if t is not None and t < end:
            out.append(e)
    return out
#--------------------------------------------------------------#

# Shares for every removal transaction of one pool.
# Several remove events in one transaction give one share.
def removal_shares(rpc, venue, pool, events):
    vault = sol_vault(venue, pool)
    rows = [e.get("attributes", e) for e in events or []]
    removes = [r for r in rows if r.get("kind") == "remove" and r.get("tx_hash")]

    by_tx = {}
    for r in sorted(removes, key=lambda r: r.get("block_timestamp") or ""):
        by_tx.setdefault(r["tx_hash"], r)

    out = []
    for tx_hash, r in by_tx.items():
        share, reason = pull_share(rpc.transaction(tx_hash), vault)
        out.append({
            "tx_hash": tx_hash,
            "block_timestamp": r.get("block_timestamp"),
            "wallet": r.get("tx_from_address"),
            "volume_in_usd": float(r.get("volume_in_usd") or 0),
            "pull_share": share,
            "reason": reason,
        })
    return out
#--------------------------------------------------------------#

# Split pulls (ADR 0012). For each wallet, its removals within
# SPLIT_WINDOW_MIN of one of them, compounded:
#
#   combined share = 1 - (1 - s1) x (1 - s2) x ...
#
# each s being that transaction's share of the SOL just before it, so this
# is the share of the pool's SOL they took together had nothing else
# changed the pool in between. Needs two or more transactions with a known
# share; None when no wallet has them.
def max_split_share(shares, window_min=SPLIT_WINDOW_MIN):
    by_wallet = {}
    for s in shares:
        t = parse_ts(s["block_timestamp"]) if s.get("block_timestamp") else None
        if s["pull_share"] is None or not s.get("wallet") or t is None:
            continue
        by_wallet.setdefault(s["wallet"], []).append((t, s["pull_share"]))

    window = timedelta(minutes=window_min)
    best = None
    for rows in by_wallet.values():
        rows.sort(key=lambda r: r[0])
        for i, (start, _) in enumerate(rows):
            kept, n = 1.0, 0
            for t, share in rows[i:]:
                if t - start > window:
                    break
                kept *= 1 - share
                n += 1
                if n >= 2:
                    best = max(best if best is not None else 0.0, 1 - kept)
    return best
#--------------------------------------------------------------#

def _key(threshold):
    return f"pull_{int(round(threshold * 100))}"


# Per-pool pull figures (spec 03). `shares` comes from removal_shares.
def pull_metrics(shares, created, now):
    created, now = pd.Timestamp(created), pd.Timestamp(now)
    age_min = (now - created) / pd.Timedelta(minutes=1)
    known = [s for s in shares if s["pull_share"] is not None]

    out = {
        "removals_any": len(shares),
        # Removals of at least 1% of the SOL, plus any whose share is unknown
        # (they can't be ruled out). This drives the study's "any removal".
        "removals_material": sum(s["pull_share"] is None or s["pull_share"] >= ANY_REMOVAL_MIN_SHARE
                                 for s in shares),
        "pull_shares_unknown": len(shares) - len(known),
        "max_pull_share": max((s["pull_share"] for s in known), default=None),
    }
    for t in PULL_SHARE_SENSITIVITY:
        out[_key(t)] = any(s["pull_share"] >= t for s in known)

    # Split pulls sit beside pulls; split-only is the loophole ADR 0012 shows
    split = max_split_share(shares)
    out["max_split_share"] = split
    out["pull_50_split"] = split is not None and split >= PULL_SHARE
    out["pull_50_split_only"] = out["pull_50_split"] and not out[_key(PULL_SHARE)]

    pulls = sorted((s for s in known if s["pull_share"] >= PULL_SHARE),
                   key=lambda s: s["block_timestamp"] or "")
    first_min = None
    if pulls:
        first_t = parse_ts(pulls[0]["block_timestamp"])
        first_min = (pd.Timestamp(first_t) - created) / pd.Timedelta(minutes=1) if first_t else None
        out["first_pull_wallet"] = pulls[0]["wallet"]
        out["pull_wallets"] = ";".join(sorted({s["wallet"] for s in pulls if s["wallet"]}))
    else:
        out["first_pull_wallet"] = None
        out["pull_wallets"] = ""
    out["first_pull_min"] = first_min

    # A window only counts once the pool is old enough to have lived through it
    for label, window_min in PULL_WINDOWS_MIN.items():
        if age_min < window_min:
            out[f"pulled_within_{label}"] = None
        else:
            out[f"pulled_within_{label}"] = first_min is not None and first_min <= window_min
    return out
#--------------------------------------------------------------#
