// П11: проверка админки на 1000 тестовых деталях (база naa_perf, production-сервер qa/p10-perf-server.mjs).
//   node qa/p11-check.mjs
// 1. Деталь №1000 находится поиском — по артикулу, OEM и названию (несколько прогонов).
// 2. Счётчики совпадают со списками: вкладка фильтра = «Найдено» в отфильтрованном списке = цифра на дашборде;
//    счётчики бокового меню = COUNT в базе.
// 3. Список с фото: в квадрат 48 px грузится миниатюра, а не оригинал 1254×1254 (1,6 МБ); вся страница легче 1 МБ.
// 4. План запроса поиска по подстроке в заказах и CRM (pg_trgm) — на 20 000 тестовых заказов и клиентов.
import { chromium } from "playwright";
import pg from "pg";
import "../scripts/env.mjs";

const BASE = process.env.PERF_BASE ?? "http://localhost:3100";
const url = new URL(process.env.DATABASE_URL ?? ""); url.pathname = "/naa_perf";
if (!/localhost|127\.0\.0\.1/.test(url.hostname)) { console.error("Только для локальной базы."); process.exit(1); }
const db = new pg.Client({ connectionString: url.toString() });
await db.connect();
const results = [];
const record = (name, runs, hits, detail) => { results.push({ name, hits }); console.log(`\n### ${name}\n  прогонов: ${runs} · проблема воспроизвелась: ${hits}\n  ${detail}`); };

const login = await fetch(`${BASE}/api/staff/login`, { method: "POST", headers: { Origin: BASE, "Content-Type": "application/json", "x-forwarded-for": "198.51.100.93" }, body: JSON.stringify({ phone: "+37360900021", password: process.env.NAA_QA_PASSWORD ?? "proverka-p2-2026-stroka" }) });
const cookie = (login.headers.getSetCookie?.() ?? []).map((raw) => raw.split(";")[0]).join("; ");
if (login.status !== 200) throw new Error(`вход владельца: ${login.status}`);
const page = async (path) => (await fetch(BASE + path, { headers: { Cookie: cookie } })).text();
const text = (html) => html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

/* 1. Деталь №1000 */
{
  const queries = ["P10-001000", "p10-001000", "P10OEM1000", "№1000", "001000"];
  let hits = 0; const notes = [];
  for (const q of queries) {
    const html = await page(`/admin/inventory?q=${encodeURIComponent(q)}`);
    const found = html.includes("P10-001000");
    if (!found) { hits++; notes.push(`«${q}»: не найдена`); } else notes.push(`«${q}»: найдена`);
  }
  const total = (await db.query("SELECT COUNT(*)::int n FROM catalog_products")).rows[0].n;
  record("Деталь №1000 находится поиском", queries.length, hits, `${notes.join("; ")} (деталей в базе: ${total}; раньше в список попадали только последние 500)`);
}

/* 2. Счётчики совпадают со списками */
{
  let runs = 0, hits = 0; const notes = [];
  const all = text(await page("/admin/inventory"));
  const dashboard = text(await page("/admin/dashboard"));
  for (const [filter, label, dash] of [["no_photo", "Нет фото", "Без фото"], ["no_price", "Нет цены", "без цены"], ["no_ro", "Нет RO", "без RO"], ["no_stock", "Остаток 0", null], ["stale", "Давно не продавалась", null]]) {
    runs++;
    const tab = Number(new RegExp(`${label} (\\d+)`).exec(all)?.[1] ?? -1);
    const list = Number(/Найдено: (\d+)/.exec(text(await page(`/admin/inventory?filter=${filter}`)))?.[1] ?? -2);
    const onDashboard = dash ? Number(new RegExp(`${dash}: (\\d+)`).exec(dashboard)?.[1] ?? -3) : tab;
    if (tab !== list || onDashboard !== tab) { hits++; notes.push(`${label}: вкладка ${tab}, список ${list}, дашборд ${onDashboard}`); } else notes.push(`${label}: ${tab}`);
  }
  const counts = (await db.query("SELECT (SELECT COUNT(*) FROM orders)::int o, (SELECT COUNT(*) FROM inquiries WHERE source='expert')::int r, (SELECT COUNT(*) FROM inquiries WHERE source='catalog')::int a")).rows[0];
  const shell = await page("/admin/orders");
  for (const [name, value] of [["заказы", counts.o], ["обращения", counts.r], ["заявки", counts.a]]) {
    runs++;
    if (!shell.includes(`>${value}<`)) { hits++; notes.push(`меню: ${name} ${value} не найдено`); } else notes.push(`меню: ${name} ${value}`);
  }
  record("Счётчики совпадают со списками", runs, hits, notes.join("; "));
}

