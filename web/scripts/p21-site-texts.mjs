// П21: новые стартовые тексты информационных страниц в уже заведённой базе.
//   node scripts/p21-site-texts.mjs            — показать, что изменится (ничего не пишет)
//   node scripts/p21-site-texts.mjs --apply    — записать в локальную базу (DATABASE_URL)
//   node scripts/p21-site-texts.mjs --sql FILE — сохранить SQL для прода в FILE (база не нужна)
//
// Поле меняется, только если в базе лежит прежний стартовый текст (scripts/data/p21-pages-before.json).
// Всё, что владелец уже поправил в «Сайт → Страницы», остаётся как есть. Тексты услуг
// (автосервис, русификация, мойка) не трогаются: их пишет владелец перед запуском.
import "./env.mjs";
import pg from "pg";
import { readFileSync, writeFileSync } from "node:fs";

const { sitePagesSeed } = await import("../src/data/site-pages.seed.ts");
const before = JSON.parse(readFileSync(new URL("./data/p21-pages-before.json", import.meta.url), "utf8"));
const services = new Set(["autoservice", "russification", "carwash"]);
const fields = [["title_ru", "titleRu"], ["title_ro", "titleRo"], ["body_ru", "bodyRu"], ["body_ro", "bodyRo"], ["seo_title", "seoTitle"], ["seo_description", "seoDescription"]];

/** Пары «поле, старое, новое» для страницы. */
function changes(page) {
  const old = before[page.slug];
  if (!old) return [];
  return fields
    .filter(([column]) => !(services.has(page.slug) && column.startsWith("body_")))
    .map(([column, key]) => [column, old[column], page[key]])
    .filter(([, from, to]) => from !== to);
}

const args = process.argv.slice(2);
const sqlFile = args.includes("--sql") ? args[args.indexOf("--sql") + 1] : "";
if (sqlFile) {
  // Долларовые кавычки с меткой, которой нет в текстах: без экранирования и без риска подмены.
  const quote = (value) => { if (value.includes("$p21$")) throw new Error("метка $p21$ встречается в тексте"); return `$p21$${value}$p21$`; };
  const lines = ["-- П21: новые стартовые тексты страниц. Каждое поле меняется, только если в нём прежний стартовый текст.", "BEGIN;"];
  for (const page of sitePagesSeed) for (const [column, from, to] of changes(page))
    lines.push(`UPDATE site_pages SET ${column} = ${quote(to)} WHERE slug = ${quote(page.slug)} AND ${column} = ${quote(from)};`);
  lines.push("COMMIT;", "");
  writeFileSync(sqlFile, lines.join("\n"));
  console.log(`SQL записан: ${sqlFile} (${lines.length - 3} команд)`);
  process.exit(0);
}

const apply = args.includes("--apply");
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
let updated = 0, kept = 0, done = 0;
try {
  await db.query("BEGIN");
  for (const page of sitePagesSeed) {
    for (const [column, from, to] of changes(page)) {
      const result = await db.query(`UPDATE site_pages SET ${column} = $1 WHERE slug = $2 AND ${column} = $3`, [to, page.slug, from]);
      if (result.rowCount) updated += 1;
      else if ((await db.query(`SELECT 1 FROM site_pages WHERE slug = $1 AND ${column} = $2`, [page.slug, to])).rowCount) done += 1;
      else { kept += 1; console.log(`  оставлено как есть (правили вручную или страницы нет): ${page.slug}.${column}`); }
    }
  }
  await db.query(apply ? "COMMIT" : "ROLLBACK");
} catch (error) {
  await db.query("ROLLBACK");
  throw error;
} finally {
  await db.end();
}
console.log(`${apply ? "Записано" : "Будет записано"}: полей ${updated}; уже новые: ${done}; правлены вручную, не тронуты: ${kept}.${apply ? "" : " Запустите с --apply."}`);
