# 05. Lookup API

`GET /api/lookup?mint=<base58>` is a Vercel function in `web/` (TypeScript, ADR 0008). It returns a **compared** card or a **not covered** card. Keys: `COINGECKO_API_KEY` and `HELIUS_API_KEY`, both server-only, never prefixed `NEXT_PUBLIC_`.

## Steps

1. **Validate the input.** A base58 string that decodes to 32 bytes. Otherwise `400`.
2. **Find the graduate pool by computing its address** (spec 02). No search needed:
   - pump.fun: compute the canonical pool for (mint, wSOL), then `GET /onchain/networks/solana/pools/{pool}`.
   - If not found, Meteora: compute the pool for (mint, wSOL) under each DBC config, and fetch the ones that exist.
   - If none is found → **not covered**, reason `not_a_graduate`.
3. **Age.** Whole days since `pool_created_at`. If over 30 → not covered, `past_day_30`.
4. **Measure** with the TypeScript port:
   - Fetch hourly candles, liquidity events and holders (holders chart, `days=30`).
   - Inspect the candles. If excluded → not covered, `failed_inspection`, with the inspector's reason.
   - Compute the figures (GLOSSARY) and the pull shares (spec 03, one Helius `getTransaction` per removal).
5. **Bucket** (ADR 0005), from `web/data/reference/<venue>.json`:
   - Same venue, same age, widened ±1/±2/±3 days to reach 30 graduates.
   - Otherwise the figures are returned **without** percentiles, with `bucket: "insufficient"`.
6. **Percentiles** for 24h volume, active days, return, max loss and holders.
7. **Base rate:** within the bucket, the token's volume level → share inactive by day 15 / day 30. The same minimum of 30 applies to that subset, and the same widening steps.
8. **Respond with JSON:**
   - `status` (`compared`, `not_covered`)
   - `reason`
   - `venue`, `pool`, `mint`, `age_days`
   - `figures`
   - `percentiles`
   - `bucket` (`ages: [lo, hi]`, `n`)
   - `base_rate` (`n`, `inactive_by_d15`, `inactive_by_d30`)
   - `pull` (any, 50%, first pull time, wallet and its label if it is a repeat-pull wallet)
   - `basic` (price, liquidity, age; also on not-covered cards)
   - `study_hash`
   - `measured_at`

## Caching and limits (accepted)

- `Cache-Control: public, s-maxage=600` per mint, so the CDN serves it for 10 minutes.
- About 30 requests a minute per IP, using an in-memory counter on each function instance. That is approximate, which is accepted.
- If CoinGecko or Helius returns `429` → respond `503` with "busy, try again". Never return a partial card.

## Cost per lookup

- **CoinGecko:** 1 pool call (up to 1 + n_configs calls on the Meteora path), plus about 3 data calls.
- **Helius:** 1 call per removal transaction.

## Rules (decided 2026-12-09)

1. **Compare the last complete day.** A token aged 4.5 days is compared on figures as of the end of day 3, its last complete day, against the bucket for that day. A partial day would understate volume against full days. **Under 1 day old:** figures only, no percentiles ("too new to compare").
2. **Percentiles use the mid-rank method:** the share of the bucket strictly below, plus half of the ties. This handles the many tokens with identical figures, such as zero volume.
3. **Volume levels:**
   - Quintiles of the bucket's volume on that day.
   - Terciles when any quintile has fewer than 30 graduates.
   - **No level** (and no base rate) when any tercile has fewer than 30.
4. **Removals priced per lookup: at most 25.** If there are more, price the 25 largest by CoinGecko's `volume_in_usd` and show "25 of N priced". Unpriced removals never count as pulls.

## Unverified

- Whether CoinGecko returns a pool by address once it has dropped out of listings (same test as ADR 0002).
- Whether every DBC config used in step 2 is known (spec 02).
