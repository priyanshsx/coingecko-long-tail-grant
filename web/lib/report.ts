import { createHash } from "node:crypto";

// Report hash (spec 08): SHA-256 of the report's canonical JSON:
// keys sorted at every level, numbers rounded to 6 decimals, no spaces.
export function canonical(x: unknown): string {
  if (x === null || x === undefined) return "null";
  if (typeof x === "number") return Number.isFinite(x) ? JSON.stringify(Math.round(x * 1e6) / 1e6) : "null";
  if (typeof x === "string" || typeof x === "boolean") return JSON.stringify(x);
  if (Array.isArray(x)) return `[${x.map(canonical).join(",")}]`;
  const o = x as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort()
    .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
}

export const reportHash = (report: unknown) => createHash("sha256").update(canonical(report)).digest("hex");
export const reportMemo = (report: unknown) => `launchlab:v1:${reportHash(report)}`;
