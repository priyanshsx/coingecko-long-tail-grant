# 09. Testing

The scope was accepted on 2026-12-09. Tests never call the network: fixtures are real responses saved to `tests/fixtures/` (Python) and `web/tests/fixtures/` (TypeScript), with no keys in them.

## Python (`pytest`)

| Area | Test |
|---|---|
| `inspector.py` | Every exclude, flag and dedupe rule on hand-made candle frames |
| `metrics.py` | Checkpoints, activity thresholds, returns, max loss, days underwater, and the eligibility-by-age rule |
| `verify.py` | The address rule is true on ~20 confirmed pump.fun graduates and false on ~20 non-graduates, plus the same for Meteora (spec 02) |
| `pulls.py` | Pull share on saved removal transactions, the one-share-per-transaction rule, and the `vault_not_found` path |
| `graduates.py` | Saved migration transactions: real migrations kept, "already migrated" no-ops dropped |
| Sampling | Same input gives the same sample; 2 per hour; ascending address-hash order |
| `wallets.py` | Rule order; a single add-then-remove is never `lp_bot`; 3 cycles spread across pools is not; ≥3 cycles in one pool with median ≤60 min is |

## TypeScript (`vitest`)

| Area | Test |
|---|---|
| **Parity** (ADR 0008) | Every pool in the frozen snapshot, measured from the same saved responses, matches the Python figures to 6 decimals. **This blocks merging.** |
| Buckets | Widening ±1/±2/±3, the minimum of 30, and the `insufficient` path |
| Percentiles and base rates | Known small distributions with ties |
| Not covered | Every reason code |
| Last complete day | Age 4.5 compares day 3; age 0.5 gives figures without percentiles |
| Volume levels | Quintiles → terciles → no level at the 30 minimum |
| Removal cap | Over 25 removals: the 25 largest by USD are priced, and "25 of N" is reported |
| Input type | A mint account, a token (balance) account and a wallet, each read the right way |
| Memo | Exact canonical JSON → known SHA-256 → memo string |

## Not in scope

End-to-end browser tests. The demo run covers that path.
