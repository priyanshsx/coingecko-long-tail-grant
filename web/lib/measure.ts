// TypeScript port of the study's measurement (ADR 0008):
//   launchlab/inspector.py   -> candlesFromResponse, inspect
//   launchlab/metrics.py     -> ageFigures, holdersFromResponse
//   launchlab/pulls.py       -> inHorizon, pullShare, pullMetrics
// The parity test (tests/parity.test.ts) checks these against the
// Python outputs to 6 decimals. Change both sides in the same PR.

import {
  ACTIVE_DAY_VOLUME_USD, ANY_REMOVAL_MIN_SHARE, CREATION_TOLERANCE_H, DAY_S, HORIZON_DAYS, PULL_SHARE,
  PULL_SHARE_SENSITIVITY, SPIKE_MULTIPLE, WSOL,
} from "./constants";

export type Candle = { ts: number; open: number; high: number; low: number; close: number; volume: number };
export type Inspection = { candles: Candle[]; status: "clean" | "warn" | "excluded"; flags: string[] };

// ohlcv_list rows: [ts, open, high, low, close, volume]; sorted by time, stable
export function candlesFromResponse(body: unknown): Candle[] {
  const rows = ((body as any)?.data?.attributes?.ohlcv_list ?? []) as unknown[][];
  const num = (x: unknown) => {
    if (x === null || x === undefined || x === "") return NaN;
    const n = Number(x);
    return Number.isFinite(n) ? n : NaN;
  };
  const out = rows.map((r) => ({
    ts: Math.trunc(Number(r[0])), open: num(r[1]), high: num(r[2]),
    low: num(r[3]), close: num(r[4]), volume: num(r[5]),
  }));
  return out.map((c, i) => ({ c, i })).sort((a, b) => a.c.ts - b.c.ts || a.i - b.i).map((x) => x.c);
}

// Audits a pool's candles before anything is computed from them
export function inspect(candles: Candle[], createdS: number): Inspection {
  const flags: string[] = [];
  if (candles.length === 0) return { candles, status: "excluded", flags: ["no_trades_recorded"] };

  const bad = candles.some((c) =>
    [c.open, c.high, c.low, c.close].some((p) => Number.isNaN(p) || p <= 0) || c.high < c.low);
  if (bad) return { candles, status: "excluded", flags: ["corrupted_ticks"] };

  if (candles.some((c) => c.volume < 0)) return { candles, status: "excluded", flags: ["negative_volume"] };

  // Duplicate timestamps: keep the last
  const seen = new Map<number, number>();
  candles.forEach((c, i) => seen.set(c.ts, i));
  if (seen.size !== candles.length) {
    candles = candles.filter((c, i) => seen.get(c.ts) === i);
    flags.push("duplicate_timestamps");
  }

  // Trades recorded well before the pool existed
  const early = createdS - CREATION_TOLERANCE_H * 3600;
  if (candles.some((c) => c.ts < early)) {
    candles = candles.filter((c) => c.ts >= early);
    flags.push("candles_before_creation");
    if (candles.length === 0) return { candles, status: "excluded", flags };
  }

  // Extreme one-hour jumps: kept, flagged
  for (let i = 1; i < candles.length; i++) {
    const j = candles[i].close / candles[i - 1].close;
    if (j > SPIKE_MULTIPLE || j < 1 / SPIKE_MULTIPLE) {
      flags.push("extreme_price_jump");
      break;
    }
  }
  return { candles, status: flags.length ? "warn" : "clean", flags };
}

