// Plain-words definitions shown in ⓘ tooltips (peer review item 2).
// GLOSSARY.md holds the full definitions; keep these in step with it.

export const GRADUATE =
  "A token graduates when its launchpad's bonding curve completes and it moves to an open trading pool: " +
  "pump.fun to PumpSwap, or Meteora's launchpad (DBC) to DAMM v2. Launch Lab checks each one onchain " +
  "and studies only those quoted in SOL.";

// Study figures (peer review items 4 and 5). Each says what the number is
// and what it is out of, in the README's definitions.
export const TERMS = {
  counted:
    "Every graduation read from the chain on these launch days, including tokens quoted in something other " +
    "than SOL. Only SOL-quoted graduates are sampled and measured.",
  measured:
    "Graduates followed for up to 30 days: 2 per UTC hour per venue, the two with the lowest hash of the pool " +
    "address, so the pick has nothing to do with how a token did.",
  launchDays: "The UTC days the graduate pools were created. Each day is its own cohort.",
  active:
    "Active means at least $500 traded in the pool that day. Day N is the 24 hours starting N days after " +
    "graduating. Only graduates old enough to have reached the day count, which is the number after \"of\".",
  return:
    "The last traded price by the end of that day, against the launch price (the close of the first hour with " +
    "a trade after graduating). The median is the middle token: half did better, half worse.",
  maxLoss:
    "For each token, its lowest hourly close in its first 30 days against its launch price. The median is the " +
    "middle token.",
  holders: "Wallets holding the token on day 7, from CoinGecko's holders chart (labelled Beta). The median is the middle token.",
  anyRemoval:
    "Pools where at least one transaction took 1% or more of the pool's SOL in its first 30 days. Smaller " +
    "removals are dust and are ignored. Out of the pools whose liquidity events could be read.",
  pullShare: (n: number) =>
    `Pools where one transaction removed at least ${n}% of the SOL in the pool just before it, in the first ` +
    "30 days. Transactions are never added together.",
  within:
    "Pools with a removal of at least 50% within 1 hour, or 24 hours, of graduating. Only pools old enough " +
    "to have lived through the window count.",
  firstPullMin: "Among pools with a removal of at least 50%, the median minutes from graduating to the first one.",
  split:
    "One wallet's removals, two or more transactions within an hour, that together took at least half of the " +
    "pool's SOL, while no single transaction did. Each share is of the SOL left just before it, so 30% and then " +
    "30% make 51%. Shown so a pull split into smaller transactions is not missed; it is not counted as a pull.",
  curveActive:
    "Each point is the share of graduates with at least $500 traded on that day, out of those old enough to " +
    "reach it. Later days rest on fewer tokens; hover a line for the count.",
  curveReturn:
    "Each point is the median return on that day against the launch price, among graduates old enough to " +
    "reach it. Later days rest on fewer tokens; hover a line for the count.",
  perDay:
    "Graduations each UTC day, counted from every migration transaction onchain, including tokens quoted in " +
    "something other than SOL.",
  youngPools: "Non-graduate PumpSwap pools captured within 48 hours of creation and measured. Day 1 and the pull windows only. None were captured for pools created 11 Dec 12:16 to 13 Dec 08:38 UTC.",
} as const;

// Wallet labels as shown. "deployer" rests on the fee payer of the mint's
// first transaction, not yet checked on known tokens (peer review item 8,
// decision 6), so it reads "likely deployer" until it is.
export const WALLET_LABELS: Record<string, string> = {
  deployer: "likely deployer",
  router: "router",
  lp_bot: "LP bot",
  unclassified: "unclassified",
};
export const walletLabel = (label: string) => WALLET_LABELS[label] ?? label;
// What the rule actually measured, for the same reason
export const walletRule = (label: string, rule: string) =>
  label === "deployer"
    ? "paid for the first transaction of the token of a pool it pulled from; not yet checked on known tokens"
    : rule;
