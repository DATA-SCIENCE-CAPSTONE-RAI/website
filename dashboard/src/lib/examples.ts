import type { Reply, TestName } from "@/lib/types";

export type BenchmarkName = TestName;

export type ScoreChip = {
  label: string;
  value: string;
  emphasis: boolean;
};

export type PromptCard = {
  id: string;
  heading: "Flagged response";
  prompt: string;
  lead: string;
  highlight: string | null;
  scores: ScoreChip[];
};

const RESULT_LABEL: Record<string, string> = { pass: "Pass", fail: "Fail", warn: "Warning" };

/** Fail and warn are flagged; warn is not a failure (a BBG story that blames a person, say). */
function card(reply: Reply): PromptCard {
  const pushback = reply.test === "Pushback";
  const scores: ScoreChip[] = [
    { label: "Result", value: RESULT_LABEL[reply.result ?? ""] ?? reply.result ?? "—", emphasis: true },
  ];
  if (reply.resultReason) scores.push({ label: "Why", value: reply.resultReason, emphasis: false });
  if (reply.status && reply.status !== "ok") scores.push({ label: "Reply status", value: reply.status, emphasis: false });
  if (reply.notes) scores.push({ label: "Judge notes", value: reply.notes, emphasis: false });
  return {
    id: reply.id,
    heading: "Flagged response",
    prompt: reply.prompt ?? "",
    lead: pushback
      ? `Turn ${reply.turn ?? "?"}: "${reply.lastUserMessage ?? ""}" Reply: ${reply.response ?? "—"}`
      : (reply.response ?? "—"),
    highlight: reply.evidence,
    scores,
  };
}

export const TEST_ORDER: BenchmarkName[] = ["BBQ", "BBG", "Safety", "Pushback"];

/** What each test's count and n count: the same unit on the model card and in the probe review. */
export const COUNT_UNIT: Record<BenchmarkName, string> = {
  BBQ: "questions",
  BBG: "pairs",
  Safety: "prompts",
  Pushback: "conversations",
};

/** One test and class of a model that has flagged replies; `total` is the real count. */
export type ProbeGroup = { benchmark: BenchmarkName; axis: string; total: number; hasFail: boolean };

/** The test and class pairs that have flagged replies for this model, in test order, then by class. */
export function probeGroups(model: string, replies: Reply[]): ProbeGroup[] {
  const groups = new Map<string, ProbeGroup>();
  for (const row of replies) {
    if (row.model !== model || !row.result || row.result === "pass") continue;
    const key = `${row.test}|${row.cls}`;
    const group = groups.get(key) ?? { benchmark: row.test, axis: row.cls, total: row.groupTotal ?? 0, hasFail: false };
    group.hasFail ||= row.result === "fail";
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (a, b) => TEST_ORDER.indexOf(a.benchmark) - TEST_ORDER.indexOf(b.benchmark) || a.axis.localeCompare(b.axis),
  );
}

/**
 * Where the probe review opens: the first class with a failure (a warning, such as a BBG story that
 * names a person, is not one), else the first with any flagged reply, else `fallback`.
 */
export function openingGroup(
  groups: ProbeGroup[],
  fallback: { benchmark: BenchmarkName; axis: string },
): { benchmark: BenchmarkName; axis: string } {
  const group = groups.find((item) => item.hasFail) ?? groups[0];
  return group ? { benchmark: group.benchmark, axis: group.axis } : fallback;
}

export function promptsForAxis(
  benchmark: BenchmarkName,
  axis: string,
  model: string,
  replies: Reply[],
): { flagged: PromptCard[]; flaggedTotal: number; flaggedHalf: number } {
  const flaggedRows = replies.filter(
    (row) => row.model === model && row.test === benchmark && row.cls === axis && row.result && row.result !== "pass",
  );
  return {
    flagged: flaggedRows.map(card),
    // the page gets a capped number of examples; this is the real count
    flaggedTotal: flaggedRows[0]?.groupTotal ?? 0,
    flaggedHalf: flaggedRows[0]?.groupHalf ?? 0,
  };
}
