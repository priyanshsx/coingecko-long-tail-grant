#--------------------------------------------------------------#
# build_dataset.py
# Entry point. Builds the Launch Lab dataset from CoinGecko data:
#
#   discover -> fetch -> inspect -> measure -> aggregate -> publish
#
# Run from the repo root:
#   python3 launchlab/build_dataset.py                    full run
#   python3 launchlab/build_dataset.py --days 3 --per-day 8   quick check
#
# Outputs (data/processed/):
#   pools.csv       one row per pool, every measured figure
#   cohorts.csv     one row per venue x launch day
#   summary.json    venue-level figures and the wallets behind pulls
#   manifest.json   run settings and a SHA-256 of each output file
#--------------------------------------------------------------#

# Imports libraries
import argparse
import hashlib
import json
from datetime import datetime, timezone

import pandas as pd

from config import (VENUES, COHORT_DAYS, POOLS_PER_DAY, CHECKPOINTS,
                    PULL_WINDOWS_MIN, OUTPUT_DIR, DECIMALS, NETWORK,
                    ACTIVE_DAY_VOLUME_USD, ACTIVE_SENSITIVITY_USD)
from coingecko import CoinGecko
from discover import launch_days, discover_day, parse_ts
from inspector import candles_to_frame, inspect
from metrics import price_metrics, liquidity_metrics, holder_metrics
#--------------------------------------------------------------#

# Measures one pool end to end
def measure_pool(cg, record, now):
    created = parse_ts(record["created_at"])
    row = dict(record)

    # Candles are inspected before anything is computed from them
    _, body = cg.hourly_candles(record["pool"])
    df, status, flags = inspect(candles_to_frame(body), pd.Timestamp(created))
    row["status"] = status
    row["inspector_flags"] = ";".join(flags)
    row["age_days"] = (now - created).total_seconds() / 86400

    if status != "excluded":
        row.update(price_metrics(df, created, now))

    # Liquidity events and holders are recorded for every pool, excluded or not
    _, events = cg.liquidity_events(record["pool"])
    row.update(liquidity_metrics(events, created, now))

    if record.get("base_token"):
        _, holders = cg.holders_chart(record["base_token"])
        row.update(holder_metrics(holders, created))

    return row
#--------------------------------------------------------------#

# Share of True values in a column, ignoring pools not yet eligible
def share(series):
    s = series.dropna()
    return float(s.astype(bool).mean()) if len(s) else None


# Median of a column, ignoring blanks
def median(series):
    s = pd.to_numeric(series, errors="coerce").dropna()
    return float(s.median()) if len(s) else None
#--------------------------------------------------------------#

# Summarises a group of pools (one cohort, or one whole venue)
def summarise(group):
    included = group[group["status"] != "excluded"]
    tracked = included[included.get("liquidity_tracked", False) == True]

    out = {"pools": len(group), "excluded": len(group) - len(included)}

    for n in CHECKPOINTS:
        col = included.get(f"active_d{n}", pd.Series(dtype=object))
        volume = pd.to_numeric(included.get(f"volume_d{n}", pd.Series(dtype=float)), errors="coerce").dropna()
        out[f"eligible_d{n}"] = int(col.notna().sum())
        out[f"share_active_d{n}"] = share(col)
        out[f"median_return_d{n}"] = median(included.get(f"return_d{n}", pd.Series(dtype=float)))

        # The same share at other volume thresholds, to show how much the line matters
        out[f"share_active_d{n}_by_threshold"] = {
            str(usd): (float((volume >= usd).mean()) if len(volume) else None)
            for usd in ACTIVE_SENSITIVITY_USD
        }

    for label in PULL_WINDOWS_MIN:
        out[f"share_pulled_within_{label}"] = share(tracked.get(f"pulled_within_{label}", pd.Series(dtype=object)))
    out["share_ever_pulled"] = share(tracked["liq_removes"] > 0) if len(tracked) else None
    out["median_first_pull_min"] = median(tracked.get("first_pull_min", pd.Series(dtype=float)))

    out["median_max_loss_from_launch"] = median(included.get("max_loss_from_launch", pd.Series(dtype=float)))
    out["median_peak_multiple"] = median(included.get("peak_multiple", pd.Series(dtype=float)))
    out["median_days_underwater"] = median(included.get("days_underwater", pd.Series(dtype=float)))
    out["median_holders_d7"] = median(included.get("holders_d7", pd.Series(dtype=float)))
    return out
#--------------------------------------------------------------#

