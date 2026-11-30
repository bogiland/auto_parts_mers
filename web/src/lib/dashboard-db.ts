import "server-only";
import { many, one, run } from "@/lib/db";
import { getSettings } from "@/lib/checkout-db";
import { donorFinance, moneyTotals } from "@/lib/money-db";
import { partFilterCounts } from "@/lib/parts-db";
import { shiftQueue } from "@/lib/crm";
import { workMinutesBetween } from "@/lib/working-hours";
import { audit, type Staff } from "@/lib/staff-db";

/**
 * П17: дашборд владельца. Каждая цифра считается тем же способом, что и в разделе, откуда она:
 * выручка и прибыль — moneyTotals (раздел «Деньги»), заказы — выданные заказы, склад — фильтры деталей.
 * Оценка склада (что лежит по цене продажи) и реальные деньги (журнал денег) показываются отдельно.
 */

export const periods = [
  { id: "7", label: "7 дней", days: 7, bucket: "day", buckets: 7 },
  { id: "30", label: "30 дней", days: 30, bucket: "day", buckets: 30 },
  { id: "90", label: "Квартал", days: 90, bucket: "week", buckets: 13 },
  { id: "365", label: "Год", days: 365, bucket: "month", buckets: 12 },
] as const;
export type PeriodId = (typeof periods)[number]["id"];

/** Пороги сигналов — в настройках (раздел «Настройки» → «Сигналы дашборда»). */
export type Thresholds = { replyHours: number; illiquidDays: number; clientIdleDays: number; donorDays: number; ratesDays: number };
export const defaultThresholds: Thresholds = { replyHours: 2, illiquidDays: 180, clientIdleDays: 60, donorDays: 180, ratesDays: 30 };
export async function thresholds(): Promise<Thresholds> {
  const saved = ((await getSettings()) as { dashboard?: Partial<Thresholds> }).dashboard ?? {};
  const pick = (key: keyof Thresholds) => (Number.isInteger(saved[key]) && Number(saved[key]) > 0 ? Number(saved[key]) : defaultThresholds[key]);
  return { replyHours: pick("replyHours"), illiquidDays: pick("illiquidDays"), clientIdleDays: pick("clientIdleDays"), donorDays: pick("donorDays"), ratesDays: pick("ratesDays") };
}

type Range = { from: Date; to: Date };
const iso = (date: Date) => date.toISOString();

/** Показатели за период одной выборкой. Заказы — выданные (issued_at в периоде), как в «Заказах». */
async function kpi(range: Range) {
  const money = await moneyTotals({ from: iso(range.from), to: iso(range.to) });
  const row = await one<{ orders: number; order_revenue: number; gross: number; missing: number; clients: number; returns: number; refund_sum: number }>(`SELECT
    (SELECT COUNT(*)::int FROM orders WHERE status IN ('issued','returned') AND NULLIF(issued_at,'')::timestamptz >= $1 AND NULLIF(issued_at,'')::timestamptz < $2) AS orders,
    (SELECT COALESCE(SUM(amount_rub),0)::int FROM money_entries WHERE kind IN ('order_sale','order_delivery') AND at >= $1 AND at < $2) AS order_revenue,
    (SELECT COALESCE(SUM(i.quantity*(i.unit_price_mdl-i.unit_cost_mdl)),0)::int FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.status='issued' AND i.unit_cost_mdl IS NOT NULL AND NULLIF(o.issued_at,'')::timestamptz >= $1 AND NULLIF(o.issued_at,'')::timestamptz < $2) AS gross,
    (SELECT COUNT(*)::int FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.status='issued' AND i.unit_cost_mdl IS NULL AND NULLIF(o.issued_at,'')::timestamptz >= $1 AND NULLIF(o.issued_at,'')::timestamptz < $2) AS missing,
    (SELECT COUNT(*)::int FROM crm_clients WHERE created_at >= $1 AND created_at < $2 AND demo_tag IS NULL) AS clients,
    (SELECT COUNT(DISTINCT order_id)::int FROM order_status_history WHERE to_status='returned' AND NULLIF(at,'')::timestamptz >= $1 AND NULLIF(at,'')::timestamptz < $2) AS returns,
    (SELECT COALESCE(-SUM(amount_rub),0)::int FROM money_entries WHERE kind='refund' AND at >= $1 AND at < $2) AS refund_sum`, [iso(range.from), iso(range.to)]);
  const orders = row?.orders ?? 0;
  return {
    revenue: money.revenue, expenses: money.expenses, profit: money.profit, byCategory: money.byCategory,
    orders, check: orders ? Math.round((row?.order_revenue ?? 0) / orders) : 0, gross: row?.gross ?? 0, missing: row?.missing ?? 0,
    clients: row?.clients ?? 0, returns: row?.returns ?? 0, refundSum: row?.refund_sum ?? 0,
  };
}

