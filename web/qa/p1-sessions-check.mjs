// П1.2 — смена пароля покупателя отзывает и сессию связанного сотрудника.
//   node qa/p1-sessions-check.mjs [кругов] [http://localhost:3000]
// П31: кабинет заводится тут же (регистрация с ответом «не робот»), доступ сотрудника выдаёт владелец QA.
// Раньше нужен был текущий пароль кабинета П1 (P1_PASS), которого ни у кого не было, и проверка не запускалась.
// Один вход покупателя и один вход сотрудника за круг: иначе упираемся в защиту от перебора паролей.
import { OWNER, SECRET, database, human, humanMode, jar, mask, mustHave, post, staffLogin, call } from "./lib/qa-kit.mjs";

const rounds = Number(process.argv.slice(2).find((arg) => /^\d+$/.test(arg)) ?? 3);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const run = Date.now().toString(36);
const phone = `+3736091${String(Date.now()).slice(-4)}`;
const email = `p31-sessions-${run}@example.invalid`;
let current = `P31-start-${run}-${Math.random().toString(36).slice(2, 8)}`;
const { db, q } = await database();

// 1. Кабинет покупателя.
const shop0 = jar();
const registered = await post(shop0, "/api/account", { action: "register", name: "Проверка П31 сессии", surname: "", email, phone, password: current, agreed: true, ...(await human(shop0)) });
const reg = await registered.json().catch(() => ({}));
mustHave(registered.status === 200 ? 1 : 0, `кабинет покупателя (ответ ${registered.status} ${reg.message ?? ""})`);
const [{ id: customerId }] = await q("SELECT id FROM customers WHERE email=$1", [email]);
await q("UPDATE customers SET demo_tag='p31-qa' WHERE id=$1", [customerId]).catch(() => {});

// 2. Владелец выдаёт ему доступ оператора (действие подтверждается паролем владельца).
const owner = await staffLogin(OWNER);
await post(owner, "/api/staff/confirm", { scope: "grant-staff", password: SECRET });
const granted = await post(owner, "/api/staff/action", { action: "grant-staff", customerId, role: "operator" });
mustHave(granted.status === 200 ? 1 : 0, `доступ сотрудника (ответ ${granted.status})`);
await q("UPDATE staff_users SET demo_tag='p31-qa' WHERE customer_id=$1", [customerId]).catch(() => {});

let reproduced = 0;
const lines = [];
for (let round = 1; round <= rounds; round++) {
  if (round > 1) await sleep(13_000); // пауза под штатный предел попыток входа
  const next = `P31-r${round}-${Math.random().toString(36).slice(2, 10)}`;
  const shop = jar();
  const shopLogin = await post(shop, "/api/account", { action: "login", login: email, password: current }, `198.51.100.${200 + round}`);
  if (shopLogin.status !== 200) { lines.push(`круг ${round}: кабинет не пустил (${shopLogin.status}) — круг не засчитан`); reproduced++; continue; }
  const staff = await staffLogin(phone, current).catch((error) => { lines.push(`круг ${round}: ${error.message} — круг не засчитан`); return null; });
  if (!staff) { reproduced++; continue; }
  const before = await call(staff, "/api/staff/me");
  const changed = await post(shop, "/api/account", { action: "password", current, password: next });
  const after = await call(staff, "/api/staff/me");
  const ok = before.status === 200 && changed.status === 200 && after.status === 401;
  if (!ok) reproduced++;
  lines.push(`круг ${round}: сессия сотрудника до смены ${before.status}, смена пароля ${changed.status}, после смены ${after.status} — ${ok ? "отозвана" : "ПРОБЛЕМА"}`);
  if (changed.status === 200) current = next;
}
// Доступ проверочного сотрудника снимается: он нужен только на время прогона.
const [{ id: staffId }] = await q("SELECT id FROM staff_users WHERE customer_id=$1", [customerId]);
await q("UPDATE staff_users SET active=0 WHERE id=$1", [staffId]);

console.log(`\n### Смена пароля покупателя отзывает сессию сотрудника (${mask(phone)}, кабинет № ${customerId})`);
console.log(`  прогонов: ${rounds} · проблема воспроизвелась: ${reproduced}`);
for (const line of lines) console.log("  " + line);
console.log(`Проверка «не робот»: ${humanMode()}. Доступ сотрудника id ${staffId} после прогона отключён.`);
await db.end();
process.exitCode = reproduced ? 1 : 0;
