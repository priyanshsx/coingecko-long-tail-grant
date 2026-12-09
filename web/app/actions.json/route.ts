import type { ActionsJson } from "@solana/actions";
import { ACTION_HEADERS } from "@/lib/server/actions";

// Maps the shareable token page to its Action (spec 08)
export function GET() {
  const body: ActionsJson = { rules: [{ pathPattern: "/token/*", apiPath: "/api/actions/token/*" }] };
  return Response.json(body, { headers: ACTION_HEADERS });
}

export const OPTIONS = () => new Response(null, { headers: ACTION_HEADERS });
