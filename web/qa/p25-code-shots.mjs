// Скриншоты кода на карточке сайта (переключатель «Показывать код на карточке сайта» включён), для владельца.
// node qa/p25-code-shots.mjs <папка> <slug> [base]
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const [out = "../docs/p25-code", slug, base = "http://localhost:3013"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
for (const width of [390, 1440]) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.goto(`${base}/ru/products/${slug}`, { waitUntil: "networkidle" });
  const code = page.locator("[data-stock-code]").first();
  console.log(width, "код на карточке:", await code.count() ? (await code.innerText()).replace(/\s+/g, " ") : "нет");
  if (await code.count()) {
    // На телефоне «Характеристики» свёрнуты: раскрываем, чтобы код был в кадре.
    await code.evaluate((el) => { for (let n = el; n; n = n.parentElement) if (n.tagName === "DETAILS") n.open = true; el.scrollIntoView({ block: "center" }); });
    await page.waitForTimeout(300);
  }
  await page.screenshot({ path: `${out}/card-${width}.png` });
  await page.close();
}
await browser.close();
