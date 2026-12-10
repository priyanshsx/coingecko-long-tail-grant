// Address maths and pull share, on the same onchain fixtures as pytest
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { WSOL } from "../lib/constants";
import { dammV2CandidatePools, dammV2Pool, isAddress, pumpswapExpectedPool, solVault } from "../lib/solana";
import { inHorizon, pullMetrics, pullShare } from "../lib/measure";

const fx = (n: string) => JSON.parse(readFileSync(join(__dirname, "../../tests/fixtures", n), "utf8"));
type Obj = Record<string, any>;
const PUMP = fx("pumpswap_graduates.json") as Record<string, Obj[]>;
const DAMM = fx("damm_v2_graduates.json") as Record<string, Obj[]>;
const REM = fx("removal_vaults.json").removals as Obj[];

describe("pump.fun graduate address", () => {
  it.each(PUMP.graduates_sol)("$pool", (g: Obj) => expect(pumpswapExpectedPool(g.base)).toBe(g.pool));
  it.each(PUMP.non_graduates)("not $pool", (g: Obj) => expect(pumpswapExpectedPool(g.base)).not.toBe(g.pool));
});

describe("Meteora graduate address", () => {
  it.each(DAMM.graduates)("$pool", (g: Obj) => {
    expect(dammV2Pool(g.config, g.mint_a, g.mint_b)).toBe(g.pool);
    expect(dammV2Pool(g.config, g.mint_b, g.mint_a)).toBe(g.pool);
  });
  it.each(DAMM.non_graduates)("not $pool", (g: Obj) => {
    expect(dammV2CandidatePools(g.mint_a).map((c) => c.pool)).not.toContain(g.pool);
  });
});

describe("pull share on real removals", () => {
  it.each(REM)("$venue $pool", (r: Obj) => {
    const vault = solVault(r.venue, r.pool);
    const tx = {
      meta: {
        err: null,
        preTokenBalances: r.wsol.map((w: any, i: number) => ({ accountIndex: i, mint: WSOL, uiTokenAmount: { amount: w.pre } })),
        postTokenBalances: r.wsol.map((w: any, i: number) => ({ accountIndex: i, mint: WSOL, uiTokenAmount: { amount: w.post } })),
      },
      transaction: { message: { accountKeys: r.wsol.map((w: any) => ({ pubkey: w.acct })) } },
    };
    const w = r.wsol.find((x: any) => x.acct === vault);
    expect(w).toBeTruthy();
    const { share, reason } = pullShare(tx, vault);
    expect(reason).toBeNull();
    expect(share).toBeCloseTo((Number(w.pre) - Number(w.post)) / Number(w.pre), 12);
  });
  it("reports a missing vault", () => {
    expect(pullShare({ meta: { err: null, preTokenBalances: [], postTokenBalances: [] },
      transaction: { message: { accountKeys: [] } } }, "x").reason).toBe("vault_not_found");
    expect(pullShare(null, "x").reason).toBe("tx_not_found");
  });
});

describe("input validation", () => {
  it("accepts a 32-byte base58 address", () => expect(isAddress(WSOL)).toBe(true));
  it("rejects junk", () => {
    expect(isAddress("hello")).toBe(false);
    expect(isAddress("0OIl" + WSOL.slice(4))).toBe(false);
  });
});

describe("30-day horizon (same cases as tests/test_pulls.py)", () => {
  it("keeps events from graduation up to, not including, day 30", () => {
    const created = Date.parse("2026-11-09T12:00:00Z") / 1000;
    const ev = (ts: string | null) => ({ attributes: { kind: "remove", block_timestamp: ts } });
    const kept = inHorizon([
      ev("2026-11-09T12:05:00Z"), ev("2026-12-09T11:59:59Z"), ev("2026-12-09T12:00:00Z"),
      ev("2026-12-09T20:06:09Z"), ev(null),
    ], created);
    expect(kept.map((e) => e.attributes.block_timestamp)).toEqual(["2026-11-09T12:05:00Z", "2026-12-09T11:59:59Z"]);
    expect(inHorizon([], created)).toEqual([]);
  });
});

describe("any removal ignores dust (same cases as tests/test_pulls.py)", () => {
  const created = Date.parse("2026-12-01T00:00:00Z") / 1000;
  const now = Date.parse("2026-12-03T00:00:00Z") / 1000;
  const s = (min: number, share: number | null) => ({
    tx_hash: `t${min}`, block_timestamp: new Date((created + min * 60) * 1000).toISOString().replace(".000", ""),
    wallet: "W", volume_in_usd: 1, pull_share: share, reason: share === null ? "vault_not_found" : null,
  });
  it("counts at least 1% of the SOL, and unknown shares", () => {
    let m = pullMetrics([s(10, 0), s(20, 0.0099)], created, now);
    expect([m.removals_any, m.removals_material]).toEqual([2, 0]);
    m = pullMetrics([s(10, 0), s(20, 0.01), s(30, null)], created, now);
    expect([m.removals_any, m.removals_material]).toEqual([3, 2]);
    expect(pullMetrics([], created, now).removals_material).toBe(0);
  });
});
