// Plain-English wording for the token card (peer review item 1).
//
// Percentiles are mid-rank (ties count half), so "more than X%" is read off
// them only where a tie cannot dominate: zero volume, zero active days and a
// price that never fell below launch are worded on their own.

import type { Figure } from "./compare";

type Report = {
  venue?: string | null;
  compared_age?: number | null;
  bucket?: unknown;
  figures?: Partial<Record<Figure, number | null>> | null;
  percentiles?: Partial<Record<Figure, number | null>> | null;
  pull?: { tracked?: boolean; pull_50?: unknown; max_pull_share?: number | null } | null;
};

const whole = (x: number) => Math.round(x * 100);

// Value shown in the card's Value column
export function figureValue(f: Figure, x: number | null | undefined, usd: (x: number) => string): string {
  if (x === null || x === undefined) return "—";
  switch (f) {
    case "volume_24h": return usd(x);
    case "active_days": return Math.round(x).toLocaleString("en-US");
    case "holders": return Math.round(x).toLocaleString("en-US");
    case "return": {
      const p = whole(x);
      return p === 0 ? "0%" : `${p > 0 ? "+" : "−"}${Math.abs(p)}%`;
    }
    case "max_loss": {
      const p = whole(x);
      return p === 0 ? "None" : `−${Math.abs(p)}%`;
    }
  }
}

export const figureLabel = (f: Figure, age: number | null | undefined): string =>
  f === "volume_24h" ? (age === null || age === undefined ? "Traded in its last full day" : `Traded on day ${age}`) : FIGURE_LABELS[f];

const FIGURE_LABELS: Record<Figure, string> = {
  volume_24h: "Traded in its last full day",
  active_days: "Days with at least $500 traded",
  return: "Price now vs launch price",
  max_loss: "Deepest fall below launch price",
  holders: "Wallets holding it",
};

// "More than X% of tokens its age", worded for each figure. A higher
// max_loss percentile means a smaller fall.
export type Standing = { text: string; ranked: boolean };

// ranked is false where a tie would put the marker in a misleading place,
// so the card shows the words without the bar
export function percentileText(f: Figure, p: number | null | undefined, x: number | null | undefined): Standing | null {
  if (p === null || p === undefined) return null;
  const tie = (text: string) => ({ text, ranked: false });
  if (f === "volume_24h" && x === 0) return tie("No trading that day");
  if (f === "active_days" && x === 0) return tie("No day with $500 traded yet");
  if (f === "max_loss" && x !== null && x !== undefined && whole(x) === 0) return tie("Never traded below its launch price");
  const n = whole(p);
  const text = {
    volume_24h: `More trading than ${n}% of tokens its age`,
    active_days: `More active days than ${n}% of tokens its age`,
    return: `Did better than ${n}% of tokens its age`,
    max_loss: `Fell less than ${n}% of tokens its age`,
    holders: `More holders than ${n}% of tokens its age`,
  }[f];
  return { text, ranked: true };
}

// One sentence at the top of a compared card
export function verdict(r: Report): string {
  const age = r.compared_age;
  const fig = r.figures ?? {};
  const compared = typeof r.bucket === "object" && r.bucket !== null && r.percentiles;
  const parts: string[] = [];

  if (fig.volume_24h === 0) parts.push("nothing traded that day");
  else if (compared && r.percentiles?.volume_24h != null) {
    parts.push(`it saw more trading than ${whole(r.percentiles.volume_24h)}% of tokens its age`);
  }

  if (fig.return !== null && fig.return !== undefined) {
    const n = whole(fig.return);
    parts.push(n === 0 ? "its price is at its launch price"
      : `its price is ${Math.abs(n)}% ${n > 0 ? "above" : "below"} its launch price`);
  }

  const p = r.pull;
  if (p?.tracked) {
    const meteora = r.venue === "meteora-damm-v2";
    if (p.pull_50) {
      const share = p.max_pull_share != null ? `${whole(p.max_pull_share)}% of` : "half or more of";
      parts.push(meteora
        ? `${share} its pool's SOL was withdrawn in one transaction, which Meteora's migration allows`
        : `one transaction pulled ${share} its pool's SOL`);
    } else {
      parts.push("no single transaction has pulled half its pool's SOL");
    }
  }

  const when = age === null || age === undefined
    ? "So far"
    : `On day ${age} after graduating`;
  if (parts.length === 0) return `${when}, there is not enough data to describe it yet.`;
  const tail = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")}${parts.length > 2 ? "," : ""} and ${parts.at(-1)}`;
  return `${when}, ${tail}.`;
}
