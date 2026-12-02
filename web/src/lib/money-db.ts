import "server-only";

import { many, one, run, transaction } from "@/lib/db";
import { getSettings } from "@/lib/checkout-db";
import { audit, type Staff } from "@/lib/staff-db";

/**
 * П12. Деньги: поступления (выдача заказа, офлайн-продажа), возвраты и расходы.
 * Все суммы — в рублях ПМР (целые). У расхода дополнительно хранится исходная сумма,
 * валюта и курс на дату ввода: смена курса в настройках прошлые расходы не трогает.
 * Видит и правит деньги только владелец — проверка роли здесь, а не только в интерфейсе.
 */

export const currencies = [
  { id: "RUB", label: "руб. ПМР", short: "руб." },
  { id: "USD", label: "доллары, $", short: "$" },
  { id: "EUR", label: "евро, €", short: "€" },
  { id: "MDL", label: "леи, MDL", short: "MDL" },
] as const;
export type Currency = (typeof currencies)[number]["id"];

export const expenseCategories = [
  { id: "donor_purchase", label: "Покупка донора" },
  { id: "donor_delivery", label: "Доставка донора" },
  { id: "dismantling", label: "Разборка" },
  { id: "supplies", label: "Закупка расходников" },
  { id: "rent", label: "Аренда" },
  { id: "ads", label: "Реклама" },
  { id: "other", label: "Прочее" },
] as const;
export type ExpenseCategory = (typeof expenseCategories)[number]["id"];
export const categoryLabel = (id: string) => expenseCategories.find((item) => item.id === id)?.label ?? id;

export const entryLabels: Record<string, string> = {
  order_sale: "Выдача заказа",
  order_delivery: "Доставка по заказу",
  offline_sale: "Продажа офлайн",
  offline_undo: "Отмена офлайн-продажи",
  refund: "Возврат покупателю",
};

export type Rates = { RUB: number; USD: number | null; EUR: number | null; MDL: number | null; updatedAt: string };

/** Курсы из настроек: сколько рублей ПМР за единицу валюты. */
export async function currentRates(): Promise<Rates> {
  const rates = ((await getSettings()) as { rates?: { usd?: number; eur?: number; mdl?: number; updatedAt?: string } }).rates ?? {};
  const value = (rate: unknown) => (typeof rate === "number" && rate > 0 ? rate : null);
  return { RUB: 1, USD: value(rates.usd), EUR: value(rates.eur), MDL: value(rates.mdl), updatedAt: rates.updatedAt ?? "" };
}

/**
 * Правило цены детали, введённой в валюте: курс для цен (выгодный владельцу — по нему он купит валюту
 * обратно; не задан — общий курс) и округление вверх до шага (10 руб.).
 */
export type PriceRules = { USD: number | null; EUR: number | null; MDL: number | null; roundTo: number };
export async function priceRules(): Promise<PriceRules> {
  const settings = (await getSettings()) as { priceRules?: { usd?: number; eur?: number; mdl?: number; roundTo?: number } };
  const rules = settings.priceRules ?? {};
  const base = await currentRates();
  const pick = (own: unknown, fallback: number | null) => (typeof own === "number" && own > 0 ? own : fallback);
  return { USD: pick(rules.usd, base.USD), EUR: pick(rules.eur, base.EUR), MDL: pick(rules.mdl, base.MDL), roundTo: [1, 5, 10, 50, 100].includes(Number(rules.roundTo)) ? Number(rules.roundTo) : 10 };
}

/** Цена в рублях из валюты: сумма × курс, вверх до шага. 345,12 → 350; 421,47 → 430. */
export function roundPriceUp(value: number, step: number) {
  return Math.ceil(Math.round(value * 100) / 100 / step) * step;
}

/** Цена детали из формы: в рублях — как ввели; в валюте — по курсу для цен и с округлением вверх. */
export async function priceFromMoneyInput(input: { amount?: unknown; currency?: unknown; rate?: unknown }) {
  const currency = String(input.currency ?? "RUB");
  if (currency === "RUB") return moneyFromInput(input);
  const rules = await priceRules();
  const fallback = rules[currency as "USD" | "EUR" | "MDL"];
  const typed = Number(String(input.rate ?? "").replace(",", "."));
  const money = await moneyFromInput({ ...input, rate: Number.isFinite(typed) && typed > 0 ? typed : fallback ?? undefined });
  return { ...money, amountRub: roundPriceUp(money.amount * money.rate, rules.roundTo) };
}

export function requireOwner(actor: Staff) {
  if (actor.role !== "owner") throw new Error("Раздел денег доступен только владельцу.");
}

