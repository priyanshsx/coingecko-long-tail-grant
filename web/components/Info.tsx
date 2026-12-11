"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

const WIDTH = 256; // px, the tooltip's width
const EDGE = 12;   // px kept clear of the viewport's edges

// An ⓘ that explains a term in plain words. It opens on hover, keyboard
// focus and tap, and closes on leave, blur, Escape or scroll. The tooltip
// is rendered into document.body with position: fixed, measured from the
// button, so no card or table can clip it (.card's backdrop-filter would
// otherwise trap a fixed child). Screen readers get the text from an
// inline copy, so the description is there before the tooltip opens; the
// portal renders only while open, and only from browser events.
export function Info({ children, label = "What this means" }: { children: React.ReactNode; label?: string }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState<{ left: number; top: number; above: boolean } | null>(null);

  const open = useCallback(() => {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    const above = r.top > 200; // room above for a few lines, else open below
    const centre = r.left + r.width / 2;
    const left = Math.min(Math.max(centre - WIDTH / 2, EDGE), window.innerWidth - WIDTH - EDGE);
    setAt({ left, top: above ? r.top - 8 : r.bottom + 8, above });
  }, []);
  const close = useCallback(() => setAt(null), []);

  useEffect(() => {
    if (!at) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [at, close]);

  return (
    <span className="inline-flex align-middle">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-describedby={id}
        onMouseEnter={open}
        onMouseLeave={close}
        onFocus={open}
        onBlur={close}
        onClick={open}
        className="inline-flex h-4 w-4 cursor-help items-center justify-center rounded-full text-zinc-500 transition hover:text-zinc-200 focus-visible:text-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
      >
        <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4">
          <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M10 9v5M10 6.5v.01" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      </button>
      <span id={id} className="sr-only">{children}</span>
      {at && createPortal(
        <span
          aria-hidden
          style={{ left: at.left, top: at.top, width: WIDTH, transform: at.above ? "translateY(-100%)" : undefined }}
          className="pointer-events-none fixed z-50 rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-left text-xs leading-relaxed font-normal tracking-normal whitespace-normal text-zinc-300 normal-case shadow-xl"
        >
          {children}
        </span>,
        document.body,
      )}
    </span>
  );
}
