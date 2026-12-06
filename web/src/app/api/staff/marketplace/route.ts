import { cookies } from "next/headers";
import { cookieName, sameOrigin } from "@/lib/staff-auth";
import { session } from "@/lib/staff-db";
import { readJson, bodyLimits, humanOrFallback } from "@/lib/http";
import { listingBundle, markListing } from "@/lib/marketplace-db";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const actor = await session((await cookies()).get(cookieName)?.value);
  if (!actor) return new Response(null, { status: 401 });
  try {
    const input = await readJson(request, bodyLimits.form);
    if (!input || typeof input.id !== "string" || typeof input.platform !== "string" || !["999", "makler"].includes(input.platform)) return new Response(null, { status: 400 });
    const platform = input.platform as "999" | "makler";
    if (input.action === "mark" || input.action === "remove") await markListing(actor, input.id, platform, input.url, input.action === "remove");
    else if (input.action !== "bundle") return new Response(null, { status: 400 });
    const currency = typeof input.currency === "string" && ["MDL", "USD", "EUR"].includes(input.currency) ? input.currency as "MDL" | "USD" | "EUR" : "MDL";
    return Response.json(await listingBundle(input.id, platform, currency), { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return Response.json({ message: humanOrFallback(error, "Не удалось подготовить объявление") }, { status: 400 }); }
}
