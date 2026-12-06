import { publicUpload } from "@/lib/public-upload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ file: string[] }> }) {
  const upload = await publicUpload((await params).file);
  if (!upload) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(upload.bytes), { headers: {
    "Content-Type": upload.type, "Content-Length": String(upload.bytes.length),
    "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff",
  } });
}
