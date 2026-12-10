import "server-only";
import { TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from "../constants";
import { isAddress } from "../solana";
import { tokenPrices } from "./coingecko";
import { tokenAccounts } from "./helius";
import { lookup } from "./lookup";

// GET /api/wallet (spec 07): the wallet's 25 largest holdings by USD,
// each run through the lookup, 5 at a time.
const TOP = 25;

export async function wallet(address: string) {
  if (!isAddress(address)) return { http: 400, body: { error: "invalid_input" } };

  const accounts = (await Promise.all([tokenAccounts(address, TOKEN_PROGRAM), tokenAccounts(address, TOKEN_2022_PROGRAM)])).flat();
  const balances = new Map<string, number>();
  for (const a of accounts) {
    const info = a.account?.data?.parsed?.info;
    const amount = Number(info?.tokenAmount?.uiAmountString ?? 0);
    if (info?.mint && amount > 0) balances.set(info.mint, (balances.get(info.mint) ?? 0) + amount);
  }

  const prices = await tokenPrices([...balances.keys()]);
  const holdings = [...balances].map(([mint, amount]) => ({
    mint, amount, usd: prices[mint] !== undefined ? prices[mint] * amount : null,
  }));
  // Rank by USD; tokens without a price go last, marked "no price"
  holdings.sort((a, b) => (b.usd ?? -1) - (a.usd ?? -1));
  const top = holdings.slice(0, TOP);

  const results: any[] = [];
  for (let i = 0; i < top.length; i += 5) {
    const batch = top.slice(i, i + 5);
    const cards = await Promise.all(batch.map((h) => lookup(h.mint)));
    batch.forEach((h, j) => results.push({ ...(cards[j].body as Record<string, unknown>), holding: { amount: h.amount, usd: h.usd, priced: h.usd !== null } }));
  }

  const compared = results.filter((r) => r.status === "compared");
  const notCovered = results.filter((r) => r.status !== "compared");
  return {
    http: 200,
    body: {
      address,
      counts: { holdings: holdings.length, looked_up: top.length, compared: compared.length,
        not_covered: notCovered.length, too_many_to_compare: Math.max(0, holdings.length - TOP) },
      compared,
      not_covered: notCovered,
    },
  };
}
