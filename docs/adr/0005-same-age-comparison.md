# 0005. Compare a token with graduates at the same age, with at least 30 per bucket

- Status: Accepted
- Date: 2026-12-09

## Context

A token that graduated 3 days ago has a same-week cohort that has not reached day 15 or day 30 yet, so a comparison within its week cannot give outcomes. Percentiles taken from a handful of tokens are noise.

## Decision

- Compare a token against graduates of **the same venue** at **the same age** (whole days since pool creation), drawn from every cohort in the frozen snapshot.
- **Minimum bucket: 30 graduates.** If the exact age has fewer, widen to ±1, then ±2, then ±3 days. If there are still fewer than 30, show "not enough graduates at this age yet".
- The card always states the age range and the number of graduates used.
- Percentiles cover: 24h volume, active days, return since launch, max loss, holders (and their change). Pull status is shown as a fact, not a percentile.
- Base rates (share inactive by day 15 / day 30) are built on **volume level only**.

## Consequences

- New tokens get comparisons from day 0.
- Base rates for day 30 depend on the few cohorts old enough at the freeze, so they hit the minimum more often.
