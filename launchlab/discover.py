#--------------------------------------------------------------#
# discover.py
# Finds the pools that make up each cohort: every pool on a venue
# created on a given UTC day. Dead pools are included - the probe
# confirmed the megafilter keeps returning them - so survival
# figures are not flattered by survivors-only data.
#--------------------------------------------------------------#

# Imports libraries
import math
from datetime import datetime, timedelta, timezone

from config import DAY_SLICES, POOLS_PER_DAY, NETWORK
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
        "reserve_now_usd": a.get("reserve_in_usd"),
        "fdv_now_usd": a.get("fdv_usd"),
    }
#--------------------------------------------------------------#

# Samples one venue's pools for one launch day.
# The day is split into slices so the sample covers all hours evenly.
def discover_day(cg, venue, day, now, per_day=POOLS_PER_DAY):
    day_start = datetime(day.year, day.month, day.day, tzinfo=timezone.utc)
    slice_h = 24 // DAY_SLICES
    per_slice = math.ceil(per_day / DAY_SLICES)

    found, seen = [], set()

    for k in range(DAY_SLICES):
        start = day_start + timedelta(hours=k * slice_h)
        end = start + timedelta(hours=slice_h)

        # The megafilter takes pool age in whole hours, measured from now
        hour_min = math.floor((now - end).total_seconds() / 3600)
        hour_max = math.ceil((now - start).total_seconds() / 3600)

        kept = []
        for page in (1, 2, 3):
            status, body = cg.pools_by_age(venue, hour_min, hour_max, page)
            rows = (body or {}).get("data") or []

            for pool in rows:
                record = to_record(pool, venue)
                created = parse_ts(record["created_at"])

                # Age windows are rounded to whole hours, so trim to the exact slice
                if created is None or not (start <= created < end):
                    continue
                if record["pool"] in seen:
                    continue

                seen.add(record["pool"])
                record["launch_date"] = day.isoformat()
                kept.append(record)

            if len(kept) >= per_slice or len(rows) < 20:
                break

        found.extend(kept[:per_slice])

    return found[:per_day]
#--------------------------------------------------------------#
