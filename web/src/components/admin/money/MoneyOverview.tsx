import Link from "@/components/ui/LocaleLink";
import { expenseCategories, listEntries, moneyTotals } from "@/lib/money-db";
import { moneySummary } from "@/lib/staff-db";
import { formatRub } from "@/lib/money";

/**
 * П12: раздел «Деньги» — журнал денег за период. Выручка = поступления (выдача заказов
 * и офлайн-продажи) минус возвраты; прибыль = выручка минус расходы. Всё в руб. ПМР.
 * Видит только владелец (раздел помечен owner, API денег отвечает оператору 404).
 */
const currentTime = () => Date.now();
const periods = [{ id: "7", label: "7 дней", days: 7 }, { id: "30", label: "30 дней", days: 30 }, { id: "90", label: "Квартал", days: 90 }, { id: "365", label: "Год", days: 365 }];

export async function MoneyOverview({ period, timezone }: { period?: string; timezone: string }) {
  const selected = periods.find((item) => item.id === period) ?? periods[1]!;
  const now = currentTime();
  const to = new Date(now + 1), from = new Date(now - selected.days * 86_400_000);
  const [totals, entries, gross] = await Promise.all([moneyTotals({ from: from.toISOString(), to: to.toISOString() }), listEntries(100), moneySummary()]);
  const format = new Intl.DateTimeFormat("ru-RU", { dateStyle: "short", timeStyle: "short", timeZone: timezone });
  const cards = [
    { label: "Поступило", value: totals.sales, note: `заказы ${formatRub(totals.orders)} · офлайн ${formatRub(totals.offline)}`, key: "sales" },
    { label: "Возвраты", value: totals.refunds, note: "отдельными строками, выдача не переписывается", key: "refunds" },
    { label: "Выручка", value: totals.revenue, note: "поступило минус возвраты", key: "revenue" },
    { label: "Расходы", value: totals.expenses, note: "", key: "expenses" },
    { label: "Прибыль", value: totals.profit, note: "выручка минус расходы", key: "profit" },
  ];
  return <div className="admin-list" data-money-overview>
    <nav aria-label="Период" className="admin-tabs">{periods.map((item) => <Link className={item.id === selected.id ? "is-active" : ""} href={`/admin/money?period=${item.id}`} key={item.id}>{item.label}</Link>)}</nav>
    <div className="admin-grid">{cards.map((card) => <div className="admin-card admin-stat" data-money-card={card.key} key={card.key}><small>{card.label}</small><strong>{formatRub(card.value)}</strong>{card.note && <p className="admin-muted">{card.note}</p>}</div>)}</div>
    <div className="admin-card"><h2>Расходы по категориям</h2><div className="admin-list">{expenseCategories.map((category) => <div className="admin-row" key={category.id}><span>{category.label}</span><strong>{formatRub(totals.byCategory[category.id] ?? 0)}</strong></div>)}</div><Link className="admin-button" href="/admin/expenses">Открыть расходы →</Link></div>
    <div className="admin-card admin-stat"><small>Валовая прибыль по известной себестоимости, все выданные заказы</small><strong>{formatRub(gross.gross)}</strong><p className="admin-muted">{gross.missing ? `Без себестоимости: ${gross.missing} поз. — прибыль неполная.` : "Без расходов и доставки."}</p></div>
    <div className="admin-card"><h2>Последние движения денег</h2>
      <div className="admin-list">{entries.map((entry) => <div className="admin-row" data-money-entry={entry.kind} key={entry.id}>
        <div className="admin-tree-name"><strong>{entry.amountRub > 0 ? "+" : ""}{formatRub(entry.amountRub)} · {entry.label}{entry.reversed ? " · отменено" : ""}</strong><small className="admin-muted">{[entry.orderNumber ? `заказ № ${entry.orderNumber}` : "", entry.productName || entry.note].filter(Boolean).join(" · ")}</small></div>
        <span className="admin-muted">{entry.actor} · {format.format(new Date(entry.at))}</span>
      </div>)}{!entries.length && <p className="admin-muted">Движений денег пока нет: они появятся при выдаче заказа и офлайн-продаже.</p>}</div>
    </div>
  </div>;
}
