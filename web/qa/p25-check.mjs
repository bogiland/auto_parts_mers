// П25: складской код детали — сквозная проверка настоящим браузером на локальной базе.
//   node qa/p25-check.mjs [http://localhost:3011]
// 1) мастер с телефона: свой код «m212a» → сохраняется как M212A;
// 2) второй раз тот же код — предупреждение со ссылкой на ту деталь, сервер не сохраняет;
// 3) пустое поле — код по шаблону {body}-{donor}-{n};
// 4) поиск по коду: список деталей в админке, поиск для заказа/обращения, поиск сайта (и кириллицей «М212А»);
// 5) карточка сайта: «Код: M212A»; 6) бирки 58×40 и A4 в PDF; 7) QR с бирки открывает деталь в админке.
// Для чтения QR нужен jsqr: QA_JSQR=<путь к jsqr/dist/jsQR.js> (в зависимости проекта не входит).
// Создаёт: донора и 2 детали с меткой p31-qa; после проверки детали и донор снимаются с витрины.
import { chromium, devices } from "playwright";
import sharp from "sharp";
import { createRequire } from "node:module";
import { writeFileSync, mkdirSync } from "node:fs";
import { BASE, OWNER, SECRET, database, mask, staffApi, staffLogin } from "./lib/qa-kit.mjs";

const OUT = "../docs/p31/p25";
mkdirSync(OUT, { recursive: true });
const { db, q } = await database();
const results = [];
const record = (name, ok, detail) => { results.push({ name, ok }); console.log(`${ok ? "OK " : "!! "} ${name}: ${detail}`); };
const run = Date.now().toString(36);

// Проверочный код M212A мог остаться от прошлого прогона — освобождаем его у проверочной детали.
await q("UPDATE catalog_products SET stock_code = stock_code || '-OLD-' || $1 WHERE upper(stock_code) = 'M212A' AND demo_tag = 'p31-qa'", [run]);

const owner = await staffLogin(OWNER);
const donorId = (await staffApi(owner, "parts", { action: "save-donor", make: "Mercedes-Benz", model: "E-класс", generation: "W212", year: "2012", engine: `П25-QA-${run}`, mileage: "", note: "", photos: [], visible: true })).id;
await q("UPDATE donors SET demo_tag='p31-qa' WHERE id=$1", [donorId]);
const [{ yard_no: yardNo }] = await q("SELECT yard_no FROM donors WHERE id=$1", [donorId]);
record("Донор получил номер на площадке", Number.isInteger(yardNo), `№ ${String(yardNo).padStart(2, "0")}`);

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices["iPhone 13"] });
await ctx.addCookies([...owner.cookies].map(([name, value]) => ({ name, value, url: BASE })));
const page = await ctx.newPage();
const photo = async (seed) => ({ name: `p${seed}.jpg`, mimeType: "image/jpeg", buffer: await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 40 + seed * 30, g: 90, b: 140 } } }).jpeg().toBuffer() });
const [type] = await q("SELECT id, name_ru FROM ref_part_types WHERE COALESCE(has_side,0)=0 AND COALESCE(has_position,0)=0 AND demo_tag IS NULL ORDER BY sort_order NULLS LAST, id LIMIT 1");
const [brand] = await q("SELECT id FROM ref_brands WHERE lower(name)='mercedes-benz' LIMIT 1");

async function wizard(code, seed) {
  await page.evaluate(() => { try { localStorage.removeItem("naa-part-draft-v1"); } catch { /* */ } }).catch(() => {});
  await page.goto(`${BASE}/admin/inventory?add=1`, { waitUntil: "networkidle" });
  await page.locator(".admin-wizard").waitFor();
  await page.locator("[data-photo-camera]").setInputFiles(await photo(seed));
  await page.locator("[data-photo-item]").first().waitFor();
  await page.locator("[data-donor-select]").selectOption(donorId);
  await page.locator("[data-next]").click();
  const tile = page.locator(`[data-type-tile="${type.id}"]`);
  if (!(await tile.isVisible().catch(() => false))) await page.locator("[data-type-search]").fill(type.name_ru);
  await tile.first().click();
  const b = page.locator(`[data-brand="${brand.id}"]`);
  if (!(await b.isVisible().catch(() => false))) await page.locator("[data-brand-search]").fill("Mercedes");
  await b.first().click();
  await page.locator("input[name=price-amount]").fill("450");
  // Поле «Код на складе» — на экране цены, не в «Дополнительно».
  const field = page.locator("[data-price-step] > [data-stock-code-field] [data-stock-code-input]");
  const visible = await field.isVisible();
  if (code) await field.fill(code);
  await page.waitForTimeout(700);
  return { visible };
}

