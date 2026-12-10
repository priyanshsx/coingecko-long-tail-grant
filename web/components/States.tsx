import Link from "next/link";
import type { ReactNode } from "react";

// Loading, error and breadcrumb pieces shared by the token and wallet pages

export function BackLink() {
  return (
    <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-zinc-500 transition-colors hover:text-white">
      <span aria-hidden>←</span> New lookup
    </Link>
  );
}

export function Notice({ tone = "amber", title, children }: { tone?: "amber" | "red"; title: string; children?: ReactNode }) {
  const cls = tone === "red" ? "border-red-500/25 bg-red-500/10 text-red-200" : "border-amber-400/25 bg-amber-400/10 text-amber-200";
  return (
    <div role="alert" className={`rounded-xl border p-5 ${cls}`}>
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 text-sm opacity-80">{children}</div>}
      <Link href="/" className="mt-3 inline-block text-sm font-medium underline underline-offset-2">Try another address</Link>
    </div>
  );
}

function Bone({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-md bg-white/[0.08] ${className}`} />;
}

export function Measuring({ label, cards = 1 }: { label: string; cards?: number }) {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-4">
      <p className="flex items-center gap-2 text-sm text-zinc-500">
        <span aria-hidden className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/15 border-t-emerald-400" />
        {label}
      </p>
      <div className={cards > 1 ? "grid gap-4 sm:grid-cols-2" : ""}>
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className="card space-y-5 p-6 sm:p-8">
            <div className="flex items-center gap-4">
              <Bone className="h-12 w-12 rounded-xl" />
              <div className="flex-1 space-y-2"><Bone className="h-6 w-1/3" /><Bone className="h-3 w-2/3" /></div>
            </div>
            <Bone className="h-4 w-3/4" />
            <div className="space-y-3">{[0, 1, 2, 3].map((j) => <Bone key={j} className="h-8 w-full" />)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
