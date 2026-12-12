// П12–П13 на настоящем PostgreSQL, в отдельной временной схеме: рабочие таблицы не трогаются.
// Проверяет пункты «Готово» из П12 и защиту статусов из П13.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import pg from "pg";

const schema = "naa_test_" + randomBytes(5).toString("hex");
let admin: pg.Client;
let db: typeof import("./db");
let orders: typeof import("./orders-db");
let money: typeof import("./money-db");
type Actor = { id: number; name: string; phone: string; role: "owner" | "operator" };
let owner: Actor, operator: Actor;
const setRates = (usd: number) => db.run("INSERT INTO settings(id,value) VALUES(1,$1) ON CONFLICT (id) DO UPDATE SET value=EXCLUDED.value", [JSON.stringify({ rates: { usd, eur: 18.71, mdl: 0.8414, updatedAt: new Date().toISOString() } })]);

beforeAll(async () => {
  for (const line of readFileSync(".env.local", "utf8").replace(/^﻿/, "").split(/\r?\n/)) { const m = /^([A-Z_]+)=(.*)$/.exec(line.trim()); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); }
  const base = process.env.DATABASE_URL!;
  admin = new pg.Client({ connectionString: base }); await admin.connect(); await admin.query(`CREATE SCHEMA ${schema}`);
  const url = new URL(base); url.searchParams.set("options", `-c search_path=${schema}`); process.env.DATABASE_URL = url.toString();
  db = await import("./db");
  await db.pool().query(readFileSync("db/schema.sql", "utf8")); await db.pool().query(readFileSync("db/operations.sql", "utf8")); for (const file of ["db/p24-marketplace.sql", "db/p25-stock-code.sql", "db/p31-brand-hidden.sql"]) await db.pool().query(readFileSync(file, "utf8"));
  orders = await import("./orders-db"); money = await import("./money-db");
  const a = await db.one<{ id: number }>("INSERT INTO staff_users(name,phone,role) VALUES('QA Владелец','+37377700101','owner') RETURNING id");
  const b = await db.one<{ id: number }>("INSERT INTO staff_users(name,phone,role) VALUES('QA Оператор','+37377700102','operator') RETURNING id");
  owner = { id: a!.id, name: "QA Владелец", phone: "+37377700101", role: "owner" };
  operator = { id: b!.id, name: "QA Оператор", phone: "+37377700102", role: "operator" };
  await setRates(16.5);
}, 30000);
afterAll(async () => { if (db) await db.pool().end(); if (admin) { await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`); await admin.end(); } }, 30000);

const stockOf = async (id: string) => Number((await db.one<{ stock: number }>("SELECT stock FROM catalog_products WHERE id=$1", [id]))!.stock);
const journalStock = async (id: string) => Number((await db.one<{ s: string }>("SELECT COALESCE(SUM(delta),0) s FROM stock_moves WHERE product_id=$1", [id]))!.s);
const ledger = async (id: string) => Number((await db.one<{ s: string }>("SELECT COALESCE(SUM(amount_rub),0) s FROM money_entries WHERE product_id=$1", [id]))!.s);

describe.sequential("П12: деньги", () => {
  it("«продал офлайн → отменил → продал» 10 кругов: остаток и выручка сходятся с журналом", async () => {
    await db.run("INSERT INTO catalog_products(id,name,sku,price_mdl,stock,price_mode) VALUES('qa-p12-lamp','Фара П12','QA-P12-1',4390,20,'fixed')");
    let mismatches = 0;
    for (let round = 1; round <= 10; round++) {
      const first = await orders.sellOffline(owner, "qa-p12-lamp", "4390");
      await orders.undoStockMove(owner, first.moveId);
      await orders.sellOffline(owner, "qa-p12-lamp", "4390");
      const stock = await stockOf("qa-p12-lamp");
      if (stock !== 20 - round || stock !== 20 + (await journalStock("qa-p12-lamp")) || (await ledger("qa-p12-lamp")) !== 4390 * round) mismatches++;
    }
    console.log(`10 кругов продажа→отмена→продажа: расхождений ${mismatches}`);
    expect(mismatches).toBe(0);
    expect(await stockOf("qa-p12-lamp")).toBe(10);
    expect(await ledger("qa-p12-lamp")).toBe(43_900);
    // Отмена — обратной записью: 20 продаж и 10 отмен остаются в журнале, ничего не удалено.
    const kinds = await db.many<{ kind: string; n: string }>("SELECT kind, COUNT(*) n FROM money_entries WHERE product_id='qa-p12-lamp' GROUP BY kind");
    expect(Object.fromEntries(kinds.map((row) => [row.kind, Number(row.n)]))).toEqual({ offline_sale: 20, offline_undo: 10 });
  });

  it("отмена после 5 минут не проходит, повторная отмена не задваивает", async () => {
    const sale = await orders.sellOffline(owner, "qa-p12-lamp", 4000);
    await orders.undoStockMove(owner, sale.moveId);
    await expect(orders.undoStockMove(owner, sale.moveId)).rejects.toThrow(/уже отменена/);
    const late = await orders.sellOffline(owner, "qa-p12-lamp", 4000);
    // Плашка «Отменить» живёт ровно 5 минут: сервер отдаёт срок, интерфейс считает от него.
    const window = Date.parse(String(late.undoUntil)) - Date.now();
    expect(window).toBeGreaterThan(299_000); expect(window).toBeLessThanOrEqual(300_000);
    await db.run("UPDATE stock_moves SET undo_until=$1 WHERE id=$2", [new Date(Date.now() - 1000).toISOString(), late.moveId]);
    await expect(orders.undoStockMove(owner, late.moveId)).rejects.toThrow(/пяти минут/);
  });

  it("продажа без цены сайта требует цену; остаток 0 — не продаёт и денег не пишет", async () => {
    await db.run("INSERT INTO catalog_products(id,name,sku,price_mdl,stock,price_mode) VALUES('qa-p12-noprice','Без цены','QA-P12-2',NULL,1,'on_request')");
    await expect(orders.sellOffline(owner, "qa-p12-noprice")).rejects.toThrow(/цену/);
    expect(await ledger("qa-p12-noprice")).toBe(0);
    await orders.sellOffline(owner, "qa-p12-noprice", 700);
    await expect(orders.sellOffline(owner, "qa-p12-noprice", 700)).rejects.toThrow(/ноль/);
    expect(await ledger("qa-p12-noprice")).toBe(700);
  });

  it("донор за 2000 $ + расход 500 на разборку + две проданные детали; смена курса прошлое не меняет", async () => {
    await db.run("INSERT INTO donors(id,make,model,year,created_at) VALUES('qa-donor-p12','Mercedes-Benz','E-Class',2012,now()::text)");
    await db.run("INSERT INTO catalog_products(id,name,sku,price_mdl,stock,price_mode,donor_id) VALUES ('qa-d1','Фара донора','QA-D1',3000,1,'fixed','qa-donor-p12'),('qa-d2','Дверь донора','QA-D2',2500,1,'fixed','qa-donor-p12'),('qa-d3','Капот донора','QA-D3',1800,1,'fixed','qa-donor-p12'),('qa-d4','Зеркало донора','QA-D4',900,2,'fixed','qa-donor-p12')");
    const purchase = await money.saveExpense(owner, { category: "donor_purchase", amount: "2000", currency: "USD", rate: "", spentOn: "2026-11-20", donorId: "qa-donor-p12", note: "Покупка" });
    await money.saveExpense(owner, { category: "dismantling", amount: "500", currency: "RUB", spentOn: "2026-11-21", donorId: "qa-donor-p12" });
    // Деталь 1 — офлайн, деталь 2 — заказом с выдачей.
    await orders.sellOffline(owner, "qa-d1", 3000);
    const order = await orders.createCallOrder(owner, { phone: "77700201", deliveryMethod: "pickup", confirmNow: true, items: [{ id: "qa-d2", quantity: 1 }] });
    await orders.issueWithReceipt(owner, order.id, undefined, "http://localhost", "confirmed");
    const finance = (await money.donorFinance(["qa-donor-p12"]))["qa-donor-p12"];
    console.log(`донор: вложено ${finance.invested}, продано ${finance.sold}, осталось ${finance.partsLeft} деталей`);
    expect(finance).toMatchObject({ invested: 2000 * 16.5 + 500, sold: 3000 + 2500, partsLeft: 2, partsSold: 2 });
    const history = await money.expenseHistory(purchase);
    expect(history[0]).toMatchObject({ amount: 2000, currency: "USD", rate: 16.5, amountRub: 33_000 });
    // Курс поменяли — прошлый расход не изменился, новый считается по новому курсу.
    await setRates(17.2);
    const [stored] = await money.listExpenses({ donorId: "qa-donor-p12" }).then((rows) => rows.filter((row) => row.id === purchase));
    expect(stored).toMatchObject({ amountRub: 33_000, amount: 2000, currency: "USD", rate: 16.5 });
    const fresh = await money.saveExpense(owner, { category: "donor_delivery", amount: "100", currency: "USD", spentOn: "2026-11-22", donorId: "qa-donor-p12" });
    expect((await money.expenseHistory(fresh))[0]).toMatchObject({ rate: 17.2, amountRub: 1720 });
  });

  it("правка расхода оставляет историю, отмена расхода — не удаление", async () => {
    const id = await money.saveExpense(owner, { category: "rent", amount: "3000", currency: "RUB", spentOn: "2026-11-01" });
    const [row] = (await money.listExpenses()).filter((item) => item.id === id);
    await money.saveExpense(owner, { id, version: row.version, category: "rent", amount: "3500", currency: "RUB", spentOn: "2026-11-01" });
    await expect(money.saveExpense(owner, { id, version: row.version, category: "rent", amount: "1", currency: "RUB", spentOn: "2026-11-01" })).rejects.toThrow(/другой человек/);
    await money.voidExpense(owner, id, row.version + 1);
    const history = await money.expenseHistory(id);
    expect(history.map((item) => [item.action, item.amountRub])).toEqual([["created", 3000], ["edited", 3500], ["voided", 3500]]);
    expect(await db.one("SELECT 1 FROM expenses WHERE id=$1", [id])).not.toBeNull();
  });

  it("оператор расходы не заводит и не отменяет", async () => {
    await expect(money.saveExpense(operator, { category: "rent", amount: "1", currency: "RUB", spentOn: "2026-11-01" })).rejects.toThrow(/владельцу/);
    await expect(money.voidExpense(operator, 1, undefined)).rejects.toThrow(/владельцу/);
  });

  it("поступление при выдаче, возврат — отдельной строкой «−», повторная выдача не задваивает", async () => {
    await db.run("INSERT INTO catalog_products(id,name,sku,price_mdl,stock,price_mode) VALUES('qa-p12-door','Дверь П12','QA-P12-3',1200,3,'fixed')");
    const order = await orders.createCallOrder(owner, { phone: "77700202", deliveryMethod: "delivery", address: "Тирасполь, ул. Проверочная 2", confirmNow: true, items: [{ id: "qa-p12-door", quantity: 2 }] });
    let detail = (await orders.orderDetail(order.id))!;
    await orders.setDeliveryPlan(owner, order.id, { way: "minibus", cost: 50, date: "2026-11-29", time: "10:30" }, detail.version);
    detail = (await orders.orderDetail(order.id))!;
    expect(detail).toMatchObject({ deliveryWay: "minibus", deliveryAt: "2026-11-29 10:30", deliveryCostAgreed: true, deliveryCostMdl: 50 });
    await orders.changeStatus(owner, order.id, "shipped", detail.version, "", "confirmed");
    const receipt = await orders.issueWithReceipt(owner, order.id, undefined, "http://localhost", "shipped");
    await money.recordOrderIssued(owner, order.id); // повтор — уникальные индексы не дадут второй строки
    const sum = async () => Number((await db.one<{ s: string }>("SELECT COALESCE(SUM(amount_rub),0) s FROM money_entries WHERE order_id=$1", [order.id]))!.s);
    expect(await sum()).toBe(2 * 1200 + 50);
    detail = (await orders.orderDetail(order.id))!;
    expect(orders.messageTemplates(detail, await (await import("./checkout-db")).getSettings(), "http://localhost").ru).toContain(`/receipt/${receipt.token}`);
    await orders.changeStatus(owner, order.id, "returned", detail.version, "Не подошла по разъёму", "issued");
    expect(await sum()).toBe(0);
    const rows = await db.many<{ kind: string; amount_rub: number }>("SELECT kind, amount_rub FROM money_entries WHERE order_id=$1 ORDER BY id", [order.id]);
    expect(rows.filter((row) => row.kind === "refund").map((row) => row.amount_rub).sort()).toEqual([-2400, -50].sort());
    expect(rows.filter((row) => row.kind !== "refund").length).toBe(2);
  });

  it("П13: повторное нажатие кнопки статуса не ставит соседний статус (10 двойных кликов)", async () => {
    await db.run("INSERT INTO catalog_products(id,name,sku,price_mdl,stock,price_mode) VALUES('qa-p13-mirror','Зеркало П13','QA-P13-1',800,30,'fixed')");
    let jumped = 0;
    for (let round = 0; round < 10; round++) {
      const order = await orders.createCallOrder(owner, { phone: "77700203", deliveryMethod: "pickup", items: [{ id: "qa-p13-mirror", quantity: 1 }] });
      const steps = [["confirmed", "received"], ["ready", "confirmed"], ["issued", "ready"]] as const;
      for (const [status, from] of steps) {
        const version = (await orders.orderDetail(order.id))!.version;
        // Два одинаковых запроса одновременно, как при двойном клике: проходит ровно один.
        const results = await Promise.allSettled([orders.changeStatus(owner, order.id, status, version, "", from), orders.changeStatus(owner, order.id, status, version, "", from)]);
        if (results.filter((result) => result.status === "fulfilled").length !== 1) jumped++;
        if ((await orders.orderDetail(order.id))!.status !== status) jumped++;
      }
    }
    console.log(`двойной клик по статусу: 10 заказов × 3 кнопки, соседний статус поставился ${jumped} раз`);
    expect(jumped).toBe(0);
  });
});
