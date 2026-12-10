// Parity (ADR 0008): the TypeScript port must give the Python figures,
// to 6 decimals, from the same saved CoinGecko responses.
// Committed subset: tests/fixtures/parity. Every pool, when present
// locally: ../data/parity (written by tools/export_parity.py).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ageFigures, candlesFromResponse, holdersFromResponse, inspect } from "../lib/measure";

const dirs = [join(__dirname, "fixtures/parity"), join(__dirname, "../../data/parity")].filter(existsSync);
const cases = dirs.flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => join(d, f)));

const r6 = (x: unknown) => (typeof x === "number" ? Math.round(x * 1e6) / 1e6 : x);
const round = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, r6(v)]));

describe("parity with the Python pipeline", () => {
  it("has cases", () => expect(cases.length).toBeGreaterThan(0));
  it.each(cases)("%s", (file) => {
    const c = JSON.parse(readFileSync(file, "utf8"));
    const insp = inspect(candlesFromResponse(c.candles), c.created_s);
    expect(insp.status).toBe(c.python.status);
    expect(insp.flags).toEqual(c.python.flags);
    if (insp.status === "excluded") return;
    const ts = ageFigures(insp.candles, holdersFromResponse(c.holders), c.created_s, c.now_s);
    expect(ts.map(round)).toEqual(c.python.ages.map(round));
  });
});
