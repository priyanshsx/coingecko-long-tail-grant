"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

// One box for a token mint or a wallet address; the chain decides which
export function SearchBox({ autoFocus = false }: { autoFocus?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const [message, setMessage] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = value.trim();
    if (!q) return;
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
      <label htmlFor="q" className="mb-2 block text-sm font-medium text-stone-700">Token mint or wallet address</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400">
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
            className={`h-11 w-full rounded-lg border bg-white pr-3 pl-9 font-mono text-sm text-stone-900 shadow-sm transition outline-none placeholder:font-sans placeholder:text-stone-400 focus:ring-4 ${
              state === "error"
                ? "border-red-300 focus:border-red-500 focus:ring-red-100"
                : "border-stone-300 focus:border-emerald-700 focus:ring-emerald-700/10"
            }`}
          />
        </div>
        <button type="submit" disabled={state === "busy" || !value.trim()} className="btn btn-primary h-11 px-5">
          {state === "busy" ? (
            <>
              <span aria-hidden className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Checking
            </>
          ) : (
            "Look up"
          )}
        </button>
      </div>
      {message && <p id="q-error" role="alert" className="mt-2 text-sm text-red-700">{message}</p>}
    </form>
  );
}
