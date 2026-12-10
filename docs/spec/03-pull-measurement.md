# 03. Pull measurement

Definition: ADR 0004 and `GLOSSARY.md`.

## Input

CoinGecko `liquidity_events` for the pool, every page, using `meta.next_cursor`. Each event has:
- `kind`: `add` or `remove`
- `tx_hash`, `tx_from_address`, `block_timestamp`
- `base_token_amount` and `quote_token_amount`: strings, always positive
- `volume_in_usd`

Events cover Solana PumpSwap and Meteora DAMM v2 only, from May 2026 onward. An invalid cursor returns `400`, and the fetch then restarts without a cursor.

## Pull share for one removal transaction

1. `getTransaction(tx_hash, maxSupportedTransactionVersion=0)` through `solana_rpc.py`, cached on disk.
2. In `meta.preTokenBalances` and `meta.postTokenBalances`, find the pool's **SOL account**: the token account holding wSOL (`So11111111111111111111111111111111111111112`) that belongs to the pool.
3. `pull_share = (pre − post) ÷ pre` for that account.
4. Several `remove` events in one transaction give **one** share, from the account's balances before and after the whole transaction.
5. If `pre` is 0, or the SOL account can't be found, set `pull_share = null`, reason `vault_not_found`. Such a removal never counts as a pull and is counted in the summary.

## Figures for each pool

| Field | Meaning |
|---|---|
| `removals_any` | Number of removal transactions |
| `pull_50`, `pull_25`, `pull_90` | Whether any removal transaction reached that share |
| `pulled_within_1h`, `pulled_within_24h` | A ≥50% pull within that time of pool creation |
| `first_pull_min` | Minutes from pool creation to the first ≥50% pull |
| `first_pull_wallet` | `tx_from_address` of that pull |
| `max_pull_share` | Largest single-transaction share |
| `pull_shares_unknown` | Removals with `pull_share = null` |

A pool only counts toward a window once it is old enough to have lived through it, as in the existing `metrics.py`.

**Horizon (decided 2026-12-10):** only liquidity events in the pool's first 30 days count, from graduation up to (not including) day 30. This applies to every removal and pull figure, to `removals.csv`, and to the events behind the wallet labels. Events with no time are dropped. It is `pulls.in_horizon` in Python and `inHorizon` in `web/lib/measure.ts`.

Why: the study follows each graduate for up to 30 days, and every other figure stops there, so removals should too.

**Dust sweep, 2026-12-09 (open question).** At about 20:05 UTC, 26 wallets removed about $1 each from 48 sampled PumpSwap graduates aged 3.7 to 29.4 days, all within 3 minutes. Every one of those removals took 0% of the pool's SOL. Most are inside the horizon, so the horizon doesn't remove them, and PumpSwap "any removal" goes from 0.7% to 4.0%. The pull figures (25/50/90%) are unchanged.

## Unverified

- ~~How to identify the pool's SOL account.~~ **Confirmed on 6 PumpSwap and 6 DAMM v2 removals (2026-12-09, `tests/fixtures/removal_vaults.json`):**
  - PumpSwap: the pool's wSOL associated token account. Its owner is the pool.
  - DAMM v2: `PDA(["token_vault", wSOL, pool], DAMM v2 program)`. Its owner is the DAMM v2 pool authority `HLnpSz…`, which every pool shares, so an owner test would not work.
  - In every case, pre minus post equals CoinGecko's `quote_token_amount` exactly.
- Whether `tx_from_address` is always the wallet that received the liquidity. It's the transaction sender, which may be a bot acting for someone else.
