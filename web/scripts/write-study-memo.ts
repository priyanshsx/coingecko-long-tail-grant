// Writes the study hash onchain after the freeze (spec 08, ADR 0006):
//   launchlab:v1:study:<sha256 of data/processed/manifest.json>
//
// Dry run (default) prints the memo and changes nothing:
//   node scripts/write-study-memo.ts
// Send, from the team wallet. The key file stays outside git and Vercel:
//   HELIUS_API_KEY=... node scripts/write-study-memo.ts --send --keypair ~/launchlab-team.json
// On success the signature is written to web/data/study.json (memo_signature).

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Connection, Keypair, sendAndConfirmTransaction, Transaction, TransactionInstruction, PublicKey } from "@solana/web3.js";

const ROOT = join(import.meta.dirname, "..", "..");
const MEMO_PROGRAM = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

const args = process.argv.slice(2);
const send = args.includes("--send");
const keyPath = args[args.indexOf("--keypair") + 1];

const manifest = readFileSync(join(ROOT, "data", "processed", "manifest.json"));
const sha = createHash("sha256").update(manifest).digest("hex");
const memo = `launchlab:v1:study:${sha}`;
console.log(memo);

const studyFile = join(ROOT, "web", "data", "study.json");
const study = JSON.parse(readFileSync(studyFile, "utf8"));
if (study.study_hash !== sha) {
  console.error(`study.json has study_hash ${study.study_hash}; run launchlab/export_web.py first.`);
  process.exit(1);
}
if (!send) {
  console.log("Dry run. Add --send --keypair <file> to write it onchain.");
  process.exit(0);
}
if (!args.includes("--keypair") || !keyPath) {
  console.error("--keypair <file> is required with --send");
  process.exit(1);
}
const key = process.env.HELIUS_API_KEY;
if (!key) {
  console.error("HELIUS_API_KEY is not set");
  process.exit(1);
}

const signer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(keyPath, "utf8"))));
const connection = new Connection(`https://mainnet.helius-rpc.com/?api-key=${key}`, "confirmed");
const tx = new Transaction().add(new TransactionInstruction({
  programId: MEMO_PROGRAM,
  keys: [{ pubkey: signer.publicKey, isSigner: true, isWritable: false }],
  data: Buffer.from(memo, "utf8"),
}));
const signature = await sendAndConfirmTransaction(connection, tx, [signer]);
study.memo_signature = signature;
study.memo_wallet = signer.publicKey.toBase58();
writeFileSync(studyFile, JSON.stringify(study, null, 1) + "\n");
console.log(`Sent from ${signer.publicKey.toBase58()}: https://solscan.io/tx/${signature}`);
