# 0001. Study graduates only, verified onchain

- Status: Accepted
- Date: 2026-12-09

## Context

The first dataset treated every pool on PumpSwap and Meteora DAMM v2 as "pump.fun graduates". In the cohorts captured since 1 Dec, only 36% of PumpSwap pools had a mint ending in `pump`, and the median pool held $0.006 at discovery. Anyone can create a pool on these venues, so most of them are not graduates at all. A mint ending in `pump` is only a naming convention, not proof.

## Decision

- A **graduate** is a token whose venue pool was created by a migration:
  - pump.fun → PumpSwap, paired with SOL.
  - Meteora DBC → DAMM v2.
- Graduate status is verified onchain, by recomputing the pool address (spec 02).
- pump.fun migrations into a pool quoted in something other than SOL (`migrate_v2` with a custom quote) are **not covered**.
- If the Meteora check is not ready by 2026-12-11, that group is labelled **"new DAMM v2 pools"**, not "graduates".
- PumpSwap pools that are not graduates are reported as their own group (ADR 0011), never mixed in.

## Consequences

- Every figure describes a population we can name and check.
- The pipeline needs a Solana RPC provider (ADR 0009).
- The verification rule rests on an inference from the program interface (IDL). It must be confirmed on known pools before use (spec 02, "Unverified").
