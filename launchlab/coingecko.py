#--------------------------------------------------------------#
# coingecko.py
# The provider surface: the only module that calls the CoinGecko API.
# Every successful response is cached on disk, so a re-run is fast
# and an interrupted run picks up where it stopped.
#
# The API key is read from .env and only ever sent as a request
# header. It never appears in a URL, a log or an output file.
#--------------------------------------------------------------#

# Imports libraries
import hashlib
import json
import threading
import time

import requests

from config import ROOT, CACHE_DIR, CACHE_HOURS, PAUSE_S, NETWORK
#--------------------------------------------------------------#

# Reads the API key from .env
def load_key():
    env = ROOT / ".env"
    if not env.exists():
        raise SystemExit("No .env file found. Copy .env.example to .env and add your key.")

    for line in env.read_text().splitlines():
        line = line.strip()
        if line.startswith("COINGECKO_API_KEY="):
            key = line.split("=", 1)[1].strip().strip('"').strip("'")
            if key:
                return key

    raise SystemExit("COINGECKO_API_KEY is missing or empty in .env")
#--------------------------------------------------------------#

# Builds a stable file name for a request, used as the cache key
def cache_key(path, params):
    raw = path + "?" + json.dumps(params or {}, sort_keys=True)
    return hashlib.sha1(raw.encode()).hexdigest()
#--------------------------------------------------------------#

class CoinGecko:

    # Pro first (Analyst plan and above); Demo as a fallback
    BASES = [
        ("pro", "https://pro-api.coingecko.com/api/v3", "x-cg-pro-api-key"),
        ("demo", "https://api.coingecko.com/api/v3", "x-cg-demo-api-key"),
    ]

    def __init__(self, use_cache=True):
        self.key = load_key()
        self.session = requests.Session()
        self.use_cache = use_cache
        self.calls = 0
        self.cache_hits = 0
        self.errors = []
        self.timeouts = 0
        self.plan = None
        self._lock = threading.Lock()
        self._last = 0.0

        CACHE_DIR.mkdir(parents=True, exist_ok=True)

        # Works out which plan the key belongs to
        for plan, base, header in self.BASES:
            self.base, self.header = base, header
            status, _, _ = self._request("/ping")
            if status == 200:
                self.plan = plan
                break

        if self.plan is None:
            raise SystemExit("The key was rejected by both the Pro and Demo endpoints. Check .env.")

    #----------------------------------------------------------#

    # Spaces requests PAUSE_S apart across threads (Analyst plan: 500/min)
    def _pace(self):
        with self._lock:
            slot = max(time.monotonic(), self._last + PAUSE_S)
            self._last = slot
        wait = slot - time.monotonic()
        if wait > 0:
            time.sleep(wait)

    # Sends one request, retrying on rate limits and server errors
    def _request(self, path, params=None):
        last = ("network", "no response")

        for attempt in range(6):
            self._pace()
            self.calls += 1
            try:
                # Short timeouts: in long runs some requests were seen hanging with
                # no response (2026-12-09), while a retry answers in under a second
                r = requests.get(
                    self.base + path,
                    params=params,
                    headers={self.header: self.key, "accept": "application/json"},
                    timeout=(5, 10),
                )
            except requests.RequestException as e:
                last = ("network", str(e)[:200])
                self.timeouts += 1
                time.sleep(0.5 * (attempt + 1))
                continue

            if r.status_code == 200:
                return 200, r.json(), None

            if r.status_code == 429 or r.status_code >= 500:
                last = (r.status_code, r.text[:200])
                time.sleep(5 * (attempt + 1))
                continue

            return r.status_code, None, r.text[:200]

        return last[0], None, last[1]

    #----------------------------------------------------------#

    # Cached GET: returns (status, body). Body is None on failure.
    # fresh=True skips the cache, for questions whose answer depends on
    # when they are asked (the megafilter's age filter is one).
    def get(self, path, params=None, fresh=False):
        file = CACHE_DIR / (cache_key(path, params) + ".json")

        if self.use_cache and not fresh and file.exists():
            age_h = (time.time() - file.stat().st_mtime) / 3600
            if age_h < CACHE_HOURS:
                self.cache_hits += 1
                return 200, json.loads(file.read_text())

        status, body, detail = self._request(path, params)

        if body is not None:
            file.write_text(json.dumps(body))
        else:
            self.errors.append({"path": path, "params": params or {},
                                "status": status, "detail": detail})
        return status, body

    #----------------------------------------------------------#
    # Endpoints used by the pipeline
    #----------------------------------------------------------#

    # Megafilter: pools on one venue created within an age window (in hours).
    # Never served from the cache: "24 hours old" means a different hour every hour.
    def pools_by_age(self, venue, hour_min, hour_max, page=1):
        return self.get("/onchain/pools/megafilter", fresh=True, params={
            "networks": NETWORK,
            "dexes": venue,
            "pool_created_hour_min": hour_min,
            "pool_created_hour_max": hour_max,
            "sort": "pool_created_at_desc",
            "page": page,
        })

    # Hourly candles. CoinGecko only creates a candle when a trade happens,
    # so a missing hour means nobody traded, not that data is missing.
    def hourly_candles(self, pool_address):
        return self.get(f"/onchain/networks/{NETWORK}/pools/{pool_address}/ohlcv/hour", {
            "aggregate": 1,
            "limit": 1000,
            "currency": "usd",
            "include_empty_intervals": "false",
        })

    # Liquidity add/remove events, following the cursor across pages
    def liquidity_events(self, pool_address, max_pages=50):
        path = f"/onchain/networks/{NETWORK}/pools/{pool_address}/liquidity_events"
        events, params = [], None

        for _ in range(max_pages):
            status, body = self.get(path, params)
            if body is None:
                return status, None
            events.extend(body.get("data") or [])

            cursor = (body.get("meta") or {}).get("next_cursor")
            if not cursor:
                break
            params = {"cursor": cursor}

        return 200, events

    # Daily holder counts for a token
    def holders_chart(self, token_address):
        path = f"/onchain/networks/{NETWORK}/tokens/{token_address}/holders_chart"
        status, body = self.get(path, {"days": 30})

        # Falls back to the default window if the days parameter is refused
        if body is None:
            self.errors.pop()
            status, body = self.get(path)
        return status, body
#--------------------------------------------------------------#
