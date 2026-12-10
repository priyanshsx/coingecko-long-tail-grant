import type { NextRequest } from "next/server";
import { TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from "@/lib/constants";
import { isAddress } from "@/lib/solana";
import { accountInfo } from "@/lib/server/helius";
import { allow, clientIp } from "@/lib/server/ratelimit";
import { failure } from "@/lib/server/upstream";

// Tells a mint from a wallet by asking the chain (spec 06 decision 2):
// a mint is owned by a token program AND parses as type "mint". Token
// (balance) accounts are owned by the same programs, hence the type check.
export async function GET(req: NextRequest) {
  if (!allow(clientIp(req))) return Response.json({ error: "busy, try again" }, { status: 429 });
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (!isAddress(q)) return Response.json({ kind: "invalid" }, { status: 400 });
  try {
    const acct = await accountInfo(q);
    const isMint = !!acct && [TOKEN_PROGRAM, TOKEN_2022_PROGRAM].includes(acct.owner)
      && acct.data?.parsed?.type === "mint";
    return Response.json({ kind: isMint ? "mint" : "wallet", address: q });
  } catch (e) {
    return failure(e, "resolve");
  }
}
