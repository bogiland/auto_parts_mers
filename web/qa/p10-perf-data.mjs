// П10–П11: тестовый набор для замеров скорости. Только локально и только в отдельной базе naa_perf —
// рабочая локальная база naa не меняется.
//
//   node qa/p10-perf-data.mjs --create        — создать naa_perf копией naa (старая naa_perf удаляется)
//   node qa/p10-perf-data.mjs --count 30      — на витрине ровно 30 деталей
//   node qa/p10-perf-data.mjs --count 1000    — на витрине ровно 1000 деталей
//
// Детали «p10-perf-0001…1000» собраны из деталей демонабора: те же категории, бренды, характеристики и фото,
// другие артикулы, цены и остатки. Деталь p10-perf-0001 видна в обоих наборах — по ней меряется карточка.
// Демонабор (naa-demo…) на витрине и так не виден без NAA_SHOW_DEMO; лишние живые детали на время замера скрываются.
import pg from "pg";
import "../scripts/env.mjs";

const args = process.argv.slice(2);
const name = process.env.NAA_PERF_DB ?? "naa_perf";
const base = process.env.DATABASE_URL ?? "";
if (!/localhost|127\.0\.0\.1/.test(base)) { console.error("Только для локальной базы."); process.exit(1); }
export function perfUrl() { const url = new URL(base); url.pathname = `/${name}`; return url.toString(); }

if (args.includes("--create")) {
  const admin = new pg.Client({ connectionString: base });
  await admin.connect();
  await admin.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`, [name]);
  await admin.query(`DROP DATABASE IF EXISTS ${name}`);
  // Копия по шаблону требует, чтобы к naa никто не был подключён: dev-сервер на время копии остановлен.
  await admin.query(`CREATE DATABASE ${name} TEMPLATE ${new URL(base).pathname.slice(1)}`);
  await admin.end();
  const db = new pg.Client({ connectionString: perfUrl() });
  await db.connect();
  const generated = await db.query(`
    INSERT INTO catalog_products (id, name, name_ro, slug, sku, price_mdl, stock, price_mode, return_restricted, product_type, category_id, part_type_id,
      model_id, donor_id, condition, location, side, position, includes, applicability, photos_json, hidden, created_at, demo_tag, oem_number, brand_id, attrs, cross_numbers, condition_note)
    SELECT 'p10-perf-' || lpad(n::text, 4, '0'), t.name || ' №' || n, t.name_ro, NULL, 'P10-' || lpad(n::text, 6, '0'),
      200 + (n * 37) % 4800, (n % 4), 'fixed', t.return_restricted, t.product_type, t.category_id, t.part_type_id,
      t.model_id, NULL, t.condition, 'П-' || (n % 40), t.side, t.position, t.includes, t.applicability, t.photos_json, 1,
      to_char(now() - n * interval '1 hour', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'p10-perf', 'P10OEM' || n, t.brand_id, t.attrs, t.cross_numbers, t.condition_note
    FROM generate_series(1, 1000) n
    CROSS JOIN LATERAL (SELECT * FROM catalog_products WHERE demo_tag LIKE 'naa-demo%' AND sku IS NOT NULL ORDER BY id OFFSET (n % 150) LIMIT 1) t`);
  console.log(`naa_perf создана, тестовых деталей: ${generated.rowCount}`);
  await db.end();
}

const countIndex = args.indexOf("--count");
if (countIndex >= 0) {
  const count = Number(args[countIndex + 1]);
  const db = new pg.Client({ connectionString: perfUrl() });
  await db.connect();
  await db.query("BEGIN");
  // Живые детали, кроме набора p10, на время замера скрыты — чтобы на витрине было ровно count деталей.
  await db.query("UPDATE catalog_products SET hidden = 1 WHERE COALESCE(demo_tag, '') <> 'p10-perf' AND hidden = 0 AND COALESCE(demo_tag, '') NOT LIKE 'naa-demo%'");
  await db.query("UPDATE catalog_products SET hidden = CASE WHEN id <= 'p10-perf-' || lpad($1::text, 4, '0') THEN 0 ELSE 1 END WHERE demo_tag = 'p10-perf'", [count]);
  await db.query("COMMIT");
  const visible = (await db.query("SELECT COUNT(*)::int n FROM catalog_products WHERE hidden = 0 AND sku IS NOT NULL AND COALESCE(demo_tag, '') NOT LIKE 'naa-demo%'")).rows[0].n;
  console.log(`на витрине деталей: ${visible}`);
  await db.end();
}
