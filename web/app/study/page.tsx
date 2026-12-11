import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AgeCurve, DailyGraduations, type CurvePoint, type DayCount } from "@/components/Charts";
import { Info } from "@/components/Info";
import { GRADUATE } from "@/lib/terms";
import { VENUE_NAMES, type Venue } from "@/lib/constants";
import { int, pct, short, signedPct, usd } from "@/lib/format";
import { STUDY } from "@/lib/study";

export const metadata: Metadata = { title: "Launch Lab · Study" };

const Attribution = ({ extra = "graduations read onchain" }: { extra?: string }) => (
  <p className="mt-3 text-xs text-zinc-500">
    <a href="https://www.coingecko.com/en/api" className="underline hover:text-zinc-300">Data provided by CoinGecko</a>; {extra}.
  </p>
);

const SECTIONS = [
  ["findings", "Findings"],
  ["curves", "Over 30 days"],
  ["graduations", "Graduations per day"],
  ["non-graduates", "Non-graduates"],
  ["wallets", "Repeat pullers"],
  ["method", "Method"],
] as const;

const LABEL_STYLES: Record<string, string> = {
  deployer: "bg-amber-400/10 text-amber-200 ring-amber-400/25",
  router: "bg-sky-400/10 text-sky-300 ring-sky-400/25",
  lp_bot: "bg-violet-400/10 text-violet-300 ring-violet-400/25",
  unclassified: "bg-white/[0.06] text-zinc-300 ring-white/10",
};

