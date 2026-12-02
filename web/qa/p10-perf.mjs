// П10–П11: замер скорости на production-сборке (next build && next start), не на dev.
//
//   1) node qa/p10-perf-data.mjs --create
//   2) npm run build
//   3) сервер на naa_perf со счётчиком запросов: см. qa/p10-perf-server.mjs
//   4) node qa/p10-perf.mjs --label до [--admin]
//
// Для каждой страницы и каждого набора (30 и 1000 деталей на витрине):
//   время ответа — медиана из 5 (после одного прогревочного запроса), запросы к БД за один ответ (/api/perf),
//   размер HTML; в браузере — HTTP-запросы после события load, размер JS, CLS, запросы /api/checkout/settings.
// Результат дописывается в qa/perf/p10-<label>.json, таблица — в консоль.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = process.env.PERF_BASE ?? "http://localhost:3100";
const args = process.argv.slice(2);
const label = args[args.indexOf("--label") + 1] ?? "run";
const admin = args.includes("--admin");
const counts = (args.includes("--counts") ? args[args.indexOf("--counts") + 1] : "30,1000").split(",").map(Number);

const storefront = [
  ["Главная", "/"],
  ["Каталог: все", "/catalog/legkovye/all"],
  ["Каталог: страница 3, цена ↑", "/catalog/legkovye/all?sort=price_asc&page=3"],
  ["Поиск «диск»", "/search?q=" + encodeURIComponent("диск")],
  ["Карточка детали", "/products/p10-perf-0001"],
  ["Корзина", "/cart"],
];

const median = (list) => { const sorted = [...list].sort((a, b) => a - b); return sorted[Math.floor(sorted.length / 2)]; };
async function perf() { return (await (await fetch(`${BASE}/api/perf`)).json()); }

let cookie = "";
async function staffLogin() {
  const res = await fetch(`${BASE}/api/staff/login`, { method: "POST", headers: { Origin: BASE, "Content-Type": "application/json", "x-forwarded-for": "198.51.100.91" }, body: JSON.stringify({ phone: "+37360900021", password: process.env.NAA_QA_PASSWORD ?? "proverka-p2-2026-stroka" }) });
  cookie = (res.headers.getSetCookie?.() ?? []).map((raw) => raw.split(";")[0]).join("; ");
  if (res.status !== 200) throw new Error(`вход владельца: ${res.status}`);
}

async function serverSide(path) {
  const headers = cookie && path.startsWith("/admin") ? { Cookie: cookie } : {};
  await fetch(BASE + path, { headers }).then((r) => r.text());
  const times = []; const queries = []; let html = 0; let status = 0;
  for (let i = 0; i < 5; i++) {
    await perf();
    const started = performance.now();
    const res = await fetch(BASE + path, { headers });
    const text = await res.text();
    times.push(performance.now() - started);
    status = res.status; html = Buffer.byteLength(text);
    await new Promise((resolve) => setTimeout(resolve, 50));
    queries.push((await perf()).queries);
  }
  return { status, ms: Math.round(median(times)), queries: median(queries), html };
}

async function browserSide(browser, path) {
  const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
  if (cookie && path.startsWith("/admin")) await context.addCookies(cookie.split("; ").map((pair) => { const i = pair.indexOf("="); return { name: pair.slice(0, i), value: pair.slice(i + 1), url: BASE }; }));
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__cls += entry.value; }).observe({ type: "layout-shift", buffered: true });
  });
  const afterLoad = []; let loaded = false; let settingsCalls = 0; let totalBytes = 0; const pending = [];
  // Вес страницы целиком: HTML, JS, CSS, картинки, шрифты — сколько байт реально пришло по сети.
  page.on("requestfinished", (request) => pending.push(request.sizes().then((sizes) => { totalBytes += sizes.responseBodySize; }).catch(() => {})));
  page.on("request", (request) => {
    if (request.url().includes("/api/checkout/settings")) settingsCalls++;
    if (loaded && !request.url().startsWith("data:")) afterLoad.push(new URL(request.url()).pathname);
  });
  await page.goto(BASE + path, { waitUntil: "load" });
  loaded = true;
  await page.waitForTimeout(2500);
  // Прокрутка до конца — чтобы ленивые картинки и сдвиги ниже первого экрана тоже попали в замер.
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); } });
  await page.waitForTimeout(800);
  const result = await page.evaluate(() => {
    const resources = performance.getEntriesByType("resource");
    const js = resources.filter((entry) => entry.initiatorType === "script" || entry.name.endsWith(".js")).reduce((sum, entry) => sum + (entry.encodedBodySize || entry.transferSize || 0), 0);
    const images = resources.filter((entry) => entry.initiatorType === "img").reduce((sum, entry) => sum + (entry.encodedBodySize || 0), 0);
    return { cls: window.__cls, js, images };
  });
  await Promise.all(pending);
  await context.close();
  const apiAfterLoad = afterLoad.filter((p) => p.startsWith("/api/"));
  return { afterLoad: afterLoad.filter((p) => !p.startsWith("/_next/image")).length, apiAfterLoad, settingsCalls, jsKb: Math.round(result.js / 1024), totalKb: Math.round(totalBytes / 1024), imgKb: Math.round(result.images / 1024), cls: Number(result.cls.toFixed(3)) };
}

const browser = await chromium.launch({ channel: "chrome" });
const out = [];
for (const count of counts) {
  execFileSync("node", ["qa/p10-perf-data.mjs", "--count", String(count)], { stdio: "inherit" });
  const pages = admin ? (await import("./p10-perf-admin-pages.mjs")).adminPages : storefront;
  if (admin) await staffLogin();
  for (const [name, path] of pages) {
    const server = await serverSide(path);
    const client = await browserSide(browser, path);
    const row = { label, count, name, path, ...server, ...client };
    out.push(row);
    console.log(`${count}\t${name}\t${server.status}\t${server.ms} мс\tБД ${server.queries}\tHTML ${Math.round(server.html / 1024)} КБ\tJS ${client.jsKb} КБ\tвсего ${client.totalKb} КБ\tпосле load ${client.afterLoad} (api: ${client.apiAfterLoad.join(",") || "—"})\tsettings ${client.settingsCalls}\tCLS ${client.cls}`);
  }
}
await browser.close();
mkdirSync("qa/perf", { recursive: true });
writeFileSync(`qa/perf/p10-${label}${admin ? "-admin" : ""}.json`, JSON.stringify(out, null, 2));
