# 08. Blink and memo

ADR 0010, items 4 (Blink) and 7 (study memo). Mainnet only. A test wallet holds about 0.05 SOL.

Facts below come from the Solana Actions spec and the `@solana/actions` source (npm latest 1.6.6; the repo's last commit was 2024-11-11, so the package works but is no longer actively maintained), checked on 2026-12-09.

## Endpoints

| Route | Method | Purpose |
|---|---|---|
| `/actions.json` | GET, OPTIONS | Maps `/token/*` to `/api/actions/token/*` |
| `/api/actions/token/[mint]` | GET, OPTIONS | Card metadata: icon, title, description, one button |
| `/api/actions/token/[mint]` | POST | Body `{ account }`. Returns an unsigned Memo transaction for that account to sign |

- **CORS:** every Action route returns `ACTIONS_CORS_HEADERS` from `@solana/actions`.
- **Headers:** `X-Action-Version` and `X-Blockchain-Ids` (mainnet `solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`).
- **GET content:** the card summary (2–3 figures and the main percentile), the button **"Stamp this report onchain"**, and a link to `/token/[mint]`.
- **POST:**
  - Rebuild the report with the same logic as `/api/lookup`, served from the same cache.
  - Compute `sha256` of its canonical JSON: keys sorted, numbers rounded to 6 decimals.
  - Build a transaction with one Memo instruction (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`): `launchlab:v1:<sha256>`. The user is fee payer and signer. Recent blockhash comes from Helius.
  - Return it through `createPostResponse`.
- **No action identity.** `ACTION_IDENTITY_SECRET` must not be set. If it is set, the SDK rejects transactions that contain only a Memo instruction ("transaction requires at least 1 non-memo instruction").

## Verifying a report

There is no database, so the server keeps no stamped reports. The token page offers **"Download report JSON"** for the exact report behind the hash. Anyone can then hash the file and compare it with the memo.

## Study memo

- **Script:** `tools/write_study_memo.ts`, run once after the freeze. It reads `data/processed/manifest.json`, computes its SHA-256, and sends `launchlab:v1:study:<sha256>` from the team wallet.
- **Recorded:** the signature goes into the README and `web/data/study.json`, and the study page links to it.
- **Key handling:** the team wallet's secret key lives only in a local file outside git, never in Vercel.

## Done means (accepted)

1. The Action endpoints follow the spec (`actions.json` and CORS).
2. The Action works in a wallet or client that supports Actions, and in dial.to if dial.to loads.
3. The share link shows a preview card on X even if the Blink doesn't unfold.
4. Unfolding on X is a nice extra, not required.

## Unverified

- **Dialect's status.** On 2026-12-09, `docs.dialect.to` didn't resolve, `www.dialect.to` returned Vercel `DEPLOYMENT_PAUSED`, and `dial.to` returned 403 to curl.
- **The Dialect registry:** how long approval takes, and whether it is still running.
- **Which wallets render Actions today.** Test in Phantom and Solflare.
