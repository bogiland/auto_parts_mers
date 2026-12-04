// П21: поиск служебных слов и следов шаблонности в видимом тексте публичных страниц.
//   node qa/p21-text-check.mjs [http://localhost:3000] [--all]
// Без --all берутся страницы из задания П21 и по нескольку брендов, моделей, категорий, деталей и новостей
// из sitemap. С --all — весь sitemap. Отчёт: qa/p21-text-check.json. Код выхода 1, если что-то найдено.
import { writeFileSync } from "node:fs";

const base = (process.argv.slice(2).find((a) => a.startsWith("http")) ?? "http://localhost:3000").replace(/\/+$/, "");
const all = process.argv.includes("--all");

const fixed = ["/", "/about", "/contacts", "/delivery", "/payment", "/returns", "/warranty", "/promotions",
  "/autoservice", "/russification", "/cars", "/news", "/reviews", "/vacancies", "/advertising",
  "/catalog/legkovye", "/catalog/avtohimiya", "/buyout", "/vacancies/6", "/brands", "/privacy"].map((p) => `/ru${p === "/" ? "" : p}`);

const banned = [
  ["владелец", /владел[а-яё]*/gi],
  ["админка", /админк[а-яё]*/gi],
  ["DEMO", /\bDEMO\b|демо-?донор|\bдемо\b/gi],
  ["юрист", /юрист[а-яё]*/gi],
  ["поставщик", /поставщик[а-яё]*/gi],
  ["длинное тире", /—/g],
  ["без ботов", /без ботов|без автоответчиков/gi],
  ["hp", /\b\d+\s?hp\b|\bл\.с\.|\bhp\b/g],
  ["курс", /если владелец указал курс/gi],
  ["и вас, и нас", /и вас,? и нас/gi],
];
// Часы, которые расходятся с «Ответами владельца»: склад до 18 без субботы, «звонки до 20» без дней.
const hoursOff = /с 9:00 до 18:00|9:00\s*[–-]\s*18:00|с 8:00 до 20:00|8:00\s*[–-]\s*20:00/g;

async function get(path) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(base + path, { redirect: "follow" }).catch(() => null);
    if (res && res.status < 500) return { status: res.status, html: await res.text() };
    await new Promise((r) => setTimeout(r, 1500));
  }
  return { status: 0, html: "" };
}

function visible(html) {
  const head = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
  const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
  const body = html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<head[\s\S]*?<\/head>/, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").trim();
  return { title: decode(head), description: decode(description), body };
}
/** Телефоны в отчёте маскируются: +373 777 45 636 → +373 7** ** ***. */
const mask = (value) => value.replace(/(\+?\d{3})[\d\s()-]{6,}\d/g, (_, head) => `${head} *** ** ***`);
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");

const sitemap = (await get("/sitemap.xml")).html.match(/<loc>[^<]+/g)?.map((l) => new URL(l.slice(5)).pathname) ?? [];
const pick = (re, n) => sitemap.filter((p) => re.test(p)).slice(0, n);
const paths = all ? [...new Set([...fixed, ...sitemap])] : [...new Set([
  ...fixed,
  ...pick(/^\/ru\/vacancies\/./, 3),
  ...pick(/^\/ru\/news\/./, 3),
  ...pick(/^\/ru\/brands\/./, 3),
  ...pick(/^\/ru\/catalog\/legkovye\/[^/]+$/, 6),
  ...pick(/^\/ru\/catalog\/legkovye\/[^/]+\/[^/]+(\/[^/]+)?$/, 6),
  ...pick(/^\/ru\/catalog\/avtohimiya\/./, 3),
  ...pick(/^\/ru\/products\/./, 8),
  ...pick(/^\/ru\/donors\/./, 3),
])];

const report = [];
let hits = 0;
for (let i = 0; i < paths.length; i += 4) {
  await Promise.all(paths.slice(i, i + 4).map(async (path) => {
    const { status, html } = await get(path);
    const text = visible(html);
    const found = [];
    // Тексты услуг пишет владелец перед запуском (П21: «не трогать») — их тело не проверяем, только title и description.
    const service = /^\/ru\/(autoservice|russification|carwash)$/.test(path);
    for (const [where, value] of Object.entries(text)) {
      if (service && where === "body") continue;
      for (const [name, re] of banned) for (const m of value.matchAll(re)) found.push({ where, name, near: value.slice(Math.max(0, m.index - 50), m.index + 50) });
      for (const m of value.matchAll(hoursOff)) found.push({ where, name: "часы", near: value.slice(Math.max(0, m.index - 50), m.index + 60) });
    }
    hits += found.length;
    report.push({ path, status, title: text.title, firstWords: mask(text.body.slice(0, 160)), service, found: found.map((f) => ({ ...f, near: mask(f.near) })) });
  }));
}
report.sort((a, b) => a.path.localeCompare(b.path));
writeFileSync(new URL("./p21-text-check.json", import.meta.url), JSON.stringify({ base, checked: report.length, hits, report }, null, 2));
for (const r of report) if (r.found.length || r.status !== 200) {
  console.log(`${r.status} ${r.path}`);
  for (const f of r.found.slice(0, 12)) console.log(`   [${f.name}] ${f.where}: …${f.near}…`);
  if (r.found.length > 12) console.log(`   … ещё ${r.found.length - 12}`);
}
console.log(`Страниц: ${report.length}, совпадений: ${hits}`);
process.exit(hits ? 1 : 0);
