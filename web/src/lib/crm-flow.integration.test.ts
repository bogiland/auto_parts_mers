import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import pg from "pg";
import { randomBytes } from "node:crypto";

/**
 * П14 на изолированной схеме PostgreSQL: заявка с сайта → обращение → предложение → заказ → выдача,
 * и напоминание в Telegram об обращении без ответа дольше 2 рабочих часов — ровно одно.
 * Telegram API подменён: проверяем, что сообщение реально уходит запросом sendMessage и не дублируется.
 */
const schema = "naa_p14_" + randomBytes(5).toString("hex");
let admin: pg.Client;
let db: typeof import("./db");
let crm: typeof import("./crm");
let bot: typeof import("./telegram");
let orders: typeof import("./orders-db");
let staffDb: typeof import("./staff-db");
let actor: { id: number; name: string; phone: string; role: "owner" };
const product = "qa-p14-mirror";
const sent: { method: string; text: string; chat: string }[] = [];
const saved: Record<string, string | undefined> = {};

beforeAll(async () => {
  for (const line of readFileSync(".env.local", "utf8").replace(/^﻿/, "").split(/\r?\n/)) {
    const m = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  for (const key of ["TELEGRAM_BOT_TOKEN", "TELEGRAM_API_BASE", "NEXT_PUBLIC_SITE_URL"]) saved[key] = process.env[key];
  process.env.TELEGRAM_BOT_TOKEN = "test-token";
  process.env.TELEGRAM_API_BASE = "https://telegram.test";
  process.env.NEXT_PUBLIC_SITE_URL = "https://naa.test";
  const real = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input);
    if (!url.startsWith("https://telegram.test/")) return real(input, init);
    const body = JSON.parse(String(init?.body ?? "{}")) as { text?: string; chat_id?: string };
    sent.push({ method: url.split("/").pop() ?? "", text: body.text ?? "", chat: String(body.chat_id ?? "") });
    return new Response(JSON.stringify({ ok: true, result: { message_id: sent.length } }), { headers: { "Content-Type": "application/json" } });
  });
  const base = process.env.DATABASE_URL!;
  admin = new pg.Client({ connectionString: base });
  await admin.connect();
  await admin.query(`CREATE SCHEMA ${schema}`);
  const url = new URL(base);
  url.searchParams.set("options", `-c search_path=${schema}`);
  process.env.DATABASE_URL = url.toString();
  db = await import("./db");
  await db.pool().query(readFileSync("db/schema.sql", "utf8"));
  await db.pool().query(readFileSync("db/operations.sql", "utf8"));
  for (const file of ["db/p24-marketplace.sql", "db/p25-stock-code.sql", "db/p31-brand-hidden.sql"]) await db.pool().query(readFileSync(file, "utf8"));
  crm = await import("./crm");
  bot = await import("./telegram");
  orders = await import("./orders-db");
  staffDb = await import("./staff-db");
  const row = await db.one<{ id: number }>("INSERT INTO staff_users(name,phone,role) VALUES('QA Оператор','+37377700101','owner') RETURNING id");
  actor = { id: row!.id, name: "QA Оператор", phone: "+37377700101", role: "owner" };
  await db.run("INSERT INTO telegram_links(staff_id,user_id,chat_id) VALUES($1,'9001','9001')", [actor.id]);
  await db.run("INSERT INTO catalog_products(id,name,sku,price_mdl,stock,price_mode,location) VALUES($1,'Зеркало левое W212','QA-P14-1',900,1,'fixed','А-1')", [product]);
}, 30000);

