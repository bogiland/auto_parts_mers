// П10: оформление заказа с тремя деталями в корзине — до и после. Сколько запросов делает браузер
// после загрузки (настройки, каталог, кабинет), сколько байт приходит и когда форма готова к отправке.
//   node qa/p10-checkout-perf.mjs http://localhost:3101 http://localhost:3100
import { chromium } from "playwright";

const bases = process.argv.slice(2);
const items = [{ id: "p10-perf-0001", quantity: 1 }, { id: "p10-perf-0002", quantity: 1 }, { id: "p10-perf-0003", quantity: 1 }];
const browser = await chromium.launch({ channel: "chrome" });
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
for (const base of bases) {
  const ready = []; let calls = {}; let catalogKb = 0; let totalKb = 0;
  for (let run = 0; run < 5; run++) {
    const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
    await context.addCookies([{ name: "naa_cart", value: encodeURIComponent(items.map((item) => `${item.id}:${item.quantity}`).join(",")), url: base }]);
    await context.addInitScript((value) => { localStorage.setItem("naa:cart:v1", value); }, JSON.stringify(items));
    const page = await context.newPage();
    const seen = {}; let bytes = 0, catalog = 0; const pending = [];
    page.on("request", (request) => { const path = new URL(request.url()).pathname; if (path.startsWith("/api/")) seen[path] = (seen[path] ?? 0) + 1; });
    page.on("requestfinished", (request) => pending.push(request.sizes().then((sizes) => { bytes += sizes.responseBodySize; if (new URL(request.url()).pathname === "/api/checkout/catalog") catalog += sizes.responseBodySize; }).catch(() => {})));
    // Время — от начала ответа сервера до видимой активной кнопки «Подтвердить заказ» (на 390 видна нижняя).
    await page.goto(base + "/checkout", { waitUntil: "commit" });
    const started = Date.now();
    await page.locator("[data-submit-block] button[type=submit]:not([disabled])").filter({ visible: true }).first().waitFor({ state: "visible", timeout: 20000 });
    ready.push(Date.now() - started);
    await page.waitForLoadState("load");
    await page.waitForTimeout(1500);
    await Promise.all(pending);
    calls = seen; catalogKb = Math.round(catalog / 1024); totalKb = Math.round(bytes / 1024);
    await context.close();
  }
  console.log(`${base}: форма готова за ${median(ready)} мс (медиана из 5) · запросы к API: ${JSON.stringify(calls)} · ответ /api/checkout/catalog ${catalogKb} КБ · всего ${totalKb} КБ`);
}
await browser.close();
