# Launch Lab: peer review guide

For Peer. This guide covers:

- how to run the project on your machine
- what was built and how it works
- a list of manual checks
- a place for your review comments
- Make sure to view this file in preview mode (if viewing in local)

---

## 1. Run it locally

### What you need

- Python 3.12, Node 24, and pnpm.
- Use .env file shared privately 

### Steps

```bash
git clone https://github.com/priyanshsx/coingecko-long-tail-grant.git
cd coingecko-long-tail-grant
git checkout main && git pull

# 1. Keys (never commit these files; both are gitignored)
cp .env.example .env
#    fill in COINGECKO_API_KEY and HELIUS_API_KEY in .env

# 2. Python pipeline
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m pytest -q tests            # expect: 125 passed

# 3. Web app
cd web
pnpm install
cp ../.env .env.local                          # the app reads its keys ONLY from web/.env.local
pnpm check-env                                 # expect: both keys OK (never prints them)
pnpm test                                      # expect: 3048 passed
pnpm build && pnpm start                       # open http://localhost:3000
```

`pnpm dev` also works, but `pnpm build && pnpm start` runs exactly what Vercel will run.

### One-command checks

From the repo root, with the app running:

```bash
.venv/bin/python tools/smoke.py http://localhost:3000   # expect: 20/20 passed
tools/freeze.sh --rehearse                              # full freeze run, about 25 min; don't commit its outputs
```

After a rehearsal, put the files back with:

```bash
git checkout -- data/processed data/registry data/reference web/data web/tests/fixtures/parity
```

### If a lookup says "busy, try again" or "Server not configured"

Almost always a key problem, not load:

1. Run `pnpm check-env` in `web/`. It says which key is missing, still the placeholder, or rejected.
   - CoinGecko needs a **paid-plan key**, Analyst or above. A Demo key is rejected.
   - Helius: a free key from https://dashboard.helius.dev works.
2. The keys must be in **`web/.env.local`**. The root `.env` is for the Python pipeline only.
3. **Restart** `pnpm start` / `pnpm dev` after editing `.env.local`. Keys are read only at startup.
4. The server terminal logs the real cause, for example `resolve failed: HELIUS_API_KEY was rejected by Helius (401)`.

A true "busy, try again" means CoinGecko or Helius rate-limited the request. Wait a minute and try again.

> **You don't need to rebuild the dataset to review the app.** The finished study is committed in `data/processed/` and `web/data/`. Rebuilding (`launchlab/build_dataset.py`) takes about 25 minutes with a warm cache and uses a lot of the Helius key.

---

## 2. What was built

