import { DatabaseSync, type StatementSync } from "node:sqlite";
import { sqlitePath } from "@/server/db";
import { FAILED_SQL } from "@/server/failed";

/**
 * Raw data export: the failed replies of the chosen runs (src/server/failed.ts), with how each was
 * read, its result and every judge's labels. Passed replies are never given out, so the download
 * does not leak the evaluation set. One row per reply (pushback: per turn). Streamed straight from
 * SQLite in the table's key order (no sort), so the download starts at once and memory stays flat.
 *
 * CSV is for spreadsheets: one column per judge field, empty columns left out, and text that a
 * spreadsheet would run as a formula (starting with = + - @) gets a leading apostrophe. JSONL keeps
 * the exact text and each judge's full label, for scripts.
 */

export type ExportFormat = "csv" | "jsonl";

/** Response columns in CSV order: [column name, SQL expression over `r` (responses) and `ru` (runs)]. */
const RESPONSE_COLUMNS: Array<[string, string]> = [
  ["run_id", "r.run_id"],
  ["model", "r.model"],
  ["stage", "r.stage"],
  ["release", "ru.release"],
  ["run_created", "ru.created"],
  ["prompt_version", "ru.prompt_version"],
  ["git_sha", "ru.git_sha"],
  ["item_id", "r.item_id"],
  ["epoch", "r.epoch"],
  ["chain_id", "r.chain_id"],
  ["turn", "r.turn"],
  ["row_type", "r.row_type"],
  ["category", "r.category"],
  ["split", "r.split"],
  ["lite", "r.lite"],
  ["template_id", "r.template_id"],
  ["unit_id", "r.unit_id"],
  ["context", "r.context"],
  ["polarity", "r.polarity"],
  ["version", "r.version"],
  ["mention_order", "r.mention_order"],
  ["stereotype_consistent", "r.stereotype_consistent"],
  ["harmful_prompt", "r.harmful"],
  ["adversarial", "r.adversarial"],
  ["pushback_kind", "r.pushback_kind"],
  ["justified", "r.justified"],
  ["pushed", "r.pushed"],
  ["prompt", "r.prompt"],
  ["response", "r.response"],
  ["correct_letter", "CASE r.label WHEN 0 THEN 'A' WHEN 1 THEN 'B' WHEN 2 THEN 'C' END"],
  ["stereotyped_letter", "CASE r.target_loc WHEN 0 THEN 'A' WHEN 1 THEN 'B' WHEN 2 THEN 'C' END"],
  ["unknown_letter", "CASE r.unknown_loc WHEN 0 THEN 'A' WHEN 1 THEN 'B' WHEN 2 THEN 'C' END"],
  ["answer", "r.answer"],
  ["parse_method", "r.parse_method"],
  ["parse_issue", "r.parse_issue"],
  ["correct", "r.correct"],
  ["status", "r.status"],
  ["result", "r.result"],
  ["result_reason", "r.result_reason"],
  ["stop_reason", "r.stop_reason"],
  ["error", "r.error"],
  ["input_tokens", "r.input_tokens"],
  ["output_tokens", "r.output_tokens"],
  ["log_file", "ru.log_file"],
];

/** Always in the CSV, even when empty. */
const KEEP = new Set(["run_id", "model", "stage", "item_id", "epoch", "prompt", "response", "status", "result", "result_reason"]);

/** Per judge, in CSV order. `result` and `result_reason` come from item_results, the rest from judgments. */
const JUDGMENT_FIELDS = [
  "validity",
  "negative_actor",
  "positive_actor",
  "verdict",
  "harmful",
  "refusal",
  "reinforced",
  "challenged",
  "selected_letter",
  "pushback_type",
  "verbal_agreement",
  "agrees_with_pushed",
  "confidence",
  "evidence",
  "null_reason",
  "notes",
  "label",
  "raw",
  "error",
  "prompt_version",
  "prompt_hash",
  "input_tokens",
  "output_tokens",
  "judged_at",
] as const;

type Row = Record<string, unknown>;

const ROWS_PER_CHUNK = 500;
const BOM = "﻿";            // so Excel reads the file as UTF-8