/** Мини-график: выручка и выданные заказы по дням, неделям или месяцам периода. */
async function series(range: Range, bucket: string, count: number) {
  const rows = await many<{ start: string; revenue: number; orders: number; clients: number }>(`
    WITH b AS (SELECT generate_series(date_trunc($2, ($1::timestamptz - interval '1 second') AT TIME ZONE 'Europe/Chisinau') - ($3::int - 1) * ('1 ' || $2)::interval,
                                      date_trunc($2, ($1::timestamptz - interval '1 second') AT TIME ZONE 'Europe/Chisinau'), ('1 ' || $2)::interval) AS start)
    SELECT b.start::text AS start,
      (SELECT COALESCE(SUM(amount_rub),0)::int FROM money_entries m WHERE (m.at AT TIME ZONE 'Europe/Chisinau') >= b.start AND (m.at AT TIME ZONE 'Europe/Chisinau') < b.start + ('1 ' || $2)::interval) AS revenue,
      (SELECT COUNT(*)::int FROM orders o WHERE o.status IN ('issued','returned') AND (NULLIF(o.issued_at,'')::timestamptz AT TIME ZONE 'Europe/Chisinau') >= b.start AND (NULLIF(o.issued_at,'')::timestamptz AT TIME ZONE 'Europe/Chisinau') < b.start + ('1 ' || $2)::interval) AS orders,
      (SELECT COUNT(*)::int FROM crm_clients c WHERE c.demo_tag IS NULL AND (c.created_at AT TIME ZONE 'Europe/Chisinau') >= b.start AND (c.created_at AT TIME ZONE 'Europe/Chisinau') < b.start + ('1 ' || $2)::interval) AS clients
    FROM b ORDER BY b.start`, [iso(range.to), bucket, count]);
  return rows;
}

/** Склад: оценка по цене продажи и по известной себестоимости — это не деньги, а то, что лежит на полках. */
async function stock() {
  return (await one<{ units: number; parts: number; value: number; cost: number; with_cost: number }>(`SELECT COALESCE(SUM(stock),0)::int AS units, COUNT(*) FILTER (WHERE stock>0)::int AS parts,
    COALESCE(SUM(stock*price_mdl) FILTER (WHERE price_mdl IS NOT NULL),0)::bigint AS value, COALESCE(SUM(stock*cost_mdl) FILTER (WHERE cost_mdl IS NOT NULL),0)::bigint AS cost,
    COUNT(*) FILTER (WHERE stock>0 AND cost_mdl IS NOT NULL)::int AS with_cost FROM catalog_products WHERE hidden=0 AND stock>0`))!;
}

/** План месяца: факт — выручка по журналу денег с 1-го числа по Кишинёву. */
export async function monthPlan(now = new Date()) {
  const local = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Chisinau" }).format(now);
  const [year, month, day] = local.split("-").map(Number) as [number, number, number];
  const key = `${year}-${String(month).padStart(2, "0")}`;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const plan = await one<{ revenue_plan: number; actor_name: string; updated_at: string }>("SELECT revenue_plan, actor_name, updated_at FROM owner_plans WHERE month=$1", [key]);
  const fact = await one<{ fact: number }>("SELECT COALESCE(SUM(amount_rub),0)::int AS fact FROM money_entries WHERE to_char(at AT TIME ZONE 'Europe/Chisinau','YYYY-MM') = $1", [key]);
  const done = fact?.fact ?? 0, left = days - day + 1, pace = Math.round(done / day);
  return { month: key, days, day, plan: plan?.revenue_plan ?? null, fact: done, perDay: plan ? Math.max(0, Math.ceil((plan.revenue_plan - done) / left)) : null, pace, forecast: pace * days, setBy: plan?.actor_name ?? "" };
}
export async function savePlan(actor: Staff, input: Record<string, unknown>) {
  if (actor.role !== "owner") throw new Error("План вводит владелец.");
  const month = String(input.month ?? ""), value = Number(String(input.plan ?? "").replace(/\s/g, ""));
  if (!/^\d{4}-\d{2}$/.test(month) || !Number.isSafeInteger(value) || value < 0 || value > 1_000_000_000) throw new Error("Проверьте месяц и сумму плана.");
  await run("INSERT INTO owner_plans(month,revenue_plan,actor_name,updated_at) VALUES($1,$2,$3,now()) ON CONFLICT(month) DO UPDATE SET revenue_plan=EXCLUDED.revenue_plan,actor_name=EXCLUDED.actor_name,updated_at=now()", [month, value, actor.name]);
  await audit(actor, "План месяца", `${month}: ${value} руб.`);
}

