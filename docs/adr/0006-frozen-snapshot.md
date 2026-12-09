# 0006. Freeze the study and write its hash onchain

- Status: Accepted
- Date: 2026-12-09

## Context

A study rebuilt every day changes its headline daily, and its hash gets hard to explain. Judges need numbers that hold still.

## Decision

- Build the study once at the **freeze: 2026-12-14 00:00 UTC**. It covers the 35 launch days ending 2026-12-13.
- Publish `data/processed/` from that run, unchanged afterwards.
- Write `launchlab:v1:study:<sha256 of manifest.json>` onchain with the Memo program, from a team wallet whose address is in the README.
- The live lookup measures tokens as they are now, but always compares them against the frozen snapshot.

## Consequences

- Anyone can recompute the manifest hash and check it against the memo.
- Cohorts launched after 2026-12-13 are not in the reference set. Live tokens from those days are still measured and compared.
