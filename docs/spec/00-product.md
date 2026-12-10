# 00. Product

## Pitch

> Launch Lab shows what really happens to Solana tokens after they graduate from a launchpad, and where any new token stands against every graduate at the same age.

The headline figure for the site and video is chosen **after** the frozen snapshot exists (ADR 0006). None of the figures from the first, biased dataset are reused.

## Users

1. **Primary: a trader** who holds, or is about to buy, a token that graduated in the last 30 days, and wants to know how it compares with tokens like it.
2. **Secondary: a researcher or writer** who wants base rates to cite.

Every screen is designed for user 1. The study page serves user 2 and gives the lookup its credibility.

## What it does

| Capability | Spec |
|---|---|
| Study: survival, returns, holders and pulls for sampled graduates of PumpSwap and Meteora DAMM v2, plus the non-graduate group | 01, 03, 04, 06 |
| Token lookup: paste a mint and get a compared card or a not-covered card | 05, 06 |
| Wallet: connect or paste an address, get cards for up to 25 holdings | 07 |
| Blink: share a token card; the user can stamp the report hash onchain | 08 |
| Study hash written onchain at the freeze | 08 |

## Principles

- **Past data only.** No predictions or recommendations. Every page says "past data only, not financial advice".
- **One set of definitions** (`GLOSSARY.md`), identical in the pipeline and the lookup (ADR 0008).
- **Show the denominator.** Every share or percentile shows how many tokens it rests on.
- **Say what isn't covered, and why.** Never hide it.
- **Attribute CoinGecko** next to every chart or table of its data (spec 06).

## Out of scope

- Venues other than PumpSwap and Meteora DAMM v2. CoinGecko liquidity events only cover these two.
- Networks other than Solana mainnet.
- Graduates older than 30 days, and pump.fun migrations into a pool not quoted in SOL.
- Alerts, accounts, a database, trading.
- A custom domain.

## Timeline

Deadline: **2026-12-15 23:59:59 UTC** (from the listing's data).

| Date | Work |
|---|---|
| 9–10 Dec | Keys (CoinGecko Analyst, Helius). Run `check_retention.py`, which blocks ADR 0002. Confirm the graduate check on ~40 known pools. List the Meteora configs. Build the graduate list for one day and compare it with third-party counts. Start the non-graduate collector. Scaffold `web/`. |
| 11 Dec | Pipeline rebuilt: graduate sampling, pull shares, wallet-label analysis. Decide the Meteora label (graduates, or "new DAMM v2 pools"). |
| 12 Dec | Study page and lookup API with the parity test. **Free hackathon key claim closes at 23:59 UTC.** |
| 13 Dec | Blink, then wallet cards. |
| 14 Dec | Freeze at 00:00 UTC, final pipeline run, study memo, README, attribution check. |
| 15 Dec | Screenshots and video, then submit with time to spare. |

The order to build and drop features is ADR 0010.
