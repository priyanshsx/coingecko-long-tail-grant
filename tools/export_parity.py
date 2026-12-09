#--------------------------------------------------------------#
# export_parity.py
# Saves, for each pool, the raw CoinGecko responses and the Python
# figures computed from them, for the TypeScript parity test (ADR 0008).
#
#   web/tests/fixtures/parity/   a committed subset (--commit N per venue)
#   data/parity/                 every pool (git-ignored), used locally
#
# Run from the repo root:
#   .venv/bin/python tools/export_parity.py                    every pool in pools.csv
#   .venv/bin/python tools/export_parity.py --sample-day 2026-12-08
#--------------------------------------------------------------#

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "launchlab"))

import pandas as pd

from config import OUTPUT_DIR, GRADUATES_DIR, VENUES
from coingecko import CoinGecko
from discover import parse_ts
from inspector import candles_to_frame, inspect
from metrics import age_figures, candle_list, holder_list

COMMITTED = ROOT / "web" / "tests" / "fixtures" / "parity"
LOCAL = ROOT / "data" / "parity"
#--------------------------------------------------------------#

def records_from_pools():
    pools = pd.read_csv(OUTPUT_DIR / "pools.csv")
    return [{"pool": r.pool, "venue": r.venue, "base_token": r.base_token, "created_at": r.created_at}
            for r in pools.itertuples(index=False)]


def records_from_day(day):
    out = []
    for venue in VENUES:
        f = GRADUATES_DIR / venue / f"{day}.json"
        if f.exists():
            for g in json.loads(f.read_text())["sample"]:
                out.append({"pool": g["pool"], "venue": venue, "base_token": g["base"],
                            "created_at": g["created_at"]})
    return out


def one(cg, r, now_s):
    created = parse_ts(r["created_at"])
    _, candles = cg.hourly_candles(r["pool"])
    _, holders = cg.holders_chart(r["base_token"])
    df, status, flags = inspect(candles_to_frame(candles), pd.Timestamp(created))
    ages = [] if status == "excluded" else age_figures(
        candle_list(df), holder_list(holders), int(created.timestamp()), now_s)
    return {"pool": r["pool"], "venue": r["venue"], "created_s": int(created.timestamp()),
            "now_s": now_s, "candles": candles, "holders": holders,
            "python": {"status": status, "flags": flags, "ages": ages}}
#--------------------------------------------------------------#

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--sample-day", help="use one day's graduate sample instead of pools.csv")
    p.add_argument("--commit", type=int, default=20, help="pools per venue saved to the committed subset")
    p.add_argument("--now", help="measure as of this UTC time (default: summary.json generated_at)")
    a = p.parse_args()

    if a.now:
        now = parse_ts(a.now)
    else:
        now = parse_ts(json.loads((OUTPUT_DIR / "summary.json").read_text())["generated_at"])
    now_s = int(now.timestamp())

    records = records_from_day(a.sample_day) if a.sample_day else records_from_pools()
    cg = CoinGecko()
    for d in (COMMITTED, LOCAL):
        d.mkdir(parents=True, exist_ok=True)
        for f in d.glob("*.json"):
            f.unlink()

    per_venue = {}
    for r in records:
        case = one(cg, r, now_s)
        body = json.dumps(case, separators=(",", ":"))
        (LOCAL / f"{r['pool']}.json").write_text(body)
        if per_venue.get(r["venue"], 0) < a.commit:
            (COMMITTED / f"{r['pool']}.json").write_text(body)
            per_venue[r["venue"]] = per_venue.get(r["venue"], 0) + 1
    print(f"{len(records)} pools to {LOCAL}, {sum(per_venue.values())} to {COMMITTED}. "
          f"CoinGecko {cg.calls} calls ({cg.cache_hits} cached).")


if __name__ == "__main__":
    main()
