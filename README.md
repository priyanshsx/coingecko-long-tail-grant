# Launch Lab

**What the first 30 days of a Solana token launch actually look like, measured from CoinGecko data.**

Every day, thousands of tokens graduate from Solana launchpads to a real DEX. Launch Lab follows them from day 0 to day 30 and publishes the base rates traders never see in one place: how many are still trading a week later, how many had liquidity pulled within an hour, who pulled it, and what holders sat through along the way.

Every figure describes the past. Nothing here predicts anything or recommends a trade.

> Status: in active development for the CoinGecko "Long Tail" track (Superteam Earn, December 2026). The data pipeline is built; the token lookup, site and Solana wallet features are in progress.

---

## How CoinGecko API is used

CoinGecko's onchain (GeckoTerminal) data is the whole dataset. The pipeline calls five endpoints:

| Endpoint | Used for |
|---|---|
| `/onchain/pools/megafilter` | Finding every pool created on a venue in a given six-hour window, dead pools included |
| `/onchain/networks/solana/pools/{pool}/ohlcv/hour` | The hourly price path for the first 30 days |
| `/onchain/networks/solana/pools/{pool}/liquidity_events` | When liquidity was removed, how much, and by which wallet |
| `/onchain/networks/solana/tokens/{token}/holders_chart` | Daily holder counts |
| `/ping` | Detecting the API plan |

All calls go through one module, `launchlab/coingecko.py`. Responses are cached on disk, so re-runs are fast and an interrupted run resumes.

## How Solana is used

All data is Solana onchain data: pools on PumpSwap (where pump.fun tokens graduate) and Meteora DAMM v2. Wallet connect and a shareable Solana Action (Blink) are in progress.

---

## Setup

Requires Python 3.11+ and a CoinGecko API key on the Analyst plan or above (the megafilter endpoint needs it).

```bash
git clone <this repo>
cd <repo>
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # then put your key in .env
```

## Run

```bash
# Quick check: 3 launch days, 8 pools per venue per day (about 1 minute)
python3 launchlab/build_dataset.py --days 3 --per-day 8

# Full dataset: 35 launch days, 24 pools per venue per day (about 20 minutes)
python3 launchlab/build_dataset.py
```

Outputs land in `data/processed/`:

| File | Contents |
|---|---|
| `pools.csv` | One row per pool, every measured figure |
| `cohorts.csv` | One row per venue x launch day |
| `summary.json` | Venue-level figures and the wallets behind the most liquidity pulls |
| `manifest.json` | Run settings, API usage, and a SHA-256 of each output file |

---

## Methodology

**Cohorts.** One cohort is one venue x one UTC launch day. Each launch day is sampled hour by hour, so the sample covers the whole day rather than one busy stretch. Within each hour, pools are picked in a fixed order based on a hash of their address, so the same run always picks the same pools and the choice has nothing to do with how a token performed. The pools found for each launch hour are saved in `data/registry/`, so every later run measures exactly the same pools. Today is excluded because it isn't over.

**Dead pools are included.** We checked before building (see `tools/probe_endpoints.py`): the megafilter keeps returning pools whose liquidity has gone to zero. Survival figures are not flattered by survivors-only data.

**Data is inspected before it is measured.** Each pool's candles pass through `launchlab/inspector.py`:

| Check | Result |
|---|---|
| No trades recorded | Excluded |
| Missing, zero or negative prices; high below low | Excluded |
| Negative volume | Excluded |
| Duplicate timestamps | Deduplicated, flagged |
| Candles more than an hour before pool creation | Removed, flagged |
| A one-hour price move above 1000x | Kept, flagged |

Excluded pools stay in `pools.csv` with the reason, and every summary reports how many were excluded.

**On a DEX, a missing hour means no one traded.** CoinGecko creates a candle only when a trade happens. Inactivity is measured (`hours_to_last_trade`, which ignores candles under $1, and `trading_hours_first_7d`), never treated as missing data.

**Definitions**

| Figure | Definition |
|---|---|
| Launch price | Close of the first hour with a trade |
| Active at day N | At least $500 traded during day N (the 24 hours starting at day N). Dead pools still get dust trades from bots, worth fractions of a cent, so "any trade" would count them as alive. `summary.json` also reports the share at $100 and $1,000 |
| Return at day N | Last traded price at day N vs launch price |
| Max loss from launch | Lowest price in the first 30 days vs launch price |
| Days underwater | Days in the first 30 that closed below launch price |
| Pulled within 1h / 24h | A liquidity removal within that time of pool creation |

A pool only counts toward a checkpoint once it is old enough to have reached it.

**Reproducibility.** Derived figures are rounded to 6 decimal places, and `manifest.json` records a SHA-256 of every output, so anyone can confirm a published file hasn't changed.

**Known limits**

- Liquidity events record removals and additions, but pool liquidity also moves with every trade. Event totals are not a liquidity history.
- CoinGecko does not track liquidity events for every DEX; pools without them are marked `liquidity_tracked = False` and left out of pull figures.
- Holder counts are daily snapshots.

---

## Project structure

```
launchlab/
  config.py          every setting and threshold
  coingecko.py       the only module that calls the API; disk cache
  discover.py        finds each cohort's pools via the megafilter
  inspector.py       audits candles before anything is measured
  metrics.py         per-pool measurements
  build_dataset.py   entry point: discover, inspect, measure, aggregate, publish
tools/
  probe_endpoints.py the endpoint check run before the pipeline was built
data/
  registry/          which pools were sampled for each launch hour (fixed once found)
  processed/         published outputs
```

---

Data from [CoinGecko](https://www.coingecko.com/en/api). Built by Priyansh Saxena ([Quartermaster](https://quartermasterlabs.com)). Not financial advice.
