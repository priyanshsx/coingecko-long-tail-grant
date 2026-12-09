import "server-only";

// Upstream busy (429) or failing: the lookup answers 503, never a partial card
export class UpstreamBusy extends Error {}
export class UpstreamError extends Error {}

export function env(name: "COINGECKO_API_KEY" | "HELIUS_API_KEY"): string {
  const v = process.env[name];
  if (!v) throw new UpstreamError(`${name} is not set`);
  return v;
}
