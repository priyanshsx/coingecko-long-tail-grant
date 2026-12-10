// Checks that the web app's two keys are set and accepted, without printing them:
//
//   pnpm check-env
//
// Reads web/.env.local the way `next dev` and `next start` do. Each key is
// tried once against the endpoint the app uses. Exits 1 if anything fails.

import { existsSync } from "node:fs";
import { join } from "node:path";

const file = join(import.meta.dirname, "..", ".env.local");
let failed = false;
const ok = (msg: string) => console.log(`OK    ${msg}`);
const bad = (msg: string) => { console.log(`FAIL  ${msg}`); failed = true; };

if (!existsSync(file)) {
  bad("web/.env.local not found. Create it: cp ../.env .env.local (from web/), then fill in both keys.");
} else {
  process.loadEnvFile(file);
  ok("web/.env.local found");
}

// A known graduate pool and its mint, from the committed study sample
const POOL = "2o2HN1QprYUMHsH5SGRF9ykEJT4s2ByKjMUDp6wcaGR5";
const MINT = "HHprY6RisTvGVxx2wuqW5dNTYBhY9GoeEhMPBoR1oD7W";

async function coingecko(key: string) {
  const r = await fetch(`https://pro-api.coingecko.com/api/v3/onchain/networks/solana/pools/${POOL}`, {
    headers: { "x-cg-pro-api-key": key, accept: "application/json" },
  });
  if (r.ok) return ok("COINGECKO_API_KEY accepted (pro API, onchain pools)");
  const body = await r.json().catch(() => null);
  const why = body?.status?.error_message ?? body?.error ?? "";
  bad(`COINGECKO_API_KEY rejected: HTTP ${r.status} ${why}`.trim()
    + (r.status === 400 || r.status === 401 ? ". The app needs a paid-plan key (Analyst or above), not a Demo key." : ""));
}

async function helius(key: string) {
  const r = await fetch(`https://mainnet.helius-rpc.com/?api-key=${key}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getAccountInfo", params: [MINT, { encoding: "jsonParsed" }] }),
  });
  const body = await r.json().catch(() => null);
  if (r.ok && body?.result?.value?.data?.parsed?.type === "mint") return ok("HELIUS_API_KEY accepted (getAccountInfo)");
  bad(`HELIUS_API_KEY rejected: HTTP ${r.status}${body?.error ? ` ${body.error.message}` : ""}. Get a free key at https://dashboard.helius.dev`);
}

for (const [name, check] of [["COINGECKO_API_KEY", coingecko], ["HELIUS_API_KEY", helius]] as const) {
  const v = process.env[name]?.trim();
  if (!v) bad(`${name} is not set in web/.env.local`);
  else if (/your_key_here/i.test(v)) bad(`${name} is still the placeholder from .env.example`);
  else await check(v).catch((e) => bad(`${name}: could not reach the API (${e.message})`));
}

console.log(failed
  ? "\nFix the lines above, then restart the server (keys are read only at startup)."
  : "\nBoth keys work. Restart the server if you changed .env.local while it was running.");
process.exit(failed ? 1 : 0);
