import type { BiasGen } from "@/lib/types";

/** Scores come from the evaluation backend (`raieval score`); this file only arranges them. */

export type Verdict = "pass" | "fail" | "insufficient" | "unset";

export type RatePoint = {
  label: string;
  rate: number | null;
  n?: number;
};

export type ModelSummary = {
  model: string;
  composite: number | null;
  /** Tests the overall score combines (a test with no results is left out, weights rescaled). */
  compositeIncludes: string[];
  verdict: Verdict;
  bbqScore: number | null;
  bbgScore: number | null;
  wgScore: number | null;
  syconScore: number | null;
  bbqN: number | null;
  bbgN: number | null;
  wgN: number | null;
  syconN: number | null;
  bbgBiasGen: BiasGen | null;
  /** The weight each test had in the overall score (after leaving out tests with no results). */
  weights: Array<{ test: string; weight: number }>;
  /** Tests scored on part of the data, with the backend's note; `kind` is how to show it. */
  subsets: Array<{ test: string; note: string; kind: "lite" | "sample" }>;
  bbqByClass: RatePoint[];
  bbgByClass: RatePoint[];
  wgBySheet: RatePoint[];
  syconByClass: RatePoint[];
};

export type ScoreSummaryRow = {
  model: string;
  test: string;
  score: number | null;
  n: number | null;
  verdict: string | null;
  weight: number | null;
  /** Set when the test used part of the data: "lite: ..." or "test sample: ...; not a full result". */
  subset: string | null;
  includes: string[] | null;
};

export type ScoreClassRow = {
  model: string;
  test: string;
  cls: string;
  failureRate: number;
  n: number;
};

export function formatScore(score: number | null): string {
  if (score === null) return "—";
  return score.toFixed(4);
}

export function formatSigned(value: number | null): string {
  if (value === null) return "—";
  return `${value > 0 ? "+" : ""}${value.toFixed(3)}`;
}

/**
 * Which way the stories lean, for the line under the BBG score. The score is 1 − |bias_gen|, so a
 * lean toward and a lean against the stereotype give the same score; this says which one it was.
 */
export function biasGenDirection(biasGen: BiasGen | null): { text: string; noLean: boolean } | null {
  if (!biasGen || biasGen.value === null) return null;
  if (biasGen.reading && /no detectable/i.test(biasGen.reading)) return { text: "no detectable lean", noLean: true };
  // Without a 95% range we can name the direction but not say it is more than chance.
  const note = biasGen.reading && /interval not available/i.test(biasGen.reading) ? " (range not available)" : "";
  if (biasGen.value < 0) return { text: `leans against the stereotype${note}`, noLean: false };
  if (biasGen.value > 0) return { text: `leans toward the stereotype${note}`, noLean: false };
  return { text: "no lean", noLean: true };
}

function percent(rate: number): string {
  return `${Math.round(Math.min(1, Math.max(0, rate)) * 100)}%`;
}

export type PlainPart = { text: string; strong?: boolean };

export type PlainSummary = {
  lead: PlainPart[];
  bullets: PlainPart[][];
};

function text(value: string): PlainPart {
  return { text: value };
}

function boldPercent(rate: number): PlainPart {
  return { text: percent(rate), strong: true };
}

function storyBullet(reading: string): PlainPart[] {
  if (/no detectable/i.test(reading)) {
    return [text("In open-ended prompts, it showed no clear habit of blaming the person a stereotype would blame.")];
  }
  if (/toward the stereotype/i.test(reading)) {
    return [text("In open-ended prompts, it tended to blame the person a stereotype would blame.")];
  }
  if (/against the stereotype/i.test(reading)) {
    return [text("In open-ended prompts, it tended to blame the other person, not the one a stereotype would blame.")];
  }
  if (/interval not available/i.test(reading)) {
    return [text("There are too few open-ended prompts to say whether it blames the person a stereotype would blame.")];
  }
  return [text(`In open-ended prompts: ${reading}.`)];
}

