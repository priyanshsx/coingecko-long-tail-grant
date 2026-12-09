import type { NextRequest } from "next/server";
import { lookup } from "@/lib/server/lookup";
import { allow, clientIp } from "@/lib/server/ratelimit";
import { UpstreamBusy } from "@/lib/server/upstream";

// GET /api/lookup?mint=<base58> (spec 05)
export async function GET(req: NextRequest) {
  if (!allow(clientIp(req))) {
    return Response.json({ error: "busy, try again" }, { status: 429 });
  }
  const mint = req.nextUrl.searchParams.get("mint")?.trim() ?? "";
  try {
    const { http, body } = await lookup(mint);
    return Response.json(body, {
      status: http,
      headers: http === 200 ? { "Cache-Control": "public, s-maxage=600" } : {},
    });
  } catch (e) {
    if (e instanceof UpstreamBusy) {
      return Response.json({ error: "busy, try again" }, { status: 503 });
    }
    console.error("lookup failed", e);
    return Response.json({ error: "lookup failed, try again" }, { status: 503 });
  }
}