/** Сигналы «что требует внимания сегодня» — у каждого ссылка на отфильтрованный список. */
async function signals(limits: Thresholds) {
  const settings = (await getSettings()) as { rates?: { updatedAt?: string } };
  const ratesAge = settings.rates?.updatedAt ? Math.floor((Date.now() - new Date(settings.rates.updatedAt).getTime()) / 86_400_000) : null;
  const row = await one<Record<string, number>>(`SELECT
    (SELECT COUNT(*)::int FROM orders WHERE status='received' AND created_at::timestamptz < now() - ($1::int * interval '1 hour')) AS no_reply,
    (SELECT COUNT(*)::int FROM catalog_products p JOIN ref_part_types t ON t.id=p.part_type_id WHERE t.consumable=1 AND p.stock=0 AND p.hidden=0 AND NULLIF(p.sold_at,'') IS NOT NULL) AS consumables_out,
    (SELECT COUNT(*)::int FROM catalog_products p WHERE p.stock>0 AND p.hidden=0 AND COALESCE(NULLIF(p.sold_at,'')::timestamptz, NULLIF(p.created_at,'')::timestamptz, now()) < now() - ($2::int * interval '1 day')) AS illiquid,
    (SELECT COUNT(*)::int FROM orders WHERE payment_method='transfer' AND status IN ('confirmed','ready','shipped')) AS transfer,
    (SELECT COUNT(*)::int FROM (SELECT crm_phone(o.phone) FROM orders o WHERE o.status='issued' GROUP BY crm_phone(o.phone) HAVING MAX(NULLIF(o.issued_at,'')::timestamptz) < now() - ($3::int * interval '1 day')) s) AS idle_clients,
    (SELECT COUNT(*)::int FROM (SELECT crm_phone(o.phone) FROM orders o JOIN crm_clients c ON c.phone=crm_phone(o.phone) AND c.kind='sto' WHERE o.status='issued' GROUP BY crm_phone(o.phone) HAVING MAX(NULLIF(o.issued_at,'')::timestamptz) < now() - ($3::int * interval '1 day')) s) AS idle_sto`,
    [limits.replyHours, limits.illiquidDays, limits.clientIdleDays]);
  const parts = await partFilterCounts();
  const old = await many<{ id: string }>("SELECT id FROM donors WHERE visible=1 AND demo_tag IS NULL AND NULLIF(created_at,'')::timestamptz < now() - ($1::int * interval '1 day')", [limits.donorDays]);
  const finance = await donorFinance(old.map((item) => item.id));
  const donorsNotPaid = Object.values(finance).filter((item) => item.invested > 0 && item.sold < item.invested).length;
  const queue = await shiftQueue();
  return {
    no_reply: row?.no_reply ?? 0, consumables_out: row?.consumables_out ?? 0, illiquid: row?.illiquid ?? 0, transfer: row?.transfer ?? 0,
    idle_clients: row?.idle_clients ?? 0, idle_sto: row?.idle_sto ?? 0, donors_not_paid: donorsNotPaid,
    no_photo: parts.no_photo, no_price: parts.no_price, no_ro: parts.no_ro, to_fill: parts.to_fill,
    rates_age: ratesAge, queue: queue.length,
  };
}

