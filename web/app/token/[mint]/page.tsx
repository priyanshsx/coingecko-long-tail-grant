import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { BackLink, Measuring, Notice } from "@/components/States";
import { TokenCard } from "@/components/TokenCard";
import { lookup } from "@/lib/server/lookup";
import { UpstreamBusy, UpstreamConfig } from "@/lib/server/upstream";

export async function generateMetadata({ params }: PageProps<"/token/[mint]">): Promise<Metadata> {
  const { mint } = await params;
  return { title: `Launch Lab · ${mint.slice(0, 4)}…${mint.slice(-4)}`, description: "How this token compares with every launchpad graduate at the same age." };
}

async function Card({ params }: { params: PageProps<"/token/[mint]">["params"] }) {
  const { mint } = await params;
  await connection(); // measured at request time, never prerendered
  let body: unknown = null;
  let error: unknown = null;
  try {
    body = (await lookup(mint)).body;
  } catch (e) {
    error = e;
  }
  if (error || !body) {
    if (error instanceof UpstreamConfig) {
      console.error("%s failed:", "lookup", error.message);
      return <Notice tone="red" title="The server is not configured.">{error.message}</Notice>;
    }
    return error instanceof UpstreamBusy
      ? <Notice title="The data providers are busy.">Try again in a minute.</Notice>
      : <Notice tone="red" title="The lookup failed.">Try again, or check the address.</Notice>;
  }
  return <TokenCard r={body} />;
}

export default function TokenPage({ params }: PageProps<"/token/[mint]">) {
  return (
    <div className="space-y-6">
      <BackLink />
      <Suspense fallback={<Measuring label="Measuring this token against every graduate at the same age…" />}>
        <Card params={params} />
      </Suspense>
    </div>
  );
}
