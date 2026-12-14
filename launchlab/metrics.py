#--------------------------------------------------------------#
# metrics.py
# Per-pool measurements. Every figure describes what already
# happened; nothing here predicts anything.
#
# Definitions (also published in the README):
#   launch price      close of the first hour with a trade
#   volume on day N   USD traded in the 24 hours starting at day N
#   active at day N   volume on day N of at least ACTIVE_DAY_VOLUME_USD
#   return at day N   last traded price at day N vs launch price
#   max loss          lowest price in the first 30 days vs launch price
#   days underwater   days in the first 30 that closed below launch price
#   pulled within X   a pull (pulls.py) within X of pool creation
#--------------------------------------------------------------#

# Imports libraries
import pandas as pd

from config import (CHECKPOINTS, HORIZON_DAYS,
                    ACTIVE_DAY_VOLUME_USD, MIN_CANDLE_VOLUME_USD)
from discover import parse_ts
#--------------------------------------------------------------#

# Price path metrics from inspected hourly candles
def price_metrics(df, created, now):
    created = pd.Timestamp(created)
    now = pd.Timestamp(now)
    horizon_end = min(now, created + pd.Timedelta(days=HORIZON_DAYS))
    age_days = (now - created) / pd.Timedelta(days=1)

    out = {}
    window = df[df["ts"] < horizon_end]
    if window.empty:
        return out

    launch_price = window["close"].iloc[0]
    out["launch_price_usd"] = launch_price

    # Hourly price path: when no one trades, the price stays where it last was
    grid = pd.date_range(created.floor("h"), horizon_end.floor("h"), freq="h")
    path = window.set_index("ts")["close"]
    path = path.reindex(path.index.union(grid)).sort_index().ffill().dropna()
    path = path[path.index <= horizon_end]

    relative = path / launch_price
    out["peak_multiple"] = relative.max()
    out["max_loss_from_launch"] = relative.min() - 1

    # Daily closes, counted in whole days since launch
    day_number = (path.index - created) // pd.Timedelta(days=1)
    daily = path.groupby(day_number).last()
    daily = daily[daily.index >= 0]
    out["days_observed"] = len(daily)
    out["days_underwater"] = int((daily < launch_price).sum())

    # Checkpoints are only filled once the pool is old enough to have reached them.
    # Activity needs the whole of day N observed, so it waits one day longer.
    for n in CHECKPOINTS:
        t = created + pd.Timedelta(days=n)

        if age_days >= n:
            before = path[path.index <= t]
            out[f"return_d{n}"] = (before.iloc[-1] / launch_price - 1) if len(before) else None
        else:
            out[f"return_d{n}"] = None

        if age_days >= n + 1:
            day_n = df[(df["ts"] >= t) & (df["ts"] < t + pd.Timedelta(days=1))]
            volume = day_n["volume"].sum()
            out[f"volume_d{n}"] = volume
            out[f"active_d{n}"] = bool(volume >= ACTIVE_DAY_VOLUME_USD)
        else:
            out[f"volume_d{n}"] = None
            out[f"active_d{n}"] = None

    # Last trade ignores dust candles
    real = df[df["volume"] >= MIN_CANDLE_VOLUME_USD]
    first_week = df[df["ts"] < created + pd.Timedelta(days=7)]
    out["hours_to_last_trade"] = ((real["ts"].iloc[-1] - created) / pd.Timedelta(hours=1)) if len(real) else None
    out["trading_hours_first_7d"] = len(first_week)
    out["volume_usd_first_7d"] = first_week["volume"].sum()

    return out
#--------------------------------------------------------------#

# Liquidity add/remove counts from the pool's liquidity events.
# Any removal counts here; whether it was a pull (>= 50% of the pool's
# SOL in one transaction) is decided in pulls.py (ADR 0004).
def liquidity_metrics(events, created, now):
    if events is None:
        return {"liquidity_tracked": False}

    rows = [e.get("attributes", {}) for e in events]
    removes = sorted(
        [r for r in rows if r.get("kind") == "remove"],
        key=lambda r: r.get("block_timestamp") or "",
    )

    out = {
        "liquidity_tracked": True,
        "liq_adds": sum(r.get("kind") == "add" for r in rows),
        "liq_removes": len(removes),
        "first_removal_min": None,
        "removed_usd": sum(float(r.get("volume_in_usd") or 0) for r in removes),
    }
    if removes:
        first_t = parse_ts(removes[0].get("block_timestamp"))
        if first_t:
            out["first_removal_min"] = (first_t - created).total_seconds() / 60
    return out
