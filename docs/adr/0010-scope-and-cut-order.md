# 0010. Build order, and what gets dropped first if time runs short

- Status: Accepted
- Date: 2026-12-09

## Context

There are 6 days to the deadline (2026-12-15 23:59:59 UTC) and mostly one builder. The listing requires a working app, a public repo, a demo video of 3 minutes or less, a README with specific sections, and CoinGecko attribution.

## Decision

Build in this order:

1. Rebuilt, verified dataset (graduates only, ≥50% pull rule)
2. Study page
3. Single-token lookup
4. Blink
5. Wallet connect → cards
6. Repeat-pull wallet labels
7. Memo hash onchain

**Never dropped:** README, demo video, screenshots and attribution. Time is reserved for them on 2026-12-14 and 2026-12-15.

**If time runs short:** drop items 4–7, starting from 7.

## Consequences

- The minimum entry that still qualifies is items 1–3 plus the required submission material.
