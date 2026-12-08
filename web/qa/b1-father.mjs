// Б1: обычный день отца с телефона (iPhone 13, 390 px) — замер кликов, полей и секунд через интерфейс.
//   node qa/b1-father.mjs http://localhost:3000
// Секунды — время машины (Playwright), без набора текста человеком и съёмки фото: это нижняя граница.
// Создаёт: 1 донора «B1-QA», 10 деталей с него, 2 офлайн-продажи. Телефоны в выводе маскируются.
import { chromium, devices } from "playwright";
import sharp from "sharp";
import pg from "pg";
import "../scripts/env.mjs";

const BASE = (process.argv[2] ?? "http://localhost:3000").replace(/\/+$/, "");
const PHONE = process.env.B1_PHONE ?? "+37360900022";
const SECRET = process.env.NAA_QA_PASSWORD ?? "proverka-p2-2026-stroka";
const RUN = Date.now().toString(36);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
const q = async (sql, v = []) => (await db.query(sql, v)).rows;

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices["iPhone 13"], extraHTTPHeaders: { "x-forwarded-for": "198.51.100.150" } });
const page = await ctx.newPage();
await page.addInitScript(() => { window.__clicks = 0; document.addEventListener("click", (e) => { if (e.isTrusted) window.__clicks++; }, true); });
const clicks = () => page.evaluate(() => window.__clicks ?? 0);
const rows = [];
async function measure(name, typed, work) {
  const c0 = await clicks().catch(() => 0), t0 = Date.now();
  const note = await work();
  const c1 = await clicks().catch(() => 0);
  rows.push({ name, clicks: Math.max(0, c1 - c0) + (note?.extraClicks ?? 0), seconds: +((Date.now() - t0) / 1000).toFixed(1), typed, note: note?.text ?? "" });
  console.log(`${name}: ${rows.at(-1).clicks} кл., ${rows.at(-1).seconds} с ${rows.at(-1).note}`);
}
async function photo(seed) {
  const noise = Buffer.alloc(160 * 120 * 3); for (let i = 0; i < noise.length; i++) noise[i] = (i * 13 + seed * 71) % 255;
  return { name: `p${seed}.jpg`, mimeType: "image/jpeg", buffer: await sharp(noise, { raw: { width: 160, height: 120, channels: 3 } }).resize(1600, 1200).jpeg({ quality: 80 }).toBuffer() };
}

// 1. Вход.
await page.goto(`${BASE}/admin/login`, { waitUntil: "networkidle" });
await measure("Вход в админку", "телефон, пароль", async () => {
  await page.locator('input[name="phone"]').click(); await page.locator('input[name="phone"]').fill(PHONE);
  await page.locator('input[name="password"]').click(); await page.locator('input[name="password"]').fill(SECRET);
  await page.locator('button[type="submit"]').click(); await page.waitForURL(/\/admin\/(?!login)/, { timeout: 20000 });
});

// 2. Донор.
await page.goto(`${BASE}/admin/donors`, { waitUntil: "networkidle" });
let donorId = "";
await measure("Завести донора", "марка, модель, кузов, год, двигатель", async () => {
  await page.getByRole("button", { name: "Донор" }).click();
  const dialog = page.getByRole("dialog", { name: "Машина-донор" });
  for (const [label, value] of [["Марка", "Mercedes-Benz"], ["Модель", "E-класс"], ["Поколение", "W212"], ["Год", "2012"], ["Двигатель", `2.2 CDI B1-QA-${RUN}`]]) { const f = dialog.getByLabel(label, { exact: true }); await f.click(); await f.fill(value); }
  await dialog.locator("[data-save-donor]").click(); await dialog.waitFor({ state: "detached", timeout: 20000 });
  donorId = (await q("SELECT id FROM donors WHERE engine=$1", [`2.2 CDI B1-QA-${RUN}`]))[0]?.id;
  return { text: donorId ? "" : "донор не найден в базе" };
});

