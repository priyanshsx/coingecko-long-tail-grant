import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DAY_S, HORIZON_DAYS, MAX_PRICED_REMOVALS, type Venue } from "../constants";
import { compare, type Figure, type Reference } from "../compare";
import {
  ageFigures, candlesFromResponse, completeDays, holdersFromResponse, inHorizon, inspect, pullMetrics, pullShare,
  type Removal,
} from "../measure";
import { dammV2CandidatePools, isAddress, pumpswapExpectedPool, solVault } from "../solana";
import * as cg from "./coingecko";
import * as helius from "./helius";

// GET /api/lookup (spec 05): a compared card or a not-covered card.

export type Reason =
  | "invalid_input" | "not_a_graduate" | "past_day_30" | "failed_inspection" | "no_coingecko_data";

const DATA = join(process.cwd(), "data");
const refs = new Map<string, Promise<Reference>>();

export function reference(venue: Venue): Promise<Reference> {
  if (!refs.has(venue)) {
    refs.set(venue, readFile(join(DATA, "reference", `${venue}.json`), "utf8").then(JSON.parse));
  }
  return refs.get(venue)!;
}

let studyCache: Promise<any> | null = null;
export function study(): Promise<any> {
  studyCache ??= readFile(join(DATA, "study.json"), "utf8").then(JSON.parse);
  return studyCache;
}

// Finds the token's graduate pool by computing its address (spec 02)
async function findGraduatePool(mint: string): Promise<{ venue: Venue; pool: string; body: any } | null> {
  const pump = pumpswapExpectedPool(mint);
  const body = await cg.pool(pump);
  if (body?.data) return { venue: "pumpswap", pool: pump, body };

  const candidates = dammV2CandidatePools(mint);
  const accounts = await helius.multipleAccounts(candidates.map((c) => c.pool));
  for (let i = 0; i < candidates.length; i++) {
    if (!accounts[i]) continue;
    const b = await cg.pool(candidates[i].pool);
    if (b?.data) return { venue: "meteora-damm-v2", pool: candidates[i].pool, body: b };
  }
  return null;
}

function basic(body: any) {
  const a = body?.data?.attributes ?? {};
  const num = (x: unknown) => (x === null || x === undefined || x === "" ? null : Number(x));
  return {
    name: a.name ?? null,
    price_usd: num(a.base_token_price_usd),
    liquidity_usd: num(a.reserve_in_usd),
    pool_created_at: a.pool_created_at ?? null,
  };
}

async function measureRemovals(venue: Venue, pool: string, events: any[]) {
  const rows = events.map((e) => e.attributes ?? e).filter((r) => r.kind === "remove" && r.tx_hash);
  const byTx = new Map<string, any>();
  for (const r of rows.sort((a, b) => String(a.block_timestamp).localeCompare(String(b.block_timestamp)))) {
    if (!byTx.has(r.tx_hash)) byTx.set(r.tx_hash, { ...r, usd: 0 });
    byTx.get(r.tx_hash).usd += Number(r.volume_in_usd ?? 0);
  }
  const all = [...byTx.values()];
  // At most 25 priced per lookup: the largest by USD (spec 05 rule 4)
  const priced = [...all].sort((a, b) => b.usd - a.usd).slice(0, MAX_PRICED_REMOVALS);
  const vault = solVault(venue, pool);
  const removals: Removal[] = [];
  for (let i = 0; i < priced.length; i += 5) {
    const batch = priced.slice(i, i + 5);
    const txs = await Promise.all(batch.map((r) => helius.transaction(r.tx_hash)));
    batch.forEach((r, j) => {
      const { share, reason } = pullShare(txs[j], vault);
      removals.push({ tx_hash: r.tx_hash, block_timestamp: r.block_timestamp ?? null, wallet: r.tx_from_address ?? null,
        volume_in_usd: r.usd, pull_share: share, reason });
    });
  }
  return { removals, total: all.length, priced: priced.length };
}

// Figures are rounded to 6 decimals (as in the study); a token price is
// kept to 6 significant digits instead, since most are far below a cent
function round6(x: unknown, key = ""): unknown {
  if (typeof x === "number") {
    if (!Number.isFinite(x)) return null;
    return key === "price_usd" ? Number(x.toPrecision(6)) : Math.round(x * 1e6) / 1e6;
  }
  if (Array.isArray(x)) return x.map((v) => round6(v));
  if (x && typeof x === "object") return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, round6(v, k)]));
  return x;
}

