import { describe, expect, it } from "vitest";
import { figureLabel, figureValue, percentileText, verdict } from "../lib/verdict";

const usd = (x: number) => `$${x}`;
const compared = {
  venue: "pumpswap",
  compared_age: 5,
  bucket: { ages: [5, 5], n: 40 },
  figures: { volume_24h: 1200, active_days: 3, return: -0.634, max_loss: -0.8, holders: 90 },
  percentiles: { volume_24h: 0.724, active_days: 0.6, return: 0.3, max_loss: 0.4, holders: 0.55 },
  pull: { tracked: true, pull_50: null, max_pull_share: 0.1 },
};

describe("verdict", () => {
  it("states trading, price and pull in one sentence", () => {
    expect(verdict(compared)).toBe(
      "On day 5 after graduating, it saw more trading than 72% of tokens its age, " +
      "its price is 63% below its launch price, and no single transaction has pulled half its pool's SOL.");
  });
  it("names a pull with its share", () => {
    expect(verdict({ ...compared, pull: { tracked: true, pull_50: { tx: "x" }, max_pull_share: 0.93 } }))
      .toContain("one transaction pulled 93% of its pool's SOL");
  });
  it("frames a Meteora withdrawal as the venue's design, not a pull", () => {
    const v = verdict({ ...compared, venue: "meteora-damm-v2", pull: { tracked: true, pull_50: {}, max_pull_share: 0.98 } });
    expect(v).toContain("98% of its pool's SOL was withdrawn in one transaction, which Meteora's migration allows");
    expect(v).not.toContain("pulled");
  });
  it("does not rank a token with no trading by its tie", () => {
    const v = verdict({ ...compared, figures: { ...compared.figures, volume_24h: 0 } });
    expect(v).toContain("nothing traded that day");
    expect(v).not.toContain("more trading than");
  });
  it("leaves out the rank when there is no comparison", () => {
    expect(verdict({ ...compared, bucket: "insufficient", percentiles: null, pull: null }))
      .toBe("On day 5 after graduating, its price is 63% below its launch price.");
  });
  it("still says something with no data", () => {
    expect(verdict({ compared_age: null, figures: null })).toBe("So far, there is not enough data to describe it yet.");
  });
});

describe("figure wording", () => {
  it("never shows +0.0% for a price that did not fall", () => {
    expect(figureValue("max_loss", 0, usd)).toBe("None");
    expect(percentileText("max_loss", 0.8, 0)).toEqual({ text: "Never traded below its launch price", ranked: false });
    expect(figureValue("return", 0.0001, usd)).toBe("0%");
    expect(verdict({ compared_age: 2, figures: { return: 0.0001 } })).toBe("On day 2 after graduating, its price is at its launch price.");
  });
  it("signs returns and losses with a minus sign", () => {
    expect(figureValue("return", 0.4, usd)).toBe("+40%");
    expect(figureValue("return", -0.634, usd)).toBe("−63%");
    expect(figureValue("max_loss", -0.8, usd)).toBe("−80%");
    expect(figureValue("holders", null, usd)).toBe("—");
  });
  it("reads percentiles as 'more than X% of tokens its age'", () => {
    expect(percentileText("holders", 0.554, 90)).toEqual({ text: "More holders than 55% of tokens its age", ranked: true });
    expect(percentileText("max_loss", 0.4, -0.8)?.text).toBe("Fell less than 40% of tokens its age");
    expect(percentileText("volume_24h", 0.2, 0)).toEqual({ text: "No trading that day", ranked: false });
    expect(percentileText("active_days", 0.3, 0)).toEqual({ text: "No day with $500 traded yet", ranked: false });
    expect(percentileText("return", null, 0.1)).toBeNull();
  });
  it("labels volume by the day it was measured on", () => {
    expect(figureLabel("volume_24h", 5)).toBe("Traded on day 5");
    expect(figureLabel("holders", 5)).toBe("Wallets holding it");
  });
});
