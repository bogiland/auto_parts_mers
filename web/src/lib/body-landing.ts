import "server-only";
import { cache } from "react";
import { publicDonors } from "@/lib/parts-db";
import { publicCategories } from "@/lib/reference-db";
import { vehicleSlug } from "@/lib/vehicles-db";
import { many } from "@/lib/db";
import { notDemo } from "@/lib/demo";
import { formatRub } from "@/lib/money";
import { carsWord, partsWord } from "@/lib/inventory-text";
import { requestLocale } from "./request-locale";
import { getSettings } from "./checkout-db";
import { formatPrice } from "./money";
const landingDonors = cache(publicDonors);
const landingCategories = cache(publicCategories);

export const bodyLanding = cache(async (make: string, body: string, category: string = "") => {
  if (!make || !body) return null;
  const donors = (await landingDonors()).filter((donor) => vehicleSlug(donor.make) === make && donor.generation && vehicleSlug(donor.generation) === body);
  if (!donors.length) return null;
  const roots = await landingCategories();
  const groups = roots.map((root) => ({ slug: root.slug, name: root.name, ids: [root.id, ...root.children.map((child) => child.id)] }));
  const child = roots.flatMap((root) => root.children).find((item) => item.slug === category);
  const selected = category ? groups.find((item) => item.slug === category) ?? (child ? { slug: child.slug, name: child.name, ids: [child.id] } : null) : null;
  if (category && !selected) return null;
  const rows = await many<{ category_id: string; count: string; price: string | null }>(`SELECT p.category_id,COUNT(*) AS count,MIN(p.price_mdl) FILTER(WHERE p.price_mode='fixed' AND p.price_mdl>0 AND p.stock>0) AS price
    FROM catalog_products p WHERE p.hidden=0 AND p.stock>0 AND p.sku IS NOT NULL AND p.donor_id=ANY($1::text[]) AND ${notDemo("p")} GROUP BY p.category_id`, [donors.map((donor) => donor.id)]);
  const count = (ids: string[]) => rows.filter((row) => ids.includes(row.category_id)).reduce((sum, row) => sum + Number(row.count), 0);
  const total = selected ? count(selected.ids) : rows.reduce((sum, row) => sum + Number(row.count), 0);
  const prices = rows.filter((row) => !selected || selected.ids.includes(row.category_id)).map((row) => Number(row.price)).filter((price) => price > 0);
  const categories = groups.map((group) => ({ ...group, count: count(group.ids) })).filter((group) => group.count > 0).sort((a, b) => b.count - a.count);
  const name = `${donors[0].make} ${donors[0].generation}`;
  const lang = await requestLocale();
  const title = selected ? `${selected.name} ${name}` : lang === "ro" ? `Piese second hand ${name}` : `Запчасти ${name}`;
  const ownText = category ? [] : await many<{ seo_text: string }>("SELECT g.seo_text FROM donors d JOIN ref_generations g ON g.id=d.generation_id WHERE d.id=ANY($1::text[]) AND g.seo_text<>'' ORDER BY d.created_at DESC LIMIT 1", [donors.map((donor) => donor.id)]);
  const text = `На складе ${total} ${partsWord(total)} для ${name} с ${donors.length} ${carsWord(donors.length)}${prices.length ? `, от ${formatRub(Math.min(...prices))} ПМР` : ""}.${categories.length && !selected ? ` Больше всего: ${categories.slice(0, 2).map((item) => item.name.toLowerCase()).join(" и ")}.` : ""}`;
  const roText = `Piese SH pentru ${name} din dezmembrare, în Slobozia. ${total} piese în stoc${prices.length ? `, de la ${formatPrice(Math.min(...prices), "ro", Number((await getSettings()).rates.mdl) || null)}` : ""}. Livrare în Moldova și Transnistria. Vorbim română.`;
  return { name, title, text: lang === "ro" ? roText : ownText[0]?.seo_text || text, total, donorIds: donors.map((donor) => donor.id), categoryIds: selected?.ids, categories, path: `/catalog/legkovye/${make}/${body}${category ? `/${category}` : ""}` };
});

/** Sitemap reads body/category counts in one query, rather than loading each page. */
export async function bodySitemapEntries() {
  const [categories, rows] = await Promise.all([landingCategories(), many<{ make: string; generation: string; category_id: string | null; count: string; updated: Date }>(`
    SELECT d.make,d.generation,p.category_id,COUNT(*) AS count,MAX(p.updated_at) AS updated
    FROM donors d JOIN catalog_products p ON p.donor_id=d.id
    WHERE d.visible=1 AND d.generation<>'' AND p.hidden=0 AND p.stock>0 AND p.sku IS NOT NULL AND ${notDemo("d")} AND ${notDemo("p")}
    GROUP BY d.make,d.generation,p.category_id`)]);
  const bodies = new Map<string, typeof rows>();
  for (const row of rows) {
    const path = `/catalog/legkovye/${vehicleSlug(row.make)}/${vehicleSlug(row.generation)}`;
    const group = bodies.get(path) ?? []; group.push(row); bodies.set(path,group);
  }
  const result: { path: string; updated: Date }[] = [];
  for (const [path, group] of bodies) {
    if (group.reduce((sum,row)=>sum+Number(row.count),0)<3) continue;
    const updated = new Date(Math.max(...group.map(row=>new Date(row.updated).getTime())));
    result.push({path,updated});
    for (const category of categories) {
      const ids = [category.id,...category.children.map(child=>child.id)];
      if (group.filter(row=>row.category_id && ids.includes(row.category_id)).reduce((sum,row)=>sum+Number(row.count),0)>=3) result.push({path:`${path}/${category.slug}`,updated});
    }
  }
  return result;
}
