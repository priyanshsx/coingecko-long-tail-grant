# 07. Wallet

ADR 0010 item 5.

## Input

- **Connect** through the Wallet Standard, so Phantom, Solflare and Backpack are detected without custom code. Proposed package: `@solana/wallet-adapter-react`; confirm when scaffolding that it detects Wallet Standard wallets.
- **Or paste** an address, routed to `/wallet/[address]`. Connecting just routes to the same page. Reading a wallet never asks for a signature.

## Server: `GET /api/wallet?address=<base58>`

1. Validate the address.
2. Helius `getTokenAccountsByOwner` for both token programs:
   - SPL Token: `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`
   - Token-2022: `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`
3. Drop zero balances.
4. Rank by USD value and take the **top 25**. The rest are counted as "not covered: too many to compare".
5. Run each of the 25 through the lookup logic (spec 05), with up to 5 at a time.
6. Return two groups, `compared` and `not_covered` (each with its reason), plus counts.

Cache and limits are the same as spec 05. One wallet request counts as one request against the per-IP limit, but makes up to 25 lookups internally. The CDN cache is per address.

## Prices for ranking (decided 2026-12-09)

- USD prices come from CoinGecko's onchain token price endpoint, batched.
- Tokens it doesn't price go last, marked **"no price"**.

## Unverified

- The batch size of the onchain token price endpoint.
- How long a 25-token wallet takes. Each lookup makes several CoinGecko calls plus Helius calls. Measure it on a real wallet against the 300 s function limit and the per-minute CoinGecko limit (500/min on Analyst).
