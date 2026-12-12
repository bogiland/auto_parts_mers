// П31: число машин на площадке на сайте не пишем. Убирает его из текстов страниц в уже заведённой базе.
//   node scripts/p31-car-count.mjs            — показать, что изменится (ничего не пишет)
//   node scripts/p31-car-count.mjs --apply    — записать в локальную базу (DATABASE_URL)
//   node scripts/p31-car-count.mjs --sql FILE — сохранить SQL для прода в FILE (база не нужна)
//
// Меняются только известные фразы стартовых текстов (П20 и П21) — точной заменой внутри поля,
// остальной текст, в том числе правленый владельцем, остаётся как был. Повторный запуск ничего не меняет.
// Что после замены ещё похоже на число машин, ищет qa/p31-find-150.mjs.
import "./env.mjs";
import pg from "pg";
import { writeFileSync } from "node:fs";

/** [было, стало]: сначала длинные фразы, потом короткие. */
const pairs = [
  // Без числа фраза теряет смысл: убираем её целиком, новый текст даст владелец (место перечислено в отчёте).
  ["На площадке около 150 машин-доноров, многие стоят в сборе, вместе с мотором и коробкой. ", ""],
  ["На площадке около 150 машин-доноров, многие стоят в сборе, вместе с мотором и коробкой.", ""],
  ["În parcare sunt circa 150 de automobile donatoare, multe sunt întregi, cu motor și cutie de viteze. ", ""],
  ["În parcare sunt circa 150 de automobile donatoare, multe sunt întregi, cu motor și cutie de viteze.", ""],
  ["- Детали примерно с 150 машин-доноров. Многие машины стоят в сборе", "- Детали с машин-доноров. Многие машины стоят в сборе"],
  ["- Piese de pe aproximativ 150 de automobile donatoare. Multe mașini sunt întregi", "- Piese de pe automobile donatoare. Multe mașini sunt întregi"],
  ["б/у детали примерно со 150 машин-доноров", "б/у детали с машин-доноров"],
  ["детали примерно с 150 машин-доноров", "детали с машин-доноров"],
];
const columns = ["body_ru", "body_ro", "seo_title", "seo_description", "title_ru", "title_ro"];

const args = process.argv.slice(2);
const sqlFile = args.includes("--sql") ? args[args.indexOf("--sql") + 1] : "";
const quote = (value) => { if (value.includes("$p31$")) throw new Error("метка $p31$ встречается в тексте"); return `$p31$${value}$p31$`; };
if (sqlFile) {
  const lines = ["-- П31: убрать число машин на площадке из текстов страниц. Точная замена фраз стартовых текстов; повторяемо.", "BEGIN;"];
  for (const column of columns) for (const [from, to] of pairs)
    lines.push(`UPDATE site_pages SET ${column} = replace(${column}, ${quote(from)}, ${quote(to)}) WHERE strpos(${column}, ${quote(from)}) > 0;`);
  lines.push("COMMIT;", "");
  writeFileSync(sqlFile, lines.join("\n"));
  console.log(`SQL записан: ${sqlFile} (${lines.length - 3} команд)`);
  process.exit(0);
}

const apply = args.includes("--apply");
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
let changed = 0;
try {
  await db.query("BEGIN");
  for (const column of columns) for (const [from, to] of pairs) {
    const result = await db.query(`UPDATE site_pages SET ${column} = replace(${column}, $1, $2) WHERE strpos(${column}, $1) > 0 RETURNING slug`, [from, to]);
    for (const row of result.rows) { changed++; console.log(`  ${row.slug}.${column}: «${from.slice(0, 50)}…» → «${to.slice(0, 50)}…»`); }
  }
  await db.query(apply ? "COMMIT" : "ROLLBACK");
} catch (error) { await db.query("ROLLBACK"); throw error; }
finally { await db.end(); }
console.log(`${apply ? "Заменено" : "Будет заменено"}: ${changed}${apply ? "" : ". Записать: node scripts/p31-car-count.mjs --apply"}`);
