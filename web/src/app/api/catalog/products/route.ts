import { productsByIds } from "@/lib/catalog-sql";

export const runtime = "nodejs";

// П10: карточки деталей по списку ID — корзина дозапрашивает то, чего не было в куке. Не больше 100 за раз.
export async function GET(request: Request) {
  const ids = (new URL(request.url).searchParams.get("ids") ?? "").split(",").map((id) => id.trim()).filter((id) => /^[A-Za-z0-9_.-]{1,120}$/.test(id)).slice(0, 100);
  return Response.json(ids.length ? await productsByIds(ids) : [], { headers: { "Cache-Control": "no-store" } });
}
