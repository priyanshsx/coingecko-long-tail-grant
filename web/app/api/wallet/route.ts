import type { NextRequest } from "next/server";
import { allow, clientIp } from "@/lib/server/ratelimit";
import { UpstreamBusy } from "@/lib/server/upstream";
import { wallet } from "@/lib/server/wallet";

export const maxDuration = 300;

// GET /api/wallet?address=<base58> (spec 07); one request against the per-IP limit
export async function GET(req: NextRequest) {
  if (!allow(clientIp(req))) return Response.json({ error: "busy, try again" }, { status: 429 });
  const address = req.nextUrl.searchParams.get("address")?.trim() ?? "";
  try {
    const { http, body } = await wallet(address);
    return Response.json(body, { status: http, headers: http === 200 ? { "Cache-Control": "public, s-maxage=600" } : {} });
  } catch (e) {
    if (!(e instanceof UpstreamBusy)) console.error("wallet failed", e);
    return Response.json({ error: "busy, try again" }, { status: 503 });
  }
}
