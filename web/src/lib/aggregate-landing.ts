import "server-only";
import { cache } from "react";
import { many, one } from "@/lib/db";
import { notDemo } from "@/lib/demo";
import { partColumns, partFrom, toPart, type PartDbRow } from "@/lib/parts-db";
export type AggregateKind = "engines" | "transmissions";
export const codeSlug = (value: string) => value.trim().toLowerCase().replace(/[.\s_]+/g, "-").replace(/[^a-z0-9-]/g, "");
const engine = `COALESCE(NULLIF(p.attrs->>'engine_code',''),substring(d2.engine from '(?i)\\m(?:OM|M|N|B|K|EA)\\s?\\d{2,4}[A-Z]?\\M'))`;
const transmission = `COALESCE(NULLIF(p.attrs->>'transmission_code',''),p.attrs->>'gearbox_code')`;
const normalize = (expr: string, motor = false) => `regexp_replace(lower(${motor ? `regexp_replace(${expr},'[[:space:]]','','g')` : expr}),'[.[:space:]_]+','-','g')`;
const visible = () => `p.hidden=0 AND p.stock>0 AND p.sku IS NOT NULL AND ${notDemo("p")}`;
type Facts = { total: string; bodies: { make: string; generation: string }[] | null };
const inventory = cache(async (kind: AggregateKind | "assemblies", code: string, requestedPage: number) => {
  const values: unknown[] = [];
  const selection = kind === "assemblies" ? "COALESCE(t.assembly,0)=1 AND t.name_ru ~* '(двигател|мотор|кпп|коробк)'" : `${normalize(kind === "engines" ? engine : transmission, kind === "engines")}=$1`;
  if (kind !== "assemblies") values.push(code);
  const where = `${visible()} AND ${selection}`;
  const facts = await one<Facts>(`SELECT COUNT(*) AS total,jsonb_agg(DISTINCT jsonb_build_object('make',d2.make,'generation',d2.generation)) FILTER(WHERE COALESCE(d2.generation,'')<>'') AS bodies ${partFrom} WHERE ${where}`, values);
  const total = Number(facts?.total ?? 0);
  const page = Math.max(1,Math.min(Math.ceil(total/24)||1,Math.floor(requestedPage)||1));
  const rows = await many<PartDbRow>(`SELECT ${partColumns} ${partFrom} WHERE ${where} ORDER BY p.updated_at DESC,p.id LIMIT 24 OFFSET $${values.length+1}`, [...values,(page-1)*24]);
  return { total, page, bodies: facts?.bodies ?? [], parts: rows.map(toPart) };
});
export const aggregateInventory = (page = 1) => inventory("assemblies", "", page);
export const codeInventory = (kind: AggregateKind, code: string, page = 1) => inventory(kind, code, page);
export const aggregateCodes = cache(async () => {
  const rows = await many<{ engine: string | null; transmission: string | null }>(`SELECT DISTINCT ${normalize(engine,true)} AS engine,${normalize(transmission)} AS transmission ${partFrom} WHERE ${visible()}`);
  const result = new Set<string>();
  for (const row of rows) {
    if (row.engine && /^[a-z0-9][a-z0-9-]{1,39}$/.test(row.engine)) result.add(`/engines/${row.engine}`);
    if (row.transmission && /^[a-z0-9][a-z0-9-]{1,39}$/.test(row.transmission)) result.add(`/transmissions/${row.transmission}`);
  }
  return [...result];
});
