// Study curves (peer review item 6): a point resting on fewer than
// MIN_BUCKET graduates is drawn faded, not at full strength.

import { MIN_BUCKET } from "./constants";

export type CurvePoint = { venue: string; age: number; value: number | null; n: number };

// Every point with a value goes in the faded line. The solid line keeps
// the same points but blanks those under `min`, so it breaks there rather
// than joining across them.
export function splitByMinimum(data: CurvePoint[], min = MIN_BUCKET) {
  const all = data.filter((d) => d.value !== null);
  const solid = all.map((d) => (d.n >= min ? d : { ...d, value: null }));
  const thin = all.filter((d) => d.n < min);
  return { all, solid, thin, firstThinAge: thin.length ? Math.min(...thin.map((d) => d.age)) : null };
}