#--------------------------------------------------------------#

# Holder counts at day 1, day 7, the peak, and the latest reading
def holder_metrics(body, created, now=None):
    points = ((((body or {}).get("data") or {}).get("attributes") or {}).get("token_holders_list")) or []
    if not points:
        return {}

    df = pd.DataFrame(points, columns=["date", "holders"])
    df["date"] = pd.to_datetime(df["date"], utc=True)
    df["holders"] = pd.to_numeric(df["holders"], errors="coerce")
    df = df.dropna().sort_values("date")
    if now is not None:   # nothing after the measuring time (the freeze)
        df = df[df["date"] <= pd.Timestamp(now)]
        if df.empty:
            return {}

    created = pd.Timestamp(created)
    out = {"holders_peak": df["holders"].max(), "holders_latest": df["holders"].iloc[-1]}

    for n in (1, 7):
        after = df[df["date"] >= created + pd.Timedelta(days=n)]
        out[f"holders_d{n}"] = after["holders"].iloc[0] if len(after) else None

    return out
#--------------------------------------------------------------#

# Figures at every complete age, for the reference set and the lookup
# (spec 05, ADR 0005). Plain Python, no pandas, so that the TypeScript
# port in web/lib/measure.ts can match it line for line (ADR 0008).
#
# Age d's figures describe the pool at the end of day d, i.e. at
# created + (d+1) days. Day d is complete once the pool is d+1 days old.
#
#   volume_24h    USD traded during day d (day 0 includes the creation hour)
#   active_days   days 0..d with volume >= ACTIVE_DAY_VOLUME_USD
#   return        last close before the end of day d vs launch price
#   max_loss      lowest close before the end of day d vs launch price
#   holders       latest holders reading at or before the end of day d
#
# `candles` is a list of (ts_seconds, close, volume) after inspection,
# sorted by time. `holders` is a list of (ts_seconds, count), sorted.
DAY_S = 86400


def complete_days(created_s, now_s):
    return max(0, int((now_s - created_s) // DAY_S))


def age_figures(candles, holders, created_s, now_s, max_age=HORIZON_DAYS):
    out = []
    n_days = min(complete_days(created_s, now_s), max_age + 1)
    if not candles or n_days == 0:
        return out

    launch = candles[0][1]
    i = 0
    last_close, min_close = None, None
    active = 0
    h = 0
    last_holders = None

    for d in range(n_days):
        start, end = created_s + d * DAY_S, created_s + (d + 1) * DAY_S
        volume = 0.0
        while i < len(candles) and candles[i][0] < end:
            ts, close, vol = candles[i]
            last_close = close
            min_close = close if min_close is None else min(min_close, close)
            # Candles are stamped at the start of their hour, so the hour the
            # pool was created in starts before `created`: it belongs to day 0
            if ts >= start or d == 0:
                volume += vol
            i += 1
        if volume >= ACTIVE_DAY_VOLUME_USD:
            active += 1
        while h < len(holders) and holders[h][0] <= end:
            last_holders = holders[h][1]
            h += 1
        out.append({
            "age": d,
            "volume_24h": volume,
            "active": volume >= ACTIVE_DAY_VOLUME_USD,
            "active_days": active,
            "return": (last_close / launch - 1) if last_close is not None else None,
            "max_loss": (min_close / launch - 1) if min_close is not None else None,
            "holders": last_holders,
        })
    return out


# Converts the inspected candle frame and the holders response into the
# plain lists age_figures takes
def candle_list(df):
    if df is None or df.empty:
        return []
    return [(int(t.timestamp()), float(c), float(v))
            for t, c, v in zip(df["ts"], df["close"], df["volume"])]


def holder_list(body):
    points = ((((body or {}).get("data") or {}).get("attributes") or {}).get("token_holders_list")) or []
    out = []
    for date, count in points:
        t = parse_ts(date)
        try:
            n = float(count)
        except (TypeError, ValueError):
            continue
        if t is not None:
            out.append((int(t.timestamp()), n))
    return sorted(out)
#--------------------------------------------------------------#