/** Выручка и прибыль по месяцам за 12 месяцев — по журналу денег и расходам, как в «Деньгах». */
async function months() {
  return many<{ month: string; revenue: number; expenses: number }>(`
    WITH m AS (SELECT to_char(generate_series(date_trunc('month', now() AT TIME ZONE 'Europe/Chisinau') - interval '11 months', date_trunc('month', now() AT TIME ZONE 'Europe/Chisinau'), interval '1 month'),'YYYY-MM') AS month)
    SELECT m.month,
      (SELECT COALESCE(SUM(amount_rub),0)::int FROM money_entries e WHERE to_char(e.at AT TIME ZONE 'Europe/Chisinau','YYYY-MM')=m.month) AS revenue,
      (SELECT COALESCE(SUM(amount_rub),0)::int FROM expenses x WHERE NOT x.voided AND to_char(x.spent_on,'YYYY-MM')=m.month) AS expenses
    FROM m ORDER BY m.month`);
}

/** Продажи за период по категориям, маркам и источникам заказов (чистые: с отменами и возвратами по деталям). */
async function breakdowns(range: Range) {
  const values = [iso(range.from), iso(range.to)];
  const base = `FROM money_entries m JOIN catalog_products p ON p.id=m.product_id WHERE m.kind IN ('order_sale','offline_sale','offline_undo','refund') AND m.at >= $1 AND m.at < $2`;
  const [categories, makes, sources] = await Promise.all([
    many<{ name: string; total: number }>(`SELECT COALESCE(parent.name_ru, c.name_ru, 'Без категории') AS name, SUM(m.amount_rub)::int AS total ${base.replace("WHERE", "LEFT JOIN ref_categories c ON c.id=p.category_id LEFT JOIN ref_categories parent ON parent.id=c.parent_id WHERE")} GROUP BY 1 HAVING SUM(m.amount_rub)<>0 ORDER BY 2 DESC LIMIT 10`, values),
    many<{ name: string; total: number }>(`SELECT COALESCE(NULLIF(d.make,''), 'Без донора') AS name, SUM(m.amount_rub)::int AS total ${base.replace("WHERE", "LEFT JOIN donors d ON d.id=p.donor_id WHERE")} GROUP BY 1 HAVING SUM(m.amount_rub)<>0 ORDER BY 2 DESC LIMIT 10`, values),
    many<{ source: string; revenue: number; refunds: number; orders: number }>(`SELECT COALESCE(o.source,'offline') AS source,
        COALESCE(SUM(m.amount_rub) FILTER (WHERE m.kind<>'refund'),0)::int AS revenue, COALESCE(-SUM(m.amount_rub) FILTER (WHERE m.kind='refund'),0)::int AS refunds,
        COUNT(DISTINCT m.order_id) FILTER (WHERE m.kind='order_sale')::int AS orders
      FROM money_entries m LEFT JOIN orders o ON o.id=m.order_id WHERE m.at >= $1 AND m.at < $2 GROUP BY 1 ORDER BY 2 DESC`, values),
  ]);
  return { categories, makes, sources };
}

/** Окупаемость доноров: вложено (расходы по машине), продано, осталось, дней с покупки. */
async function donorPayback() {
  const donors = await many<{ id: string; title: string; created_at: string }>("SELECT id, concat_ws(' ', make, model, generation, year::text) AS title, created_at FROM donors WHERE visible=1 AND demo_tag IS NULL ORDER BY created_at DESC LIMIT 100");
  const finance = await donorFinance(donors.map((item) => item.id));
  return donors.map((donor) => {
    const item = finance[donor.id];
    const since = item?.purchase?.spentOn ? new Date(item.purchase.spentOn) : new Date(donor.created_at);
    return { id: donor.id, title: donor.title, purchase: item?.purchase?.amountRub ?? null, invested: item?.invested ?? 0, sold: item?.sold ?? 0, partsLeft: item?.partsLeft ?? 0, paid: (item?.invested ?? 0) > 0 && (item?.sold ?? 0) >= (item?.invested ?? 0), days: Number.isFinite(since.getTime()) ? Math.floor((Date.now() - since.getTime()) / 86_400_000) : null };
  });
}

