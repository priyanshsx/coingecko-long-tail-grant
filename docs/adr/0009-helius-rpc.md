# 0009. Use Helius Free as the Solana RPC provider

- Status: Accepted
- Date: 2026-12-09

## Context

The graduate list, pull shares and wallet balances need past transactions (`getSignaturesForAddress`, `getTransaction`) and account reads. Public RPC rate limits are too low for this.

## Decision

- Use **Helius Free**: 1M credits a month, 10 RPC requests a second, past transactions included (helius.dev/pricing, checked 2026-12-09).
- The key is used only by the pipeline and the Vercel functions, never in the browser.
- The browser wallet uses the wallet's own connection to sign.
- In the pipeline, `launchlab/solana_rpc.py` is the only module that calls Helius.

## Consequences

- The pipeline is limited to 10 requests a second, so a full 35-day build takes about an hour of RPC time.
- **Update 2026-12-09:** Helius's `getTransactionsForAddress` works on the Free plan. It returns full parsed transactions, 100 a page, filtered by block time and status. On 2026-12-08 it gave the same migrations as `getSignaturesForAddress` + `getTransaction` for both venues (733 and 1,777), about five times faster, so `graduates.py` uses it. Measured throughput on single `getTransaction` calls was about 5 a second, not 10.
- While the pipeline runs, it uses the whole rate limit. A lookup on the same key then gets `429`. Use a separate Helius key for the Vercel functions.
