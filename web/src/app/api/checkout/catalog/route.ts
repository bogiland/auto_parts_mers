import { getCheckoutCatalog } from "@/lib/checkout-db";

export const runtime = "nodejs";
// П10: только детали по списку ID (оформление дозапрашивает то, чего не знал сервер). Весь каталог больше не отдаётся.
export async function GET(request: Request) {
  const ids = (new URL(request.url).searchParams.get("ids") ?? "").split(",").map((id) => id.trim()).filter((id) => /^[A-Za-z0-9_.-]{1,120}$/.test(id)).slice(0, 100);
  return Response.json(ids.length ? await getCheckoutCatalog({ ids }) : [], { headers: { "Cache-Control": "no-store" } });
}
