# 04. Labels for repeat-pull wallets

ADR 0010 item 6. Only wallets behind **≥50% pulls in 3 or more sampled pools**. Each wallet gets exactly one label, chosen by the first rule that matches, and the page shows which rule produced it. No label passes moral judgement: the UI never says "rugger" or "scammer".

| Order | Label | Rule |
|---|---|---|
| 1 | `deployer` | The wallet created the token of the pool it pulled from, in at least one of its pulls. |
| 2 | `router` | The removal transaction calls a known aggregator or router program, from a list kept in the repo. |
| 3 | `lp_bot` | At least **3 add-then-remove cycles in one pool**, and a median time from add to remove of **≤ 60 minutes**. A single add-then-remove is never enough. |
| 4 | `unclassified` | None of the above. |

**Why the cycle rule matters:** a rug is one add at launch and one removal minutes later. The time rule alone would label ruggers as bots.

**A cycle** is one `add` by the wallet followed by its next `remove` in the same pool. Time from add to remove is measured per cycle. The 3 cycles must all be **in one pool** (decided 2026-12-09). Otherwise a wallet that adds and pulls once in each of 3 pools, a serial rug pattern, would be labelled a bot.

## Output

`wallets.csv`: wallet, label, the rule that matched, number of pools pulled, total USD pulled, first and last pull time, and example pool addresses.

## To build

- **The router program list.** It has to be built from programs actually seen in the sampled removal transactions, each one confirmed. No program IDs are assumed here.

## Unverified

- **How to find a token's creator onchain.** Implemented as the fee payer of the oldest transaction on the mint, up to 10 pages of signatures, otherwise unknown. Not yet confirmed on known tokens. On launchpads that pay for token creation on the creator's behalf, this finds the platform's wallet, not the person who launched the token.
