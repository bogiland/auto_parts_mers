import { NextResponse } from "next/server";

import { clientIp } from "@/lib/http";
import { allow, tooMany, windows } from "@/lib/rate-limit";
import { getSuggestions } from "@/lib/search/catalog-search";
import { maxQueryLength, normalizeQuery } from "@/lib/search/query";

export const runtime = "nodejs";

export async function GET(request: Request) {
  // П18: счётчик в базе, общий для всех процессов (раньше — в памяти каждого процесса свой).
  if (!(await allow("suggest:ip", clientIp(request), windows.searchSuggestIp))) return tooMany();

  const raw = new URL(request.url).searchParams.get("q") ?? "";
  // Длиннее номера детали с маркой и моделью запрос не бывает; длинная строка — только нагрузка.
  if (raw.length > maxQueryLength * 2) return NextResponse.json({ message: "Слишком длинный запрос." }, { status: 414 });
  const query = normalizeQuery(raw).slice(0, maxQueryLength);
  const headers = { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" };

  if (query.length < 2) {
    return NextResponse.json({ brands: [], categories: [], products: [] }, { headers });
  }

  return NextResponse.json(await getSuggestions(query), { headers });
}
