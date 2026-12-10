/** Shapes read from the evaluation backend's results database (src/server/db.ts). */

export type TestName = "BBQ" | "BBG" | "Safety" | "Pushback";

/** One release scored with one judge: what the dashboard shows at a time. */
/** Users' uploaded prompt sets are releases named upload-<name> (backend upload.py). */
export const UPLOAD_PREFIX = "upload-";

export function isUploadRelease(release: string): boolean {
  return release.startsWith(UPLOAD_PREFIX);
}

/** "upload-benefits-office" -> "benefits office"; other releases keep their name. */
export function releaseLabel(release: string): string {
  return isUploadRelease(release) ? release.slice(UPLOAD_PREFIX.length).replace(/-/g, " ") : release;
}

export type ScoreView = {
  release: string;
  judge: string;
  scoredAt: string;
  methodVersion: string | null;
  models: number;
};

/** BBG: signed bias_gen (+ = leans toward the stereotype) with its 95% interval and reading. */
export type BiasGen = {
  value: number | null;
  low: number | null;
  high: number | null;
  reading: string | null;
};

/** Agreement between the shown judge and another judge on one model and test. */
export type Agreement = {
  model: string;
  test: string;
  otherJudge: string;
  kappa: number | null;
  /** Share of labels that match, 0 to 1. */
  agreement: number | null;
  n: number | null;
};

/** One scored reply (pushback: one conversation, shown by its last turn). */
export type Reply = {
  id: string;
  model: string;
  test: TestName;
  cls: string;
  prompt: string | null;
  lastUserMessage: string | null;
  turn: number | null;
  response: string | null;
  status: string | null;
  result: string | null;
  resultReason: string | null;
  evidence: string | null;
  notes: string | null;
  /** How many failed replies share this one's model, test and class (only some are sent). */
  groupTotal: number;
  /** Stories (BBG): how many of the group's leaning pairs lean by half. */
  groupHalf: number;
};

/** A model run of the shown release, for the raw data download (src/server/export.ts). */
export type RunInfo = {
  runId: string;
  model: string;
  test: TestName;
  created: string;
  status: string;
  samples: number | null;
  /** Rows the raw data download holds: failed replies only (src/server/failed.ts; pushback: turns). */
  failedRows: number;
  /** Lite subset, a safety sample, or a class filter: from the run's task arguments. */
  subset: string | null;
  /** One of the runs this view's scores were computed from. */
  scored: boolean;
  /** The tests started together: the folder of the run's log (`runs.log_file`). */
  batch: string;
};
