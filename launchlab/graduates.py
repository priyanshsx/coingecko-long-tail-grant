#--------------------------------------------------------------#
# graduates.py
# Builds the daily onchain list of graduates and draws the sample
# (spec 01 step 1-3, ADR 0002, ADR 0003).
#
#   pump.fun  every transaction on the migration account that contains
#             a PumpSwap create_pool CPI ("already migrated" no-ops do not)
#   Meteora   every transaction on a DBC-restricted DAMM v2 config that
#             contains a DAMM v2 initialize_pool CPI under DBC's
#             migration_damm_v2
#
# Every candidate is checked by recomputing its pool address (verify.py).
# SOL-quoted graduates are kept; others are counted as excluded_non_sol.
#
# Outputs, per venue and complete UTC day:
#   data/cache/graduates/<venue>/<day>.json      full list (git-ignored)
#   data/registry/graduates/<venue>/<day>.json   the sample, written once
#   data/processed/graduations_per_day.csv       counts
#
# Run from the repo root:
#   .venv/bin/python launchlab/graduates.py                  every missing day
#   .venv/bin/python launchlab/graduates.py --days 1         yesterday only
#--------------------------------------------------------------#

# Imports libraries
import argparse
import hashlib
import json
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pandas as pd

from config import (WSOL, PUMPSWAP_PROGRAM, PUMP_MIGRATION_ACCOUNT, DBC_PROGRAM,
                    DAMM_V2_PROGRAM, GRADUATES_DIR, CACHE_DIR, OUTPUT_DIR,
                    REFERENCE_DIR, GRADUATES_PER_HOUR, COHORT_DAYS, FREEZE_UTC)
from solana_rpc import SolanaRPC
from verify import is_pumpswap_graduate, damm_v2_graduate_config
#--------------------------------------------------------------#

# Anchor discriminators: sha256("global:<name>")[:8], confirmed on real
# transactions 2026-12-09
CREATE_POOL = bytes.fromhex("e992d18ecf6840bc")        # PumpSwap create_pool
INITIALIZE_POOL = bytes.fromhex("5fb40aac54aee828")    # DAMM v2 initialize_pool
INITIALIZE_POOL_DYNAMIC = bytes.fromhex("955248c5fdfc440f")  # DAMM v2 initialize_pool_with_dynamic_config
MIGRATION_DAMM_V2 = bytes.fromhex("9ca9e66735e45040")  # DBC migration_damm_v2

LIST_DIR = CACHE_DIR / "graduates"
VENUES = ["pumpswap", "meteora-damm-v2"]
#--------------------------------------------------------------#

_B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"