// 1. Свой код m212a.
const first = await wizard("m212a", 1);
await page.locator("[data-save]").click();
await page.locator("[data-part-saved]").waitFor({ timeout: 20000 });
const firstId = await page.locator("[data-part-saved]").getAttribute("data-part-saved");
const savedCode = (await page.locator("[data-saved-code] strong").textContent())?.trim();
await page.screenshot({ path: `${OUT}/1-saved-own-code-390.png` });
record("Поле «Код на складе» на виду (экран цены)", first.visible, first.visible ? "видно без «Дополнительно»" : "не найдено");
record("Свой код m212a сохранён как M212A", savedCode === "M212A", `код ${savedCode}, деталь ${firstId}`);

// 2. Повтор кода.
await page.locator("[data-again]").click();
const tile = page.locator(`[data-type-tile="${type.id}"]`);
if (!(await tile.isVisible().catch(() => false))) await page.locator("[data-type-search]").fill(type.name_ru);
await tile.first().click();
const b = page.locator(`[data-brand="${brand.id}"]`);
if (!(await b.isVisible().catch(() => false))) await page.locator("[data-brand-search]").fill("Mercedes");
await b.first().click();
await page.locator("[data-need-photo] [data-photo-camera]").setInputFiles(await photo(2));
await page.locator("[data-need-photo]").waitFor({ state: "detached" });
await page.locator("input[name=price-amount]").fill("300");
await page.locator("[data-stock-code-input]").fill("M212A");
const warning = page.locator("[data-stock-code-taken]");
await warning.waitFor({ timeout: 5000 }).catch(() => {});
const warnText = (await warning.textContent().catch(() => "")) ?? "";
const warnLink = await warning.locator("a").getAttribute("href").catch(() => "");
await page.screenshot({ path: `${OUT}/2-duplicate-warning-390.png` });
record("Повтор кода предупреждён со ссылкой на ту деталь", warnText.includes("M212A") && warnLink === `/admin/part/${firstId}`, `«${warnText.trim()}» → ${warnLink}`);
await page.locator("[data-save]").click();
await page.locator(".admin-error").first().waitFor({ timeout: 10000 }).catch(() => {});
const refused = (await page.locator(".admin-error").first().textContent().catch(() => "")) ?? "";
const sameCode = await q("SELECT count(*)::int AS n FROM catalog_products WHERE upper(stock_code)='M212A'");
record("Сервер не сохранил второй M212A", sameCode[0].n === 1 && /уже у детали/.test(refused), `деталей с M212A: ${sameCode[0].n}; ответ «${refused.trim()}»`);

// 3. Пустое поле — код по шаблону.
await page.locator("[data-stock-code-input]").fill("");
await page.locator("[data-save]").click();
await page.locator("[data-part-saved]").waitFor({ timeout: 20000 });
const secondId = await page.locator("[data-part-saved]").getAttribute("data-part-saved");
const autoCode = (await page.locator("[data-saved-code] strong").textContent())?.trim() ?? "";
const expected = new RegExp(`^W212-${String(yardNo).padStart(2, "0")}-\\d{3}$`);
record("Пустой код создан по шаблону {body}-{donor}-{n}", expected.test(autoCode), autoCode);
await q("UPDATE catalog_products SET demo_tag='p31-qa' WHERE id = ANY($1::text[])", [[firstId, secondId]]);

