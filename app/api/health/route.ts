import { connection } from "next/server";
import { COMMIT_SHA } from "@/lib/build-info";
import { getDb } from "@/lib/db";
import { logServerError } from "@/lib/log";

/**
 * GET /api/health (Lab 10) - deployment acceptance and diagnosis.
 *   200 { status: "ok", commit, region, dbLatencyMs }   database answered `SELECT 1`
 *   503 { status: "degraded", commit, region }           database unreachable (details only in the log)
 * Never returns connection details, the database host or error messages. Read on every request.
 */
export async function GET() {
  await connection();
  const base = { commit: COMMIT_SHA, region: process.env.VERCEL_REGION ?? "local" };
  const headers = { "cache-control": "no-store" };
  const started = performance.now();
  try {
    await getDb().$queryRaw`SELECT 1`;
  } catch (error) {
    logServerError("health.database", error);
    return Response.json({ status: "degraded", ...base }, { status: 503, headers });
  }
  return Response.json({ status: "ok", ...base, dbLatencyMs: Math.round(performance.now() - started) }, { headers });
}
