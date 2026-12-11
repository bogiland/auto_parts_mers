import { bodyFailure, bodyLimits, humanOrFallback, readJson } from "@/lib/http";
import { cookies } from "next/headers";
import { cookieName, sameOrigin } from "@/lib/staff-auth";
import { session } from "@/lib/staff-db";
import { addPart, donorCostRows, findDuplicate, partById, partMoney, priceHint, saveDonor, saveDonorCosts, setPartHidden, setPartLocation, stockCodeOwner, setPartPhotos, setPartPrice, updatePart } from "@/lib/parts-db";
import { listStockMoves, sellOffline, undoStockMove } from "@/lib/orders-db";
import { addFitment, fitmentsOf, removeFitment } from "@/lib/attributes-db";
import { listBrands, listPartTypes, saveBrand, savePartType } from "@/lib/reference-db";
import { createDonorNote } from "@/lib/donor-notes";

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
      // П22: «Создать заметку» в карточке донора — черновик статьи из полей машины (или уже созданная заметка).
      case "donor-note": return json({ ok: true, ...(await createDonorNote(actor, String(body.donorId ?? ""))) });
      case "add-part": return json({ ok: true, ...(await addPart(actor, body)) });
      case "update-part": (await updatePart(actor, body)); break;
      case "part-photos": return json({ ok: true, photos: (await setPartPhotos(actor, String(body.id), body.photos)) });
      case "part-hidden": (await setPartHidden(actor, String(body.id), body.hidden !== false)); break;
      case "part-price": (await setPartPrice(actor, String(body.id), Number(body.price))); break;
      // П12: продажа офлайн пишет и склад, и деньги; в ответе — запись для плашки «Отменить» (5 минут).
      // П15: цена продажи — тем же полем суммы с валютой ({ money }); старый вид { price } тоже принимается.
      case "sell-offline": return json({ ok: true, ...(await sellOffline(actor, String(body.id), body.money ?? body.price)) });
      case "undo-move": return json({ ok: true, ...(await undoStockMove(actor, Number(body.id))) });
      case "stock-moves": return json({ ok: true, moves: (await listStockMoves(typeof body.id === "string" ? body.id : undefined)) });
      case "part-location": return json({ ok: true, location: await setPartLocation(actor, String(body.id ?? ""), body.location) });
      case "stock-code-check": return json({ ok: true, owner: await stockCodeOwner(String(body.code ?? ""), String(body.exceptId ?? "")) });
      case "check-duplicate": return json({ ok: true, duplicate: (await findDuplicate(String(body.donorId ?? ""), String(body.partTypeId ?? ""), String(body.side ?? ""))) });
      case "fitments": return json({ ok: true, fitments: await fitmentsOf(String(body.id ?? "")) });
      // П11: список деталей отдаёт только строки; всё для правки — по запросу, когда деталь открыта.
      case "part-detail": return json({ ok: true, part: await partById(String(body.id ?? "")), money: await partMoney(String(body.id ?? ""), actor.role === "owner") });
      // П15: подсказка цены по проданным деталям того же типа.
      // П15: «Нет в списке → добавить» прямо из формы детали — любому сотруднику, только по названию.
      // Если такой уже есть (без учёта регистра), возвращается существующий: дублей не будет.
      case "quick-brand": {
        const name = String(body.name ?? "").trim();
        const existing = (await listBrands()).find((brand) => brand.name.toLowerCase() === name.toLowerCase());
        const id = existing?.id ?? (await saveBrand(actor, { name }));
        return json({ ok: true, id, name: existing?.name ?? name });
      }
      case "quick-type": {
        const name = String(body.nameRu ?? "").trim();
        const existing = (await listPartTypes()).find((item) => item.nameRu.toLowerCase() === name.toLowerCase());
        const id = existing?.id ?? (await savePartType(actor, { nameRu: name }));
        return json({ ok: true, id, type: (await listPartTypes()).find((item) => item.id === id) });
      }
      case "price-hint": return json({ ok: true, hint: await priceHint(String(body.typeId ?? "")) });
      case "donor-cost-rows": if (actor.role !== "owner") return new Response(null, { status: 404 }); return json({ ok: true, rows: await donorCostRows(String(body.donorId ?? "")) });
      case "donor-costs": return json({ ok: true, changed: await saveDonorCosts(actor, String(body.donorId ?? ""), body.items) });
      case "add-fitment": (await addFitment(actor, String(body.id ?? ""), body)); break;
      case "remove-fitment": (await removeFitment(actor, Number(body.id))); break;
      default: return new Response(null, { status: 400 });
    }
    return json({ ok: true });
  } catch (error) {
    return Response.json({ message: humanOrFallback(error, "Не удалось сохранить") }, { status: 400 });
  }
}
