#--------------------------------------------------------------#
# collect_young.py
# Forward collector for the non-graduate group (ADR 0011).
#
# The megafilter drops quiet pools within about a week, so pools are
# only usable if they were seen while young. Each run asks for every
# PumpSwap pool aged 0-48h, hour by hour and page by page, and saves
# each pool with the time it was first captured. Graduate checks
# happen later (spec 02); this module only records what it saw.
#
# Run from the repo root, at least once every 24h until the freeze:
#   python3 launchlab/collect_young.py
#
# Output (data/young/, committed):
#   <venue>/<launch day>.json   pools keyed by address, first capture kept
#   runs.jsonl                  one line per run: coverage and errors
#--------------------------------------------------------------#

# Imports libraries
import json
from datetime import datetime, timezone

from config import DATA_DIR, YOUNG_CAPTURE_MAX_H, YOUNG_VENUE, YOUNG_MAX_PAGES_PER_HOUR
from coingecko import CoinGecko
from discover import parse_ts, to_record
#--------------------------------------------------------------#

YOUNG_DIR = DATA_DIR / "young"
PAGE_SIZE = 20     # the megafilter returns up to 20 pools per page (CoinGecko docs)
#--------------------------------------------------------------#

# Collects every page of one one-hour age window
def collect_window(cg, age_h, now):
    pools, pages, capped, failed = [], 0, False, False

    for page in range(1, YOUNG_MAX_PAGES_PER_HOUR + 1):
        status, body = cg.pools_by_age(YOUNG_VENUE, age_h, age_h + 1, page=page)
        if body is None:
            failed = True
            break
        pages += 1
        data = body.get("data") or []
        for pool in data:
            record = to_record(pool, YOUNG_VENUE)
            created = parse_ts(record["created_at"])
            if created is None:
                continue
            record["captured_at"] = now.isoformat()
            record["age_h_at_capture"] = round((now - created).total_seconds() / 3600, 3)
            pools.append(record)
        if len(data) < PAGE_SIZE:
            break
    else:
        capped = True       # every allowed page was full: the window may hold more pools

    return pools, pages, capped, failed
#--------------------------------------------------------------#

# Merges new pools into the per-day files. The first capture of a pool is never overwritten.
def save(pools):
    by_day = {}
    for record in pools:
        by_day.setdefault(record["created_at"][:10], []).append(record)

    added = 0
    for day, records in by_day.items():
        file = YOUNG_DIR / YOUNG_VENUE / f"{day}.json"
        file.parent.mkdir(parents=True, exist_ok=True)
        stored = json.loads(file.read_text()) if file.exists() else {}
        for record in records:
            if record["pool"] not in stored:
                stored[record["pool"]] = record
                added += 1
        file.write_text(json.dumps(dict(sorted(stored.items())), indent=1))
    return added
#--------------------------------------------------------------#

def main():
    cg = CoinGecko(use_cache=False)
    now = datetime.now(timezone.utc)

    found, windows = {}, []
    for age_h in range(YOUNG_CAPTURE_MAX_H):
        pools, pages, capped, failed = collect_window(cg, age_h, now)
        for record in pools:
            if record["age_h_at_capture"] <= YOUNG_CAPTURE_MAX_H:
                found.setdefault(record["pool"], record)
        windows.append({"age_h": age_h, "pages": pages, "pools": len(pools),
                        "capped": capped, "failed": failed})
        print(f"age {age_h:2d}-{age_h + 1:2d}h: {len(pools):5d} pools, {pages:3d} pages"
              + ("  CAPPED" if capped else "") + ("  FAILED" if failed else ""))

    added = save(found.values())

    run = {
        "run_at": now.isoformat(),
        "venue": YOUNG_VENUE,
        "plan": cg.plan,
        "pools_seen": len(found),
        "pools_new": added,
        "windows_capped": [w["age_h"] for w in windows if w["capped"]],
        "windows_failed": [w["age_h"] for w in windows if w["failed"]],
        "api_calls": cg.calls,
        "errors": cg.errors[:20],
        "windows": windows,
    }
    YOUNG_DIR.mkdir(parents=True, exist_ok=True)
    with open(YOUNG_DIR / "runs.jsonl", "a") as f:
        f.write(json.dumps(run) + "\n")

    print(f"\nSeen {len(found)} pools, {added} new. API calls: {cg.calls}. "
          f"Capped windows: {run['windows_capped'] or 'none'}. Failed: {run['windows_failed'] or 'none'}.")
#--------------------------------------------------------------#

if __name__ == "__main__":
    main()
