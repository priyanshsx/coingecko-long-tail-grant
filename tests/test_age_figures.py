# Per-age figures (metrics.age_figures), the basis of the reference set
from metrics import age_figures, complete_days

C = 1_000_000          # created_at, seconds
H, D = 3600, 86400


def test_creation_hour_counts_in_day_zero():
    candles = [(C - 1800, 1.0, 600.0), (C + H, 2.0, 10.0)]
    f = age_figures(candles, [], C, C + D + 1)
    assert len(f) == 1
    assert f[0]["volume_24h"] == 610.0 and f[0]["active"] and f[0]["active_days"] == 1
    assert f[0]["return"] == 1.0 and f[0]["max_loss"] == 0.0


def test_only_complete_days():
    assert age_figures([(C, 1.0, 1.0)], [], C, C + D - 1) == []
    assert complete_days(C, C + 4.5 * D) == 4
    assert [x["age"] for x in age_figures([(C, 1.0, 1.0)], [], C, C + 4.5 * D)] == [0, 1, 2, 3]


def test_quiet_days_keep_last_price_and_count_inactive():
    candles = [(C, 1.0, 1000.0), (C + 2 * D + H, 0.5, 700.0)]
    f = age_figures(candles, [(C - D, 3), (C + D + 1, 7)], C, C + 3 * D)
    assert [x["volume_24h"] for x in f] == [1000.0, 0.0, 700.0]
    assert [x["active_days"] for x in f] == [1, 1, 2]
    assert [x["return"] for x in f] == [0.0, 0.0, -0.5]
    assert [x["max_loss"] for x in f] == [0.0, 0.0, -0.5]
    assert [x["holders"] for x in f] == [3, 7, 7]


def test_capped_at_day_30():
    f = age_figures([(C, 1.0, 1.0)], [], C, C + 40 * D)
    assert f[-1]["age"] == 30 and len(f) == 31
