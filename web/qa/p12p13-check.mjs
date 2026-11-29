// Проверка П12 и П13 настоящим браузером на production-сборке (локальная база).
//   node qa/p12p13-check.mjs                    — новая версия на :3000
//   node qa/p12p13-check.mjs --clicks-only http://localhost:3001 --old   — только счёт кликов на старой версии
//
//  П12: «−1» открывает поле с ценой сайта; после продажи строка не уезжает; плашка «Отменить» с отсчётом;
//       10 кругов «продал → отменил → продал» через интерфейс — остаток и выручка сходятся с журналом;
//       расход 2000 $ сохраняет сумму, валюту и курс; смена курса прошлый расход не меняет;
//       карточка донора «вложено / продано / осталось»; в админке нет «MDL» и «L.»; оператор деньги не открывает.
//  П13: заказ от звонка до выдачи с чеком — клики считаются обработчиком на странице; двойной клик по кнопкам
//       статуса не ставит соседний статус; отмена только с подтверждением; панель после «Выдан» открыта,
//       «Чек» на первом экране, ссылка на чек — в тексте сообщения.
import { chromium } from "playwright";
import pg from "pg";
import "../scripts/env.mjs";

const args = process.argv.slice(2);
const clicksOnly = args.includes("--clicks-only");
const old = args.includes("--old");
const BASE = args.find((arg) => arg.startsWith("http")) ?? "http://localhost:3000";
const SECRET = process.env.NAA_QA_PASSWORD ?? "proverka-p2-2026-stroka";
if (!/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "")) { console.error("Только для локальной базы."); process.exit(1); }
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const q = async (sql, values = []) => (await db.query(sql, values)).rows;
const results = [];
const record = (name, runs, hits, detail) => { results.push({ name, hits }); console.log(`\n### ${name}\n  прогонов: ${runs} · проблема воспроизвелась: ${hits}\n  ${detail}`); };
const mask = (phone) => phone.replace(/^(\+\d{5})\d+(\d{2})$/, "$1***$2");

// Каждый вход — со своего тестового адреса: лимит попыток входа (П2) считает по адресу.
let logins = Math.floor(Math.random() * 150);
async function login(phone) {
  const res = await fetch(`${BASE}/api/staff/login`, { method: "POST", headers: { Origin: BASE, "Content-Type": "application/json", "x-forwarded-for": `198.51.100.${100 + (logins++ % 150)}` }, body: JSON.stringify({ phone, password: SECRET }) });
  if (res.status !== 200) throw new Error(`вход ${mask(phone)}: ${res.status}`);
  return (res.headers.getSetCookie?.() ?? []).map((raw) => raw.split(";")[0]);
}
const browser = await chromium.launch({ channel: "chrome" });
async function staffPage(phone, viewport = { width: 1440, height: 900 }) {
  const cookies = await login(phone);
  const context = await browser.newContext({ viewport });
  await context.addCookies(cookies.map((pair) => { const i = pair.indexOf("="); return { name: pair.slice(0, i), value: pair.slice(i + 1), url: BASE }; }));
  const page = await context.newPage();
  // Счётчик настоящих кликов: каждый клик мышью по странице, кроме ввода текста.
  await page.addInitScript(() => { window.__clicks = 0; document.addEventListener("click", (event) => { if (event.isTrusted) window.__clicks++; }, true); });
  // viber:// и t.me не открываем по-настоящему: важно, что ссылка нажата.
  await context.route(/t\.me|wa\.me/, (route) => route.fulfill({ status: 204, body: "" }));
  page.on("popup", (popup) => void popup.close().catch(() => {}));
  return { context, page, cookieHeader: cookies.join("; ") };
}
const clicks = (page) => page.evaluate(() => window.__clicks);

