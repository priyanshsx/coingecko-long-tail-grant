"use client";

import * as Plot from "@observablehq/plot";
import { useEffect, useRef } from "react";

// Observable Plot renders into a DOM node, so charts are client components
// that take plain data. Two colours only: one per venue.
const COLORS = { domain: ["PumpSwap", "Meteora DAMM v2"], range: ["#065f46", "#a8a29e"] };

// Charts take the width of their container, at least 560px (narrower screens scroll)
function usePlot(make: (width: number) => (HTMLElement | SVGSVGElement), deps: unknown[]) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const el = make(Math.max(560, ref.current.clientWidth));
    ref.current.replaceChildren(el);
    return () => el.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

export type CurvePoint = { venue: string; age: number; value: number | null; n: number };

// One line per venue over age 0-30
export function AgeCurve({ data, y, percent = true }: { data: CurvePoint[]; y: string; percent?: boolean }) {
  const ref = usePlot((width) => Plot.plot({
    width,
    height: 260,
    marginLeft: 48,
    x: { label: "Age (days since graduating)", domain: [0, 30] },
    y: { label: y, percent, grid: true },
    color: { ...COLORS, legend: true },
    marks: [
      Plot.ruleY([0], { stroke: "#d6d3d1" }),
      Plot.line(data.filter((d) => d.value !== null), { x: "age", y: "value", stroke: "venue", strokeWidth: 2 }),
      Plot.tip(data.filter((d) => d.value !== null), Plot.pointerX({ x: "age", y: "value", stroke: "venue",
        title: (d: CurvePoint) => `${d.venue}, day ${d.age}\n${percent ? `${((d.value ?? 0) * 100).toFixed(1)}%` : d.value?.toFixed(3)} of ${d.n} graduates` })),
    ],
  }), [data, y, percent]);
  return <div ref={ref} className="overflow-x-auto" />;
}

export type DayCount = { venue: string; launch_date: string; graduations: number };

export function DailyGraduations({ data }: { data: DayCount[] }) {
  const ref = usePlot((width) => Plot.plot({
    width,
    height: 260,
    marginLeft: 56,
    marginBottom: 64,
    x: { label: "Launch day (UTC)", labelOffset: 58, type: "band", tickFormat: (d: string) => d.slice(5), tickRotate: -45 },
    y: { label: "Graduations", grid: true },
    color: { ...COLORS, legend: true },
    marks: [
      Plot.barY(data, { x: "launch_date", y: "graduations", fill: "venue", tip: true }),
      Plot.ruleY([0]),
    ],
  }), [data]);
  return <div ref={ref} className="overflow-x-auto" />;
}
