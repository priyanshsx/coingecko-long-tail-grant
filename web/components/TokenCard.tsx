import { VENUE_NAMES, type Venue } from "@/lib/constants";
import { int, ordinal, pct, short, signedPct, usd } from "@/lib/format";
import { ShareLinks } from "./ShareLinks";

const REASONS: Record<string, string> = {
  invalid_input: "That is not a valid Solana address.",
  not_a_graduate:
    "No SOL-quoted graduate pool exists for this token on PumpSwap or Meteora DAMM v2, so there is nothing to compare it with.",
  past_day_30: "This token graduated more than 30 days ago. The study stops at day 30.",
  failed_inspection: "Its price data failed inspection, so its figures would not be reliable.",
  no_coingecko_data: "CoinGecko has no usable data for this pool yet.",
};

const FIG_LABELS: [string, string, (x: number | null) => string][] = [
  ["volume_24h", "24h volume", usd],
  ["active_days", "Active days", int],
  ["return", "Return since launch", signedPct],
  ["max_loss", "Max loss", signedPct],
  ["holders", "Holders", int],
];

export function TokenCard({ r }: { r: any }) {
  const venue = r.venue ? VENUE_NAMES[r.venue as Venue] : null;
  const name: string = r.basic?.name ?? short(r.mint);
  const covered = r.status !== "not_covered";
  return (
    <article className="card overflow-hidden">
      {/* Identity */}
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 p-6 sm:p-8">
        <div className="flex min-w-0 items-start gap-4">
          <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-lg font-semibold text-emerald-800 ring-1 ring-emerald-100 ring-inset">
            {name.replace(/[^A-Za-z0-9]/g, "").slice(0, 1).toUpperCase() || "?"}
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">{name}</h1>
            <p className="mt-1 font-mono text-xs break-all text-stone-500">{r.mint}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {venue && <Badge>{venue} graduate</Badge>}
          {r.age_days !== null && r.age_days !== undefined && <Badge>Age {r.age_days.toFixed(1)} days</Badge>}
          <Badge tone={covered ? "emerald" : "stone"}>{covered ? "Compared" : "Not covered"}</Badge>
        </div>
      </header>

      <div className="space-y-8 p-6 sm:p-8">
        {covered ? (
          <Compared r={r} />
        ) : (
          <div className="flex gap-3 rounded-lg border border-stone-200 bg-stone-50 p-4 text-stone-700">
            <InfoIcon />
            <p><span className="font-medium text-stone-900">Not covered.</span> {REASONS[r.reason] ?? r.reason}</p>
          </div>
        )}

        {r.basic && (
          <section>
            <h2 className="eyebrow mb-3">Basic facts</h2>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-stone-200 bg-stone-200 text-sm sm:grid-cols-4">
              <Fact k="Price" v={usd(r.basic.price_usd)} />
              <Fact k="Liquidity" v={usd(r.basic.liquidity_usd)} />
              <Fact k="Graduated" v={r.basic.pool_created_at?.replace("T", " ").replace(/(:\d\d)?(\.\d+)?Z$/, " UTC") ?? "—"} />
              <Fact k="Pool" v={r.pool ? short(r.pool) : "—"} mono href={r.pool ? `https://solscan.io/account/${r.pool}` : undefined} />
            </dl>
          </section>
        )}

        {r.mint && covered && <ShareLinks mint={r.mint} />}
      </div>

      <footer className="space-y-1.5 border-t border-stone-100 bg-stone-50/70 px-6 py-4 text-xs text-stone-500 sm:px-8">
        <p>Past data only, not financial advice. Measured {r.measured_at}.</p>
        <p className="break-all">Study hash <span className="font-mono">{r.study_hash ?? "—"}</span></p>
        <p className="flex flex-wrap gap-x-3 gap-y-1">
          <a href="https://www.coingecko.com/en/api" className="underline hover:text-stone-700">Data provided by CoinGecko</a>
          <a href={`/api/lookup?mint=${r.mint}`} download={`launchlab-${r.mint}.json`} className="underline hover:text-stone-700">
            Download report JSON
          </a>
        </p>
      </footer>
    </article>
  );
}

