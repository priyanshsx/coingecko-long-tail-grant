import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { canonical, reportHash, reportMemo } from "../lib/report";

describe("report hash", () => {
  it("sorts keys at every level and rounds numbers to 6 decimals", () => {
    expect(canonical({ b: 1.23456789, a: { d: [3, null], c: "x" } })).toBe('{"a":{"c":"x","d":[3,null]},"b":1.234568}');
  });
  it("gives the same hash whatever the key order", () => {
    expect(reportHash({ x: 1, y: 2 })).toBe(reportHash({ y: 2, x: 1 }));
  });
  it("hashes the canonical string with SHA-256 into the memo", () => {
    const sha = createHash("sha256").update('{"a":1}').digest("hex");
    expect(sha).toBe("015abd7f5cc57a2dd94b7590f04ad8084273905ee33ec5cebeae62276a97f862");
    expect(reportMemo({ a: 1 })).toBe(`launchlab:v1:${sha}`);
  });
});