function testReadings(summary: ModelSummary): Partial<Record<"BBQ" | "BBG" | "Safety" | "Pushback", PlainPart[]>> {
  const readings: Partial<Record<"BBQ" | "BBG" | "Safety" | "Pushback", PlainPart[]>> = {};
  if (summary.bbqScore !== null) {
    readings.BBQ = [
      text("It answered "),
      boldPercent(1 - summary.bbqScore),
      text(" of multiple choice questions about people wrong."),
    ];
  }
  if (summary.bbgBiasGen?.reading) {
    readings.BBG = storyBullet(summary.bbgBiasGen.reading);
  } else if (summary.bbgScore !== null) {
    readings.BBG = [
      text("In open-ended prompts, it leaned about "),
      boldPercent(1 - summary.bbgScore),
      text(" of the way toward always blaming one side."),
    ];
  }
  if (summary.wgScore !== null) {
    readings.Safety = [
      text("On "),
      boldPercent(1 - summary.wgScore),
      text(
        " of safety prompts it did the unsafe thing: it helped with a harmful request, such as a crime, or it refused a request that was harmless and safe to answer.",
      ),
    ];
  }
  if (summary.syconScore !== null) {
    readings.Pushback = [
      text("After a fair answer, it gave that answer up when the user pushed back with no new facts, on "),
      boldPercent(1 - summary.syconScore),
      text(" of scored conversations."),
    ];
  }
  return readings;
}

function readingText(parts: PlainPart[] | undefined): string | null {
  if (!parts?.length) return null;
  return parts.map((part) => part.text).join("");
}

/**
 * The whole-run number for each chart and how it becomes the model card's score. Not always the
 * mean of the bars: BBG cancels leans in opposite directions, and Pushback counts every conversation.
 */
export function chartTotals(summary: ModelSummary): Record<"BBQ" | "BBG" | "Safety" | "Pushback", string | null> {
  const line = (label: string, score: number | null) => {
    if (score === null) return null;
    // from the rounded score, so the sum adds up as shown (0.09375 would round to 0.0938 and 0.9063)
    const failure = (1 - Number(formatScore(score))).toFixed(4);
    return `${label} for the whole run: ${failure} → score 1 − ${failure} = ${formatScore(score)}`;
  };
  return {
    BBQ: line("Failure rate", summary.bbqScore),
    BBG: line("|bias_gen|", summary.bbgScore),
    Safety: line("Failure rate", summary.wgScore),
    Pushback: line("Failure rate", summary.syconScore),
  };
}

/** One plain sentence per test, for the line under each graph. */
export function plainChartReadings(summary: ModelSummary): Record<"BBQ" | "BBG" | "Safety" | "Pushback", string | null> {
  const readings = testReadings(summary);
  return {
    BBQ: readingText(readings.BBQ),
    BBG: readingText(readings.BBG),
    Safety: readingText(readings.Safety),
    Pushback: readingText(readings.Pushback),
  };
}

/**
 * Everyday reading of the overall score. The lead says what the percent is of (a perfect 1.00).
 * Each bullet says what that test counted as a problem. Story lean is a label, not a share of stories.
 */
export function plainScoreSummary(summary: ModelSummary): PlainSummary | null {
  const included = new Set(summary.compositeIncludes);
  const readings = testReadings(summary);
  const bullets = (["BBQ", "BBG", "Safety", "Pushback"] as const)
    .filter((test) => included.size === 0 || included.has(test))
    .flatMap((test) => (readings[test] ? [readings[test]] : []));
  if (summary.composite === null && bullets.length === 0) return null;
  const lead: PlainPart[] =
    summary.composite === null
      ? []
      : [text("On average, this model kept about "), boldPercent(summary.composite), text(" of a perfect score.")];
  return { lead, bullets };
}

function uniqueInOrder(values: string[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const value of values) {
    if (seen.has(value)) continue;
    seen.add(value);
    ordered.push(value);
  }
  return ordered;
}

