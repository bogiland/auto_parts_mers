import { perfCounters } from "@/lib/db";

/**
 * Замер П10–П11: сколько запросов к базе сделал сервер с прошлого обращения. Отвечает только
 * при NAA_PERF=1 (локальный замер), иначе 404 — на проде этой страницы нет.
 */
export async function GET() {
  if (process.env.NAA_PERF !== "1") return new Response(null, { status: 404 });
  const counters = perfCounters();
  const result = { queries: counters.queries, rows: counters.rows };
  counters.queries = 0;
  counters.rows = 0;
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
