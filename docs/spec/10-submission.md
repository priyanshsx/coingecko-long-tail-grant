# 10. Submission

Listing: superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data. Deadline **2026-12-15 23:59:59 UTC**; winners 2026-12-22. This work can never be dropped (ADR 0010).

## Required by the listing

- [ ] Link to the live app (`*.vercel.app`)
- [ ] Public GitHub repo
- [ ] Demo video, **3 minutes or less**, on YouTube, Loom or X, viewable by anyone with the link
- [ ] README with:
  - [ ] setup steps
  - [ ] an `.env.example` with no real keys
  - [ ] a "How CoinGecko API is used" section
  - [ ] a "How Solana is used" section
  - [ ] 2–4 screenshots or GIFs
  - [ ] for an existing project, what was built from 1 Dec onward
- [ ] CoinGecko attribution wherever its data is shown
- [ ] No API keys committed anywhere in git history

## Also from the listing

- Built during the hackathon. The repo's first commit is 2026-12-09, so it was built during the hackathon.
- One project per track, entered once as a team.
- Not allowed: slides, mock-ups or concept videos with no working build; a reskinned template or Builder Kit recipe; fabricated results.

## README sections

- **How CoinGecko API is used:** every endpoint, what it's used for, and caching.
- **How Solana is used:**
  - the graduate list and verification are built from onchain data
  - pull shares come from removal transactions
  - wallet reading
  - the Blink with a user-signed Memo
  - the study hash memo, with its transaction link
- **Methodology and known limits:** from the study page.
- **Team wallet address and the study memo signature.**

## Video outline (≤ 3:00)

| Time | Content |
|---|---|
| 0:00–0:20 | The problem and the pitch |
| 0:20–1:00 | The study: headline figure (chosen after the freeze), pulls, graduations per day |
| 1:00–1:50 | Live lookup of a current graduate: percentiles, base rate, pull status |
| 1:50–2:15 | Wallet cards: compared and not covered |
| 2:15–2:40 | Blink: stamp a report onchain and show the transaction |
| 2:40–3:00 | How it's verified: onchain graduate check, study hash memo, the repo |

## Judging criteria (from the listing) and where each is answered

| Criterion | Answered by |
|---|---|
| Usefulness | Lookup and wallet cards for user 1 (spec 00) |
| CoinGecko data at work | The data behind every figure; README section |
| Execution | Live app; a judge can run it from the README |
| Solana integration | Onchain graduate list, pull shares, wallet, Blink, memos |
| Design and demo | Spec 06 style, the video outline |
| Track lens: original, accurate, shareable | The pull findings, verified population, share card |