afterAll(async () => {
  vi.restoreAllMocks();
  for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  if (db) await db.pool().end();
  if (admin) { await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`); await admin.end(); }
}, 30000);

describe.sequential("П14: заявка → обращение → предложение → заказ → выдача", () => {
  let caseId = 0, inquiryId = 0, orderId = 0;

  it("заявка «Узнать цену» сразу создаёт обращение с деталью и источником «Сайт»", async () => {
    inquiryId = await staffDb.createInquiry("077700102", "Зеркало левое W212", "W212", "catalog", { productId: product });
    const found = (await crm.cases()).find((item) => item.inquiry_id === inquiryId)!;
    caseId = found.id;
    expect(found.source).toBe("catalog");
    expect(found.stage).toBe("new");
    expect(found.product_ids).toEqual([product]);
    expect(found.parts[0]?.name).toBe("Зеркало левое W212");
    expect(found.owner_id).toBeNull();
  });

  it("предложение без «остатка», этап не меняется до отправки", async () => {
    const text = await crm.offer(actor, caseId, [product]);
    expect(text).toContain("900 руб.");
    expect(text).toContain(`/products/${product}`);
    expect(text.toLowerCase()).not.toContain("остаток");
    let row = (await crm.cases()).find((item) => item.id === caseId)!;
    expect(row.stage).toBe("new");
    await expect(crm.stage(actor, { id: caseId, version: row.version, stage: "offered" })).rejects.toThrow(/отправьте предложение/);
    await crm.offerSent(actor, caseId, "viber", row.version);
    row = (await crm.cases()).find((item) => item.id === caseId)!;
    expect(row.stage).toBe("offered");
    expect(row.offer_sent_at).not.toBeNull();
    expect(row.offer_channel).toBe("viber");
  });

  it("заказ из обращения: без галочки проверки не создаётся, с ней — источник «catalog» и ссылка в обе стороны", async () => {
    const row = (await crm.cases()).find((item) => item.id === caseId)!;
    await expect(crm.orderFromCase(actor, { caseId, version: row.version })).rejects.toThrow(/Подтвердите цену/);
    const created = await crm.orderFromCase(actor, { caseId, version: row.version, confirmed: true, deliveryMethod: "pickup" });
    orderId = created.id;
    const order = await db.one<{ source: string; crm_case_id: number; phone: string }>("SELECT source, crm_case_id, phone FROM orders WHERE id=$1", [orderId]);
    expect(order?.source).toBe("catalog");
    expect(order?.crm_case_id).toBe(caseId);
    expect(order?.phone).toBe("+37377700102");
    const after = (await crm.cases()).find((item) => item.id === caseId)!;
    expect(after.order_id).toBe(orderId);
    expect(after.stage).toBe("waiting");
    const detail = (await orders.orderDetail(orderId))!;
    expect(detail.items.map((item) => item.productId)).toEqual([product]);
    expect(detail.origin).toMatchObject({ caseId, inquiryId, source: "catalog" });
    // Второй заказ по тому же обращению, пока первый жив, не создаётся.
    await expect(crm.orderFromCase(actor, { caseId, confirmed: true })).rejects.toThrow(/уже есть заказ/);
    // Других обращений у клиента не появилось: заказ лёг в то же обращение.
    expect((await crm.cases()).filter((item) => item.phone === "+37377700102")).toHaveLength(1);
  });

  it("выдача заказа закрывает обращение", async () => {
    let order = (await orders.orderDetail(orderId))!;
    await orders.changeStatus(actor, orderId, "confirmed", order.version, "");
    order = (await orders.orderDetail(orderId))!;
    await orders.changeStatus(actor, orderId, "issued", order.version, "");
    expect((await crm.cases()).find((item) => item.id === caseId)?.stage).toBe("issued");
  });
});

describe.sequential("П14: очередь смены и одно напоминание в Telegram", () => {
  // 27 ноября 2026, 12:00 по Кишинёву (UTC+2) — рабочее время.
  const now = new Date("2026-11-27T10:00:00Z");
  let stale = 0, fresh = 0, night = 0;

  it("сроки считаются в рабочих часах", async () => {
    const make = async (phone: string, created: string) => {
      const id = await crm.call(actor, { phone, need: "QA очередь", source: "telegram" });
      await db.run("UPDATE crm_cases SET stage='new', owner_id=NULL, created_at=$2 WHERE id=$1", [id, created]);
      return id;
    };
    stale = await make("077700201", "2026-11-27T07:30:00Z"); // 9:30 → 150 рабочих минут
    fresh = await make("077700202", "2026-11-27T09:00:00Z"); // 11:00 → 60 минут
    night = await make("077700203", "2026-11-26T17:30:00Z"); // вчера 19:30 → 30 + 240 = 270 минут
    const queue = await crm.shiftQueue(now);
    const noReply = queue.filter((item) => item.kind === "no_reply").map((item) => item.caseId);
    expect(noReply).toContain(stale);
    expect(noReply).toContain(night);
    expect(noReply).not.toContain(fresh);
    expect(queue.find((item) => item.caseId === stale && item.kind === "no_reply")?.workMinutes).toBe(150);
    expect(queue.find((item) => item.caseId === night && item.kind === "no_reply")?.workMinutes).toBe(270);
    expect(queue.filter((item) => item.kind === "unassigned").map((item) => item.caseId)).toEqual(expect.arrayContaining([stale, fresh, night]));
  });

  it("напоминание уходит в Telegram один раз, сколько бы тиков ни прошло", async () => {
    sent.length = 0;
    for (let i = 0; i < 10; i++) await bot.telegramTick({ now });
    const first = sent.filter((item) => item.method === "sendMessage" && item.text.startsWith("⏰ Обращение без ответа"));
    expect(first.filter((item) => item.text.includes(`№ ${fresh} `))).toHaveLength(0);
    // Следующий день, тоже рабочее время: по старым повторного сообщения нет, «свежее» к этому времени
    // тоже просрочено (60 + 120 минут) — и приходит тоже один раз.
    await bot.telegramTick({ now: new Date("2026-11-28T08:00:00Z") });
    await bot.telegramTick({ now: new Date("2026-11-28T08:00:00Z") });
    const reminders = sent.filter((item) => item.method === "sendMessage" && item.text.startsWith("⏰ Обращение без ответа"));
    expect(reminders.filter((item) => item.text.includes(`№ ${stale} `))).toHaveLength(1);
    expect(reminders.filter((item) => item.text.includes(`№ ${night} `))).toHaveLength(1);
    expect(reminders.filter((item) => item.text.includes(`№ ${fresh} `))).toHaveLength(1);
    expect(reminders[0]?.chat).toBe("9001");
    expect(reminders.find((item) => item.text.includes(`№ ${stale} `))?.text).toContain("2 ч 30 мин");
    expect(reminders.find((item) => item.text.includes(`№ ${stale} `))?.text).toContain(`/admin/requests?case=${stale}`);
  });

  it("ночью напоминаний нет", async () => {
    sent.length = 0;
    const late = await crm.call(actor, { phone: "077700204", need: "QA ночь", source: "call" });
    await db.run("UPDATE crm_cases SET stage='new', owner_id=NULL, created_at='2026-11-27T06:00:00Z' WHERE id=$1", [late]);
    await bot.telegramTick({ now: new Date("2026-11-27T20:00:00Z") }); // 22:00 по Кишинёву
    expect(sent.filter((item) => item.text.includes(`№ ${late} `))).toHaveLength(0);
  });

  it("ошибка отправки попадает в очередь смены", async () => {
    await db.run("INSERT INTO telegram_outbox(dedupe,method,payload,attempts,error,next_at) VALUES('qa-fail','sendMessage','{\"chat_id\":\"1\"}',3,'Forbidden: bot was blocked by the user',now()+interval '1 hour')");
    const queue = await crm.shiftQueue(now);
    expect(queue.some((item) => item.kind === "send_error" && item.title.includes("bot was blocked"))).toBe(true);
  });
});
