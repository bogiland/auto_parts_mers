// Срок и отзыв ссылки на чек. Прогоняется циклом.
//   node qa/p1-receipt-life-check.mjs [id заказа] [кругов] [http://localhost:3000]
// Без id берётся последний заказ, выданный проверкой чека (qa/p1-receipt-check.mjs).
// Срок двигается прямо в локальной базе: ждать 30 дней ради проверки нельзя.
import { BASE, OWNER, database, mustHave, staffApi, staffLogin } from "./lib/qa-kit.mjs";

const numbers = process.argv.slice(2).filter((arg) => /^\d+$/.test(arg)).map(Number);
const { db, q } = await database();
const orderId = numbers[0] ?? (await q("SELECT id FROM orders WHERE comment='автопроверка П1, чек' AND receipt_token IS NOT NULL ORDER BY id DESC LIMIT 1"))[0]?.id;
const rounds = numbers[1] ?? 3;
mustHave(orderId ? 1 : 0, "заказ с чеком — сначала node qa/p1-receipt-check.mjs");
const [{ receipt_token: token }] = await q("SELECT receipt_token FROM orders WHERE id=$1", [orderId]);
mustHave(token ? 1 : 0, "чек у заказа");
const staff = await staffLogin(OWNER);
const open = async () => (await fetch(`${BASE}/ru/receipt/${token}`, { redirect: "manual" })).status;

let expiredHits = 0, revokedHits = 0, liveMisses = 0;
const lines = [];
for (let round = 1; round <= rounds; round++) {
  await q("UPDATE orders SET receipt_revoked=0, receipt_expires_at='2099-01-01T00:00:00.000Z' WHERE id=$1", [orderId]);
  const live = await open();
  if (live !== 200) liveMisses++;
  await q("UPDATE orders SET receipt_expires_at='2020-01-01T00:00:00.000Z' WHERE id=$1", [orderId]);
  const expired = await open();
  if (expired !== 404) expiredHits++;
  await q("UPDATE orders SET receipt_expires_at='2099-01-01T00:00:00.000Z' WHERE id=$1", [orderId]);
  const { order } = await staffApi(staff, "orders", { action: "order-detail", id: orderId });
  const revoke = await staffApi(staff, "orders", { action: "receipt-revoke", id: orderId, version: order.version }).then(() => 200, (error) => error.message);
  const revoked = await open();
  if (revoked !== 404) revokedHits++;
  lines.push(`круг ${round}: живая ${live} · просроченная ${expired} · отзыв ${revoke} → ${revoked}`);
}
// Ссылка остаётся отозванной: проверочный чек не должен открываться после прогона.
console.log(`\n### Срок и отзыв ссылки на чек (заказ id ${orderId})`);
console.log(`  прогонов: ${rounds} · живая не открылась: ${liveMisses} · просроченная открылась: ${expiredHits} · отозванная открылась: ${revokedHits}`);
for (const line of lines) console.log("  " + line);
await db.end();
process.exitCode = expiredHits || revokedHits || liveMisses ? 1 : 0;
