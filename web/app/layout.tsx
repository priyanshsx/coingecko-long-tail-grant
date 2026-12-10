import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const sans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Launch Lab",
  description:
    "What really happens to Solana tokens after they graduate from a launchpad, and where any new token stands against every graduate at the same age.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-stone-50 text-stone-900">
        <header className="border-b border-stone-200 bg-white">
          <nav className="mx-auto flex max-w-5xl items-center gap-6 px-5 py-3 text-sm">
            <Link href="/" className="font-semibold tracking-tight">Launch Lab</Link>
            <Link href="/study" className="text-stone-600 hover:text-stone-900">Study</Link>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-10">{children}</main>
        <footer className="border-t border-stone-200 bg-white text-xs text-stone-500">
          <div className="mx-auto flex max-w-5xl flex-wrap justify-between gap-2 px-5 py-4">
            <span>Past data only, not financial advice.</span>
            <a href="https://www.coingecko.com/en/api" className="underline hover:text-stone-800">
              Data provided by CoinGecko
            </a>
          </div>
        </footer>
      </body>
    </html>
  );
}
