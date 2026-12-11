import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { BackLink, Measuring, Notice } from "@/components/States";
import { Info } from "@/components/Info";
import { GRADUATE } from "@/lib/terms";
import { VENUE_NAMES, type Venue } from "@/lib/constants";
import { int, ordinal, short, usd } from "@/lib/format";
import { UpstreamBusy, UpstreamConfig } from "@/lib/server/upstream";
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
    if (error instanceof UpstreamConfig) {
      console.error("%s failed:", "wallet", error.message);
      return <Notice tone="red" title="The server is not configured.">{error.message}</Notice>;
    }
    return error instanceof UpstreamBusy
      ? <Notice title="The data providers are busy.">Try again in a minute.</Notice>
      : <Notice tone="red" title="The lookup failed.">Try again, or check the address.</Notice>;
  }
  if (res.http !== 200) return <Notice tone="red" title="That is not a valid Solana address." />;
  const b = res.body as any;
  return (
    <div className="space-y-12">
      <div className="card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div className="min-w-0">
          <p className="eyebrow">Address</p>
          <p className="mt-1 font-mono text-sm break-all text-zinc-100">{b.address}</p>
        </div>
        <dl className="flex gap-6 text-sm">
          <Count k="Held" v={int(b.counts.holdings)} />
          <Count k="Looked up" v={int(b.counts.looked_up)} />
          <Count k="Compared" v={int(b.compared.length)} accent />
        </dl>
        <p className="w-full border-t border-white/5 pt-4 text-sm text-zinc-400">
          {b.counts.holdings === 0
            ? "No tokens held"
            : b.counts.looked_up === b.counts.holdings
              ? `${int(b.counts.holdings)} ${b.counts.holdings === 1 ? "token" : "tokens"} held, all looked up`
              : `${int(b.counts.holdings)} tokens held. The ${int(b.counts.looked_up)} largest by USD value were looked up`}
          {b.counts.too_many_to_compare ? `; ${int(b.counts.too_many_to_compare)} smaller holdings are not covered (too many to compare)` : ""}.
        </p>
      </div>

      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
          Compared <span className="rounded-full bg-emerald-400/10 px-2 py-0.5 text-xs font-medium text-emerald-300 ring-1 ring-emerald-400/20 ring-inset">{b.compared.length}</span>
        </h2>
        {b.compared.length === 0 && (
          <p className="rounded-xl border border-dashed border-white/15 p-6 text-center text-sm text-zinc-500">
            None of these holdings is a graduate from the last 30 days.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {b.compared.map((r: any) => {
            const name: string = r.basic?.name ?? short(r.mint);
            const pulled = !!r.pull?.pull_50;
            return (
              <Link key={r.mint} href={`/token/${r.mint}`}
                className="card group block p-5 transition hover:-translate-y-0.5 hover:border-emerald-400/40 hover:shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{name}</p>
                    <p className="mt-0.5 text-xs text-zinc-500">{VENUE_NAMES[r.venue as Venue]} · age {r.age_days.toFixed(1)} days</p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-white tabular-nums">{usd(r.holding.usd)}</span>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-3 text-sm">
                  <span className="text-zinc-400">
                    24h volume <span className="font-medium text-white">{usd(r.figures?.volume_24h)}</span>
                    {r.percentiles ? <span className="text-zinc-500"> · {ordinal(r.percentiles.volume_24h)}</span> : ""}
                  </span>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${pulled ? "bg-red-500/10 text-red-300 ring-red-500/25" : "bg-emerald-400/10 text-emerald-300 ring-emerald-400/20"}`}
                    title={pulled ? "≥ 50% of the pool's SOL removed in one transaction" : undefined}>
                    <span className={`h-1.5 w-1.5 rounded-full ${pulled ? "bg-red-400" : "bg-emerald-400"}`} />
                    {pulled ? "Pulled" : "No pull"}
                  </span>
                </div>
                <p className="mt-3 text-xs font-medium text-emerald-400">Open card <span className="inline-block transition-transform group-hover:translate-x-0.5">→</span></p>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
          Not covered <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-xs font-medium text-zinc-300 ring-1 ring-white/10 ring-inset">{b.not_covered.length}</span>
        </h2>
        {b.not_covered.length > 0 && (
          <ul className="card divide-y divide-white/5 overflow-hidden text-sm">
            {b.not_covered.map((r: any) => (
              <li key={r.mint} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <span className="truncate font-medium text-zinc-100">{r.basic?.name ?? <span className="font-mono text-[13px]">{short(r.mint)}</span>}</span>
                <span className="flex items-center gap-3 text-zinc-500">
                  <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-xs">{REASONS[r.reason] ?? r.reason}</span>
                  <span className="w-20 text-right tabular-nums">{r.holding.priced ? usd(r.holding.usd) : "no price"}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="text-xs text-zinc-500"><a className="underline hover:text-zinc-300" href="https://www.coingecko.com/en/api">Data provided by CoinGecko</a>. Past data only, not financial advice.</p>
    </div>
  );
}

function Count({ k, v, accent }: { k: string; v: string; accent?: boolean }) {
  return (
    <div className="text-right">
      <dt className="text-xs text-zinc-500">{k}</dt>
      <dd className={`text-xl font-semibold tabular-nums ${accent ? "text-emerald-400" : "text-white"}`}>{v}</dd>
    </div>
  );
}

export default function WalletPage({ params }: PageProps<"/wallet/[address]">) {
  return (
    <div className="space-y-6">
      <BackLink />
      <div>
        <p className="eyebrow">Wallet</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-white">Holdings, compared</h1>
        <p className="section-lead">
          Each recent launchpad graduate <Info label="What a graduate is">{GRADUATE}</Info> this wallet holds, measured
          against sampled graduates at the same age.
        </p>
      </div>
      <Suspense fallback={<Measuring label="Looking up this wallet’s holdings… this can take a little while." cards={4} />}>
        <Cards params={params} />
      </Suspense>
    </div>
  );
}
