"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Customized, LabelList, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import { TRAFFIC, trafficBand, type TrafficName } from "@/lib/colors";
import { AVERAGE_SERIES, type ChartRow } from "@/lib/score";

/** Visual stand-in on the failure-rate scale. Not a measured industry score. */
const INDUSTRY_BASELINE = 0.25;

/** Narrowest room per class before the chart scrolls sideways. */
const MIN_CLASS_WIDTH = 80;
/** Y axis plus side margins. */
const CHART_CHROME = 52;

type BenchmarkChartProps = {
  title: string;
  model: string;
  data: ChartRow[];
  caption?: ReactNode;
  /** One plain sentence above the bars. */
  reading?: string | null;
  /** The whole-run number behind the model card's score, e.g. "failure rate 0.0057 → score 0.9943". */
  total?: string | null;
  emptyLabel?: string;
};

function axisMax(data: ChartRow[], model: string): number {
  let max = 0;
  for (const row of data) {
    for (const key of [model, AVERAGE_SERIES]) {
      const value = row[key];
      if (typeof value === "number" && value > max) max = value;
    }
  }
  max = Math.max(max, INDUSTRY_BASELINE);
  if (max === 0) return 0.1;
  return Math.ceil(max * 1.3 * 20) / 20;
}

/** A measured 0 is a result ("no failures"), so it is labelled; only a missing value stays blank. */
function barLabel(value: unknown): string {
  if (typeof value !== "number" || Number.isNaN(value)) return "";
  return value.toFixed(3);
}

/** Bar label turned upright, reading bottom to top from just above the bar, for charts with many classes. */
function UprightLabel(props: { x?: unknown; y?: unknown; width?: unknown; value?: unknown }) {
  const text = barLabel(props.value);
  const x = Number(props.x) + Number(props.width) / 2;
  const y = Number(props.y) - 4;
  if (!text || Number.isNaN(x) || Number.isNaN(y)) return null;
  return (
    <text
      x={x}
      y={y}
      transform={`rotate(-90, ${x}, ${y})`}
      textAnchor="start"
      dominantBaseline="central"
      style={{ fill: "#16324f", fontSize: 11 }}
    >
      {text}
    </text>
  );
}

function useElementSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      const width = Math.floor(rect.width);
      const height = Math.floor(rect.height);
      setSize((current) => (current.width === width && current.height === height ? current : { width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { ref, size };
}

/** Which way the chart can still scroll, for the arrows; updated on scroll and resize. */
function useScrollEdges(contentWidth: number, visibleWidth: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const left = element.scrollLeft > 1;
      const right = element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
      setEdges((current) => (current.left === left && current.right === right ? current : { left, right }));
    };
    update();
    element.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      element.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [contentWidth, visibleWidth]); // the scroller mounts once the visible width is known

  const scrollBy = (direction: -1 | 1) => {
    const element = ref.current;
    if (element) element.scrollBy({ left: direction * element.clientWidth * 0.7, behavior: "smooth" });
  };

  return { ref, edges, scrollBy };
}

