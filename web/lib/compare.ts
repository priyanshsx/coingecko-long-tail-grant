// Comparison against the frozen reference set (ADR 0005, spec 05 rules).
//
// Bucket: graduates of the same venue at the token's age, widened to
// ±1, ±2, ±3 days until it holds MIN_BUCKET graduates. Each graduate
// counts once, at its age nearest the token's (the lower age on a tie).

import { HORIZON_DAYS, MAX_WIDEN, MIN_BUCKET } from "./constants";

export const FIGURES = ["volume_24h", "active_days", "return", "max_loss", "holders"] as const;
export type Figure = (typeof FIGURES)[number];

export type Reference = {
  venue: string;
  study_hash: string | null;
  columns: string[];                       // ["pool", ...FIGURES]
  pools: number;
  ages: Record<string, (number | null)[][]>;
  outcomes: (number | null)[][];           // [inactive_d15, inactive_d30]
};

export type Row = { pool: number; age: number; values: Record<Figure, number | null> };

function rowsAt(ref: Reference, age: number): Row[] {
  return (ref.ages[String(age)] ?? []).map((r) => ({
    pool: r[0] as number,
    age,
    values: Object.fromEntries(FIGURES.map((f, i) => [f, r[i + 1]])) as Record<Figure, number | null>,
  }));
}

// Unique graduates with a row within ±w of `age`, nearest age kept
export function widened(ref: Reference, age: number, w: number): { lo: number; hi: number; rows: Row[] } {
  const lo = Math.max(0, age - w), hi = Math.min(HORIZON_DAYS, age + w);
  const best = new Map<number, Row>();
  for (let a = lo; a <= hi; a++) {
    for (const r of rowsAt(ref, a)) {
      const prev = best.get(r.pool);
      const d = Math.abs(a - age);
      if (!prev || d < Math.abs(prev.age - age) || (d === Math.abs(prev.age - age) && a < prev.age)) {
        best.set(r.pool, r);
      }
    }
  }
  return { lo, hi, rows: [...best.values()] };
}

export type Bucket = { ages: [number, number]; n: number; rows: Row[] };

export function bucket(ref: Reference, age: number): Bucket | null {
  for (let w = 0; w <= MAX_WIDEN; w++) {
    const { lo, hi, rows } = widened(ref, age, w);
    if (rows.length >= MIN_BUCKET) return { ages: [lo, hi], n: rows.length, rows };
  }
  return null;
}

// Mid-rank: share strictly below plus half the ties, over known values
export function percentile(values: (number | null)[], x: number | null): number | null {
  if (x === null || x === undefined) return null;
  const known = values.filter((v): v is number => v !== null && v !== undefined);
  if (known.length === 0) return null;
  let below = 0, equal = 0;
  for (const v of known) {
    if (v < x) below++;
    else if (v === x) equal++;
  }
  return (below + equal / 2) / known.length;
}

// Volume levels: k equal-count cut points on the bucket's 24h volume.
// level(x) = how many cut points x reaches. Ties stay in one level, so a
// level can be small; any level under MIN_BUCKET rejects the scheme.
export function levels(volumes: number[], k: number) {
  const sorted = [...volumes].sort((a, b) => a - b);
  const n = sorted.length;
  const cuts = Array.from({ length: k - 1 }, (_, j) => sorted[Math.floor(((j + 1) * n) / k)]);
  const level = (x: number) => cuts.filter((c) => x >= c).length;
  const sizes = Array(k).fill(0);
  for (const v of sorted) sizes[level(v)]++;
  return { k, cuts, sizes, level, ok: n > 0 && sizes.every((s) => s >= MIN_BUCKET) };
}

export function volumeScheme(volumes: number[]) {
  for (const k of [5, 3]) {
    const s = levels(volumes, k);
    if (s.ok) return s;
  }
  return null;
}

export type BaseRate = { ages: [number, number]; levels: number; level: number; n: number; share: number };

// Share inactive at day 15 / day 30 among graduates in the token's volume
// level, widening the bucket the same way until the level has MIN_BUCKET
// graduates old enough to know the outcome.
export function baseRate(ref: Reference, age: number, volume: number | null, outcome: 0 | 1): BaseRate | null {
  if (volume === null) return null;
  for (let w = 0; w <= MAX_WIDEN; w++) {
    const { lo, hi, rows } = widened(ref, age, w);
    const withVolume = rows.filter((r) => r.values.volume_24h !== null);
    const scheme = volumeScheme(withVolume.map((r) => r.values.volume_24h as number));
    if (!scheme) continue;
    const level = scheme.level(volume);
    const known = withVolume
      .filter((r) => scheme.level(r.values.volume_24h as number) === level)
      .map((r) => ref.outcomes[r.pool]?.[outcome])
      .filter((o): o is number => o !== null && o !== undefined);
    if (known.length >= MIN_BUCKET) {
      return { ages: [lo, hi], levels: scheme.k, level, n: known.length,
        share: known.reduce((a, b) => a + b, 0) / known.length };
    }
  }
  return null;
}

export function compare(ref: Reference, age: number, figures: Record<Figure, number | null>) {
  const b = bucket(ref, age);
  if (!b) return { bucket: "insufficient" as const, percentiles: null, base_rate: null };
  const percentiles = Object.fromEntries(FIGURES.map((f) =>
    [f, percentile(b.rows.map((r) => r.values[f]), figures[f])])) as Record<Figure, number | null>;
  return {
    bucket: { ages: b.ages, n: b.n },
    percentiles,
    base_rate: {
      inactive_by_d15: baseRate(ref, age, figures.volume_24h, 0),
      inactive_by_d30: baseRate(ref, age, figures.volume_24h, 1),
    },
  };
}
