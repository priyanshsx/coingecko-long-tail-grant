import { useId } from "react";

// An ⓘ that explains a term in plain words. CSS only, so it works in server
// components: it opens on hover, on keyboard focus and on tap (tap focuses
// the button).
export function Info({ children, label = "What this means", align = "center", side = "top" }: {
  children: React.ReactNode;
  label?: string;
  align?: "center" | "start" | "end" | "start-then-end"; // start-then-end: start below md, end from md
  side?: "top" | "bottom"; // bottom inside boxes that clip overflow
}) {
  const id = useId();
  const pos = {
    center: "left-1/2 -translate-x-1/2", start: "left-0", end: "right-0", "start-then-end": "left-0 md:right-0 md:left-auto",
  }[align];
  const vert = side === "top" ? "bottom-full mb-2" : "top-full mt-2";
  return (
    <span className="group relative inline-flex align-middle">
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        className="inline-flex h-4 w-4 cursor-help items-center justify-center rounded-full text-zinc-500 transition hover:text-zinc-200 focus-visible:text-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
      >
        <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4">
          <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M10 9v5M10 6.5v.01" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      </button>
      <span
        id={id}
        role="tooltip"
        className={`invisible absolute z-20 w-64 max-w-[calc(100vw-3rem)] ${vert} rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-left text-xs leading-relaxed font-normal tracking-normal text-zinc-300 normal-case opacity-0 shadow-xl transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 ${pos}`}
      >
        {children}
      </span>
    </span>
  );
}
