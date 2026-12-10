import type { Metadata } from "next";
import { AgeCurve, DailyGraduations, type CurvePoint, type DayCount } from "@/components/Charts";
import { VENUE_NAMES, type Venue } from "@/lib/constants";
import { int, pct, short, signedPct, usd } from "@/lib/format";
import { STUDY } from "@/lib/study";

export const metadata: Metadata = { title: "Launch Lab · Study" };

const Attribution = () => (
  <p className="mt-2 text-xs text-stone-500">
    <a href="https://www.coingecko.com/en/api" className="underline">Data provided by CoinGecko</a>; graduations read onchain.
  </p>
);

export default function StudyPage() {
  const s = STUDY as any;
  const venues = Object.keys(s.venues) as Venue[];
  const curve = (key: string): CurvePoint[] => venues.flatMap((v) =>
    (s.curves[v] ?? []).map((p: any) => ({ venue: VENUE_NAMES[v], age: p.age, value: p[key], n: p.n })));
  const daily: DayCount[] = (s.graduations_per_day ?? []).map((d: any) => ({
    venue: VENUE_NAMES[d.venue as Venue], launch_date: d.launch_date, graduations: d.graduations }));
  const young = s.non_graduates ?? {};

  return (
    <div className="space-y-14">
      <header className="max-w-3xl space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">The study</h1>
        <p className="text-stone-600">
          Every token that graduated from pump.fun to PumpSwap, or from Meteora&rsquo;s launchpad (DBC) to DAMM v2, on
          each UTC day from {s.launch_days[0]} to {s.launch_days[1]}, read from the chain. From each day we measured
          2 graduates per hour, picked by a hash of the pool address, and followed them for up to 30 days.
        </p>
      </header>

      <section>
        <h2 className="mb-4 text-xl font-semibold">Findings by venue</h2>
        <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-stone-100 text-left text-stone-600">
              <tr>
                <th className="p-3 font-medium">Figure</th>
                {venues.map((v) => <th key={v} className="p-3 font-medium">{VENUE_NAMES[v]}</th>)}
              </tr>
            </thead>
            <tbody>
              {[
                ["Graduates measured", (x: any) => `${int(x.pools)} (${int(x.excluded)} failed inspection)`],
                ...[1, 7, 15, 30].map((n) => [`Active on day ${n} (≥ $500 traded)`, (x: any) => x[`eligible_d${n}`] ? `${pct(x[`share_active_d${n}`])} of ${int(x[`eligible_d${n}`])}` : "not old enough yet"]),
                ...[1, 7, 30].map((n) => [`Median return at day ${n}`, (x: any) => signedPct(x[`median_return_d${n}`])]),
                ["Median max loss (first 30 days)", (x: any) => signedPct(x.median_max_loss_from_launch)],
                ["Median holders on day 7", (x: any) => int(x.median_holders_d7)],
                ["Any removal (≥ 1% of the pool's SOL)", (x: any) => `${pct(x.share_any_removal)} of ${int(x.liquidity_tracked)}`],
                ["Pulled ≥ 25% of the pool's SOL in one transaction", (x: any) => pct(x.share_pull_25)],
                ["Pulled ≥ 50% (a pull)", (x: any) => pct(x.share_pull_50)],
                ["Pulled ≥ 90%", (x: any) => pct(x.share_pull_90)],
                ["Pulled within 1 hour / 24 hours", (x: any) => `${pct(x.share_pulled_within_1h)} / ${pct(x.share_pulled_within_24h)}`],
                ["Median minutes to first pull", (x: any) => x.median_first_pull_min === null ? "—" : x.median_first_pull_min.toFixed(0)],
              ].map(([label, f]: any) => (
                <tr key={label} className="border-t border-stone-100">
                  <td className="p-3 text-stone-700">{label}</td>
                  {venues.map((v) => <td key={v} className="p-3 font-medium">{f(s.venues[v])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Attribution />
      </section>

      <section className="grid gap-8 lg:grid-cols-2">
        <div>
          <h3 className="mb-2 font-medium">Share active on each day</h3>
          <AgeCurve data={curve("share_active")} y="Active (≥ $500 traded)" />
          <Attribution />
        </div>
        <div>
          <h3 className="mb-2 font-medium">Median return since launch</h3>
          <AgeCurve data={curve("median_return")} y="Median return" />
          <Attribution />
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold">Graduations per day</h2>
        <p className="mb-4 text-sm text-stone-600">
          Counted from every migration transaction onchain. Graduates quoted in something other than SOL are
          counted but not studied:{" "}
          {venues.map((v, i) => (
            <span key={v}>{i ? "; " : ""}{VENUE_NAMES[v]} {int(s.graduations[v]?.excluded_non_sol)} of {int(s.graduations[v]?.graduations)}</span>
          ))}.
        </p>
        <DailyGraduations data={daily} />
      </section>

      <section className="max-w-3xl">
        <h2 className="mb-2 text-xl font-semibold">Pools that did not graduate</h2>
        <p className="text-sm text-stone-600">{young.label}. Day 1 and pull windows only.</p>
        {young.pools ? (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
            <li>{int(young.pools)} pools measured; active on day 1: {pct(young.share_active_d1)} of {int(young.eligible_d1)}</li>
            <li>Any removal (≥ 1%): {pct(young.share_any_removal)}; a pull (≥ 50%): {pct(young.share_pull_50)}</li>
            <li>Pulled within 1 hour / 24 hours: {pct(young.share_pulled_within_1h)} / {pct(young.share_pulled_within_24h)}</li>
          </ul>
        ) : <p className="mt-3 text-sm text-stone-500">Not measured in this build.</p>}
      </section>

      <section>
        <h2 className="mb-2 text-xl font-semibold">Wallets behind repeated pulls</h2>
        <p className="mb-4 max-w-3xl text-sm text-stone-600">
          Wallets that pulled half or more of the SOL from 3 or more sampled pools. Each gets one label, from the first
          rule that matches: <b>deployer</b> (created the token), <b>router</b> (the removal went through a confirmed
          aggregator), <b>lp_bot</b> (3+ add-then-remove cycles in one pool, median ≤ 60 minutes), else <b>unclassified</b>.
          Labels describe behaviour only.
        </p>
        {s.wallets?.length ? (
          <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-stone-100 text-left text-stone-600">
                <tr><th className="p-3 font-medium">Wallet</th><th className="p-3 font-medium">Label</th><th className="p-3 font-medium">Pools pulled</th><th className="p-3 font-medium">USD removed</th></tr>
              </thead>
              <tbody>
                {s.wallets.slice(0, 25).map((w: any) => (
                  <tr key={w.wallet} className="border-t border-stone-100">
                    <td className="p-3 font-mono"><a className="underline" href={`https://solscan.io/account/${w.wallet}`}>{short(w.wallet)}</a></td>
                    <td className="p-3" title={w.rule}>{w.label}</td>
                    <td className="p-3">{int(w.pools_pulled)}</td>
                    <td className="p-3">{usd(w.pulled_usd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-sm text-stone-500">None in this build.</p>}
      </section>

      <section className="max-w-3xl space-y-3 text-sm text-stone-700">
        <h2 className="text-xl font-semibold text-stone-900">Method</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li><b>Graduates</b> come from the chain: every pump.fun migration that created a PumpSwap pool, and every
            Meteora DBC migration into DAMM v2. Each pool is confirmed by recomputing its address from the migration&rsquo;s
            program rules. Only SOL-quoted graduates are studied.</li>
          <li><b>Sample:</b> 2 graduates per UTC hour per venue, the lowest SHA-256 of the pool address, so the pick
            has nothing to do with how a token did.</li>
          <li><b>Active</b> on a day means at least $500 traded that day. <b>Return</b> compares the last traded price with
            the close of the first traded hour.</li>
          <li><b>A pull</b> is one transaction removing at least half of the SOL in the pool, read from the transaction&rsquo;s
            balances onchain. Separate transactions are never added together.</li>
          <li>A pool counts toward a day only once it is old enough to have reached it. Removals and pulls count only in a pool&apos;s first 30 days.</li>
        </ul>
        <h2 className="pt-4 text-xl font-semibold text-stone-900">Known limits</h2>
        <ul className="list-disc space-y-2 pl-5">
          <li>Only cohorts launched at least 30 days before the freeze reach day 30, so day-30 figures rest on fewer graduates.</li>
          <li>On Meteora, most of the liquidity a migration creates can be withdrawn by its owner; only part of it is locked. Pulls there partly reflect that design.</li>
          <li>Holder counts come from CoinGecko&rsquo;s holders chart, which is labelled Beta.</li>
          <li>Token creators are read as the fee payer of the mint&rsquo;s first transaction.</li>
        </ul>
        <p className="break-all pt-4 text-xs text-stone-500">
          Snapshot frozen {s.freeze}. Study hash (SHA-256 of manifest.json): {s.study_hash}
          {s.memo_signature && <> · <a className="underline" href={`https://solscan.io/tx/${s.memo_signature}`}>written onchain</a></>}
        </p>
      </section>
    </div>
  );
}