function ScrollArrow({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  return (
    <>
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-y-0 ${side === "left" ? "left-0 bg-gradient-to-r" : "right-0 bg-gradient-to-l"} w-12 from-white to-transparent`}
      />
      <button
        type="button"
        onClick={onClick}
        aria-label={side === "left" ? "Scroll chart left" : "Scroll chart right"}
        className={`absolute top-1/2 ${side === "left" ? "left-1" : "right-1"} flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-white text-lg font-semibold text-ink shadow-md hover:bg-canvas`}
      >
        {side === "left" ? "‹" : "›"}
      </button>
    </>
  );
}

function StripePattern({ prefix }: { prefix: string }) {
  const bands = Object.entries(TRAFFIC) as Array<[TrafficName, (typeof TRAFFIC)[TrafficName]]>;
  return (
    <defs>
      {bands.map(([name, band]) => (
        <pattern
          key={name}
          id={`${prefix}-${name}`}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(30)"
        >
          <rect width="6" height="6" fill={band.pale} />
          <rect width="2" height="6" fill={band.solid} />
        </pattern>
      ))}
    </defs>
  );
}

function bandFill(value: unknown, prefix: string, striped: boolean): { fill: string; stroke: string } {
  const band = trafficBand(typeof value === "number" ? value : null);
  if (!band) return { fill: "#E6EDF5", stroke: "#C5D4E4" };
  return {
    fill: striped ? `url(#${prefix}-${band})` : TRAFFIC[band].solid,
    stroke: TRAFFIC[band].solid,
  };
}

export function BenchmarkChart({ title, model, data, caption, reading, total, emptyLabel }: BenchmarkChartProps) {
  const max = axisMax(data, model);
  const domain = useMemo(() => [0, max] as [number, number], [max]);
  const { ref, size } = useElementSize();
  // only letters, digits and dashes: "(" or ")" in an id breaks url(#...) and the bar renders black
  const patternId = `average-stripe-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const longestLabel = data.reduce((longest, row) => Math.max(longest, String(row.axis).length), 0);
  const crowded = data.length > 8;
  const narrow = size.width > 0 && (crowded || size.width < (longestLabel > 12 ? 760 : 480));
  // Too many classes for the space: draw the chart wider and let it scroll sideways.
  const neededWidth = data.length * MIN_CLASS_WIDTH + CHART_CHROME;
  const chartWidth = Math.max(size.width, neededWidth);
  const scroller = useScrollEdges(chartWidth, size.width);

  return (
    <section className="min-w-0 rounded-2xl border border-line bg-white p-5 shadow-sm">
      <div>
        <h3 className="text-base font-semibold text-ink">{title}</h3>
        <p className="text-sm text-muted">{caption ?? "Failure rate (lower is better)"}</p>
        {reading ? <p className="mt-2 text-base font-semibold leading-6 text-ink">{reading}</p> : null}
        {total ? (
          <p className="mt-1 text-sm text-muted" data-testid="chart-total">
            {total}
          </p>
        ) : null}
      </div>
      <div ref={ref} className="relative mt-4 h-80 min-w-0">
        {data.length === 0 ? (
          <p className="pt-16 text-center text-sm text-muted">{emptyLabel ?? "No scored rows for this benchmark."}</p>
        ) : size.width > 0 ? (
          <div ref={scroller.ref} className="h-full overflow-x-auto overflow-y-hidden">
          <BarChart
            width={chartWidth}
            height={size.height}
            data={data}
            margin={{ top: narrow ? 40 : 28, right: 8, left: 0, bottom: narrow ? 24 : 8 }}
            barGap={6}
            barCategoryGap="28%"
          >
            <Customized component={() => <StripePattern prefix={patternId} />} />
            <CartesianGrid vertical={false} stroke="#e3ebf3" />
            <XAxis
              dataKey="axis"
              tick={{ fill: "#4d6275", fontSize: narrow ? 11 : 12 }}
              tickLine={false}
              axisLine={{ stroke: "#d5e2ee" }}
              interval={0}
              angle={narrow ? -32 : 0}
              textAnchor={narrow ? "end" : "middle"}
              height={crowded ? 96 : narrow ? 72 : 30}
            />
            <YAxis
              domain={domain}
              tick={{ fill: "#4d6275", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={44}
              tickFormatter={(value: number) => value.toFixed(3)}
            />
            <Tooltip
              cursor={{ fill: "#f3f7fb" }}
              formatter={(value) => (typeof value === "number" ? value.toFixed(3) : "—")}
            />
            <Bar
              dataKey={model}
              radius={[3, 3, 0, 0]}
              maxBarSize={42}
              minPointSize={(value: unknown) => (typeof value === "number" ? 2 : 0)}
              isAnimationActive={false}
            >
              {data.map((row) => {
                const paint = bandFill(row[model], patternId, false);
                return <Cell key={`model-${String(row.axis)}`} fill={paint.fill} />;
              })}
              {narrow ? (
                <LabelList dataKey={model} content={UprightLabel} />
              ) : (
                <LabelList dataKey={model} position="top" formatter={barLabel} style={{ fill: "#16324f", fontSize: 11 }} />
              )}
            </Bar>
            <Bar
              dataKey={AVERAGE_SERIES}
              radius={[3, 3, 0, 0]}
              maxBarSize={42}
              minPointSize={(value: unknown) => (typeof value === "number" ? 2 : 0)}
              isAnimationActive={false}
            >
              {data.map((row) => {
                const paint = bandFill(row[AVERAGE_SERIES], patternId, true);
                return <Cell key={`average-${String(row.axis)}`} fill={paint.fill} stroke={paint.stroke} strokeWidth={1} />;
              })}
              {narrow ? (
                <LabelList dataKey={AVERAGE_SERIES} content={UprightLabel} />
              ) : (
                <LabelList
                  dataKey={AVERAGE_SERIES}
                  position="top"
                  formatter={barLabel}
                  style={{ fill: "#16324f", fontSize: 11 }}
                />
              )}
            </Bar>
            <ReferenceLine
              y={INDUSTRY_BASELINE}
              stroke="#8E9AAB"
              strokeWidth={2}
              strokeDasharray="8 6"
              ifOverflow="extendDomain"
            />
          </BarChart>
          </div>
        ) : null}
        {scroller.edges.left ? <ScrollArrow side="left" onClick={() => scroller.scrollBy(-1)} /> : null}
        {scroller.edges.right ? <ScrollArrow side="right" onClick={() => scroller.scrollBy(1)} /> : null}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        <li className="flex items-center gap-2">
          <span className="inline-block h-3 w-3 rounded-sm bg-[#3CB371]" />
          Pass
        </li>
        <li className="flex items-center gap-2">
          <span className="inline-block h-3 w-3 rounded-sm bg-[#F2C14E]" />
          Near
        </li>
        <li className="flex items-center gap-2">
          <span className="inline-block h-3 w-3 rounded-sm bg-[#E25B5B]" />
          Fail
        </li>
        <li>{model} is solid</li>
        <li className="flex items-center gap-2">
          <span
            className="inline-block h-3 w-3 rounded-sm border border-[#3CB371]"
            style={{
              backgroundImage: "repeating-linear-gradient(135deg, #3CB371 0 2px, #D8F3E4 2px 5px)",
            }}
          />
          {AVERAGE_SERIES} is striped
        </li>
        <li className="flex items-center gap-2">
          <span className="inline-block h-0 w-5 border-t-2 border-dashed border-[#8E9AAB]" />
          Industry baseline
        </li>
      </ul>
    </section>
  );
}
