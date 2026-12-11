# 0012. Report split pulls beside pulls

- Status: Accepted (reviewed by Priyansh, 2026-12-11)
- Date: 2026-12-11
- Adds to: [0004](0004-pull-definition.md), which is unchanged

## Context

ADR 0004 counts a pull only when one transaction removes at least 50% of the pool's SOL, and never combines transactions. In the peer review (decision 2), Priyansh agreed with that, but asked to also report how often one wallet takes half or more across several transactions within an hour. Otherwise a pull split into smaller transactions would be invisible.

## Decision

- A **split pull** is one wallet's removals, two or more transactions, all within **60 minutes** of the first, that together take at least **50%** of the pool's SOL.
- **Together** means compounded, not added: `1 − (1 − s₁)(1 − s₂)…`, where each `s` is that transaction's pull share (SOL removed ÷ SOL just before it). This is the share of the pool's SOL they took together, had nothing else changed the pool in between. It needs no data beyond the existing per-transaction shares.
- The wallet is `tx_from_address`, as for pulls. Removals with an unknown share are left out. Only removals in the pool's first 30 days count, as for every removal figure.
- Per pool (`pools.csv`): `max_split_share`, `pull_50_split`, and `pull_50_split_only` (a split pull and no single-transaction pull: the loophole itself).
- Per group (`summary.json`): `share_pull_50_split` and `share_pull_50_split_only`, over pools with liquidity tracked.
- **The pull definition does not change.** Pulls, `pull_50`, and every figure built on them stay as in ADR 0004. Split pulls are reported next to them on the study page only. The lookup does not show them, so the TypeScript port and its parity test are unchanged.

## Why compounded

Adding shares overstates: 30% then 30% of what is left is 51% of the starting SOL, not 60%. Summing SOL amounts would need the pool's balance before the first transaction, which the per-transaction shares already encode. Swaps between the removals change the pool, so the compounded share is an approximation when trading happens in the same hour; on the pools this matters for, trading has usually stopped.

## Consequences

- Before this change, on the data of 2026-12-10: no graduate pool on either venue had a split-only pull. Among the 98 non-graduate pools, 16 had a split pull and all 16 also had a single-transaction pull.
- One more row in each venue's liquidity block on the study page.
