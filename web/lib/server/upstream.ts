import "server-only";

// Upstream busy (429) or failing: the lookup answers 503, never a partial card
export class UpstreamBusy extends Error {}
export class UpstreamError extends Error {}
// A key is missing or was rejected (401/403). Not the user's fault and not
// "busy": the server is misconfigured, so say so. The message names the
// variable only, never its value.
export class UpstreamConfig extends Error {}

export function env(name: "COINGECKO_API_KEY" | "HELIUS_API_KEY"): string {
  const v = process.env[name]?.trim();
  if (!v) throw new UpstreamConfig(`${name} is not set (web/.env.local, or the Vercel project settings)`);
  return v;
}

// One error-to-response mapping for every API route
export function failure(e: unknown, where: string): Response {
  if (e instanceof UpstreamBusy) {
    return Response.json({ error: "busy, try again" }, { status: 503 });
  }
  console.error(`${where} failed:`, e instanceof Error ? e.message : e);
  if (e instanceof UpstreamConfig) {
    return Response.json({ error: `Server not configured: ${e.message}` }, { status: 500 });
  }
  return Response.json({ error: "lookup failed, try again" }, { status: 503 });
}
