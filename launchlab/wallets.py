#--------------------------------------------------------------#
# wallets.py
# Labels for repeat-pull wallets (spec 04). Only wallets behind
# >= 50% pulls in REPEAT_PULL_MIN_POOLS or more sampled pools.
# Each gets one label, from the first rule that matches:
#
#   1 deployer      created the token of a pool it pulled from
#   2 router        the removal transaction calls a confirmed router
#                   program (data/reference/routers.json)
#   3 lp_bot        >= 3 add-then-remove cycles in ONE pool, with a
#                   median add-to-remove time <= 60 minutes
#   4 unclassified  none of the above
#
# Labels describe behaviour; the UI never passes moral judgement.
#--------------------------------------------------------------#

# Imports libraries
import json
import statistics
from collections import Counter

import pandas as pd

from config import (REFERENCE_DIR, REPEAT_PULL_MIN_POOLS, PULL_SHARE, PUMP_PROGRAM,
                    PUMPSWAP_PROGRAM, DAMM_V2_PROGRAM)
from discover import parse_ts
from pulls import in_horizon
#--------------------------------------------------------------#

LP_BOT_MIN_CYCLES = 3
LP_BOT_MAX_MEDIAN_MIN = 60

# Programs that are plumbing in almost every transaction, never routers
PLUMBING = {
    "ComputeBudget111111111111111111111111111111",
    "11111111111111111111111111111111",
    "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
    "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL",
    "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
    "Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo",
    PUMPSWAP_PROGRAM, DAMM_V2_PROGRAM, PUMP_PROGRAM,
}
#--------------------------------------------------------------#

def load_routers():
    f = REFERENCE_DIR / "routers.json"
    if not f.exists():
        return {}
    return {r["program"]: r["name"] for r in json.loads(f.read_text())["routers"]}


def top_level_programs(tx):
    if not tx:
        return set()
    return {ix.get("programId") for ix in tx["transaction"]["message"].get("instructions") or []}
#--------------------------------------------------------------#

# Add-then-remove cycles of one wallet in one pool: each add paired with
# the wallet's next remove after it. Returns the cycle lengths in minutes.
def cycles(events, wallet):
    rows = sorted((e for e in events if e.get("tx_from_address") == wallet),
                  key=lambda e: e.get("block_timestamp") or "")
    out, open_add = [], None
    for e in rows:
        t = parse_ts(e.get("block_timestamp"))
        if t is None:
            continue
        if e.get("kind") == "add":
            if open_add is None:
                open_add = t
        elif e.get("kind") == "remove" and open_add is not None:
            out.append((t - open_add).total_seconds() / 60)
            open_add = None
    return out


# Rule 3 on the wallet's events, pool by pool
def is_lp_bot(events_by_pool, wallet):
    for events in events_by_pool.values():
        c = cycles(events, wallet)
        if len(c) >= LP_BOT_MIN_CYCLES and statistics.median(c) <= LP_BOT_MAX_MEDIAN_MIN:
            return True
    return False
#--------------------------------------------------------------#

# One label per wallet. `creators` maps pool -> token creator wallet
# (None when unknown); `tx_programs` maps tx_hash -> top-level programs;
# `events_by_pool` maps pool -> that pool's liquidity event attributes.
def label(wallet, pulls, creators, tx_programs, routers, events_by_pool):
    if any(creators.get(p["pool"]) == wallet for p in pulls):
        return "deployer", "created the token of a pool it pulled from"
    for p in pulls:
        hit = tx_programs.get(p["tx_hash"], set()) & set(routers)
        if hit:
            return "router", f"removal calls {routers[sorted(hit)[0]]}"
    if is_lp_bot(events_by_pool, wallet):
        return "lp_bot", (f">= {LP_BOT_MIN_CYCLES} add-then-remove cycles in one pool, "
                          f"median <= {LP_BOT_MAX_MEDIAN_MIN} min")
    return "unclassified", "no rule matched"
#--------------------------------------------------------------#

# Token creator: fee payer of the oldest transaction on the mint, i.e.
# the transaction that created it. Pages are capped; None if not reached.
def token_creator(rpc, mint, max_pages=10):
    before, oldest = None, None
    for _ in range(max_pages):
        page = rpc.signatures(mint, before=before)
        if not page:
            break
        oldest = page[-1]
        before = oldest["signature"]
        if len(page) < 1000:
            tx = rpc.transaction(oldest["signature"])
            if not tx:
                return None
            keys = tx["transaction"]["message"]["accountKeys"]
            first = keys[0]
            return first["pubkey"] if isinstance(first, dict) else first
    return None
#--------------------------------------------------------------#

def label_wallets(rpc, cg, pools, removals, now=None):
    cols = ["wallet", "label", "rule", "pools_pulled", "pulled_usd", "first_pull", "last_pull",
            "example_pools"]
    if removals.empty or "pull_share" not in removals:
        return pd.DataFrame(columns=cols)

    # Graduates only: the non-graduate group never feeds wallet labels
    graduates = removals[removals["group"].isna()] if "group" in removals else removals
    pulls = graduates[pd.to_numeric(graduates["pull_share"], errors="coerce") >= PULL_SHARE]
    per_wallet = pulls.groupby("wallet")["pool"].nunique()
    repeat = per_wallet[per_wallet >= REPEAT_PULL_MIN_POOLS].index.tolist()
    if not repeat:
        return pd.DataFrame(columns=cols)

    routers = load_routers()
    mint_of = dict(zip(pools["pool"], pools["base_token"]))
    created_of = {p: parse_ts(c) for p, c in zip(pools["pool"], pools["created_at"])}
    rows, seen_programs = [], Counter()

    for wallet in repeat:
        mine = pulls[pulls["wallet"] == wallet].to_dict("records")
        pool_ids = sorted({p["pool"] for p in mine})
        creators = {p: token_creator(rpc, mint_of[p]) for p in pool_ids if p in mint_of}
        tx_programs = {p["tx_hash"]: top_level_programs(rpc.transaction(p["tx_hash"])) for p in mine}
        for progs in tx_programs.values():
            seen_programs.update(progs - PLUMBING)
        events_by_pool = {}
        for p in pool_ids:
            _, ev = cg.liquidity_events(p)
            ev = in_horizon(ev, created_of[p], now) if p in created_of else ev
            events_by_pool[p] = [e.get("attributes", e) for e in ev or []]

        lab, rule = label(wallet, mine, creators, tx_programs, routers, events_by_pool)
        times = sorted(p["block_timestamp"] for p in mine if p["block_timestamp"])
        rows.append({"wallet": wallet, "label": lab, "rule": rule, "pools_pulled": len(pool_ids),
                     "pulled_usd": sum(p["volume_in_usd"] for p in mine),
                     "first_pull": times[0] if times else None, "last_pull": times[-1] if times else None,
                     "example_pools": ";".join(pool_ids[:3])})

    # Programs seen in repeat-pull removals, for confirming the router list by hand
    REFERENCE_DIR.mkdir(parents=True, exist_ok=True)
    (REFERENCE_DIR / "router_candidates.json").write_text(json.dumps(
        {"note": "Top-level programs in repeat-pull removal transactions, other than plumbing "
                 "and the venues. Confirm each before adding it to routers.json.",
         "programs": seen_programs.most_common()}, indent=1) + "\n")
    return pd.DataFrame(rows, columns=cols).sort_values("pools_pulled", ascending=False)
#--------------------------------------------------------------#
