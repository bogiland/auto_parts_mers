// П31: откат тестовых записей проверок Б1–Б4 штатными операциями админки, по образцу П0/П9 (qa/p9-rollback.mjs).
// Строки не удаляются: заказ отменяется или возвращается (остаток возвращается обратным движением),
// детали и машины снимаются с витрины, баннер выключается. Каждый шаг пишется в историю и журнал.
//
//   node qa/p31-rollback.mjs [http://localhost:3000]           — показать, что будет сделано
//   node qa/p31-rollback.mjs --apply [http://localhost:3000]   — выполнить
//   --p31 — вместе с записями самих проверок П31
//
// Только для локальной базы.
import { OWNER, database, staffApi, staffLogin, call } from "./lib/qa-kit.mjs";

const apply = process.argv.includes("--apply");
const COMMENT = "Откат тестовых записей проверок Б1–Б4 (П31)";
const { db, q } = await database();

// Заказы № 2171–2188 (id = номер − 1000): Б3 (повторы, utm, заказ с телефона), Б1 и П12/П13.
// --p31: плюс записи самих проверок П31 (заказы с 2189: «автопроверка П1/П2», нагрузка экранирования, обращение П14),
// их заявки и детали с меткой p31-qa.
const own = process.argv.includes("--p31");
const orders = await q(`SELECT id, status, receipt_token IS NOT NULL AND receipt_revoked = 0 AS receipt FROM orders
  WHERE status NOT IN ('cancelled','returned') AND (id BETWEEN 1171 AND 1188 ${own ? "OR id >= 1189" : ""}) ORDER BY id`);
const inquiries = own ? await q("SELECT id FROM inquiries WHERE created_at >= '2026-12-09' AND status NOT IN ('closed','ordered','unavailable') ORDER BY id") : [];
// Донор Б1 с деталями, детали проверки экранирования П2 (метка xssmxep9bji) и детали машин проверок П12–П15,
// которые остались на витрине. Новые проверки П31 помечены p31-qa.
// Плюс всё, что по журналу завели проверочные учётки «Проверка П2 …» (П21–П22 и др.): иначе такие детали
// остаются в «Новых поступлениях» на главной. Записи, заведённые людьми, не трогаются.
const byQa = (action, column) => `EXISTS (SELECT 1 FROM staff_audit a WHERE a.action = '${action}' AND a.actor_name LIKE 'Проверка%' AND strpos(a.details, ${column}) = 1)`;
const donors = await q(`SELECT d.id FROM donors d WHERE d.visible = 1 AND (d.id = 'donor-43177a4e703f' OR d.demo_tag IN ('p12-qa','p31-qa') OR ${byQa("Новый донор", "d.id || ':'")})`);
const parts = await q(`SELECT p.id FROM catalog_products p LEFT JOIN donors d ON d.id = p.donor_id
  WHERE p.hidden = 0 AND (p.donor_id = 'donor-43177a4e703f' OR p.name LIKE 'xssmxep9bji%' OR p.demo_tag IN ('p12-qa','p31-qa-xss'${own ? ",'p31-qa'" : ""}) OR d.demo_tag = 'p12-qa'
    OR EXISTS (SELECT 1 FROM staff_audit a WHERE a.action = 'Добавление детали' AND a.actor_name LIKE 'Проверка%' AND strpos(a.details, p.id) > 0)
    OR ${byQa("Новый донор", "p.donor_id || ':'")})`);
const brands = await q("SELECT id FROM ref_brands WHERE name LIKE 'xssmxep9bji%' AND NOT hidden");

console.log(`Заказов к откату: ${orders.length} (выданных — ${orders.filter((o) => o.status === "issued").length}); заявок закрыть: ${inquiries.length}; деталей снять с витрины: ${parts.length}; машин скрыть: ${donors.length}; брендов xss снять с витрины: ${brands.length}`);
if (!apply) { console.log("Это предпросмотр. Выполнить: node qa/p31-rollback.mjs --apply"); await db.end(); process.exit(0); }

const owner = await staffLogin(OWNER);
const done = { cancelled: [], returned: [], failed: [] };
for (const row of orders) {
  try {
    let { order } = await staffApi(owner, "orders", { action: "order-detail", id: row.id });
    if (row.status === "issued") {
      // Выданный: сначала отзыв ссылки на чек, потом «Возврат» — остаток вернётся обратным движением.
      if (row.receipt) { await staffApi(owner, "orders", { action: "receipt-revoke", id: row.id, version: order.version }); ({ order } = await staffApi(owner, "orders", { action: "order-detail", id: row.id })); }
      await staffApi(owner, "orders", { action: "order-status", id: row.id, status: "returned", version: order.version, comment: COMMENT });
      done.returned.push(row.id + 1000);
    } else {
      await staffApi(owner, "orders", { action: "order-status", id: row.id, status: "cancelled", version: order.version, comment: COMMENT });
      done.cancelled.push(row.id + 1000);
    }
  } catch (error) { done.failed.push(`№ ${row.id + 1000}: ${error.message}`); }
}
for (const { id } of inquiries) await call(owner, "/api/staff/action", { method: "POST", body: JSON.stringify({ action: "inquiry-status", id, status: "closed" }) });
let hidden = 0;
for (const { id } of parts) { try { await staffApi(owner, "parts", { action: "part-hidden", id, hidden: true }); hidden++; } catch (error) { done.failed.push(`деталь ${id}: ${error.message}`); } }
let donorsHidden = 0;
for (const { id } of donors) {
  const [d] = await q("SELECT * FROM donors WHERE id=$1", [id]);
  try {
    await staffApi(owner, "parts", { action: "save-donor", id, makeId: d.make_id, modelId: d.model_id, generationId: d.generation_id, make: d.make, model: d.model, generation: d.generation, year: d.year ?? "", engine: d.engine, mileage: d.mileage ?? "", note: d.note, dismantleReason: d.dismantle_reason ?? "", photos: JSON.parse(d.photos_json || "[]"), visible: false });
    donorsHidden++;
  } catch (error) { done.failed.push(`машина ${id}: ${error.message}`); }
}
let brandsHidden = 0;
for (const { id } of brands) if ((await call(owner, "/api/staff/reference", { method: "POST", body: JSON.stringify({ action: "brand-visibility", id, hidden: true }) })).status === 200) brandsHidden++;
// Баннер «QA П16…»: выключается той же формой, что у владельца (запись и отчёт остаются).
const adsList = await (await call(owner, "/api/staff/ads")).json().catch(() => ({ banners: [] }));
let bannersOff = 0;
for (const banner of adsList.banners ?? []) {
  if (!String(banner.advertiser).startsWith("QA П16") || !banner.enabled) continue;
  const res = await call(owner, "/api/staff/ads", { method: "POST", body: JSON.stringify({ ...banner, enabled: false }) });
  if (res.status === 200) bannersOff++; else done.failed.push(`баннер ${banner.id}: ${res.status}`);
}
console.log(`Отменено заказов: ${done.cancelled.length} (№ ${done.cancelled.join(", ") || "—"}); возвратов: ${done.returned.length} (№ ${done.returned.join(", ") || "—"})`);
console.log(`Заявок закрыто: ${inquiries.length}; деталей снято с витрины: ${hidden}; машин скрыто: ${donorsHidden}; брендов xss снято с витрины (строки не удаляются): ${brandsHidden}; баннеров выключено: ${bannersOff}`);
console.log(`Ошибок: ${done.failed.length}${done.failed.length ? " — " + done.failed.join("; ") : ""}`);
await db.end();
