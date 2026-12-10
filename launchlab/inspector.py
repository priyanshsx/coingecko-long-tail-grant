#--------------------------------------------------------------#
# inspector.py
# The Tick Inspector, adapted for DEX pools. It audits a pool's
# candles before anything is computed from them, and excludes a
# pool rather than chart data that failed inspection.
#
# One rule differs from Quartermaster: on a DEX, an hour with no
# candle means no one traded. Inactivity is measured, not flagged.
#--------------------------------------------------------------#

# Imports libraries
import pandas as pd

from config import CREATION_TOLERANCE_H, SPIKE_MULTIPLE
#--------------------------------------------------------------#

# Converts CoinGecko's ohlcv_list into a sorted DataFrame
def candles_to_frame(body):
    rows = (((body or {}).get("data") or {}).get("attributes") or {}).get("ohlcv_list") or []
    df = pd.DataFrame(rows, columns=["ts", "open", "high", "low", "close", "volume"])

    if df.empty:
        return df

    df["ts"] = pd.to_datetime(df["ts"].astype("int64"), unit="s", utc=True)
    for col in ["open", "high", "low", "close", "volume"]:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    # Stable sort, so "keep the last duplicate" means the same in the TypeScript port
    return df.sort_values("ts", kind="stable").reset_index(drop=True)
#--------------------------------------------------------------#

# Audits one pool's candles.
# Returns (clean candles, status, list of flags).
# status is "clean", "warn" (usable, flagged) or "excluded".
def inspect(df, created_at):
    flags = []

    # No trades recorded at all: nothing to measure
    if df.empty:
        return df, "excluded", ["no_trades_recorded"]

    # Missing or non-positive prices, or a high below its low: corrupted ticks
    prices = df[["open", "high", "low", "close"]]
    if prices.isna().any().any() or (prices <= 0).any().any() or (df["high"] < df["low"]).any():
        return df, "excluded", ["corrupted_ticks"]

    # Negative volume
    if (df["volume"] < 0).any():
        return df, "excluded", ["negative_volume"]

    # Duplicate timestamps: keep the last, flag it
    if df["ts"].duplicated().any():
        df = df.drop_duplicates("ts", keep="last").reset_index(drop=True)
        flags.append("duplicate_timestamps")

    # Trades recorded well before the pool existed
    early = created_at - pd.Timedelta(hours=CREATION_TOLERANCE_H)
    if (df["ts"] < early).any():
        df = df[df["ts"] >= early].reset_index(drop=True)
        flags.append("candles_before_creation")
        if df.empty:
            return df, "excluded", flags

    # Extreme one-hour jumps: kept, but flagged for the reader
    jumps = df["close"] / df["close"].shift(1)
    if ((jumps > SPIKE_MULTIPLE) | (jumps < 1 / SPIKE_MULTIPLE)).any():
        flags.append("extreme_price_jump")

    return df, ("warn" if flags else "clean"), flags
#--------------------------------------------------------------#
