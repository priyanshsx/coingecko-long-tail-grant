# 0004. A pull is removing at least 50% of the pool's SOL in one transaction

- Status: Accepted
- Date: 2026-12-09

## Context

The first dataset counted any removal as a pull, so a liquidity provider rebalancing a small position counted the same as draining the pool. CoinGecko liquidity events give the amounts removed, the `tx_hash` and the sender (`tx_from_address`), but not how big the pool was at that moment.

## Decision

- **Pull share** = SOL removed ÷ SOL in the pool just before that transaction. Both numbers come from the removal transaction's pre- and post-balances of the pool's SOL account.
- A **pull** is a pull share of **at least 50%**. Also reported at 25% and 90%.
- Each transaction stands on its own. Several removals by one wallet are **not** combined.
- "Any removal" stays as a secondary figure.

## Consequences

- One `getTransaction` call per removal event.
- For pump.fun graduates, pump.fun's docs say the LP tokens from migration are burned. Large pulls on graduates may therefore be rare, which is itself a finding to report honestly.
- A wallet that drains a pool across several smaller transactions is not counted as a pull. The "any removal" figure covers that case.
