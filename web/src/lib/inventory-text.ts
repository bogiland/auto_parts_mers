import "server-only";
import { many } from "@/lib/db";
import { notDemo } from "@/lib/demo";
import { formatRub } from "@/lib/money";
/** 1 деталь, 2 детали, 5 деталей; 1 машины, 5 машин («с N машин»). */
export const partsWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "деталь" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "детали" : "деталей");
export const carsWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "машины" : "машин");
export async function inventoryText(name: string, scope: { categoryIds?: string[]; brandId?: string }) {
  const values: unknown[] = [];
  const conditions = ["p.hidden=0", "p.stock>0", "p.sku IS NOT NULL", notDemo("p")];
  if (scope.categoryIds) { values.push(scope.categoryIds); conditions.push(`p.category_id=ANY($${values.length}::text[])`); }
  if (scope.brandId) { values.push(scope.brandId); conditions.push(`p.brand_id=$${values.length}`); }
  const rows = await many<{ name: string | null; count: string; donors: (string | null)[]; price: string | null }>(`SELECT c.name_ru AS name,COUNT(*) AS count,array_agg(DISTINCT p.donor_id) AS donors,MIN(p.price_mdl) FILTER(WHERE p.price_mode='fixed' AND p.price_mdl>0) AS price FROM catalog_products p LEFT JOIN ref_categories c ON c.id=p.category_id WHERE ${conditions.join(" AND ")} GROUP BY c.name_ru ORDER BY COUNT(*) DESC`, values);
  const total = rows.reduce((sum, row) => sum+Number(row.count), 0);
  const donors = new Set(rows.flatMap((row) => row.donors).filter(Boolean));
  const prices = rows.map((row) => Number(row.price)).filter((price) => price>0);
  return `${name}: на складе ${total} ${partsWord(total)}${donors.size ? ` с ${donors.size} ${carsWord(donors.size)}` : ""}${prices.length ? `, от ${formatRub(Math.min(...prices))} ПМР` : ""}.${rows.some((row) => row.name) ? ` Больше всего: ${rows.filter((row) => row.name).slice(0,2).map((row) => row.name!.toLowerCase()).join(" и ")}.` : ""}`;
}
export async function categoryInventoryText(id: string, name: string) {
  const rows = await many<{ id: string }>("WITH RECURSIVE tree AS (SELECT id FROM ref_categories WHERE id=$1 UNION ALL SELECT c.id FROM ref_categories c JOIN tree t ON c.parent_id=t.id) SELECT id FROM tree", [id]);
  return inventoryText(name, { categoryIds: rows.map((row) => row.id) });
}
