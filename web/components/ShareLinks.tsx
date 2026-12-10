"use client";

import { useState, useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

// Spec 06 "Share" and spec 08 Blink. The page link unfolds with the generated
// preview image anywhere; dial.to runs the Blink in any browser, whether or not
// X unfolds it. The origin is read in the browser so previews and deploys
// each link to themselves.
export function ShareLinks({ mint }: { mint: string }) {
  // The origin is known only in the browser; the server renders nothing here
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => null);
  const [copied, setCopied] = useState(false);
  if (!origin) return null;

  const page = `${origin}/token/${mint}`;
  const blink = `https://dial.to/?action=${encodeURIComponent(`solana-action:${origin}/api/actions/token/${mint}`)}`;

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(page);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
        className="rounded-md border border-stone-300 px-3 py-1.5 hover:bg-stone-50"
      >
        {copied ? "Link copied" : "Share"}
      </button>
      <a
        href={blink}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-md bg-emerald-800 px-3 py-1.5 text-white hover:bg-emerald-900"
      >
        Stamp this report onchain
      </a>
      <span className="text-xs text-stone-500">Opens the Blink; you sign a Memo with the report&apos;s hash.</span>
    </div>
  );
}
