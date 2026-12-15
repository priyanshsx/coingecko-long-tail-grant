# Launch Lab docs

Decisions and specs agreed on 2026-12-09, before building started. Terms are defined in [`../GLOSSARY.md`](../GLOSSARY.md).

To change a decision, write a new ADR that supersedes the old one. Changes to definitions or methodology need Priyansh's review.

## Decisions (`adr/`)

| # | Decision |
|---|---|
| [0001](adr/0001-graduates-only-verified-onchain.md) | Study graduates only, verified onchain |
| [0002](adr/0002-graduate-list-from-chain.md) | Build the list of graduates from the chain, not the megafilter |
| [0003](adr/0003-hourly-hash-sampling.md) | 48 per venue per day: 2 per UTC hour, by address hash |
| [0004](adr/0004-pull-definition.md) | A pull is removing at least 50% of the pool's SOL in one transaction |
| [0005](adr/0005-same-age-comparison.md) | Same-age comparison with at least 30 per bucket |
| [0006](adr/0006-frozen-snapshot.md) | Frozen snapshot (15 Dec 00:00 UTC, moved from 14 Dec) with an onchain hash |
| [0007](adr/0007-vercel-nextjs.md) | Everything on Vercel; Next.js and TypeScript |
| [0008](adr/0008-typescript-lookup-parity.md) | Lookup ported to TypeScript, kept in sync by a parity test |
| [0009](adr/0009-helius-rpc.md) | Helius Free as the RPC provider |
| [0010](adr/0010-scope-and-cut-order.md) | Build order, and what gets dropped first |
| [0011](adr/0011-non-graduate-group.md) | Non-graduate PumpSwap pools as their own group (day 1 and pull windows only) |
| [0012](adr/0012-split-pulls.md) | Report split pulls (one wallet, several transactions within an hour) beside pulls |

## Specs (`spec/`)

| Spec | Covers |
|---|---|
| [00](spec/00-product.md) | Product: pitch, users, scope, timeline |
| [01](spec/01-pipeline.md) | Data pipeline |
| [02](spec/02-graduate-verification.md) | Graduate verification |
| [03](spec/03-pull-measurement.md) | Pull measurement |
| [04](spec/04-wallet-classification.md) | Labels for repeat-pull wallets |
| [05](spec/05-lookup-api.md) | Lookup API |
| [06](spec/06-web-app.md) | Web app |
| [07](spec/07-wallet.md) | Wallet |
| [08](spec/08-blink-and-memo.md) | Blink and memo |
| [09](spec/09-testing.md) | Testing |
| [10](spec/10-submission.md) | Submission checklist and video outline |

## Blocking checks (all passed, 2026-12-09)

1. `tools/check_retention.py`: CoinGecko still serves candles and liquidity events by address for pools it no longer lists (40 of 40 per venue). ADR 0002 is unblocked.
2. Graduate address rule: true for all 458 SOL-quoted pump.fun migrations in 18.7 hours and for 148 of 148 Meteora migrations across the 7 configs; false for 20 non-graduates per venue. Fixtures in `tests/fixtures/`. See spec 02.
3. DBC-restricted DAMM v2 configs: 7 onchain, the same 7 the docs list (`data/reference/dbc_configs.json`).
4. SOL vault in removal transactions: confirmed on 6 + 6 real removals. See spec 03.
