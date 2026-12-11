import { describe, expect, it } from "vitest";
import { freezeDay, isFrozen } from "../lib/study";

describe("freeze wording", () => {
  const freeze = "2026-12-14T00:00:00Z";
  it("is frozen only for data built by the freeze run", () => {
    expect(isFrozen("2026-12-14T00:00:00Z", freeze)).toBe(true);   // the freeze run: now = min(clock, freeze)
    expect(isFrozen("2026-12-11T09:49:41Z", freeze)).toBe(false);  // any earlier build or rehearsal
  });
  it("names the day in UTC", () => {
    expect(freezeDay(freeze)).toBe("14 Dec");
  });
});
