// П22: заметка о доноре от начала до конца, через те же запросы, что шлёт админка.
//   node qa/p22-check.mjs [http://localhost:3000]
// Оператор заводит донора с 3 подписанными фото и 3 детали → «Создать заметку» → дописывает 2 предложения →
// публикует → на странице таблица деталей со ссылками → продаёт одну деталь → в таблице «Продано».
// Плюс отказы: публикация без дописанного текста и с двумя фото, оператор и чужая статья,
// гонка «Создать заметку» (параллельные нажатия), смена адреса → постоянный редирект.
// Записи остаются в локальной базе с меткой в названии «P22-QA».
import pg from "pg";
import sharp from "sharp";
import "../scripts/env.mjs";

const BASE = (process.argv[2] ?? "http://localhost:3000").replace(/\/+$/, "");
const OPERATOR = "+37360900022";
const SECRET = process.env.NAA_QA_PASSWORD ?? "proverka-p2-2026-stroka";
const RUN = Date.now().toString(36);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const q = async (sql, values = []) => (await db.query(sql, values)).rows;

const results = [];
let failed = 0;
function check(name, ok, detail = "") { results.push({ name, ok }); if (!ok) failed++; console.log(`${ok ? "OK  " : "FAIL"} ${name}${detail ? ` · ${detail}` : ""}`); }

