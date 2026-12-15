# Launch Lab

**What really happens to Solana tokens after they graduate from a launchpad, and where any new token stands against every graduate at the same age.**

Every day, hundreds of tokens graduate from pump.fun to PumpSwap and well over a thousand graduate from Meteora's launchpad (DBC) to DAMM v2. Launch Lab reads every one of those migrations from the chain, follows a fixed sample of graduates from day 0 to day 30, and publishes the base rates: how many are still trading, what holders sat through, and how often one transaction pulled half or more of a pool's SOL.

Then it does the same for any token you paste: its figures at its age, as percentiles among graduates of the same age.

Every figure describes the past. Nothing here predicts anything or recommends a trade.

> Status: built for the CoinGecko "Long Tail" track (Superteam Earn, December 2026). The study is frozen at 2026-12-15 00:00 UTC.

- **App:** https://coingecko-long-tail-grant.vercel.app/
- **Study hash:** `6cce499fb7632d5031e4c9baffe4cd8b955f2f39195096bc06ecdc7819ce0190` (SHA-256 of `data/processed/manifest.json`)
- **Study hash memo:** _signature added once sent_ (team wallet _added once sent_)

---

## What it does

| | |
|---|---|
| **Study** (`/study`) | Survival, returns, holders and pulls for 3,456 sampled graduates over 36 launch days (9 Nov to 14 Dec 2026), plus 276 pools that did not graduate |
| **Token lookup** (`/token/<mint>`) | A compared card (figures and percentiles among graduates at the same age, a base rate, pull status), or a not-covered card with the reason |
| **Wallet** (`/wallet/<address>`) | Connect or paste a wallet: a card for each of its 25 largest holdings |
| **Blink** | Share a token card as a Solana Action; anyone can stamp the report's hash onchain with a Memo they sign |

### Screenshots

<!-- Taken from the deployed app after the freeze. Files live in docs/screenshots/; see the README there. -->

