# 01. Data pipeline

Python 3.12 (the README says 3.11+; this machine has 3.12, while its default `python3` is 3.9.6, which is too old). It runs locally, never on Vercel.

## Modules

| Module | Role | Status |
|---|---|---|
| `config.py` | Every setting and threshold | Exists; add the new settings below |
| `coingecko.py` | The only module that calls CoinGecko; disk cache | Exists |
| `solana_rpc.py` | The only module that calls Helius; disk cache; ≤10 req/s | **New** |
| `graduates.py` | Builds the daily onchain graduate list and draws the sample | **New** |
| `verify.py` | Graduate check by recomputing the pool address (spec 02) | **New** |
| `pulls.py` | Pull share per removal transaction (spec 03) | **New** |
| `wallets.py` | Labels for repeat-pull wallets (spec 04) | **New** |
| `discover.py` | Megafilter sampling, now only for the non-graduate group | Exists; change its role |
| `collect_young.py` | Forward collector for the non-graduate group, records `captured_at` | **New** |
| `inspector.py`, `metrics.py` | Candle checks and per-pool measurements; `metrics.py` gains pull figures | Exist |
| `build_dataset.py` | Entry point | Exists; rewire the steps |
| `export_web.py` | Writes the reference files the web app reads | **New** |

## Steps

1. **List graduates for each launch day** (`graduates.py`). pump.fun:
   - Page `getSignaturesForAddress` on the pump.fun migration account (spec 02) backwards with `before`, until `blockTime` < the day's start.
   - `getTransaction` every signature. Keep a transaction only if it contains a PumpSwap `create_pool` CPI or `CompletePumpAmmMigrationEvent`. This drops the successful-but-empty "Bonding curve already migrated" calls.
   - Record mint, pool, quote mint, block time and signature. Publish the day's total count of graduations.
   - Meteora: the same, on the signatures of each DBC migration config, keeping transactions with the `MigrationDammV2` instruction.
2. **Verify** every candidate (spec 02). Failures are logged with the reason, not dropped silently. Graduates quoted in something other than SOL are counted per venue and day (`excluded_non_sol` in `graduations_per_day.csv`) and left out of the sample.
3. **Sample** (ADR 0003): 2 per UTC hour per venue, in ascending SHA-256 of the pool address. Saved once to `data/registry/graduates/<venue>/<YYYY-MM-DD>.json` and reused by every later run.
4. **Measure** each sampled pool through CoinGecko by address:
   - hourly candles: `ohlcv/hour`, `limit=1000`, which covers 41 days
   - liquidity events, every page
   - holders chart: `days=30`; the endpoint is labelled **Beta**
5. **Pull shares** (spec 03) for every removal event, through `getTransaction(tx_hash)`.
6. **Non-graduate collector** (`collect_young.py`, ADR 0011):
   - Runs at least once every 24h from 2026-12-09 until the freeze.
   - Asks the megafilter for PumpSwap pools aged 0–48h, page by page.
   - Saves each pool with `captured_at`, and keeps those that fail the graduate check.
7. **Aggregate** by venue and cohort. Write `pools.csv`, `cohorts.csv`, `summary.json`, `graduations_per_day.csv`, `wallets.csv` and `manifest.json` (rounded to 6 decimals, with the SHA-256 of every file).
8. **Export for the web** (`export_web.py`) into `web/data/`:
   - `reference/<venue>.json`: the figures for each graduate at each age 0–30, which the lookup buckets.
   - `study.json`: the figures the study page shows.
   - The manifest hash.

## Settings (new or changed)

| Setting | Value |
|---|---|
| `COHORT_DAYS` | 35 launch days ending the day before the freeze (2026-11-09 to 2026-12-13) |
| `GRADUATES_PER_HOUR` | 2 |
| `PULL_SHARE` | 0.50, with sensitivity at 0.25 and 0.90 |
| `REPEAT_PULL_MIN_POOLS` | 3 |
| `YOUNG_CAPTURE_MAX_H` | 48 |
| `RPC_RATE` | 10 requests a second |

Unchanged: checkpoints 1/7/15/30, the 30-day horizon, the $500 activity threshold with $100/$1,000 sensitivity, the $1 dust threshold, the inspector thresholds.

## Budget

| Item | Estimate |
|---|---|
| Helius: graduate lists | ~1,000–1,500 transactions/day × 35 ≈ 35–50k credits (third-party counts, to be confirmed) |
| Helius: pull shares | 1 credit per removal event |
| CoinGecko | ~3,400 pools × ~4 calls ≈ 14k calls, well within 500k a month at a 500/min limit |

## Decided while building (2026-12-09, for review)

- **Non-graduate sample:** 2 pools per UTC hour of creation, by ascending SHA-256 of the pool address, the same rule as ADR 0003. The candidates are pools captured within 48h whose name ends in "/ SOL" and that fail the graduate check. The quote is then confirmed from the candle response. About 3,000 such pools a day are captured, too many to measure all of them.
- **Per-age figures** (`ages.csv`, `metrics.age_figures`): age d describes the pool at the end of day d. Day 0 includes the hour the pool was created in, because candles are stamped at the start of their hour. Holders at age d is the latest reading at or before the end of day d.
- **Inactive by day N** (base rates) means not active on day N, known once the pool has completed day N.

## Unverified

- Whether CoinGecko still serves candles and liquidity events by address for pools it no longer lists. **Blocks ADR 0002.** Test with `tools/check_retention.py`.
- Daily graduation counts (third-party only).
- Whether the existing registry's capture time can be established (ADR 0011).
