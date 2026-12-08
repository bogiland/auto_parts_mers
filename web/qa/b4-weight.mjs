// Б4: вес страниц для покупателя в режиме телефона (390×844, DPR 3). Только замер, ничего не меняет.
//   node qa/b4-weight.mjs http://localhost:3010 /ru /ru/catalog/legkovye/tormoznye-diski /ru/products/...
import { chromium, devices } from "playwright";
const [base, ...paths] = process.argv.slice(2);
const browser = await chromium.launch();
const out = [];
for (const path of paths) {
  const context = await browser.newContext({ ...devices["iPhone 13"] });
  const page = await context.newPage();
  const res = [];
  page.on("requestfinished", async (req) => {
    const r = await req.response(); const sizes = await req.sizes().catch(() => null);
    res.push({ url: req.url(), type: req.resourceType(), transfer: sizes ? sizes.responseBodySize + sizes.responseHeadersSize : 0, body: sizes?.responseBodySize ?? 0, status: r?.status() });
  });
  await page.goto(base + path, { waitUntil: "networkidle" });
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } });
  await page.waitForTimeout(1500);
  const oversized = await page.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth && i.clientWidth).map((i) => ({ src: i.currentSrc.replace(location.origin, ""), natural: `${i.naturalWidth}×${i.naturalHeight}`, shown: `${i.clientWidth}×${i.clientHeight}`, ratio: +(i.naturalWidth / (i.clientWidth * devicePixelRatio)).toFixed(1) })).filter((i) => i.ratio > 1.5));
  const sum = (t) => res.filter((r) => t(r)).reduce((s, r) => s + r.transfer, 0);
  const third = res.filter((r) => !r.url.startsWith(base) && !r.url.startsWith("data:"));
  out.push({ path, requests: res.length,
    html: sum((r) => r.type === "document"), js: sum((r) => r.type === "script"), css: sum((r) => r.type === "stylesheet"),
    img: sum((r) => r.type === "image"), font: sum((r) => r.type === "font"), other: sum((r) => !["document", "script", "stylesheet", "image", "font"].includes(r.type)),
    total: sum(() => true), thirdParty: third.map((r) => r.url.split("/")[2]), oversized: oversized.slice(0, 8), oversizedCount: oversized.length,
    biggestImages: res.filter((r) => r.type === "image").sort((a, b) => b.transfer - a.transfer).slice(0, 4).map((r) => `${Math.round(r.transfer / 1024)}K ${r.url.replace(base, "")}`) });
  await context.close();
}
await browser.close();
console.log(JSON.stringify(out, null, 1));
