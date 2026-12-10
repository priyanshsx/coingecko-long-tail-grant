"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const LINKS = [
  { href: "/", label: "Look up" },
  { href: "/study", label: "Study" },
];

// The active state needs the URL, which only exists at request time, so the
// links stream in; the fallback is the same links without a highlight
export function NavLinks() {
  return (
    <Suspense fallback={<Links path={null} />}>
      <ActiveLinks />
    </Suspense>
  );
}

function ActiveLinks() {
  return <Links path={usePathname()} />;
}

function Links({ path }: { path: string | null }) {
  return (
    <div className="flex items-center gap-1 text-sm">
      {LINKS.map(({ href, label }) => {
        const active = path !== null && (href === "/" ? path === "/" : path.startsWith(href));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
              active ? "bg-stone-100 text-stone-900" : "text-stone-600 hover:bg-stone-50 hover:text-stone-900"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </div>
  );
}