/** Из аудита: воронка по источнику и оператору, время первого ответа, отказы, пустые поиски, возраст остатков, полнота карточек. */
async function crmAndStock(range: Range) {
  const values = [iso(range.from), iso(range.to)];
  const [funnel, operators, refusals, misses, ages, completeness, answers] = await Promise.all([
    many<{ source: string; total: number; ordered: number; issued: number }>("SELECT source, COUNT(*)::int AS total, COUNT(*) FILTER (WHERE order_id IS NOT NULL)::int AS ordered, COUNT(*) FILTER (WHERE stage='issued')::int AS issued FROM crm_cases WHERE created_at >= $1 AND created_at < $2 AND source<>'demo' GROUP BY 1 ORDER BY 2 DESC", values),
    many<{ name: string; total: number; ordered: number; issued: number }>("SELECT COALESCE(s.name,'Без ответственного') AS name, COUNT(*)::int AS total, COUNT(*) FILTER (WHERE k.order_id IS NOT NULL)::int AS ordered, COUNT(*) FILTER (WHERE k.stage='issued')::int AS issued FROM crm_cases k LEFT JOIN staff_users s ON s.id=k.owner_id WHERE k.created_at >= $1 AND k.created_at < $2 AND k.source<>'demo' GROUP BY 1 ORDER BY 2 DESC", values),
    many<{ refusal: string; total: number }>("SELECT refusal, COUNT(*)::int AS total FROM crm_cases WHERE stage='refused' AND refusal<>'' AND updated_at >= $1 AND updated_at < $2 GROUP BY 1 ORDER BY 2 DESC", values),
    many<{ query: string; total: number }>(`SELECT lower(query) AS query, COUNT(*)::int AS total FROM search_misses WHERE requested_at >= $1 AND requested_at < $2 AND demo_tag IS NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 10`, values),
    many<{ bucket: string; parts: number; value: number }>(`SELECT CASE WHEN age < 30 THEN '0–30 дней' WHEN age < 90 THEN '31–90 дней' WHEN age < 180 THEN '91–180 дней' ELSE 'больше 180 дней' END AS bucket, COUNT(*)::int AS parts, COALESCE(SUM(stock*price_mdl),0)::bigint AS value
      FROM (SELECT stock, price_mdl, EXTRACT(day FROM now() - COALESCE(NULLIF(created_at,'')::timestamptz, now()))::int AS age FROM catalog_products WHERE hidden=0 AND stock>0) s GROUP BY 1 ORDER BY MIN(age)`),
    one<{ total: number; photo: number; oem: number; attrs: number; ro: number }>(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE photos_json NOT IN ('','[]'))::int AS photo, COUNT(*) FILTER (WHERE COALESCE(oem_number,'')<>'')::int AS oem, COUNT(*) FILTER (WHERE attrs<>'{}'::jsonb)::int AS attrs, COUNT(*) FILTER (WHERE COALESCE(name_ro,'')<>'')::int AS ro FROM catalog_products WHERE hidden=0`),
    many<{ created_at: string; first: string }>(`SELECT k.created_at, MIN(e.at) AS first FROM crm_cases k JOIN crm_events e ON e.case_id=k.id AND e.actor<>'Система' WHERE k.created_at >= $1 AND k.created_at < $2 AND k.source<>'demo' AND k.order_id IS NULL GROUP BY k.id, k.created_at`, values),
  ]);
  const minutes = answers.map((item) => workMinutesBetween(new Date(item.created_at), new Date(item.first))).sort((a, b) => a - b);
  return { funnel, operators, refusals, misses, ages, completeness, firstAnswer: minutes.length ? { median: minutes[Math.floor(minutes.length / 2)]!, count: minutes.length } : null };
}

export async function ownerDashboard(periodId: string | undefined) {
  const period = periods.find((item) => item.id === periodId) ?? periods[1];
  const now = new Date(), span = period.days * 86_400_000;
  const current = { from: new Date(now.getTime() - span), to: new Date(now.getTime() + 1) };
  const previous = { from: new Date(now.getTime() - 2 * span), to: current.from };
  const limits = await thresholds();
  const [kpiNow, kpiBefore, spark, warehouse, plan, signalList, history, split, payback, audit_] = await Promise.all([
    kpi(current), kpi(previous), series(current, period.bucket, period.buckets), stock(), monthPlan(now), signals(limits), months(), breakdowns(current), donorPayback(), crmAndStock(current),
  ]);
  return { period, range: { from: current.from.toISOString(), to: now.toISOString() }, kpi: kpiNow, previous: kpiBefore, spark, stock: warehouse, plan, signals: signalList, limits, months: history, split, payback, crm: audit_ };
}
