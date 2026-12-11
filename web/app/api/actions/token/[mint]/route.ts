import type { NextRequest } from "next/server";
import { createPostResponse, MEMO_PROGRAM_ID, type ActionGetResponse, type ActionPostRequest } from "@solana/actions";
import { PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { ordinal, usd } from "@/lib/format";
import { reportHash, reportMemo } from "@/lib/report";
import { ACTION_HEADERS } from "@/lib/server/actions";
import { latestBlockhash } from "@/lib/server/helius";
import { lookup } from "@/lib/server/lookup";
import { isAddress } from "@/lib/solana";

// The Blink (spec 08). GET: card metadata. POST: an unsigned transaction
// with one Memo instruction, launchlab:v1:<sha256 of the report>, that the
// user pays for and signs. No action identity: the SDK would reject a
// memo-only transaction ("requires at least 1 non-memo instruction").

const fail = (message: string, status = 400) => Response.json({ message }, { status, headers: ACTION_HEADERS });

function summary(r: any): string {
  if (r.status !== "compared") return "Not covered by Launch Lab: " + (r.reason ?? "unknown").replaceAll("_", " ") + ".";
  const parts = [`Age ${r.age_days.toFixed(1)} days on ${r.venue === "pumpswap" ? "PumpSwap" : "Meteora DAMM v2"}.`];
  if (r.figures) parts.push(`24h volume ${usd(r.figures.volume_24h)}${r.percentiles ? ` (${ordinal(r.percentiles.volume_24h)} among ${r.bucket.n} graduates at this age)` : ""}.`);
  parts.push(r.pull?.pull_50 ? "A single transaction pulled half or more of the pool's SOL." : "No pull of half the pool's SOL.");
  parts.push("Past data only, not financial advice.");
  return parts.join(" ");
}

export async function GET(req: NextRequest, ctx: RouteContext<"/api/actions/token/[mint]">) {
  const { mint } = await ctx.params;
  if (!isAddress(mint)) return fail("Not a Solana address");
  const origin = req.nextUrl.origin;
  let description = "Compare this token with sampled launchpad graduates at the same age.";
  try {
    const { body } = await lookup(mint);
    description = summary(body);
  } catch {
    // The card still unfolds; the figures load on the token page
  }
  const body: ActionGetResponse = {
    type: "action",
    icon: `${origin}/token/${mint}/opengraph-image`,
    title: `Launch Lab: ${mint.slice(0, 4)}…${mint.slice(-4)}`,
    description: `${description} Full card: ${origin}/token/${mint}`,
    label: "Stamp this report onchain",
  };
  return Response.json(body, { headers: ACTION_HEADERS });
}

export const OPTIONS = () => new Response(null, { headers: ACTION_HEADERS });

export async function POST(req: NextRequest, ctx: RouteContext<"/api/actions/token/[mint]">) {
  const { mint } = await ctx.params;
  if (!isAddress(mint)) return fail("Not a Solana address");
  let account: PublicKey;
  try {
    const body = (await req.json()) as ActionPostRequest;
    account = new PublicKey(body.account);
  } catch {
    return fail('Invalid "account"');
  }
  try {
    const { body: report } = await lookup(mint);
    const memo = reportMemo(report);
    const { blockhash, lastValidBlockHeight } = await latestBlockhash();
    const tx = new Transaction({ feePayer: account, blockhash, lastValidBlockHeight }).add(
      new TransactionInstruction({ programId: new PublicKey(MEMO_PROGRAM_ID), keys: [{ pubkey: account, isSigner: true, isWritable: false }], data: Buffer.from(memo, "utf8") }),
    );
    const payload = await createPostResponse({
      fields: { type: "transaction", transaction: tx, message: `Stamps report ${reportHash(report).slice(0, 12)}… onchain. Download the report JSON from the token page to verify it.` },
    });
    return Response.json(payload, { headers: ACTION_HEADERS });
  } catch (e) {
    console.error("action post failed", e);
    return fail("Busy, try again", 503);
  }
}