const isCurrency = (value: unknown): value is Currency => currencies.some((item) => item.id === value);

/**
 * Сумма в любой валюте → рубли ПМР. Курс приходит из формы (оператор мог поправить его под
 * фактический курс покупки); если не пришёл — берётся из настроек на момент ввода.
 */
export async function moneyFromInput(input: { amount?: unknown; currency?: unknown; rate?: unknown }) {
  const amount = Number(String(input.amount ?? "").replace(",", ".").replace(/\s/g, ""));
  if (!Number.isFinite(amount) || amount < 0 || amount > 100_000_000) throw new Error("Проверьте сумму.");
  const currency: Currency = isCurrency(input.currency) ? input.currency : "RUB";
  let rate = 1;
  if (currency !== "RUB") {
    const typed = Number(String(input.rate ?? "").replace(",", "."));
    const fallback = (await currentRates())[currency];
    rate = Number.isFinite(typed) && typed > 0 ? typed : fallback ?? NaN;
    if (!Number.isFinite(rate) || rate <= 0 || rate > 10_000) throw new Error("Укажите курс: сколько рублей ПМР за единицу валюты.");
  }
  return { amount: Math.round(amount * 100) / 100, currency, rate: Math.round(rate * 10_000) / 10_000, amountRub: Math.round(amount * rate) };
}

/* ---------- Поступления ---------- */

type Entry = { kind: string; amountRub: number; actor: Staff | { name: string }; orderId?: number | null; productId?: string | null; stockMoveId?: number | null; returnId?: number | null; reversesId?: number | null; note?: string;
  /** П15: исходная сумма в валюте, если продали не в рублях ПМР. */
  original?: { amount: number; currency: string; rate: number } | null };

export async function writeEntry(entry: Entry) {
  const row = await one<{ id: string }>(
    `INSERT INTO money_entries (kind, amount_rub, order_id, product_id, stock_move_id, return_id, reverses_id, actor_name, note, amount, currency, rate)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT DO NOTHING RETURNING id`,
    [entry.kind, entry.amountRub, entry.orderId ?? null, entry.productId ?? null, entry.stockMoveId ?? null, entry.returnId ?? null, entry.reversesId ?? null, entry.actor.name, (entry.note ?? "").slice(0, 300), entry.original?.amount ?? null, entry.original?.currency ?? null, entry.original?.rate ?? null],
  );
  return row ? Number(row.id) : null;
}

/** Выдача заказа: строка на каждую позицию и отдельная — на доставку. Повторная выдача ничего не задвоит. */
export async function recordOrderIssued(actor: Staff, orderId: number) {
  const items = await many<{ product_id: string; name: string; quantity: number; unit_price_mdl: number }>("SELECT product_id, name, quantity, unit_price_mdl FROM order_items WHERE order_id = $1", [orderId]);
  for (const item of items) await writeEntry({ kind: "order_sale", amountRub: Number(item.unit_price_mdl) * Number(item.quantity), actor, orderId, productId: item.product_id, note: `${item.name} × ${item.quantity}` });
  const order = await one<{ delivery_cost_mdl: number }>("SELECT delivery_cost_mdl FROM orders WHERE id = $1", [orderId]);
  if (Number(order?.delivery_cost_mdl ?? 0) > 0) await writeEntry({ kind: "order_delivery", amountRub: Number(order?.delivery_cost_mdl), actor, orderId, note: "Доставка" });
}

/** Сколько по заказу (или по одной его позиции) пришло и сколько уже вернули. */
async function orderBalance(orderId: number, productId?: string | null) {
  const row = await one<{ income: string; refunds: string }>(
    `SELECT COALESCE(SUM(amount_rub) FILTER (WHERE kind IN ('order_sale','order_delivery')),0) AS income, COALESCE(SUM(amount_rub) FILTER (WHERE kind='refund'),0) AS refunds
       FROM money_entries WHERE order_id = $1 AND ($2::text IS NULL OR product_id = $2)`,
    [orderId, productId ?? null],
  );
  return { income: Number(row?.income ?? 0), refunds: Number(row?.refunds ?? 0) };
}

/** Решение по возврату с суммой — отдельная строка «−». Строка выручки заказа остаётся как была. */
export async function recordReturnDecision(actor: Staff, orderId: number, returnId: number, productId: string, amountRub: number) {
  if (amountRub <= 0) return;
  const { income, refunds } = await orderBalance(orderId, productId);
  // Возврат по заказу, деньги по которому через систему не поступали, выручку не уменьшает.
  const amount = Math.min(amountRub, income + refunds);
  if (amount > 0) await writeEntry({ kind: "refund", amountRub: -amount, actor, orderId, returnId, productId, note: "Возврат по решению" });
}

