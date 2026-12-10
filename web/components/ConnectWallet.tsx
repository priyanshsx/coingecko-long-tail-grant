"use client";

import { getWallets } from "@wallet-standard/app";
import { StandardConnect, type StandardConnectFeature } from "@wallet-standard/features";
import type { Wallet } from "@wallet-standard/base";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

// Wallet Standard (spec 07): Phantom, Solflare, Backpack and others register
// themselves. Connecting only reads the address and opens the wallet page;
// it never asks for a signature.
const isSolana = (w: Wallet) => w.chains.some((c) => c.startsWith("solana:")) && StandardConnect in w.features;

export function ConnectWallet() {
  const router = useRouter();
  const [wallets, setWallets] = useState<readonly Wallet[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const registry = getWallets();
    const update = () => setWallets(registry.get().filter(isSolana));
    update();
    const off = [registry.on("register", update), registry.on("unregister", update)];
    return () => off.forEach((f) => f());
  }, []);

  async function connect(w: Wallet) {
    setMessage("");
    try {
      const { accounts } = await (w.features as StandardConnectFeature)[StandardConnect].connect();
      const account = accounts.find((a) => a.chains.some((c) => c.startsWith("solana:"))) ?? accounts[0];
      if (!account) return setMessage("The wallet shared no account.");
      router.push(`/wallet/${account.address}`);
    } catch {
      setMessage("Connection was cancelled.");
    }
  }

  if (wallets.length === 0) {
    return <p className="text-xs text-stone-500">No Solana wallet detected in this browser. Paste an address instead.</p>;
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-stone-500">Or connect:</span>
      {wallets.map((w) => (
        <button key={w.name} onClick={() => connect(w)}
          className="flex items-center gap-2 rounded-md border border-stone-300 bg-white px-3 py-1.5 hover:border-emerald-700">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={w.icon} alt="" width={16} height={16} />
          {w.name}
        </button>
      ))}
      {message && <span className="text-red-700">{message}</span>}
    </div>
  );
}
