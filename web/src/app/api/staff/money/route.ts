import { cookies } from "next/headers";
import { bodyLimits, humanOrFallback, readJson } from "@/lib/http";
import { cookieName, sameOrigin } from "@/lib/staff-auth";
import { session } from "@/lib/staff-db";
import { expenseHistory, listExpenses, saveExpense, voidExpense } from "@/lib/money-db";

export const runtime = "nodejs";

/**
 * П12: расходы и деньги. Только владелец: оператор получает 404, как и на страницах раздела,
 * — по ответу нельзя понять даже, что такой раздел есть.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const actor = await session((await cookies()).get(cookieName)?.value);
  if (!actor) return new Response(null, { status: 401 });
  if (actor.role !== "owner") return new Response(null, { status: 404 });
  const body = await readJson(request, bodyLimits.form).catch(() => null);
  if (!body || typeof body !== "object") return new Response(null, { status: 400 });
  const json = (data: unknown) => Response.json(data, { headers: { "Cache-Control": "no-store" } });
  try {
    switch (body.action) {
      case "save-expense": return json({ ok: true, id: await saveExpense(actor, body) });
      case "void-expense": await voidExpense(actor, Number(body.id), body.version); return json({ ok: true });
      case "expense-history": return json({ ok: true, history: await expenseHistory(Number(body.id)) });
      case "donor-expenses": return json({ ok: true, expenses: await listExpenses({ donorId: String(body.donorId ?? "") }) });
      default: return new Response(null, { status: 400 });
    }
  } catch (error) {
    return Response.json({ message: humanOrFallback(error, "Не удалось сохранить") }, { status: 400 });
  }
}
