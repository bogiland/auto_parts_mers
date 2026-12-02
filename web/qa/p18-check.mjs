// П18. Защита форм на развёрнутом стенде (через HTTPS-прокси).
//   NODE_TLS_REJECT_UNAUTHORIZED=0 BASE=https://localhost node qa/p18-check.mjs
// Стенд — отдельная база из deploy/compose.yaml, рабочую базу скрипт не трогает.
// Пределы минутные: между прогонами ждать минуту (скрипт ждёт сам при ROUNDS>1).
const base = process.env.BASE ?? "https://localhost";
const rounds = Number(process.env.ROUNDS ?? 1);
const origin = { Origin: base, "Content-Type": "application/json" };
let failures = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) failures += 1; };
const phone = () => `+37368${String(Math.floor(100000 + Math.random() * 899999))}`;
const mask = (value) => value.replace(/\d(?=\d{2})/g, "*");

async function human() {
  const config = await (await fetch(`${base}/api/human-check`)).json();
  if (config.mode !== "development") throw new Error(`ожидался пример на сложение, пришло ${config.mode}`);
  const [a, b] = config.question.split(" + ").map(Number);
  return { humanToken: config.token, humanAnswer: String(a + b) };
}
const inquiry = (body, headers = {}) => fetch(`${base}/api/inquiries`, { method: "POST", headers: { ...origin, ...headers }, body: JSON.stringify({ part: "Фара левая", source: "expert", ...body }) });

async function round(n) {
  console.log(`\nПрогон ${n}`);
  // 1. Без проверки, с неверным ответом, с верным, повтор того же токена.
  let r = await inquiry({ phone: phone() });
  check("заявка без капчи отклонена", r.status === 400 && (await r.json()).field === "human", `код ${r.status}`);
  const wrong = await human();
  r = await inquiry({ phone: phone(), ...wrong, humanAnswer: "999" });
  check("неверный ответ отклонён", r.status === 400, `код ${r.status}`);
  const good = await human();
  r = await inquiry({ phone: phone(), ...good });
  check("верный ответ принят", r.status === 201, `код ${r.status}`);
  r = await inquiry({ phone: phone(), ...good });
  check("тот же токен второй раз отклонён", r.status === 400, `код ${r.status}`);

  // 2. Заказ и отклик без капчи.
  r = await fetch(`${base}/api/orders`, { method: "POST", headers: origin, body: JSON.stringify({ key: crypto.randomUUID(), name: "Проверка", phone: phone(), contactMethod: "call", address: "", comment: "", items: [] }) });
  check("заказ без капчи отклонён", r.status === 400 && (await r.json()).field === "human", `код ${r.status}`);
  r = await fetch(`${base}/api/vacancies/apply`, { method: "POST", headers: origin, body: JSON.stringify({ name: "Проверка", phone: phone() }) });
  check("отклик без капчи отклонён", r.status === 400, `код ${r.status}`);

  // 3. Предел на номер: 8 заявок на один номер подряд, каждая с решённой капчей.
  const same = phone();
  const codes = [];
  for (let i = 0; i < 8; i += 1) codes.push((await inquiry({ phone: same, ...(await human()) })).status);
  const accepted = codes.filter((c) => c === 201).length;
  check("на один номер не больше 5 в минуту", accepted <= 5 && codes.includes(429), `приняты ${accepted} из 8 на ${mask(same)}`);

  // 4. Предел на адрес, причём каждый запрос подставляет свой X-Forwarded-For.
  // Прокси перезаписывает заголовок, поэтому подмена адреса лимит не обходит.
  const parallel = await Promise.all(Array.from({ length: 25 }, async (_, i) => {
    const answer = await human();
    return (await inquiry({ phone: phone(), ...answer }, { "X-Forwarded-For": `10.0.${n}.${i}`, "X-Real-IP": `10.1.${n}.${i}` })).status;
  }));
  const ok = parallel.filter((c) => c === 201).length;
  check("на адрес не больше 20 в минуту, подмена X-Forwarded-For не помогает", ok <= 20 - 12 && parallel.includes(429), `приняты ${ok} из 25 одновременных (до них в этой минуте уже 12 обращений с адреса, предел 20)`);

  // 5. Заголовки на HTTPS.
  r = await fetch(`${base}/`);
  const h = r.headers;
  check("HSTS", /max-age=31536000/.test(h.get("strict-transport-security") ?? ""));
  for (const name of ["content-security-policy", "x-frame-options", "x-content-type-options", "referrer-policy", "permissions-policy"]) check(`заголовок ${name}`, Boolean(h.get(name)));
  check("нет Server/X-Powered-By", !h.get("server") && !h.get("x-powered-by"));
}

for (let n = 1; n <= rounds; n += 1) {
  await round(n);
  if (n < rounds) await new Promise((resolve) => setTimeout(resolve, 62_000));
}
console.log(failures ? `\nПровалов: ${failures}` : `\nВсе проверки прошли (${rounds} прогон.)`);
process.exit(failures ? 1 : 0);
