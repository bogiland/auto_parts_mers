// Проверка П14 и П15 настоящим браузером на локальной базе.
//   node qa/p14p15-check.mjs [http://localhost:3002]
//
//  П14: заявка «Узнать цену» → обращение (деталь уже выбрана) → предложение без «остатка» → «Отправил» →
//       заказ из обращения (источник «catalog», ссылка в обе стороны) → выдача. Деталь не вводится повторно.
//       Новое обращение: клиент находится по телефону, детали — по полю «Что нужно». Карточка кликается
//       целиком. Выдача поиска не прыгает. Очередь смены. Старые адреса «Заявки» и «Задачи» ведут на экран.
//  П15 (390×844): «+ Деталь» из нижнего меню открывает мастер (и повторно); 5 деталей с одного донора —
//       экраны, время, категория из типа; 120 $ — пересчёт до сохранения, в карточке руб. ПМР, в истории
//       120 $ и курс; перезагрузка посреди формы — введённое на месте; категория: две кнопки в строке, тип
//       из категории с RO и «без возврата».
import { chromium } from "playwright";
import pg from "pg";
import sharp from "sharp";
import "../scripts/env.mjs";
import { human, humanMode } from "./lib/qa-kit.mjs";

const BASE = process.argv.slice(2).find((arg) => arg.startsWith("http")) ?? "http://localhost:3002";
const SECRET = process.env.NAA_QA_PASSWORD ?? "proverka-p2-2026-stroka";
if (!/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "")) { console.error("Только для локальной базы."); process.exit(1); }
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const q = async (sql, values = []) => (await db.query(sql, values)).rows;
const results = [];
const record = (name, runs, hits, detail) => { results.push({ name, runs, hits }); console.log(`\n### ${name}\n  прогонов: ${runs} · проблема воспроизвелась: ${hits}\n  ${detail}`); };
const mask = (phone) => phone.replace(/^(\+\d{5})\d+(\d{2})$/, "$1***$2");
const OWNER = "+37360900021";
const tag = `p14-qa-${Date.now().toString(36)}`;

