import { VENUE_NAMES, type Venue } from "@/lib/constants";
import { FIGURES } from "@/lib/compare";
import { int, pct, short, usd } from "@/lib/format";
import { figureLabel, figureValue, percentileText, verdict, type Standing } from "@/lib/verdict";
import { GRADUATE, walletLabel, walletRule } from "@/lib/terms";
import { Info } from "./Info";
import { ShareLinks } from "./ShareLinks";

const REASONS: Record<string, string> = {
  invalid_input: "That is not a valid Solana address.",
  not_a_graduate:
    "No SOL-quoted graduate pool exists for this token on PumpSwap or Meteora DAMM v2, so there is nothing to compare it with.",
  past_day_30: "This token graduated more than 30 days ago. The study stops at day 30.",
  failed_inspection: "Its price data failed inspection, so its figures would not be reliable.",
  no_coingecko_data: "CoinGecko has no usable data for this pool yet.",
};

export function TokenCard({ r }: { r: any }) {
  const venue = r.venue ? VENUE_NAMES[r.venue as Venue] : null;
  const name: string = r.basic?.name ?? short(r.mint);
  const covered = r.status !== "not_covered";
  return (
    <article className="card overflow-hidden">
      {/* Identity */}
      <header className="flex flex-col gap-4 border-b border-white/5 p-5 sm:p-8 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span aria-hidden className="flex h-11 w-11 shrink-0 sm:h-12 sm:w-12 items-center justify-center rounded-xl bg-emerald-400/10 text-lg font-semibold text-emerald-400 ring-1 ring-emerald-400/20 ring-inset">
            {name.replace(/[^A-Za-z0-9]/g, "").slice(0, 1).toUpperCase() || "?"}
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight break-words text-white sm:text-3xl">{name}</h1>
            <p className="mt-1 font-mono text-xs break-all text-zinc-500">{r.mint}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {venue && <Badge>{venue} graduate <Info label="What a graduate is">{GRADUATE}</Info></Badge>}
          {r.age_days !== null && r.age_days !== undefined && <Badge>Age {r.age_days.toFixed(1)} days</Badge>}
          <Badge tone={covered ? "emerald" : "stone"}>{covered ? "Compared" : "Not covered"}</Badge>
        </div>
      </header>

      <div className="space-y-8 p-5 sm:p-8">
        {covered ? (
          <Compared r={r} />
        ) : (
          <div className="flex gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-4 text-zinc-300">
            <InfoIcon />
            <p><span className="font-medium text-white">Not covered.</span> {REASONS[r.reason] ?? r.reason}</p>
          </div>
        )}

        {r.basic && (
          <section>
            <h2 className="eyebrow mb-3">Basic facts</h2>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-white/10 bg-white/[0.08] text-sm sm:grid-cols-4">
              <Fact k="Price" v={usd(r.basic.price_usd)} />
              <Fact k="Liquidity" v={usd(r.basic.liquidity_usd)} />
              <Fact k="Graduated" v={r.basic.pool_created_at?.replace("T", " ").replace(/(:\d\d)?(\.\d+)?Z$/, " UTC") ?? "—"} />
              <Fact k="Pool" v={r.pool ? short(r.pool) : "—"} mono href={r.pool ? `https://solscan.io/account/${r.pool}` : undefined} />
            </dl>
          </section>
        )}

        {r.mint && covered && <ShareLinks mint={r.mint} />}
      </div>

      <footer className="space-y-1.5 border-t border-white/5 bg-white/[0.03] px-5 py-4 text-xs text-zinc-500 sm:px-8">
        <p>Past data only, not financial advice. Measured {r.measured_at}.</p>
        <p className="break-all">Study hash <span className="font-mono">{r.study_hash ?? "—"}</span></p>
        <p className="flex flex-wrap gap-x-3 gap-y-1">
          <a href="https://www.coingecko.com/en/api" className="underline hover:text-zinc-300">Data provided by CoinGecko</a>
          <a href={`/api/lookup?mint=${r.mint}`} download={`launchlab-${r.mint}.json`} className="underline hover:text-zinc-300">
            Download report JSON
          </a>
        </p>
      </footer>
    </article>
  );
}

