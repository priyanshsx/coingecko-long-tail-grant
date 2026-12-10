import type { Metadata } from "next";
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
  description:
    "What really happens to Solana tokens after they graduate from a launchpad, and where any new token stands against every graduate at the same age.",
};

const freezeDay = STUDY.freeze.slice(0, 10);

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col text-zinc-100">
        <div aria-hidden className="backdrop" />
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#050607]/70 backdrop-blur-xl">
          <nav className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
            <div className="flex items-center gap-6">
              <Brand />
              <NavLinks />
            </div>
            <span className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-zinc-400 md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Study snapshot · frozen {freezeDay}
            </span>
          </nav>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8 sm:py-14">{children}</main>

        <footer className="mt-10 border-t border-white/10 bg-black/40">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 text-sm sm:grid-cols-[2fr_1fr_1fr] sm:px-8">
            <div className="space-y-3">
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
            <p className="mx-auto max-w-6xl px-5 py-4 text-xs text-zinc-500 sm:px-8">
              Every figure describes the past. Past data only, not financial advice.
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