/* 3. Список деталей с фото */
{
  // Худший случай: у детали только оригинал 1254×1254 (1,6 МБ), без копий 400 и 96 px.
  await db.query(`UPDATE catalog_products SET photos_json = '[{"src":"/images/products/brake-disc.png","closeup":false}]' WHERE demo_tag = 'p10-perf'`);
  const browser = await chromium.launch({ channel: "chrome" });
  let runs = 0, hits = 0; const notes = [];
  for (const width of [390, 1440]) {
    runs++;
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    await context.addCookies(cookie.split("; ").map((pair) => { const i = pair.indexOf("="); return { name: pair.slice(0, i), value: pair.slice(i + 1), url: BASE }; }));
    const tab = await context.newPage();
    let bytes = 0, original = 0; const pending = [];
    tab.on("requestfinished", (request) => pending.push(request.sizes().then((sizes) => { bytes += sizes.responseBodySize; if (new URL(request.url()).pathname === "/images/products/brake-disc.png") original++; }).catch(() => {})));
    await tab.goto(`${BASE}/admin/inventory`, { waitUntil: "load" });
    await tab.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 100)); } });
    await tab.waitForTimeout(1500);
    await Promise.all(pending);
    const thumbs = await tab.locator(".admin-part-photo img").count();
    const kb = Math.round(bytes / 1024);
    if (kb >= 1024 || original > 0) hits++;
    notes.push(`${width}px: ${thumbs} миниатюр, оригинал загружен ${original} раз, страница ${kb} КБ`);
    await context.close();
  }
  await browser.close();
  record("Список деталей с фото легче 1 МБ, без оригиналов в миниатюрах", runs, hits, notes.join("; "));
}

/* 4. План поиска по подстроке (pg_trgm) */
{
  const already = (await db.query("SELECT COUNT(*)::int n FROM orders WHERE idempotency_key LIKE 'p11-%'")).rows[0].n;
  if (!already) {
    await db.query(`INSERT INTO orders (idempotency_key, token, name, phone, contact_method, delivery_method, delivery_title, address, payment_method, payment_title, comment, total_mdl, status, created_at)
      SELECT 'p11-' || n, md5('p11' || n), 'Покупатель ' || (ARRAY['Иванов','Петров','Сидоров','Попеску','Русу','Чебан'])[1 + n % 6] || ' ' || n, '+3737' || lpad((n * 7919 % 10000000)::text, 7, '0'),
        'call', 'pickup', 'Самовывоз', '', 'receipt', 'При получении', '', 100 + n % 5000, 'cancelled', to_char(now() - n * interval '1 minute', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      FROM generate_series(1, 20000) n`);
    await db.query(`INSERT INTO crm_clients (phone, name, tags) SELECT '+3736' || lpad((n * 6007 % 10000000)::text, 7, '0'), 'Клиент ' || (ARRAY['Ивана','Петра','Марии','Ольги'])[1 + n % 4] || ' ' || n, CASE WHEN n % 50 = 0 THEN 'сто' ELSE '' END FROM generate_series(1, 20000) n ON CONFLICT DO NOTHING`);
    await db.query("ANALYZE orders; ANALYZE crm_clients; ANALYZE order_items");
  }
  const plan = async (sql, values) => (await db.query(`EXPLAIN (ANALYZE, BUFFERS, COSTS OFF) ${sql}`, values)).rows.map((row) => row["QUERY PLAN"]).join("\n    ");
  // Те же запросы, что в searchOrderRows (orders-db.ts) и clients (crm.ts).
  const orders = await plan(`SELECT o.id FROM orders o WHERE o.id IN (SELECT id FROM orders WHERE id = $1 UNION SELECT id FROM orders WHERE name ILIKE $2 UNION SELECT id FROM orders WHERE length($3) >= 3 AND phone LIKE '%' || $3 || '%' UNION SELECT order_id FROM order_items WHERE name ILIKE $2) ORDER BY o.id DESC LIMIT 100`, [-1, "%Попеску 1999%", "1999"]);
  const crm = await plan(`SELECT c.id FROM crm_clients c WHERE ($1='%%' OR c.id IN (SELECT id FROM crm_clients WHERE name ILIKE $1 UNION SELECT id FROM crm_clients WHERE phone LIKE $1 UNION SELECT id FROM crm_clients WHERE tags ILIKE $1)) ORDER BY c.id DESC LIMIT 300`, ["%Ольги 1999%"]);
  const usesIndex = /Bitmap Index Scan on (orders_name_trgm|crm_clients_name_trgm)/.test(orders + crm);
  record("Поиск по подстроке в заказах и CRM идёт по trigram-индексу", 2, (/orders_name_trgm/.test(orders) ? 0 : 1) + (/crm_clients_name_trgm/.test(crm) ? 0 : 1),
    `${usesIndex ? "индексы используются" : "индекс НЕ используется"}\n  Заказы:\n    ${orders}\n  CRM:\n    ${crm}`);
}

await db.end();
const failed = results.filter((item) => item.hits > 0);
console.log(`\n=== ИТОГ ===\nпроверок: ${results.length}, с проблемами: ${failed.length}`);
for (const item of failed) console.log("  !! " + item.name);
process.exitCode = failed.length ? 1 : 0;