function Badge({ children, tone = "stone" }: { children: React.ReactNode; tone?: "stone" | "emerald" }) {
  const cls = tone === "emerald" ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : "bg-stone-100 text-stone-700 ring-stone-200";
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${cls}`}>{children}</span>;
}

function Fact({ k, v, mono, href }: { k: string; v: string; mono?: boolean; href?: string }) {
  return (
    <div className="bg-white px-4 py-3">
      <dt className="text-xs text-stone-500">{k}</dt>
      <dd className={`mt-0.5 font-medium text-stone-900 tabular-nums ${mono ? "font-mono text-[13px]" : ""}`}>
        {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="underline decoration-stone-300 underline-offset-2 hover:decoration-stone-700">{v}</a> : v}
      </dd>
    </div>
  );
}

// Where the token sits among graduates of the same age: a neutral track,
// since a high percentile is not "good" for every figure
function PercentileBar({ p }: { p: number | null | undefined }) {
  if (p === null || p === undefined) return <span className="text-stone-400">—</span>;
  const x = Math.max(0, Math.min(100, p * 100));
  return (
    <div className="flex items-center gap-3">
      <div className="relative h-1.5 w-full min-w-24 rounded-full bg-stone-100" role="img" aria-label={ordinal(p)}>
        <div className="absolute inset-y-0 left-1/2 w-px bg-stone-300" />
        <div className="absolute inset-y-0 left-0 rounded-full bg-emerald-700/25" style={{ width: `${x}%` }} />
        <div className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-emerald-800 shadow" style={{ left: `${x}%` }} />
      </div>
      <span className="w-28 shrink-0 text-right text-stone-700 tabular-nums">{ordinal(p)}</span>
    </div>
  );
}

function Compared({ r }: { r: any }) {
  const insufficient = r.bucket === "insufficient";
  const tooNew = r.bucket === "too_new";
  const b = r.base_rate;
  return (
    <div className="space-y-8">
      <p className="max-w-3xl text-[15px] leading-relaxed text-stone-600">
        {tooNew
          ? "Less than a day old: figures so far, too new to compare."
          : insufficient
            ? `Not enough graduates at age ${r.compared_age} yet to compare (fewer than 30, even at ±3 days).`
            : <>Compared on <b className="font-medium text-stone-900">day {r.compared_age}</b>, its last complete day, with{" "}
              <b className="font-medium text-stone-900">{int(r.bucket.n)} sampled graduates</b>{" "}
              {r.bucket.ages[1] !== r.bucket.ages[0] ? `aged ${r.bucket.ages[0]}–${r.bucket.ages[1]} days` : `aged ${r.bucket.ages[0]} ${r.bucket.ages[0] === 1 ? "day" : "days"}`}.</>}
      </p>

      <section>
        <div className="overflow-hidden rounded-lg border border-stone-200">
          <table className="data-table">
            <thead>
              <tr>
                <th>Figure</th>
                <th className="text-right">Value</th>
                <th className="w-1/2 text-right sm:text-left">Among graduates at the same age</th>
              </tr>
            </thead>
            <tbody>
              {FIG_LABELS.map(([k, label, fmt]) => (
                <tr key={k}>
                  <td className="text-stone-700">{label}</td>
                  <td className="text-right font-semibold text-stone-900 tabular-nums">{fmt(r.figures?.[k] ?? null)}</td>
                  <td><PercentileBar p={r.percentiles?.[k]} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-stone-500">The marker shows where this token sits; the centre line is the median graduate.</p>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {b && (
          <div className="rounded-lg border border-stone-200 p-4 text-sm leading-relaxed text-stone-700">
            <p className="eyebrow mb-1.5">Base rate</p>
            {b.inactive_by_d15
              ? <>Of {int(b.inactive_by_d15.n)} graduates at this age with similar volume, <b className="font-semibold text-stone-900">{pct(b.inactive_by_d15.share)}</b> were inactive on day 15.</>
              : "Not enough graduates with similar volume to give a day-15 base rate."}
            {b.inactive_by_d30 && <> <b className="font-semibold text-stone-900">{pct(b.inactive_by_d30.share)}</b> of {int(b.inactive_by_d30.n)} were inactive on day 30.</>}
          </div>
        )}
        <Pull p={r.pull} />
      </div>
    </div>
  );
}

function Pull({ p }: { p: any }) {
  if (!p?.tracked) {
    return (
      <div className="rounded-lg border border-stone-200 p-4 text-sm text-stone-500">
        <p className="eyebrow mb-1.5">Liquidity</p>
        Liquidity events are not available for this pool.
      </div>
    );
  }
  const capped = p.removals_total > p.removals_priced;
  const pulled = !!p.pull_50;
  return (
    <div className={`rounded-lg border p-4 text-sm leading-relaxed ${pulled ? "border-red-200 bg-red-50/70 text-red-950" : "border-emerald-200 bg-emerald-50/60 text-emerald-950"}`}>
      <p className={`mb-1.5 flex items-center gap-2 text-xs font-semibold tracking-[0.08em] uppercase ${pulled ? "text-red-800" : "text-emerald-800"}`}>
        <span className={`h-2 w-2 rounded-full ${pulled ? "bg-red-600" : "bg-emerald-600"}`} />
        {pulled ? "Pulled" : "No pull"}
      </p>
      {pulled ? (
        <p>
          One transaction removed <b className="font-semibold">{pct(p.max_pull_share)}</b> of the
          pool&rsquo;s SOL{p.first_pull_min !== null && `, ${Math.round(p.first_pull_min)} minutes after graduating`}.
          {p.first_pull_wallet && <> By <span className="font-mono">{short(p.first_pull_wallet)}</span></>}
          {p.first_pull_wallet_label && <> ({p.first_pull_wallet_label.label}: {p.first_pull_wallet_label.rule})</>}.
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
    <svg aria-hidden viewBox="0 0 20 20" className="mt-0.5 h-5 w-5 shrink-0 text-stone-400">
      <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10 9v5M10 6.5v.01" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}