function Badge({ children, tone = "stone" }: { children: React.ReactNode; tone?: "stone" | "emerald" }) {
  const cls = tone === "emerald" ? "bg-emerald-400/10 text-emerald-300 ring-emerald-400/20" : "bg-white/[0.06] text-zinc-300 ring-white/10";
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${cls}`}>{children}</span>;
}

function Fact({ k, v, mono, href }: { k: string; v: string; mono?: boolean; href?: string }) {
  return (
    <div className="bg-zinc-950 px-4 py-3">
      <dt className="text-xs text-zinc-500">{k}</dt>
      <dd className={`mt-0.5 font-medium text-white tabular-nums ${mono ? "font-mono text-[13px]" : ""}`}>
        {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="underline decoration-white/20 underline-offset-2 hover:decoration-white/60">{v}</a> : v}
      </dd>
    </div>
  );
}

// Where the token sits among graduates of the same age: a neutral track,
// since a high percentile is not "good" for every figure
function PercentileBar({ p, s }: { p: number | null | undefined; s: Standing | null }) {
  if (p === null || p === undefined || s === null) return <span className="text-zinc-600">—</span>;
  const label = <span className="w-44 shrink-0 text-xs leading-snug text-zinc-300 sm:w-52 sm:text-[13px]">{s.text}</span>;
  if (!s.ranked) return <div className="flex items-center gap-4"><div className="flex-1" />{label}</div>;
  const x = Math.max(0, Math.min(100, p * 100));
  return (
    <div className="flex items-center gap-4">
      <div className="relative h-1.5 min-w-0 flex-1 rounded-full bg-white/[0.06]" role="img" aria-label={s.text}>
        <div className="absolute inset-y-0 left-1/2 w-px bg-white/25" />
        <div className="absolute inset-y-0 left-0 rounded-full bg-emerald-400/25" style={{ width: `${x}%` }} />
        <div className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-zinc-950 bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.8)]" style={{ left: `${x}%` }} />
      </div>
      {label}
    </div>
  );
}

function Compared({ r }: { r: any }) {
  const insufficient = r.bucket === "insufficient";
  const tooNew = r.bucket === "too_new";
  const b = r.base_rate;
  return (
    <div className="space-y-8">
      <p className="max-w-3xl text-lg leading-relaxed font-medium text-white">{verdict(r)}</p>
      <p className="max-w-3xl text-[15px] leading-relaxed text-zinc-400">
        {tooNew
          ? "Less than a day since graduating: figures so far, too new to compare."
          : insufficient
            ? `Not enough graduates ${r.compared_age} days after graduating to compare it with (fewer than 30, even at ±3 days).`
            : <>Compared on <b className="font-medium text-white">day {r.compared_age}</b>, its last complete day, with{" "}
              <b className="font-medium text-white">{int(r.bucket.n)} sampled {venue(r)} graduates</b>{" "}
              {r.bucket.ages[1] !== r.bucket.ages[0] ? `${r.bucket.ages[0]}–${r.bucket.ages[1]} days after graduating` : `${r.bucket.ages[0]} ${r.bucket.ages[0] === 1 ? "day" : "days"} after graduating`}.
              &ldquo;Tokens its age&rdquo; below means these graduates.</>}
      </p>

      <section>
        <div className="overflow-hidden rounded-xl border border-white/10">
          <div className="hidden grid-cols-[minmax(0,1fr)_6.5rem_minmax(0,1.6fr)] gap-6 border-b border-white/[0.08] bg-white/[0.02] px-4 py-3 text-[11px] font-medium tracking-[0.1em] text-zinc-500 uppercase sm:grid">
            <span>Figure</span><span className="text-right">Value</span><span>Against tokens its age</span>
          </div>
          <ul className="divide-y divide-white/[0.05]">
            {FIGURES.map((k) => (
              <li key={k} className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2.5 px-4 py-3.5 text-sm sm:grid-cols-[minmax(0,1fr)_6.5rem_minmax(0,1.6fr)]">
                <span className="text-zinc-300">{figureLabel(k, r.compared_age)}</span>
                <span className="text-right font-semibold text-white tabular-nums">{figureValue(k, r.figures?.[k], usd)}</span>
                <div className="col-span-2 sm:col-span-1">
                  <PercentileBar p={r.percentiles?.[k]} s={percentileText(k, r.percentiles?.[k], r.figures?.[k])} />
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-2 text-xs text-zinc-500">The marker shows where this token sits; the centre line is the middle token. Prices are compared with the launch price, the close of the first traded hour after graduating. Tokens with equal values count half.</p>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {b && (
          <div className="rounded-lg border border-white/10 p-4 text-sm leading-relaxed text-zinc-300">
            <p className="eyebrow mb-1.5">How often tokens like it went quiet</p>
            {b.inactive_by_d15
              ? <>Of {int(b.inactive_by_d15.n)} tokens its age with similar trading, <b className="font-semibold text-white">{pct(b.inactive_by_d15.share)}</b> traded less than $500 on day 15 after graduating.</>
              : "Not enough tokens its age with similar trading to say how many went quiet by day 15."}
            {b.inactive_by_d30 && <> <b className="font-semibold text-white">{pct(b.inactive_by_d30.share)}</b> of {int(b.inactive_by_d30.n)} did on day 30.</>}
          </div>
        )}
        <Pull p={r.pull} meteora={r.venue === "meteora-damm-v2"} />
      </div>
    </div>
  );
}

function Pull({ p, meteora }: { p: any; meteora: boolean }) {
  if (!p?.tracked) {
    return (
      <div className="rounded-lg border border-white/10 p-4 text-sm text-zinc-500">
        <p className="eyebrow mb-1.5">Liquidity</p>
        Liquidity events are not available for this pool.
      </div>
    );
  }
  const capped = p.removals_total > p.removals_priced;
  const pulled = !!p.pull_50;
  // On Meteora the owner may withdraw unlocked liquidity after migration by
  // design, so it is not shown as an alarm (peer review item 3)
  const tone = !pulled ? "green" : meteora ? "neutral" : "red";
  const box = { green: "border-emerald-400/20 bg-emerald-400/10 text-emerald-200", red: "border-red-500/25 bg-red-500/10 text-red-200", neutral: "border-white/10 bg-white/[0.03] text-zinc-300" }[tone];
  const head = { green: "text-emerald-400", red: "text-red-300", neutral: "text-zinc-400" }[tone];
  const dot = { green: "bg-emerald-400", red: "bg-red-400", neutral: "bg-zinc-400" }[tone];
  return (
    <div className={`rounded-lg border p-4 text-sm leading-relaxed ${box}`}>
      <p className={`mb-1.5 flex items-center gap-2 text-xs font-semibold tracking-[0.08em] uppercase ${head}`}>
        <span className={`h-2 w-2 rounded-full ${dot}`} />
        {!pulled ? "No pull" : meteora ? "Liquidity withdrawn after migration" : "Pulled"}
      </p>
      {pulled ? (
        <p>
          One transaction removed <b className="font-semibold">{pct(p.max_pull_share)}</b> of the
          pool&rsquo;s SOL{p.first_pull_min !== null && `, ${Math.round(p.first_pull_min)} minutes after graduating`}.
          {p.first_pull_wallet && <> By <span className="font-mono">{short(p.first_pull_wallet)}</span></>}
          {p.first_pull_wallet_label && <> ({walletLabel(p.first_pull_wallet_label.label)}: {walletRule(p.first_pull_wallet_label.label, p.first_pull_wallet_label.rule)})</>}.
          {meteora && <> Meteora&rsquo;s migration locks only part of the liquidity; the pool&rsquo;s owner may withdraw the rest.</>}
        </p>
      ) : (
        <p>
          No single transaction removed half or more of the pool&rsquo;s SOL
          {p.removals_any ? ` (${p.removals_any} smaller removal${p.removals_any > 1 ? "s" : ""}).` : "."}
        </p>
      )}
      {capped && <p className="mt-1.5 text-xs opacity-70">{p.removals_priced} of {p.removals_total} removals priced (the largest by USD).</p>}
    </div>
  );
}

function InfoIcon() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" className="mt-0.5 h-5 w-5 shrink-0 text-zinc-600">
      <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10 9v5M10 6.5v.01" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

const venue = (r: { venue?: string | null }) => (r.venue ? VENUE_NAMES[r.venue as Venue] : "");
