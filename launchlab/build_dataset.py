#--------------------------------------------------------------#
# build_dataset.py
# Entry point. Builds the Launch Lab dataset:
#
#   onchain graduate sample (graduates.py)
#     -> CoinGecko candles, liquidity events, holders, by pool address
#     -> inspect -> measure -> pull shares onchain (pulls.py)
#     -> aggregate -> publish
#
# plus the non-graduate group (ADR 0011) from data/young/.
#
# Run from the repo root, after graduates.py:
#   .venv/bin/python launchlab/build_dataset.py
#   .venv/bin/python launchlab/build_dataset.py --limit 5     quick check
#
# Outputs (data/processed/):
#   pools.csv                one row per sampled graduate
#   ages.csv                 figures for each graduate at each complete age 0-30
#   young_pools.csv          one row per sampled non-graduate pool
#   cohorts.csv              one row per venue x launch day
#   removals.csv             every removal transaction measured, with its pull share
#   wallets.csv              repeat-pull wallets and their labels (wallets.py)
#   graduations_per_day.csv  onchain counts (graduates.py)
#   summary.json             venue-level figures
#   manifest.json            settings, API usage and SHA-256 of every output
#--------------------------------------------------------------#

# Imports libraries
import argparse
import hashlib
import json
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone

import pandas as pd

from config import (VENUES, CHECKPOINTS, PULL_WINDOWS_MIN, OUTPUT_DIR, DECIMALS,
                    NETWORK, ACTIVE_DAY_VOLUME_USD, ACTIVE_SENSITIVITY_USD,
                    GRADUATES_DIR, GRADUATES_PER_HOUR, PULL_SHARE, PULL_SHARE_SENSITIVITY,
                    YOUNG_CAPTURE_MAX_H, YOUNG_VENUE, FREEZE_UTC, WSOL, DATA_DIR)
from coingecko import CoinGecko
from solana_rpc import SolanaRPC
from discover import parse_ts
from inspector import candles_to_frame, inspect
from metrics import (price_metrics, liquidity_metrics, holder_metrics,
                     age_figures, candle_list, holder_list)
from pulls import in_horizon, removal_shares, pull_metrics
from verify import is_pumpswap_graduate
from graduates import address_hash, write_counts
#--------------------------------------------------------------#

YOUNG_DIR = DATA_DIR / "young"
YOUNG_LABEL = ("SOL-quoted PumpSwap pools not created by a pump.fun migration, "
               "captured within 48h of creation")
#--------------------------------------------------------------#

# The graduate sample, as saved by graduates.py
def load_graduates(limit=None):
    out = []
    for venue in VENUES:
        for f in sorted((GRADUATES_DIR / venue).glob("*.json")):
            d = json.loads(f.read_text())
            picked = d["sample"][:limit] if limit else d["sample"]
            for g in picked:
                out.append({"pool": g["pool"], "venue": venue, "base_token": g["base"],
                            "launch_date": d["launch_date"], "created_at": g["created_at"],
                            "migration_tx": g["signature"]})
    return out


