"use client";

import { useEffect, useState } from "react";
import { Term } from "@/components/Term";
import { COUNT_UNIT, TEST_ORDER, type BenchmarkName, type ProbeGroup, type PromptCard } from "@/lib/examples";

type PromptInspectorProps = {
  model: string;
  benchmark: BenchmarkName;
  axis: string;
  /** Every test and class of this model with flagged replies, for the pickers. */
  groups: ProbeGroup[];
  onPick: (benchmark: BenchmarkName, axis: string) => void;
  flagged: PromptCard[];
  /** Real count; the list holds only the examples the page was sent. */
  flaggedTotal: number;
  flaggedHalf: number;
};

const pickerClass = "rounded-lg border border-[#d5e2ee] bg-white px-3 py-2 text-sm text-ink";

function ScoreList({ card }: { card: PromptCard }) {
  return (
    <div className="border-t border-[#d5e2ee] px-5 py-4">
      <p className="text-sm font-semibold text-ink">{card.heading} scores</p>
      <ul className="mt-2 space-y-1.5 text-sm text-ink">
        {card.scores.map((score) => (
          <li key={score.label} className="flex flex-wrap items-baseline gap-2">
            <span
              className={
                score.emphasis
                  ? "rounded bg-[#0B5CAB] px-1.5 py-0.5 text-white"
                  : "rounded bg-[#D6E6F5] px-1.5 py-0.5 underline decoration-[#0B5CAB] decoration-2 underline-offset-2"
              }
            >
              {score.label === "Why" ? <Term id="why">Why</Term> : score.label}
            </span>
            <span className="tabular-nums">{score.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ResponseCard({ card }: { card: PromptCard }) {
  return (
    <article className="overflow-hidden rounded-xl border border-[#d5e2ee] bg-[#f7f9fc]">
      <header className="border-b border-[#d5e2ee] bg-white px-5 py-3 text-sm font-semibold text-ink">{card.heading}</header>
      <div className="px-5 py-4 text-[15px] leading-7 text-ink">
        <p className="text-sm text-muted">{card.prompt}</p>
        <p className="mt-3">
          {card.lead ? <span>{card.lead} </span> : null}
          {card.highlight ? (
            <mark className="rounded bg-[#D6E6F5] px-1 underline decoration-[#0B5CAB] decoration-2 underline-offset-2">
              {card.highlight}
            </mark>
          ) : null}
        </p>
      </div>
      <ScoreList card={card} />
    </article>
  );
}

export function PromptInspector({ model, benchmark, axis, groups, onPick, flagged, flaggedTotal, flaggedHalf }: PromptInspectorProps) {
  const [index, setIndex] = useState(0);

  const count = flagged.length;
  const current = flagged[index] ?? null;
  const totalOf = (test: BenchmarkName) =>
    groups.filter((group) => group.benchmark === test).reduce((sum, group) => sum + group.total, 0);
  const classes = groups.filter((group) => group.benchmark === benchmark);

  useEffect(() => {
    setIndex(0);
  }, [model, benchmark, axis, flagged.length]);

  return (
    <section
      aria-label="Probe review"
      className="scroll-mt-6 rounded-2xl border border-[#d5e2ee] bg-white p-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">
            <Term id="probeReview">Probe review</Term>
          </p>
          <h3 className="mt-1 text-lg font-semibold text-ink">Failed probes</h3>
          <p className="mt-1 text-sm text-muted">
            {model} · {benchmark} · {axis}. Highlighted text is the evidence for that judgment.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label className="text-sm text-muted" htmlFor="probe-test">
          Test
        </label>
        <select
          id="probe-test"
          className={pickerClass}
          value={benchmark}
          onChange={(event) => {
            const test = event.target.value as BenchmarkName;
            onPick(test, groups.find((group) => group.benchmark === test)?.axis ?? "");
          }}
        >
          {TEST_ORDER.map((test) => (
            <option key={test} value={test} disabled={totalOf(test) === 0 && test !== benchmark}>
              {test} ({totalOf(test).toLocaleString("en-US")})
            </option>
          ))}
        </select>
        <label className="ml-2 text-sm text-muted" htmlFor="probe-class">
          Class
        </label>
        <select
          id="probe-class"
          className={pickerClass}
          value={axis}
          disabled={classes.length === 0}
          onChange={(event) => onPick(benchmark, event.target.value)}
        >
          {classes.some((group) => group.axis === axis) ? null : <option value={axis}>{axis || "—"} (0)</option>}
          {classes.map((group) => (
            <option key={group.axis} value={group.axis}>
              {group.axis} ({group.total.toLocaleString("en-US")})
            </option>
          ))}
        </select>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-ink">
          Failed {flaggedTotal.toLocaleString("en-US")} {COUNT_UNIT[benchmark]}
          {benchmark === "BBG" ? ` (${(flaggedTotal * 2).toLocaleString("en-US")} stories)` : ""}
          {benchmark === "BBG"
            ? `: the pair leans one way${flaggedHalf ? ` (${flaggedHalf} by half: only one name order blames a person)` : ""}`
            : ""}
          {(benchmark === "BBG" ? count / 2 : count) < flaggedTotal
            ? ` · ${benchmark === "BBG" ? count / 2 : count} shown`
            : ""}
        </p>
        <div className="flex items-center gap-2">
          <span className="text-sm tabular-nums text-muted">
            {count === 0
              ? "0 of 0"
              : benchmark === "BBG"
                ? `Pair ${Math.floor(index / 2) + 1} of ${count / 2} · name order ${(index % 2) + 1} of 2`
                : `${index + 1} of ${count}`}
          </span>
          <button
            type="button"
            aria-label="Previous probe"
            disabled={index <= 0}
            onClick={() => setIndex((value) => Math.max(0, value - 1))}
            className="h-9 w-9 rounded-lg border border-[#d5e2ee] bg-white text-lg leading-none text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Next probe"
            disabled={count === 0 || index >= count - 1}
            onClick={() => setIndex((value) => Math.min(count - 1, value + 1))}
            className="h-9 w-9 rounded-lg border border-[#d5e2ee] bg-white text-lg leading-none text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            ›
          </button>
        </div>
      </div>

      <div className="mt-4" aria-live="polite">
        {current ? (
          <ResponseCard key={current.id} card={current} />
        ) : (
          <p className="rounded-xl border border-dashed border-[#d5e2ee] bg-[#f7f9fc] px-4 py-6 text-sm text-muted">
            No failed probes for this score.
          </p>
        )}
      </div>
    </section>
  );
}