def b58decode(s):
    n = 0
    for c in s:
        n = n * 58 + _B58.index(c)
    body = n.to_bytes((n.bit_length() + 7) // 8, "big")
    return b"\0" * (len(s) - len(s.lstrip("1"))) + body


def _ix_is(ix, program, discriminator, n_accounts):
    return (ix.get("programId") == program and len(ix.get("accounts") or []) == n_accounts
            and ix.get("data") and b58decode(ix["data"])[:8] == discriminator)


def _all_instructions(tx):
    msg = tx["transaction"]["message"]
    yield from msg.get("instructions") or []
    for inner in (tx.get("meta") or {}).get("innerInstructions") or []:
        yield from inner.get("instructions") or []
#--------------------------------------------------------------#

# PumpSwap create_pool accounts: 0 pool, 2 creator, 3 base_mint, 4 quote_mint
def parse_pump_migration(tx):
    out = []
    for ix in _all_instructions(tx):
        if _ix_is(ix, PUMPSWAP_PROGRAM, CREATE_POOL, 18):
            a = ix["accounts"]
            out.append({"pool": a[0], "base": a[3], "quote": a[4]})
    return out


# DAMM v2 pool creation under DBC's migration_damm_v2. Two forms, both seen:
#   initialize_pool (20 accounts):        4 config, 6 pool, 8 token_a, 9 token_b
#   initialize_pool_with_dynamic_config   5 config, 7 pool, 9 token_a, 10 token_b
#   (21 accounts; config A8gMrE..., the busiest)
DAMM_CREATES = [(INITIALIZE_POOL, 20, (4, 6, 8, 9)),
                (INITIALIZE_POOL_DYNAMIC, 21, (5, 7, 9, 10))]


def parse_dbc_migration(tx):
    ixs = list(_all_instructions(tx))
    if not any(_ix_is(ix, DBC_PROGRAM, MIGRATION_DAMM_V2, len(ix.get("accounts") or []))
               for ix in ixs if ix.get("programId") == DBC_PROGRAM):
        return []
    out = []
    for ix in ixs:
        for disc, n, (ci, pi, ai, bi) in DAMM_CREATES:
            if _ix_is(ix, DAMM_V2_PROGRAM, disc, n):
                a = ix["accounts"]
                ma, mb = a[ai], a[bi]
                other = mb if ma == WSOL else ma
                quote = WSOL if WSOL in (ma, mb) else mb
                out.append({"pool": a[pi], "base": other, "quote": quote,
                            "mint_a": ma, "mint_b": mb, "config": a[ci]})
    return out
#--------------------------------------------------------------#

def day_bounds(day):
    start = datetime(day.year, day.month, day.day, tzinfo=timezone.utc)
    return int(start.timestamp()), int((start + timedelta(days=1)).timestamp())


# Every graduate on one venue whose migration landed in [since, until)
def scan(rpc, venue, since, until, configs, workers=8):
    accounts = [PUMP_MIGRATION_ACCOUNT] if venue == "pumpswap" else configs
    sigs = []
    for acct in accounts:
        sigs += [s for s in rpc.signatures_between(acct, since, until) if not s.get("err")]
    # A transaction can touch more than one config; keep one copy
    sigs = list({s["signature"]: s for s in sigs}.values())

    parse = parse_pump_migration if venue == "pumpswap" else parse_dbc_migration
    found, failed = [], []

    def one(s):
        tx = rpc.transaction(s["signature"])
        if tx is None or (tx.get("meta") or {}).get("err") is not None:
            return s, None
        return s, parse(tx)

    with ThreadPoolExecutor(workers) as pool:
        for s, rows in pool.map(one, sigs):
            if rows is None:
                failed.append(s["signature"])
                continue
            for r in rows:
                found.append({**r, "block_time": s["blockTime"], "signature": s["signature"]})

    return found, {"signatures": len(sigs), "tx_missing": len(failed)}
#--------------------------------------------------------------#

# Address check and quote filter. Returns (kept, counts, failures).
def classify(venue, found, configs):
    kept, failures = [], []
    counts = {"graduations": 0, "excluded_non_sol": 0, "failed_check": 0}
    seen = set()
    for g in sorted(found, key=lambda g: (g["block_time"], g["pool"])):
        if g["pool"] in seen:
            continue
        seen.add(g["pool"])
        counts["graduations"] += 1

        if g["quote"] != WSOL:
            counts["excluded_non_sol"] += 1
            continue

        if venue == "pumpswap":
            ok = is_pumpswap_graduate(g["pool"], g["base"])
        else:
            ok = damm_v2_graduate_config(g["pool"], g["mint_a"], g["mint_b"], configs) is not None
        if not ok:
            counts["failed_check"] += 1
            failures.append({**g, "reason": "address_rule_mismatch"})
            continue
        kept.append(g)
    return kept, counts, failures
#--------------------------------------------------------------#

def address_hash(pool):
    return hashlib.sha256(pool.encode()).hexdigest()


# ADR 0003: 2 per UTC hour, ascending SHA-256 of the base58 pool address;
# hours with fewer take what there is, no topping up
def sample(kept, per_hour=GRADUATES_PER_HOUR):
    by_hour = defaultdict(list)
    for g in kept:
        by_hour[g["block_time"] // 3600].append(g)
    out = []
    for hour in sorted(by_hour):
        out += sorted(by_hour[hour], key=lambda g: address_hash(g["pool"]))[:per_hour]
    return out
#--------------------------------------------------------------#

def load_configs():
    return json.loads((REFERENCE_DIR / "dbc_configs.json").read_text())["configs"]


def iso(t):
    return datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def sample_path(venue, day):
    return GRADUATES_DIR / venue / f"{day.isoformat()}.json"


# Classifies, samples and saves one venue-day from its scanned migrations.
# The sample file is written once and never rewritten.
def save_day(venue, day, found, scan_stats, configs):
    kept, counts, failures = classify(venue, found, configs)
    counts.update(scan_stats)
    picked = sample(kept)
    counts["sol_graduates"] = len(kept)
    counts["sampled"] = len(picked)

    for g in picked:
        g["created_at"] = iso(g["block_time"])
        g["address_sha256"] = address_hash(g["pool"])

    name = day.isoformat()
    list_file = LIST_DIR / venue / f"{name}.json"
    list_file.parent.mkdir(parents=True, exist_ok=True)
    list_file.write_text(json.dumps({"kept": kept, "failures": failures}))
    out = sample_path(venue, day)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({
        "venue": venue, "launch_date": name, "built_at": iso(int(datetime.now(timezone.utc).timestamp())),
        "counts": counts, "failures": failures, "sample": picked}, indent=1) + "\n")
    return counts


# Scans a venue once across every missing day, then saves each day
def build_days(rpc, venue, days, configs):
    missing = [d for d in days if not sample_path(venue, d).exists()]
    if not missing:
        return {}
    since, until = day_bounds(min(missing))[0], day_bounds(max(missing))[1]
    print(f"{venue}: scanning {len(missing)} days {min(missing)}..{max(missing)}", flush=True)
    found, stats = scan(rpc, venue, since, until, configs)

    per_day = defaultdict(list)
    for g in found:
        per_day[datetime.fromtimestamp(g["block_time"], timezone.utc).date()].append(g)
    print(f"{venue}: {stats['signatures']} signatures, {stats['tx_missing']} transactions missing", flush=True)

    out = {}
    for day in missing:
        out[day] = save_day(venue, day, per_day.get(day, []), {}, configs)
    return out
#--------------------------------------------------------------#

# Complete UTC launch days: COHORT_DAYS days ending the day before the
# freeze, cut at yesterday while the freeze is still ahead
def study_days(n=COHORT_DAYS, now=None):
    now = now or datetime.now(timezone.utc)
    freeze = datetime.fromisoformat(FREEZE_UTC.replace("Z", "+00:00"))
    last = (freeze - timedelta(days=1)).date()
    first = last - timedelta(days=n - 1)
    yesterday = (now - timedelta(days=1)).date()
    return [first + timedelta(days=i) for i in range(n) if first + timedelta(days=i) <= yesterday]


def write_counts():
    rows = []
    for venue in VENUES:
        for f in sorted((GRADUATES_DIR / venue).glob("*.json")):
            d = json.loads(f.read_text())
            rows.append({"venue": venue, "launch_date": d["launch_date"], **d["counts"]})
    if rows:
        OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
        pd.DataFrame(rows).to_csv(OUTPUT_DIR / "graduations_per_day.csv", index=False)
    return rows
#--------------------------------------------------------------#

def main():
    parser = argparse.ArgumentParser(description="Build onchain graduate lists and samples.")
    parser.add_argument("--days", type=int, help="only the latest N complete study days")
    parser.add_argument("--venue", choices=VENUES)
    args = parser.parse_args()

    rpc = SolanaRPC()
    configs = load_configs()
    days = study_days()
    if args.days:
        days = days[-args.days:]
    venues = [args.venue] if args.venue else VENUES

    for venue in venues:
        for day, c in sorted(build_days(rpc, venue, days, configs).items()):
            print(f"{venue} {day}: {c['graduations']} graduations, {c['sol_graduates']} SOL, "
                  f"{c['excluded_non_sol']} non-SOL, {c['failed_check']} failed check, "
                  f"{c['sampled']} sampled", flush=True)
        print(f"rpc: {rpc.calls} calls, {rpc.cache_hits} cached", flush=True)
    write_counts()
#--------------------------------------------------------------#

if __name__ == "__main__":
    main()
