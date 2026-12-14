# The freeze runs after the freeze time, but measures as of it: data from
# after `now` must not change any figure.
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "launchlab"))

import build_dataset

NOW = datetime(2026, 12, 14, tzinfo=timezone.utc)
CREATED = NOW - timedelta(days=3)


def iso(t):
    return t.strftime("%Y-%m-%dT%H:%M:%SZ")


class FakeCG:
    def __init__(self, until):
        self.until = until

    def hourly_candles(self, pool):
        rows, t, price = [], CREATED, 1.0
        while t < self.until:
            price = price * 0.99 if t < NOW else 50.0
            rows.append([int(t.timestamp()), price, price, price, price, 500.0])
            t += timedelta(hours=1)
        return None, {"data": {"attributes": {"ohlcv_list": rows}}}

    def holders_chart(self, token):
        pts, t = [], CREATED
        while t <= self.until:
            pts.append([iso(t), 100 if t <= NOW else 9999])
            t += timedelta(hours=6)
        return None, {"data": {"attributes": {"token_holders_list": pts}}}

    def liquidity_events(self, pool):
        times = [CREATED + timedelta(hours=5), NOW, NOW + timedelta(hours=4)]
        return None, [{"attributes": {"kind": "remove", "block_timestamp": iso(t), "volume_in_usd": "10",
                                      "tx_hash": iso(t)}} for t in times if t < self.until]


def measure(until, monkeypatch):
    monkeypatch.setattr(build_dataset, "removal_shares", lambda rpc, venue, pool, events: [
        {"tx_hash": e["attributes"]["tx_hash"], "block_timestamp": e["attributes"]["block_timestamp"],
         "wallet": "w", "volume_in_usd": 10.0, "pull_share": 0.9, "reason": None} for e in events])
    record = {"pool": "p", "venue": "pumpswap", "base_token": "m", "created_at": iso(CREATED)}
    return build_dataset.measure_pool(FakeCG(until), None, record, NOW)


def test_data_after_the_freeze_changes_nothing(monkeypatch):
    at_freeze = measure(NOW, monkeypatch)
    nine_hours_later = measure(NOW + timedelta(hours=9), monkeypatch)
    assert nine_hours_later == at_freeze
    row, ages, removals = nine_hours_later
    assert row["liq_removes"] == len(removals) == 1
    assert row["holders_peak"] == 100
    assert len(ages) == 3