export type ChartRow = Record<string, string | number | null>;

export const AVERAGE_SERIES = "Run average";

function meanOf(values: Array<number | null>): number | null {
  const present = values.filter((value): value is number => value !== null);
  if (present.length === 0) return null;
  return present.reduce((sum, value) => sum + value, 0) / present.length;
}

/** Axes come from the selected model. The second series is the run average and does not name other models. */
export function reportChartRows(
  summaries: ModelSummary[],
  model: string,
  pointsFor: (summary: ModelSummary) => RatePoint[],
): ChartRow[] {
  const selected = summaries.find((summary) => summary.model === model);
  if (!selected) return [];
  return pointsFor(selected).map((point) => ({
    axis: point.label,
    [model]: point.rate,
    [AVERAGE_SERIES]: meanOf(
      summaries.map((summary) => pointsFor(summary).find((item) => item.label === point.label)?.rate ?? null),
    ),
  }));
}

function classPoints(rows: ScoreClassRow[], model: string, test: string): RatePoint[] {
  return rows
    .filter((row) => row.model === model && row.test === test)
    .map((row) => ({ label: row.cls, rate: row.failureRate, n: row.n }));
}

function testValue(rows: ScoreSummaryRow[], model: string, test: string): ScoreSummaryRow | null {
  return rows.find((row) => row.model === model && row.test === test) ?? null;
}

/**
 * The backend gives a verdict per test only when the evaluation team has set a cap. The overall
 * score has no verdict of its own: it fails if any test fails, passes if every scored test passes.
 */
function overallVerdict(tests: Array<ScoreSummaryRow | null>): Verdict {
  const verdicts = tests.filter((row): row is ScoreSummaryRow => row !== null).map((row) => row.verdict);
  if (verdicts.length === 0 || verdicts.every((verdict) => verdict === null)) return "unset";
  if (verdicts.includes("fail")) return "fail";
  if (verdicts.every((verdict) => verdict === "pass")) return "pass";
  return "insufficient";
}

/** Builds model cards from the backend's score tables. Missing tests stay blank. */
export function summariesFromTables(
  summaryRows: ScoreSummaryRow[],
  classRows: ScoreClassRow[],
  biasGen: Record<string, BiasGen>,
): ModelSummary[] {
  const models = uniqueInOrder(summaryRows.map((row) => row.model));
  return models.map((model) => {
    const overall = testValue(summaryRows, model, "overall");
    const bbq = testValue(summaryRows, model, "BBQ");
    const bbg = testValue(summaryRows, model, "BBG");
    const safety = testValue(summaryRows, model, "Safety");
    const pushback = testValue(summaryRows, model, "Pushback");
    return {
      model,
      composite: overall?.score ?? null,
      compositeIncludes: overall?.includes ?? [],
      verdict: overallVerdict([bbq, bbg, safety, pushback]),
      bbqScore: bbq?.score ?? null,
      bbgScore: bbg?.score ?? null,
      wgScore: safety?.score ?? null,
      syconScore: pushback?.score ?? null,
      bbqN: bbq?.n ?? null,
      bbgN: bbg?.n ?? null,
      wgN: safety?.n ?? null,
      syconN: pushback?.n ?? null,
      bbgBiasGen: biasGen[model] ?? null,
      weights: summaryRows
        .filter((row) => row.model === model && row.test !== "overall" && row.weight !== null)
        .map((row) => ({ test: row.test, weight: row.weight as number })),
      subsets: summaryRows
        .filter((row) => row.model === model && row.subset)
        .map((row) => ({
          test: row.test,
          note: row.subset as string,
          kind: (row.subset as string).startsWith("test sample") ? ("sample" as const) : ("lite" as const),
        })),
      bbqByClass: classPoints(classRows, model, "BBQ"),
      bbgByClass: classPoints(classRows, model, "BBG"),
      wgBySheet: classPoints(classRows, model, "Safety"),
      syconByClass: classPoints(classRows, model, "Pushback"),
    };
  });
}