// One report per mint per 10 minutes on each instance, so the page, the
// downloaded JSON and the Blink's stamped hash describe the same report
const recent = new Map<string, { at: number; result: Promise<{ http: number; body: unknown }> }>();
const TTL_MS = 600_000;

export function lookup(mint: string): Promise<{ http: number; body: unknown }> {
  const now = Date.now();
  const hit = recent.get(mint);
  if (hit && now - hit.at < TTL_MS) return hit.result;
  const result = measure(mint, Math.floor(now / 1000));
  recent.set(mint, { at: now, result });
  result.catch(() => recent.delete(mint));
  if (recent.size > 2000) recent.clear();
  return result;
}

async function measure(mint: string, nowS: number) {
  const measured_at = new Date(nowS * 1000).toISOString().replace(/\.\d+Z$/, "Z");
  const studyHash = (await study().catch(() => null))?.study_hash ?? null;
  const notCovered = (reason: Reason, extra: Record<string, unknown> = {}) =>
    round6({ status: "not_covered", reason, mint, study_hash: studyHash, measured_at, ...extra });

  if (!isAddress(mint)) return { http: 400, body: notCovered("invalid_input") };

  const found = await findGraduatePool(mint);
  if (!found) return { http: 200, body: notCovered("not_a_graduate") };
  const { venue, pool, body } = found;
  const facts = basic(body);
  const createdS = Math.floor(Date.parse(facts.pool_created_at ?? "") / 1000);
  if (!Number.isFinite(createdS)) return { http: 200, body: notCovered("no_coingecko_data", { venue, pool, basic: facts }) };

  const ageDays = (nowS - createdS) / DAY_S;
  const base = { venue, pool, mint, age_days: ageDays, basic: facts };
  if (ageDays > HORIZON_DAYS) return { http: 200, body: notCovered("past_day_30", base) };

  const [candleBody, holdersBody, events] = await Promise.all([
    cg.hourlyCandles(pool), cg.holdersChart(mint), cg.liquidityEvents(pool),
  ]);
  if (!candleBody) return { http: 200, body: notCovered("no_coingecko_data", base) };

  const insp = inspect(candlesFromResponse(candleBody), createdS);
  if (insp.status === "excluded") {
    return { http: 200, body: notCovered("failed_inspection", { ...base, inspector: insp.flags }) };
  }

  // Compare the last complete day; under 1 day old, figures so far only
  const complete = completeDays(createdS, nowS);
  const holders = holdersFromResponse(holdersBody);
  const tooNew = complete === 0;
  const series = tooNew
    ? ageFigures(insp.candles, holders, createdS, createdS + DAY_S)
    : ageFigures(insp.candles, holders, createdS, nowS);
  const at = series[series.length - 1] ?? null;
  const figures = at
    ? ({ volume_24h: at.volume_24h, active_days: at.active_days, return: at.return, max_loss: at.max_loss,
      holders: at.holders } as Record<Figure, number | null>)
    : null;

  const ref = await reference(venue);
  const comparison = figures && !tooNew
    ? compare(ref, at!.age, figures)
    : { bucket: "too_new" as const, percentiles: null, base_rate: null };

  // Pulls (spec 03), at most 25 removals priced
  let pull: Record<string, unknown> = { tracked: false };
  if (events) {
    // Lookups stop at day 30, so this only matters at the edge; kept identical to the study
    const { removals, total, priced } = await measureRemovals(venue, pool, inHorizon(events, createdS));
    const m = pullMetrics(removals, createdS, nowS);
    const wallets = ((await study().catch(() => null))?.wallets ?? []) as any[];
    const w = wallets.find((x) => x.wallet === m.first_pull_wallet);
    pull = { tracked: true, removals_total: total, removals_priced: priced, ...m,
      first_pull_wallet_label: w ? { label: w.label, rule: w.rule, pools_pulled: w.pools_pulled } : null };
  }

  return {
    http: 200,
    body: round6({
      status: "compared",
      reason: null,
      ...base,
      compared_age: at?.age ?? null,
      partial_day: tooNew,
      figures,
      percentiles: comparison.percentiles,
      bucket: comparison.bucket,
      base_rate: comparison.base_rate,
      pull,
      inspector: insp.flags,
      study_hash: ref.study_hash ?? studyHash,
      measured_at,
    }),
  };
}
