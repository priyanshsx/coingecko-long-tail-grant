# 0011. Report non-graduate PumpSwap pools as their own group

- Status: Accepted
- Date: 2026-12-09

## Context

Most PumpSwap pools are not graduates. In the cohorts captured from 1 Dec, they are mostly near-empty pools with frequent early removals, which is a finding in itself. They can only be found through the megafilter, which drops such pools within about a week, so only pools captured while young are usable.

## Decision

- Only pools whose **capture time is within 48 hours of their creation** and that fail the graduate check.
- Report **day-1 figures and pulls within 1h and 24h only**. There are no day-7 figures; see below.
- Label: *"PumpSwap pools not created by a pump.fun migration, captured within 48h of creation."*
- Shown on the study page only, never used in lookups.

## Why there are no day-7 figures

- **The existing registry records no capture time.** File modification times were reset by git, so its pools cannot be shown to meet the 48h rule.
- **Collection therefore has to start fresh.** A collector that records `captured_at` runs from 2026-12-09 until the freeze.
- **That gives only 4–5 days.** The earliest pools captured on 2026-12-09 reach day 7 on 2026-12-16, after the freeze (2026-12-14 00:00 UTC), so no day-7 figure is possible in the snapshot.
- **The recent registry days don't fix it.** Even if the registry was written by the 2026-12-09 08:17 UTC run (`summary.json`'s `generated_at`, unconfirmed), only pools from about 2026-12-07 08:00 onward were under 48h old at capture. Their day 7 also falls after the freeze.

**Resolution (confirmed 2026-12-09):** report day 1 and the 1h and 24h pull windows only.

## Consequences

- No day-7, day-15 or day-30 figures for this group in the snapshot.
- A forward collector (spec 01, step 6) has to run at least every 24 hours from 2026-12-09 until the freeze.
