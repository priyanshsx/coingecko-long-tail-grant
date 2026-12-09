// Display helpers. Every share shows its denominator where it is used.
export const pct = (x: number | null | undefined, digits = 0) =>
  x === null || x === undefined ? "—" : `${(x * 100).toFixed(digits)}%`;

export const signedPct = (x: number | null | undefined) =>
  x === null || x === undefined ? "—" : `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;

export const usd = (x: number | null | undefined) => {
  if (x === null || x === undefined) return "—";
  if (Math.abs(x) >= 1e6) return `$${(x / 1e6).toFixed(2)}M`;
  if (Math.abs(x) >= 1e3) return `$${(x / 1e3).toFixed(1)}k`;
  if (Math.abs(x) >= 1) return `$${x.toFixed(0)}`;
  if (x === 0) return "$0";
  return `$${x.toPrecision(3)}`;
};

export const int = (x: number | null | undefined) =>
  x === null || x === undefined ? "—" : Math.round(x).toLocaleString("en-US");

export const ordinal = (p: number | null | undefined) => {
  if (p === null || p === undefined) return "—";
  const n = Math.round(p * 100);
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${s} percentile`;
};

export const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
