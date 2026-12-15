import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AgeCurve, DailyGraduations, type CurvePoint, type DayCount } from "@/components/Charts";
import { Info } from "@/components/Info";
import { GRADUATE, TERMS, walletLabel, walletRule } from "@/lib/terms";
import { REPEAT_PULL_MIN_POOLS, VENUE_NAMES, WALLET_TABLE_MIN_USD, type Venue } from "@/lib/constants";
import { int, pct, short, signedPct, usd } from "@/lib/format";
import { FROZEN, STUDY, freezeDay } from "@/lib/study";

export const metadata: Metadata = { title: "Launch Lab · Study" };

const Attribution = ({ extra = "graduations read onchain" }: { extra?: string }) => (
  <p className="mt-3 text-xs text-zinc-500">
    <a href="https://www.coingecko.com/en/api" className="underline hover:text-zinc-300">Data provided by CoinGecko</a>; {extra}.
  </p>
);

const SECTIONS = [
  ["findings", "Findings"],
  ["liquidity", "Liquidity"],
  ["curves", "Over 30 days"],
  ["graduations", "Graduations per day"],
  ["non-graduates", "Non-graduates"],
  ["wallets", "Repeat wallets"],
  ["method", "Method"],
] as const;

// Who each venue's graduates are (summary.json's "source" predates ADR 0001)
const VENUE_SOURCE: Record<Venue, string> = {
  pumpswap: "pump.fun graduates",
  "meteora-damm-v2": "Meteora launchpad (DBC) graduates",
};

// Liquidity figures, shown per venue and never side by side (peer review
// item 3): on Meteora the owner may withdraw unlocked liquidity by design
type Liquidity = {
  liquidity_tracked: number; share_any_removal: number | null; share_pull_25: number | null;
  share_pull_50: number | null; share_pull_90: number | null; share_pulled_within_1h: number | null;
  share_pulled_within_24h: number | null; median_first_pull_min: number | null;
  share_pull_50_split_only?: number | null;
};
type LiqRow = [string, (x: Liquidity) => ReactNode, string];

const liquidityRows = (verb: "Pulled" | "Withdrawn"): LiqRow[] => [
  ["Any removal (≥ 1% of the pool's SOL)", (x) => <>{pctSmall(x.share_any_removal)} <Sub>of {int(x.liquidity_tracked)}</Sub></>, TERMS.anyRemoval],
  [`${verb} ≥ 25% in one transaction`, (x) => pctSmall(x.share_pull_25), TERMS.pullShare(25)],
  [`${verb} ≥ 50% in one transaction${verb === "Pulled" ? " (a pull)" : ""}`, (x) => <span className="font-semibold">{pctSmall(x.share_pull_50)}</span>, TERMS.pullShare(50)],
  [`${verb} ≥ 90% in one transaction`, (x) => pctSmall(x.share_pull_90), TERMS.pullShare(90)],
  [`${verb} ≥ 50% within 1 hour / 24 hours`, (x) => `${pctSmall(x.share_pulled_within_1h)} / ${pctSmall(x.share_pulled_within_24h)}`, TERMS.within],
  [`${verb} ≥ 50% only across several transactions by one wallet within 1 hour`,
    (x) => x.share_pull_50_split_only === undefined ? "—" : pctSmall(x.share_pull_50_split_only), TERMS.split],
  ["Median minutes from graduating to the first ≥ 50% removal", (x) => x.median_first_pull_min === null ? "—" : x.median_first_pull_min.toFixed(0), TERMS.firstPullMin],
];

