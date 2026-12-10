# 0008. Port the lookup to TypeScript and keep it in sync with a parity test

- Status: Accepted
- Date: 2026-12-09

## Context

The live lookup must measure a token with exactly the study's definitions. Running the Python code on Vercel next to Next.js needs Vercel "Services", which is in beta. Whether pandas and numpy fit in a function is untested.

## Decision

- Port the measurement logic from `inspector.py` and `metrics.py` (about 215 lines), plus pull share and bucketing, to TypeScript in `web/`.
- A **parity test** measures every pool in the frozen snapshot from the same saved API responses in both languages. Every figure must match to 6 decimal places.
- A change to any definition changes both versions in the same PR, and the parity test must pass before merging.

## Consequences

- One runtime on Vercel.
- The two versions can drift. The parity test is the safeguard, so it cannot be skipped.
