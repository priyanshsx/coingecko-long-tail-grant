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
      <label htmlFor="q" className="mb-2 block text-sm text-stone-600">Token mint or wallet address</label>
      <div className="flex gap-2">
        <input
          id="q"
          autoFocus={autoFocus}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Paste an address"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-md border border-stone-300 bg-white px-3 py-2 font-mono text-sm outline-none focus:border-emerald-700"
        />
        <button
          type="submit"
          disabled={state === "busy"}
          className="rounded-md bg-emerald-800 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-900 disabled:opacity-60"
        >
          {state === "busy" ? "Checking…" : "Look up"}
        </button>
      </div>
      {message && <p className="mt-2 text-sm text-red-700">{message}</p>}
    </form>
  );
}
