// Б3/Б1: заказ с телефона до «Заказ получен» глазами покупателя (iPhone 13). Считает клики, ввод и секунды.
// Нужна сборка с NAA_ALLOW_DEV_CHECK=1 (пример «не робот»). Создаёт один тестовый заказ «Проверка Б3».
//   node qa/b3-mobile-order.mjs http://localhost:3000 /ru/products/<slug> [папка снимков]
import { chromium, devices } from "playwright";
const [base, path, dir = "."] = process.argv.slice(2);
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices["iPhone 13"] });
const page = await ctx.newPage();
let clicks = 0, typed = 0; const t0 = Date.now(); const log = [];
const step = (s) => log.push(`${((Date.now() - t0) / 1000).toFixed(1)} с · ${s}`);
await page.goto(base + path, { waitUntil: "networkidle" }); step("карточка открыта");
await page.getByRole("button", { name: /В корзину/ }).first().click(); clicks++; step("в корзину");
await page.goto(base + "/ru/checkout", { waitUntil: "networkidle" }); clicks++; step("оформление (переход по ссылке корзины)");
await page.locator('[data-field="name"] input, input[autocomplete="name"]').first().fill("Проверка Б3"); typed++; clicks++;
const phone = page.locator('[data-field="phone"] input[type="tel"], [data-field="phone"] input').last();
await phone.fill("60666855"); typed++; clicks++;
const q = await page.locator("[data-field=\"human\"]:visible").first().innerText(); const m = q.match(/(\d+)\s*\+\s*(\d+)/);
await page.locator("[data-human-answer]:visible").first().fill(String(Number(m[1]) + Number(m[2]))); typed++; clicks++;
for (const box of await page.locator('input[type="checkbox"]').all()) { if (!(await box.isChecked()) && await box.isVisible()) { await box.check(); clicks++; } }
step(`заполнено: имя, телефон, ответ «не робот»`);
await page.getByRole("button", { name: "Подтвердить заказ" }).first().click(); clicks++;
await page.waitForURL(/\/order\//, { timeout: 30000 }).catch(() => {});
await page.waitForLoadState("networkidle"); step(`итог: ${page.url().replace(base, "")}`);
const text = await page.locator("main").innerText();
await page.screenshot({ path: `${dir}/b3-order-done-390.png`, fullPage: true });
const has = (re) => re.test(text);
console.log(JSON.stringify({ url: page.url().replace(base, "").replace(/[A-Za-z0-9_-]{20,}/, "<токен>"), clicks, typedFields: typed, seconds: +((Date.now() - t0) / 1000).toFixed(1), log,
  title: text.split("\n")[0], address: has(/Новосовицкая|Слободзея/), hours: has(/пн–пт|9–18|8–20/), orderNumber: (text.match(/№\s?\d+/) || [""])[0] }, null, 1));
await browser.close();
