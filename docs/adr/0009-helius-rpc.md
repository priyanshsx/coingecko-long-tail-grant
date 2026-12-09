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
- Whether Helius's `getTransactionsForAddress` is available on the free plan is unverified. The design uses only the standard RPC methods.