let logins = Math.floor(Math.random() * 150);
async function login(phone) {
  const res = await fetch(`${BASE}/api/staff/login`, { method: "POST", headers: { Origin: BASE, "Content-Type": "application/json", "x-forwarded-for": `198.51.100.${100 + (logins++ % 150)}` }, body: JSON.stringify({ phone, password: SECRET }) });
  if (res.status !== 200) throw new Error(`вход ${mask(phone)}: ${res.status}`);
  return (res.headers.getSetCookie?.() ?? []).map((raw) => raw.split(";")[0]);
}
const browser = await chromium.launch({ channel: "chrome" });
async function staffPage(phone, viewport = { width: 1440, height: 900 }) {
  const cookies = await login(phone);
  const context = await browser.newContext({ viewport, hasTouch: viewport.width < 500 });
  await context.addCookies(cookies.map((pair) => { const i = pair.indexOf("="); return { name: pair.slice(0, i), value: pair.slice(i + 1), url: BASE }; }));
  await context.route(/t\.me|wa\.me/, (route) => route.fulfill({ status: 204, body: "" }));
  const page = await context.newPage();
  page.on("popup", (popup) => void popup.close().catch(() => {}));
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return { context, page, cookies, errors };
}
const api = async (cookies, endpoint, body) => {
  const res = await fetch(`${BASE}/api/staff/${endpoint}`, { method: "POST", headers: { Origin: BASE, "Content-Type": "application/json", Cookie: cookies.join("; ") }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${endpoint} ${body.action}: ${res.status} ${data.message ?? ""}`);
  return data;
};
const photo = async (hue) => ({ name: `qa-${hue}.jpg`, mimeType: "image/jpeg", buffer: await sharp({ create: { width: 900, height: 900, channels: 3, background: { r: hue % 255, g: 120, b: 200 - (hue % 120) } } }).jpeg().toBuffer() });

/* ======================= П14 ======================= */
const product = `${tag}-mirror`;
await q("INSERT INTO catalog_products(id,name,sku,price_mdl,stock,price_mode,demo_tag,created_at,slug) VALUES($1,'Зеркало проверочное П14','P14-QA-1',700,5,'fixed','p12-qa','2020-01-01T00:00:00.000Z',$1)", [product]);
const owner = await staffPage(OWNER);

// 1. Заявка с сайта → обращение → предложение → заказ → выдача.
{
  const phone = `+3737790${String(Date.now()).slice(-4)}`;
  const ip14 = `203.0.113.${logins % 200}`;
  const res = await fetch(`${BASE}/api/inquiries`, { method: "POST", headers: { Origin: BASE, "Content-Type": "application/json", "x-forwarded-for": ip14 }, body: JSON.stringify({ agreed: true, ...(await human(null, ip14)), phone, productId: product, vehicle: "W212", source: "catalog" }) });
  const inquiry = await res.json();
  // П31: без ответа «не робот» заявка не создаётся — тогда прогон падает здесь, а не дальше «по пути».
  if (res.status !== 201) throw new Error(`Заявка с сайта не создана: ${res.status} ${inquiry.message ?? ""}`);
  const [kase] = await q("SELECT id, product_ids, source, stage FROM crm_cases WHERE inquiry_id=$1", [inquiry.id]);
  const { page, errors } = owner;
  await page.goto(`${BASE}/admin/requests`, { waitUntil: "networkidle" });
  await page.locator("[data-source=site]").click();
  const card = page.locator(`[data-case-open="${kase.id}"]`).first();
  // Карточка кликается целиком: щёлкаем в правый нижний угол, а не по заголовку.
  const box = await card.boundingBox();
  await page.mouse.click(box.x + box.width - 6, box.y + box.height - 6);
  const panel = page.locator(`[data-case-panel="${kase.id}"]`);
  await panel.waitFor();
  const partListed = await panel.locator(`[data-case-part="${product}"]`).count();
  await panel.locator("[data-offer-prepare]").click();
  await panel.locator("[data-offer-text]").waitFor();
  const offerText = await panel.locator("[data-offer-text]").inputValue();
  const stageBeforeSend = (await q("SELECT stage FROM crm_cases WHERE id=$1", [kase.id]))[0].stage;
  await panel.locator("[data-offer-send=viber]").click({ noWaitAfter: true });
  await panel.locator("[data-offer-sent-yes]").click();
  await panel.locator("[data-offer-sent]").waitFor();
  const stageAfterSend = (await q("SELECT stage, offer_channel FROM crm_cases WHERE id=$1", [kase.id]))[0];
  const createDisabled = await panel.locator("[data-order-create]").isDisabled();
  await panel.locator("[data-order-confirmed]").check();
  await panel.locator("[data-order-create]").click();
  await panel.locator("[data-case-order]").waitFor();
  const [order] = await q("SELECT id, source, crm_case_id, status FROM orders WHERE crm_case_id=$1", [kase.id]);
  const items = await q("SELECT product_id FROM order_items WHERE order_id=$1", [order.id]);
  // Карточка заказа показывает, из какой заявки он.
  await panel.locator("[data-case-order]").click();
  await page.locator(`[data-order-origin="${kase.id}"]`).waitFor();
  const originText = await page.locator(`[data-order-origin="${kase.id}"]`).textContent();
  // Выдача — через API заказа (те же кнопки рельса, что проверял П13).
  const version = async () => (await q("SELECT version FROM orders WHERE id=$1", [order.id]))[0].version;
  await api(owner.cookies, "orders", { action: "order-status", id: order.id, status: "confirmed", version: await version(), from: "received" });
  await api(owner.cookies, "orders", { action: "order-status", id: order.id, status: "issued", version: await version(), from: "confirmed" });
  const [after] = await q("SELECT k.stage, k.order_id, o.status FROM crm_cases k JOIN orders o ON o.id=k.order_id WHERE k.id=$1", [kase.id]);
  const problems = [
    kase.source !== "catalog" && "источник обращения не «catalog»",
    JSON.stringify(kase.product_ids) !== JSON.stringify([product]) && "деталь не выбрана в обращении",
    !partListed && "деталь не видна в панели",
    /остаток/i.test(offerText) && "в предложении есть «остаток»",
    !offerText.includes(`/products/${product}`) && "в предложении нет ссылки",
    stageBeforeSend !== "new" && `до отправки этап ${stageBeforeSend}`,
    stageAfterSend.stage !== "offered" && "после «Отправил» этап не «Предложение отправлено»",
    !createDisabled && "«Создать заказ» доступен без галочки проверки",
    order.source !== "catalog" && `источник заказа ${order.source}`,
    items.length !== 1 || items[0].product_id !== product ? "в заказе не та деталь" : "",
    !originText?.includes(`№ ${kase.id}`) && "в заказе не видно обращения",
    !originText?.includes(`№ ${inquiry.id}`) && "в заказе не видно номера заявки",
    after.status !== "issued" && "заказ не выдан",
    after.stage !== "issued" && "обращение не закрылось выдачей",
    errors.length && `ошибки страницы: ${errors.join("; ")}`,
  ].filter(Boolean);
  record("П14: заявка с сайта → обращение → предложение → заказ → выдача", 1, problems.length ? 1 : 0,
    `заявка № ${inquiry.id} → обращение № ${kase.id} → заказ № ${order.id + 1000}; деталь введена 0 раз вручную (пришла из заявки); источник заказа «${order.source}»; в заказе: «${originText?.trim()}». ${problems.join("; ")}`);
  // Откат штатно: возврат заказа (деньги — обратной строкой, склад — движением).
  await api(owner.cookies, "orders", { action: "order-status", id: order.id, status: "returned", version: await version(), from: "issued", comment: "Откат проверки П14" }).catch((error) => console.log("  откат заказа:", error.message));
}

// 2. Новое обращение: клиент по телефону, деталь по «Что нужно». Плюс выдача поиска не прыгает.
{
  const { page } = owner;
  let hits = 0, jumps = 0; const runs = 10; const notes = [];
  const [client] = await q("SELECT phone FROM crm_clients WHERE phone LIKE '+3737790%' ORDER BY id DESC LIMIT 1");
  for (let run = 0; run < runs; run++) {
    await page.goto(`${BASE}/admin/requests?new=1`, { waitUntil: "networkidle" });
    await page.locator("[data-new-phone]").fill(client.phone);
    const found = await page.locator("[data-client-found]").waitFor({ timeout: 5000 }).then(() => true, () => false);
    const need = page.locator("[data-new-need]");
    const area = page.locator("[data-need-found]");
    const before = await area.boundingBox();
    const tops = [];
    for (const chunk of ["зер", "кало", " пров", "ерочное"]) {
      await need.pressSequentially(chunk, { delay: 30 });
      await page.waitForTimeout(400);
      tops.push((await area.boundingBox()).height);
    }
    const first = await page.locator(`[data-need-found] [data-found="${product}"]`).waitFor({ timeout: 5000 }).then(() => true, () => false);
    const after = await area.boundingBox();
    if (Math.abs(after.y - before.y) > 1 || new Set(tops).size > 1) jumps++;
    if (!found || !first) { hits++; notes.push(`прогон ${run + 1}: клиент ${found ? "найден" : "НЕ найден"}, деталь ${first ? "найдена" : "НЕ найдена"}`); }
    if (run === 0) {
      await page.locator(`[data-need-found] [data-found="${product}"] input`).check();
      await page.locator("[data-create-case]").click();
      const panel = page.locator("[data-case-panel]");
      await panel.waitFor();
      const id = Number(await panel.getAttribute("data-case-panel"));
      const [row] = await q("SELECT product_ids, source, stage, owner_id FROM crm_cases WHERE id=$1", [id]);
      if (JSON.stringify(row.product_ids) !== JSON.stringify([product]) || row.source !== "call" || row.stage !== "working") { hits++; notes.push(`созданное обращение: ${JSON.stringify(row)}`); }
    }
  }
  record("П14: новое обращение — клиент по телефону, деталь по «Что нужно»", runs, hits, `клиент ${mask(client.phone)}; ${notes.join("; ") || "клиент и деталь находились в каждом прогоне; созданное обращение сразу с деталью, источник «Звонок», этап «В работе»"}`);
  record("П14: выдача поиска не прыгает под курсором", runs, jumps, "высота и положение блока выдачи замерялись после каждой порции букв; блок зарезервирован заранее");
}

// 3. Очередь смены и старые адреса.
{
  const { page } = owner;
  const [stale] = await q("INSERT INTO crm_clients(phone,name) VALUES($1,'QA очередь') ON CONFLICT(phone) DO UPDATE SET name=EXCLUDED.name RETURNING id", [`+37377955${String(Date.now()).slice(-3)}`]);
  const [kase] = await q("INSERT INTO crm_cases(client_id,need,source,created_at) VALUES($1,'QA: обращение без ответа (П14)','telegram',now()-interval '3 days') RETURNING id", [stale.id]);
  await page.goto(`${BASE}/admin/requests?tab=queue`, { waitUntil: "networkidle" });
  const inQueue = await page.locator(`[data-queue-kind=no_reply] [data-queue-item="no_reply:${kase.id}"]`).count();
  const unassigned = await page.locator(`[data-queue-kind=unassigned] [data-queue-item="unassigned:${kase.id}"]`).count();
  await page.goto(`${BASE}/admin/applications`, { waitUntil: "networkidle" });
  const fromApplications = new URL(page.url()).pathname;
  await page.goto(`${BASE}/admin/tasks`, { waitUntil: "networkidle" });
  const fromTasks = page.url().replace(BASE, "");
  const tasksTab = await page.locator("[data-tab=tasks].is-active").count();
  const menu = await page.locator(".admin-sidebar a[href='/admin/applications'], .admin-sidebar a[href='/admin/tasks']").count();
  const problems = [!inQueue && "нет в «Без ответа дольше 2 рабочих часов»", !unassigned && "нет в «Без ответственного»", fromApplications !== "/admin/requests" && `/admin/applications → ${fromApplications}`, !fromTasks.startsWith("/admin/requests?tab=tasks") && `/admin/tasks → ${fromTasks}`, !tasksTab && "вкладка «Задачи» не открылась", menu && "старые пункты остались в меню"].filter(Boolean);
  record("П14: очередь смены и один экран вместо трёх", 1, problems.length ? 1 : 0, `обращение № ${kase.id} трёхдневной давности: в очереди «без ответа» и «без ответственного»; /admin/applications → ${fromApplications}, /admin/tasks → ${fromTasks}. ${problems.join("; ")}`);
  await q("UPDATE crm_cases SET stage='refused', refusal='не отвечает' WHERE id=$1", [kase.id]);
}

/* ======================= П15 ======================= */
const [rates] = await q("SELECT value FROM settings WHERE id=1");
const usd = Number(JSON.parse(rates.value).rates?.usd ?? 0);
const donorId = `${tag}-donor`;
await q("INSERT INTO donors(id,make,model,year,created_at,demo_tag) VALUES($1,'Mercedes-Benz','QA П15',2012,now()::text,'p12-qa')", [donorId]);
const phone = await staffPage(OWNER, { width: 390, height: 844 });

// 4. «+ Деталь» в нижнем меню открывает мастер — в том числе на уже открытой странице и повторно.
{
  const { page } = phone;
  let hits = 0; const runs = 5;
  await page.goto(`${BASE}/admin/inventory`, { waitUntil: "networkidle" });
  for (let run = 0; run < runs; run++) {
    await page.locator(".admin-quick-button").click();
    await page.locator("[data-quick-add-part]").click();
    const opened = await page.locator(".admin-wizard").waitFor({ timeout: 5000 }).then(() => true, () => false);
    if (!opened) { hits++; continue; }
    await page.locator(".admin-wizard header button[aria-label=Закрыть]").click();
    await page.locator(".admin-wizard").waitFor({ state: "detached" });
  }
  record("П15: «+ Деталь» в нижнем меню открывает мастер", runs, hits, "страница «Детали» уже открыта, ссылка ?add=1 нажималась 5 раз подряд, мастер закрывался между нажатиями");
}

// 5. Пять деталей с одного донора: экраны, время, категория из типа, цена 120 $.
const typeRows = await q("SELECT id, name_ru, category_id FROM ref_part_types WHERE id = ANY($1::text[])", [["demo-type-mirror", "demo-type-headlamp", "demo-type-taillamp", "demo-type-door", "demo-type-starter"]]);
const order = ["demo-type-mirror", "demo-type-headlamp", "demo-type-taillamp", "demo-type-door", "demo-type-starter"].map((id) => typeRows.find((row) => row.id === id)).filter(Boolean);
const [brand] = await q("SELECT id, name FROM ref_brands ORDER BY name LIMIT 1");
const created = [];
{
  const { page, errors } = phone;
  await page.evaluate(() => { try { localStorage.removeItem("naa-part-draft-v1"); } catch { /* */ } });
  await page.goto(`${BASE}/admin/inventory?add=1`, { waitUntil: "networkidle" });
  await page.locator(".admin-wizard").waitFor();
  const timings = [], screens = [], conversions = [];
  for (const [index, type] of order.entries()) {
    const seen = new Set();
    const mark = async () => seen.add(await page.locator(".admin-wizard").getAttribute("data-wizard-step"));
    const started = Date.now();
    await mark();
    if (index === 0) {
      await page.locator("[data-photo-camera]").setInputFiles(await photo(index * 40));
      await page.locator("[data-photo-item]").first().waitFor();
      await page.locator("[data-donor-select]").selectOption(donorId);
      await page.locator("[data-next]").click();
      await mark();
    }
    await page.locator(`[data-type-tile="${type.id}"]`).click();
    await mark();
    await page.locator(`[data-brand="${brand.id}"]`).click();
    await mark();
    if (index > 0) {
      await page.locator("[data-need-photo] [data-photo-camera]").setInputFiles(await photo(index * 40));
      await page.locator("[data-need-photo]").waitFor({ state: "detached" });
    }
    await page.locator("input[name=price-amount]").fill(index === 0 ? "120" : String(500 + index * 100));
    if (index === 0) {
      await page.locator("select[name=price-currency]").selectOption("USD");
      conversions.push(await page.locator("[data-price-step] [data-money-rub]").textContent());
      // Сторона в «Дополнительно»: проверим род в названии.
      await page.locator("[data-extra] summary").click();
      await page.locator("[data-extra-side]").selectOption("left");
    }
    await page.locator("[data-save]").click();
    await page.locator("[data-part-saved]").waitFor({ timeout: 20000 }).catch(async (error) => {
      console.log(`  деталь ${index + 1}: не сохранилась —`, await page.locator(".admin-wizard .admin-error").textContent().catch(() => "нет текста ошибки"), await page.locator("[data-save]").textContent().catch(() => ""));
      throw error;
    });
    timings.push((Date.now() - started) / 1000);
    screens.push(seen.size);
    created.push({ id: await page.locator("[data-part-saved]").getAttribute("data-part-saved"), type, name: await page.locator("[data-saved-name]").textContent() });
    if (index < order.length - 1) await page.locator("[data-again]").click();
  }
  const rows = await q("SELECT p.id, p.name, p.category_id, p.donor_id, p.price_mdl, p.price_amount::float AS amount, p.price_currency, p.price_rate::float AS rate, p.sku, p.brand_id FROM catalog_products p WHERE p.id = ANY($1::text[])", [created.map((item) => item.id)]);
  const wrong = rows.filter((row) => { const type = created.find((item) => item.id === row.id).type; return row.category_id !== type.category_id || row.donor_id !== donorId || !row.sku; });
  const first = rows.find((row) => row.id === created[0].id);
  const [history] = await q("SELECT amount::float, currency, rate::float, price_rub FROM part_price_history WHERE product_id=$1 ORDER BY id DESC LIMIT 1", [first.id]);
  const problems = [
    wrong.length && `не та категория/донор: ${wrong.map((row) => row.name).join(", ")}`,
    screens.some((count, index) => count > (index === 0 ? 4 : 3)) && `экранов: ${screens.join(", ")}`,
    !/120\s\$\s≈\s[\d\s ]+руб\. ПМР/.test(conversions[0] ?? "") && `пересчёт до сохранения: «${conversions[0]}»`,
    first.price_mdl !== Math.round(120 * usd) && `цена в руб. ПМР ${first.price_mdl}, ожидали ${Math.round(120 * usd)}`,
    (history?.amount !== 120 || history?.currency !== "USD" || history?.rate !== usd) && `история цены: ${JSON.stringify(history)}`,
    !created[0].name.startsWith("Зеркало левое") && `название «${created[0].name}»`,
    errors.length && `ошибки страницы: ${errors.join("; ")}`,
  ].filter(Boolean);
  record("П15: пять деталей с одного донора (390 px)", 5, problems.length ? 1 : 0,
    `экранов до сохранения: ${screens.join(", ")} (первая: Фото → Тип → Бренд → Цена; «Ещё с этого донора» — сразу Тип); время автомата на деталь, с: ${timings.map((t) => t.toFixed(1)).join(", ")}; пересчёт до сохранения: «${conversions[0]}»; в базе ${first.price_mdl} руб. ПМР, история: ${history?.amount} ${history?.currency} по ${history?.rate}; категории: ${rows.map((row) => `${row.name.split(" ")[0]} → ${row.category_id}`).join(", ")}; название первой: «${created[0].name}». ${problems.join("; ")}`);

  // Карточка детали: цена в руб. ПМР, в истории 120 $ и курс.
  await page.locator("[data-part-saved] header button").click();
  await page.goto(`${BASE}/admin/inventory?q=${encodeURIComponent(first.sku)}`, { waitUntil: "networkidle" });
  await page.locator(".admin-part-row").first().getByRole("button", { name: "Изменить" }).click();
  await page.locator("[data-price-history] summary").click();
  const historyText = await page.locator("[data-price-history] [data-price-row]").first().textContent();
  const listPrice = await page.locator(".admin-part-row .admin-part-price").first().textContent();
  record("П15: карточка — руб. ПМР, история — 120 $ и курс", 1, /120\s\$/.test(historyText) && /руб/.test(listPrice) ? 0 : 1, `в списке: «${listPrice}»; в истории цены: «${historyText}»`);
}

// 6. Перезагрузка посреди формы.
{
  const { page } = phone;
  let hits = 0; const runs = 3; const notes = [];
  for (let run = 0; run < runs; run++) {
    await page.goto(`${BASE}/admin/inventory?add=1`, { waitUntil: "networkidle" });
    await page.locator(".admin-wizard").waitFor();
    if (await page.locator("[data-draft-restored]").count()) { page.once("dialog", (dialog) => void dialog.accept()); await page.locator("[data-draft-restored] button").click(); }
    await page.locator("[data-photo-camera]").setInputFiles([await photo(200 + run), await photo(210 + run)]);
    await page.locator("[data-photo-item]").nth(1).waitFor();
    await page.locator("[data-donor-select]").selectOption(donorId);
    await page.locator("[data-next]").click();
    await page.locator(`[data-type-tile="demo-type-mirror"]`).click();
    await page.locator(`[data-brand="${brand.id}"]`).click();
    await page.locator("input[name=price-amount]").fill(`77${run}`);
    await page.waitForTimeout(300);
    await page.reload({ waitUntil: "networkidle" });
    await page.locator(".admin-wizard").waitFor();
    await page.locator("[data-draft-restored]").waitFor({ timeout: 5000 }).catch(() => {});
    const step = await page.locator(".admin-wizard").getAttribute("data-wizard-step");
    const amount = await page.locator("input[name=price-amount]").inputValue().catch(() => "");
    const donor = await page.locator("[data-wizard-donor]").textContent().catch(() => "");
    await page.locator("[data-wizard-step] .admin-steps button").first().click();
    const photos = await page.locator("[data-photo-item]").count();
    const ok = step === "3" && amount === `77${run}` && photos === 2 && donor.includes("QA П15");
    if (!ok) { hits++; notes.push(`прогон ${run + 1}: шаг ${step}, сумма «${amount}», фото ${photos}, донор «${donor}»`); }
  }
  await page.evaluate(() => { try { localStorage.removeItem("naa-part-draft-v1"); } catch { /* */ } });
  record("П15: перезагрузка посреди формы — введённое на месте", runs, hits, notes.join("; ") || "после перезагрузки: тот же шаг «Цена», сумма, 2 фото и донор на месте");
}

// 7. Справочник: строка категории — без семи иконок; тип из категории с RO и «без возврата».
{
  const { page } = owner;
  await page.goto(`${BASE}/admin/reference`, { waitUntil: "networkidle" });
  const row = page.locator(".admin-tree-row").first();
  const buttons = await row.locator(".admin-tree-actions button").count();
  const trashInRow = await page.locator(".admin-tree-row button[aria-label=Удалить]").count();
  const categoryId = await row.locator("[data-category-add-type]").getAttribute("data-category-add-type");
  await row.locator("[data-category-add-type]").click();
  const name = `QA тип ${tag.slice(-4)}`;
  await page.locator("[data-new-type-ru]").fill(name);
  await page.locator("[data-new-type-ro]").fill("QA tip");
  await page.locator("[data-new-type-noreturn]").check();
  await page.locator("[data-new-type-save]").click();
  await page.locator("[data-type-from-category]").waitFor({ state: "detached" });
  const [type] = await q("SELECT id, name_ro, category_id, return_restricted FROM ref_part_types WHERE name_ru=$1", [name]);
  const problems = [buttons !== 2 && `кнопок в строке: ${buttons}`, trashInRow && "удаление осталось в строке", !type && "тип не создан", type && type.category_id !== categoryId && "тип не в этой категории", type && type.name_ro !== "QA tip" && "нет RO", type && type.return_restricted !== 1 && "нет «без возврата»"].filter(Boolean);
  record("П15: справочник — две кнопки в строке, тип из категории", 1, problems.length ? 1 : 0, `кнопок действий в строке категории: ${buttons} («+ Тип», «Изменить»); удаление — в карточке категории отдельной кнопкой; созданный тип: ${JSON.stringify(type)}. ${problems.join("; ")}`);
  if (type) await q("DELETE FROM ref_part_types WHERE id=$1", [type.id]);
}

// Откат: детали П15 скрываем и помечаем как проверочные, донора скрываем.
await q("UPDATE catalog_products SET hidden=1, demo_tag='p12-qa' WHERE donor_id=$1 OR id=$2", [donorId, product]);
await q("UPDATE donors SET visible=0 WHERE id=$1", [donorId]);
await browser.close();
await db.end();
const failed = results.filter((item) => item.hits > 0);
console.log(`\nИтого: ${results.length - failed.length}/${results.length} проверок без проблем. Проверка «не робот»: ${humanMode()}.`);
process.exit(failed.length ? 1 : 0);
