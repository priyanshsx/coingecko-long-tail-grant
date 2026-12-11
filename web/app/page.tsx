import Link from "next/link";
import { ConnectWallet } from "@/components/ConnectWallet";
import { SearchBox } from "@/components/SearchBox";
import { FROZEN, STUDY, freezeDay } from "@/lib/study";
import { VENUE_NAMES, type Venue } from "@/lib/constants";
import { int, pct } from "@/lib/format";

const SAMPLED = Object.values(STUDY.venues as Record<string, { pools: number }>).reduce((a, v) => a + v.pools, 0);

const FEATURES = [
  {
    title: "The study",
    body: `Survival, returns, holders and liquidity pulls for ${int(SAMPLED)} sampled graduates, followed for 30 days.`,
    href: "/study",
    cta: "Read the study",
  },
  {
    title: "Token lookup",
    body: "Any graduate's figures at its age, ranked as percentiles among graduates of the same age.",
    href: "#lookup",
    cta: "Paste a mint",
  },
  {
    title: "Wallet view",
    body: "Connect or paste a wallet and get a card for each of its 25 largest holdings.",
    href: "#lookup",
    cta: "Paste a wallet",
  },
];

const TRUST = [
  ["Read from the chain", "Every migration transaction is read onchain, so quiet pools are never dropped."],
  ["Sampled by hash", "2 graduates per hour, picked by the hash of the pool address, not by how they did."],
  FROZEN
    ? ["Frozen and verifiable", "The snapshot is frozen, and its SHA-256 hash is written onchain in a Memo."]
    : [`Frozen on ${freezeDay(STUDY.freeze)}, then verifiable`, `The snapshot freezes on ${freezeDay(STUDY.freeze)} at 00:00 UTC, and its SHA-256 hash is then written onchain in a Memo.`],
];

