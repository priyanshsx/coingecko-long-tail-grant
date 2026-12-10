import "server-only";
import { env, UpstreamBusy, UpstreamConfig, UpstreamError } from "./upstream";

// The only module that calls Helius from the web app (ADR 0009).
// A rate-limited call is retried twice (0.5 s, then 1.5 s) before the
// lookup gives up with 503.
async function rpc(method: string, params: unknown[]): Promise<any> {
  for (const wait of [500, 1500]) {
    try {
      return await rpcOnce(method, params);
    } catch (e) {
      if (!(e instanceof UpstreamBusy)) throw e;
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  return rpcOnce(method, params);
}

async function rpcOnce(method: string, params: unknown[]): Promise<any> {
  const r = await fetch(`https://mainnet.helius-rpc.com/?api-key=${env("HELIUS_API_KEY")}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (r.status === 429) throw new UpstreamBusy("Helius rate limit");
  if (r.status === 401 || r.status === 403) throw new UpstreamConfig(`HELIUS_API_KEY was rejected by Helius (${r.status})`);
  if (!r.ok) throw new UpstreamError(`Helius ${r.status}`);
  const body = await r.json();
  if (body.error) {
    if (body.error.code === 429 || /rate/i.test(body.error.message ?? "")) throw new UpstreamBusy("Helius rate limit");
    throw new UpstreamError(`Helius ${body.error.code}: ${body.error.message}`);
  }
  return body.result;
}

export const transaction = (signature: string) =>
  rpc("getTransaction", [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "finalized" }]);

export const accountInfo = (address: string) =>
  rpc("getAccountInfo", [address, { encoding: "jsonParsed" }]).then((r) => r?.value ?? null);

export const multipleAccounts = (addresses: string[]) =>
  rpc("getMultipleAccounts", [addresses, { encoding: "base64", dataSlice: { offset: 0, length: 0 } }])
    .then((r) => (r?.value ?? []) as (null | { owner: string })[]);

export const latestBlockhash = () => rpc("getLatestBlockhash", [{ commitment: "finalized" }]).then((r) => r.value);

export async function tokenAccounts(owner: string, programId: string): Promise<any[]> {
  const r = await rpc("getTokenAccountsByOwner", [owner, { programId }, { encoding: "jsonParsed" }]);
  return r?.value ?? [];
}
