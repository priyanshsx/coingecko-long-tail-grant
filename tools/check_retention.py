#!/usr/bin/env python3
#--------------------------------------------------------------#
# check_retention.py
# Does the megafilter drop old pools? Re-asks the megafilter for
# launch hours already saved in data/registry/ and compares the
# answer with what was saved. For every saved pool the megafilter
# no longer lists, asks the pool and candle endpoints directly, to
# see whether its data is still reachable by address.
#
# Run from the repo root (needs .env with an Analyst key):
#     python3 tools/check_retention.py --from 2026-11-29 --to 2026-12-03
#
# Output: a table per venue and data/probe/retention_<timestamp>.json
#--------------------------------------------------------------#

# Imports libraries
import argparse
import json
import math
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "launchlab"))

from config import DATA_DIR, NETWORK, REGISTRY_DIR, VENUES
from coingecko import CoinGecko
from discover import parse_ts, to_record
#--------------------------------------------------------------#

# Re-asks the megafilter for one saved launch hour, trimmed to that hour
def listed_now(cg, venue, start, now):
    end = start + timedelta(hours=1)
    hour_min = math.ceil((now - end).total_seconds() / 3600)
    hour_max = math.ceil((now - start).total_seconds() / 3600)

    status, body = cg.pools_by_age(venue, hour_min, hour_max, page=1)
    if body is None:
        return None

    pools = set()
    for pool in body.get("data") or []:
        record = to_record(pool, venue)
        created = parse_ts(record["created_at"])
        if created is not None and start <= created < end:
            pools.add(record["pool"])
    return pools
#--------------------------------------------------------------#

# Asks for a pool by address: is it still served, and does it still have candles?
def reachable(cg, pool):
    s_pool, _ = cg.get(f"/onchain/networks/{NETWORK}/pools/{pool}", fresh=True)
    s_ohlcv, body = cg.get(f"/onchain/networks/{NETWORK}/pools/{pool}/ohlcv/hour",
                           {"aggregate": 1, "limit": 1000, "currency": "usd"}, fresh=True)
    candles = (((body or {}).get("data") or {}).get("attributes") or {}).get("ohlcv_list") or []
    return {"pool_status": s_pool, "ohlcv_status": s_ohlcv, "candles": len(candles)}
#--------------------------------------------------------------#

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--from", dest="start", required=True, help="first launch day, YYYY-MM-DD")
    ap.add_argument("--to", dest="end", required=True, help="last launch day, YYYY-MM-DD")
    ap.add_argument("--max-direct", type=int, default=40,
                    help="most unlisted pools per venue to look up by address")
    args = ap.parse_args()

    cg = CoinGecko(use_cache=False)
    now = datetime.now(timezone.utc)
    first, last = date.fromisoformat(args.start), date.fromisoformat(args.end)
    report = {"run_at": now.isoformat(), "plan": cg.plan, "venues": {}}

    for venue in VENUES:
        rows, unlisted = [], []
        day = first
        while day <= last:
            saved_total = listed_total = kept_total = 0
            for h in range(24):
                start = datetime(day.year, day.month, day.day, h, tzinfo=timezone.utc)
                file = REGISTRY_DIR / venue / f"{start:%Y-%m-%dT%H}.json"
                if not file.exists():
                    continue
                saved = {r["pool"] for r in json.loads(file.read_text())}
                listed = listed_now(cg, venue, start, now)
                if listed is None:
                    continue
                saved_total += len(saved)
                listed_total += len(listed)
                kept_total += len(saved & listed)
                unlisted += sorted(saved - listed)
            rows.append({"day": day.isoformat(), "age_days": (now.date() - day).days,
                         "saved": saved_total, "listed_now": listed_total,
                         "saved_still_listed": kept_total})
            day += timedelta(days=1)

        direct = {p: reachable(cg, p) for p in unlisted[:args.max_direct]}
        report["venues"][venue] = {"days": rows, "unlisted_count": len(unlisted), "direct_lookup": direct}

        print(f"\n== {VENUES[venue]['display']}")
        print("day         age  saved  listed_now  saved_still_listed")
        for r in rows:
            print(f"{r['day']}  {r['age_days']:3d}  {r['saved']:5d}  {r['listed_now']:10d}  {r['saved_still_listed']:18d}")
        if direct:
            ok = sum(1 for d in direct.values() if d["ohlcv_status"] == 200 and d["candles"] > 0)
            print(f"unlisted pools looked up by address: {len(direct)}; still have candles: {ok}")

    out = DATA_DIR / "probe"
    out.mkdir(parents=True, exist_ok=True)
    file = out / f"retention_{now:%Y%m%dT%H%M}.json"
    file.write_text(json.dumps(report, indent=1))
    print(f"\nAPI calls: {cg.calls}. Report: {file}")
#--------------------------------------------------------------#

if __name__ == "__main__":
    main()
