// Б3: повтор заказа одним ключом на production-сборке с проверкой «не робот» (режим примера, NAA_ALLOW_DEV_CHECK=1).
// Только проверка: создаёт тестовые заказы «Проверка Б3» и печатает их номера. Телефоны в выводе маскируются.
//   node qa/b3-idem.mjs http://localhost:3000 <id детали>
import { randomUUID } from "node:crypto";
const [BASE = "http://localhost:3000", PRODUCT] = process.argv.slice(2);
const jar = () => new Map();
async function call(j, path, init = {}) {
  const headers = { Origin: BASE, ...(init.headers ?? {}) };
  if (j.size) headers.Cookie = [...j].map(([k, v]) => `${k}=${v}`).join("; ");
  if (init.body) headers["Content-Type"] = "application/json";
  const res = await fetch(BASE + path, { ...init, headers, redirect: "manual" });
  for (const raw of res.headers.getSetCookie?.() ?? []) { const [pair] = raw.split(";"); const i = pair.indexOf("="); jar && j.set(pair.slice(0, i), pair.slice(i + 1)); }
  return res;
}
async function human(j) { const c = await (await call(j, "/api/human-check")).json(); const [a, b] = c.question.split("+").map(Number); return { humanToken: c.token, humanAnswer: String(a + b) }; }
const body = async (j, key) => JSON.stringify({ key, name: "Проверка Б3", phone: "+37360666853", contactMethod: "call", deliveryMethod: "pickup", address: "", paymentMethod: "receipt", comment: "аудит Б3, повтор заказа", agreed: true, restrictedAgreed: true, items: [{ id: PRODUCT, quantity: 1 }], ...(await human(j)) });
const ids = new Set(); const results = [];
async function order(j, key) { const res = await call(j, "/api/orders", { method: "POST", body: await body(j, key) }); const data = await res.json().catch(() => ({})); return { status: res.status, id: data.id ?? data.orderId ?? data.number ?? null, message: data.message }; }

// 1. 10 повторов подряд одним ключом.
let j = jar(); await call(j, "/ru/checkout"); let key = randomUUID(); const seq = [];
for (let i = 0; i < 10; i++) seq.push(await order(j, key));
const seqIds = new Set(seq.filter((r) => r.status < 300).map((r) => r.id)); seqIds.forEach((id) => ids.add(id));
results.push({ name: "10 повторов подряд, один ключ", runs: 10, ok: seq.filter((r) => r.status < 300).length, distinct: seqIds.size, statuses: [...new Set(seq.map((r) => r.status))], messages: [...new Set(seq.map((r) => r.message).filter(Boolean))] });

// 2. 20 параллельных одним ключом из двух сессий (у второй сессии свой ключ гостя → ожидается 409 или свой заказ не создаётся).
const a = jar(), b = jar(); await call(a, "/ru/checkout"); await call(b, "/ru/checkout"); key = randomUUID();
const par = await Promise.all(Array.from({ length: 20 }, (_, i) => order(i % 2 ? b : a, key)));
const parIds = new Set(par.filter((r) => r.status < 300).map((r) => r.id)); parIds.forEach((id) => ids.add(id));
results.push({ name: "20 параллельных, один ключ, две сессии", runs: 20, ok: par.filter((r) => r.status < 300).length, distinct: parIds.size, statuses: [...new Set(par.map((r) => r.status))] });

// 3. Ответ «не робот» использован дважды — второй раз должен быть отказ.
j = jar(); await call(j, "/ru/checkout"); const h = await human(j);
const once = (k) => call(j, "/api/orders", { method: "POST", body: JSON.stringify({ ...JSON.parse("{}"), key: k, name: "Проверка Б3", phone: "+37360666854", contactMethod: "call", deliveryMethod: "pickup", address: "", paymentMethod: "receipt", comment: "аудит Б3, повтор токена", agreed: true, restrictedAgreed: true, items: [{ id: PRODUCT, quantity: 1 }], ...h }) });
const r1 = await once(randomUUID()), d1 = await r1.json().catch(() => ({})); if (r1.status < 300) ids.add(d1.id ?? d1.orderId ?? d1.number);
const r2 = await once(randomUUID());
results.push({ name: "один ответ «не робот» на два заказа", first: r1.status, second: r2.status });
console.log(JSON.stringify({ results, createdOrders: [...ids] }, null, 1));
