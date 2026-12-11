// П31: поиск числа машин на площадке во всех текстовых колонках базы (витрина, шаблоны, заметки, настройки).
//   node qa/p31-find-150.mjs   — печатает таблицу.колонку и id, где нашлось; 0 строк — чисто.
import pg from "pg";
import "../scripts/env.mjs";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
const re = String.raw`(\m1[0-9]{2}|~ ?1[0-9]{2}|сотн[а-я]*)\s*(машин|автомобил|доноров|de (mașini|masini|automobile))|(около|примерно|более|свыше|circa|aproximativ|peste)\s+(со\s+|с\s+)?\d+\s*(машин|автомобил|de (mașini|masini|automobile))`;
const cols = (await db.query(`SELECT table_name, column_name FROM information_schema.columns WHERE table_schema='public' AND data_type IN ('text','character varying','jsonb','json') AND table_name NOT IN ('staff_audit','crm_events','operations_events','search_misses','currency_migration_log','rate_hits')`)).rows;
let found = 0;
for (const { table_name: t, column_name: c } of cols) {
  const rows = (await db.query(`SELECT ctid::text AS ref, left(substring("${c}"::text from '(?i).{0,40}(' || $1 || ').{0,20}'),90) AS hit FROM "${t}" WHERE "${c}"::text ~* $1 LIMIT 20`, [re]).catch(() => ({ rows: [] }))).rows;
  for (const r of rows) { found++; console.log(`${t}.${c} ${r.ref}: …${r.hit}…`); }
}
console.log(`Найдено: ${found}`);
await db.end();
