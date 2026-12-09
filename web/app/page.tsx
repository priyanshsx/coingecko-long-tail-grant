import Link from "next/link";
import { ConnectWallet } from "@/components/ConnectWallet";
import { SearchBox } from "@/components/SearchBox";
import { STUDY } from "@/lib/study";
import { VENUE_NAMES, type Venue } from "@/lib/constants";
import { int, pct } from "@/lib/format";

export default function Home() {
  const venues = Object.entries(STUDY.venues) as [Venue, any][];
  const grads = STUDY.graduations as Record<string, any>;
  return (
    <div className="space-y-12">
      <section className="max-w-3xl space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          What really happens to Solana tokens after they graduate from a launchpad.
        </h1>
        <p className="text-lg text-stone-600">
          Launch Lab follows every token that graduated from pump.fun or Meteora&rsquo;s launchpad,
          read onchain, and shows where any new token stands against every graduate at the same age.
        </p>
      </section>

      <section className="max-w-2xl rounded-lg border border-stone-200 bg-white p-5">
        <SearchBox autoFocus />
        <div className="mt-3"><ConnectWallet /></div>
        <p className="mt-3 text-xs text-stone-500">
          A token mint gets a card comparing it with graduates at the same age. A wallet gets a card
          for each of its largest holdings. Reading a wallet never asks for a signature.
        </p>
      </section>

      <section>
        <h2 className="mb-4 text-sm font-medium uppercase tracking-wide text-stone-500">From the study</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {venues.map(([v, s]) => (
            <div key={v} className="rounded-lg border border-stone-200 bg-white p-5">
              <p className="text-sm text-stone-500">{VENUE_NAMES[v]}: active on day 7</p>
              <p className="mt-1 text-3xl font-semibold">{pct(s.share_active_d7)}</p>
              <p className="mt-1 text-xs text-stone-500">of {int(s.eligible_d7)} sampled graduates old enough</p>
            </div>
          ))}
          <div className="rounded-lg border border-stone-200 bg-white p-5">
            <p className="text-sm text-stone-500">Graduations counted onchain</p>
            <p className="mt-1 text-3xl font-semibold">
              {int(Object.values(grads).reduce((a, g) => a + (g.graduations ?? 0), 0))}
            </p>
            <p className="mt-1 text-xs text-stone-500">
              launch days {STUDY.launch_days[0]} to {STUDY.launch_days[1]}
            </p>
          </div>
        </div>
        <p className="mt-4 text-sm">
          <Link href="/study" className="text-emerald-800 underline">Read the study and its method →</Link>
        </p>
      </section>
    </div>
  );
}
