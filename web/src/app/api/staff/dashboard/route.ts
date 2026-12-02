import { humanOrFallback, readJson, bodyLimits } from "@/lib/http";
import { currentStaff, sameOrigin } from "@/lib/staff-auth";
import { savePlan } from "@/lib/dashboard-db";

export const runtime = "nodejs";

/** П17: план месяца — только владелец; оператору раздел денег не отвечает (404). */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const actor = await currentStaff();
  if (!actor) return new Response(null, { status: 401 });
  if (actor.role !== "owner") return new Response(null, { status: 404 });
  try {
    const body = await readJson(request, bodyLimits.action);
    if (body?.action === "plan") { await savePlan(actor, body); return Response.json({ ok: true }); }
    return new Response(null, { status: 400 });
  } catch (error) { return Response.json({ message: humanOrFallback(error, "Не удалось сохранить") }, { status: 400 }); }
}
