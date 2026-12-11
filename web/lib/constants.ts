// Every threshold and address the web app uses. Mirrors launchlab/config.py;
// a change to a definition changes both in the same PR (ADR 0008).

export const WSOL = "So11111111111111111111111111111111111111112";
export const PUMP_PROGRAM = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";
export const PUMPSWAP_PROGRAM = "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA";
export const DAMM_V2_PROGRAM = "cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG";
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const ATA_PROGRAM = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
export const MEMO_PROGRAM = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

// The 7 DBC-restricted DAMM v2 configs found onchain (data/reference/dbc_configs.json)
export const DBC_CONFIGS = [
  "2c4cYd4reUYVRAB9kUUkrq55VPyy2FNQ3FDL4o12JXmq",
  "2nHK1kju6XjphBLbNxpM5XRGFj7p9U8vvNzyZiha1z6k",
  "7F6dnUcRuyM2TwR8myT1dYypFXpPSxqwKNSFNkxyNESd",
  "A8gMrEPJkacWkcb3DGwtJwTe16HktSEfvwtuDh2MCtck",
  "AkmQWebAwFvWk55wBoCr5D62C6VVDTzi84NJuD9H7cFD",
  "DbCRBj8McvPYHJG1ukj8RE15h2dCNUdTAESG49XpQ44u",
  "Hv8Lmzmnju6m7kcokVKvwqz7QPmdX9XfKjJsXz8RXcjp",
];

export type Venue = "pumpswap" | "meteora-damm-v2";
export const VENUE_NAMES: Record<Venue, string> = {
  pumpswap: "PumpSwap",
  "meteora-damm-v2": "Meteora DAMM v2",
};

export const DAY_S = 86400;
export const HORIZON_DAYS = 30;
export const ACTIVE_DAY_VOLUME_USD = 500;
export const CREATION_TOLERANCE_H = 1;
export const SPIKE_MULTIPLE = 1000;
export const MIN_BUCKET = 30;
export const MAX_WIDEN = 3;
export const PULL_SHARE = 0.5;
export const PULL_SHARE_SENSITIVITY = [0.25, 0.5, 0.9];
export const ANY_REMOVAL_MIN_SHARE = 0.01;
export const MAX_PRICED_REMOVALS = 25;
export const DECIMALS = 6;

// Repeat-pull wallets: >= 50% from this many sampled pools (config.REPEAT_PULL_MIN_POOLS)
export const REPEAT_PULL_MIN_POOLS = 3;
// Display only: the study's wallet tables leave out wallets that removed less
// than this in total, which are cleanup bots sweeping dead pools (peer review item 7)
export const WALLET_TABLE_MIN_USD = 100;
