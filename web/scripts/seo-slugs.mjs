// П19. Адреса деталей: /products/{название}-{марка}-{кузов}-{oem}. Старый адрес — в product_slug_history (301).
// Повторный запуск ничего не меняет: деталь с уже правильным адресом (в том числе «-2») не трогается.
//   npm run seo:slugs           — вызывается и из db:migrate
import { productSlugBase } from "../src/lib/slug.ts";

export async function reslugProducts(client, { log = console.log } = {}) {
  const { rows } = await client.query("SELECT id, slug, name, oem_number FROM catalog_products ORDER BY created_at NULLS LAST, id");
  const taken = new Set(rows.map((row) => row.slug).filter(Boolean));
  let changed = 0;
  for (const row of rows) {
    const base = productSlugBase(row.name, row.oem_number ?? "");
    const current = row.slug ?? "";
    if (current === base || (current.startsWith(`${base}-`) && /^[0-9]+$/.test(current.slice(base.length + 1)))) continue;
    let candidate = base, n = 1;
    while (taken.has(candidate)) candidate = `${base}-${++n}`;
    await client.query("BEGIN");
    try {
      if (current) await client.query("INSERT INTO product_slug_history(slug, product_id) VALUES($1,$2) ON CONFLICT (slug) DO NOTHING", [current, row.id]);
      await client.query("INSERT INTO product_slug_history(slug, product_id) VALUES($1,$2) ON CONFLICT (slug) DO NOTHING", [row.id, row.id]);
      await client.query("UPDATE catalog_products SET slug=$1 WHERE id=$2", [candidate, row.id]);
      await client.query("COMMIT");
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    taken.delete(current); taken.add(candidate); changed += 1;
  }
  log(`Адреса деталей: пересчитано ${changed} из ${rows.length}.`);
  return changed;
}

if (process.argv[1]?.split("\\").join("/").endsWith("/seo-slugs.mjs")) {
  await import("./env.mjs");
  const pg = (await import("pg")).default;
  const url = process.env.DATABASE_URL;
  const client = new pg.Client({ connectionString: url, ssl: /localhost|127\.0\.0\.1|sslmode=disable/.test(url ?? "") ? undefined : { rejectUnauthorized: false } });
  await client.connect();
  try { await reslugProducts(client); } finally { await client.end(); }
}
