import { bodyFailure, bodyLimits, humanOrFallback, readJson } from "@/lib/http";
import { cookies } from "next/headers";
import { cookieName, sameOrigin } from "@/lib/staff-auth";
import { session } from "@/lib/staff-db";
import { addPart, findDuplicate, partById, saveDonor, setPartHidden, setPartPhotos, setPartPrice, updatePart } from "@/lib/parts-db";
import { listStockMoves, sellOffline, undoStockMove } from "@/lib/orders-db";
import { addFitment, fitmentsOf, removeFitment } from "@/lib/attributes-db";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const actor = (await session((await cookies()).get(cookieName)?.value));
  if (!actor) return new Response(null, { status: 401 });
  const body = await readJson(request, bodyLimits.gallery).catch(() => null);
  if (!body || typeof body !== "object") return new Response(null, { status: 400 });
  const json = (data: unknown) => Response.json(data, { headers: { "Cache-Control": "no-store" } });
  try {
    switch (body.action) {
      case "save-donor": return json({ ok: true, id: (await saveDonor(actor, body)) });
      case "add-part": return json({ ok: true, ...(await addPart(actor, body)) });
      case "update-part": (await updatePart(actor, body)); break;
      case "part-photos": return json({ ok: true, photos: (await setPartPhotos(actor, String(body.id), body.photos)) });
      case "part-hidden": (await setPartHidden(actor, String(body.id), body.hidden !== false)); break;
      case "part-price": (await setPartPrice(actor, String(body.id), Number(body.price))); break;
      // П12: продажа офлайн пишет и склад, и деньги; в ответе — запись для плашки «Отменить» (5 минут).
      case "sell-offline": return json({ ok: true, ...(await sellOffline(actor, String(body.id), body.price)) });
      case "undo-move": return json({ ok: true, ...(await undoStockMove(actor, Number(body.id))) });
      case "stock-moves": return json({ ok: true, moves: (await listStockMoves(typeof body.id === "string" ? body.id : undefined)) });
      case "check-duplicate": return json({ ok: true, duplicate: (await findDuplicate(String(body.donorId ?? ""), String(body.partTypeId ?? ""), String(body.side ?? ""))) });
      case "fitments": return json({ ok: true, fitments: await fitmentsOf(String(body.id ?? "")) });
      // П11: список деталей отдаёт только строки; всё для правки — по запросу, когда деталь открыта.
      case "part-detail": return json({ ok: true, part: await partById(String(body.id ?? "")) });
      case "add-fitment": (await addFitment(actor, String(body.id ?? ""), body)); break;
      case "remove-fitment": (await removeFitment(actor, Number(body.id))); break;
      default: return new Response(null, { status: 400 });
    }
    return json({ ok: true });
  } catch (error) {
    return Response.json({ message: humanOrFallback(error, "Не удалось сохранить") }, { status: 400 });
  }
}
