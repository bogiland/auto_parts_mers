import { humanCheckConfig } from "@/lib/human-check";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Какую проверку показать форме: Turnstile или пример (только в разработке). */
export async function GET() {
  const config = humanCheckConfig();
  if (config.mode === "unavailable") return Response.json({ mode: "unavailable", message: "Проверка временно недоступна." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  return Response.json(config, { headers: { "Cache-Control": "no-store" } });
}