/* ---------- П13: счёт кликов «звонок → выдача с чеком», самовывоз ---------- */
await q("INSERT INTO catalog_products(id,name,sku,price_mdl,stock,price_mode,demo_tag,created_at) VALUES('p13-qa-mirror','Зеркало проверочное П13','P13-QA-1',800,50,'fixed','p12-qa',now()::text) ON CONFLICT (id) DO UPDATE SET stock=50, hidden=0");
async function callToIssue(page, runs) {
  const counts = [];
  for (let run = 0; run < runs; run++) {
    await page.goto(`${BASE}/admin/orders`, { waitUntil: "networkidle" });
    let total = 0;
    const step = async (action) => { const before = await clicks(page); await action(); total += (await clicks(page)) - before; };
    await step(() => page.getByRole("button", { name: "Заказ по телефону" }).click());
    await page.getByPlaceholder("+373 777 45 636").fill("+37377799101");
    await page.getByLabel("Найти деталь по названию или артикулу").fill("Зеркало проверочное П13");
    const add = page.locator(".admin-detail .admin-list .admin-row").filter({ hasText: "Зеркало проверочное П13" }).locator("button.admin-icon-button").first();
    await add.waitFor();
    await step(() => add.click());
    if (old) {
      await step(() => page.getByRole("button", { name: "Создать заказ" }).click());
      await page.locator(".admin-detail").getByRole("button", { name: "Подтверждён", exact: true }).waitFor();
      await step(() => page.locator(".admin-detail").getByRole("button", { name: "Подтверждён", exact: true }).click());
      await page.locator(".admin-detail").getByRole("button", { name: "Готов к выдаче", exact: true }).waitFor();
      await step(() => page.locator(".admin-detail").getByRole("button", { name: "Готов к выдаче", exact: true }).click());
      await page.locator(".admin-detail").getByRole("button", { name: "Выдан", exact: true }).waitFor();
      await step(() => page.locator(".admin-detail").getByRole("button", { name: "Выдан", exact: true }).click());
      await page.locator(".admin-detail").getByRole("button", { name: "Чек", exact: true }).waitFor();
      await step(() => page.locator(".admin-detail").getByRole("button", { name: "Чек", exact: true }).click());
      await page.getByRole("link", { name: "Отправить в Viber" }).waitFor();
      await step(() => page.getByRole("link", { name: "Отправить в Viber" }).click({ noWaitAfter: true }));
    } else {
      await step(() => page.locator("[data-create-order=confirm]").click());
      await page.locator("[data-order-status=confirmed]").waitFor();
      await step(() => page.locator("[data-rail=issued]").click());
      await page.locator("[data-receipt-open]").waitFor();
      await step(() => page.locator("[data-send=viber]").click({ noWaitAfter: true }));
      await step(() => page.locator("[data-message-sent-yes]").click());
      await page.locator("[data-message-sent]").waitFor();
    }
    counts.push(total);
  }
  return counts;
}

if (clicksOnly) {
  // Каждый прогон — в новой вкладке: старая версия открывает viber:// в этой же вкладке, и после этого она замирает.
  const counts = [];
  for (let run = 0; run < 3; run++) { const { context, page } = await staffPage("+37360900022"); counts.push(...(await callToIssue(page, 1))); await context.close(); }
  const context = { close: async () => {} };
  console.log(`${old ? "ДО" : "ПОСЛЕ"} (${BASE}): клики «звонок → выдача с чеком → сообщение в Viber», самовывоз: ${counts.join(", ")}`);
  await context.close(); await browser.close(); await db.end(); process.exit(0);
}

