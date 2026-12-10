import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { TokenCard } from "@/components/TokenCard";
import { lookup } from "@/lib/server/lookup";
import { UpstreamBusy } from "@/lib/server/upstream";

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
    return (
      <p className="rounded-md bg-amber-50 p-4 text-amber-900">
        {error instanceof UpstreamBusy ? "The data providers are busy. Try again in a minute." : "The lookup failed. Try again."}
      </p>
    );
  }
  return <TokenCard r={body} />;
}

export default function TokenPage({ params }: PageProps<"/token/[mint]">) {
  return (
    <Suspense fallback={<p className="text-stone-500">Measuring this token…</p>}>
      <Card params={params} />
    </Suspense>
  );
}
