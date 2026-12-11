"use client";

import * as Plot from "@observablehq/plot";
import { useEffect, useRef } from "react";
import { MIN_BUCKET } from "@/lib/constants";
import { splitByMinimum, type CurvePoint } from "@/lib/curves";

// Observable Plot renders into a DOM node, so charts are client components
// that take plain data. Two colours only: one per venue.
const COLORS = { domain: ["PumpSwap", "Meteora DAMM v2"], range: ["#34d399", "#71717a"] };

// Shared look: quiet axes and grid, the page's font (see .plot-frame in globals.css)
const STYLE = { background: "transparent", overflow: "visible" };
const GRID = { grid: true, tickSize: 0, tickPadding: 8 };
// Tooltips match the dark cards
const TIP = { fill: "#0c0f10", stroke: "rgba(255,255,255,0.12)" };

// Charts take the width of their container, at least `min` px (narrower screens
// scroll), and redraw when the container is resized
function usePlot(make: (width: number) => (HTMLElement | SVGSVGElement), deps: unknown[], min = 260) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let last = -1;
    const draw = () => {
      const width = Math.max(min, Math.floor(node.clientWidth));
      if (width === last) return;
      last = width;
      node.replaceChildren(make(width));
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(node);
    return () => { ro.disconnect(); node.replaceChildren(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

export type { CurvePoint };

// One line per venue over age 0-30. Where fewer than MIN_BUCKET graduates
// are old enough, the line goes on faded and dashed (peer review item 6).
export function AgeCurve({ data, y, percent = true }: { data: CurvePoint[]; y: string; percent?: boolean }) {
  const { all, solid, firstThinAge } = splitByMinimum(data);
  const ref = usePlot((width) => Plot.plot({
    width,
    height: width < 420 ? 220 : 280,
    marginLeft: 44,
    marginTop: 24,
    style: STYLE,
    x: { label: "Age (days since graduating) →", labelAnchor: "right", domain: [0, 30], tickSize: 0, tickPadding: 8 },
    y: { label: `↑ ${y}${percent ? " (%)" : ""}`, percent, ...GRID },
    color: { ...COLORS, legend: true },
    marks: [
      Plot.ruleY([0], { stroke: "#3f3f46" }),
      Plot.line(all, { x: "age", y: "value", stroke: "venue", strokeWidth: 1.75, strokeOpacity: 0.35, strokeDasharray: "3,4", curve: "monotone-x" }),
      Plot.line(solid, { x: "age", y: "value", stroke: "venue", strokeWidth: 2.25, curve: "monotone-x" }),
      Plot.tip(all, Plot.pointerX({ x: "age", y: "value", ...TIP,
        title: (d: CurvePoint) => `${d.venue}, day ${d.age}\n${percent ? `${((d.value ?? 0) * 100).toFixed(1)}%` : d.value?.toFixed(3)} of ${d.n} graduates` +
          (d.n < MIN_BUCKET ? `\nFewer than ${MIN_BUCKET}: drawn faded` : "") })),
    ],
  }), [data, y, percent]);
  return (
    <>
      <div ref={ref} className="plot-frame overflow-x-auto" />
      {firstThinAge !== null && (
        <p className="mt-2 text-xs text-zinc-500">
          Dashed and faded where fewer than {MIN_BUCKET} graduates are old enough (from day {firstThinAge} on at least one venue).
        </p>
      )}
    </>
  );
}

export type DayCount = { venue: string; launch_date: string; graduations: number };

export function DailyGraduations({ data }: { data: DayCount[] }) {
  // Every launch day gets a bar; narrow screens label every 2nd or 5th day
  const days = [...new Set(data.map((d) => d.launch_date))].sort();
  const ref = usePlot((width) => Plot.plot({
    width,
    height: width < 420 ? 240 : 300,
    marginLeft: 52,
    marginTop: 24,
    marginBottom: 56,
    style: STYLE,
    x: { label: "Launch day (UTC)", labelAnchor: "center", labelOffset: 50, type: "band", padding: 0.18, tickSize: 0, tickPadding: 8,
      ticks: days.filter((_, i) => i % (width < 480 ? 5 : width < 820 ? 2 : 1) === 0),
      tickFormat: (d: string) => d.slice(5), tickRotate: -45 },
    y: { label: "↑ Graduations", ...GRID },
    color: { ...COLORS, legend: true },
    marks: [
      Plot.barY(data, { x: "launch_date", y: "graduations", fill: "venue", tip: TIP }),
      Plot.ruleY([0], { stroke: "#3f3f46" }),
    ],
  }), [data], 300);
  return <div ref={ref} className="plot-frame overflow-x-auto" />;
}
