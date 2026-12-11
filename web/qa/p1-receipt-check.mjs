// П1.3/П1.4 — чек по ссылке, фото выдачи, телефон в API.
//   node qa/p1-receipt-check.mjs [http://localhost:3000]
// П31: заказ создаётся тут же, с ответом «не робот», и доводится владельцем QA до «Выдан».
// Раньше скрипт требовал номер готового заказа и кабинет П1 с неизвестным паролем и падал на старте.
// Срок и отзыв ссылки — следующим шагом: node qa/p1-receipt-life-check.mjs <id заказа> [кругов].
import { BASE, OWNER, call, database, humanMode, mask, mustHave, placeOrder, qaProduct, staffApi, staffLogin, visitor } from "./lib/qa-kit.mjs";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const PHONE = "+37360666861";
const { db, q } = await database();
const product = await qaProduct(q);
const say = (line) => console.log(line);

const buyer = await visitor();
const placed = await placeOrder(buyer, crypto.randomUUID(), { product, phone: PHONE, name: "Проверка П1 чек", comment: "автопроверка П1, чек", delivery: "delivery", address: "Слободзея, ул. Проверочная 1" });
mustHave(placed.number ? 1 : 0, `заказ для проверки чека (ответ ${placed.status} ${placed.data.message ?? ""})`);
const orderId = Number(placed.number) - 1000; // номер заказа = id + 1000
say(`Сервер ${BASE}; заказ № ${placed.number} (id ${orderId}), телефон ${mask(PHONE)}; владелец ${mask(OWNER)}`);

const staff = await staffLogin(OWNER);
let { order } = await staffApi(staff, "orders", { action: "order-detail", id: orderId });
say(`\n### Телефон в обычном ответе API заказов`);
say(`  в ответе order-detail есть поле phone: ${Object.prototype.hasOwnProperty.call(order, "phone")}; маска: ${order.phoneMasked}`);
const revealed = await staffApi(staff, "orders", { action: "order-phone", id: orderId });
say(`  полный номер отдаётся отдельным действием order-phone: ${revealed.ok === true || Boolean(revealed.phone)}`);

for (let guard = 0; order.status !== "issued" && guard < 6; guard++) {
  const next = order.next.find((status) => !["cancelled", "returned"].includes(status));
  if (!next) break;
  await staffApi(staff, "orders", { action: "order-status", id: orderId, status: next, version: order.version, comment: "проверка П1" });
  ({ order } = await staffApi(staff, "orders", { action: "order-detail", id: orderId }));
}
say(`\n  статус заказа № ${order.number}: ${order.status}`);
mustHave(order.status === "issued" ? 1 : 0, "выданный заказ");

const photos = await staffApi(staff, "orders", { action: "issue-photos", id: orderId, photos: [{ src: PNG, closeup: false }], version: order.version });
const photoUrl = photos.photos?.[0]?.src ?? "";
const photoAnon = await fetch(BASE + photoUrl, { redirect: "manual" });
const photoStaff = await call(staff, photoUrl);
say(`\n### Фото выдачи`);
say(`  адрес фото: ${photoUrl.replace(/[a-f0-9]{32}/, "<файл>")}`);
say(`  без входа: ${photoAnon.status} · сотруднику: ${photoStaff.status} · лежит вне public: ${!photoUrl.startsWith("/uploads/")}`);

({ order } = await staffApi(staff, "orders", { action: "order-detail", id: orderId }));
const receipt = await staffApi(staff, "orders", { action: "receipt", id: orderId, version: order.version });
const token = receipt.token;
mustHave(token ? 1 : 0, "чек по ссылке");
say(`\n### Чек по ссылке`);
say(`  чек сформирован: ${receipt.ok === true} · срок до ${receipt.expiresAt ?? "—"}`);
const anon = await fetch(`${BASE}/ru/receipt/${token}`, { redirect: "manual" });
const anonHtml = await anon.text();
const asStaff = await call(staff, `/ru/receipt/${token}`);
const staffHtml = await asStaff.text();
const realPhone = revealed.phone ?? PHONE;
const problems = [];
if (anon.status !== 200) problems.push(`гость не открыл чек: ${anon.status}`);
if (anonHtml.includes(realPhone)) problems.push("гость видит полный телефон");
if (!/no-store/.test(anon.headers.get("cache-control") ?? "")) problems.push("чек кэшируется");
if (photoAnon.status === 200) problems.push("фото выдачи открывается без входа");
say(`  гость: ${anon.status}; видит полный телефон: ${anonHtml.includes(realPhone)}; видит адрес заказа: ${anonHtml.includes("Проверочная")}`);
say(`  сотрудник: ${asStaff.status}; видит полный телефон: ${staffHtml.includes(realPhone)}`);
say(`  заголовки гостю: cache-control=${anon.headers.get("cache-control")}; referrer-policy=${anon.headers.get("referrer-policy")}`);
say(`\nПроверка «не робот»: ${humanMode()}`);
say(`Проблем: ${problems.length}${problems.length ? " — " + problems.join("; ") : ""}`);
console.log(`\nORDER_ID=${orderId}\nORDER_NUMBER=${placed.number}`);
await db.end();
process.exitCode = problems.length ? 1 : 0;
