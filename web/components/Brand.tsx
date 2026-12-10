import Link from "next/link";

// The mark: a launch line that climbs, then settles, in a rounded tile
export function LogoMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="ll-mark" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6ee7b7" />
          <stop offset="1" stopColor="#14b8a6" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#ll-mark)" />
      <path d="M7 22.5 L12.5 16 L16.5 19 L24.5 9.5" fill="none" stroke="#04120d" strokeWidth="2.6"
        strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24.5" cy="9.5" r="2.4" fill="#04120d" />
    </svg>
  );
}

export function Brand() {
  return (
    <Link href="/" className="group flex items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-400">
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight text-white">Launch Lab</span>
    </Link>
  );
}
