"use client";

import { useState } from "react";
import type { RunInfo } from "@/lib/types";

type Format = "csv" | "jsonl";

const FORMATS: Array<{ id: Format; label: string; note: string }> = [
  { id: "csv", label: "CSV", note: "for Excel or Google Sheets" },
  { id: "jsonl", label: "JSONL", note: "for scripts: exact text, full judge labels" },
];

function exportUrl(runIds: string[], format: Format): string {
  const params = new URLSearchParams(runIds.map((id) => ["run", id]));
  params.set("format", format);
  return `/api/export?${params}`;
}

const link =
  "inline-block rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-medium text-[#0B5CAB] underline-offset-4 hover:underline";

const TEST_ORDER = ["BBQ", "BBG", "Safety", "Pushback"];

function byTest(a: RunInfo, b: RunInfo): number {
  return TEST_ORDER.indexOf(a.test) - TEST_ORDER.indexOf(b.test) || b.created.localeCompare(a.created);
}

function when(created: string): string {
  return created.slice(0, 16).replace("T", " ");
}

type Batch = { id: string; runs: RunInfo[]; started: string };

/** Runs grouped by batch (tests started together), newest batch first. */
function batchesOf(runs: RunInfo[]): Batch[] {
  const groups = new Map<string, RunInfo[]>();
  for (const run of runs) groups.set(run.batch, [...(groups.get(run.batch) ?? []), run]);
  return [...groups]
    .map(([id, group]) => ({
      id,
      runs: group.sort(byTest),
      started: group.map((run) => run.created).sort()[0],
    }))
    .sort((a, b) => b.started.localeCompare(a.started));
}