const jar = new Map();
// Dev-сервер пересобирается, когда в public/uploads появляются фото донора, и следующий запрос получает
// 500 без тела («Manifest file is empty») ещё до кода приложения. Такой ответ повторяем один раз и считаем;
// на production-сборке повторов быть не должно.
let devRetries = 0;
async function call(path, body, method = "POST") {
  const first = await callOnce(path, body, method);
  if (first.status !== 500 || first.data.message) return first;
  devRetries++;
  await new Promise((resolve) => setTimeout(resolve, 1500));
  return callOnce(path, body, method);
}
async function callOnce(path, body, method) {
  const headers = { Origin: BASE, "x-forwarded-for": "198.51.100.122", "Content-Type": "application/json" };
  if (jar.size) headers.Cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  const res = await fetch(BASE + path, { method, headers, body: method === "GET" ? undefined : JSON.stringify(body) });
  for (const raw of res.headers.getSetCookie?.() ?? []) { const [pair] = raw.split(";"); const i = pair.indexOf("="); jar.set(pair.slice(0, i), pair.slice(i + 1)); }
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
async function photo(seed) {
  const noise = Buffer.alloc(160 * 120 * 3); for (let i = 0; i < noise.length; i++) noise[i] = (i * 17 + seed * 61) % 255;
  return `data:image/jpeg;base64,${(await sharp(noise, { raw: { width: 160, height: 120, channels: 3 } }).resize(1200, 900).jpeg({ quality: 80 }).toBuffer()).toString("base64")}`;
}
async function page(path) {
  const res = await fetch(BASE + path, { redirect: "manual" });
  return { status: res.status, location: res.headers.get("location") ?? "", html: res.status === 200 ? await res.text() : "" };
}

const login = await call("/api/staff/login", { phone: OPERATOR, password: SECRET });
if (login.status !== 200) throw new Error(`Оператор не вошёл: ${login.status}`);

// 1. Донор: 3 фото с подписями, причина разборки, мощность в hp → «л. с.».
const donor = await call("/api/staff/parts", { action: "save-donor", make: "Mercedes-Benz", model: "E-класс", generation: "W212", year: 2013, engine: "2.2 CDI 170 hp", mileage: 241000, dismantleReason: "после ДТП", note: `P22-QA ${RUN}`, visible: true,
  photos: [{ src: await photo(1), closeup: false, alt: "спереди" }, { src: await photo(2), closeup: false, alt: "салон" }, { src: await photo(3), closeup: false, alt: "мотор" }] });
check("донор сохранён", donor.status === 200, `статус ${donor.status}`);
const donorId = donor.data.id;
const [saved] = await q("SELECT engine, dismantle_reason, photos_json FROM donors WHERE id=$1", [donorId]);
check("мощность приведена к «л. с.»", saved?.engine === "2.2 CDI 170 л. с.", saved?.engine);
check("причина разборки и подписи фото сохранены", saved?.dismantle_reason === "после ДТП" && JSON.parse(saved.photos_json).every((p) => p.alt), saved?.dismantle_reason);

// 2. Три детали с этого донора.
const brand = (await q("SELECT id FROM ref_brands WHERE lower(name)='mercedes-benz' LIMIT 1"))[0]?.id;
const types = (await q("SELECT id FROM ref_part_types WHERE COALESCE(has_side,0)=0 AND COALESCE(has_position,0)=0 AND COALESCE(assembly,0)=0 AND COALESCE(demo_tag,'')='' ORDER BY id LIMIT 3")).map((r) => r.id);
const parts = [];
for (const [index, typeId] of types.entries()) {
  // Dev-сервер при первой пересборке маршрута иногда отдаёт 500 «Unexpected end of JSON input» (известно с П19) — один повтор.
  let res;
  for (let attempt = 0; attempt < 2 && res?.status !== 200; attempt++) res = await call("/api/staff/parts", { action: "add-part", partTypeId: typeId, brandId: brand, donorId, price: 500 + index * 100, stock: 1, condition: "good", photos: [{ src: await photo(10 + index), closeup: false }] });
  if (res.status === 200) parts.push(res.data.id);
  else console.log("  add-part:", res.status, res.data.message);
}
check("три детали добавлены", parts.length === 3, `${parts.length} из 3`);

// 3. «Создать заметку»: 10 параллельных нажатий, 3 круга — заметка должна быть одна.
let dupes = 0, noteId = 0;
for (let round = 0; round < 3; round++) {
  const all = await Promise.all(Array.from({ length: 10 }, () => call("/api/staff/parts", { action: "donor-note", donorId })));
  const ids = new Set(all.map((r) => r.data.id));
  if (ids.size !== 1 || all.some((r) => r.status !== 200)) dupes++;
  noteId = all[0].data.id;
}
const count = (await q("SELECT COUNT(*)::int AS n FROM news_articles WHERE donor_id=$1", [donorId]))[0].n;
check("гонка «Создать заметку»: одна статья", dupes === 0 && count === 1, `прогонов 3×10, повторов ${dupes}, статей ${count}`);
const [draft] = await q("SELECT * FROM news_articles WHERE id=$1", [noteId]);
check("черновик из полей донора", draft && !draft.published && draft.title_ru === "Разобрали Mercedes W212 2013 2.2 CDI" && /пробег 241[\s ]000 км/.test(draft.body_ru) && draft.body_ru.includes("Причина разборки: после ДТП."), `${draft?.title_ru} · ${draft?.slug}`);

// 4. Публикация без дописанного текста — отказ.
const article = { id: noteId, slug: draft.slug, title_ru: draft.title_ru, title_ro: "", body_ru: draft.body_ru, body_ro: "", image: "", inline_image: "", inline_caption: "", topic: draft.topic, published: true, published_at: new Date().toISOString(), product_ids: [], donor_id: donorId };
const bare = await call("/api/staff/news", article);
check("без дописанного текста не публикуется", bare.status === 400 && /Допишите/.test(bare.data.message ?? ""), bare.data.message);

// 5. Оператор дописал два предложения и опубликовал.
article.body_ru = `${draft.body_ru}\n\nМашина пришла целой спереди, удар пришёлся в заднюю часть. Мотор и коробку проверили на ходу, салон без повреждений.`;
const published = await call("/api/staff/news", article);
check("оператор опубликовал заметку", published.status === 200, published.data.message ?? published.data.slug);

// 6. Права оператора: чужая статья и новая обычная новость — отказ.
const other = (await q("SELECT * FROM news_articles WHERE NOT (topic='Разбор машины' AND donor_id IS NOT NULL) ORDER BY id LIMIT 1"))[0];
const foreign = other ? await call("/api/staff/news", { ...other, published_at: new Date(other.published_at).toISOString(), title_ru: `${other.title_ru}` }) : { status: 400, data: {} };
const plain = await call("/api/staff/news", { ...article, id: 0, slug: "", donor_id: null, topic: "Новости магазина", title_ru: `P22-QA обычная ${RUN}` });
check("оператор не правит чужие статьи и не пишет обычные новости", foreign.status === 400 && plain.status === 400, `${foreign.data.message ?? ""} / ${plain.data.message ?? ""}`);

// 7. Страница заметки: таблица деталей со ссылками, фото с alt, ссылки под заметкой, Article.
let view = await page(`/ru/news/${draft.slug}`);
const rows = [...view.html.matchAll(/data-note-part="([^"]+)" data-sale="([^"]+)"/g)].map((m) => [m[1], m[2]]);
check("на странице все 3 детали, в наличии", parts.every((id) => rows.some(([row, sale]) => row === id && sale === "available")), rows.map((r) => r[1]).join(","));
const links = await q("SELECT slug FROM catalog_products WHERE id=ANY($1::text[])", [parts]);
check("у каждой детали ссылка на её страницу", links.every((l) => view.html.includes(`href="/ru/products/${l.slug}"`)));
check("ссылки под заметкой", ["Все детали этого донора", "Все запчасти W212", "Двигатели W212"].filter((t) => view.html.includes(t)).length >= 2, ["Все детали этого донора", "Все запчасти W212", "Двигатели W212"].filter((t) => view.html.includes(t)).join(" · "));
check("alt фото по смыслу", view.html.includes("Mercedes-Benz E-класс W212 2013: спереди") && view.html.includes(": мотор"));
const ld = view.html.match(/"@type":"Article".*?"datePublished":"([^"]+)".*?"dateModified":"([^"]+)"/);
check("Article JSON-LD с датами публикации и обновления", Boolean(ld), ld ? `${ld[1]} / ${ld[2]}` : "нет");

// 8. Продали одну деталь — в таблице «Продано», без правки статьи.
const sold = await call("/api/staff/parts", { action: "sell-offline", id: parts[0], price: 500 });
check("продажа офлайн прошла", sold.status === 200, sold.data.message ?? "");
view = await page(`/ru/news/${draft.slug}`);
const after = Object.fromEntries([...view.html.matchAll(/data-note-part="([^"]+)" data-sale="([^"]+)"/g)].map((m) => [m[1], m[2]]));
check("проданная деталь отмечена «Продано», остальные в наличии", after[parts[0]] === "sold" && after[parts[1]] === "available" && after[parts[2]] === "available" && view.html.includes("Продано"), JSON.stringify(after));

// 9. Донор с двумя фото — заметку не опубликовать.
const poor = await call("/api/staff/parts", { action: "save-donor", make: "Toyota", model: "Camry", generation: "XV50", year: 2014, engine: "2.5", note: `P22-QA ${RUN}`, visible: true, photos: [{ src: await photo(4), alt: "спереди" }, { src: await photo(5), alt: "сзади" }] });
const poorNote = await call("/api/staff/parts", { action: "donor-note", donorId: poor.data.id });
const [poorDraft] = await q("SELECT * FROM news_articles WHERE id=$1", [poorNote.data.id]);
const poorPublish = await call("/api/staff/news", { ...article, id: poorDraft.id, slug: poorDraft.slug, title_ru: poorDraft.title_ru, donor_id: poor.data.id, body_ru: `${poorDraft.body_ru}\n\nДва предложения от оператора. Ещё одно.` });
check("с двумя фото заметка не публикуется", poorPublish.status === 400 && /минимум 3/.test(poorPublish.data.message ?? ""), poorPublish.data.message);

// 10. Смена адреса: старый ведёт на новый постоянным редиректом.
const renamed = await call("/api/staff/news", { ...article, slug: `${draft.slug}-qa` });
const old = await page(`/ru/news/${draft.slug}`);
check("старый адрес заметки → постоянный редирект на новый", renamed.status === 200 && [301, 308].includes(old.status) && old.location.endsWith(`/ru/news/${renamed.data.slug}`), `${old.status} → ${old.location}`);

await db.end();
console.log(`\nПовторов после пустого 500 сервера: ${devRetries}.`);
console.log(`Итого: ${results.length} проверок, не прошло ${failed}. Донор ${donorId}, заметка /news/${renamed.data.slug ?? draft.slug}`);
process.exit(failed ? 1 : 0);
