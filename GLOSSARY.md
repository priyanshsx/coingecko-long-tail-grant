# Glossary

The words below mean exactly this in code, UI copy, the README and the docs. If a definition changes, change it here first, in the same PR as the code.

## Tokens and pools

| Term | Meaning |
|---|---|
| **Venue** | The DEX a token trades on after it leaves its launchpad. In scope: **PumpSwap** and **Meteora DAMM v2**. |
| **Migration** | The onchain step that moves a token from its launchpad's bonding curve to a venue pool: pump.fun → PumpSwap, or Meteora DBC → DAMM v2. |
| **Graduate** | A token whose venue pool was created by a migration, verified onchain (see `docs/spec/02-graduate-verification.md`). For pump.fun, only SOL-paired migrations count. |
| **Graduate pool** | The venue pool a migration created. A graduate has exactly one. |
| **Non-graduate pool** | A PumpSwap pool that was not created by a pump.fun migration. Reported only as its own group (ADR 0011). |
| **Not covered** | A token Launch Lab cannot compare: not a graduate, quoted in something other than SOL, older than 30 days, failed inspection, or without CoinGecko data. Always shown with the reason. |

## Time

| Term | Meaning |
|---|---|
| **Launch day** | The UTC calendar day the graduate pool was created. |
| **Cohort** | All sampled graduates of one venue with the same launch day. |
| **Age** | Whole days since the graduate pool was created (age 0 = the first 24 hours). |
| **Day N** | The 24 hours starting N×24 hours after pool creation. |
| **Checkpoint** | An age the study reports on: day 1, 7, 15, 30. A pool counts toward a checkpoint only once it is old enough to have reached it. |
| **Horizon** | 30 days. Nothing is measured past day 30. |

## Measurements

| Term | Meaning |
|---|---|
| **Launch price** | Close of the first hour with a trade. |
| **Active at day N** | At least **$500** traded during day N. Also reported at $100 and $1,000 for sensitivity. |
| **Active days** | How many days from day 0 to the current age were active. |
| **Return at day N** | Last traded price at day N vs launch price. |
| **Max loss** | Lowest price in the first 30 days (or so far) vs launch price. |
| **Days underwater** | Days in the first 30 that closed below launch price. |
| **Removal** | A CoinGecko liquidity event of kind `remove`. |
| **Pull share** | For one removal transaction: SOL removed from the pool ÷ SOL in the pool just before that transaction, read onchain. |
| **Pull** | A removal transaction with a pull share of at least **50%**. Also reported at 25% and 90%. Separate transactions are never combined. |
| **Any removal** | A removal of any size. A secondary figure only. |
| **Split pull** | One wallet's removals, 2 or more transactions within 60 minutes, that together take at least 50% of the pool's SOL, compounded: 1 − (1 − s₁)(1 − s₂)… Reported beside pulls; never counted as one (ADR 0012). |
| **Pulled within X** | A pull within X (1h, 24h) of pool creation. |
| **Repeat-pull wallet** | A wallet behind pulls in 3 or more sampled pools. |
| **Wallet label** | The rule-based class of a repeat-pull wallet: `deployer`, `router`, `lp_bot`, `unclassified`. |

## Comparison

| Term | Meaning |
|---|---|
| **Reference set** | The frozen snapshot's graduates of one venue, used to compare a token against. |
| **Bucket** | The graduates in the reference set at the token's age (widened to ±1, ±2, ±3 days if needed). |
| **Minimum bucket** | 30 graduates. Below that, no percentile is shown. |
| **Percentile** | Where the token's figure falls in its bucket. |
| **Volume level** | Which band of the bucket's 24h-volume distribution the token is in. Used only for base rates. |
| **Base rate** | Of graduates in the same bucket and volume level, the share that were inactive by day 15 / day 30. Describes the past; it is never a prediction. |

## Publishing

| Term | Meaning |
|---|---|
| **Sample** | The 48 graduates per venue per launch day picked for measurement (2 per UTC hour, by address hash). |
| **Snapshot** | The frozen study outputs built at the freeze. |
| **Freeze** | 2026-12-15 00:00 UTC (moved from 2026-12-14, ADR 0006). After it, the study's figures do not change. |
| **Manifest** | `data/processed/manifest.json`: run settings, API usage and the SHA-256 of every output file. |
| **Study hash** | SHA-256 of the manifest, written onchain as `launchlab:v1:study:<sha256>`. |
| **Report hash** | SHA-256 of one token report's canonical JSON, written onchain by a user as `launchlab:v1:<sha256>`. |
| **Parity test** | The test that the TypeScript lookup and the Python pipeline give identical figures (to 6 decimals) for every pool in the snapshot. |