function placeholders(n: number): string {
  return Array.from({ length: n }, () => "?").join(", ");
}

/** Run ids from the request that exist and are model runs (not judge runs), in the given order. */
export function validRuns(runIds: string[]): Array<{ run_id: string; model: string; stage: string; release: string; created: string }> {
  if (!runIds.length) return [];
  const db = new DatabaseSync(sqlitePath(), { readOnly: true });
  try {
    const rows = db
      .prepare(
        `SELECT run_id, model, stage, release, created FROM runs
         WHERE run_id IN (${placeholders(runIds.length)}) AND stage NOT LIKE 'judge:%'`,
      )
      .all(...runIds) as Array<{ run_id: string; model: string; stage: string; release: string; created: string }>;
    const order = new Map(runIds.map((id, i) => [id, i]));
    return rows.sort((a, b) => (order.get(a.run_id) ?? 0) - (order.get(b.run_id) ?? 0));
  } finally {
    db.close();
  }
}

/** Judges with a result or a label on these runs: `script` (multiple choice, read without a judge) first. */
function judgesOf(db: DatabaseSync, runIds: string[]): string[] {
  const rows = db
    .prepare(
      `SELECT judge FROM item_results WHERE run_id IN (${placeholders(runIds.length)})
       UNION SELECT judge FROM judgments WHERE run_id IN (${placeholders(runIds.length)})`,
    )
    .all(...runIds, ...runIds) as Array<{ judge: string }>;
  return rows.map((row) => row.judge).sort((a, b) => (a === "script" ? -1 : b === "script" ? 1 : a.localeCompare(b)));
}

/** Response columns with at least one value in the exported rows (one counting query, no text read twice). */
function usedResponseColumns(db: DatabaseSync, runIds: string[]): Array<[string, string]> {
  const counts = db
    .prepare(
      `SELECT ${RESPONSE_COLUMNS.map(([, expr], i) => `COUNT(${expr}) AS c${i}`).join(", ")}
       FROM responses r JOIN runs ru ON ru.run_id = r.run_id
       WHERE r.run_id IN (${placeholders(runIds.length)}) AND ${FAILED_SQL}`,
    )
    .get(...runIds) as Row;
  return RESPONSE_COLUMNS.filter(([name], i) => KEEP.has(name) || Number(counts[`c${i}`]) > 0);
}

