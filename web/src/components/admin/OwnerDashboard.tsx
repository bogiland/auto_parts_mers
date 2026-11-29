import Link from "next/link";
import { one } from "@/lib/db";
import { getSettings } from "@/lib/checkout-db";
import { partFilterCounts } from "@/lib/parts-db";
import { shiftQueue } from "@/lib/crm";

type Metrics = { revenue: string; order_revenue: string; orders: string; gross: string; missing: string; returns: string };
const periods = [{ id: "7", label: "7 дней", days: 7 }, { id: "30", label: "30 дней", days: 30 }, { id: "90", label: "Квартал", days: 90 }, { id: "365", label: "Год", days: 365 }];
const money = (n: number) => `${n.toLocaleString("ru-RU")} руб.`;
const currentTime = () => Date.now();

async function metrics(from: string, to: string) {
  return await one<Metrics>(`SELECT
    -- П12: выручка — из журнала денег (выдача заказов + офлайн-продажи − возвраты), та же, что в разделе «Деньги».
    (SELECT COALESCE(SUM(amount_rub),0) FROM money_entries WHERE at >= ($1::text)::timestamptz AND at < ($2::text)::timestamptz) AS revenue,
    (SELECT COALESCE(SUM(amount_rub),0) FROM money_entries WHERE kind IN ('order_sale','order_delivery') AND at >= ($1::text)::timestamptz AND at < ($2::text)::timestamptz) AS order_revenue,
    (SELECT COUNT(*) FROM orders WHERE status='issued' AND issued_at >= $1 AND issued_at < $2) AS orders,
    (SELECT COALESCE(SUM(i.quantity*(i.unit_price_mdl-i.unit_cost_mdl)),0) FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.status='issued' AND o.issued_at >= $1 AND o.issued_at < $2) AS gross,
    (SELECT COUNT(*) FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.status='issued' AND o.issued_at >= $1 AND o.issued_at < $2 AND i.unit_cost_mdl IS NULL) AS missing,
    (SELECT COUNT(*) FROM order_status_history WHERE to_status='returned' AND at >= $1 AND at < $2) AS returns`, [from, to]);
}

export async function OwnerDashboard({ period }: { period?: string }) {
  const selected = periods.find(p => p.id === period) ?? periods[1]!;
  const now = currentTime(), span = selected.days * 86400000;
  // Курс старше 30 дней — сигнал владельцу: цены в USD/EUR и румынская версия считаются по нему.
  const rates = ((await getSettings()) as { rates?: { updatedAt?: string } }).rates;
  const ratesTime = rates?.updatedAt ? new Date(rates.updatedAt).getTime() : 0;
  const ratesStale = !ratesTime || currentTime() - ratesTime > 30 * 24 * 60 * 60 * 1000;
  const ratesDate = ratesTime ? new Date(ratesTime).toLocaleDateString("ru-RU") : "";
  // П11: «без фото / без цены / без RO» — та же формула, что у фильтров списка деталей (partFilterCounts):
  // раньше дашборд показывал «Без фото: 9», а фильтр — 34. Цифра ведёт на тот же отфильтрованный список.
  const [current, previous, overdue, partCounts, queue] = await Promise.all([
    metrics(new Date(now - span).toISOString(), new Date(now + 1).toISOString()),
    metrics(new Date(now - 2 * span).toISOString(), new Date(now - span).toISOString()),
    one<{ overdue: string }>("SELECT COUNT(*) AS overdue FROM orders WHERE status='received' AND created_at < $1", [new Date(now - 7200000).toISOString()]),
    partFilterCounts(),
    shiftQueue(),
  ]);
  const queueSize = queue.length;
  const alerts = { overdue: overdue?.overdue ?? 0, no_photo: partCounts.no_photo, no_price: partCounts.no_price, no_ro: partCounts.no_ro, to_fill: partCounts.to_fill };
  const rows = [
    { label: "Выручка", value: Number(current?.revenue ?? 0), previous: Number(previous?.revenue ?? 0), monetary: true, note: "Заказы и офлайн-продажи минус возвраты" },
    { label: "Выданные заказы", value: Number(current?.orders ?? 0), previous: Number(previous?.orders ?? 0) },
    { label: "Средний чек", value: Number(current?.orders) ? Math.round(Number(current?.order_revenue) / Number(current?.orders)) : 0, previous: Number(previous?.orders) ? Math.round(Number(previous?.order_revenue) / Number(previous?.orders)) : 0, monetary: true },
    { label: "Валовая прибыль по известной себестоимости", value: Number(current?.gross ?? 0), previous: Number(previous?.gross ?? 0), monetary: true, note: Number(current?.missing) ? `Без себестоимости: ${current?.missing} поз.` : "Без расходов и доставки" },
    { label: "Возвраты", value: Number(current?.returns ?? 0), previous: Number(previous?.returns ?? 0) },
  ];
  return <div className="admin-list"><nav className="admin-tabs" aria-label="Период">{periods.map(p => <Link className={p.id === selected.id ? "is-active" : ""} href={`/admin/dashboard?period=${p.id}`} key={p.id}>{p.label}</Link>)}</nav>
    <p className="admin-muted">Сравнение с предыдущими {selected.days} днями. Выручка — по журналу денег: выдача заказов и офлайн-продажи, возвраты вычитаются отдельными строками.</p>
    <div className="admin-grid">{rows.map(row => <div className="admin-card admin-stat" key={row.label}><small>{row.label}</small><strong>{row.monetary ? money(row.value) : row.value}</strong><p className="admin-muted">Предыдущий период: {row.monetary ? money(row.previous) : row.previous}{row.note ? ` · ${row.note}` : ""}</p></div>)}</div>
    <h2>Требует внимания</h2><div className="admin-grid">{ratesStale ? <Link className="admin-card admin-warning" data-rates-stale href="/admin/settings">Курсы валют не обновлялись больше 30 дней{ratesDate ? ` (с ${ratesDate})` : ""}. Проверьте USD, EUR и MDL.</Link> : null}<Link className="admin-card" href="/admin/orders">Новые заказы старше 2 часов: {Number(alerts?.overdue ?? 0)}</Link><div className="admin-card" data-dashboard-parts><Link href="/admin/inventory?filter=no_photo">Без фото: {Number(alerts.no_photo)}</Link> · <Link href="/admin/inventory?filter=no_price">без цены: {Number(alerts.no_price)}</Link> · <Link href="/admin/inventory?filter=no_ro">без RO: {Number(alerts.no_ro)}</Link> · <Link data-dashboard-to-fill href="/admin/inventory?filter=to_fill">дозаполнить (нет OEM или характеристик): {Number(alerts.to_fill)}</Link></div><Link className="admin-card" data-dashboard-queue href="/admin/requests?tab=queue">Очередь смены: {queueSize} — обращения без ответа, просроченные контакты, готовые заказы</Link></div>
  </div>;
}