/**
 * Статус «Возврат»: заказ вернули целиком. По каждой позиции возвращается то, что ещё не вернули
 * отдельными решениями, и доставка — отдельной строкой. Так «продано» у донора тоже уменьшается.
 */
export async function recordOrderReturned(actor: Staff, orderId: number) {
  const items = await many<{ product_id: string; name: string }>("SELECT product_id, name FROM order_items WHERE order_id = $1", [orderId]);
  for (const item of items) {
    const { income, refunds } = await orderBalance(orderId, item.product_id);
    if (income + refunds > 0) await writeEntry({ kind: "refund", amountRub: -(income + refunds), actor, orderId, productId: item.product_id, note: `Возврат заказа: ${item.name}` });
  }
  const delivery = await one<{ income: string; refunds: string }>(
    "SELECT COALESCE(SUM(amount_rub) FILTER (WHERE kind='order_delivery'),0) AS income, COALESCE(SUM(amount_rub) FILTER (WHERE kind='refund' AND product_id IS NULL),0) AS refunds FROM money_entries WHERE order_id = $1", [orderId]);
  const rest = Number(delivery?.income ?? 0) + Number(delivery?.refunds ?? 0);
  if (rest > 0) await writeEntry({ kind: "refund", amountRub: -rest, actor, orderId, note: "Возврат заказа: доставка" });
}

/* ---------- Сводка ---------- */

export type MoneyPeriod = { from: string; to: string };

export async function moneyTotals(period: MoneyPeriod) {
  const income = await one<{ sales: string; refunds: string; orders: string; offline: string }>(
    `SELECT COALESCE(SUM(amount_rub) FILTER (WHERE kind IN ('order_sale','order_delivery','offline_sale','offline_undo')),0) AS sales,
            COALESCE(SUM(amount_rub) FILTER (WHERE kind = 'refund'),0) AS refunds,
            COALESCE(SUM(amount_rub) FILTER (WHERE kind IN ('order_sale','order_delivery')),0) AS orders,
            COALESCE(SUM(amount_rub) FILTER (WHERE kind IN ('offline_sale','offline_undo')),0) AS offline
       FROM money_entries WHERE at >= $1 AND at < $2`, [period.from, period.to]);
  const spent = await many<{ category: string; total: string }>(
    "SELECT category, SUM(amount_rub) AS total FROM expenses WHERE NOT voided AND spent_on >= $1::timestamptz::date AND spent_on < $2::timestamptz::date GROUP BY category", [period.from, period.to]);
  const sales = Number(income?.sales ?? 0), refunds = Number(income?.refunds ?? 0);
  const expenses = spent.reduce((sum, row) => sum + Number(row.total), 0);
  return {
    sales, refunds, revenue: sales + refunds, orders: Number(income?.orders ?? 0), offline: Number(income?.offline ?? 0),
    expenses, byCategory: Object.fromEntries(spent.map((row) => [row.category, Number(row.total)])) as Record<string, number>,
    profit: sales + refunds - expenses,
  };
}

export type MoneyEntryRow = { id: number; kind: string; label: string; amountRub: number; orderNumber: number | null; productName: string; note: string; actor: string; at: string; reversed: boolean };

export async function listEntries(limit = 100): Promise<MoneyEntryRow[]> {
  const rows = await many<Record<string, unknown>>(
    `SELECT m.*, COALESCE(p.name, '') AS product_name, EXISTS (SELECT 1 FROM money_entries r WHERE r.reverses_id = m.id) AS reversed
       FROM money_entries m LEFT JOIN catalog_products p ON p.id = m.product_id ORDER BY m.at DESC, m.id DESC LIMIT $1`, [limit]);
  return rows.map((row) => ({
    id: Number(row.id), kind: String(row.kind), label: entryLabels[String(row.kind)] ?? String(row.kind), amountRub: Number(row.amount_rub),
    orderNumber: row.order_id === null ? null : Number(row.order_id) + 1000, productName: String(row.product_name), note: String(row.note),
    actor: String(row.actor_name), at: new Date(String(row.at)).toISOString(), reversed: Boolean(row.reversed),
  }));
}

/* ---------- Расходы ---------- */

export type Expense = {
  id: number; category: string; categoryLabel: string; amountRub: number; amount: number; currency: Currency; rate: number;
  spentOn: string; donorId: string | null; donorTitle: string; note: string; voided: boolean; createdBy: string; createdAt: string; version: number;
};