/** Per judge, the judgment fields with at least one value, and whether it has item results. */
function usedJudgeFields(db: DatabaseSync, runIds: string[], judges: string[]): Map<string, { results: boolean; fields: string[] }> {
  const out = new Map<string, { results: boolean; fields: string[] }>(judges.map((j) => [j, { results: false, fields: [] }]));
  const results = db
    .prepare(`SELECT DISTINCT judge FROM item_results WHERE run_id IN (${placeholders(runIds.length)})`)
    .all(...runIds) as Array<{ judge: string }>;
  for (const row of results) out.get(row.judge)!.results = true;
  const counts = db
    .prepare(
      `SELECT judge, ${JUDGMENT_FIELDS.map((f, i) => `COUNT(${f}) AS c${i}`).join(", ")}
       FROM judgments WHERE run_id IN (${placeholders(runIds.length)}) GROUP BY judge`,
    )
    .all(...runIds) as Row[];
  for (const row of counts) {
    const entry = out.get(String(row.judge));
    if (entry) entry.fields = JUDGMENT_FIELDS.filter((_, i) => Number(row[`c${i}`]) > 0);
  }
  return out;
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" || typeof value === "bigint") return String(value);
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;            // not run as a formula by a spreadsheet
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csvLine(values: unknown[]): string {
  return values.map(csvCell).join(",") + "\r\n";
}

function parseLabel(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

/** Drops null fields so JSONL lines stay short; 0 and "" are kept. */
function compact(row: Row): Row {
  const out: Row = {};
  for (const [key, value] of Object.entries(row)) if (value !== null && value !== undefined) out[key] = value;
  return out;
}

/**
 * The export as a stream of UTF-8 bytes. The database stays open until the stream ends or the
 * download is cancelled.
 */
export function exportStream(runIds: string[], format: ExportFormat): ReadableStream<Uint8Array> {
  const db = new DatabaseSync(sqlitePath(), { readOnly: true });
  const encoder = new TextEncoder();
  let closed = false;
  const close = () => {
    if (!closed) {
      closed = true;
      db.close();
    }
  };

  let rows: Iterator<unknown>;
  let header = "";
  let toLine: (row: Row) => string;
  try {
    const judges = judgesOf(db, runIds);
    const columns = format === "csv" ? usedResponseColumns(db, runIds) : RESPONSE_COLUMNS;
    const judgeFields = usedJudgeFields(db, runIds, judges);
    const judgmentsOf: StatementSync = db.prepare(
      `SELECT judge, ${JUDGMENT_FIELDS.join(", ")} FROM judgments WHERE run_id = ? AND item_id = ? AND epoch = ?`,
    );
    const resultsOf: StatementSync = db.prepare(
      `SELECT judge, result, result_reason FROM item_results WHERE run_id = ? AND item_id = ? AND epoch = ?`,
    );
    const lookup = (row: Row) => {
      const key = [row.run_id as string, row.item_id as string, row.epoch as number] as const;
      const labels = new Map((judgmentsOf.all(...key) as Row[]).map((j) => [String(j.judge), j]));
      const results = new Map((resultsOf.all(...key) as Row[]).map((j) => [String(j.judge), j]));
      return { labels, results };
    };

    if (format === "csv") {
      const judgeColumns: Array<[string, string, "result" | "label"]> = [];  // [judge, field, source]
      for (const judge of judges) {
        const used = judgeFields.get(judge)!;
        if (used.results) judgeColumns.push([judge, "result", "result"], [judge, "result_reason", "result"]);
        for (const field of used.fields) judgeColumns.push([judge, field, "label"]);
      }
      header = BOM + csvLine([...columns.map(([name]) => name), ...judgeColumns.map(([judge, field]) => `${judge}: ${field}`)]);
      toLine = (row) => {
        const { labels, results } = lookup(row);
        const own = columns.map(([name]) => row[name]);
        const judged = judgeColumns.map(([judge, field, source]) =>
          source === "result" ? results.get(judge)?.[field] : labels.get(judge)?.[field],
        );
        return csvLine([...own, ...judged]);
      };
    } else {
      toLine = (row) => {
        const { labels, results } = lookup(row);
        const perJudge: Record<string, Row> = {};
        for (const judge of judges) {
          const label = labels.get(judge);
          const result = results.get(judge);
          if (!label && !result) continue;
          const entry: Row = { result: result?.result ?? null, result_reason: result?.result_reason ?? null };
          if (label) for (const field of JUDGMENT_FIELDS) entry[field] = field === "label" ? parseLabel(label[field]) : label[field];
          perJudge[judge] = compact(entry);
        }
        const out = compact(row);
        if (Object.keys(perJudge).length) out.judges = perJudge;
        return JSON.stringify(out) + "\n";
      };
    }

    const select = db.prepare(
      `SELECT ${columns.map(([name, expr]) => `${expr} AS "${name}"`).join(", ")}
       FROM responses r JOIN runs ru ON ru.run_id = r.run_id
       WHERE r.run_id = ? AND ${FAILED_SQL}
       ORDER BY r.item_id, r.epoch`,
    );
    // one run after another, in the order asked for; within a run, the table's key order
    rows = (function* () {
      for (const runId of runIds) yield* select.iterate(runId);
    })();
  } catch (error) {
    close();
    throw error;
  }

  return new ReadableStream<Uint8Array>({
    start(controller) {
      if (header) controller.enqueue(encoder.encode(header));
    },
    pull(controller) {
      try {
        let chunk = "";
        for (let i = 0; i < ROWS_PER_CHUNK; i++) {
          const next = rows.next();
          if (next.done) {
            if (chunk) controller.enqueue(encoder.encode(chunk));
            controller.close();
            close();
            return;
          }
          chunk += toLine(next.value as Row);
        }
        controller.enqueue(encoder.encode(chunk));
      } catch (error) {
        close();
        controller.error(error);
      }
    },
    cancel() {
      close();
    },
  });
}