export default function StudyPage() {
  const s = STUDY as any;
  const venues = Object.keys(s.venues) as Venue[];
  const curve = (key: string): CurvePoint[] => venues.flatMap((v) =>
    (s.curves[v] ?? []).map((p: any) => ({ venue: VENUE_NAMES[v], age: p.age, value: p[key], n: p.n })));
  const daily: DayCount[] = (s.graduations_per_day ?? []).map((d: any) => ({
    venue: VENUE_NAMES[d.venue as Venue], launch_date: d.launch_date, graduations: d.graduations }));
  const young = s.non_graduates ?? {};
  const measured = venues.reduce((a, v) => a + (s.venues[v].pools ?? 0), 0);
  const counted = venues.reduce((a, v) => a + (s.graduations[v]?.graduations ?? 0), 0);

  const rows: [string, (x: any) => ReactNode, string?][] = [
    ["Graduates measured", (x) => <>{int(x.pools)} <Sub>{int(x.excluded)} failed inspection</Sub></>, "Sample"],
    ...[1, 7, 15, 30].map((n): [string, (x: any) => ReactNode, string?] => [`Active on day ${n}`, (x) => x[`eligible_d${n}`]
      ? <>{pct(x[`share_active_d${n}`])} <Sub>of {int(x[`eligible_d${n}`])}</Sub></>
      : <Sub>not old enough yet</Sub>, n === 1 ? "Survival (≥ $500 traded that day)" : undefined]),
    ...[1, 7, 30].map((n): [string, (x: any) => ReactNode, string?] => [`Median return at day ${n}`, (x) => signedPct(x[`median_return_d${n}`]), n === 1 ? "Returns" : undefined]),
    ["Median max loss (first 30 days)", (x) => signedPct(x.median_max_loss_from_launch)],
    ["Median holders on day 7", (x) => int(x.median_holders_d7), "Holders"],
    ["Any removal (≥ 1% of the pool's SOL)", (x) => <>{pct(x.share_any_removal)} <Sub>of {int(x.liquidity_tracked)}</Sub></>, "Liquidity pulls"],
    ["Pulled ≥ 25% in one transaction", (x) => pct(x.share_pull_25)],
    ["Pulled ≥ 50% (a pull)", (x) => <span className="font-semibold">{pct(x.share_pull_50)}</span>],
    ["Pulled ≥ 90%", (x) => pct(x.share_pull_90)],
    ["Pulled within 1 hour / 24 hours", (x) => `${pct(x.share_pulled_within_1h)} / ${pct(x.share_pulled_within_24h)}`],
    ["Median minutes to first pull", (x) => x.median_first_pull_min === null ? "—" : x.median_first_pull_min.toFixed(0)],
  ];

  return (
    <div className="space-y-20">
      {/* Header */}
      <header className="space-y-6">
        <div className="max-w-3xl space-y-4">
          <p className="eyebrow">The study</p>
          <h1 className="text-4xl font-semibold tracking-tight text-balance text-white sm:text-5xl">
            30 days after graduation
          </h1>
          <p className="text-lg leading-relaxed text-pretty text-zinc-400">
            Every token that graduated <Info label="What graduating means" align="start">{GRADUATE}</Info> from pump.fun to PumpSwap, or from Meteora&rsquo;s launchpad (DBC) to DAMM v2, on
            each UTC day from {s.launch_days[0]} to {s.launch_days[1]}, read from the chain. From each day we measured
            2 graduates per hour, picked by a hash of the pool address, and followed them for up to 30 days.
          </p>
        </div>
        <dl className="grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/[0.08] sm:grid-cols-4">
          <Meta k="Graduations counted" v={int(counted)} />
          <Meta k="Graduates measured" v={int(measured)} />
          <Meta k="Launch days" v={`${s.launch_days[0].slice(5)} → ${s.launch_days[1].slice(5)}`} />
          <Meta k="Snapshot frozen" v={s.freeze.slice(0, 10)} />
        </dl>
        <nav aria-label="On this page" className="flex flex-wrap gap-2 text-sm">
          {SECTIONS.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-zinc-400 transition-colors hover:border-white/15 hover:text-white">
              {label}
            </a>
          ))}
        </nav>
      </header>

      {/* Venue summaries */}
      <section id="findings" className="space-y-6">
        <SectionHead eyebrow="Findings" title="Findings by venue"
          lead="The same figures for both venues. Shares show their denominator: only graduates old enough to reach a day count toward it." />
        <div className="grid gap-4 md:grid-cols-2">
          {venues.map((v) => {
            const x = s.venues[v];
            return (
              <div key={v} className="card p-5 sm:p-6">
                <div className="space-y-1">
                  <h3 className="flex items-center gap-2 font-semibold whitespace-nowrap text-white">
                    <span className={`h-2.5 w-2.5 rounded-full ${v === "pumpswap" ? "bg-emerald-400" : "bg-zinc-500"}`} />
                    {VENUE_NAMES[v]}
                  </h3>
                  <p className="text-xs text-zinc-500">{x.source}</p>
                </div>
                <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5">
                  <Mini k="Active on day 7" v={pct(x.share_active_d7)} sub={`of ${int(x.eligible_d7)}`} />
                  <Mini k="Median return, day 7" v={signedPct(x.median_return_d7)} />
                  <Mini k="Pulled ≥ 50%" v={pct(x.share_pull_50)} sub={`of ${int(x.liquidity_tracked)}`} />
                  <Mini k="Median holders, day 7" v={int(x.median_holders_d7)} />
                </dl>
              </div>
            );
          })}
        </div>

        <div className="card divide-y divide-white/5 overflow-hidden sm:hidden">
          {rows.map(([label, f, group]) => (
            <div key={label}>
              {group && <p className="bg-white/[0.03] px-4 py-2 text-[11px] font-medium tracking-[0.1em] text-zinc-500 uppercase">{group}</p>}
              <div className="px-4 py-3">
                <p className="text-sm text-zinc-300">{label}</p>
                <dl className="mt-1.5 grid grid-cols-2 gap-3">
                  {venues.map((v) => (
                    <div key={v}>
                      <dt className="text-[11px] text-zinc-500">{VENUE_NAMES[v]}</dt>
                      <dd className="text-sm font-medium text-white tabular-nums">{f(s.venues[v])}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          ))}
        </div>

        <div className="card hidden overflow-hidden sm:block">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="min-w-48">Figure</th>
                  {venues.map((v) => <th key={v} className="text-right whitespace-nowrap">{VENUE_NAMES[v]}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.flatMap(([label, f, group]) => [
                  ...(group ? [
                    <tr key={`g-${group}`} className="hover:bg-transparent">
                      <td colSpan={venues.length + 1} className="!border-t-white/10 bg-white/[0.03] !py-2 text-xs font-medium tracking-wide text-zinc-500 uppercase">{group}</td>
                    </tr>,
                  ] : []),
                  <tr key={label}>
                    <td className="text-zinc-300">{label}</td>
                    {venues.map((v) => <td key={v} className="text-right font-medium whitespace-nowrap text-white tabular-nums">{f(s.venues[v])}</td>)}
                  </tr>,
                ])}
              </tbody>
            </table>
          </div>
        </div>
        <Attribution />
      </section>

      {/* Curves */}
      <section id="curves" className="space-y-6">
        <SectionHead eyebrow="Over 30 days" title="How graduates age"
          lead="Each point is the sampled graduates old enough to reach that day. Hover a line for its denominator." />
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="Share active on each day" note="At least $500 traded that day">
            <AgeCurve data={curve("share_active")} y="Active" />
          </ChartCard>
          <ChartCard title="Median return since graduating" note="Last price against the first traded hour">
            <AgeCurve data={curve("median_return")} y="Median return" />
          </ChartCard>
        </div>
      </section>

      {/* Graduations per day */}
      <section id="graduations" className="space-y-6">
        <SectionHead eyebrow="Volume" title="Graduations per day"
          lead={<>Counted from every migration transaction onchain. Graduates quoted in something other than SOL are
            counted but not studied:{" "}
            {venues.map((v, i) => (
              <span key={v}>{i ? "; " : ""}{VENUE_NAMES[v]} {int(s.graduations[v]?.excluded_non_sol)} of {int(s.graduations[v]?.graduations)}</span>
            ))}.</>} />
        <ChartCard title="Graduations by launch day (UTC)">
          <DailyGraduations data={daily} />
        </ChartCard>
      </section>

      {/* Non-graduates */}
      <section id="non-graduates" className="space-y-6">
        <SectionHead eyebrow="Comparison group" title="Pools that did not graduate"
          lead={<>{young.label}. Day 1 and pull windows only.</>} />
        {young.pools ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Tile k="Pools measured" v={int(young.pools)} />
            <Tile k="Active on day 1" v={pct(young.share_active_d1)} sub={`of ${int(young.eligible_d1)}`} />
            <Tile k="Pulled ≥ 50%" v={pct(young.share_pull_50)} sub={`any removal (≥ 1%) ${pct(young.share_any_removal)}`} />
            <Tile k="Pulled within 1h / 24h" v={`${pct(young.share_pulled_within_1h)} / ${pct(young.share_pulled_within_24h)}`} />
          </div>
        ) : <p className="text-sm text-zinc-500">Not measured in this build.</p>}
      </section>

      {/* Wallets */}
      <section id="wallets" className="space-y-6">
        <SectionHead eyebrow="Repeat pullers" title="Wallets behind repeated pulls"
          lead={<>Wallets that pulled half or more of the SOL from 3 or more sampled pools. Each gets one label, from the
            first rule that matches: <b className="font-medium text-zinc-100">deployer</b> (created the token),{" "}
            <b className="font-medium text-zinc-100">router</b> (the removal went through a confirmed aggregator),{" "}
            <b className="font-medium text-zinc-100">lp_bot</b> (3+ add-then-remove cycles in one pool, median ≤ 60 minutes),
            else <b className="font-medium text-zinc-100">unclassified</b>. Labels describe behaviour only.</>} />
        {s.wallets?.length ? (
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Wallet</th><th className="hidden sm:table-cell">Label</th><th className="text-right">Pools<span className="hidden sm:inline"> pulled</span></th><th className="text-right">USD<span className="hidden sm:inline"> removed</span></th>
                  </tr>
                </thead>
                <tbody>
                  {s.wallets.slice(0, 25).map((w: any) => (
                    <tr key={w.wallet}>
                      <td className="font-mono text-[13px]">
                        <a className="text-zinc-100 underline decoration-white/20 underline-offset-2 hover:decoration-white/60"
                          href={`https://solscan.io/account/${w.wallet}`} target="_blank" rel="noopener noreferrer">{short(w.wallet)}</a>
                        <span className={`mt-1.5 flex w-fit rounded-full px-2 py-0.5 font-sans text-xs font-medium ring-1 ring-inset sm:hidden ${LABEL_STYLES[w.label] ?? LABEL_STYLES.unclassified}`}>{w.label}</span>
                      </td>
                      <td title={w.rule} className="hidden sm:table-cell">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${LABEL_STYLES[w.label] ?? LABEL_STYLES.unclassified}`}>
                          {w.label}
                        </span>
                      </td>
                      <td className="text-right tabular-nums">{int(w.pools_pulled)}</td>
                      <td className="text-right tabular-nums">{usd(w.pulled_usd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : <p className="text-sm text-zinc-500">None in this build.</p>}
        <Attribution extra="wallets read from removal transactions onchain" />
      </section>

      {/* Method */}
      <section id="method" className="space-y-6">
        <SectionHead eyebrow="Method" title="How it was measured" />
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card p-6">
            <h3 className="font-semibold text-white">Method</h3>
            <ul className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-300">
              <Li><b className="font-medium text-white">Graduates</b> come from the chain: every pump.fun migration that created a PumpSwap pool, and every
                Meteora DBC migration into DAMM v2. Each pool is confirmed by recomputing its address from the migration&rsquo;s
                program rules. Only SOL-quoted graduates are studied.</Li>
              <Li><b className="font-medium text-white">Sample:</b> 2 graduates per UTC hour per venue, the lowest SHA-256 of the pool address, so the pick
                has nothing to do with how a token did.</Li>
              <Li><b className="font-medium text-white">Active</b> on a day means at least $500 traded that day. <b className="font-medium text-white">Return</b> compares the last traded price with
                the close of the first traded hour.</Li>
              <Li><b className="font-medium text-white">A pull</b> is one transaction removing at least half of the SOL in the pool, read from the transaction&rsquo;s
                balances onchain. Separate transactions are never added together.</Li>
              <Li>A pool counts toward a day only once it is old enough to have reached it. Removals and pulls count only in a pool&rsquo;s first 30 days.</Li>
            </ul>
          </div>
          <div className="card p-6">
            <h3 className="font-semibold text-white">Known limits</h3>
            <ul className="mt-4 space-y-3 text-sm leading-relaxed text-zinc-300">
              <Li tone="amber">Only cohorts launched at least 30 days before the freeze reach day 30, so day-30 figures rest on fewer graduates.</Li>
              <Li tone="amber">On Meteora, most of the liquidity a migration creates can be withdrawn by its owner; only part of it is locked. Pulls there partly reflect that design.</Li>
              <Li tone="amber">Holder counts come from CoinGecko&rsquo;s holders chart, which is labelled Beta.</Li>
              <Li tone="amber">Token creators are read as the fee payer of the mint&rsquo;s first transaction.</Li>
            </ul>
          </div>
        </div>

        <div className="rounded-xl border border-white/10 bg-white/[0.06] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="eyebrow">Study hash · SHA-256 of manifest.json</p>
              <p className="mt-1.5 font-mono text-xs break-all text-zinc-300">{s.study_hash}</p>
            </div>
            <div className="text-xs text-zinc-500">
              Snapshot frozen {s.freeze}
              {s.memo_signature && <> · <a className="link" href={`https://solscan.io/tx/${s.memo_signature}`} target="_blank" rel="noopener noreferrer">written onchain</a></>}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function Sub({ children }: { children: ReactNode }) {
  return <span className="ml-0.5 text-xs font-normal text-zinc-500">{children}</span>;
}

function SectionHead({ eyebrow, title, lead }: { eyebrow: string; title: string; lead?: ReactNode }) {
  return (
    <div>
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="section-title mt-1">{title}</h2>
      {lead && <p className="section-lead">{lead}</p>}
    </div>
  );
}

function Meta({ k, v }: { k: string; v: string }) {
  return (
    <div className="bg-zinc-950 px-5 py-4">
      <dt className="text-xs text-zinc-500">{k}</dt>
      <dd className="mt-1 text-lg font-semibold text-white tabular-nums">{v}</dd>
    </div>
  );
}

function Mini({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div>
      <dt className="text-xs text-zinc-500">{k}</dt>
      <dd className="mt-1 flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold tracking-tight text-white tabular-nums">{v}</span>
        {sub && <span className="text-xs text-zinc-500">{sub}</span>}
      </dd>
    </div>
  );
}

function Tile({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-zinc-500">{k}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-white tabular-nums">{v}</p>
      {sub && <p className="mt-1 text-xs text-zinc-500">{sub}</p>}
    </div>
  );
}

function ChartCard({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <figure className="card min-w-0 p-4 sm:p-6">
      <figcaption className="mb-4">
        <h3 className="font-semibold text-white">{title}</h3>
        {note && <p className="mt-0.5 text-xs text-zinc-500">{note}</p>}
      </figcaption>
      {children}
      <Attribution />
    </figure>
  );
}

function Li({ children, tone = "emerald" }: { children: ReactNode; tone?: "emerald" | "amber" }) {
  return (
    <li className="flex gap-3">
      <span className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${tone === "amber" ? "bg-amber-400" : "bg-emerald-400"}`} />
      <span>{children}</span>
    </li>
  );
}