function toExpense(row: Record<string, unknown>): Expense {
  return {
    id: Number(row.id), category: String(row.category), categoryLabel: categoryLabel(String(row.category)), amountRub: Number(row.amount_rub),
    amount: Number(row.amount), currency: String(row.currency) as Currency, rate: Number(row.rate),
    spentOn: row.spent_on instanceof Date ? localDate(row.spent_on) : String(row.spent_on).slice(0, 10),
    donorId: (row.donor_id as string | null) ?? null, donorTitle: String(row.donor_title ?? ""), note: String(row.note), voided: Boolean(row.voided),
    createdBy: String(row.created_by), createdAt: new Date(String(row.created_at)).toISOString(), version: Number(row.version),
  };
}
// date из pg приходит полночью по часовому поясу процесса — берём местные год, месяц и день.
const localDate = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;

const expenseSelect = `SELECT e.*, COALESCE(NULLIF(concat_ws(' ', d.make, d.model, d.generation, d.year::text), ''), '') AS donor_title FROM expenses e LEFT JOIN donors d ON d.id = e.donor_id`;

export async function listExpenses(options: { donorId?: string; limit?: number } = {}): Promise<Expense[]> {
  const rows = options.donorId
    ? await many<Record<string, unknown>>(`${expenseSelect} WHERE e.donor_id = $1 ORDER BY e.spent_on DESC, e.id DESC`, [options.donorId])
    : await many<Record<string, unknown>>(`${expenseSelect} ORDER BY e.spent_on DESC, e.id DESC LIMIT $1`, [options.limit ?? 300]);
  return rows.map(toExpense);
}

export type ExpenseHistory = { action: string; actor: string; at: string; amount: number; currency: string; rate: number; amountRub: number; category: string; spentOn: string; note: string };

export async function expenseHistory(id: number): Promise<ExpenseHistory[]> {
  const rows = await many<{ action: string; actor_name: string; at: Date; snapshot: Record<string, unknown> }>("SELECT action, actor_name, at, snapshot FROM expense_history WHERE expense_id = $1 ORDER BY id", [id]);
  return rows.map((row) => ({
    action: row.action, actor: row.actor_name, at: new Date(row.at).toISOString(), amount: Number(row.snapshot.amount), currency: String(row.snapshot.currency),
    rate: Number(row.snapshot.rate), amountRub: Number(row.snapshot.amount_rub), category: categoryLabel(String(row.snapshot.category)),
    spentOn: String(row.snapshot.spent_on).slice(0, 10), note: String(row.snapshot.note ?? ""),
  }));
}

async function snapshotExpense(id: number, action: string, actor: Staff) {
  await run(`INSERT INTO expense_history (expense_id, action, snapshot, actor_name)
    SELECT id, $2, jsonb_build_object('category', category, 'amount', amount, 'currency', currency, 'rate', rate, 'amount_rub', amount_rub, 'spent_on', spent_on, 'donor_id', donor_id, 'note', note, 'voided', voided), $3
    FROM expenses WHERE id = $1`, [id, action, actor.name]);
}

function dateInput(value: unknown) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(Date.parse(text))) throw new Error("Укажите дату расхода.");
  const year = Number(text.slice(0, 4));
  if (year < 2000 || year > new Date().getFullYear() + 1) throw new Error("Проверьте дату расхода.");
  return text;
}

