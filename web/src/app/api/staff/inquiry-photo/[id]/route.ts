import { cookies } from "next/headers";
import { cookieName } from "@/lib/staff-auth";
import { session, audit } from "@/lib/staff-db";
import { one } from "@/lib/db";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await session((await cookies()).get(cookieName)?.value);
  if (!actor) return new Response(null, { status: 401 });
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) return new Response(null, { status: 404 });
  const photo = await one<{ image: Buffer; inquiry_id: number }>("SELECT image,inquiry_id FROM inquiry_photos WHERE id=$1", [id]);
  if (!photo) return new Response(null, { status: 404 });
  await audit(actor, "Просмотр фото заявки", `Заявка № ${photo.inquiry_id}`);
  return new Response(new Uint8Array(photo.image), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" } });
}