export default function Home() {
  const venues = Object.entries(STUDY.venues) as [Venue, any][];
  const grads = STUDY.graduations as Record<string, any>;
  const totalGrads = Object.values(grads).reduce((a, g) => a + (g.graduations ?? 0), 0);

  return (
    <div className="space-y-16 sm:space-y-24">
      {/* Hero */}
      <section className="grid items-start gap-8 sm:gap-10 lg:-mt-6 lg:min-h-[min(calc(100svh-8rem),48rem)] lg:grid-cols-[1.15fr_1fr] lg:items-center lg:gap-14">
        <div className="space-y-6 pt-2">
          <p className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span>pump.fun and Meteora graduates<span className="hidden sm:inline"> · {STUDY.launch_days[0]} to {STUDY.launch_days[1]}</span></span>
          </p>
          <h1 className="text-[2.15rem] leading-[1.08] font-semibold tracking-tight text-balance text-white sm:text-5xl">
            What really happens to Solana tokens{" "}
            <span className="text-gradient">after they graduate.</span>
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-pretty text-zinc-400 sm:text-lg">
            A token <b className="font-medium text-white">graduates</b> when its launchpad&rsquo;s bonding curve completes
            and it moves to an open trading pool: pump.fun to PumpSwap, or Meteora&rsquo;s launchpad to DAMM v2.
            Launch Lab reads every graduation onchain, follows {int(SAMPLED)} sampled graduates for 30 days, and shows
            where any new token stands against graduates at the same age.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/study" className="btn btn-secondary">Read the study</Link>
            <a href="#lookup" className="btn hidden text-zinc-400 hover:text-white lg:inline-flex">How the lookup works ↓</a>
          </div>
        </div>

        <div id="lookup" className="card relative overflow-hidden p-5 sm:p-7">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400" />
          <h2 className="text-base font-semibold text-white">Look up a token or wallet</h2>
          <p className="mt-1 text-sm text-zinc-500">Paste any Solana address. The chain tells us which one it is.</p>
          <div className="mt-5"><SearchBox autoFocus /></div>
          <div className="mt-5 border-t border-white/5 pt-5"><ConnectWallet /></div>
          <ul className="mt-5 space-y-2 text-xs leading-relaxed text-zinc-500">
            <li className="flex gap-2"><Dot />A token mint gets a card comparing it with graduates at the same age.</li>
            <li className="flex gap-2"><Dot />A wallet gets a card for each of its largest holdings.</li>
            <li className="flex gap-2"><Dot />Reading a wallet never asks for a signature.</li>
          </ul>
        </div>
      </section>

      {/* Key figures */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">From the study</p>
            <h2 className="section-title mt-1">Most graduates go quiet within a week</h2>
          </div>
          <Link href="/study" className="link text-sm">See every figure →</Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {venues.map(([v, s]) => (
            <Stat
              key={v}
              venue={VENUE_NAMES[v]}
              label="Active on day 7"
              value={pct(s.share_active_d7)}
              note={`of ${int(s.eligible_d7)} sampled graduates old enough`}
              bar={s.share_active_d7}
            />
          ))}
          {venues.slice(0, 1).map(([v, s]) => (
            <Stat
              key={`${v}-ret`}
              venue={VENUE_NAMES[v]}
              label="Median return, day 7"
              value={`${(s.median_return_d7 * 100).toFixed(0)}%`}
              note="last price against the first traded hour"
            />
          ))}
          <Stat
            venue="Both venues"
            label="Graduations counted onchain"
            value={int(totalGrads)}
            note={`over ${grads[venues[0][0]]?.days ?? 30} launch days`}
          />
        </div>
        <p className="text-xs text-zinc-500">
          Active means at least $500 traded that day.{" "}
          <a href="https://www.coingecko.com/en/api" className="underline hover:text-zinc-300">Data provided by CoinGecko</a>.
        </p>
      </section>

      {/* What you get */}
      <section className="space-y-5">
        <div>
          <p className="eyebrow">What&rsquo;s inside</p>
          <h2 className="section-title mt-1">Three ways in</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {FEATURES.map((f, i) => (
            <Link key={f.title} href={f.href} className="card group flex flex-col p-6 transition hover:-translate-y-0.5 hover:border-emerald-400/40 hover:shadow-md">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-400/10 text-sm font-semibold text-emerald-400">
                {i + 1}
              </span>
              <h3 className="mt-4 font-semibold text-white">{f.title}</h3>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-zinc-400">{f.body}</p>
              <span className="mt-5 text-sm font-medium text-emerald-400">
                {f.cta} <span className="inline-block transition-transform group-hover:translate-x-0.5">→</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Why trust it */}
      <section className="relative overflow-hidden rounded-3xl border border-emerald-400/15 bg-gradient-to-br from-emerald-400/[0.08] via-white/[0.02] to-cyan-400/[0.05] px-6 py-10 text-zinc-100 sm:px-10">
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-emerald-400/20 blur-3xl" />
        <p className="text-xs font-medium tracking-[0.08em] text-emerald-300 uppercase">Method</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-white sm:text-2xl">Built so a listing can&rsquo;t pick the survivors</h2>
        <div className="mt-8 grid gap-8 md:grid-cols-3">
          {TRUST.map(([t, b]) => (
            <div key={t} className="relative border-l border-emerald-400/30 pl-5">
              <h3 className="font-medium text-white">{t}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{b}</p>
            </div>
          ))}
        </div>
        <Link href="/study#method" className="mt-8 inline-block text-sm font-medium text-emerald-300 hover:text-emerald-200">
          Read the full method →
        </Link>
      </section>
    </div>
  );
}

function Dot() {
  return <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-400" />;
}

function Stat({ venue, label, value, note, bar }: { venue: string; label: string; value: string; note: string; bar?: number }) {
  return (
    <div className="card flex flex-col p-5">
      <p className="eyebrow">{venue}</p>
      <p className="mt-1 text-sm text-zinc-400">{label}</p>
      <p className="mt-2 text-4xl font-semibold tracking-tight text-white tabular-nums">{value}</p>
      {bar !== undefined && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
          <div className="h-full rounded-full bg-emerald-400" style={{ width: `${Math.max(1.5, Math.min(100, bar * 100))}%` }} />
        </div>
      )}
      <p className="mt-auto pt-3 text-xs text-zinc-500">{note}</p>
    </div>
  );
}
