// Начальное наполнение базы: настройки по умолчанию, 12 стартовых товаров и информационные страницы.
//   npm run seed:site
// Раньше это делал сам сайт — INSERT … ON CONFLICT DO NOTHING при первом чтении настроек и страниц
// в каждом процессе (П10). Теперь отдельная команда: запускается после npm run db:migrate на новой базе.
// Повторный запуск ничего не перезаписывает: существующие строки не трогаются.
import "./env.mjs";
import pg from "pg";
import { readFileSync } from "node:fs";

// Наборы лежат в TypeScript; Node 22+ читает их напрямую (в них только `import type`).
const { homepageSeed } = await import("../src/data/homepage.seed.ts");
const { sitePagesSeed } = await import("../src/data/site-pages.seed.ts");
const settingsDefaults = JSON.parse(readFileSync(new URL("../config/checkout-settings.json", import.meta.url), "utf8"));

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
let settings = 0, products = 0, pages = 0;
try {
  await db.query("BEGIN");
  settings += (await db.query("INSERT INTO settings (id, value) VALUES (1, $1) ON CONFLICT (id) DO NOTHING", [JSON.stringify(settingsDefaults)])).rowCount;
  for (const product of [...homepageSeed.popularProducts, ...homepageSeed.recommendedProducts]) {
    products += (await db.query(
      `INSERT INTO catalog_products (id, name, price_mdl, price_rub, stock, price_mode, return_restricted)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
      [product.id, product.name, product.priceMdl, product.priceRub ?? null, product.stock ?? 1, product.priceMode, product.returnRestricted ? 1 : 0],
    )).rowCount;
  }
  for (const [index, page] of sitePagesSeed.entries()) {
    pages += (await db.query(
      `INSERT INTO site_pages(id,slug,title_ru,title_ro,body_ru,body_ro,image,seo_title,seo_description,visible,show_contacts,placement,in_header,sort_order,seeded,created_at)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,1,$10,$11,$12,$13,1,$14) ON CONFLICT DO NOTHING`,
      [`page-${page.slug}`, page.slug, page.titleRu, page.titleRo, page.bodyRu, page.bodyRo, page.image, page.seoTitle, page.seoDescription, page.showContacts ? 1 : 0, page.placement, page.inHeader ? 1 : 0, index * 10, new Date().toISOString()],
    )).rowCount;
  }
  await db.query("COMMIT");
} catch (error) {
  await db.query("ROLLBACK");
  throw error;
} finally {
  await db.end();
}
console.log(`Добавлено: настройки ${settings}, стартовых товаров ${products}, страниц ${pages}. Существующие записи не менялись.`);
