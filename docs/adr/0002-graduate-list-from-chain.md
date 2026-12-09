# 0002. Build the list of graduates from the chain, not the megafilter

- Status: Accepted
- Date: 2026-12-09

## Context

The registry from the first run shows the megafilter returning about 2–3 PumpSwap pools per hour for launch days older than about 9 days. For recent days it returns the full page of 20. Third-party stats (pumpdata.fun, pumpfunnews.com, not primary sources) put pump.fun at roughly 750–1,000 graduations a day, about 30–40 an hour. So for older days the index lists only a small fraction of graduates. The ones it keeps have far more liquidity and activity: in the old cohorts, PumpSwap's median liquidity was $1,403 against $0.006 in the new ones, and day-1 activity was 41% against 8%. Sampling from the megafilter therefore biases the study toward survivors. Filtering that sample to graduates afterwards cannot undo it.

## Decision

- The list of graduates for each launch day comes from the chain. Fetch and parse every transaction on the pump.fun migration account that day, and keep only real migrations (spec 01, spec 02).
- Meteora uses the same steps on the transactions of the DBC migration configs.
- All measurements (candles, liquidity events, holders) still come from CoinGecko, looked up by pool address.
- The megafilter is kept only for the non-graduate group (ADR 0011).

## Consequences

- The sample no longer depends on what the index keeps.
- We can publish the real count of graduations per day.
- **Blocking dependency:** CoinGecko must still serve candles and liquidity events by address for pools it no longer lists. This is not documented. `tools/check_retention.py` tests it, and it is the first build task. If it fails, the fallback is to study only cohorts captured within days of launch (1 Dec onward). That fallback loses day-30 figures and would get its own ADR.
- Costs about 35–50k Helius credits for 35 days (spec 01).
