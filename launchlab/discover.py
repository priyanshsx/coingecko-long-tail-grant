#--------------------------------------------------------------#
# discover.py
# Finds the pools that make up each cohort: every pool on a venue
# created on a given UTC day. Dead pools are included - the probe
# confirmed the megafilter keeps returning them - so survival
# figures are not flattered by survivors-only data.
#--------------------------------------------------------------#

# Imports libraries
import hashlib
import json
import math
from datetime import datetime, timedelta, timezone

from config import DAY_SLICES, POOLS_PER_DAY, NETWORK, REGISTRY_DIR
#--------------------------------------------------------------#

# Parses CoinGecko timestamps into timezone-aware UTC datetimes
def parse_ts(value):
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return None
#--------------------------------------------------------------#

# Strips the "solana_" prefix CoinGecko puts on ids
def strip_network(id_):
    prefix = NETWORK + "_"
    if id_ and id_.startswith(prefix):
        return id_[len(prefix):]
    return id_
#--------------------------------------------------------------#

# Lists the launch days to cover: yesterday and the n-1 days before it.
# Today is left out because it isn't over yet.
def launch_days(n_days, now):
    today = now.date()
    return [today - timedelta(days=k) for k in range(1, n_days + 1)]
#--------------------------------------------------------------#

# Turns one megafilter result into a flat pool record
def to_record(pool, venue):
    a = pool.get("attributes", {})
    rel = pool.get("relationships", {})
    base = ((rel.get("base_token") or {}).get("data") or {}).get("id")

    return {
        "pool": a.get("address") or strip_network(pool.get("id")),
        "name": a.get("name"),
        "venue": venue,
        "base_token": strip_network(base),
        "created_at": a.get("pool_created_at"),
        "reserve_usd_at_discovery": a.get("reserve_in_usd"),
        "fdv_usd_at_discovery": a.get("fdv_usd"),
    }
#--------------------------------------------------------------#

# Orders pools by a hash of their address: a fixed, reproducible order
# that has nothing to do with when they were created or how they did
def sample_order(record):
    return hashlib.sha256(record["pool"].encode()).hexdigest()
#--------------------------------------------------------------#

# Every pool found for one venue and one launch hour is saved under that
# date and hour. Later runs read the saved list instead of asking again,
# so every run measures exactly the same pools.
def registry_file(venue, start):
    return REGISTRY_DIR / venue / f"{start:%Y-%m-%dT%H}.json"
#--------------------------------------------------------------#

# Samples one venue's pools for one launch day, hour by hour.
#
# The megafilter filters by pool age in whole hours and returns the
# newest pools first. On a busy venue one page covers only minutes,
# so each request is aligned to end exactly at the end of its slice,
# and the pools kept are picked from the page in a fixed hashed order.
def discover_day(cg, venue, day, now, per_day=POOLS_PER_DAY):
    day_start = datetime(day.year, day.month, day.day, tzinfo=timezone.utc)
    slice_h = 24 // DAY_SLICES
    per_slice = math.ceil(per_day / DAY_SLICES)

    # With fewer pools than slices, use slices spread evenly across the day
    if per_day >= DAY_SLICES:
        slices = range(DAY_SLICES)
    else:
        slices = sorted({int(i * DAY_SLICES / per_day) for i in range(per_day)})

    found, seen = [], set()

    for k in slices:
        start = day_start + timedelta(hours=k * slice_h)
        end = start + timedelta(hours=slice_h)

        file = registry_file(venue, start)

        if file.exists():
            in_slice = json.loads(file.read_text())
        else:
            # Rounding the minimum age up means no returned pool is newer than the slice end
            hour_min = math.ceil((now - end).total_seconds() / 3600)
            hour_max = math.ceil((now - start).total_seconds() / 3600)

            status, body = cg.pools_by_age(venue, hour_min, hour_max, page=1)
            if body is None:
                continue        # failed request: not saved, so the next run tries again

            in_slice = []
            for pool in body.get("data") or []:
                record = to_record(pool, venue)
                created = parse_ts(record["created_at"])

                # Age windows are whole hours, so trim to the exact slice
                if created is None or not (start <= created < end):
                    continue
                in_slice.append(record)

            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text(json.dumps(in_slice, indent=1))

        in_slice = [r for r in in_slice if r["pool"] not in seen]

        for record in sorted(in_slice, key=sample_order)[:per_slice]:
            seen.add(record["pool"])
            record["launch_date"] = day.isoformat()
            found.append(record)

    return found[:per_day]
#--------------------------------------------------------------#
