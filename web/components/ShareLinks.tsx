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
    <div className="flex flex-col gap-3 rounded-lg border border-stone-200 bg-stone-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-medium text-stone-900">Share this card</p>
        <p className="mt-0.5 text-xs text-stone-500">The Blink lets anyone sign a Memo with this report&apos;s hash.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(page);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          className="btn btn-secondary"
          aria-live="polite"
        >
          {copied ? "✓ Link copied" : "Copy link"}
        </button>
        <a href={blink} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
          Stamp this report onchain ↗
        </a>
      </div>
    </div>
  );
}
