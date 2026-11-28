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

export function promptsForAxis(
  benchmark: BenchmarkName,
  axis: string,
  model: string,
  replies: Reply[],
): { flagged: PromptCard[]; flaggedTotal: number } {
  const flaggedRows = replies.filter(
    (row) => row.model === model && row.test === benchmark && row.cls === axis && row.result && row.result !== "pass",
  );
  return {
    flagged: flaggedRows.map(card),
    // the page gets a capped number of examples; this is the real count
    flaggedTotal: flaggedRows[0]?.groupTotal ?? 0,
  };
}
