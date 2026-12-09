// Address maths (spec 02, spec 03). Pure: no network.
import { PublicKey } from "@solana/web3.js";
import {
  WSOL, PUMP_PROGRAM, PUMPSWAP_PROGRAM, DAMM_V2_PROGRAM, TOKEN_PROGRAM, ATA_PROGRAM,
  DBC_CONFIGS, type Venue,
} from "./constants";

const pk = (s: string) => new PublicKey(s);

// A base58 string that decodes to 32 bytes
export function isAddress(s: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return false;
  try {
    return new PublicKey(s).toBytes().length === 32 && new PublicKey(s).toBase58() === s;
  } catch {
    return false;
  }
}

// pump.fun -> PumpSwap: the pool a SOL-quoted migration creates for `mint`
export function pumpswapExpectedPool(mint: string): string {
  const m = pk(mint);
  const [authority] = PublicKey.findProgramAddressSync(
    [Buffer.from("pool-authority"), m.toBuffer()], pk(PUMP_PROGRAM));
  const index = Buffer.alloc(2); // u16 little-endian 0
  const [pool] = PublicKey.findProgramAddressSync(
    [Buffer.from("pool"), index, authority.toBuffer(), m.toBuffer(), pk(WSOL).toBuffer()],
    pk(PUMPSWAP_PROGRAM));
  return pool.toBase58();
}

// Meteora DBC -> DAMM v2: larger mint (by bytes) first in the seeds
export function dammV2Pool(config: string, mintA: string, mintB: string): string {
  const a = pk(mintA).toBuffer();
  const b = pk(mintB).toBuffer();
  const [first, second] = Buffer.compare(a, b) > 0 ? [a, b] : [b, a];
  const [pool] = PublicKey.findProgramAddressSync(
    [Buffer.from("pool"), pk(config).toBuffer(), first, second], pk(DAMM_V2_PROGRAM));
  return pool.toBase58();
}

export function dammV2CandidatePools(mint: string): { config: string; pool: string }[] {
  return DBC_CONFIGS.map((config) => ({ config, pool: dammV2Pool(config, mint, WSOL) }));
}

// The pool's SOL vault (confirmed on real removals, tests/fixtures/removal_vaults.json)
export function solVault(venue: Venue, pool: string): string {
  if (venue === "pumpswap") {
    const [ata] = PublicKey.findProgramAddressSync(
      [pk(pool).toBuffer(), pk(TOKEN_PROGRAM).toBuffer(), pk(WSOL).toBuffer()], pk(ATA_PROGRAM));
    return ata.toBase58();
  }
  const [vault] = PublicKey.findProgramAddressSync(
    [Buffer.from("token_vault"), pk(WSOL).toBuffer(), pk(pool).toBuffer()], pk(DAMM_V2_PROGRAM));
  return vault.toBase58();
}
