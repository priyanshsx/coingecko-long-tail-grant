import { describe, expect, it } from "vitest";
import { baseRate, bucket, compare, levels, percentile, volumeScheme, type Reference } from "../lib/compare";

// A reference with `n[a]` graduates at age a; each row's values come from fn
function ref(n: Record<number, number>, fn = (pool: number) => [pool, 1, 1, 0, 0, 10],
  outcomes?: (pool: number) => (number | null)[]): Reference {
  const ages: Reference["ages"] = {};
  let pool = 0;
  const all: number[] = [];
  for (const [a, count] of Object.entries(n)) {
    ages[a] = [];
    for (let i = 0; i < count; i++) {
      const row = fn(pool);
      row[0] = pool;
      ages[a].push(row);
      all.push(pool++);
    }
  }
  return { venue: "pumpswap", study_hash: "x", columns: [], pools: pool, ages,
    outcomes: all.map((p) => (outcomes ? outcomes(p) : [null, null])) };
}

describe("bucket widening", () => {
  it("uses the exact age when it has 30", () => {
    expect(bucket(ref({ 5: 30 }), 5)).toMatchObject({ ages: [5, 5], n: 30 });
  });
  it("widens to ±1, ±2, ±3", () => {
    expect(bucket(ref({ 5: 10, 6: 20 }), 5)).toMatchObject({ ages: [4, 6], n: 30 });
    expect(bucket(ref({ 5: 10, 7: 20 }), 5)).toMatchObject({ ages: [3, 7], n: 30 });
    expect(bucket(ref({ 5: 10, 8: 20 }), 5)).toMatchObject({ ages: [2, 8], n: 30 });
  });
  it("is insufficient past ±3", () => {
    expect(bucket(ref({ 5: 10, 9: 20 }), 5)).toBeNull();
    expect(compare(ref({ 5: 1 }), 5, { volume_24h: 1, active_days: 1, return: 0, max_loss: 0, holders: 1 }).bucket)
      .toBe("insufficient");
  });
  it("clips at age 0 and counts a graduate once", () => {
    const r = ref({ 0: 20 });
    r.ages["1"] = r.ages["0"].map((row) => [...row]); // same pools again at age 1
    expect(bucket(r, 0)).toBeNull();
  });
});

describe("mid-rank percentile", () => {
  it("counts half the ties", () => {
    expect(percentile([0, 0, 0, 0, 5], 0)).toBe(0.4);
    expect(percentile([1, 2, 3, 4], 3)).toBe(0.625);
    expect(percentile([1, 2, 3, 4], 10)).toBe(1);
  });
  it("ignores unknown values and returns null for an unknown figure", () => {
    expect(percentile([null, 1, 3], 2)).toBe(0.5);
    expect(percentile([1, 2], null)).toBeNull();
  });
});

describe("volume levels", () => {
  const spread = (n: number) => Array.from({ length: n }, (_, i) => i);
  it("uses quintiles when each has 30", () => expect(volumeScheme(spread(150))?.k).toBe(5));
  it("falls back to terciles", () => expect(volumeScheme(spread(90))?.k).toBe(3));
  it("gives no level under 90", () => expect(volumeScheme(spread(89))).toBeNull());
  it("keeps ties in one level, which can reject the scheme", () => {
    const zeros = [...Array(120).fill(0), ...spread(60).map((i) => i + 1)];
    const q = levels(zeros, 5);
    expect(q.ok).toBe(false);
    // 120 zeros, then 1..60: the first three cut points are all 0, so every
    // zero lands in level 3 with the values below the last cut (1..24)
    expect(q.cuts).toEqual([0, 0, 0, 25]);
    expect(q.sizes).toEqual([0, 0, 0, 144, 36]);
  });
});

describe("base rate", () => {
  it("is the share inactive in the token's level, old-enough graduates only", () => {
    const r = ref({ 15: 150 }, (p) => [p, p, 1, 0, 0, 10], (p) => [p < 30 ? 1 : 0, null]);
    const br = baseRate(r, 15, 0, 0);
    expect(br).toMatchObject({ levels: 5, level: 0, n: 30, share: 1 });
    expect(baseRate(r, 15, 0, 1)).toBeNull();
  });
});