// 4. Поиск по коду: админка, заказ/обращение, сайт.
await page.goto(`${BASE}/admin/inventory?q=m212a`, { waitUntil: "networkidle" });
await page.getByLabel("Поиск по деталям").fill("m212a").catch(() => {});
await page.waitForTimeout(1500);
const firstRowCode = (await page.locator("[data-part-code]").first().textContent().catch(() => ""))?.trim();
record("Админка: поиск m212a — первой строкой M212A", firstRowCode === "M212A", `первая строка: ${firstRowCode}`);
const orderSearch = await staffApi(owner, "orders", { action: "search-parts", query: "m212a" });
record("Заказ и обращение: поиск по коду — точное совпадение первым", orderSearch.parts?.[0]?.id === firstId, `первая: ${orderSearch.parts?.[0]?.stockCode ?? "—"} из ${orderSearch.parts?.length ?? 0}`);
const autoSearch = await staffApi(owner, "orders", { action: "search-parts", query: autoCode.replace(/-/g, "").toLowerCase() });
record("Заказ: код без дефисов тоже находится", autoSearch.parts?.some((p) => p.id === secondId), `${autoCode.replace(/-/g, "").toLowerCase()} → ${autoSearch.parts?.length ?? 0} строк`);
const suggest = await (await fetch(`${BASE}/api/search/suggest?q=M212A`)).json().catch(() => ({}));
record("Сайт: подсказки поиска находят M212A", suggest.products?.some((p) => p.id === firstId), `${suggest.products?.length ?? 0} деталей в подсказке`);
const [{ slug }] = await q("SELECT slug FROM catalog_products WHERE id=$1", [firstId]);
const site = await (await fetch(`${BASE}/ru/search?q=${encodeURIComponent("М212А")}`)).text();
record("Сайт: поиск кириллицей «М212А» находит деталь", site.includes(`/products/${slug}`), site.includes(`/products/${slug}`) ? "найдена" : "не найдена");

// 5. Карточка сайта: показ кода выключен по умолчанию, включается в настройках.
// Код не должен уходить на страницу и в данные страницы, пока показ выключен.
const [{ value: settingsBefore }] = await q("SELECT value FROM settings WHERE id=1");
const cardCode = async (shot) => {
  const card = await ctx.newPage();
  await card.goto(`${BASE}/ru/products/${slug}`, { waitUntil: "networkidle" });
  const html = await card.content();
  const row = (await card.locator("[data-stock-code]").textContent().catch(() => ""))?.replace(/\s+/g, " ").trim();
  if (shot) {
    await card.locator("[data-stock-code]").evaluate((el) => { for (let n = el; n; n = n.parentElement) if (n.tagName === "DETAILS") n.open = true; el.scrollIntoView({ block: "center" }); }).catch(() => {});
    await card.screenshot({ path: `${OUT}/3-product-code-390.png` });
  }
  await card.close();
  return { row: row ?? "", inHtml: html.includes("M212A") };
};
try {
  const off = await cardCode(false);
  record("По умолчанию код на карточке не показан и не попал в страницу", !off.row && !off.inHtml, off.row || (off.inHtml ? "M212A есть в HTML" : "нет"));
  await q(`UPDATE settings SET value = jsonb_set(value::jsonb, '{stockCode}', COALESCE(value::jsonb->'stockCode', '{}'::jsonb) || '{"showOnSite":true}'::jsonb)::text WHERE id=1`);
  const on = await cardCode(true);
  record("Переключатель включён: карточка показывает «Код M212A»", /Код\s*M212A/.test(on.row), on.row || "—");
} finally {
  await q("UPDATE settings SET value = $1 WHERE id=1", [settingsBefore]);
}

// 6. Бирки: PDF 58×40 (по бирке на страницу) и A4.
const desktop = await browser.newContext({ viewport: { width: 1200, height: 900 } });
await desktop.addCookies([...owner.cookies].map(([name, value]) => ({ name, value, url: BASE })));
const labels = await desktop.newPage();
const pdfInfo = async (buffer) => { const text = buffer.toString("latin1"); return { pages: (text.match(/\/Type\s*\/Page[^s]/g) ?? []).length, box: /\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(text)?.slice(3, 5).map(Number) ?? [] }; };
await labels.goto(`${BASE}/admin/labels?ids=${firstId},${secondId}`, { waitUntil: "networkidle" });
await labels.screenshot({ path: `${OUT}/4-labels-thermo-screen.png`, fullPage: true });
const thermo = await labels.pdf({ preferCSSPageSize: true, printBackground: true });
writeFileSync(`${OUT}/labels-58x40.pdf`, thermo);
const t = await pdfInfo(thermo);
// 58 мм = 164,4 pt, 40 мм = 113,4 pt.
record("Бирка 58×40 мм: по бирке на страницу", t.pages === 2 && Math.abs(t.box[0] - 164.4) < 2 && Math.abs(t.box[1] - 113.4) < 2, `страниц ${t.pages}, размер ${t.box.join("×")} pt`);
await labels.goto(`${BASE}/admin/labels?format=a4&donor=${donorId}`, { waitUntil: "networkidle" });
await labels.screenshot({ path: `${OUT}/5-labels-a4-screen.png`, fullPage: true });
const a4 = await labels.pdf({ preferCSSPageSize: true, printBackground: true });
writeFileSync(`${OUT}/labels-a4.pdf`, a4);
const a = await pdfInfo(a4);
record("Лист A4: бирки всех деталей донора на одном листе", a.pages === 1 && Math.abs(a.box[0] - 595.3) < 2 && Math.abs(a.box[1] - 841.9) < 2, `страниц ${a.pages}, размер ${a.box.join("×")} pt, бирок на листе ${await labels.locator("[data-label]").count()}`);

