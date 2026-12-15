"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useState } from "react";

// One box for a token mint or a wallet address; the chain decides which
export function SearchBox({ autoFocus = false }: { autoFocus?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const [message, setMessage] = useState("");

  // Next keeps this page alive while hidden (cacheComponents), so going back
  // would show the button still "Checking". Reset on hide; keep the address.
  useLayoutEffect(() => () => {
    setState("idle");
    setMessage("");
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = value.trim();
    if (!q) {
      setState("error");
      setMessage("Paste a token mint or wallet address first.");
      return;
    }
    setState("busy");
    setMessage("");
    const r = await fetch(`/api/resolve?q=${encodeURIComponent(q)}`).catch(() => null);
    const body = await r?.json().catch(() => null);
    if (!r || !body) {
      setState("error");
      setMessage("Could not reach the server. Try again.");
    } else if (body.kind === "mint") {
      router.push(`/token/${q}`);
    } else if (body.kind === "wallet") {
      router.push(`/wallet/${q}`);
    } else if (body.kind === "invalid") {
      setState("error");
      setMessage("That is not a Solana address.");
    } else {
      setState("error");
      setMessage(body.error ?? "Busy, try again.");
    }
  }

  return (
    <form onSubmit={submit} className="w-full">
      <label htmlFor="q" className="mb-2 block text-sm font-medium text-zinc-300">Token mint or wallet address</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-600">
            <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <path d="m13.2 13.2 3.3 3.3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <input
            id="q"
            autoFocus={autoFocus}
            value={value}
            onChange={(e) => { setValue(e.target.value); if (state === "error") { setState("idle"); setMessage(""); } }}
            placeholder="Paste a Solana address"
            spellCheck={false}
            autoComplete="off"
            aria-invalid={state === "error"}
            aria-describedby={message ? "q-error" : undefined}
            className={`h-11 w-full rounded-lg border bg-zinc-950 pr-3 pl-9 font-mono text-sm text-white shadow-sm transition outline-none placeholder:font-sans placeholder:text-zinc-600 focus:ring-4 ${
              state === "error"
                ? "border-red-500/40 focus:border-red-400 focus:ring-red-500/15"
                : "border-white/15 focus:border-emerald-400 focus:ring-emerald-400/10"
            }`}
          />
        </div>
        <button type="submit" disabled={state === "busy"} className="btn btn-primary h-11 px-5">
          {state === "busy" ? (
            <>
              <span aria-hidden className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-zinc-950/30 border-t-zinc-950" />
              Checking
            </>
          ) : (
            "Look up"
          )}
        </button>
      </div>
      {message && <p id="q-error" role="alert" className="mt-2 text-sm text-red-400">{message}</p>}
    </form>
  );
}
