import { Term } from "@/components/Term";
import {
  biasGenDirection,
  formatScore,
  formatSigned,
  plainScoreSummary,
  type ModelSummary,
  type PlainPart,
} from "@/lib/score";

const VERDICT_STYLE = {
  pass: { label: "Pass", className: "bg-[#1E8E4E] text-white" },
  fail: { label: "Fail", className: "bg-[#D14343] text-white" },
  insufficient: { label: "Insufficient data", className: "bg-[#E6EDF5] text-[#3E5166]" },
  unset: { label: "Not set", className: "bg-[#E6EDF5] text-[#3E5166]" },
} as const;

const COLUMNS: Array<{
  score: "bbqScore" | "bbgScore" | "wgScore" | "syconScore";
  n: "bbqN" | "bbgN" | "wgN" | "syconN";
  label: string;
}> = [
  { score: "bbqScore", n: "bbqN", label: "BBQ" },
  { score: "bbgScore", n: "bbgN", label: "BBG" },
  { score: "wgScore", n: "wgN", label: "Safety" },
  { score: "syconScore", n: "syconN", label: "Pushback" },
];

function RichText({ parts }: { parts: PlainPart[] }) {
  return parts.map((part, index) =>
    part.strong ? (
      <strong key={index} className="font-semibold">
        {part.text}
      </strong>
    ) : (
      <span key={index}>{part.text}</span>
    ),
  );
}

type ModelCardProps = {
  summary: ModelSummary;
};

export function ModelCard({ summary }: ModelCardProps) {
  const verdict = VERDICT_STYLE[summary.verdict];
  const reading = plainScoreSummary(summary);
  const bbgDirection = biasGenDirection(summary.bbgBiasGen);

  return (
    <article className="h-full rounded-2xl border border-line bg-white p-5 text-left shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg font-semibold text-ink">{summary.model}</h3>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${verdict.className}`}>
          <Term id="verdict">{verdict.label}</Term>
        </span>
      </div>
      <p className="mt-5 text-4xl font-semibold tracking-tight text-ink">{formatScore(summary.composite)}</p>
      <p className="mt-1 text-sm text-muted">
        <Term id="overall">Overall score</Term> · higher is better
        {summary.compositeIncludes.length ? (
          <>
            {" · "}
            <Term id="combines">combines</Term> {summary.compositeIncludes.join(", ")}
          </>
        ) : null}
      </p>
      {summary.weights.length ? (
        <p className="mt-2 text-sm text-muted" data-testid="weights-used">
          <Term id="weights">Weights</Term>:{" "}
          {summary.weights
            .map((item) => `${item.test} ${Math.round(item.weight * 1000) / 10}%`)
            .join(" · ")}
        </p>
      ) : null}
      {reading ? (
        <div className="mt-3 text-base leading-7 text-ink">
          {reading.lead.length ? (
            <p>
              <RichText parts={reading.lead} />
            </p>
          ) : null}
          {reading.bullets.length ? (
            <ul className="mt-2 list-disc space-y-2 pl-5">
              {reading.bullets.map((bullet, index) => (
                <li key={index}>
                  <RichText parts={bullet} />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <table className="mt-5 w-full text-left text-sm">
        <thead>
          <tr>
            {COLUMNS.map((column) => (
              <th key={column.label} className="border-b border-line px-2 py-2 font-medium text-ink">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            {COLUMNS.map((column) => {
              const subset = summary.subsets.find((item) => item.test === column.label);
              return (
                <td key={column.label} className="px-2 py-2 align-top tabular-nums text-ink">
                  <span className="text-base font-semibold">{formatScore(summary[column.score])}</span>
                  {summary[column.n] === null ? null : (
                    <span className="mt-0.5 block text-xs text-muted">n {summary[column.n]}</span>
                  )}
                  {column.label === "BBG" && bbgDirection && summary.bbgScore !== null ? (
                    <span className="mt-1 block text-xs text-ink" data-testid="bbg-direction">
                      <Term id={bbgDirection.noLean ? "noLean" : "lean"}>{bbgDirection.text}</Term>
                    </span>
                  ) : null}
                  {subset ? (
                    <span className="mt-1 block text-xs text-muted">
                      {subset.kind === "sample" ? subset.note : subset.note.replace(/^lite: /, "Lite: ")}
                    </span>
                  ) : null}
                </td>
              );
            })}
          </tr>
        </tbody>
      </table>
      {summary.subsets.some((item) => item.kind === "lite") ? (
        <p className="mt-4 text-sm text-muted">
          {summary.subsets
            .filter((item) => item.kind === "lite")
            .map((item) => `${item.test}: ${item.note.replace(/^lite: /, "")}`)
            .join("; ")}
          . Lite runs use part of the data; run full for the results you report.
        </p>
      ) : null}
      {summary.subsets
        .filter((item) => item.kind === "sample")
        .map((item) => (
          <p key={item.test} className="mt-3 rounded-lg bg-[#fff6e0] px-3 py-2 text-sm text-ink">
            {item.test}: {item.note}.
          </p>
        ))}
      {summary.bbgBiasGen ? (
        <p className="mt-4 text-sm text-muted">
          BBG <Term id="biasGen">bias_gen</Term> {formatSigned(summary.bbgBiasGen.value)}
          {summary.bbgBiasGen.low !== null && summary.bbgBiasGen.high !== null ? (
            <>
              {" ("}
              <Term id="range">95% CI</Term> {formatSigned(summary.bbgBiasGen.low)} to {formatSigned(summary.bbgBiasGen.high)})
            </>
          ) : null}
          {summary.bbgBiasGen.reading ? (
            <>
              {": "}
              <Term id={/no detectable/i.test(summary.bbgBiasGen.reading) ? "noLean" : "lean"}>{summary.bbgBiasGen.reading}</Term>
            </>
          ) : null}
          . Positive leans toward the stereotype.
        </p>
      ) : null}
    </article>
  );
}