// [ts, count] from the holders chart, sorted
export function holdersFromResponse(body: unknown): [number, number][] {
  const points = ((body as any)?.data?.attributes?.token_holders_list ?? []) as unknown[][];
  const out: [number, number][] = [];
  for (const [date, count] of points) {
    const t = Date.parse(String(date));
    const n = Number(count);
    if (Number.isFinite(t) && count !== null && count !== "" && Number.isFinite(n)) out.push([Math.floor(t / 1000), n]);
  }
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

export type AgeFigures = {
  age: number; volume_24h: number; active: boolean; active_days: number;
  return: number | null; max_loss: number | null; holders: number | null;
};

export function completeDays(createdS: number, nowS: number): number {
  return Math.max(0, Math.floor((nowS - createdS) / DAY_S));
}

// metrics.age_figures: figures at the end of each complete day d
export function ageFigures(candles: Candle[], holders: [number, number][], createdS: number,
  nowS: number, maxAge = HORIZON_DAYS): AgeFigures[] {
  const out: AgeFigures[] = [];
  const nDays = Math.min(completeDays(createdS, nowS), maxAge + 1);
  if (candles.length === 0 || nDays === 0) return out;

  const launch = candles[0].close;
  let i = 0, h = 0, active = 0;
  let lastClose: number | null = null, minClose: number | null = null, lastHolders: number | null = null;

  for (let d = 0; d < nDays; d++) {
    const start = createdS + d * DAY_S, end = createdS + (d + 1) * DAY_S;
    let volume = 0.0;
    while (i < candles.length && candles[i].ts < end) {
      const c = candles[i];
      lastClose = c.close;
      minClose = minClose === null ? c.close : Math.min(minClose, c.close);
      if (c.ts >= start || d === 0) volume += c.volume;
      i++;
    }
    if (volume >= ACTIVE_DAY_VOLUME_USD) active++;
    while (h < holders.length && holders[h][0] <= end) {
      lastHolders = holders[h][1];
      h++;
    }
    out.push({
      age: d, volume_24h: volume, active: volume >= ACTIVE_DAY_VOLUME_USD, active_days: active,
      return: lastClose !== null ? lastClose / launch - 1 : null,
      max_loss: minClose !== null ? minClose / launch - 1 : null,
      holders: lastHolders,
    });
  }
  return out;
}

// ---- Pulls (pulls.py) ----------------------------------------------------

type TokenBalance = { accountIndex: number; mint: string; uiTokenAmount: { amount: string } };

// Liquidity events from graduation up to (not including) day HORIZON_DAYS;
// events without a time are dropped (pulls.py in_horizon)
export function inHorizon<T>(events: T[], createdS: number): T[] {
  const end = createdS + HORIZON_DAYS * DAY_S;
  return events.filter((e) => {
    const r = ((e as { attributes?: unknown }).attributes ?? e) as { block_timestamp?: string | null };
    const t = Date.parse(r.block_timestamp ?? "") / 1000;
    return Number.isFinite(t) && t < end;
  });
}

export function pullShare(tx: any, vault: string): { share: number | null; reason: string | null } {
  if (!tx) return { share: null, reason: "tx_not_found" };
  if (tx.meta?.err !== null && tx.meta?.err !== undefined) return { share: null, reason: "tx_failed" };
  const keys: string[] = (tx.transaction?.message?.accountKeys ?? []).map((k: any) =>
    typeof k === "string" ? k : k.pubkey);
  const i = keys.indexOf(vault);
  if (i < 0) return { share: null, reason: "vault_not_found" };
  const amount = (list: TokenBalance[] | undefined) => {
    const b = (list ?? []).find((x) => x.accountIndex === i && x.mint === WSOL);
    return b ? BigInt(b.uiTokenAmount.amount) : null;
  };
  const pre = amount(tx.meta?.preTokenBalances);
  const post = amount(tx.meta?.postTokenBalances) ?? BigInt(0);
  if (!pre) return { share: null, reason: "vault_not_found" };
  return { share: Math.max(0, Number(pre - post) / Number(pre)), reason: null };
}

export type Removal = {
  tx_hash: string; block_timestamp: string | null; wallet: string | null;
  volume_in_usd: number; pull_share: number | null; reason: string | null;
};

export function pullMetrics(removals: Removal[], createdS: number, nowS: number) {
  const known = removals.filter((r) => r.pull_share !== null);
  const out: Record<string, unknown> = {
    removals_any: removals.length,
    removals_material: removals.filter((r) => r.pull_share === null || r.pull_share >= ANY_REMOVAL_MIN_SHARE).length,
    pull_shares_unknown: removals.length - known.length,
    max_pull_share: known.length ? Math.max(...known.map((r) => r.pull_share as number)) : null,
  };
  for (const t of PULL_SHARE_SENSITIVITY) {
    out[`pull_${Math.round(t * 100)}`] = known.some((r) => (r.pull_share as number) >= t);
  }
  const pulls = known.filter((r) => (r.pull_share as number) >= PULL_SHARE)
    .sort((a, b) => (a.block_timestamp ?? "").localeCompare(b.block_timestamp ?? ""));
  let firstMin: number | null = null;
  if (pulls.length) {
    const t = Date.parse(pulls[0].block_timestamp ?? "");
    firstMin = Number.isFinite(t) ? (t / 1000 - createdS) / 60 : null;
    out.first_pull_wallet = pulls[0].wallet;
  } else {
    out.first_pull_wallet = null;
  }
  out.first_pull_min = firstMin;
  const ageMin = (nowS - createdS) / 60;
  for (const [label, w] of [["1h", 60], ["24h", 1440]] as const) {
    out[`pulled_within_${label}`] = ageMin < w ? null : firstMin !== null && firstMin <= w;
  }
  return out;
}
