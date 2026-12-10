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
  return (
    <article className="space-y-6 rounded-lg border border-stone-200 bg-white p-6">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">{r.basic?.name ?? short(r.mint)}</h1>
          <p className="font-mono text-xs text-stone-500 break-all">{r.mint}</p>
        </div>
        {venue && (
          <p className="text-sm text-stone-600">
            {venue} graduate · age {r.age_days?.toFixed(1)} days
          </p>
        )}
      </header>

      {r.status === "not_covered" ? (
        <p className="rounded-md bg-stone-100 p-4 text-stone-700">
          <span className="font-medium">Not covered.</span> {REASONS[r.reason] ?? r.reason}
        </p>
      ) : (
        <Compared r={r} />
      )}

      {r.basic && (
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Fact k="Price" v={usd(r.basic.price_usd)} />
          <Fact k="Liquidity" v={usd(r.basic.liquidity_usd)} />
          <Fact k="Graduated" v={r.basic.pool_created_at?.replace("T", " ").replace("Z", " UTC") ?? "—"} />
          <Fact k="Pool" v={r.pool ? short(r.pool) : "—"} />
        </dl>
      )}

      {r.mint && r.status !== "not_covered" && <ShareLinks mint={r.mint} />}

      <footer className="space-y-1 border-t border-stone-100 pt-4 text-xs text-stone-500">
        <p>Past data only, not financial advice. Measured {r.measured_at}.</p>
        <p className="break-all">Study hash {r.study_hash ?? "—"}</p>
        <p>
          <a href="https://www.coingecko.com/en/api" className="underline">Data provided by CoinGecko</a>
          {" · "}
          <a href={`/api/lookup?mint=${r.mint}`} download={`launchlab-${r.mint}.json`} className="underline">
            Download report JSON
          </a>
        </p>
      </footer>
    </article>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-stone-500">{k}</dt>
      <dd className="font-medium">{v}</dd>
    </div>
  );
}

function Compared({ r }: { r: any }) {
  const insufficient = r.bucket === "insufficient";
  const tooNew = r.bucket === "too_new";
  const b = r.base_rate;
  return (
    <div className="space-y-5">
      <p className="text-sm text-stone-600">
        {tooNew
          ? "Less than a day old: figures so far, too new to compare."
          : insufficient
            ? `Not enough graduates at age ${r.compared_age} yet to compare (fewer than 30, even at ±3 days).`
            : `Compared on day ${r.compared_age}, its last complete day, with ${int(r.bucket.n)} sampled graduates ${r.bucket.ages[1] !== r.bucket.ages[0] ? `aged ${r.bucket.ages[0]}–${r.bucket.ages[1]} days` : `aged ${r.bucket.ages[0]} ${r.bucket.ages[0] === 1 ? "day" : "days"}`}.`}
      </p>
      <table className="w-full text-sm">
        <thead className="text-left text-stone-500">
          <tr><th className="py-1 font-normal">Figure</th><th className="font-normal">Value</th><th className="font-normal">Among graduates</th></tr>
        </thead>
        <tbody>
          {FIG_LABELS.map(([k, label, fmt]) => (
            <tr key={k} className="border-t border-stone-100">
              <td className="py-2">{label}</td>
              <td className="font-medium">{fmt(r.figures?.[k] ?? null)}</td>
              <td className="text-stone-700">{r.percentiles ? ordinal(r.percentiles[k]) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {b && (
        <p className="text-sm text-stone-700">
          {b.inactive_by_d15
            ? `Of ${b.inactive_by_d15.n} graduates at this age with similar volume, ${pct(b.inactive_by_d15.share)} were inactive on day 15.`
            : "Not enough graduates with similar volume to give a day-15 base rate."}
          {b.inactive_by_d30 && ` ${pct(b.inactive_by_d30.share)} of ${b.inactive_by_d30.n} were inactive on day 30.`}
        </p>
      )}
      <Pull p={r.pull} />
    </div>
  );
}

function Pull({ p }: { p: any }) {
  if (!p?.tracked) return <p className="text-sm text-stone-500">Liquidity events are not available for this pool.</p>;
  const capped = p.removals_total > p.removals_priced;
  return (
    <div className="rounded-md bg-stone-100 p-4 text-sm">
      {p.pull_50 ? (
        <p>
          <span className="font-medium">Pulled:</span> one transaction removed {pct(p.max_pull_share)} of the
          pool&rsquo;s SOL{p.first_pull_min !== null && `, ${Math.round(p.first_pull_min)} minutes after graduating`}.
          {p.first_pull_wallet && <> By <span className="font-mono">{short(p.first_pull_wallet)}</span></>}
          {p.first_pull_wallet_label && <> ({p.first_pull_wallet_label.label}: {p.first_pull_wallet_label.rule})</>}.
        </p>
      ) : (
        <p>
          <span className="font-medium">No pull:</span> no single transaction removed half or more of the pool&rsquo;s SOL
          {p.removals_any ? ` (${p.removals_any} smaller removal${p.removals_any > 1 ? "s" : ""}).` : "."}
        </p>
      )}
      {capped && <p className="mt-1 text-xs text-stone-500">{p.removals_priced} of {p.removals_total} removals priced (the largest by USD).</p>}
    </div>
  );
}
