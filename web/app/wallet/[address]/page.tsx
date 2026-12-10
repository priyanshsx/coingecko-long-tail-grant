import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { VENUE_NAMES, type Venue } from "@/lib/constants";
import { int, ordinal, short, usd } from "@/lib/format";
import { UpstreamBusy } from "@/lib/server/upstream";
import { wallet } from "@/lib/server/wallet";

export const maxDuration = 300;

const REASONS: Record<string, string> = {
  not_a_graduate: "not a launchpad graduate",
  past_day_30: "graduated more than 30 days ago",
  failed_inspection: "price data failed inspection",
  no_coingecko_data: "no CoinGecko data",
  invalid_input: "invalid address",
};

async function Cards({ params }: { params: PageProps<"/wallet/[address]">["params"] }) {
  const { address } = await params;
  await connection();
  let res: Awaited<ReturnType<typeof wallet>> | null = null;
  let error: unknown = null;
  try {
    res = await wallet(address);
  } catch (e) {
    error = e;
  }
  if (!res) {
    return <p className="rounded-md bg-amber-50 p-4 text-amber-900">{error instanceof UpstreamBusy ? "The data providers are busy. Try again in a minute." : "The lookup failed. Try again."}</p>;
  }
  if (res.http !== 200) return <p className="text-red-700">That is not a valid Solana address.</p>;
  const b = res.body as any;
  return (
    <div className="space-y-10">
      <p className="text-sm text-stone-600">
        <span className="block font-mono text-xs text-stone-500 break-all">{b.address}</span>
        {b.counts.holdings === 0
          ? "No tokens held"
          : b.counts.looked_up === b.counts.holdings
            ? `${int(b.counts.holdings)} ${b.counts.holdings === 1 ? "token" : "tokens"} held, all looked up`
            : `${int(b.counts.holdings)} tokens held. The ${int(b.counts.looked_up)} largest by USD value were looked up`}
        {b.counts.too_many_to_compare ? `; ${int(b.counts.too_many_to_compare)} smaller holdings are not covered (too many to compare)` : ""}.
      </p>
      <section>
        <h2 className="mb-3 text-lg font-semibold">Compared ({b.compared.length})</h2>
        {b.compared.length === 0 && <p className="text-sm text-stone-500">None of these holdings is a graduate from the last 30 days.</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          {b.compared.map((r: any) => (
            <Link key={r.mint} href={`/token/${r.mint}`} className="block rounded-lg border border-stone-200 bg-white p-4 hover:border-emerald-700">
              <p className="font-medium">{r.basic?.name ?? short(r.mint)}</p>
              <p className="text-xs text-stone-500">{VENUE_NAMES[r.venue as Venue]} · age {r.age_days.toFixed(1)} days · holding {usd(r.holding.usd)}</p>
              <p className="mt-2 text-sm">
                24h volume {usd(r.figures?.volume_24h)}{r.percentiles ? ` · ${ordinal(r.percentiles.volume_24h)}` : ""}
              </p>
              <p className="text-sm">{r.pull?.pull_50 ? "Pulled (≥ 50% of SOL in one transaction)" : "No pull"}</p>
            </Link>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-3 text-lg font-semibold">Not covered ({b.not_covered.length})</h2>
        <ul className="divide-y divide-stone-100 rounded-lg border border-stone-200 bg-white text-sm">
          {b.not_covered.map((r: any) => (
            <li key={r.mint} className="flex flex-wrap justify-between gap-2 p-3">
              <span className="font-mono">{r.basic?.name ?? short(r.mint)}</span>
              <span className="text-stone-500">{REASONS[r.reason] ?? r.reason} · {r.holding.priced ? usd(r.holding.usd) : "no price"}</span>
            </li>
          ))}
        </ul>
      </section>
      <p className="text-xs text-stone-500"><a className="underline" href="https://www.coingecko.com/en/api">Data provided by CoinGecko</a>. Past data only, not financial advice.</p>
    </div>
  );
}

export default function WalletPage({ params }: PageProps<"/wallet/[address]">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Wallet</h1>
      <Suspense fallback={<p className="text-stone-500">Looking up this wallet&rsquo;s holdings… this can take a little while.</p>}>
        <Cards params={params} />
      </Suspense>
    </div>
  );
}
