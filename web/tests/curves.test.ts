import { describe, expect, it } from "vitest";
import { splitByMinimum, type CurvePoint } from "../lib/curves";

const p = (age: number, n: number, value: number | null = 0.1): CurvePoint => ({ venue: "PumpSwap", age, value, n });

describe("splitByMinimum", () => {
  it("keeps points on 30 or more at full strength", () => {
    const { solid, thin, firstThinAge } = splitByMinimum([p(0, 100), p(1, 30)]);
    expect(solid.map((d) => d.value)).toEqual([0.1, 0.1]);
    expect(thin).toEqual([]);
    expect(firstThinAge).toBeNull();
  });
  it("blanks thin points in the solid line, so it breaks instead of joining", () => {
    const { all, solid, thin, firstThinAge } = splitByMinimum([p(28, 40), p(29, 29), p(30, 14)]);
    expect(all).toHaveLength(3);
    expect(solid.map((d) => d.value)).toEqual([0.1, null, null]);
    expect(thin.map((d) => d.age)).toEqual([29, 30]);
    expect(firstThinAge).toBe(29);
  });
  it("leaves out points with no value", () => {
    expect(splitByMinimum([p(0, 100, null), p(1, 100)]).all).toHaveLength(1);
  });
});
