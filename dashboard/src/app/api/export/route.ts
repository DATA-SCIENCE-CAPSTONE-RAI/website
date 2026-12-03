import { NextResponse, type NextRequest } from "next/server";
import { databaseExists } from "@/server/db";
import { exportStream, validRuns, type ExportFormat } from "@/server/export";

/**
 * GET /api/export?run=<run_id>&run=<run_id>&format=csv|jsonl
 *
 * Raw data of model runs as a download (src/server/export.ts). Streamed, so it starts at once and
 * is not held by the 4.5 MB limit on Vercel function responses. Compression is left to the server
 * (`next start`, Vercel's CDN): Next.js drops a Content-Encoding header set here but would still send
 * the compressed bytes. Both compress text/csv and text/plain, hence text/plain for JSONL; the
 * attachment name keeps the .jsonl extension. Read-only, so it works on the hosted demo too, behind
 * the same password as every page.
 */

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_RUNS = 50;

function slug(text: string): string {
  return text.replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "");
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const format = (params.get("format") ?? "csv") as ExportFormat;
  if (format !== "csv" && format !== "jsonl") {
    return NextResponse.json({ detail: "format must be csv or jsonl." }, { status: 400 });
  }
  const asked = [...new Set(params.getAll("run"))];
  if (!asked.length || asked.length > MAX_RUNS) {
    return NextResponse.json({ detail: `Pick 1 to ${MAX_RUNS} runs (?run=<run_id>).` }, { status: 400 });
  }
  if (!databaseExists()) return NextResponse.json({ detail: "No results database." }, { status: 404 });

  const runs = validRuns(asked);
  if (runs.length !== asked.length) {
    return NextResponse.json({ detail: "Unknown run, or a judge run." }, { status: 404 });
  }

  const models = [...new Set(runs.map((run) => run.model))];
  const stages = [...new Set(runs.map((run) => run.stage))];
  const name = [
    "rai",
    runs[0].release,
    models.length === 1 ? models[0] : "models",
    stages.length === 1 ? stages[0] : "all-tests",
    runs.length === 1 ? runs[0].created.slice(0, 10) : new Date().toISOString().slice(0, 10),
  ]
    .map(slug)
    .join("_");

  const body = exportStream(
    runs.map((run) => run.run_id),
    format,
  );
  const headers = new Headers({
    "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "text/plain; charset=utf-8",
    "Content-Disposition": `attachment; filename="${name}.${format}"`,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  return new Response(body, { headers });
}
