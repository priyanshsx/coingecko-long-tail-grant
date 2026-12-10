#--------------------------------------------------------------#
# solana_rpc.py
# The only module that calls the Solana RPC (Helius Free, ADR 0009).
# Answers that cannot change (a finalized transaction, a page of
# signatures fixed by a `before` cursor) are cached on disk forever,
# so a re-run costs no credits.
#
# The key is read from .env and only ever placed in the request URL
# sent to Helius. It never appears in a log or an output file.
#--------------------------------------------------------------#

# Imports libraries
import hashlib
import json
import threading
import time

import requests

from config import ROOT, RPC_CACHE_DIR, RPC_MIN_INTERVAL_S
#--------------------------------------------------------------#

# Reads the Helius key from .env
def load_key():
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text().splitlines():
            line = line.strip()
            if line.startswith("HELIUS_API_KEY="):
                key = line.split("=", 1)[1].strip().strip('"').strip("'")
                if key:
                    return key
    raise SystemExit("HELIUS_API_KEY is missing or empty in .env")
#--------------------------------------------------------------#

def cache_key(method, params):
    raw = method + json.dumps(params, sort_keys=True)
    return hashlib.sha1(raw.encode()).hexdigest()
#--------------------------------------------------------------#

class RpcError(Exception):
    pass
#--------------------------------------------------------------#

class SolanaRPC:

    def __init__(self, use_cache=True, key=None):
        self.url = "https://mainnet.helius-rpc.com/?api-key=" + (key or load_key())
        self.session = requests.Session()
        self.use_cache = use_cache
        self.calls = 0
        self.cache_hits = 0
        self.timeouts = 0
        self._last = 0.0
        self._lock = threading.Lock()
        RPC_CACHE_DIR.mkdir(parents=True, exist_ok=True)

    #----------------------------------------------------------#

    # Waits so that requests stay under the plan's rate, across threads
    def _pace(self):
        with self._lock:
            slot = max(time.monotonic(), self._last + RPC_MIN_INTERVAL_S)
            self._last = slot
        wait = slot - time.monotonic()
        if wait > 0:
            time.sleep(wait)

    # Sends one JSON-RPC request, retrying on rate limits and server errors
    def _request(self, method, params):
        last = "no response"
        for attempt in range(6):
            self._pace()
            self.calls += 1
            try:
                # Short timeouts and a new connection each time (see coingecko.py)
                r = requests.post(self.url, timeout=(5, 20), json={
                    "jsonrpc": "2.0", "id": 1, "method": method, "params": params})
            except requests.RequestException as e:
                last = str(e)[:200]
                self.timeouts += 1
                time.sleep(0.5 * (attempt + 1))
                continue

            if r.status_code == 429 or r.status_code >= 500:
                last = f"HTTP {r.status_code}"
                time.sleep(2 * (attempt + 1))
                continue
            if r.status_code != 200:
                raise RpcError(f"{method}: HTTP {r.status_code} {r.text[:200]}")

            body = r.json()
            if "error" in body:
                err = body["error"]
                # -32429 / rate-limit style errors are retried; others are not
                if "rate" in str(err).lower() or err.get("code") in (-32429, 429):
                    last = str(err)[:200]
                    time.sleep(2 * (attempt + 1))
                    continue
                raise RpcError(f"{method}: {str(err)[:300]}")
            return body["result"]

        raise RpcError(f"{method}: gave up after retries ({last})")

    #----------------------------------------------------------#

    # Cached call. Only use cache=True for answers that cannot change.
    def call(self, method, params, cache=False):
        file = RPC_CACHE_DIR / (cache_key(method, params) + ".json")
        if cache and self.use_cache and file.exists():
            self.cache_hits += 1
            return json.loads(file.read_text())

        result = self._request(method, params)
        # A missing transaction (None) is not cached: it may appear later
        if cache and result is not None:
            file.write_text(json.dumps(result))
        return result

    #----------------------------------------------------------#
    # Methods used by the pipeline
    #----------------------------------------------------------#

    # One finalized transaction, parsed JSON. Version 1 transactions exist on
    # mainnet (RPC error -32015 asks for it), so versions up to 1 are accepted.
    def transaction(self, signature):
        return self.call("getTransaction", [signature, {
            "encoding": "jsonParsed",
            "maxSupportedTransactionVersion": 1,
            "commitment": "finalized",
        }], cache=True)

    # Up to 1,000 signatures for an address, newest first.
    # A page with a `before` cursor is fixed once finalized, so it is cached.
    def signatures(self, address, before=None, limit=1000):
        opts = {"limit": limit, "commitment": "finalized"}
        if before:
            opts["before"] = before
        return self.call("getSignaturesForAddress", [address, opts], cache=bool(before))

    # Walks signatures backwards until block time drops below `since`.
    # Yields every signature with since <= blockTime < until.
    def signatures_between(self, address, since, until, start_before=None):
        before = start_before
        while True:
            page = self.signatures(address, before=before)
            if not page:
                return
            for s in page:
                t = s.get("blockTime")
                if t is None:
                    continue
                if t < since:
                    return
                if t < until:
                    yield s
            before = page[-1]["signature"]
            if len(page) < 1000:
                return

    # Helius getTransactionsForAddress: full parsed transactions, 100 a
    # page, filtered to succeeded ones with since <= blockTime < until.
    # Confirmed on the Free plan 2026-12-09; it returns the same
    # migrations as getSignaturesForAddress + getTransaction, about five
    # times faster. Pages of a window that has closed are cached.
    def transactions_between(self, address, since, until):
        token = None
        closed = until < time.time() - 3600
        while True:
            opts = {"transactionDetails": "full", "limit": 100, "encoding": "jsonParsed",
                    "maxSupportedTransactionVersion": 1, "sortOrder": "asc",
                    "filters": {"blockTime": {"gte": since, "lt": until}, "status": "succeeded"}}
            if token:
                opts["paginationToken"] = token
            page = self.call("getTransactionsForAddress", [address, opts], cache=closed)
            yield from page.get("data") or []
            token = page.get("paginationToken")
            if not token or not page.get("data"):
                return

    def account(self, address, encoding="base64"):
        return self.call("getAccountInfo", [address, {"encoding": encoding}])

    def program_accounts(self, program, filters, encoding="base64"):
        return self.call("getProgramAccounts", [program, {
            "encoding": encoding, "filters": filters}])

    def block_time(self, slot):
        return self.call("getBlockTime", [slot], cache=True)
#--------------------------------------------------------------#