// 3. Десять деталей мастером.
const types = (await q("SELECT id FROM ref_part_types WHERE COALESCE(has_side,0)=0 AND COALESCE(has_position,0)=0 AND demo_tag IS NULL ORDER BY sort_order NULLS LAST, id LIMIT 10")).map((r) => r.id);
const [brand] = await q("SELECT id FROM ref_brands WHERE lower(name)='mercedes-benz' LIMIT 1");
await page.evaluate(() => { try { localStorage.removeItem("naa-part-draft-v1"); } catch { /* */ } });
await page.goto(`${BASE}/admin/inventory?add=1`, { waitUntil: "networkidle" });
await page.locator(".admin-wizard").waitFor();
const parts = [];
for (const [index, typeId] of types.entries()) {
  await measure(`Деталь ${index + 1} мастером`, index === 0 ? "фото, донор, тип, бренд, цена" : "фото, тип, бренд, цена", async () => {
    if (index === 0) {
      await page.locator("[data-photo-camera]").setInputFiles(await photo(index + 1));
      await page.locator("[data-photo-item]").first().waitFor();
      await page.locator("[data-donor-select]").selectOption(donorId);
      await page.locator("[data-next]").click();
    }
    const tile = page.locator(`[data-type-tile="${typeId}"]`);
    if (!(await tile.isVisible().catch(() => false))) { await page.locator("[data-type-search]").click(); await page.locator("[data-type-search]").fill((await q("SELECT name_ru FROM ref_part_types WHERE id=$1", [typeId]))[0].name_ru); }
    await tile.first().click();
    const b = page.locator(`[data-brand="${brand.id}"]`);
    if (!(await b.isVisible().catch(() => false))) { await page.locator("[data-brand-search]").click(); await page.locator("[data-brand-search]").fill("Mercedes"); }
    await b.first().click();
    if (index > 0) { await page.locator("[data-need-photo] [data-photo-camera]").setInputFiles(await photo(index + 1)); await page.locator("[data-need-photo]").waitFor({ state: "detached" }); }
    await page.locator("input[name=price-amount]").click(); await page.locator("input[name=price-amount]").fill(String(300 + index * 50));
    await page.locator("[data-save]").click();
    await page.locator("[data-part-saved]").waitFor({ timeout: 20000 });
    parts.push(await page.locator("[data-part-saved]").getAttribute("data-part-saved"));
    if (index < types.length - 1) await page.locator("[data-again]").click();
    // Камера: выбор файла — это нажатие на «Снять фото» и затвор, в браузере-автомате их нет.
    return { extraClicks: 2, text: "(+2 нажатия камеры)" };
  });
}

// 4. Две продажи со склада.
const skus = await q("SELECT id, sku FROM catalog_products WHERE id=ANY($1::text[]) ORDER BY created_at", [parts]);
for (const [i, part] of skus.slice(0, 2).entries()) {
  await page.goto(`${BASE}/admin/inventory`, { waitUntil: "networkidle" });
  await measure(`Продажа офлайн ${i + 1}`, "артикул в поиске", async () => {
    const box = page.getByLabel("Поиск по деталям"); await box.click(); await box.fill(part.sku);
    await page.locator(`[data-sell="${part.id}"]`).waitFor({ timeout: 15000 });
    await page.locator(`[data-sell="${part.id}"]`).click();
    await page.locator("[data-sell-confirm]").click();
    await page.locator(`[data-part-stock="${part.id}"]`).filter({ hasText: "0 шт." }).waitFor({ timeout: 15000 });
  });
}

// 5. Поиск детали по коду (OEM) на складе.
const [withOem] = await q("SELECT sku, oem_number FROM catalog_products WHERE COALESCE(oem_number,'')<>'' AND hidden=0 AND stock>0 AND (demo_tag IS NULL OR demo_tag NOT LIKE 'naa-demo%') LIMIT 1");
await page.goto(`${BASE}/admin/inventory`, { waitUntil: "networkidle" });
await measure("Поиск детали по коду OEM", "код", async () => {
  const box = page.getByLabel("Поиск по деталям"); await box.click(); await box.fill(withOem.oem_number.replace(/[-\s.]/g, ""));
  await page.waitForTimeout(1500);
  const found = await page.locator("[data-sell]").count();
  return { text: `строк найдено: ${found}` };
});

await page.screenshot({ path: "qa/shots/b1-father-inventory-390.png", fullPage: false });
await browser.close(); await db.end();
console.log(JSON.stringify({ donorId, parts, rows }, null, 1));
