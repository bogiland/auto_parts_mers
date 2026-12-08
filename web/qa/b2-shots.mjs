// Б2: снимки для оценки «продаёт ли сайт»: первый экран и вся страница на 390 и 1440 px. Только снимки.
//   node qa/b2-shots.mjs http://localhost:3010 папка
import { chromium, devices } from "playwright";
const [base, dir] = process.argv.slice(2);
const pages = { home: "/ru", category: "/ru/catalog/legkovye/tormoznye-diski", product: "/ru/products/antifriz-mercedes-benz-e-klass-w212-2013-7", sold: "/ru/products/akkumulyator-mercedes-benz-e-klass-w212-2013", contacts: "/ru/contacts", returns: "/ru/returns", delivery: "/ru/delivery", cars: "/ru/cars", reviews: "/ru/reviews" };
const browser = await chromium.launch();
for (const [w, opts] of [[390, devices["iPhone 13"]], [1440, { viewport: { width: 1440, height: 900 } }]]) {
  const ctx = await browser.newContext(opts);
  for (const [name, path] of Object.entries(pages)) {
    const page = await ctx.newPage();
    await page.goto(base + path, { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${dir}/${name}-${w}-fold.png` });
    if (["home", "category", "product"].includes(name)) await page.screenshot({ path: `${dir}/${name}-${w}-full.png`, fullPage: true });
    await page.close();
  }
  await ctx.close();
}
await browser.close();
console.log("ok");
