// П31. Общее для проверок П1, П2, П14: адрес сервера, куки, ответ на проверку «не робот»,
// проверочная деталь и строгие проверки «создалось ли хоть что-то».
//
// Проверка «не робот» (src/lib/human-check.ts) бывает трёх видов, скрипт сам узнаёт какой:
//   development — пример на сложение: production-сборка с NAA_ALLOW_DEV_CHECK=1 (локальный стенд);
//   turnstile   — Cloudflare Turnstile. Ответить автомат может только с тестовыми ключами Cloudflare:
//                 NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA, TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
//                 (next dev; на production-сборке тестовые ключи сайт сам не принимает). Токен — XXXX.DUMMY.TOKEN.XXXX;
//   unavailable — проверка выключена: скрипт падает сразу. Раньше в этом случае заказы молча не создавались,
//                 и проверка повторов писала «0 повторов» — ложно-зелёный результат.
import pg from "pg";
import "../../scripts/env.mjs";

export const BASE = (process.argv.slice(2).find((arg) => /^https?:\/\//.test(arg)) ?? process.env.QA_BASE ?? "http://localhost:3000").replace(/\/+$/, "");
export const SECRET = process.env.NAA_QA_PASSWORD ?? "proverka-p2-2026-stroka";
export const OWNER = "+37360900021";
export const OPERATOR = "+37360900022";
export const mask = (phone) => String(phone).replace(/^(\+\d{5})\d+(\d{2})$/, "$1***$2");
export const DUMMY_TURNSTILE = "XXXX.DUMMY.TOKEN.XXXX";

export const jar = () => ({ cookies: new Map() });
function store(j, res) {
  for (const raw of res.headers.getSetCookie?.() ?? []) {
    const [pair] = raw.split(";");
    const i = pair.indexOf("=");
    if (i > 0) j.cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
  }
}
export const cookieHeader = (j) => [...(j?.cookies ?? [])].map(([k, v]) => `${k}=${v}`).join("; ");

/** Запрос со своей страницы (Origin), с куками банки и, если нужно, с адресом посетителя. */
export async function call(j, path, init = {}, ip) {
  const headers = { Origin: BASE, ...(init.headers ?? {}) };
  if (ip) headers["x-forwarded-for"] = ip;
  const cookie = cookieHeader(j);
  if (cookie) headers.Cookie = cookie;
  if (init.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
  const res = await fetch(BASE + path, { ...init, headers, redirect: "manual" });
  if (j) store(j, res);
  return res;
}
export const post = (j, path, body, ip) => call(j, path, { method: "POST", body: JSON.stringify(body) }, ip);

/** Покупатель открыл оформление — получил гостевую куку. */
export async function visitor(ip) { const j = jar(); await call(j, "/ru/checkout", {}, ip); return j; }

let mode = null;
/** Поля ответа «не робот» для одной отправки формы. Каждый вызов — новый одноразовый ответ. */
export async function human(j, ip) {
  const res = await call(j, "/api/human-check", {}, ip);
  const config = await res.json().catch(() => ({}));
  if (config.mode === "development") {
    mode ??= "пример на сложение (NAA_ALLOW_DEV_CHECK=1)";
    const [a, b] = String(config.question).split("+").map(Number);
    return { humanToken: config.token, humanAnswer: String(a + b) };
  }
  if (config.mode === "turnstile") {
    if (!/^[123]x0{10}/.test(String(config.sitekey))) throw new Error("На сервере боевой ключ Turnstile: автомат на него не ответит. Запустите проверку с тестовыми ключами Cloudflare или с NAA_ALLOW_DEV_CHECK=1.");
    mode ??= "тестовый ключ Turnstile";
    return { turnstileToken: DUMMY_TURNSTILE };
  }
  throw new Error(`Проверка «не робот» недоступна (${res.status}): формы не отправятся. Запустите сервер с NAA_ALLOW_DEV_CHECK=1 (production-сборка) или с тестовыми ключами Turnstile (next dev).`);
}
export const humanMode = () => mode ?? "не запрашивалась";

/** Вход сотрудника. Адрес меняется, чтобы не упереться в штатный предел попыток входа. */
let loginSeq = Math.floor(Math.random() * 150);
export async function staffLogin(phone = OWNER, password = SECRET) {
  const j = jar();
  const res = await post(j, "/api/staff/login", { phone, password }, `198.51.100.${100 + (loginSeq++ % 150)}`);
  if (res.status !== 200) throw new Error(`Сотрудник ${mask(phone)} не вошёл: ${res.status}`);
  return j;
}
export async function staffApi(j, endpoint, body) {
  const res = await post(j, `/api/staff/${endpoint}`, body);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${endpoint} ${body.action}: ${res.status} ${data.message ?? ""}`);
  return data;
}

export async function database() {
  if (!/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "")) throw new Error("Проверки П1/П2/П14 — только на локальной базе.");
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  return { db, q: async (sql, values = []) => (await db.query(sql, values)).rows };
}

/**
 * Проверочная деталь: видна на сайте (иначе заказ не примут), остаток большой, дата заведения старая —
 * в «Новые поступления» на главной не попадает. Помечена demo_tag = 'p31-qa' для отката.
 */
export async function qaProduct(q, id = "p31-qa-part", stock = 5000) {
  await q(`INSERT INTO catalog_products(id,name,sku,stock_code,slug,price_mdl,stock,price_mode,condition,hidden,demo_tag,created_at)
    VALUES($1,'Деталь проверочная П31',$2,$3,$1,100,$4,'fixed','new',0,'p31-qa','2020-01-01T00:00:00.000Z')
    ON CONFLICT(id) DO UPDATE SET stock=$4, hidden=0, price_mdl=100, price_mode='fixed'`, [id, `QA-${id}`, id.toUpperCase(), stock]);
  return id;
}

export function orderBody(key, { product, phone = "+37360666853", name = "Проверка П31", comment = "автопроверка", delivery = "pickup", address = "" } = {}) {
  return { key, name, phone, contactMethod: "call", deliveryMethod: delivery, address, paymentMethod: "receipt", comment, agreed: true, restrictedAgreed: true, items: [{ id: product, quantity: 1 }] };
}

/** Заказ с ответом «не робот». Возвращает { status, number, data }. */
export async function placeOrder(j, key, options, ip) {
  const res = await post(j, "/api/orders", { ...orderBody(key, options), ...(await human(j, ip)) }, ip);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, number: data.number ?? null, data };
}

/** Строгая проверка: если ничего не создалось, результат не зелёный, а ошибка прогона. */
export function mustHave(count, what) {
  if (!count) throw new Error(`Не создано ни одного: ${what}. Проверка не состоялась — это не «0 проблем».`);
}