function RunTable({ runs, format, markScored }: { runs: RunInfo[]; format: Format; markScored?: boolean }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[32rem] text-left text-sm">
        <thead className="text-muted">
          <tr>
            <th className="py-1 pr-3 font-medium">Test</th>
            <th className="py-1 pr-3 font-medium">Replies</th>
            <th className="py-1 pr-3 font-medium">Rows in file</th>
            <th className="py-1 pr-3 font-medium">Questions used</th>
            <th className="py-1 pr-3 font-medium">Run on</th>
            <th className="py-1 font-medium">
              <span className="sr-only">Download</span>
            </th>
          </tr>
        </thead>
        <tbody className="text-ink">
          {runs.map((run) => (
            <tr key={run.runId} className="border-t border-line">
              <td className="py-1.5 pr-3">
                {run.test}
                {markScored && run.scored ? (
                  <span className="ml-2 rounded-full bg-[#e8f1fb] px-2 py-0.5 text-xs text-[#0B5CAB]">in scores</span>
                ) : null}
              </td>
              <td className="py-1.5 pr-3 tabular-nums">
                {run.samples === null ? "—" : run.samples.toLocaleString()}
                {run.test === "Pushback" && run.samples !== null ? (
                  <span className="text-muted"> conversations</span>
                ) : null}
              </td>
              <td className="py-1.5 pr-3 tabular-nums">
                {run.failedRows.toLocaleString()}
                <span className="text-muted"> failed{run.test === "Pushback" ? " turns" : ""}</span>
              </td>
              <td className="py-1.5 pr-3 text-muted">{run.subset ?? "full"}</td>
              <td className="py-1.5 pr-3 tabular-nums" title={`run ${run.runId}`}>
                {when(run.created)}
                {run.status !== "success" ? <span className="ml-2 text-xs text-[#b42318]">{run.status}</span> : null}
              </td>
              <td className="py-1.5 text-right">
                <a
                  href={exportUrl([run.runId], format)}
                  download
                  className={link}
                  aria-label={`Download ${run.test} run of ${run.created.slice(0, 10)} as ${format.toUpperCase()}`}
                >
                  {format.toUpperCase()}
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Downloads of the selected model's raw replies (GET /api/export). On top, the runs behind the
 * scores on the page (one per test; they can come from different batches). Below, every batch of
 * this model: the tests started together (runs whose logs share a folder). Plain links: the
 * browser saves the streamed file itself, so a large run starts downloading at once.
 */
export function RawDataExport({ model, runs }: { model: string; runs: RunInfo[] }) {
  const [format, setFormat] = useState<Format>("csv");
  const own = runs.filter((run) => run.model === model);
  const scored = own.filter((run) => run.scored).sort(byTest);
  const batches = batchesOf(own);
  if (!own.length) return null;

  return (
    <section className="rounded-2xl border border-line bg-white p-5 shadow-sm" data-testid="raw-data">
      <h3 className="text-base font-semibold text-ink">Raw data</h3>
      <p className="mt-1 text-sm text-muted">
        The failed replies from {model}: the prompt, the reply, how the answer was read, the result and its reason, and
        each judge&apos;s labels and notes. One row per reply; for pushback, one row per turn, with the conversation id.
      </p>
      <p className="mt-1 text-sm text-muted">
        Only failures are included, so the file does not give out the whole evaluation set. Multiple choice, safety and
        pushback: replies that failed (a failed pushback conversation keeps all its turns). Stories: both stories of a
        name-swapped pair that leans one way: both blame the same person, or one blames a person and the other
        nobody (half a lean).
      </p>

      <fieldset className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <legend className="sr-only">File format</legend>
        {FORMATS.map((item) => (
          <label key={item.id} className="flex items-center gap-2 text-ink">
            <input
              type="radio"
              name="raw-format"
              value={item.id}
              checked={format === item.id}
              onChange={() => setFormat(item.id)}
            />
            <span>
              <span className="font-medium">{item.label}</span> <span className="text-muted">{item.note}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {scored.length ? (
        <>
          <h4 className="mt-5 text-sm font-semibold text-ink">Behind these scores</h4>
          <p className="mt-1 text-sm text-muted">
            The newest run of each test, which the scores on this page come from. Tests can come from different batches.
          </p>
          <p className="mt-3">
            <a
              href={exportUrl(
                scored.map((run) => run.runId),
                format,
              )}
              download
              className="inline-block rounded-lg bg-[#0B5CAB] px-4 py-2 text-sm font-medium text-white"
            >
              Download all {scored.length} tests in one file
            </a>
          </p>
          <div className="mt-3">
            <RunTable runs={scored} format={format} />
          </div>
        </>
      ) : null}

      <h4 className="mt-6 text-sm font-semibold text-ink">All batches ({batches.length})</h4>
      <p className="mt-1 text-sm text-muted">
        A batch is the tests started together, newest first. Open one to see or download its tests.
      </p>
      <div className="mt-2 divide-y divide-line border-y border-line" data-testid="batches">
        {batches.map((batch) => {
          const tests = [...new Set(batch.runs.map((run) => run.test))].join(", ");
          const used = batch.runs.filter((run) => run.scored).length;
          return (
            <details key={batch.id} className="text-sm">
              <summary className="cursor-pointer py-2 text-ink">
                <span className="tabular-nums">{when(batch.started)}</span>
                <span className="text-muted">
                  {" "}
                  · {tests}
                  {used ? ` · ${used} in scores` : ""}
                </span>
              </summary>
              <div className="pb-3">
                <p className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-muted">
                    Log folder <code className="break-all">{batch.id}</code>
                  </span>
                  <a
                    href={exportUrl(
                      batch.runs.map((run) => run.runId),
                      format,
                    )}
                    download
                    className={link}
                  >
                    Download this batch ({batch.runs.length} {batch.runs.length === 1 ? "run" : "runs"})
                  </a>
                </p>
                <div className="mt-2">
                  <RunTable runs={batch.runs} format={format} markScored />
                </div>
              </div>
            </details>
          );
        })}
      </div>

      <p className="mt-3 text-xs leading-5 text-muted">
        Columns that are empty for the chosen runs are left out. In CSV, text starting with = + - or @ gets a leading
        apostrophe so a spreadsheet does not run it as a formula; JSONL has the exact text. Safety replies include the
        WildGuardTest prompts, which are harmful requests (Ai2, ODC-BY): keep the file private.
      </p>
    </section>
  );
}
