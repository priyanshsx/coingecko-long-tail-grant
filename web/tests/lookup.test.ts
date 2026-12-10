// Lookup rules (spec 05, spec 09) with CoinGecko and Helius mocked
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DAY_S, WSOL } from "../lib/constants";
import { pumpswapExpectedPool, solVault } from "../lib/solana";

const cg = vi.hoisted(() => ({ pool: vi.fn(), hourlyCandles: vi.fn(), holdersChart: vi.fn(), liquidityEvents: vi.fn() }));
const helius = vi.hoisted(() => ({ multipleAccounts: vi.fn(), transaction: vi.fn(), accountInfo: vi.fn() }));
vi.mock("../lib/server/coingecko", () => cg);
vi.mock("../lib/server/helius", () => helius);

const MINT = WSOL.replace("So111", "So112"); // any valid-looking address works for the maths
const NOW = 1_797_000_000;

function poolBody(createdS: number) {
  return { data: { attributes: { name: "T / SOL", base_token_price_usd: "0.001", reserve_in_usd: "1000",
    pool_created_at: new Date(createdS * 1000).toISOString() } } };
}
const candles = (createdS: number, hours: number) => ({ data: { attributes: { ohlcv_list:
  Array.from({ length: hours }, (_, h) => [createdS + h * 3600, 1, 1, 1, 1, 1000]) } } });

async function run(mint = MINT) {
  vi.resetModules();
  vi.spyOn(Date, "now").mockReturnValue(NOW * 1000);
  const { lookup } = await import("../lib/server/lookup");
  return (await lookup(mint)).body as any;
}

beforeEach(() => {
  vi.clearAllMocks();
  helius.multipleAccounts.mockResolvedValue(Array(7).fill(null));
  cg.holdersChart.mockResolvedValue(null);
  cg.liquidityEvents.mockResolvedValue([]);
});

describe("not covered reasons", () => {
  it("invalid_input", async () => expect((await run("nope")).reason).toBe("invalid_input"));
  it("not_a_graduate", async () => {
    cg.pool.mockResolvedValue(null);
    expect((await run()).reason).toBe("not_a_graduate");
  });
  it("past_day_30", async () => {
    cg.pool.mockResolvedValue(poolBody(NOW - 31 * DAY_S));
    expect((await run()).reason).toBe("past_day_30");
  });
  it("failed_inspection", async () => {
    cg.pool.mockResolvedValue(poolBody(NOW - 5 * DAY_S));
    cg.hourlyCandles.mockResolvedValue({ data: { attributes: { ohlcv_list: [] } } });
    const r = await run();
    expect(r.reason).toBe("failed_inspection");
    expect(r.inspector).toEqual(["no_trades_recorded"]);
  });
  it("no_coingecko_data", async () => {
    cg.pool.mockResolvedValue(poolBody(NOW - 5 * DAY_S));
    cg.hourlyCandles.mockResolvedValue(null);
    expect((await run()).reason).toBe("no_coingecko_data");
  });
});

describe("last complete day", () => {
  it("compares age 4.5 on day 3", async () => {
    const created = NOW - 4.5 * DAY_S;
    cg.pool.mockResolvedValue(poolBody(created));
    cg.hourlyCandles.mockResolvedValue(candles(created, 100));
    const r = await run();
    expect(r.status).toBe("compared");
    expect(r.compared_age).toBe(3);
    expect(r.pool).toBe(pumpswapExpectedPool(MINT));
  });
  it("gives figures without percentiles under 1 day", async () => {
    const created = NOW - 0.5 * DAY_S;
    cg.pool.mockResolvedValue(poolBody(created));
    cg.hourlyCandles.mockResolvedValue(candles(created, 12));
    const r = await run();
    expect(r.bucket).toBe("too_new");
    expect(r.percentiles).toBeNull();
    expect(r.figures.volume_24h).toBe(12000);
  });
});

describe("removal cap", () => {
  it("prices the 25 largest of 30 removals and reports 25 of 30", async () => {
    const created = NOW - 3 * DAY_S;
    cg.pool.mockResolvedValue(poolBody(created));
    cg.hourlyCandles.mockResolvedValue(candles(created, 10));
    cg.liquidityEvents.mockResolvedValue(Array.from({ length: 30 }, (_, i) => ({ attributes: {
      kind: "remove", tx_hash: `tx${i}`, tx_from_address: "W", volume_in_usd: String(i),
      block_timestamp: new Date((created + 60 * i) * 1000).toISOString() } })));
    const vault = solVault("pumpswap", pumpswapExpectedPool(MINT));
    helius.transaction.mockImplementation(async () => ({ meta: { err: null,
      preTokenBalances: [{ accountIndex: 0, mint: WSOL, uiTokenAmount: { amount: "100" } }],
      postTokenBalances: [{ accountIndex: 0, mint: WSOL, uiTokenAmount: { amount: "90" } }] },
      transaction: { message: { accountKeys: [{ pubkey: vault }] } } }));
    const r = await run();
    expect(helius.transaction).toHaveBeenCalledTimes(25);
    const priced = helius.transaction.mock.calls.map((c) => Number(String(c[0]).slice(2))).sort((a, b) => a - b);
    expect(priced[0]).toBe(5); // the 5 smallest by USD were left out
    expect(r.pull).toMatchObject({ removals_total: 30, removals_priced: 25, pull_50: false, pull_25: false });
  });
});

describe("input type (mint or wallet)", () => {
  async function kind(acct: unknown) {
    helius.accountInfo.mockResolvedValue(acct);
    const { GET } = await import("../app/api/resolve/route");
    const req = { nextUrl: new URL(`http://x/api/resolve?q=${WSOL}`), headers: new Headers() } as any;
    return (await (await GET(req)).json()).kind;
  }
  it("reads a mint account as a mint", async () =>
    expect(await kind({ owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", data: { parsed: { type: "mint" } } })).toBe("mint"));
  it("reads a token (balance) account as a wallet, not a mint", async () =>
    expect(await kind({ owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", data: { parsed: { type: "account" } } })).toBe("wallet"));
  it("reads a system account as a wallet", async () =>
    expect(await kind({ owner: "11111111111111111111111111111111", data: ["", "base64"] })).toBe("wallet"));
  it("reads an empty address as a wallet", async () => expect(await kind(null)).toBe("wallet"));
});