# Non-graduate group (ADR 0011): captured within 48h, failing the
# graduate check, SOL-quoted by name (confirmed later from the candle
# response). Sampled 2 per UTC hour of creation by address hash, the
# same rule as the graduates (ADR 0003).
def load_young(as_of, limit=None):
    pools = {}
    for f in sorted((YOUNG_DIR / YOUNG_VENUE).glob("*.json")):
        pools.update(json.loads(f.read_text()))

    by_hour = defaultdict(list)
    for p in pools.values():
        created = parse_ts(p.get("created_at"))
        if created is None or created >= as_of:
            continue
        if p.get("age_h_at_capture", 1e9) > YOUNG_CAPTURE_MAX_H:
            continue
        if not (p.get("name") or "").endswith(" / SOL"):
            continue
        if is_pumpswap_graduate(p["pool"], p["base_token"]):
            continue
        by_hour[int(created.timestamp()) // 3600].append(p)

    out = []
    for hour in sorted(by_hour):
        for p in sorted(by_hour[hour], key=lambda p: address_hash(p["pool"]))[:GRADUATES_PER_HOUR]:
            out.append({"pool": p["pool"], "venue": YOUNG_VENUE, "base_token": p["base_token"],
                        "launch_date": p["created_at"][:10], "created_at": p["created_at"],
                        "captured_at": p["captured_at"], "age_h_at_capture": p["age_h_at_capture"]})
    return out[:limit] if limit else out
#--------------------------------------------------------------#

# Measures one pool end to end. Returns (row, ages, removals).
def measure_pool(cg, rpc, record, now):
    created = parse_ts(record["created_at"])
    row = dict(record)
    row["age_days"] = (now - created).total_seconds() / 86400

    # Candles are inspected before anything is computed from them
    _, body = cg.hourly_candles(record["pool"])
    quote = ((((body or {}).get("meta") or {}).get("quote")) or {}).get("address")
    row["quote_token"] = quote
    # The API answers as of today, so everything after `now` is cut here:
    # the real freeze runs after the freeze time
    frame = candles_to_frame(body)
    if not frame.empty:
        frame = frame[frame["ts"] < pd.Timestamp(now)].reset_index(drop=True)
    df, status, flags = inspect(frame, pd.Timestamp(created))
    row["status"] = status
    row["inspector_flags"] = ";".join(flags)
    if status != "excluded":
        row.update(price_metrics(df, created, now))

    # Holders and liquidity are recorded for every pool, excluded or not
    _, holders = cg.holders_chart(record["base_token"])
    row.update(holder_metrics(holders, created, now))

    _, events = cg.liquidity_events(record["pool"])
    events = in_horizon(events, created, now)
    row.update(liquidity_metrics(events, created, now))
    removals = []
    if events is not None:
        removals = removal_shares(rpc, record["venue"], record["pool"], events)
        row.update(pull_metrics(removals, created, now))

    ages = []
    if status != "excluded":
        ages = age_figures(candle_list(df), holder_list(holders),
                           int(created.timestamp()), int(now.timestamp()))
    for r in removals:
        r["pool"] = record["pool"]
        r["venue"] = record["venue"]
    return row, ages, removals
#--------------------------------------------------------------#

def share(series):
    s = series.dropna()
    return float(s.astype(bool).mean()) if len(s) else None


def median(series):
    s = pd.to_numeric(series, errors="coerce").dropna()
    return float(s.median()) if len(s) else None


def col(df, name, dtype=object):
    return df[name] if name in df else pd.Series(dtype=dtype)
#--------------------------------------------------------------#

# Summarises a group of pools (one cohort, or one whole venue)
def summarise(group):
    included = group[group["status"] != "excluded"]
    tracked = group[col(group, "liquidity_tracked") == True]

    out = {"pools": len(group), "excluded": len(group) - len(included),
           "liquidity_tracked": len(tracked)}

    for n in CHECKPOINTS:
        active = col(included, f"active_d{n}")
        volume = pd.to_numeric(col(included, f"volume_d{n}", float), errors="coerce").dropna()
        out[f"eligible_d{n}"] = int(active.notna().sum())
        out[f"share_active_d{n}"] = share(active)
        out[f"median_return_d{n}"] = median(col(included, f"return_d{n}", float))
        out[f"share_active_d{n}_by_threshold"] = {
            str(usd): (float((volume >= usd).mean()) if len(volume) else None)
            for usd in ACTIVE_SENSITIVITY_USD}

    # Pulls (ADR 0004): any removal (at least 1% of the SOL) is secondary; pulls at 25/50/90%
    out["share_any_removal"] = share(col(tracked, "removals_material", float) > 0) if len(tracked) else None
    for t in PULL_SHARE_SENSITIVITY:
        out[f"share_pull_{int(t * 100)}"] = share(col(tracked, f"pull_{int(t * 100)}"))
    for label in PULL_WINDOWS_MIN:
        out[f"share_pulled_within_{label}"] = share(col(tracked, f"pulled_within_{label}"))
    # Split pulls (ADR 0012): one wallet, >= 50% across several transactions within an hour
    out["share_pull_50_split"] = share(col(tracked, "pull_50_split"))
    out["share_pull_50_split_only"] = share(col(tracked, "pull_50_split_only"))
    out["median_first_pull_min"] = median(col(tracked, "first_pull_min", float))
    out["removals_measured"] = int(pd.to_numeric(col(tracked, "removals_any", float)).sum()) if len(tracked) else 0
    out["removals_share_unknown"] = int(pd.to_numeric(col(tracked, "pull_shares_unknown", float)).sum()) if len(tracked) else 0

    out["median_max_loss_from_launch"] = median(col(included, "max_loss_from_launch", float))
    out["median_peak_multiple"] = median(col(included, "peak_multiple", float))
    out["median_days_underwater"] = median(col(included, "days_underwater", float))
    out["median_holders_d1"] = median(col(included, "holders_d1", float))
    out["median_holders_d7"] = median(col(included, "holders_d7", float))
    return out


# The non-graduate group reports day 1 and pull windows only (ADR 0011)
def summarise_young(group):
    s = summarise(group) if len(group) else {"pools": 0}
    keep = ["pools", "excluded", "liquidity_tracked", "eligible_d1", "share_active_d1",
            "median_return_d1", "share_active_d1_by_threshold", "share_any_removal",
            "share_pull_25", "share_pull_50", "share_pull_90",
            "share_pulled_within_1h", "share_pulled_within_24h", "median_first_pull_min",
            "share_pull_50_split", "share_pull_50_split_only", "removals_measured", "removals_share_unknown", "median_holders_d1"]
    return {"label": YOUNG_LABEL, **{k: s.get(k) for k in keep}}
#--------------------------------------------------------------#

def rounded(obj):
    if isinstance(obj, float):
        return round(obj, DECIMALS)
    if isinstance(obj, dict):
        return {k: rounded(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [rounded(v) for v in obj]
    return obj


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def measure_all(cg, rpc, records, now, label, workers=4):
    rows, ages, removals = [], [], []

    # Progress is reported as pools finish, so one slow pool does not hide
    # the others; outputs are sorted afterwards
    with ThreadPoolExecutor(workers) as pool:
        futures = [pool.submit(measure_pool, cg, rpc, r, now) for r in records]
        for i, f in enumerate(as_completed(futures), 1):
            row, a, rem = f.result()
            rows.append(row)
            ages += [{"pool": row["pool"], "venue": row["venue"], **x} for x in a]
            removals += rem
            if i % 100 == 0 or i == len(records):
                print(f"  {label}: {i}/{len(records)} pools, CoinGecko {cg.calls} calls "
                      f"({cg.cache_hits} cached, {cg.timeouts} timeouts), RPC {rpc.calls} calls "
                      f"({rpc.cache_hits} cached, {rpc.timeouts} timeouts)", flush=True)
    return rows, ages, removals
#--------------------------------------------------------------#

def main():
    # `kill -USR1 <pid>` prints every thread's stack, for diagnosing a stalled run
    import faulthandler, signal
    faulthandler.register(signal.SIGUSR1, all_threads=True)

    parser = argparse.ArgumentParser(description="Build the Launch Lab dataset.")
    parser.add_argument("--limit", type=int, help="pools per venue-day, for a quick check")
    parser.add_argument("--as-of", help="measure as of this UTC time (default: now, capped at the freeze)")
    parser.add_argument("--no-young", action="store_true", help="skip the non-graduate group")
    args = parser.parse_args()

    freeze = parse_ts(FREEZE_UTC)
    now = parse_ts(args.as_of) if args.as_of else min(datetime.now(timezone.utc), freeze)

    cg = CoinGecko()
    rpc = SolanaRPC()
    records = load_graduates(args.limit)
    print(f"CoinGecko plan: {cg.plan}. {len(records)} sampled graduates. As of {now:%Y-%m-%dT%H:%M}Z.")
    if not records:
        raise SystemExit("No graduate samples found. Run launchlab/graduates.py first.")

    rows, ages, removals = measure_all(cg, rpc, records, now, "graduates")
    pools = pd.DataFrame(rows).sort_values(["venue", "launch_date", "created_at", "pool"])

    young = pd.DataFrame()
    if not args.no_young:
        yrec = load_young(now, args.limit and args.limit * 24)
        print(f"{len(yrec)} sampled non-graduate pools.")
        if yrec:
            yrows, _, yrem = measure_all(cg, rpc, yrec, now, "non-graduates")
            young = pd.DataFrame(yrows)
            # Confirmed SOL-quoted from the candle response, not just the name
            young = young[young["quote_token"].isna() | (young["quote_token"] == WSOL)]
            young = young.sort_values(["launch_date", "created_at", "pool"])
            for r in yrem:
                r["group"] = "non_graduate"
            removals += yrem

    # Aggregate
    cohort_rows = [{"venue": v, "launch_date": d, **summarise(g)}
                   for (v, d), g in pools.groupby(["venue", "launch_date"])]
    cohorts = pd.DataFrame(cohort_rows)
    cohorts = cohorts[[c for c in cohorts.columns if not c.endswith("_by_threshold")]]

    counts = write_counts()
    summary = {
        "network": NETWORK,
        "generated_at": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "freeze": FREEZE_UTC,
        "launch_days": [pools["launch_date"].min(), pools["launch_date"].max()],
        "pull_share": PULL_SHARE,
        "venues": {v: {**VENUES[v], **summarise(pools[pools["venue"] == v])} for v in VENUES},
        "graduations": {v: {"days": sum(1 for c in counts if c["venue"] == v),
                            "graduations": sum(c["graduations"] for c in counts if c["venue"] == v),
                            "sol_graduates": sum(c["sol_graduates"] for c in counts if c["venue"] == v),
                            "excluded_non_sol": sum(c["excluded_non_sol"] for c in counts if c["venue"] == v),
                            "failed_check": sum(c["failed_check"] for c in counts if c["venue"] == v)}
                        for v in VENUES},
        "non_graduates": summarise_young(young),
    }

    # Repeat-pull wallets (spec 04)
    removals_df = pd.DataFrame(removals)
    from wallets import label_wallets
    wallets = label_wallets(rpc, cg, pools, removals_df, now)
    summary["repeat_pull_wallets"] = len(wallets)

    # Publish
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    files = {name: OUTPUT_DIR / name for name in
             ["pools.csv", "ages.csv", "young_pools.csv", "cohorts.csv", "removals.csv",
              "wallets.csv", "graduations_per_day.csv", "summary.json"]}
    pools.round(DECIMALS).to_csv(files["pools.csv"], index=False)
    pd.DataFrame(ages).round(DECIMALS).to_csv(files["ages.csv"], index=False)
    young.round(DECIMALS).to_csv(files["young_pools.csv"], index=False)
    cohorts.round(DECIMALS).to_csv(files["cohorts.csv"], index=False)
    removals_df.round(DECIMALS).to_csv(files["removals.csv"], index=False)
    wallets.round(DECIMALS).to_csv(files["wallets.csv"], index=False)
    files["summary.json"].write_text(json.dumps(rounded(summary), indent=2) + "\n")

    manifest = {
        "generated_at": summary["generated_at"],
        "settings": {"venues": list(VENUES), "checkpoints": CHECKPOINTS, "decimals": DECIMALS,
                     "active_day_volume_usd": ACTIVE_DAY_VOLUME_USD, "pull_share": PULL_SHARE,
                     "graduates_per_hour": GRADUATES_PER_HOUR, "freeze": FREEZE_UTC,
                     "limit": args.limit},
        "api": {"coingecko_plan": cg.plan, "coingecko_calls": cg.calls,
                "coingecko_cache_hits": cg.cache_hits, "coingecko_errors": len(cg.errors),
                "first_errors": cg.errors[:10], "rpc_calls": rpc.calls, "rpc_cache_hits": rpc.cache_hits},
        "sha256": {name: sha256(path) for name, path in files.items()},
    }
    (OUTPUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")

    print(f"\nDone: {len(pools)} graduates, {len(young)} non-graduates, {len(removals)} removals, "
          f"{len(wallets)} repeat-pull wallets. CoinGecko {cg.calls} calls, {len(cg.errors)} errors; RPC {rpc.calls} calls.")
    for v in VENUES:
        s = summary["venues"][v]
        print(f"  {VENUES[v]['display']}: {s['pools']} pools, {s['excluded']} excluded | "
              f"active at day 1: {s['share_active_d1']} | pull (50%): {s['share_pull_50']} | "
              f"any removal: {s['share_any_removal']}")
    print(f"Outputs written to {OUTPUT_DIR}")


if __name__ == "__main__":
    main()