# Wallets that removed liquidity from the most pools
def top_pull_wallets(pools, n=10):
    if "pull_wallets" not in pools:
        return []

    pulled = pools.dropna(subset=["pull_wallets"])
    pulled = pulled[pulled["pull_wallets"] != ""]
    wallets = pulled.assign(wallet=pulled["pull_wallets"].str.split(";")).explode("wallet")
    counts = wallets.groupby("wallet")["pool"].nunique().sort_values(ascending=False)
    total = len(pulled)

    return [{"wallet": w, "pools_pulled": int(c), "share_of_pulled_pools": c / total}
            for w, c in counts.head(n).items()]
#--------------------------------------------------------------#

# Rounds every float in a nested structure, for reproducible JSON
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
#--------------------------------------------------------------#

def main():

    # Command-line options
    parser = argparse.ArgumentParser(description="Build the Launch Lab dataset from CoinGecko data.")
    parser.add_argument("--days", type=int, default=COHORT_DAYS, help="launch days to cover")
    parser.add_argument("--per-day", type=int, default=POOLS_PER_DAY, help="pools per venue per day")
    parser.add_argument("--no-cache", action="store_true", help="ignore cached API responses")
    args = parser.parse_args()

    cg = CoinGecko(use_cache=not args.no_cache)
    now = datetime.now(timezone.utc)
    days = launch_days(args.days, now)
    print(f"CoinGecko plan: {cg.plan}. {len(days)} launch days x {len(VENUES)} venues "
          f"x up to {args.per_day} pools.")

    # Discover -> fetch -> inspect -> measure
    rows = []
    for venue in VENUES:
        for i, day in enumerate(days, 1):
            for record in discover_day(cg, venue, day, now, args.per_day):
                rows.append(measure_pool(cg, record, now))
            if i % 5 == 0 or i == len(days):
                print(f"  {venue}: {i}/{len(days)} days, {len(rows)} pools so far, "
                      f"{cg.calls} calls, {cg.cache_hits} from cache")

    if not rows:
        raise SystemExit("No pools found. See the errors above.")

    pools = pd.DataFrame(rows).sort_values(["venue", "launch_date", "created_at", "pool"])

    # Aggregate: per cohort (venue x launch day) and per venue
    cohort_rows = []
    for (venue, day), group in pools.groupby(["venue", "launch_date"]):
        cohort_rows.append({"venue": venue, "launch_date": day, **summarise(group)})
    cohorts = pd.DataFrame(cohort_rows)
    cohorts = cohorts[[c for c in cohorts.columns if not c.endswith("_by_threshold")]]

    summary = {
        "network": NETWORK,
        "generated_at": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "launch_days": [days[-1].isoformat(), days[0].isoformat()],
        "venues": {v: {**VENUES[v], **summarise(pools[pools["venue"] == v])} for v in VENUES},
        "all_venues": summarise(pools),
        "top_pull_wallets": top_pull_wallets(pools),
    }

    # Publish
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    files = {
        "pools.csv": OUTPUT_DIR / "pools.csv",
        "cohorts.csv": OUTPUT_DIR / "cohorts.csv",
        "summary.json": OUTPUT_DIR / "summary.json",
    }
    pools.round(DECIMALS).to_csv(files["pools.csv"], index=False)
    cohorts.round(DECIMALS).to_csv(files["cohorts.csv"], index=False)
    files["summary.json"].write_text(json.dumps(rounded(summary), indent=2) + "\n")

    manifest = {
        "generated_at": summary["generated_at"],
        "settings": {"days": args.days, "per_day": args.per_day, "venues": list(VENUES),
                     "checkpoints": CHECKPOINTS, "decimals": DECIMALS,
                     "active_day_volume_usd": ACTIVE_DAY_VOLUME_USD},
        "api": {"plan": cg.plan, "calls": cg.calls, "cache_hits": cg.cache_hits,
                "errors": len(cg.errors), "first_errors": cg.errors[:10]},
        "sha256": {name: sha256(path) for name, path in files.items()},
    }
    (OUTPUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")

    # Short readout
    print(f"\nDone: {len(pools)} pools, {cg.calls} API calls, {len(cg.errors)} errors.")
    for v in VENUES:
        s = summary["venues"][v]
        print(f"  {VENUES[v]['display']}: {s['pools']} pools, {s['excluded']} excluded | "
              f"active at day 7: {s['share_active_d7']} | pulled within 24h: {s['share_pulled_within_24h']}")
    print(f"Outputs written to {OUTPUT_DIR}")


if __name__ == "__main__":
    main()
