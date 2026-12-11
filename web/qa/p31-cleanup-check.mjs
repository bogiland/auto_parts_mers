// П31: плановая очистка (src/lib/cleanup.ts) через тот же вызов, что делает воркер: POST /api/operations/tick.
//   node qa/p31-cleanup-check.mjs [http://localhost:3011] [папка сборки, по умолчанию .next-p31]
// Кладёт рядом старое и свежее: событие 200 дней назад и сегодняшнее, истёкшую сессию сотрудника и живую,
// отозванную сессию покупателя, старую и свежую копию картинки в кэше. Удалиться должно только старое.
// Второй вызов в те же сутки очистку не повторяет.
import { mkdirSync, existsSync, utimesSync, writeFileSync } from "node:fs";
import path from "node:path";
import { BASE, database } from "./lib/qa-kit.mjs";

const dist = process.argv.slice(2).find((arg) => !/^https?:/.test(arg)) ?? ".next-p31";
const { db, q } = await database();
const run = Date.now().toString(36);
const tick = async () => (await fetch(`${BASE}/api/operations/tick`, { method: "POST", headers: { Authorization: `Bearer ${process.env.OPERATIONS_SECRET}` } })).json();

// Сбрасываем метку суток, чтобы очистка пошла сейчас.
await q("DELETE FROM telegram_state WHERE key='cleanup_at'");
const old = new Date(Date.now() - 200 * 86400_000).toISOString();
const [oldEvent] = await q("INSERT INTO operations_events(kind, entity_id, created_at, processed_at) VALUES('p31-qa', $1, $2, $2) RETURNING id", [`old-${run}`, old]);
const [freshEvent] = await q("INSERT INTO operations_events(kind, entity_id, created_at, processed_at) VALUES('p31-qa', $1, now(), now()) RETURNING id", [`fresh-${run}`]);
const [staff] = await q("SELECT id FROM staff_users WHERE phone='+37360900022'");
await q("INSERT INTO staff_sessions(token_hash, user_id, last_seen, revoked) VALUES($1,$2,$3,0),($4,$2,$5,0)", [`p31-old-${run}`, staff.id, Date.now() - 3 * 86400_000, `p31-live-${run}`, Date.now()]);
const [customer] = await q("SELECT id FROM customers ORDER BY id LIMIT 1");
if (customer) await q("INSERT INTO customer_sessions(token_hash, customer_id, last_seen, revoked) VALUES($1,$2,$3,1)", [`p31-revoked-${run}`, customer.id, Date.now()]);
const cache = path.join(dist, "cache", "images");
const oldDir = path.join(cache, `p31-old-${run}`), freshDir = path.join(cache, `p31-fresh-${run}`);
for (const dir of [oldDir, freshDir]) { mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, "1.0.etag.etag.webp"), "x"); }
const past = new Date(Date.now() - 60 * 86400_000);
utimesSync(path.join(oldDir, "1.0.etag.etag.webp"), past, past);

const first = await tick();
const second = await tick();
const left = async (sql, values) => (await q(sql, values)).length;
const checks = [
  ["событие 200 дней назад удалено", (await left("SELECT 1 FROM operations_events WHERE id=$1", [oldEvent.id])) === 0],
  ["сегодняшнее событие осталось", (await left("SELECT 1 FROM operations_events WHERE id=$1", [freshEvent.id])) === 1],
  ["истёкшая сессия сотрудника удалена", (await left("SELECT 1 FROM staff_sessions WHERE token_hash=$1", [`p31-old-${run}`])) === 0],
  ["живая сессия сотрудника осталась", (await left("SELECT 1 FROM staff_sessions WHERE token_hash=$1", [`p31-live-${run}`])) === 1],
  ["отозванная сессия покупателя удалена", !customer || (await left("SELECT 1 FROM customer_sessions WHERE token_hash=$1", [`p31-revoked-${run}`])) === 0],
  ["старая копия картинки удалена", !existsSync(oldDir)],
  ["свежая копия картинки осталась", existsSync(freshDir)],
  ["второй вызов в те же сутки очистку не повторил", second.cleanup?.skipped === true],
];
console.log(`Первый вызов: ${JSON.stringify(first.cleanup)}`);
for (const [name, ok] of checks) console.log(`${ok ? "OK " : "!! "} ${name}`);
// Проверочное: свежее событие и живая сессия — убрать за собой.
await q("DELETE FROM operations_events WHERE kind='p31-qa'");
await q("DELETE FROM staff_sessions WHERE token_hash LIKE 'p31-%'");
await db.end();
process.exitCode = checks.every(([, ok]) => ok) ? 0 : 1;
