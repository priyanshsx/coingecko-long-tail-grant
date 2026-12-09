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
#   pulled within X   a liquidity removal within X of pool creation
#--------------------------------------------------------------#

# Imports libraries
import pandas as pd

from config import (CHECKPOINTS, HORIZON_DAYS, PULL_WINDOWS_MIN,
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

# Liquidity removal metrics from the pool's liquidity events
def liquidity_metrics(events, created, now):
    if events is None:
        return {"liquidity_tracked": False}

    rows = [e.get("attributes", {}) for e in events]
    removes = sorted(
        [r for r in rows if r.get("kind") == "remove"],
        key=lambda r: r.get("block_timestamp") or "",
    )
    age_min = (now - created).total_seconds() / 60

    out = {
        "liquidity_tracked": True,
        "liq_adds": sum(r.get("kind") == "add" for r in rows),
        "liq_removes": len(removes),
    }

    if removes:
        first = removes[0]
        first_t = parse_ts(first.get("block_timestamp"))
        minutes = (first_t - created).total_seconds() / 60 if first_t else None

        out["first_pull_min"] = minutes
        out["first_pull_wallet"] = first.get("tx_from_address")
        out["pull_wallets"] = ";".join(sorted({r.get("tx_from_address") or "" for r in removes} - {""}))
        out["pulled_usd"] = sum(float(r.get("volume_in_usd") or 0) for r in removes)
    else:
        minutes = None

    # A window only counts once the pool is old enough to have lived through it
    for label, window_min in PULL_WINDOWS_MIN.items():
        if age_min < window_min:
            out[f"pulled_within_{label}"] = None
        else:
            out[f"pulled_within_{label}"] = minutes is not None and minutes <= window_min

    return out
#--------------------------------------------------------------#

# Holder counts at day 1, day 7, the peak, and the latest reading
def holder_metrics(body, created):
    points = ((((body or {}).get("data") or {}).get("attributes") or {}).get("token_holders_list")) or []
    if not points:
        return {}

    df = pd.DataFrame(points, columns=["date", "holders"])
    df["date"] = pd.to_datetime(df["date"], utc=True)
    df["holders"] = pd.to_numeric(df["holders"], errors="coerce")
    df = df.dropna().sort_values("date")

    created = pd.Timestamp(created)
    out = {"holders_peak": df["holders"].max(), "holders_latest": df["holders"].iloc[-1]}

    for n in (1, 7):
        after = df[df["date"] >= created + pd.Timedelta(days=n)]
        out[f"holders_d{n}"] = after["holders"].iloc[0] if len(after) else None

    return out
#--------------------------------------------------------------#