// Shares under 1% keep two decimals, so one pool in 1,440 does not read as 0%
const pctSmall = (x: number | null) => x !== null && x > 0 && x < 0.01 ? pct(x, 2) : pct(x);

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

  type Row = [string, (x: any) => ReactNode, string | undefined, string];
  const rows: Row[] = [
    ["Graduates measured", (x) => <>{int(x.pools)} <Sub>{int(x.excluded)} failed inspection</Sub></>, "Sample", TERMS.measured],
    ...[1, 7, 15, 30].map((n): Row => [`Active on day ${n}`, (x) => x[`eligible_d${n}`]
      ? <>{pct(x[`share_active_d${n}`])} <Sub>of {int(x[`eligible_d${n}`])}</Sub></>
      : <Sub>not old enough yet</Sub>, n === 1 ? "Survival (≥ $500 traded that day)" : undefined, TERMS.active]),
    ...[1, 7, 30].map((n): Row => [`Median return at day ${n}`, (x) => signedPct(x[`median_return_d${n}`]), n === 1 ? "Returns" : undefined, TERMS.return]),
    ["Median max loss (first 30 days)", (x) => signedPct(x.median_max_loss_from_launch), undefined, TERMS.maxLoss],
    ["Median holders on day 7", (x) => int(x.median_holders_d7), "Holders", TERMS.holders],
  ];
  const met = s.venues["meteora-damm-v2"];
  const wallets: WalletRow[] = s.wallets ?? [];
  const mixed = wallets.filter((w) => venues.every((v) => (w.pools_by_venue?.[v] ?? 0) < REPEAT_PULL_MIN_POOLS)).length;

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
            Every token that graduated <Info label="What graduating means">{GRADUATE}</Info> from pump.fun to PumpSwap, or from Meteora&rsquo;s launchpad (DBC) to DAMM v2, on
            each UTC day from {s.launch_days[0]} to {s.launch_days[1]}, read from the chain. From each day we measured
            2 graduates per hour, picked by a hash of the pool address, and followed them for up to 30 days.
          </p>
        </div>
        <dl className="grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/[0.08] sm:grid-cols-4">
          <Meta k="Graduations counted" v={int(counted)} info={TERMS.counted} />
          <Meta k="Graduates measured" v={int(measured)} info={TERMS.measured} />
          <Meta k="Launch days" v={`${s.launch_days[0].slice(5)} → ${s.launch_days[1].slice(5)}`} info={TERMS.launchDays} />
          <Meta k={FROZEN ? "Snapshot frozen" : "Snapshot freezes"} v={`${freezeDay(s.freeze)}, 00:00 UTC`} />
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
          lead={<>Trading, returns and holders for both venues. Shares show their denominator: only graduates old enough to
            reach a day count toward it. Liquidity is <a href="#liquidity" className="link">shown per venue</a>, because
            the venues handle it differently.</>} />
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
                  <p className="text-xs text-zinc-500">{VENUE_SOURCE[v]}</p>
                </div>
                <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5">
                  <Mini k="Active on day 7" v={pct(x.share_active_d7)} sub={`of ${int(x.eligible_d7)}`} info={TERMS.active} />
                  <Mini k="Median return, day 7" v={signedPct(x.median_return_d7)} info={TERMS.return} />
                  <Mini k="Active on day 1" v={pct(x.share_active_d1)} sub={`of ${int(x.eligible_d1)}`} info={TERMS.active} />
                  <Mini k="Median holders, day 7" v={int(x.median_holders_d7)} info={TERMS.holders} />
                </dl>
              </div>
            );
          })}
        </div>

        <div className="card divide-y divide-white/5 overflow-hidden sm:hidden">
          {rows.map(([label, f, group, info]) => (
            <div key={label}>
              {group && <p className="bg-white/[0.03] px-4 py-2 text-[11px] font-medium tracking-[0.1em] text-zinc-500 uppercase">{group}</p>}
              <div className="px-4 py-3">
                <p className="text-sm text-zinc-300">{label} <Info>{info}</Info></p>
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
                {rows.flatMap(([label, f, group, info]) => [
                  ...(group ? [
                    <tr key={`g-${group}`} className="hover:bg-transparent">
                      <td colSpan={venues.length + 1} className="!border-t-white/10 bg-white/[0.03] !py-2 text-xs font-medium tracking-wide text-zinc-500 uppercase">{group}</td>
                    </tr>,
                  ] : []),
                  <tr key={label}>
                    <td className="text-zinc-300">{label} <Info>{info}</Info></td>
                    {venues.map((v) => <td key={v} className="text-right font-medium whitespace-nowrap text-white tabular-nums">{f(s.venues[v])}</td>)}
                  </tr>,
                ])}
              </tbody>
            </table>
          </div>
        </div>
        {met && met.median_return_d1 !== null && Math.abs(met.median_return_d1) < 0.0005 && (
          <p className="max-w-3xl text-sm leading-relaxed text-zinc-400">
            <b className="font-medium text-zinc-200">Why Meteora&rsquo;s median day-1 return is {signedPct(met.median_return_d1)}:</b>{" "}
            many Meteora graduates end day 1 at exactly their launch price, almost all of them after half or more of their pool&rsquo;s SOL
            was withdrawn. With that many at 0%, the median lands there. It does not mean prices held: the
            median at day 7 is {signedPct(met.median_return_d7)}.
          </p>
        )}
        <Attribution />
      </section>

      {/* Liquidity, per venue */}
      <section id="liquidity" className="space-y-6">
        <SectionHead eyebrow="Liquidity" title="Liquidity after graduating"
          lead="Each venue on its own. The two venues lock liquidity differently, so their figures are not comparable." />
        {venues.includes("pumpswap") && (
          <LiquidityBlock
            title="PumpSwap: liquidity pulls"
            lead={<>A <b className="font-medium text-zinc-100">pull</b> is one transaction that removes at least half of
              the SOL in a graduate&rsquo;s pool, within its first 30 days. Separate transactions are never added together.</>}
            x={s.venues.pumpswap} rows={liquidityRows("Pulled")} />
        )}
        {met && (
          <LiquidityBlock
            title="Meteora DAMM v2: liquidity withdrawn after migration"
            lead={<>When a token migrates from Meteora&rsquo;s launchpad, only part of the liquidity is locked (at least 10%
              at day 1, per Meteora&rsquo;s docs); the pool&rsquo;s owner can withdraw the rest. A large withdrawal soon
              after migration is how the venue works, not on its own a sign of a rug pull, so it is not called a pull
              here and is not compared with PumpSwap.</>}
            x={met} rows={liquidityRows("Withdrawn")} />
        )}
        <Attribution extra="SOL shares read onchain from each removal transaction" />
      </section>

      {/* Curves */}
      <section id="curves" className="space-y-6">
        <SectionHead eyebrow="Over 30 days" title="How graduates age"
          lead="Each point is the sampled graduates old enough to reach that day. Hover a line for its denominator." />
        <div className="grid gap-4 lg:grid-cols-2">
          <ChartCard title="Share active on each day" note="At least $500 traded that day" info={TERMS.curveActive}>
            <AgeCurve data={curve("share_active")} y="Active" />
          </ChartCard>
          <ChartCard title="Median return since graduating" note="Last price against the first traded hour" info={TERMS.curveReturn}>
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
        <ChartCard title="Graduations by launch day (UTC)" info={TERMS.perDay}>
          <DailyGraduations data={daily} />
        </ChartCard>
      </section>

      {/* Non-graduates */}
      <section id="non-graduates" className="space-y-6">
        <SectionHead eyebrow="Comparison group"
          title={young.pools ? `Pools that did not graduate: ${int(young.pools)} pools` : "Pools that did not graduate"}
          lead={<>{young.label}. Day 1 and pull windows only{young.pools ? <>; day 1 rests on the {int(young.eligible_d1)} old
            enough to reach it, a small group next to {int(measured)} graduates</> : null}. No pools created between
            11 Dec 12:16 and 13 Dec 08:38 UTC are included: the collector runs for that window were missed.</>} />
        {young.pools ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Tile k="Pools measured" v={int(young.pools)} info={TERMS.youngPools} />
            <Tile k="Active on day 1" v={pct(young.share_active_d1)} sub={`of ${int(young.eligible_d1)}`} info={TERMS.active} />
            <Tile k="Pulled ≥ 50%" v={pct(young.share_pull_50)} info={TERMS.pullShare(50)}
              sub={`any removal (≥ 1%) ${pct(young.share_any_removal)}${young.share_pull_50_split_only != null ? `; split only ${pctSmall(young.share_pull_50_split_only)}` : ""}`} />
            <Tile k="Pulled within 1h / 24h" v={`${pct(young.share_pulled_within_1h)} / ${pct(young.share_pulled_within_24h)}`} info={TERMS.within} />
          </div>
        ) : <p className="text-sm text-zinc-500">Not measured in this build.</p>}
      </section>

      {/* Wallets */}
      <section id="wallets" className="space-y-6">
        <SectionHead eyebrow="Repeat wallets" title="Wallets that removed liquidity from many pools"
          lead={<>Wallets that removed half or more of the SOL, in one transaction, from {REPEAT_PULL_MIN_POOLS} or more
            sampled graduate pools on one venue. Each gets one label, from the first rule that matches:{" "}
            <b className="font-medium text-zinc-100">likely deployer</b> (paid for the first transaction of a token it
            removed from; not yet checked on known tokens, and on launchpads that pay for creation this is the platform),{" "}
            <b className="font-medium text-zinc-100">router</b> (the removal went through a confirmed aggregator),{" "}
            <b className="font-medium text-zinc-100">LP bot</b> (3+ add-then-remove cycles in one pool, median ≤ 60 minutes),
            else <b className="font-medium text-zinc-100">unclassified</b>. Labels describe behaviour only. Wallets that
            removed less than {usd(WALLET_TABLE_MIN_USD)} in total are left out: they are bots sweeping dead pools.</>} />
        <WalletTable title="PumpSwap: wallets behind repeated pulls" venue="pumpswap" wallets={wallets}
          none="No wallet pulled half or more of the SOL from 3 or more sampled PumpSwap graduates." />
        <WalletTable title="Meteora DAMM v2: wallets that withdrew from many pools" venue="meteora-damm-v2" wallets={wallets}
          lead="Withdrawals after migration, which Meteora allows by design (see Liquidity). Shown so the wallets doing it are visible, not as pulls."
          none="No wallet withdrew half or more of the SOL from 3 or more sampled Meteora graduates." />
        {mixed > 0 && (
          <p className="text-xs text-zinc-500">
            {int(mixed)} more {mixed === 1 ? "wallet reaches" : "wallets reach"} {REPEAT_PULL_MIN_POOLS} pools only across both venues and {mixed === 1 ? "is" : "are"} not listed.
          </p>
        )}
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
              <Li tone="amber">On Meteora, most of the liquidity a migration creates can be withdrawn by its owner; only part of it is locked. Large withdrawals there largely reflect that design, so the study reports them on their own as &ldquo;liquidity withdrawn after migration&rdquo; and does not compare them with PumpSwap pulls.</Li>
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
              {FROZEN ? "Snapshot frozen" : "Snapshot freezes"} {freezeDay(s.freeze)}, 00:00 UTC{!FROZEN && "; this hash is from a build before the freeze"}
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

type WalletRow = {
  wallet: string; label: string; rule: string; pools_pulled: number; pulled_usd: number;
  pools_by_venue?: Partial<Record<Venue, number>>;
};

// One venue's repeat wallets: at least REPEAT_PULL_MIN_POOLS pools there and
// WALLET_TABLE_MIN_USD removed, sorted by USD (peer review items 7 and 8)
function WalletTable({ title, lead, venue, wallets, none }: {
  title: string; lead?: string; venue: Venue; wallets: WalletRow[]; none: string;
}) {
  const mine = wallets.filter((w) => (w.pools_by_venue?.[venue] ?? 0) >= REPEAT_PULL_MIN_POOLS);
  const shown = mine.filter((w) => w.pulled_usd >= WALLET_TABLE_MIN_USD).sort((a, b) => b.pulled_usd - a.pulled_usd);
  const small = mine.length - shown.length;
  return (
    <div className="card overflow-hidden">
      <div className="space-y-1.5 p-5 sm:p-6">
        <h3 className="font-semibold text-white">{title}</h3>
        {lead && <p className="max-w-3xl text-sm leading-relaxed text-zinc-400">{lead}</p>}
        <p className="text-xs text-zinc-500">
          {mine.length === 0 ? none : <>{int(shown.length)} {shown.length === 1 ? "wallet" : "wallets"}
            {small > 0 && <>; {int(small)} more removed less than {usd(WALLET_TABLE_MIN_USD)} each and {small === 1 ? "is" : "are"} left out</>}.</>}
        </p>
      </div>
      {shown.length > 0 && (
        <div className="overflow-x-auto border-t border-white/5">
          <table className="data-table">
            <thead>
              <tr>
                <th>Wallet</th><th className="hidden sm:table-cell">Label</th>
                <th className="text-right">Pools</th><th className="text-right">USD<span className="hidden sm:inline"> removed</span></th>
                <th className="text-right">Per pool</th>
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, 25).map((w) => {
                const pools = w.pools_by_venue?.[venue] ?? w.pools_pulled;
                const tag = `rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${LABEL_STYLES[w.label] ?? LABEL_STYLES.unclassified}`;
                return (
                  <tr key={w.wallet}>
                    <td className="font-mono text-[13px]">
                      <a className="text-zinc-100 underline decoration-white/20 underline-offset-2 hover:decoration-white/60"
                        href={`https://solscan.io/account/${w.wallet}`} target="_blank" rel="noopener noreferrer">{short(w.wallet)}</a>
                      <span className={`mt-1.5 flex w-fit font-sans sm:hidden ${tag}`}>{walletLabel(w.label)}</span>
                    </td>
                    <td title={walletRule(w.label, w.rule)} className="hidden sm:table-cell">
                      <span className={`inline-flex whitespace-nowrap ${tag}`}>{walletLabel(w.label)}</span>
                    </td>
                    <td className="text-right tabular-nums">{int(pools)}</td>
                    <td className="text-right tabular-nums">{usd(w.pulled_usd)}</td>
                    <td className="text-right tabular-nums">{usd(w.pulled_usd / w.pools_pulled)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {shown.length > 25 && <p className="border-t border-white/5 px-5 py-3 text-xs text-zinc-500">The 25 that removed the most are shown.</p>}
        </div>
      )}
    </div>
  );
}

function LiquidityBlock({ title, lead, x, rows }: { title: string; lead: ReactNode; x: Liquidity; rows: LiqRow[] }) {
  return (
    <div className="card overflow-hidden">
      <div className="space-y-1.5 p-5 sm:p-6">
        <h3 className="font-semibold text-white">{title}</h3>
        <p className="max-w-3xl text-sm leading-relaxed text-zinc-400">{lead}</p>
      </div>
      <dl className="divide-y divide-white/5 border-t border-white/5">
        {rows.map(([label, f, info]) => (
          <div key={label} className="flex items-baseline justify-between gap-6 px-5 py-3 text-sm sm:px-6">
            <dt className="text-zinc-300">{label} <Info>{info}</Info></dt>
            <dd className="text-right font-medium whitespace-nowrap text-white tabular-nums">{f(x)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Meta({ k, v, info }: { k: string; v: string; info?: string }) {
  return (
    <div className="bg-zinc-950 px-5 py-4">
      <dt className="text-xs text-zinc-500">{k} {info && <Info>{info}</Info>}</dt>
      <dd className="mt-1 text-lg font-semibold text-white tabular-nums">{v}</dd>
    </div>
  );
}

function Mini({ k, v, sub, info }: { k: string; v: string; sub?: string; info?: string }) {
  return (
    <div>
      <dt className="text-xs text-zinc-500">{k} {info && <Info>{info}</Info>}</dt>
      <dd className="mt-1 flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold tracking-tight text-white tabular-nums">{v}</span>
        {sub && <span className="text-xs text-zinc-500">{sub}</span>}
      </dd>
    </div>
  );
}

function Tile({ k, v, sub, info }: { k: string; v: string; sub?: string; info?: string }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-zinc-500">{k} {info && <Info>{info}</Info>}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-white tabular-nums">{v}</p>
      {sub && <p className="mt-1 text-xs text-zinc-500">{sub}</p>}
    </div>
  );
}

function ChartCard({ title, note, info, children }: { title: string; note?: string; info?: string; children: ReactNode }) {
  return (
    <figure className="card min-w-0 p-4 sm:p-6">
      <figcaption className="mb-4">
        <h3 className="font-semibold text-white">{title} {info && <Info>{info}</Info>}</h3>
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
