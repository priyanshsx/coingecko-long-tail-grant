"""Checks a running Launch Lab app end to end, against live upstreams.

    .venv/bin/python tools/smoke.py https://<app>.vercel.app
    .venv/bin/python tools/smoke.py http://localhost:3000

Run it after every deploy and after the freeze. Exits 1 if any check fails.

Test tokens come from the newest committed graduate samples, so a compared
lookup is always a graduate 2 to 25 days old. The wallet is the first
repeat-pull wallet in data/processed/wallets.csv.

Also checks that the deployed study hash matches web/data/study.json here
(the deploy carries the current data), and that no response body contains
the API keys from the local .env.
"""

import base64
import csv
import json
import os
import sys
import time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parent.parent
USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
TIMEOUT = 120

results = []
bodies = []


def check(name, ok, detail=""):
    results.append(ok)
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + (f"  ({detail})" if detail else ""), flush=True)


def get(base, path, **kw):
    r = requests.get(base + path, timeout=TIMEOUT, **kw)
    bodies.append(r.content)
    return r


def newest_graduate(venue):
    # The newest sampled graduate aged 2 to 25 days: old enough to have a
    # complete day to compare, young enough to stay under day 30
    now = time.time()
    for f in sorted((ROOT / "data" / "registry" / "graduates" / venue).glob("*.json"), reverse=True):
        for g in reversed(json.loads(f.read_text())["sample"]):
            if 2 * 86400 <= now - g["block_time"] <= 25 * 86400:
                return g["base"]
    sys.exit(f"no {venue} graduate aged 2-25 days in the committed samples")


def local_keys():
    keys = []
    f = ROOT / ".env"
    if f.exists():
        for line in f.read_text().splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                v = line.split("=", 1)[1].strip().strip("'\"")
                if len(v) >= 16:
                    keys.append(v.encode())
    return keys


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    base = sys.argv[1].rstrip("/")
    study_hash = json.loads((ROOT / "web" / "data" / "study.json").read_text())["study_hash"]
    pump, meteora = newest_graduate("pumpswap"), newest_graduate("meteora-damm-v2")
    with open(ROOT / "data" / "processed" / "wallets.csv") as f:
        wallet = next(csv.DictReader(f))["wallet"]

    # Pages
    for path in ["/", "/study"]:
        r = get(base, path)
        check(f"page {path}", r.status_code == 200 and b"Data provided by CoinGecko" in r.content,
              f"{r.status_code}")

    # Lookups
    for venue, mint in [("pumpswap", pump), ("meteora-damm-v2", meteora)]:
        r = get(base, f"/api/lookup?mint={mint}")
        b = r.json() if r.ok else {}
        check(f"lookup {venue} graduate is compared",
              b.get("status") == "compared" and b.get("venue") == venue,
              f"{r.status_code} {b.get('status')} {b.get('reason')} bucket={b.get('bucket')}")
        check(f"lookup {venue} carries the study hash", b.get("study_hash") == study_hash,
              f"deployed {str(b.get('study_hash'))[:12]}, local {study_hash[:12]}")
    r = get(base, f"/api/lookup?mint={USDC}")
    check("lookup USDC is not a graduate", r.json().get("reason") == "not_a_graduate", r.text[:80])
    r = get(base, "/api/lookup?mint=nonsense")
    check("lookup bad input is 400 invalid_input",
          r.status_code == 400 and r.json().get("reason") == "invalid_input", f"{r.status_code}")

    # Resolve
    for q, kind in [(pump, "mint"), (wallet, "wallet")]:
        r = get(base, f"/api/resolve?q={q}")
        check(f"resolve reads a {kind}", r.ok and r.json().get("kind") == kind, r.text[:80])

    # Token and wallet pages, share image
    r = get(base, f"/token/{pump}")
    check("token page", r.status_code == 200 and pump.encode() in r.content, f"{r.status_code}")
    r = get(base, f"/token/{pump}/opengraph-image")
    check("share image is a PNG", r.status_code == 200 and r.content[:8] == b"\x89PNG\r\n\x1a\n",
          f"{r.status_code} {r.headers.get('content-type')}")
    r = get(base, f"/wallet/{wallet}")
    check("wallet page", r.status_code == 200, f"{r.status_code}")
    r = get(base, f"/api/wallet?address={wallet}")
    b = r.json() if r.ok else {}
    check("wallet API", "counts" in b, f"{r.status_code} {b.get('counts')}")

    # Blink
    r = get(base, "/actions.json")
    check("actions.json lists rules", r.ok and bool(r.json().get("rules")), f"{r.status_code}")
    path = f"/api/actions/token/{pump}"
    r = get(base, path)
    b = r.json() if r.ok else {}
    check("Blink GET", bool(b.get("title")) and bool(b.get("icon")), f"{r.status_code}")
    check("Blink CORS and version headers",
          r.headers.get("access-control-allow-origin") == "*" and bool(r.headers.get("x-action-version")),
          f"origin={r.headers.get('access-control-allow-origin')} version={r.headers.get('x-action-version')}")
    o = requests.options(base + path, timeout=TIMEOUT)
    check("Blink OPTIONS", o.status_code in (200, 204), f"{o.status_code}")
    p = requests.post(base + path, json={"account": wallet}, timeout=TIMEOUT)
    bodies.append(p.content)
    b = p.json() if p.ok else {}
    tx = base64.b64decode(b.get("transaction", "")) if b.get("transaction") else b""
    check("Blink POST returns a memo transaction", b"launchlab:v1:" in tx, f"{p.status_code} {len(tx)} bytes")

    # Keys never leave the server
    keys = local_keys()
    leaked = [k for k in keys if any(k in body for body in bodies)]
    check("no API key in any response", not leaked, f"{len(keys)} keys checked" if keys else "no local .env")

    failed = results.count(False)
    print(f"\n{len(results) - failed}/{len(results)} passed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
