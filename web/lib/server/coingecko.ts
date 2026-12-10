import "server-only";
import { env, UpstreamBusy, UpstreamConfig, UpstreamError } from "./upstream";

// The only module that calls CoinGecko from the web app. The key is sent
// as a header, never in a URL, and never reaches the browser.
const ROOT = "https://pro-api.coingecko.com/api/v3/onchain";
const BASE = ROOT + "/networks/solana";

async function get(path: string, params: Record<string, string | number> = {}, root = BASE): Promise<any | null> {
  const url = new URL(root + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const r = await fetch(url, { headers: { "x-cg-pro-api-key": env("COINGECKO_API_KEY"), accept: "application/json" } });
  if (r.status === 404) return null;
  if (r.status === 429) throw new UpstreamBusy("CoinGecko rate limit");
  if (r.status === 401 || r.status === 403) {
    throw new UpstreamConfig(`COINGECKO_API_KEY was rejected by CoinGecko (${r.status}; a paid plan key is needed)`);
  }
  if (!r.ok) throw new UpstreamError(`CoinGecko ${r.status}`);
  return r.json();
}

export const pool = (address: string) => get(`/pools/${address}`);

export const hourlyCandles = (address: string) =>
  get(`/pools/${address}/ohlcv/hour`, { aggregate: 1, limit: 1000, currency: "usd", include_empty_intervals: "false" });

export const holdersChart = (token: string) => get(`/tokens/${token}/holders_chart`, { days: 30 });

// Every page of liquidity events (spec 03). An invalid cursor (400) restarts once without one.
export async function liquidityEvents(address: string, maxPages = 50): Promise<any[] | null> {
  const out: any[] = [];
  let cursor: string | undefined;
  let restarted = false;
  for (let i = 0; i < maxPages; i++) {
    let body: any;
    try {
      body = await get(`/pools/${address}/liquidity_events`, cursor ? { cursor } : {});
    } catch (e) {
      if (cursor && !restarted && e instanceof UpstreamError && /400/.test(e.message)) {
        out.length = 0; cursor = undefined; restarted = true; continue;
      }
      throw e;
    }
    if (body === null) return i === 0 ? null : out;
    out.push(...(body.data ?? []));
    cursor = body.meta?.next_cursor;
    if (!cursor) break;
  }
  return out;
}

// USD prices for many tokens; batches of 50 (100 confirmed to work 2026-12-09).
// Tokens it does not price are simply missing from the result.
export async function tokenPrices(mints: string[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (let i = 0; i < mints.length; i += 50) {
    const batch = mints.slice(i, i + 50);
    const body = await get(`/simple/networks/solana/token_price/${batch.join(",")}`, {}, ROOT);
    const prices = body?.data?.attributes?.token_prices ?? {};
    for (const [k, v] of Object.entries(prices)) {
      const n = Number(v);
      if (v !== null && Number.isFinite(n)) out[k] = n;
    }
  }
  return out;
}
