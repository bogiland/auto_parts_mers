// П19. Краулер витрины: обходит сайт по ссылкам, как поисковик, и считает SEO-ошибки.
//   BASE=http://localhost:3000 node qa/seo-crawl.mjs            — отчёт в консоль, код 1 при ошибках
//   MAX=800 OUT=qa/seo-crawl.json …                             — предел страниц, полный отчёт в файл
// Только чтение: формы не отправляет, в админку и API не ходит.
import { writeFileSync } from "node:fs";

const base = (process.env.BASE ?? "http://localhost:3000").replace(/\/$/, "");
const max = Number(process.env.MAX ?? 600);
const start = process.env.START ?? "/ru";
const site = new URL(base);

const queue = [[start, "(старт)"]];
const seen = new Set([start]);
const pages = [];
const broken = [];
const redirects = [];

const decode = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ");
const attr = (tag, name) => { const m = new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(tag); return m ? decode(m[2] ?? m[3] ?? "") : null; };
const skip = (path) => /^\/(admin|api|_next|uploads|images|demo|banners)(\/|$)/.test(path) || /\.(png|jpe?g|webp|svg|ico|pdf|xml|txt|js|css)$/i.test(path);

async function visit(path, from) {
  let response;
  // Next streams metadata for normal browsers. Twitterbot is a documented
  // HTML-limited bot: metadata is resolved in <head> before the response.
  try { response = await fetch(base + path, { redirect: "manual", headers: { "User-Agent": "Twitterbot/1.0 naa-seo-crawl" }, signal: AbortSignal.timeout(60000) }); }
  catch (error) { broken.push({ path, from, status: "нет ответа" }); return; }
  if (response.status >= 300 && response.status < 400) {
    const to = new URL(response.headers.get("location") ?? "/", base);
    redirects.push({ path, from, status: response.status, to: to.pathname + to.search });
    if (to.origin === site.origin) enqueue(to.pathname + to.search, path);
    return;
  }
  if (response.status >= 400) { broken.push({ path, from, status: response.status }); return; }
  if (!(response.headers.get("content-type") ?? "").includes("text/html")) return;
  const html = await response.text();
  const head = html.slice(0, html.indexOf("</head>") + 7);
  const title = decode((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1] ?? "").trim());
  const metas = [...head.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
  const meta = (name) => { const tag = metas.find((t) => attr(t, "name") === name || attr(t, "property") === name); return tag ? attr(tag, "content") : null; };
  const canonicalTag = [...head.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).find((t) => attr(t, "rel") === "canonical");
  const body = html.slice(html.indexOf("<body"));
  const h1 = (body.match(/<h1[\s>]/gi) ?? []).length;
  const h2 = (body.match(/<h2[\s>]/gi) ?? []).length;
  const robots = (meta("robots") ?? "").toLowerCase();
  const xRobots = (response.headers.get("x-robots-tag") ?? "").toLowerCase();
  const ld = [...body.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => { try { return JSON.parse(m[1]); } catch { return { invalid: true }; } });
  const ldTypes = ld.flatMap((item) => (Array.isArray(item) ? item : item["@graph"] ?? [item])).map((item) => item["@type"]).filter(Boolean);
  const imgsNoAlt = [...body.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]).filter((t) => attr(t, "alt") === null).length;
  pages.push({ path, from, title, description: meta("description") ?? "", canonical: canonicalTag ? attr(canonicalTag, "href") : null, h1, h2, noindex: robots.includes("noindex") || xRobots.includes("noindex"), ogTitle: meta("og:title"), ldTypes, imgsNoAlt, lang: /<html[^>]*lang="([^"]+)"/.exec(html)?.[1] ?? "" });
  for (const m of body.matchAll(/<a\b[^>]*href\s*=\s*"([^"]+)"/gi)) {
    let url;
    try { url = new URL(decode(m[1]), base + path); } catch { continue; }
    if (url.origin !== site.origin || skip(url.pathname)) continue;
    enqueue(url.pathname + url.search, path);
  }
}
function enqueue(target, from) {
  if (seen.has(target) || seen.size >= max) return;
  seen.add(target);
  queue.push([target, from]);
}

const workers = Math.max(1, Number(process.env.WORKERS ?? 4));
// Wait for each batch: initially only the start page is queued. Independent
// worker loops would exit before it discovered links, leaving one worker.
while (queue.length) {
  const batch = queue.splice(0, workers);
  await Promise.all(batch.map(([path, from]) => visit(path, from)));
}

// Индексируемые — без noindex и с canonical на себя; страницы с параметрами — со своим canonical.
const indexable = pages.filter((p) => !p.noindex);
const group = (key) => { const map = new Map(); for (const p of indexable) { const canon = p.canonical ? new URL(p.canonical, base).pathname : p.path; if (!p[key]) continue; const list = map.get(p[key]) ?? new Map(); list.set(canon, p.path); map.set(p[key], list); } return [...map].filter(([, list]) => list.size > 1).map(([value, list]) => ({ value, pages: [...list.values()] })); };
const report = {
  base, crawled: pages.length, indexable: indexable.length, redirectsFound: redirects.length,
  internal404: broken,
  internalRedirects: redirects.filter((r) => !r.from.startsWith("(")),
  duplicateTitles: group("title"),
  duplicateDescriptions: group("description"),
  missingDescription: indexable.filter((p) => !p.description).map((p) => p.path),
  h1NotOne: pages.filter((p) => p.h1 !== 1).map((p) => `${p.path} (h1: ${p.h1})`),
  noCanonical: indexable.filter((p) => !p.canonical).map((p) => p.path),
  titleTooLong: pages.filter((p) => p.title.length > 60).map((p) => `${p.path} (${p.title.length}): ${p.title}`),
  descriptionTooLong: pages.filter((p) => p.description.length > 160).map((p) => `${p.path} (${p.description.length})`),
  imgsWithoutAlt: pages.filter((p) => p.imgsNoAlt).map((p) => `${p.path} (${p.imgsNoAlt})`),
  manyH2: pages.filter((p) => p.h2 > 25).map((p) => `${p.path} (h2: ${p.h2})`),
};
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify({ report, pages }, null, 2));

const show = (name, list, limit = 12) => { console.log(`\n${name}: ${list.length}`); for (const item of list.slice(0, limit)) console.log("  ", typeof item === "string" ? item : JSON.stringify(item)); };
console.log(`Обойдено страниц: ${report.crawled}, индексируемых: ${report.indexable}`);
show("Внутренние 404/ошибки", report.internal404);
show("Ссылки на редирект", report.internalRedirects);
show("Дубли title", report.duplicateTitles.map((d) => `${d.value} ← ${d.pages.slice(0, 4).join(", ")}${d.pages.length > 4 ? ` и ещё ${d.pages.length - 4}` : ""}`));
show("Дубли description", report.duplicateDescriptions.map((d) => `${d.value.slice(0, 60)}… ← ${d.pages.length} стр.: ${d.pages.slice(0, 3).join(", ")}`));
show("Без description", report.missingDescription);
show("h1 не один", report.h1NotOne);
show("Без canonical", report.noCanonical);
show("title > 60", report.titleTooLong);
show("description > 160", report.descriptionTooLong);
show("Картинки без alt", report.imgsWithoutAlt);
show("Больше 25 h2", report.manyH2);
const errors = report.internal404.length + report.duplicateTitles.length + report.duplicateDescriptions.length + report.h1NotOne.length + report.noCanonical.length;
process.exit(errors ? 1 : 0);
