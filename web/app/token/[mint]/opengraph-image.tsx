import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { lookup } from "@/lib/server/lookup";
import { usd } from "@/lib/format";

// Share preview (spec 06): the fallback when a Blink does not unfold
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Launch Lab token card";

export default async function Image({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  await connection();
  let r: any = null;
  try {
    r = (await lookup(mint)).body;
  } catch {
    r = null;
  }
  const compared = r?.status === "compared";
  const lines: [string, string][] = compared
    ? [
      ["Age", `${r.age_days.toFixed(1)} days`],
      ["24h volume", `${usd(r.figures?.volume_24h)}${r.percentiles ? ` · ${Math.round(r.percentiles.volume_24h * 100)}th pct` : ""}`],
      ["Pull ≥ 50%", r.pull?.pull_50 ? "yes" : "no"],
    ]
    : [["Status", r ? `not covered (${String(r.reason).replaceAll("_", " ")})` : "open the card"]];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 64, background: "radial-gradient(900px 420px at 50% -120px, rgba(16,185,129,0.28), #050607 70%)", color: "#fafafa", fontSize: 36 }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 28, color: "#34d399" }}>Launch Lab</div>
          <div style={{ fontSize: 60, fontWeight: 600, marginTop: 12 }}>{r?.basic?.name ?? `${mint.slice(0, 6)}…${mint.slice(-6)}`}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          {lines.map(([k, v]) => (
            <div key={k} style={{ display: "flex", marginTop: 12 }}>
              <div style={{ width: 300, color: "#a1a1aa" }}>{k}</div>
              <div>{v}</div>
            </div>
          ))}
        </div>
        <div style={{ fontSize: 22, color: "#71717a" }}>Past data only, not financial advice · Data provided by CoinGecko</div>
      </div>
    ),
    size,
  );
}