{
  const { context, page } = await staffPage("+37360900022");
  const counts = await callToIssue(page, 3);
  // Проверяем последний заказ: выдан, чек есть, деньги записаны, отметка «сообщение отправлено» стоит.
  const [order] = await q("SELECT id, status, receipt_token, message_sent_at FROM orders WHERE phone='+37377799101' ORDER BY id DESC LIMIT 1");
  const [money] = await q("SELECT COALESCE(SUM(amount_rub),0)::int s FROM money_entries WHERE order_id=$1", [order.id]);
  const panelOpen = await page.locator("[data-order-card]").isVisible();
  const receiptBox = await page.locator("[data-receipt-open]").boundingBox();
  const text = await page.locator("[data-message-text]").inputValue();
  const bad = counts.filter((n) => n > 6).length + (order.status !== "issued" || !order.receipt_token || !order.message_sent_at ? 1 : 0) + (money.s !== 800 ? 1 : 0)
    + (panelOpen ? 0 : 1) + (receiptBox && receiptBox.y + receiptBox.height <= 900 ? 0 : 1) + (text.includes(`/receipt/${order.receipt_token}`) ? 0 : 1);
  record("П13: звонок → выдача с чеком за ≤ 6 кликов (самовывоз)", counts.length, bad,
    `клики: ${counts.join(", ")}; заказ № ${order.id + 1000}: ${order.status}, чек ${order.receipt_token ? "есть" : "нет"}, отметка «отправлено» ${order.message_sent_at ? "стоит" : "нет"}, в деньгах ${money.s} руб.; панель после «Выдан» ${panelOpen ? "открыта" : "закрылась"}; «Чек» на первом экране: ${receiptBox ? `y=${Math.round(receiptBox.y)} при высоте 900` : "нет"}; ссылка на чек в тексте: ${text.includes("/receipt/") ? "есть" : "нет"}`);

  /* Двойной клик по каждой кнопке статуса */
  let jumped = 0, runs = 0; const notes = [];
  for (let round = 0; round < 5; round++) {
    await page.goto(`${BASE}/admin/orders`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Заказ по телефону" }).click();
    await page.getByPlaceholder("+373 777 45 636").fill("+37377799102");
    await page.getByLabel("Найти деталь по названию или артикулу").fill("Зеркало проверочное П13");
    await page.locator(".admin-detail .admin-list .admin-row").filter({ hasText: "Зеркало проверочное П13" }).locator("button.admin-icon-button").first().click();
    await page.locator("[data-create-order=draft]").click();
    await page.locator("[data-order-status=received]").waitFor();
    for (const [button, expected] of [["confirmed", "confirmed"], ["ready", "ready"], ["issued", "issued"]]) {
      runs++;
      await page.locator(`[data-rail=${button}]`).dblclick();
      await page.locator(`[data-order-status=${expected}]`).waitFor({ timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(400);
      const [row] = await q("SELECT status FROM orders WHERE phone='+37377799102' ORDER BY id DESC LIMIT 1");
      const steps = await q("SELECT COUNT(*)::int n FROM order_status_history WHERE order_id=(SELECT id FROM orders WHERE phone='+37377799102' ORDER BY id DESC LIMIT 1) AND to_status=$1", [expected]);
      if (row.status !== expected || steps[0].n !== 1) { jumped++; notes.push(`${button}: стало ${row.status}, записей ${steps[0].n}`); }
    }
  }
  record("П13: двойной клик по кнопке статуса не ставит соседний", runs, jumped, notes.join("; ") || "5 заказов × 3 кнопки, каждый раз ровно один шаг");

  /* Кнопки на постоянных местах и отмена с подтверждением */
  await page.goto(`${BASE}/admin/orders`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Заказ по телефону" }).click();
  await page.getByPlaceholder("+373 777 45 636").fill("+37377799103");
  await page.getByLabel("Найти деталь по названию или артикулу").fill("Зеркало проверочное П13");
  await page.locator(".admin-detail .admin-list .admin-row").filter({ hasText: "Зеркало проверочное П13" }).locator("button.admin-icon-button").first().click();
  await page.locator("[data-create-order=draft]").click();
  await page.locator("[data-order-status=received]").waitFor();
  const layout = async () => page.locator("[data-status-rail] [data-rail]").evaluateAll((nodes) => nodes.map((node) => `${node.dataset.rail}@${Math.round(node.getBoundingClientRect().x)}`).join(" "));
  const before = await layout();
  await page.locator("[data-rail=confirmed]").click();
  await page.locator("[data-order-status=confirmed]").waitFor();
  const after = await layout();
  await page.locator("[data-rail=cancelled]").click();
  const asked = await page.locator("[data-confirm=cancelled]").isVisible();
  const [still] = await q("SELECT status FROM orders WHERE phone='+37377799103' ORDER BY id DESC LIMIT 1");
  await page.locator("[data-confirm=cancelled] textarea").fill("Проверка П13: клиент передумал");
  await page.locator("[data-confirm-yes]").click();
  await page.locator("[data-order-status=cancelled]").waitFor();
  record("П13: кнопки статусов на постоянных местах, отмена — с подтверждением", 1, (before === after ? 0 : 1) + (asked && still.status === "confirmed" ? 0 : 1),
    `до: ${before}; после «Подтвердить»: ${after}; «Отменить…» открыло подтверждение: ${asked}, статус до подтверждения: ${still.status}`);
  await context.close();
}

/* ---------- П12: «−1» в списке деталей ---------- */
{
  await q("INSERT INTO catalog_products(id,name,sku,price_mdl,stock,price_mode,demo_tag,created_at) VALUES('p12-qa-lamp','Фара проверочная П12','P12-QA-1',4390,30,'fixed','p12-qa','2020-01-01') ON CONFLICT (id) DO UPDATE SET stock=30, price_mdl=4390, hidden=0");
  // Отсчёт — от текущего состояния: в базе могут быть записи прошлых прогонов.
  const state = async () => (await q(`SELECT p.stock, (SELECT COALESCE(SUM(delta),0)::int FROM stock_moves WHERE product_id=p.id) moves,
    (SELECT COALESCE(SUM(amount_rub),0)::int FROM money_entries WHERE product_id=p.id) money,
    (SELECT COUNT(*)::int FROM money_entries WHERE product_id=p.id AND kind='offline_sale') sales,
    (SELECT COUNT(*)::int FROM money_entries WHERE product_id=p.id AND kind='offline_undo') undos FROM catalog_products p WHERE id='p12-qa-lamp'`))[0];
  const { context, page } = await staffPage("+37360900022");
  try { await page.goto(`${BASE}/admin/inventory`); await page.evaluate(() => sessionStorage.clear()); } catch { /* пусто */ }
  await page.goto(`${BASE}/admin/inventory?q=P12-QA-1`, { waitUntil: "networkidle" });
  const row = page.locator(".admin-part-row").filter({ hasText: "Фара проверочная П12" });
  const shownStock = async () => Number((await page.locator("[data-part-stock=p12-qa-lamp]").textContent())?.replace(/\D/g, ""));
  const waitStock = (value) => page.waitForFunction((want) => document.querySelector("[data-part-stock=p12-qa-lamp]")?.textContent?.replace(/\D/g, "") === String(want), value, { timeout: 15000 });
  const base0 = await state();
  const boxBefore = await row.boundingBox();
  await page.locator("[data-sell=p12-qa-lamp]").click();
  const prefilled = await page.locator("[data-sell-form=p12-qa-lamp] input[name=price-amount]").inputValue();
  await page.locator("[data-sell-form=p12-qa-lamp] input[name=price-amount]").fill("4000");
  await page.locator("[data-sell-confirm]").click();
  await waitStock(29);
  const bar = page.locator("[data-undo-bar]").first();
  await bar.waitFor();
  const barText = (await bar.textContent())?.replace(/ /g, " ");
  const boxAfter = await row.boundingBox();
  await page.reload({ waitUntil: "networkidle" });
  await page.locator("[data-undo-bar]").first().waitFor({ timeout: 5000 }).catch(() => {});
  const barAfterReload = await page.locator("[data-undo-bar]").count();
  await page.locator("[data-undo]").first().click();
  await waitStock(30);
  const after0 = await state();
  record("П12: «−1» — поле с ценой сайта, строка на месте, плашка «Отменить» живёт и после обновления",
    1, (prefilled === "4390" ? 0 : 1) + (Math.abs((boxBefore?.y ?? 0) - (boxAfter?.y ?? -99)) < 2 ? 0 : 1) + (/4 000 руб\./.test(barText ?? "") && /Отменить можно ещё (4:5\d|5:00)/.test(barText ?? "") ? 0 : 1) + (barAfterReload ? 0 : 1)
      + (after0.sales - base0.sales === 1 && after0.undos - base0.undos === 1 && after0.money === base0.money && after0.stock === 30 ? 0 : 1),
    `подставлено «${prefilled}»; строка y ${Math.round(boxBefore?.y ?? 0)} → ${Math.round(boxAfter?.y ?? 0)}; плашка: «${barText?.trim()}»; после обновления страницы плашек ${barAfterReload}; деньги: +${after0.sales - base0.sales} продажа, +${after0.undos - base0.undos} отмена, итог изменился на ${after0.money - base0.money} руб.; остаток ${after0.stock}`);

  // 10 кругов «продал → отменил → продал» через интерфейс. Каждый шаг ждёт, пока остаток в строке обновится.
  let mismatches = 0; const notes = [];
  const start = await state();
  for (let round = 1; round <= 10; round++) {
    const stock = await shownStock();
    await page.locator("[data-sell=p12-qa-lamp]").click(); await page.locator("[data-sell-confirm]").click(); await waitStock(stock - 1);
    await page.locator("[data-undo]").first().click(); await waitStock(stock);
    await page.locator("[data-sell=p12-qa-lamp]").click(); await page.locator("[data-sell-confirm]").click(); await waitStock(stock - 1);
    const now = await state();
    const ok = now.stock === start.stock - round && (await shownStock()) === now.stock && now.stock - start.stock === now.moves - start.moves && now.money - start.money === 4390 * round;
    if (!ok) { mismatches++; notes.push(`круг ${round}: остаток ${now.stock}, журнал склада ${now.moves - start.moves}, деньги +${now.money - start.money}`); }
  }
  const end = await state();
  record("П12: 10 кругов «продал → отменил → продал» через интерфейс", 10, mismatches,
    notes.join("; ") || `остаток ${start.stock} → ${end.stock} (−10), журнал склада ${end.moves - start.moves}, продаж +${end.sales - start.sales}, отмен +${end.undos - start.undos}, выручка +${(end.money - start.money).toLocaleString("ru-RU")} руб. = 10 × 4 390`);
  await context.close();
}

/* ---------- П12: расход 2000 $, смена курса, карточка донора ---------- */
{
  const { context, page } = await staffPage("+37360900021");
  // Своя машина и детали на каждый прогон: суммы прошлых прогонов не смешиваются.
  const run = Date.now().toString(36);
  const donorId = `p12-qa-donor-${run}`, model = `E-Class (проверка П12 ${run})`;
  await q("INSERT INTO donors(id,make,model,year,created_at,demo_tag) VALUES($1,'Mercedes-Benz',$2,2011,now()::text,'p12-qa')", [donorId, model]);
  await q(`INSERT INTO catalog_products(id,name,sku,price_mdl,stock,price_mode,demo_tag,donor_id,created_at) VALUES
    ($1||'-1','Фара донора П12','P12-QA-D1-'||$2,3000,1,'fixed','p12-qa',$1,now()::text),($1||'-2','Дверь донора П12','P12-QA-D2-'||$2,2500,1,'fixed','p12-qa',$1,now()::text),
    ($1||'-3','Капот донора П12','P12-QA-D3-'||$2,1800,1,'fixed','p12-qa',$1,now()::text),($1||'-4','Зеркало донора П12','P12-QA-D4-'||$2,900,1,'fixed','p12-qa',$1,now()::text)`, [donorId, run]);
  const [settingsRow] = await q("SELECT value FROM settings WHERE id=1");
  const original = JSON.parse(settingsRow.value);
  const usd = Number(original.rates?.usd ?? 16.5);

  // Расход «Покупка донора» 2000 $ через форму.
  await page.goto(`${BASE}/admin/expenses`, { waitUntil: "networkidle" });
  await page.locator("[data-add-expense]").click();
  await page.locator("[data-expense-form] select[name=category]").selectOption("donor_purchase");
  await page.locator("[data-expense-form] input[name=expense-amount]").fill("2000");
  await page.locator("[data-expense-form] select[name=expense-currency]").selectOption("USD");
  const rate = await page.locator("[data-expense-form] input[name=expense-rate]").inputValue();
  const preview = await page.locator("[data-expense-form] [data-money-rub]").textContent();
  await page.locator("[data-expense-form] select[name=donorId]").selectOption(donorId);
  await page.locator("[data-save-expense]").click();
  await page.locator("[data-expense-form]").waitFor({ state: "detached" });
  const [stored] = await q("SELECT id, amount_rub, amount::float, currency, rate::float FROM expenses WHERE donor_id=$1 AND category='donor_purchase' AND NOT voided ORDER BY id DESC LIMIT 1", [donorId]);
  // Расход на разборку 500 руб. — из карточки донора.
  await page.goto(`${BASE}/admin/donors`, { waitUntil: "networkidle" });
  const card = page.locator(".admin-sub-card").filter({ hasText: model }).first();
  await card.getByRole("button", { name: "Изменить" }).click();
  await page.locator("[data-add-donor-expense]").click();
  await page.locator("[data-expense-form] input[name=expense-amount]").fill("500");
  await page.locator("[data-save-expense]").click();
  await page.locator("[data-expense-form]").waitFor({ state: "detached" });
  // Две детали донора проданы: одна офлайн, одна заказом с выдачей.
  const api = async (endpoint, body) => (await page.request.post(`${BASE}/api/staff/${endpoint}`, { headers: { Origin: BASE }, data: body })).json();
  await api("parts", { action: "sell-offline", id: `${donorId}-1`, price: 3000 });
  const created = await api("orders", { action: "create-call-order", phone: "+37377799104", deliveryMethod: "pickup", paymentMethod: "receipt", confirmNow: true, items: [{ id: `${donorId}-2`, quantity: 1 }] });
  await api("orders", { action: "issue-receipt", id: created.id, from: "confirmed" });
  // Курс поменяли.
  await q("UPDATE settings SET value=$1 WHERE id=1", [JSON.stringify({ ...original, rates: { ...original.rates, usd: usd + 1.3 } })]);
  await page.goto(`${BASE}/admin/donors`, { waitUntil: "networkidle" });
  await page.locator(".admin-sub-card").filter({ hasText: model }).first().getByRole("button", { name: "Изменить" }).click();
  await page.locator("[data-donor-expenses] .admin-row").first().waitFor();
  const summary = (await page.locator("[data-donor-summary]").textContent())?.replace(/\s+/g, " ").trim();
  const purchaseLine = (await page.locator("[data-donor-purchase]").textContent())?.replace(/\s+/g, " ").trim();
  const [after] = await q("SELECT amount_rub, rate::float FROM expenses WHERE id=$1", [stored.id]);
  await q("UPDATE settings SET value=$1 WHERE id=1", [settingsRow.value]);
  const expectedInvested = Math.round(2000 * usd) + 500;
  const fmt = (n) => n.toLocaleString("ru-RU").replace(/ /g, " ");
  const want = `Вложено ${fmt(expectedInvested)} руб. · продано ${fmt(5500)} руб. · осталось 2 детали`;
  record("П12: донор 2000 $ + 500 на разборку + две проданные детали; смена курса прошлое не меняет", 1,
    (rate === String(usd) ? 0 : 1) + (stored.amount === 2000 && stored.currency === "USD" && stored.rate === usd ? 0 : 1) + (summary?.replace(/ /g, " ").includes(want) ? 0 : 1) + (/2 000 \$ по курсу/.test(purchaseLine?.replace(/ /g, " ") ?? "") ? 0 : 1) + (after.amount_rub === stored.amount_rub && after.rate === usd ? 0 : 1),
    `курс в форме подставлен ${rate}, предпросмотр «${preview?.trim()}»; в базе: ${stored.amount} ${stored.currency} по ${stored.rate} = ${stored.amount_rub} руб.; в карточке: «${summary}»; строка покупки: «${purchaseLine}»; после смены курса на ${usd + 1.3}: ${after.amount_rub} руб. по ${after.rate} (было ${stored.amount_rub})`);

  /* Раздел «Деньги» и отсутствие MDL / L. в админке */
  let found = 0; const notes = [];
  for (const path of ["/admin/dashboard", "/admin/money", "/admin/expenses", "/admin/inventory", "/admin/orders", "/admin/donors", "/admin/costs", "/admin/returns", "/admin/reports"]) {
    const response = await page.goto(BASE + path, { waitUntil: "networkidle" });
    // Страница ошибки тоже «чистая» от MDL — поэтому сначала код ответа.
    if (response?.status() !== 200) { found++; notes.push(`${path}: ответ ${response?.status()}`); continue; }
    const text = await page.locator("main, body").first().innerText();
    // Курсы в «Настройках» называют MDL намеренно — это ввод курса, а не сумма.
    const bad = text.match(/\d[\d\s]*\s?(L\.?|MDL|лей)(?![a-zа-я])/g);
    if (bad) { found++; notes.push(`${path}: ${[...new Set(bad)].join(", ")}`); } else notes.push(`${path}: чисто`);
  }
  record("П12: суммы в админке только в руб. ПМР", 9, found, notes.join("; "));
  await page.goto(`${BASE}/admin/money`, { waitUntil: "networkidle" });
  const moneyCards = await page.locator("[data-money-card]").count();
  const offlineRow = await page.locator("[data-money-entry=offline_sale]").count();
  record("П12: раздел «Деньги» показывает поступления, возвраты, расходы и прибыль", 1, moneyCards === 5 && offlineRow > 0 ? 0 : 1, `карточек ${moneyCards}, строк офлайн-продаж в журнале ${offlineRow}`);
  await context.close();
}

/* ---------- П12: оператор деньги не видит ---------- */
{
  const { context, page, cookieHeader } = await staffPage("+37360900022");
  let leaks = 0; const notes = [];
  for (const path of ["/admin/money", "/admin/expenses", "/admin/costs", "/admin/reports"]) {
    const res = await page.goto(BASE + path);
    if (res?.status() !== 404) { leaks++; notes.push(`${path}: ${res?.status()}`); } else notes.push(`${path}: 404`);
  }
  for (const action of ["save-expense", "expense-history", "donor-expenses"]) {
    const res = await fetch(`${BASE}/api/staff/money`, { method: "POST", headers: { Origin: BASE, Cookie: cookieHeader, "Content-Type": "application/json" }, body: JSON.stringify({ action, id: 1, donorId: "p12-qa-donor", category: "rent", amount: 1, spentOn: "2026-11-01" }) });
    if (res.status !== 404) { leaks++; notes.push(`API ${action}: ${res.status}`); } else notes.push(`API ${action}: 404`);
  }
  await page.goto(`${BASE}/admin/donors`, { waitUntil: "networkidle" });
  const donorMoney = await page.locator("[data-donor-finance], [data-donor-money]").count();
  const nav = await page.locator(".admin-nav-item").allInnerTexts();
  const menu = nav.filter((item) => /Деньги|Расходы|Себестоимость|Экспорт/.test(item));
  await page.goto(`${BASE}/admin/orders`, { waitUntil: "networkidle" });
  const exportButton = await page.locator("[data-export]").count();
  if (donorMoney || menu.length || exportButton) leaks++;
  notes.push(`сумм в карточках доноров: ${donorMoney}; пунктов денег в меню: ${menu.length}; кнопка экспорта: ${exportButton}`);
  record("П12: оператор раздел денег не открывает", 8, leaks, notes.join("; "));
  await context.close();
}

/* ---------- П13: экспорт кнопкой в «Заказах» ---------- */
{
  const { context, page } = await staffPage("+37360900021");
  const old = await page.goto(`${BASE}/admin/export`);
  const redirected = page.url().endsWith("/admin/orders");
  await page.locator("[data-export]").click();
  await page.locator("[data-export-form] input[type=password]").fill(SECRET);
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.locator("[data-export-form] button[type=submit]").click()]);
  const name = download.suggestedFilename();
  const nav = await page.locator(".admin-nav-item").allInnerTexts();
  record("П13: экспорт — кнопкой в «Заказах», старый адрес ведёт туда", 1, (redirected ? 0 : 1) + (name === "naa-orders.csv" ? 0 : 1) + (nav.some((item) => /Экспорт/.test(item)) ? 1 : 0),
    `/admin/export → ${redirected ? "/admin/orders" : page.url()} (${old?.status()}); выгрузка после пароля: ${name}; пункта «Экспорт» в меню: ${nav.some((item) => /Экспорт/.test(item)) ? "есть" : "нет"}`);
  await context.close();
}

await browser.close();
await db.end();
const failed = results.filter((item) => item.hits > 0);
console.log(`\n=== ИТОГ ===\nпроверок: ${results.length}, с проблемами: ${failed.length}`);
for (const item of failed) console.log("  !! " + item.name);
process.exitCode = failed.length ? 1 : 0;
