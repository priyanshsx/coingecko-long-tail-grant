#!/usr/bin/env python3
"""
Launch Lab - endpoint probe.

A one-off check run before the pipeline was built, kept so the findings are reproducible.

Answers the questions the rest of the plan depends on, before anything is built:
  1. Survivorship: does the megafilter still return dead pools, or do they drop out?
  2. What do liquidity_events and holders_chart actually return for real pools?
  3. How large are normal gaps in hourly candles for young DEX pools?

Standard library only. Run from the repo root:
    python3 tools/probe_endpoints.py

Outputs go to data/probe/ (git-ignored). The API key is read from .env and is only
ever sent as a request header: it never appears in a URL, a log or an output file.
"""
import csv
import json
import ssl
import statistics
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "probe"
RAW = OUT / "raw"

NETWORKS = ["solana", "eth"]
SAMPLE_PER_NETWORK = 50
MAX_PAGES = 10                      # megafilter pages to scan per attempt (20 pools/page)
AGE_MIN_H, AGE_MAX_H = 7 * 24, 30 * 24
# Pre-graduation venues: bonding curves, not real DEX pools. Excluded from the sample.
LAUNCHPAD_DEXES = {"pump-fun", "meteora-dbc", "raydium-launchlab", "boop-fun"}
PAUSE_S = 0.15                      # keeps us well under the Analyst plan's 500 calls/min

SSL_HELP = """SSL certificate check failed.
If Python came from python.org, run 'Install Certificates.command' in
/Applications/Python 3.x/  (or: python3 -m pip install certifi), then re-run."""


# ---------------------------------------------------------------- plumbing

def load_key():
    env = ROOT / ".env"
    if not env.exists():
        sys.exit("No .env file in the repo root.")
    for line in env.read_text().splitlines():
        line = line.strip()
        if line.startswith("COINGECKO_API_KEY="):
            key = line.split("=", 1)[1].strip().strip('"').strip("'")
            if key:
                return key
    sys.exit("COINGECKO_API_KEY is missing or empty in .env")


def ssl_context():
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except ImportError:
        return ssl.create_default_context()


class Client:
    BASES = [
        ("pro", "https://pro-api.coingecko.com/api/v3", "x-cg-pro-api-key"),
        ("demo", "https://api.coingecko.com/api/v3", "x-cg-demo-api-key"),
    ]

    def __init__(self, key):
        self.key = key
        self.ctx = ssl_context()
        self.calls = 0
        self.errors = []
        for plan, base, header in self.BASES:
            self.plan, self.base, self.header = plan, base, header
            status, _ = self.get("/ping", record=False)
            if status == 200:
                return
        sys.exit("The key was rejected by both the Pro and Demo endpoints. Check .env.")

    def get(self, path, params=None, record=True):
        query = "?" + urllib.parse.urlencode(params) if params else ""
        req = urllib.request.Request(
            self.base + path + query,
            headers={self.header: self.key, "accept": "application/json"},
        )
        problem = ("network", "no response")
        for attempt in range(3):
            self.calls += 1
            try:
                with urllib.request.urlopen(req, context=self.ctx, timeout=30) as resp:
                    status = resp.status
                    body = json.loads(resp.read())
                time.sleep(PAUSE_S)
                return status, body
            except urllib.error.HTTPError as e:
                if e.code == 429:
                    problem = (429, "rate limited")
                    time.sleep(5 * (attempt + 1))
                    continue
                problem = (e.code, e.read().decode("utf-8", "replace")[:300])
                break
            except urllib.error.URLError as e:
                if "CERTIFICATE_VERIFY_FAILED" in str(e):
                    sys.exit(SSL_HELP)
                problem = ("network", str(e.reason))
                time.sleep(2)
        if record:
            self.errors.append({"path": path, "params": params or {},
                                "status": problem[0], "detail": problem[1]})
        return problem[0], None


def save(name, obj):
    path = RAW / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, indent=1))