/** Новый расход или правка существующего. Правка сохраняет в истории снимок «как стало»; создание — «как было введено». */
export async function saveExpense(actor: Staff, input: Record<string, unknown>) {
  requireOwner(actor);
  return transaction(async () => {
    const category = expenseCategories.find((item) => item.id === input.category)?.id;
    if (!category) throw new Error("Выберите категорию расхода.");
    const money = await moneyFromInput(input);
    if (money.amountRub <= 0) throw new Error("Сумма расхода должна быть больше нуля.");
    const spentOn = dateInput(input.spentOn);
    const donorId = typeof input.donorId === "string" && input.donorId ? input.donorId : null;
    if (donorId && !(await one("SELECT 1 FROM donors WHERE id = $1", [donorId]))) throw new Error("Машина-донор не найдена.");
    const note = (typeof input.note === "string" ? input.note.trim() : "").slice(0, 300);
    const id = Number(input.id);
    if (Number.isSafeInteger(id) && id > 0) {
      const current = await one<{ version: number; voided: boolean }>("SELECT version, voided FROM expenses WHERE id = $1 FOR UPDATE", [id]);
      if (!current) throw new Error("Расход не найден.");
      if (current.voided) throw new Error("Расход отменён — заведите новый.");
      if (input.version !== undefined && Number(input.version) !== Number(current.version)) throw new Error("Расход изменил другой человек, обновите страницу.");
      await run(`UPDATE expenses SET category=$2, amount_rub=$3, amount=$4, currency=$5, rate=$6, spent_on=$7, donor_id=$8, note=$9, updated_at=now(), version=version+1 WHERE id=$1`,
        [id, category, money.amountRub, money.amount, money.currency, money.rate, spentOn, donorId, note]);
      await snapshotExpense(id, "edited", actor);
      await audit(actor, "Правка расхода", `№ ${id}: ${categoryLabel(category)}, ${money.amountRub} руб.`);
      return id;
    }
    const created = await one<{ id: number }>(`INSERT INTO expenses (category, amount_rub, amount, currency, rate, spent_on, donor_id, note, created_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`, [category, money.amountRub, money.amount, money.currency, money.rate, spentOn, donorId, note, actor.name]);
    await snapshotExpense(Number(created?.id), "created", actor);
    await audit(actor, "Новый расход", `№ ${created?.id}: ${categoryLabel(category)}, ${money.amount} ${money.currency} = ${money.amountRub} руб.`);
    return Number(created?.id);
  });
}

/** Расход не удаляется: он отменяется, а в истории остаётся, кто и когда. */
export async function voidExpense(actor: Staff, id: number, version: unknown) {
  requireOwner(actor);
  return transaction(async () => {
    const current = await one<{ version: number; voided: boolean }>("SELECT version, voided FROM expenses WHERE id = $1 FOR UPDATE", [id]);
    if (!current) throw new Error("Расход не найден.");
    if (current.voided) throw new Error("Расход уже отменён.");
    if (version !== undefined && Number(version) !== Number(current.version)) throw new Error("Расход изменил другой человек, обновите страницу.");
    await run("UPDATE expenses SET voided = true, updated_at = now(), version = version + 1 WHERE id = $1", [id]);
    await snapshotExpense(id, "voided", actor);
    await audit(actor, "Отмена расхода", `№ ${id}`);
  });
}

/* ---------- Донор ---------- */

export type DonorFinance = { invested: number; sold: number; partsLeft: number; unitsLeft: number; partsSold: number; purchase: Expense | null };

/** «Вложено / продано / осталось» по машинам: расходы с привязкой к донору, деньги за его детали, остаток его деталей. */
export async function donorFinance(donorIds: string[]): Promise<Record<string, DonorFinance>> {
  if (!donorIds.length) return {};
  const [spent, sold, left, purchases] = await Promise.all([
    many<{ donor_id: string; total: string }>("SELECT donor_id, SUM(amount_rub) AS total FROM expenses WHERE NOT voided AND donor_id = ANY($1) GROUP BY donor_id", [donorIds]),
    many<{ donor_id: string; total: string; parts: string }>(`SELECT p.donor_id, SUM(m.amount_rub) AS total,
        COUNT(DISTINCT m.product_id) FILTER (WHERE m.kind IN ('order_sale','offline_sale') AND NOT EXISTS (SELECT 1 FROM money_entries r WHERE r.reverses_id = m.id)) AS parts
      FROM money_entries m JOIN catalog_products p ON p.id = m.product_id WHERE p.donor_id = ANY($1) GROUP BY p.donor_id`, [donorIds]),
    many<{ donor_id: string; parts: string; units: string }>("SELECT donor_id, COUNT(*) FILTER (WHERE stock > 0) AS parts, COALESCE(SUM(stock), 0) AS units FROM catalog_products WHERE donor_id = ANY($1) GROUP BY donor_id", [donorIds]),
    many<Record<string, unknown>>(`${expenseSelect} WHERE e.donor_id = ANY($1) AND e.category = 'donor_purchase' AND NOT e.voided ORDER BY e.id`, [donorIds]),
  ]);
  const result: Record<string, DonorFinance> = {};
  for (const id of donorIds) result[id] = { invested: 0, sold: 0, partsLeft: 0, unitsLeft: 0, partsSold: 0, purchase: null };
  for (const row of spent) result[row.donor_id].invested = Number(row.total);
  for (const row of sold) { result[row.donor_id].sold = Number(row.total); result[row.donor_id].partsSold = Number(row.parts); }
  for (const row of left) { result[row.donor_id].partsLeft = Number(row.parts); result[row.donor_id].unitsLeft = Number(row.units); }
  for (const row of purchases) result[String(row.donor_id)].purchase ??= toExpense(row);
  return result;
}