**The question:** when a token "graduates" from a launchpad (pump.fun → PumpSwap, or Meteora's launchpad → DAMM v2), what usually happens to it next? And for any new token, is it doing better or worse than other graduates of the same age?

**Launch Lab answers it in two parts:**

1. **The study.** A fixed, frozen sample of real graduates, followed from day 0 to day 30:
   - how many are still trading
   - what happened to the price
   - how many holders they have
   - how often someone pulled the liquidity
2. **The lookup.** Paste a token, or connect a wallet, and see where each token ranks among graduates **of the same age**, as percentiles.

### How it works

```mermaid
flowchart LR
  subgraph Chain["Solana (Helius RPC)"]
    M[Migration transactions]
    R[Removal transactions]
    W[Wallet token accounts]
  end
  subgraph CG["CoinGecko API"]
    C[Hourly candles]
    H[Holders chart]
    L[Liquidity events]
  end

  M -->|graduates.py: find and verify every graduate,<br/>sample 2 per hour| S[(Sample:<br/>48 per venue per day)]
  S --> B[build_dataset.py:<br/>measure each pool]
  C --> B
  H --> B
  L --> B
  R -->|pull share = SOL removed ÷ SOL before| B
  B --> D[(data/processed/<br/>CSV + summary + manifest)]
  D -->|export_web.py| WD[(web/data/<br/>reference sets + study.json)]

  WD --> APP[Next.js app on Vercel]
  C -.live.-> APP
  H -.live.-> APP
  L -.live.-> APP
  R -.live.-> APP
  W -.live.-> APP
  APP --> P1["/study"]
  APP --> P2["/token/[mint]"]
  APP --> P3["/wallet/[address]"]
  APP --> P4[Blink: stamp a report's hash onchain]
```

### The pieces

| Piece | What it does | Where |
|---|---|---|
| **Graduate list** | Reads every migration transaction from the chain. Keeps a pool only if its address can be recomputed from the launchpad's rules, which proves it's a real graduate and not a lookalike. SOL pairs only. | `launchlab/graduates.py`, `verify.py` |
| **Sample** | 2 graduates per UTC hour per venue, picked by the lowest SHA-256 of the pool address. The pick can't depend on how a token did. | `graduates.py` |
| **Measurements** | From CoinGecko: volume, active days, return, max loss and holders, for each day of age 0–30. | `metrics.py`, `build_dataset.py` |
| **Pulls** | For each liquidity removal, read the transaction onchain: SOL removed ÷ SOL in the pool just before. A **pull** is one transaction taking ≥ 50%; 25% and 90% are also reported. | `pulls.py` |
| **Wallet labels** | Wallets that pulled from 3 or more sampled pools are labelled by fixed rules: deployer, router, LP bot or unclassified. | `wallets.py` |
| **Non-graduates** | A comparison group: PumpSwap pools that did **not** come from a pump.fun migration, captured within 48 hours of creation. | `collect_young.py` |
| **Web app** | Next.js. The study page reads the frozen data. Token and wallet pages measure live with the **same rules**, ported to TypeScript. A parity test proves the two give identical figures on all 2,880 pools. | `web/` |
| **Freeze and hash** | On 2026-12-14 00:00 UTC the data is frozen. The SHA-256 of `manifest.json` is written onchain in a Memo from the team wallet, so anyone can check the data wasn't changed afterwards. | `tools/freeze.sh`, `web/scripts/write-study-memo.ts` |

### How a token lookup decides what to show

```mermaid
flowchart TD
  A[Paste a mint] --> B{Valid address?}
  B -- no --> X1[Not covered: invalid input]
  B -- yes --> C{Recomputed graduate pool<br/>exists on PumpSwap or DAMM v2?}
  C -- no --> X2[Not covered: not a graduate]
  C -- yes --> D{Older than 30 days?}
  D -- yes --> X3[Not covered: past day 30]
  D -- no --> E{Under 1 day old?}
  E -- yes --> T[Figures so far, too new to compare]
  E -- no --> F[Compare its last complete day with graduates<br/>of the same age, at least 30 of them, widened ±1–3 days if needed]
  F --> G[Percentiles + base rate + pull status + report hash]
```

### Headline figures in the current data (not frozen yet)

| | PumpSwap | Meteora DAMM v2 |
|---|---|---|
| Graduates sampled | 1,440 | 1,440 |
| Active on day 1 (≥ $500 traded) | 10.6% | 0.07% |
| Active on day 7 | 3.4% | 0.09% |
| Pulled ≥ 50% in one transaction | 0.07% | 98.0% |
| Any removal (≥ 1% of the SOL) | 0.35% | 99.0% |
| Median minutes to first pull | 50 | 4 |

Graduations counted onchain over 30 days: 24,367 pump.fun and 51,390 Meteora. 47 wallets pulled from 3 or more sampled pools.

---

## 3. Decisions to look at closely

These are method choices. A second pair of eyes matters most here.

| # | Decision | Where it's written |
|---|---|---|
| 1 | Only graduates **verified onchain** count; non-SOL pairs are excluded | ADR 0001, spec 02 |
| 2 | A **pull** is one transaction removing ≥ 50% of the pool's SOL; transactions are never added together | ADR 0004, spec 03 |
| 3 | Removals count only in a pool's **first 30 days** (added 2026-12-10) | spec 03 |
| 4 | "Any removal" ignores **dust below 1%**. This came from a sweep on 2026-12-09 that removed about $1 each from 48 dead pools. Added 2026-12-10. | spec 03 |
| 5 | **No router confirmed.** The only candidate was the Meteora DBC program itself. | spec 04, `data/reference/routers.json` |
| 6 | Token creator = **fee payer of the mint's first transaction**. Not yet checked on known tokens. | spec 04 |
| 7 | **Open: how to present Meteora.** 98% of its graduates are pulled within minutes, which matches Meteora unlocking most of the liquidity at migration. The day-1 median return reads +0.0% only because nothing trades after the pull. | README Known limits |

---

## 4. Manual checks

Run against `http://localhost:3000`, and again against the Vercel URL after the deploy. Tick each one and add a note when something is off.

**Test addresses:**
- PumpSwap graduate (2–25 days old): any recent pool's `base` in `data/registry/graduates/pumpswap/<latest day>.json`. On 2026-12-10, `BGws5ESUnTMEmCu3wqA6Ev6vg5EtvJhZsCFNHtxxpump` worked.
- Meteora graduate: the same, from `data/registry/graduates/meteora-damm-v2/`. For example `Ax9dujbiyuzJTJxzRZSV2oWNR9AkTXJ3aTncravMnL8X`.
- Not a graduate: USDC, `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`.
- Wallet: `8TPACXaKotSZ7WXktfmKDRhgoypyGXNzo1ctr2YBzxLc` (the top repeat-pull wallet), or your own.

Graduates older than 30 days are "not covered", so pick a recent one. `tools/smoke.py` picks them for you.

### Home `/`

| ✓ | Check | Expected |
|---|---|---|
| [ ] | Page loads | Pitch, search box, wallet connect, 3 study figures, "Data provided by CoinGecko" in the footer |
| [ ] | Paste a **token mint**, press Look up | Goes to `/token/<mint>` |
| [ ] | Paste a **wallet address** | Goes to `/wallet/<address>` |
| [ ] | Paste nonsense | Says it isn't a valid address; no crash |
| [ ] | Connect a wallet (Phantom, Backpack, …) | Goes to your wallet page. **Never asks for a signature.** |
| [ ] | Tab icon | The Launch Lab favicon |

### Study `/study`

| ✓ | Check | Expected |
|---|---|---|
| [ ] | Findings table | Both venues; shares show their denominator ("of 1,384"); "Any removal (≥ 1% of the pool's SOL)" row |
| [ ] | Charts | Share active by day, median return, graduations per day; hovering shows values |
| [ ] | Non-graduate section | Pools measured, active on day 1, pulls |
| [ ] | Repeat-pull wallets | Table with labels; each wallet links to Solscan |
| [ ] | Method and Known limits | Includes the 30-day window line and the Meteora note |
| [ ] | Study hash | Shown at the bottom; matches `web/data/study.json` |
| [ ] | Attribution | "Data provided by CoinGecko" next to each chart or table, linking to coingecko.com/en/api |

### Token `/token/<mint>`

| ✓ | Check | Expected |
|---|---|---|
| [ ] | PumpSwap graduate | "Compared on day N … with X sampled graduates"; 5 figures with percentiles; base-rate line; pull box; price, liquidity, graduated time, pool |
| [ ] | Meteora graduate | Same layout; the pull box usually says **Pulled**, with the share, the minutes after graduating and the wallet |
| [ ] | USDC | **Not covered: not a graduate**, with the reason in one line |
| [ ] | Under 1 day old (newest sample) | "Too new to compare", figures so far |
| [ ] | Download report JSON | Downloads; contains `study_hash` and `measured_at` |
| [ ] | Share button | Copies the page link |
| [ ] | Share image (`/token/<mint>/opengraph-image`) | A PNG card |
| [ ] | Stamp this report onchain | Opens dial.to. **Works only on the deployed URL**; dial.to can't reach localhost. |
| [ ] | Footer | "Past data only, not financial advice", study hash, CoinGecko attribution |

### Wallet `/wallet/<address>`

| ✓ | Check | Expected |
|---|---|---|
| [ ] | Wallet with tokens | Address shown; "N tokens held …"; two groups: **Compared** and **Not covered**, each with a reason |
| [ ] | Large wallet (many tokens) | Only the 25 largest by USD are looked up, and the page says so; may take 10–30 s |
| [ ] | Click a compared card | Opens its token page |

### Blink and API (deployed URL only, except the curl checks)

| ✓ | Check | Expected |
|---|---|---|
| [ ] | `curl <url>/actions.json` | JSON with `rules` |
| [ ] | `curl -i <url>/api/actions/token/<mint>` | 200, `Access-Control-Allow-Origin: *`, `X-Action-Version` header |
| [ ] | Open the Blink on dial.to and sign | One Memo transaction, `launchlab:v1:<hash>`, visible on Solscan. **It costs a small fee in SOL.** |
| [ ] | Call `<url>/api/lookup?mint=<mint>` 40 times in a minute from one IP | Some return 429 (limit 30 a minute per IP, counted per server instance; also on `/api/resolve` and `/api/wallet`) |

### Safety

| ✓ | Check | Expected |
|---|---|---|
| [ ] | View page source and the network tab on any page | No API key anywhere (`tools/smoke.py` checks this too) |
| [ ] | `git log --all -p \| grep -i "api_key=\|x-cg-pro"` | Nothing except code that reads env vars |
| [ ] | Vercel env vars | `COINGECKO_API_KEY` and `HELIUS_API_KEY`, **not** `NEXT_PUBLIC_`; the Helius key is a separate one from the pipeline's |

### Pipeline (optional, longer)

| ✓ | Check | Expected |
|---|---|---|
| [ ] | `.venv/bin/python launchlab/graduates.py` | Scans only missing days; 0 failed checks |
| [ ] | `tools/freeze.sh` (before the freeze) | Refuses and tells you to use `--rehearse` |
| [ ] | `tools/freeze.sh --rehearse` | Every step passes and prints a study hash marked not frozen |

---

## 5. Review comments

Add one row per comment. Severity: **blocker** (must fix before the freeze or submission), **should** (fix if time allows), **nit** (minor).

| # | Area / file | Comment | Severity | Status |
|---|---|---|---|---|
| 1 | Token card | No plain-English summary. Add one verdict sentence at the top; reword every row in trader language; percentiles as "more than X% of tokens its age"; "Max loss +0.0%" reads as an error | blocker | done (#11) |
| 2 | Everywhere | "Graduate" is never explained. Define it in the hero and add an ⓘ wherever it first appears on a page. Card says "since launch", study says "graduated": use one term | blocker | done (#13) |
| 3 | Study, Liquidity pulls | Meteora's 98% "pulled" is largely by design (owner can withdraw at migration). Present it as "liquidity withdrawn after migration" in its own section; compare venues on trading and returns only | blocker | done (#14) |
| 4 | Study, Liquidity pulls | Section is hard to follow. Add a one-line definition of a pull and an ⓘ on each row | should | done (#16) |
| 5 | Study, all tables and charts | Add ⓘ tooltips explaining each figure in plain words | should | done (#16) |
| 6 | Study charts | Day-30 lines rest on 14/13 tokens but are drawn at full strength. Fade or stop lines when fewer than 30 tokens remain | should | done (#18); nothing fades yet: every point has ≥ 60 graduates |
| 7 | Repeat pullers table | Includes cleanup bots (28 pools for $0.145). Set a minimum USD removed or show USD per pull; sort by USD | should | done (#17): wallets under $100 hidden, sorted by USD |
| 8 | Repeat pullers table | "Deployer" label depends on the unverified fee-payer rule (decision 6). Verify on known tokens or label "likely deployer" | should | done (#17): labelled "likely deployer"; rule not yet checked on known tokens |
| 9 | Home hero | "Follows every token that graduated" overclaims: every graduation is read, 2,880 are followed | should | done (#13) |
| 10 | Header, study hash panel | Shows "frozen 2026-12-14" before the freeze. Show "freezes 14 Dec" until then | should | done (#19) |
| 11 | Pools that did not graduate | Rests on 98 pools (39 for day 1). Put the sample size in the heading | nit | done (#19) |
| 12 | API routes | A missing API key returns "busy, try again"; should say the server is missing a key | should | done (#9) |

### Decisions: agree or change?

| # | Decision (section 3) | Agree? | If not, what instead |
|---|---|---|---|
| 1 | Verified graduates only | Yes | |
| 2 | Pull = one transaction ≥ 50% | Yes | Also report how many pools had ≥ 50% removed across several transactions by one wallet within an hour, so the splitting loophole is visible |
| 3 | 30-day removal window | Yes | |
| 4 | 1% dust floor for any removal | Yes | |
| 5 | No router confirmed | Yes | |
| 6 | Creator = fee payer of the mint's first transaction | Change | Check on ~10 known tokens before the freeze; until then, label "likely deployer" |
| 7 | Meteora presentation | Change | Separate section, "liquidity withdrawn after migration", explaining the design; no side-by-side pull comparison with PumpSwap |

### Changes required

Filled in after the review. Each item becomes a PR.

- [x] Comment 1: plain-English token card (#11)
- [x] Comments 2, 9: define "graduate", stop overclaiming coverage (#13)
- [x] Comment 3, decision 7: Meteora withdrawals in their own section, no pull comparison with PumpSwap (#14)
- [x] Decision 2: split pulls reported beside pulls (#15, ADR 0012). ADR 0012 is still **Proposed**: needs Priyansh's review
- [x] Comments 4, 5: ⓘ tooltips on the study page (#16)
- [x] Comments 7, 8, decision 6 label: repeat wallets per venue, by USD, "likely deployer" (#17)
- [x] Comment 6: faded curves below 30 graduates (#18)
- [x] Comments 10, 11: "freezes 14 Dec" wording, non-graduate sample size (#19)
- [x] Comment 12: missing-key error (#9)
- [ ] Decision 6: check the creator rule (fee payer of the mint's first transaction) on ~10 known tokens before the freeze; until then the label stays "likely deployer"

### Sign-off

- [ ] Ran it locally and all manual checks pass, or the failures are listed above
- [ ] Method decisions reviewed
- [ ] OK to freeze on 2026-12-14 00:00 UTC