def parse_ts(s):
    if not s:
        return None
    try:
        return datetime.fromisoformat(str(s).replace("Z", "+00:00"))
    except ValueError:
        return None


def age_hours(created, now):
    return (now - created).total_seconds() / 3600 if created else None


def fnum(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def rel_id(pool, name):
    try:
        return pool["relationships"][name]["data"]["id"]
    except (KeyError, TypeError):
        return None


def strip_net(id_, network):
    prefix = network + "_"
    return id_[len(prefix):] if id_ and id_.startswith(prefix) else id_


def longest_list(obj):
    """Largest list anywhere in a JSON body - used where the response shape is unknown."""
    best = []
    if isinstance(obj, list):
        best = obj
        for item in obj[:5]:
            sub = longest_list(item)
            if len(sub) > len(best):
                best = sub
    elif isinstance(obj, dict):
        for v in obj.values():
            sub = longest_list(v)
            if len(sub) > len(best):
                best = sub
    return best


def med(values):
    vals = [v for v in values if v is not None]
    return round(statistics.median(vals), 2) if vals else None


# ---------------------------------------------------------------- sampling

def scan_megafilter(c, network, sort, extra, label):
    pools = []
    for page in range(1, MAX_PAGES + 1):
        params = {"networks": network, "page": page, "sort": sort}
        params.update(extra)
        status, body = c.get("/onchain/pools/megafilter", params)
        if page == 1:
            save(f"megafilter_{network}_{label}_p1.json", body if body else {"status": status})
        if not body or not body.get("data"):
            break
        pools.extend(body["data"])
    return pools


def sample_network(c, network, now):
    info = {}
    aged = scan_megafilter(
        c, network, "pool_created_at_desc",
        {"pool_created_hour_min": AGE_MIN_H, "pool_created_hour_max": AGE_MAX_H}, "aged")
    ages = [age_hours(parse_ts(p.get("attributes", {}).get("pool_created_at")), now) for p in aged]
    in_window = [a for a in ages if a is not None and AGE_MIN_H <= a <= AGE_MAX_H]
    info["age_filter_returned"] = len(aged)
    info["age_filter_in_window"] = len(in_window)
    info["age_filter_works"] = bool(aged) and len(in_window) >= 0.9 * len(aged)

    if info["age_filter_works"]:
        pools, info["method"] = aged, "megafilter age filter (7-30 days), newest first"
    else:
        fallback = scan_megafilter(c, network, "h24_volume_usd_desc", {}, "fallback")
        pools = [p for p in fallback
                 if (age_hours(parse_ts(p.get("attributes", {}).get("pool_created_at")), now) or 0)
                 >= 24]
        info["method"] = ("FALLBACK: age filter did not behave; used top pools by 24h volume, "
                          "older than 1 day (survivor-biased, endpoint probe only)")

    info["dexes_scanned"] = dict(Counter(rel_id(p, "dex") for p in pools).most_common(12))

    # Survivorship signal: are near-dead pools present among everything scanned?
    reserves = [fnum(p.get("attributes", {}).get("reserve_in_usd")) for p in pools]
    reserves = [r for r in reserves if r is not None]
    info["scanned_with_reserve"] = len(reserves)
    info["share_reserve_under_100"] = round(sum(r < 100 for r in reserves) / len(reserves), 3) if reserves else None
    info["share_reserve_under_1k"] = round(sum(r < 1000 for r in reserves) / len(reserves), 3) if reserves else None

    seen, sample = set(), []
    for p in pools:
        if rel_id(p, "dex") in LAUNCHPAD_DEXES or p.get("id") in seen:
            continue
        seen.add(p.get("id"))
        sample.append(p)
        if len(sample) >= SAMPLE_PER_NETWORK:
            break
    info["sampled"] = len(sample)
    return sample, info


# ---------------------------------------------------------------- per-pool probe

def probe_pool(c, network, pool, now):
    a = pool.get("attributes", {})
    addr = a.get("address") or strip_net(pool.get("id"), network)
    base = strip_net(rel_id(pool, "base_token"), network)
    created = parse_ts(a.get("pool_created_at"))
    tag = f"{network}_{addr[:12]}"
    row = {
        "network": network, "pool": addr, "name": a.get("name"), "dex": rel_id(pool, "dex"),
        "created_at": a.get("pool_created_at"),
        "age_days": round(age_hours(created, now) / 24, 1) if created else None,
        "reserve_usd": fnum(a.get("reserve_in_usd")), "base_token": base,
    }
    pool_path = f"/onchain/networks/{network}/pools/{addr}"

    status, det = c.get(pool_path)
    row["detail_status"] = status
    if det:
        save(f"pools/{tag}_detail.json", det)

    for tf, limit in (("day", 60), ("hour", 1000)):
        status, body = c.get(f"{pool_path}/ohlcv/{tf}",
                             {"aggregate": 1, "limit": limit, "currency": "usd",
                              "include_empty_intervals": "false"})
        candles = (((body or {}).get("data") or {}).get("attributes") or {}).get("ohlcv_list") or []
        if body:
            save(f"pools/{tag}_ohlcv_{tf}.json", body)
        row[f"{tf}_candles"] = len(candles)
        if tf == "hour" and len(candles) > 1:
            ts = sorted(int(k[0]) for k in candles)
            gaps = [(b - x) / 3600 for x, b in zip(ts, ts[1:])]
            span_h = (ts[-1] - ts[0]) / 3600 + 1
            row["hour_max_gap_h"] = round(max(gaps), 1)
            row["hour_gaps_over_1h"] = sum(g > 1 for g in gaps)
            row["hour_coverage_pct"] = round(100 * len(ts) / span_h, 1)
            row["hour_zero_volume"] = sum((fnum(k[5]) or 0) == 0 for k in candles)
            if created:
                row["first_candle_lag_h"] = round((ts[0] - created.timestamp()) / 3600, 1)

    status, body = c.get(f"{pool_path}/liquidity_events")
    row["liq_status"] = status
    items = longest_list(body) if body else []
    row["liq_events_page1"] = len(items)
    if body:
        save(f"pools/{tag}_liquidity_events.json", body)
        row["liq_body_keys"] = ",".join(sorted(k for k in body.keys() if k != "data"))
    if items and isinstance(items[0], dict):
        first = items[0].get("attributes", items[0])
        row["liq_item_keys"] = ",".join(sorted(first.keys()))[:300]

    if base:
        hpath = f"/onchain/networks/{network}/tokens/{base}/holders_chart"
        status, body = c.get(hpath, {"days": 30}, record=False)
        if body is None:
            status, body = c.get(hpath)
        row["holders_status"] = status
        row["holders_points"] = len(longest_list(body)) if body else 0
        if body:
            save(f"pools/{tag}_holders.json", body)
    return row


# ---------------------------------------------------------------- survivorship snapshot

def snapshot(c, now):
    """Save the newest Solana pools now; on a later run, check what became of them."""
    path = OUT / "snapshot_newest_solana.json"
    result = {}
    if path.exists():
        prev = json.loads(path.read_text())
        checked, still_found, now_dead = 0, 0, 0
        for pid, meta in list(prev["pools"].items())[:60]:
            status, body = c.get(f"/onchain/networks/solana/pools/{meta['address']}")
            checked += 1
            if body:
                still_found += 1
                r = fnum(body["data"]["attributes"].get("reserve_in_usd"))
                if r is not None and r < 100:
                    now_dead += 1
        result["previous_snapshot_at"] = prev["taken_at"]
        result["previous_checked"] = checked
        result["previous_still_resolvable"] = still_found
        result["previous_now_reserve_under_100"] = now_dead

    current = {}
    for page in (1, 2, 3):
        status, body = c.get("/onchain/pools/megafilter",
                             {"networks": "solana", "page": page, "sort": "pool_created_at_desc"})
        for p in (body or {}).get("data", []):
            a = p.get("attributes", {})
            current[p["id"]] = {"address": a.get("address"), "created": a.get("pool_created_at"),
                                "reserve": a.get("reserve_in_usd"), "dex": rel_id(p, "dex")}
    if not path.exists():
        path.write_text(json.dumps({"taken_at": now.isoformat(), "pools": current}, indent=1))
        result["saved_new_snapshot"] = len(current)
    result["newest_pool_dexes"] = dict(Counter(v["dex"] for v in current.values()).most_common(8))
    return result


# ---------------------------------------------------------------- main

def main():
    global SAMPLE_PER_NETWORK, PAUSE_S
    c = Client(load_key())
    if c.plan == "demo":
        print("Warning: this is a Demo key. The megafilter needs the Analyst plan; "
              "expect errors. Running a reduced sample.")
        SAMPLE_PER_NETWORK, PAUSE_S = 5, 2.1
    now = datetime.now(timezone.utc)
    OUT.mkdir(parents=True, exist_ok=True)
    print(f"Plan: {c.plan}. Started {now:%Y-%m-%d %H:%M} UTC. This takes about 5 minutes.")

    rows, sampling = [], {}
    for network in NETWORKS:
        sample, info = sample_network(c, network, now)
        sampling[network] = info
        print(f"{network}: {info['method']} -> {len(sample)} pools")
        for i, pool in enumerate(sample, 1):
            rows.append(probe_pool(c, network, pool, now))
            if i % 10 == 0:
                print(f"  {network}: {i}/{len(sample)} pools probed ({c.calls} calls so far)")

    snap = snapshot(c, now)

    fields = sorted({k for r in rows for k in r})
    with open(OUT / "pools.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)

    lines = [f"# Endpoint probe - {now:%Y-%m-%d %H:%M} UTC", "",
             f"Plan: {c.plan}. API calls: {c.calls}. Errors: {len(c.errors)}.", ""]
    for network in NETWORKS:
        info, rs = sampling[network], [r for r in rows if r["network"] == network]
        n = len(rs) or 1
        lines += [f"## {network}", "", f"- Sampling: {info['method']}"]
        lines += [f"- {k}: {v}" for k, v in info.items() if k != "method"]
        lines += [
            f"- Pools probed: {len(rs)}",
            f"- Median age (days): {med(r.get('age_days') for r in rs)}",
            f"- Median reserve now (USD): {med(r.get('reserve_usd') for r in rs)}",
            f"- Median daily / hourly candles: {med(r.get('day_candles') for r in rs)} / "
            f"{med(r.get('hour_candles') for r in rs)}",
            f"- Median hourly coverage %: {med(r.get('hour_coverage_pct') for r in rs)}",
            f"- Median / max hourly gap (h): {med(r.get('hour_max_gap_h') for r in rs)} / "
            f"{max([r.get('hour_max_gap_h') or 0 for r in rs] or [0])}",
            f"- Median first-candle lag after creation (h): {med(r.get('first_candle_lag_h') for r in rs)}",
            f"- Liquidity events returned (share of pools): "
            f"{round(sum((r.get('liq_events_page1') or 0) > 0 for r in rs) / n, 2)}; "
            f"median events on page 1: {med(r.get('liq_events_page1') for r in rs)}",
            f"- Liquidity events statuses: {dict(Counter(r.get('liq_status') for r in rs))}",
            f"- Holders chart statuses: {dict(Counter(r.get('holders_status') for r in rs))}; "
            f"median points: {med(r.get('holders_points') for r in rs)}",
            "",
        ]
    lines += ["## Survivorship snapshot", ""] + [f"- {k}: {v}" for k, v in snap.items()] + [""]
    if c.errors:
        lines += ["## Errors (first 25)", ""]
        lines += [f"- {e['status']} {e['path']} {e['params']} :: {e['detail']}" for e in c.errors[:25]]
    (OUT / "report.md").write_text("\n".join(lines) + "\n")

    print(f"\nDone. {c.calls} calls, {len(c.errors)} errors.")
    print("Results are in data/probe/report.md")


if __name__ == "__main__":
    main()