// 7. QR с бирки: читаем картинку и открываем ссылку «телефоном сотрудника».
let qrUrl = "";
if (process.env.QA_JSQR) {
  const jsQR = createRequire(import.meta.url)(process.env.QA_JSQR);
  await labels.goto(`${BASE}/admin/labels?ids=${firstId}`, { waitUntil: "networkidle" });
  const shot = await labels.locator("[data-label] .label-qr svg").screenshot({ scale: "device" });
  const { data, info } = await sharp(shot).extend({ top: 20, bottom: 20, left: 20, right: 20, background: "#ffffff" }).resize(400, 400, { kernel: "nearest" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  qrUrl = jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data ?? "";
}
record("QR с бирки читается и ведёт на деталь в админке", qrUrl.endsWith(`/admin/part/${firstId}`), qrUrl ? qrUrl.replace(/^https?:\/\/[^/]+/, "") : "не прочитан (нет QA_JSQR)");
const phone = await ctx.newPage();
const target = qrUrl ? qrUrl.replace(/^https?:\/\/[^/]+/, BASE) : `${BASE}/admin/part/${firstId}`;
await phone.goto(target, { waitUntil: "networkidle" });
const qrCode = (await phone.locator("[data-qr-code]").textContent().catch(() => ""))?.trim();
const hasButtons = (await phone.locator("[data-qr-sell]").count()) === 1 && (await phone.locator("[data-qr-where]").count()) === 1;
await phone.locator("[data-qr-where]").click();
const where = (await phone.locator("[data-qr-location]").textContent().catch(() => ""))?.trim();
await phone.screenshot({ path: `${OUT}/6-qr-part-390.png` });
record("Деталь по QR: код и кнопки «−1 продал», «Где лежит»", qrCode === "M212A" && hasButtons, `код ${qrCode}, кнопки ${hasButtons ? "есть" : "нет"}, место: ${where}`);
// −1 продал: остаток 1 → 0, запись в деньгах.
await phone.locator("[data-qr-sell]").click();
await phone.locator("[data-qr-sell-confirm]").click();
await phone.locator(".admin-success").waitFor({ timeout: 10000 }).catch(() => {});
const [{ stock }] = await q("SELECT stock FROM catalog_products WHERE id=$1", [firstId]);
record("«−1 продал» со страницы по QR списывает остаток", Number(stock) === 0, `остаток ${stock}`);
// Не вошёл — после входа обратно на деталь.
const guest = await (await browser.newContext({ ...devices["iPhone 13"] })).newPage();
await guest.goto(`${BASE}/admin/part/${firstId}`, { waitUntil: "networkidle" });
const loginUrl = guest.url();
await guest.locator('input[name="phone"]').fill(OWNER);
await guest.locator('input[name="password"]').fill(SECRET);
await guest.locator('button[type="submit"]').click();
await guest.waitForURL(/\/admin\/part\//, { timeout: 20000 }).catch(() => {});
record("Без входа: вход и возврат на ту же деталь", /\/admin\/login\?next=/.test(loginUrl) && guest.url().endsWith(`/admin/part/${firstId}`), `${new URL(loginUrl).pathname}${new URL(loginUrl).search} → ${new URL(guest.url()).pathname}`);

await browser.close();
// Детали и донор проверки снимаются с витрины штатно.
for (const id of [firstId, secondId]) await staffApi(owner, "parts", { action: "part-hidden", id, hidden: true }).catch(() => {});
await q("UPDATE donors SET visible=0 WHERE id=$1", [donorId]);
await db.end();
const failed = results.filter((item) => !item.ok);
console.log(`\nИтого: ${results.length - failed.length}/${results.length}. Владелец ${mask(OWNER)}. Детали ${firstId}, ${secondId}; донор ${donorId} (метка p31-qa, сняты с витрины).`);
process.exitCode = failed.length ? 1 : 0;
