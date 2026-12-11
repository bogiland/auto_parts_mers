// Проверки П1: повтор заказа одним ключом. Телефоны в выводе маскируются.
//   node qa/p1-idempotency-check.mjs [http://localhost:3000]
// П31: каждый заказ отвечает на проверку «не робот» (qa/lib/qa-kit.mjs). Если ни одного заказа не создалось,
// прогон падает: раньше без ответа на проверку выходило «0 повторов» при 0 заказах — ложно-зелёный результат.
import { BASE, cookieHeader, database, human, humanMode, mask, mustHave, orderBody, placeOrder, post, qaProduct, visitor } from "./lib/qa-kit.mjs";

const { db, q } = await database();
const product = await qaProduct(q);
const uuid = () => crypto.randomUUID();
const results = [];
function record(name, runs, hits, detail) {
  results.push({ name, runs, hits, detail });
  console.log(`\n### ${name}\n  прогонов: ${runs} · проблема воспроизвелась: ${hits}\n  ${detail}`);
}
// П31: у каждой серии свой адрес и телефон — иначе срабатывают штатные пределы (30 заказов в минуту с адреса,
// 5 на номер) и повтор проверяется не на логике ключа, а на пределе.
const seed = Math.floor(Math.random() * 90) + 10;
const phoneOf = (series) => `+37360${seed}${series}${String(Date.now()).slice(-3)}`;
const ipOf = (series) => `198.51.${seed}.${series}`;
const options = (comment, series) => ({ product, phone: phoneOf(series), name: "Проверка П1", comment });
console.log(`Сервер ${BASE}, деталь ${product}, телефоны ${mask(phoneOf(1))} … ${mask(phoneOf(6))}`);

// --- 1. Повтор оформления 10 раз подряд с одним ключом ---
{
  const j = await visitor(ipOf(1));
  const key = uuid();
  const numbers = new Set(); const statuses = [];
  for (let i = 0; i < 10; i++) {
    const res = await placeOrder(j, key, options("автопроверка П1, повтор подряд", 1), ipOf(1));
    statuses.push(res.status);
    if (res.number) numbers.add(res.number);
  }
  mustHave(numbers.size, "заказ в серии «повтор подряд»");
  record("Повтор оформления 10 раз подряд, один ключ", 10, numbers.size > 1 ? 1 : 0,
    `создано разных заказов: ${numbers.size} (№ ${[...numbers].join(", ")}); ответы: ${statuses.join(" ")}`);
}

// --- 2. 10 повторов с обрывом сети ---
{
  const j = await visitor(ipOf(2));
  const key = uuid();
  const numbers = new Set(); let aborted = 0;
  for (let i = 0; i < 10; i++) {
    // Обрываем запрос через 15 мс: сервер уже начал работу, ответ клиент не получил. Потом повтор тем же ключом.
    const ac = new AbortController();
    const body = JSON.stringify({ ...orderBody(key, options("автопроверка П1, обрыв связи", 2)), ...(await human(j, ipOf(2))) });
    setTimeout(() => ac.abort(), 15);
    try { await fetch(BASE + "/api/orders", { method: "POST", headers: { Origin: BASE, "Content-Type": "application/json", Cookie: cookieHeader(j), "x-forwarded-for": ipOf(2) }, body, signal: ac.signal }); } catch { aborted++; }
    const res = await placeOrder(j, key, options("автопроверка П1, обрыв связи", 2), ipOf(2));
    if (res.number) numbers.add(res.number);
  }
  mustHave(numbers.size, "заказ в серии «обрыв связи»");
  record("10 повторов после обрыва связи, один ключ", 10, numbers.size > 1 ? 1 : 0,
    `оборвано запросов: ${aborted}; создано разных заказов: ${numbers.size} (№ ${[...numbers].join(", ")})`);
}

// --- 3. 20 параллельных повторов одним ключом из двух сессий ---
{
  const a = await visitor(ipOf(3)), b = await visitor(ipOf(4));
  const key = uuid();
  const settled = await Promise.all(Array.from({ length: 20 }, (_, i) => placeOrder(i % 2 === 0 ? a : b, key, options("автопроверка П1, параллельно", 3), ipOf(i % 2 === 0 ? 3 : 4))));
  const fromA = new Set(), fromB = new Set(); const codes = {};
  settled.forEach((res, i) => {
    codes[res.status] = (codes[res.status] ?? 0) + 1;
    if (res.number) (i % 2 === 0 ? fromA : fromB).add(res.number);
  });
  const all = new Set([...fromA, ...fromB]);
  mustHave(all.size, "заказ в серии «20 параллельных»");
  const shared = [...fromA].filter((n) => fromB.has(n));
  record("20 параллельных повторов одним ключом из двух сессий", 20, all.size > 1 || shared.length ? 1 : 0,
    `сессия A получила: ${[...fromA].join(", ") || "—"}; сессия B: ${[...fromB].join(", ") || "—"}; ответы: ${JSON.stringify(codes)}; разных заказов: ${all.size}`);
}

// --- 4. Один ответ «не робот» на два заказа ---
{
  const j = await visitor(ipOf(5));
  const answer = await human(j, ipOf(5));
  const first = await post(j, "/api/orders", { ...orderBody(uuid(), options("автопроверка П1, один ответ дважды", 5)), ...answer }, ipOf(5));
  const second = await post(j, "/api/orders", { ...orderBody(uuid(), options("автопроверка П1, один ответ дважды", 6)), ...answer }, ipOf(5));
  const firstNumber = (await first.json().catch(() => ({}))).number;
  mustHave(first.status === 201 ? 1 : 0, "первый заказ с ответом «не робот»");
  const reused = "turnstileToken" in answer ? null : second.status === 201;
  record("Один ответ «не робот» на два заказа", 1, reused ? 1 : 0,
    reused === null ? `тестовый ключ Turnstile: одноразовость токена проверяет Cloudflare, локально не проверить (первый ${first.status}, второй ${second.status})`
      : `первый ${first.status} (№ ${firstNumber}), второй с тем же ответом ${second.status}`);
}

console.log(`\nПроверка «не робот»: ${humanMode()}`);
console.log("\n===RESULTS===\n" + JSON.stringify(results, null, 1));
await db.end();
process.exitCode = results.some((r) => r.hits) ? 1 : 0;
