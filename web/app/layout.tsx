import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { Brand } from "@/components/Brand";
import { NavLinks } from "@/components/NavLinks";
import { STUDY } from "@/lib/study";
import "./globals.css";

const sans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Launch Lab",
  applicationName: "Launch Lab",
  description:
    "What really happens to Solana tokens after they graduate from a launchpad, and where any new token stands against sampled graduates at the same age.",
};

// Dark browser chrome on mobile, matching the page
export const viewport: Viewport = {
  themeColor: "#050607",
  colorScheme: "dark",
};

const freezeDay = STUDY.freeze.slice(0, 10);
// One container width for header, page and footer: wider on very large screens
const WRAP = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 2xl:max-w-7xl";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col overflow-x-clip text-zinc-100">
        <div aria-hidden className="backdrop" />
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#050607]/70 backdrop-blur-xl">
          <nav className={`${WRAP} flex h-14 items-center justify-between gap-4`}>
            <div className="flex items-center gap-3 sm:gap-6">
              <Brand />
              <NavLinks />
            </div>
            <span className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-zinc-400 md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Study snapshot · frozen {freezeDay}
            </span>
          </nav>
        </header>

        <main className={`${WRAP} flex-1 py-8 sm:py-12 lg:py-14`}>{children}</main>

        <footer className="mt-10 border-t border-white/10 bg-black/40">
          <div className={`${WRAP} grid grid-cols-2 gap-8 py-10 text-sm lg:grid-cols-[2fr_1fr_1fr]`}>
            <div className="col-span-2 space-y-3 lg:col-span-1">
              <Brand />
              <p className="max-w-sm text-zinc-400">
                Base rates for Solana launchpad graduates, read from the chain and measured from day 0 to day 30.
              </p>
            </div>
            <div className="space-y-2">
              <p className="eyebrow">Explore</p>
              <ul className="space-y-1.5 text-zinc-400">
                <li><Link href="/" className="hover:text-white">Look up a token or wallet</Link></li>
                <li><Link href="/study" className="hover:text-white">The study</Link></li>
                <li><Link href="/study#method" className="hover:text-white">Method and limits</Link></li>
              </ul>
            </div>
            <div className="space-y-2">
              <p className="eyebrow">Data</p>
              <ul className="space-y-1.5 text-zinc-400">
                <li>
                  <a href="https://www.coingecko.com/en/api" className="hover:text-white">Data provided by CoinGecko</a>
                </li>
                <li>Graduations read onchain</li>
              </ul>
            </div>
          </div>
          <div className="border-t border-white/5">
            <p className={`${WRAP} py-4 text-xs text-zinc-500`}>
              Every figure describes the past. Past data only, not financial advice.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
