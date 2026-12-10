import { TRAFFIC } from "@/lib/colors";
import { formatScore, type ModelSummary } from "@/lib/score";

const CX = 160;
const CY = 148;
const RADIUS = 104;
/** Visual stand-in until an industry baseline exists. Not a measured score. */
const BASELINE_PLACEHOLDER = 0.75;

const ZONES = [
  { from: 0, to: 1 / 3, color: TRAFFIC.fail.solid },
  { from: 1 / 3, to: 2 / 3, color: TRAFFIC.near.solid },
  { from: 2 / 3, to: 1, color: TRAFFIC.pass.solid },
];

function point(t: number, radius: number) {
  const angle = Math.PI * (1 - t);
  return {
    x: CX + radius * Math.cos(angle),
    y: CY - radius * Math.sin(angle),
  };
}

function arc(from: number, to: number, radius: number) {
  const start = point(from, radius);
  const end = point(to, radius);
  const large = to - from > 0.5 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${large} 1 ${end.x} ${end.y}`;
}

type ScoreGaugeProps = {
  score: number | null;
  /** The model whose score this is; its tests are listed under the gauge. */
  summary?: ModelSummary | null;
};

function percent(score: number): string {
  return `${(score * 100).toFixed(2)}%`;
}

const TEST_SCORES: Array<{ test: string; score: (summary: ModelSummary) => number | null }> = [
  { test: "BBQ", score: (summary) => summary.bbqScore },
  { test: "BBG", score: (summary) => summary.bbgScore },
  { test: "Safety", score: (summary) => summary.wgScore },
  { test: "Pushback", score: (summary) => summary.syconScore },
];

/** Each test's score and its weight in the overall score (weights can be set per run). */
function Breakdown({ summary }: { summary: ModelSummary }) {
  const weightOf = (test: string) => summary.weights.find((item) => item.test === test)?.weight ?? null;
  const lines = TEST_SCORES.map((line) => ({ test: line.test, value: line.score(summary), weight: weightOf(line.test) })).filter(
    (line): line is { test: string; value: number; weight: number | null } => line.value !== null,
  );
  if (!lines.length || summary.composite === null) return null;
  return (
    <div className="mt-3 rounded-lg border border-line px-3 py-2 text-sm" data-testid="gauge-breakdown">
      <p className="text-ink">
        Overall <strong className="font-semibold">{formatScore(summary.composite)}</strong> is the weighted average of:
      </p>
      <table className="mt-1 w-full text-muted">
        <thead>
          <tr className="text-left text-xs">
            <th className="py-0.5 font-medium">Test</th>
            <th className="py-0.5 text-right font-medium">Score</th>
            <th className="py-0.5 text-right font-medium">Weight</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.test}>
              <td className="py-0.5 font-medium text-ink">{line.test}</td>
              <td className="py-0.5 text-right font-semibold text-ink">{percent(line.value)}</td>
              <td className="py-0.5 text-right">{line.weight === null ? "—" : `${Math.round(line.weight * 1000) / 10}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ScoreGauge({ score, summary }: ScoreGaugeProps) {
  const placed = score === null ? null : Math.min(Math.max(score, 0), 1);
  const tip = placed === null ? null : point(placed, RADIUS - 16);
  const baselineStart = point(BASELINE_PLACEHOLDER, 22);
  const baselineEnd = point(BASELINE_PLACEHOLDER, RADIUS + 14);
  const baselineLabel = point(BASELINE_PLACEHOLDER, RADIUS + 32);
  const label = score === null
    ? "No overall score."
    : `Overall score ${formatScore(score)}. Higher is better. Red is below 0.333, yellow is in between, and green is 0.667 or above. Industry average of similar models is not set yet.`;

  return (
    <figure className="mt-2">
      <figcaption className="text-sm font-medium text-ink">Pass / fail position</figcaption>
      <svg viewBox="0 -12 320 206" className="mx-auto mt-1 w-full max-w-sm" role="img" aria-label={label}>
        {ZONES.map((zone) => (
          <path
            key={`${zone.from}-${zone.to}`}
            d={arc(zone.from + 0.008, zone.to - 0.008, RADIUS)}
            fill="none"
            stroke={zone.color}
            strokeWidth="22"
            strokeLinecap="butt"
          />
        ))}
        <path d={arc(0.02, 0.98, RADIUS - 28)} fill="none" stroke="#C5D4E4" strokeWidth="2" strokeDasharray="2 5" />
        <line
          x1={baselineStart.x}
          y1={baselineStart.y}
          x2={baselineEnd.x}
          y2={baselineEnd.y}
          stroke="#8E9AAB"
          strokeWidth="3"
          strokeDasharray="8 6"
          strokeLinecap="butt"
        />
        <text
          x={baselineLabel.x}
          y={baselineLabel.y}
          fill="#5C6B7A"
          fontSize="11"
          textAnchor={baselineLabel.x < CX - 20 ? "end" : baselineLabel.x > CX + 20 ? "start" : "middle"}
        >
          <tspan x={baselineLabel.x} dy="0">
            Industry
          </tspan>
          <tspan x={baselineLabel.x} dy="1.15em">
            Baseline
          </tspan>
        </text>
        {tip ? (
          <line x1={CX} y1={CY} x2={tip.x} y2={tip.y} stroke="#5C6B7A" strokeWidth="5" strokeLinecap="round" />
        ) : null}
        <circle cx={CX} cy={CY} r="9" fill="#9AA6B2" />
        <circle cx={CX} cy={CY} r="4" fill="#ffffff" />
        <text x="28" y="176" fill="#4d6275" fontSize="12">
          0.000
        </text>
        <text x="292" y="176" textAnchor="end" fill="#4d6275" fontSize="12">
          1.000
        </text>
        {score !== null ? (
          <text x={CX} y="184" textAnchor="middle" fill="#16324f" fontSize="24" fontWeight="700" data-testid="gauge-value">
            {formatScore(score)}
          </text>
        ) : null}
      </svg>
      <p className="text-center text-sm text-muted">Higher is better.</p>
      <p className="mt-1 text-center text-sm text-muted">Industry average of similar models: not set yet.</p>
      {summary ? <Breakdown summary={summary} /> : null}
    </figure>
  );
}
