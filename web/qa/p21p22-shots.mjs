// П21–П22: снимки заметки о доноре и автохимии на телефоне и компьютере + проверка горизонтальной прокрутки.
//   node qa/p21p22-shots.mjs http://localhost:3010 /ru/news/<заметка> [папка]
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const [base = "http://localhost:3010", note = "/ru/news/razborka-mercedes-w212-2013-2-2-cdi-7-qa", dir = "qa/shots"] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch();
let bad = 0;
for (const [name, path] of [["p22-note", note], ["p21-avtohimiya", "/ru/catalog/avtohimiya"], ["p21-delivery", "/ru/delivery"]]) {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const response = await page.goto(base + path, { waitUntil: "networkidle" });
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
    const ok = response?.ok() && scroll <= width;
    if (!ok) bad++;
    console.log(`${ok ? "OK  " : "FAIL"} ${name} ${width}px · HTTP ${response?.status()} · scrollWidth ${scroll}`);
    await page.screenshot({ path: `${dir}/${name}-${width}.png`, fullPage: true });
    await page.close();
  }
}
await browser.close();
process.exit(bad ? 1 : 0);
