import Link from "next/link";

// The mark: a launch line that climbs, then settles, in a rounded tile
export function LogoMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <rect width="32" height="32" rx="8" className="fill-emerald-800" />
      <path d="M7 22.5 L12.5 16 L16.5 19 L24.5 9.5" fill="none" stroke="white" strokeWidth="2.4"
        strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24.5" cy="9.5" r="2.2" className="fill-emerald-300" />
    </svg>
  );
}

export function Brand() {
  return (
    <Link href="/" className="group flex items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700">
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight text-stone-900">Launch Lab</span>
    </Link>
  );
}