| | |
|---|---|
| ![The study page: findings by venue and graduations per day](docs/screenshots/1-study.png) | ![A compared token card: percentiles among graduates at the same age](docs/screenshots/2-token-compared.png) |
| ![Wallet cards, compared and not covered](docs/screenshots/3-wallet.png) | ![The Blink unfolded, stamping a report's hash with a Memo](docs/screenshots/4-blink.png) |

---

## How CoinGecko API is used

CoinGecko's onchain (GeckoTerminal) data supplies every market figure: prices, volume, liquidity events and holders.

| Endpoint | Used for | Where |
|---|---|---|
| `/onchain/networks/solana/pools/{pool}/ohlcv/hour` (`limit=1000`) | Hourly price and volume for the first 30 days | pipeline, lookup |
| `/onchain/networks/solana/pools/{pool}/liquidity_events` (every page) | Each liquidity removal: transaction, sender, amounts | pipeline, lookup |
| `/onchain/networks/solana/tokens/{token}/holders_chart` (`days=30`, Beta) | Daily holder counts | pipeline, lookup |
| `/onchain/networks/solana/pools/{pool}` | Confirms a computed graduate pool exists; price, liquidity, creation time | lookup |
| `/onchain/simple/networks/solana/token_price/{addresses}` (batches of 50) | Ranks a wallet's holdings by USD value | wallet |
| `/onchain/pools/megafilter` | Captures new PumpSwap pools within 48h for the non-graduate group | `collect_young.py` |

Pools are always looked up **by address**. Graduates are never found through listings, which drop quiet pools within about a week (see Methodology).

**Caching:** the pipeline caches every response on disk (`data/cache/`, 12 hours). The web app caches each lookup for 10 minutes on the CDN (`s-maxage=600`) and in memory, limits each IP to about 30 requests a minute, and answers 503 when CoinGecko rate-limits, never a partial card. The API key is server-only.

## How Solana is used

- **The graduate list is built from the chain.** Every transaction on the pump.fun migration account, and on each of the 7 DBC-restricted DAMM v2 configs, is read through Helius (`getTransactionsForAddress`). Only transactions that actually create a pool count: PumpSwap `create_pool`, or DAMM v2 `initialize_pool` / `initialize_pool_with_dynamic_config` under DBC's `migration_damm_v2`.
- **Every graduate is verified by recomputing its pool address** from the migration's program-derived address rules (`launchlab/verify.py`, `web/lib/solana.ts`). The same rule lets the lookup find a token's graduate pool from its mint alone. It was confirmed on 458 pump.fun and 1,919 Meteora migrations and on 40 non-graduates (`tests/fixtures/`).
- **Pull shares come from removal transactions.** For each removal, the pool's SOL vault balance before and after the transaction (`getTransaction`) gives the share of the pool's SOL removed.
- **Wallet reading:** `getTokenAccountsByOwner` for SPL Token and Token-2022. Connecting uses the Wallet Standard and never asks for a signature.
- **Blink:** `/actions.json` and `/api/actions/token/<mint>` (Solana Actions). POST returns an unsigned transaction with one Memo instruction, `launchlab:v1:<sha256 of the report>`, which the user signs and pays for. The token page offers the exact report JSON, so anyone can recompute the hash.
- **Study hash:** after the freeze, `launchlab:v1:study:<sha256 of data/processed/manifest.json>` is written onchain from the team wallet (`web/scripts/write-study-memo.ts`).

---

## Methodology

**Why the chain and not a listing.** We first sampled pools from CoinGecko's megafilter. For launch days older than about 9 days it returned 2–3 PumpSwap pools an hour, against about 35 graduations an hour onchain, and the ones it kept had far more liquidity: a median reserve of $1,403 against $0.006 for recent days. Sampling a listing selects survivors. So the list of graduates comes from the chain, and CoinGecko is asked for each pool by address. A test confirmed it still serves candles and liquidity events for pools it no longer lists (40 of 40 per venue, `tools/check_retention.py`).

**Graduates.** A graduate is a token whose venue pool was created by a launchpad migration, verified by its address. Only SOL-quoted graduates are studied, so pull shares compare across venues. Graduates quoted in anything else are counted (`excluded_non_sol` in `graduations_per_day.csv`) and left out.

**Sample.** For each venue and UTC launch day, 2 graduates per hour (48 a day), the two with the lowest SHA-256 of the pool address. The pick has nothing to do with how a token did. Samples are saved once in `data/registry/graduates/` and reused.

**Inspection.** Each pool's candles pass `launchlab/inspector.py` before anything is measured: no trades, corrupted prices or negative volume exclude the pool; duplicates and candles from well before creation are removed and flagged; 1000x hourly jumps are flagged. Excluded pools stay in `pools.csv` with the reason.

**Definitions** (full list in `GLOSSARY.md`)

| Figure | Definition |
|---|---|
| Age, day N | Whole days since the graduate pool was created; day N is the 24 hours from N×24h |
| Launch price | Close of the first hour with a trade |
| Active on day N | At least $500 traded during day N ($100 and $1,000 also reported) |
| Return at day N | Last traded price by the end of day N vs launch price |
| Max loss | Lowest close so far vs launch price |
| Pull share | SOL removed from the pool in one transaction ÷ SOL in the pool just before it, read onchain |
| Pull | A pull share of at least 50% (25% and 90% also reported). Separate transactions are never added together |
| Split pull | One wallet's 2+ removals within an hour that together take at least 50% of the SOL, compounded. Reported beside pulls so a split pull shows; never counted as a pull |
| Any removal | A removal of at least 1% of the pool's SOL (dust is ignored; every removal is still in `removals.csv`) |

A pool counts toward a day only once it is old enough to have reached it. Removals and pulls count only in a pool's first 30 days, like every other figure.

**Comparison.** A token is compared on its last complete day with sampled graduates of the same venue at the same age, widened to ±1, ±2, ±3 days until there are at least 30. Percentiles use the mid-rank (half the ties count). The base rate is the share inactive on day 15 / day 30 among graduates in the token's volume level (quintiles, terciles, or none, each needing 30).

**One set of definitions.** The lookup is a TypeScript port of the Python measurement. A parity test checks both give identical figures, to 6 decimals, for every sampled pool (`web/tests/parity.test.ts`).

**Reproducibility.** Figures are rounded to 6 decimals and `manifest.json` records a SHA-256 of every output. Its own hash is written onchain at the freeze.

**Known limits**

- Only cohorts launched at least 30 days before the freeze reach day 30, so day-30 figures rest on fewer graduates.
- No router or aggregator program was found in the repeat-pull removals, so no wallet carries the `router` label (`data/reference/routers.json`).
- On Meteora, only part of the liquidity a migration creates is locked (at least 10% at day 1, per Meteora's docs); the rest can be withdrawn by its owner. Pulls there partly reflect that design.
- Holder counts come from CoinGecko's holders chart, which is labelled Beta.
- A token's creator is read as the fee payer of the mint's first transaction. On launchpads that pay for creation, that is the platform's wallet.
- Non-graduate pools are only those captured within 48h of creation from 2026-12-09, so they have day-1 figures and pull windows only.

---

## Setup and run

Python 3.12 and Node 24 with pnpm. Keys: a CoinGecko API key (Analyst plan or above) and a Helius key (Free works).

```bash
python3.12 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env                                  # COINGECKO_API_KEY, HELIUS_API_KEY

.venv/bin/python launchlab/graduates.py               # onchain graduate lists and samples
.venv/bin/python launchlab/collect_young.py           # non-graduate capture, at least daily until the freeze
.venv/bin/python launchlab/build_dataset.py           # measure, aggregate, publish to data/processed/
.venv/bin/python launchlab/export_web.py              # web/data/reference/*.json and study.json
.venv/bin/python -m pytest tests                      # Python tests

cd web && pnpm install
cp ../.env .env.local                                 # the two keys, server-only
pnpm test                                             # vitest, including the parity test
pnpm dev
```

The freeze and the deployed app each have one command:

```bash
tools/freeze.sh --rehearse                            # the whole freeze run, as of now (outputs not for commit)
tools/freeze.sh                                       # after 2026-12-15 00:00 UTC: lists, dataset, exports, tests, memo dry run
.venv/bin/python tools/smoke.py https://<app>.vercel.app   # 20 live checks: pages, lookups, wallet, Blink, no key leaks
```

Outputs in `data/processed/`: `pools.csv`, `ages.csv`, `young_pools.csv`, `cohorts.csv`, `removals.csv`, `wallets.csv`, `graduations_per_day.csv`, `summary.json`, `manifest.json`.

## Project structure

```
launchlab/          Python pipeline
  graduates.py        onchain graduate lists and the hourly hash sample
  verify.py           graduate check by recomputing the pool address
  pulls.py            pull share per removal transaction
  wallets.py          labels for repeat-pull wallets
  collect_young.py    forward capture of non-graduate pools
  build_dataset.py    measure, aggregate, publish
  export_web.py       files the web app reads
  coingecko.py, solana_rpc.py   the only modules that call each API
web/                Next.js app (Vercel)
  lib/                address maths, measurement port, comparison, report hash
  app/                pages, /api/lookup, /api/wallet, the Blink
docs/               decisions (adr/) and specs (spec/)
tests/              pytest and onchain fixtures
```

---

Data provided by [CoinGecko](https://www.coingecko.com/en/api). Built by Priyansh Saxena ([Quartermaster](https://quartermasterlabs.com)). Not financial advice.
