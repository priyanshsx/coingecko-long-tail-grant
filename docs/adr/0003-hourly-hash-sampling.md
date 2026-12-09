# 0003. Sample 48 graduates per venue per day: 2 per UTC hour, by address hash

- Status: Accepted
- Date: 2026-12-09

## Context

Measuring every graduate (about 30,000 over 35 days) is unnecessary and slow. With 24 a day, the later checkpoints would rest on only a few hundred tokens. The lookup then splits buckets by volume level, which would push many of them under the minimum of 30.

## Decision

- From each day's complete onchain list of graduates, take **2 per UTC hour (48 a day) per venue**.
- Within each hour, take them in ascending order of SHA-256 of the pool address.
- If an hour has fewer than 2 graduates, take all of them, without topping up from other hours.
- The sample is saved to the registry once and reused by every later run.

## Consequences

- The sample covers every hour of the day and has nothing to do with how a token performed.
- About 1,700 pools per venue over 35 days. CoinGecko cost is roughly 4 calls per pool (spec 01).
- Coverage at day 30 is limited to the cohorts old enough at the freeze (about 5–6 launch days).
