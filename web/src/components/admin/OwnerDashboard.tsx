import Link from "@/components/ui/LocaleLink";
import { MarketplaceReminders } from "./MarketplaceReminders";
import { ownerDashboard } from "@/lib/dashboard-db";
import { categoryLabel } from "@/lib/money-db";
import { sourceLabel } from "@/lib/crm-shared";
import { PlanForm } from "./dashboard/PlanForm";

/**
 * П17: дашборд владельца — за минуту видно, как дела. Сверху показатели с трендом к прошлому периоду
 * и мини-графиком, план месяца, сигналы со ссылкой на список, графики, прибыль за период, окупаемость
 * доноров и показатели работы с клиентами. У каждой цифры подпись: период, откуда и как посчитано.
 */
const rub = (value: number) => `${Math.round(value).toLocaleString("ru-RU")} руб.`;
const pct = (value: number, total: number) => (total ? `${Math.round((value / total) * 100)}%` : "—");

function trend(now: number, before: number) {
  if (!before) return now ? "новое" : "без изменений";
  const change = Math.round(((now - before) / Math.abs(before)) * 100);
  return change === 0 ? "без изменений" : `${change > 0 ? "▲" : "▼"} ${Math.abs(change)}%`;
}

/** Мини-график без библиотек: линия по точкам периода. */
function Spark({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1), min = Math.min(...values, 0);
  const points = values.map((value, index) => `${(index / (values.length - 1)) * 100},${30 - ((value - min) / (max - min || 1)) * 28}`).join(" ");
  return <svg aria-label={label} className="admin-spark" preserveAspectRatio="none" role="img" viewBox="0 0 100 32"><polyline fill="none" points={points} stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>;
}

/** Горизонтальные полосы: продажи по категориям, маркам, источникам. */
function Bars({ rows, empty }: { rows: { name: string; value: number; note?: string }[]; empty: string }) {
  const max = Math.max(...rows.map((row) => Math.abs(row.value)), 1);
  if (!rows.length) return <p className="admin-muted">{empty}</p>;
  return <div className="admin-bars">{rows.map((row) => <div className="admin-bar-row" key={row.name}>
    <span className="admin-bar-name">{row.name}</span>
    <span className="admin-bar-track"><span className="admin-bar-fill" style={{ width: `${Math.max(2, (Math.abs(row.value) / max) * 100)}%` }} /></span>
    <span className="admin-bar-value">{rub(row.value)}{row.note ? ` · ${row.note}` : ""}</span>
  </div>)}</div>;
}

export async function OwnerDashboard({ period }: { period?: string }) {
  const data = await ownerDashboard(period);
  const { kpi, previous, plan, signals: s, limits } = data;
  const days = data.period.days;
  const source = `за ${data.period.label.toLowerCase()} (${new Date(data.range.from).toLocaleDateString("ru-RU")} — ${new Date(data.range.to).toLocaleDateString("ru-RU")}), сравнение с предыдущими ${days} днями`;
  const cards = [
    { key: "revenue", label: "Выручка", value: rub(kpi.revenue), trend: trend(kpi.revenue, previous.revenue), spark: data.spark.map((row) => row.revenue), note: "Журнал денег: выдача заказов и офлайн-продажи минус возвраты. Совпадает с разделом «Деньги».", href: "/admin/money" },
    { key: "orders", label: "Заказы", value: String(kpi.orders), trend: trend(kpi.orders, previous.orders), spark: data.spark.map((row) => row.orders), note: "Выданные заказы: дата выдачи в периоде (и позже возвращённые).", href: "/admin/orders" },
    { key: "check", label: "Средний чек", value: rub(kpi.check), trend: trend(kpi.check, previous.check), spark: [], note: "Поступления по заказам (детали и доставка) ÷ число выданных заказов. Офлайн-продажи не входят." },
    { key: "gross", label: "Валовая прибыль", value: rub(kpi.gross), trend: trend(kpi.gross, previous.gross), spark: [], note: `Выданные заказы: (цена − себестоимость) × количество, только позиции с известной себестоимостью${kpi.missing ? `; без себестоимости — ${kpi.missing} поз., прибыль неполная` : ""}.` },
    { key: "clients", label: "Новые клиенты", value: String(kpi.clients), trend: trend(kpi.clients, previous.clients), spark: data.spark.map((row) => row.clients), note: "Новые карточки клиентов в CRM: первый заказ, заявка или обращение.", href: "/admin/clients" },
    { key: "returns", label: "Возвраты", value: String(kpi.returns), trend: trend(kpi.returns, previous.returns), spark: [], note: `Заказы, переведённые в «Возврат» за период; возвращено денег: ${rub(kpi.refundSum)}.`, href: "/admin/returns" },
    { key: "stock", label: "Стоимость склада", value: rub(Number(data.stock.value)), trend: "оценка, не деньги", spark: [], note: `Остаток × цена продажи, ${data.stock.parts} позиций, ${data.stock.units} шт. По себестоимости: ${rub(Number(data.stock.cost))} (известна у ${data.stock.with_cost} поз.). На сегодня, без периода.`, href: "/admin/inventory" },
  ];
  const signalCards = [
    { key: "no_reply", value: s.no_reply, title: `Заказы без ответа дольше ${limits.replyHours} ч`, href: "/admin/orders" },
    { key: "queue", value: s.queue, title: "Очередь смены: обращения, контакты, готовые заказы", href: "/admin/requests?tab=queue" },
    { key: "consumables_out", value: s.consumables_out, title: "Ходовые расходники закончились (продавались, остаток 0)", href: "/admin/inventory?filter=consumables_out" },
    { key: "no_photo", value: s.no_photo, title: "Детали без фото", href: "/admin/inventory?filter=no_photo" },
    { key: "no_price", value: s.no_price, title: "Детали без цены", href: "/admin/inventory?filter=no_price" },
    { key: "no_ro", value: s.no_ro, title: "Детали без RO-названия", href: "/admin/inventory?filter=no_ro" },
    { key: "to_fill", value: s.to_fill, title: "Дозаполнить: нет OEM или характеристик", href: "/admin/inventory?filter=to_fill" },
    { key: "illiquid", value: s.illiquid, title: `Неликвид: не продаётся дольше ${limits.illiquidDays} дней`, href: "/admin/inventory?filter=illiquid" },
    { key: "transfer", value: s.transfer, title: "Ждём оплату переводом (подтверждены, ещё не выданы)", href: "/admin/orders" },
    { key: "idle_clients", value: s.idle_clients, title: `Клиенты без покупок дольше ${limits.clientIdleDays} дней${s.idle_sto ? `, из них СТО: ${s.idle_sto}` : ""}`, href: "/admin/clients" },
    { key: "donors_not_paid", value: s.donors_not_paid, title: `Доноры старше ${limits.donorDays} дней и не окупились`, href: "#payback" },
    { key: "rates", value: s.rates_age === null || s.rates_age > limits.ratesDays ? 1 : 0, title: s.rates_age === null ? "Курсы валют ещё не обновлялись" : `Курсы валют обновлены ${s.rates_age} дн. назад (порог ${limits.ratesDays})`, href: "/admin/settings" },
  ];
  const monthName = new Date(`${plan.month}-01T12:00:00Z`).toLocaleDateString("ru-RU", { month: "long", year: "numeric" });
  const maxMonth = Math.max(...data.months.map((row) => Math.max(row.revenue, row.revenue - row.expenses, 1)));
  const sales = data.split.sources.reduce((sum, row) => sum + row.revenue, 0);

  return <div className="admin-list" data-dashboard>
    <MarketplaceReminders />
    <nav aria-label="Период" className="admin-tabs">{[["7", "7 дней"], ["30", "30 дней"], ["90", "Квартал"], ["365", "Год"]].map(([id, label]) => <Link className={id === data.period.id ? "is-active" : ""} href={`/admin/dashboard?period=${id}`} key={id}>{label}</Link>)}</nav>
    <p className="admin-muted">Показатели {source}. Реальные деньги — журнал денег; стоимость склада — оценка того, что лежит на полках.</p>
    <div className="admin-grid">{cards.map((card) => <div className="admin-card admin-stat" data-kpi={card.key} key={card.key}>
      <small>{card.label}</small>
      <strong data-kpi-value>{card.value}</strong>
      <span className="admin-trend">{card.trend}</span>
      <Spark label={`${card.label} по периоду`} values={card.spark} />
      <p className="admin-muted admin-formula">{card.note}{card.href ? <> <Link href={card.href}>Открыть →</Link></> : null}</p>
    </div>)}</div>

    <section className="admin-card" data-plan>
      <h2>План на {monthName}</h2>
      {plan.plan === null ? <p className="admin-muted">План не задан. Впишите выручку на месяц — появятся «нужно в день», темп и прогноз.</p> : <div className="admin-grid">
        <div className="admin-stat"><small>План</small><strong>{rub(plan.plan)}</strong></div>
        <div className="admin-stat"><small>Факт с 1-го числа</small><strong data-plan-fact>{rub(plan.fact)}</strong><span className="admin-trend">{pct(plan.fact, plan.plan)} плана</span></div>
        <div className="admin-stat"><small>Нужно в день</small><strong>{rub(plan.perDay ?? 0)}</strong><span className="admin-muted">осталось дней: {plan.days - plan.day + 1}</span></div>
        <div className="admin-stat"><small>Темп и прогноз</small><strong>{rub(plan.forecast)}</strong><span className="admin-muted">в день сейчас {rub(plan.pace)}</span></div>
      </div>}
      <p className="admin-muted admin-formula">Факт — журнал денег с 1-го числа по Кишинёву. Нужно в день = (план − факт) ÷ оставшиеся дни, включая сегодня. Прогноз = средний факт в день × дней в месяце.</p>
      <PlanForm current={plan.plan} month={plan.month} />
    </section>

    <h2>Требует внимания</h2>
    <div className="admin-grid" data-signals>{signalCards.map((item) => <Link className={`admin-card admin-signal ${item.value ? "is-hot" : ""}`} data-signal={item.key} href={item.href} key={item.key}><strong>{item.key === "rates" ? (item.value ? "!" : "✓") : item.value}</strong><span>{item.title}</span></Link>)}</div>
    <p className="admin-muted admin-formula">Пороги сигналов меняются в «Настройках». Ошибки выгрузки на 999.md появятся здесь вместе с самой выгрузкой (П24) — сейчас её нет.</p>

    <section className="admin-card" data-months>
      <h2>Выручка и прибыль по месяцам</h2>
      <div className="admin-month-chart">{data.months.map((row) => <div className="admin-month" key={row.month} title={`${row.month}: выручка ${rub(row.revenue)}, расходы ${rub(row.expenses)}, прибыль ${rub(row.revenue - row.expenses)}`}>
        <span className="admin-month-bars"><span className="admin-month-revenue" style={{ height: `${Math.max(1, (Math.max(0, row.revenue) / maxMonth) * 100)}%` }} /><span className={`admin-month-profit ${row.revenue - row.expenses < 0 ? "is-loss" : ""}`} style={{ height: `${Math.max(1, (Math.abs(row.revenue - row.expenses) / maxMonth) * 100)}%` }} /></span>
        <small>{row.month.slice(5)}.{row.month.slice(2, 4)}</small>
      </div>)}</div>
      <p className="admin-muted admin-formula">Столбик слева — выручка (журнал денег), справа — прибыль = выручка − расходы месяца (раздел «Расходы»). Красный — убыток. Наведите на месяц — суммы.</p>
    </section>

    <div className="admin-grid admin-grid-wide">
      <section className="admin-card"><h2>Продажи по категориям</h2><Bars empty="Продаж за период нет." rows={data.split.categories.map((row) => ({ name: row.name, value: row.total }))} /><p className="admin-muted admin-formula">Журнал денег по деталям за период: продажи по заказам и офлайн, минус отмены и возвраты деталей. Возврат заказа целиком (без деталей) сюда не попадает.</p></section>
      <section className="admin-card"><h2>Продажи по маркам</h2><Bars empty="Продаж за период нет." rows={data.split.makes.map((row) => ({ name: row.name, value: row.total }))} /><p className="admin-muted admin-formula">Марка машины-донора детали. Новые детали без донора — «Без донора».</p></section>
      <section className="admin-card"><h2>Источники: выручка и возвраты</h2><Bars empty="Поступлений за период нет." rows={data.split.sources.map((row) => ({ name: row.source === "offline" ? "Офлайн-продажи" : sourceLabel(row.source), value: row.revenue - row.refunds, note: `${pct(row.revenue, sales)} · заказов ${row.orders}${row.refunds ? ` · возвраты ${rub(row.refunds)}` : ""}` }))} /><p className="admin-muted admin-formula">Журнал денег за период по источнику заказа; полоса — поступления минус возвраты.</p></section>
    </div>

    <section className="admin-card" data-profit>
      <h2>Прибыль за период</h2>
      <div className="admin-list">
        <div className="admin-row"><span>Выручка</span><strong>{rub(kpi.revenue)}</strong></div>
        {Object.entries(kpi.byCategory).filter(([, value]) => value).map(([id, value]) => <div className="admin-row" key={id}><span className="admin-muted">− {categoryLabel(id)}</span><span>{rub(value)}</span></div>)}
        <div className="admin-row"><span>Расходы всего</span><strong>{rub(kpi.expenses)}</strong></div>
        <div className="admin-row" data-profit-value><span>Прибыль</span><strong>{rub(kpi.profit)}</strong></div>
      </div>
      <p className="admin-muted admin-formula">Прибыль = выручка − расходы за период, как в разделе «Деньги». <Link href={`/admin/money?period=${data.period.id}`}>Открыть «Деньги» →</Link></p>
    </section>

    <section className="admin-card" data-payback id="payback">
      <h2>Окупаемость доноров</h2>
      {data.payback.length ? <div className="admin-table-scroll"><table className="admin-table"><thead><tr><th>Машина</th><th>Покупка</th><th>Вложено</th><th>Продано</th><th>Осталось</th><th>Окупился</th><th>Дней</th></tr></thead>
        <tbody>{data.payback.map((row) => <tr data-payback-row={row.id} key={row.id}><td>{row.title}</td><td>{row.purchase === null ? "не указана" : rub(row.purchase)}</td><td>{rub(row.invested)}</td><td>{rub(row.sold)}</td><td>{row.partsLeft} дет.</td><td>{row.invested ? (row.paid ? "да" : `нет, ещё ${rub(row.invested - row.sold)}`) : "нет данных"}</td><td>{row.days ?? "—"}</td></tr>)}</tbody></table></div> : <p className="admin-muted">Доноров нет.</p>}
      <p className="admin-muted admin-formula">Вложено — все расходы с привязкой к машине (покупка, разборка…). Продано — журнал денег по её деталям. Дней — с даты покупки (или с даты заведения машины, если покупка не указана). Как в карточке донора.</p>
    </section>

    <div className="admin-grid admin-grid-wide">
      <section className="admin-card" data-funnel><h2>Воронка по источникам</h2><div className="admin-table-scroll"><table className="admin-table"><thead><tr><th>Источник</th><th>Обращений</th><th>С заказом</th><th>Выдано</th></tr></thead><tbody>{data.crm.funnel.map((row) => <tr key={row.source}><td>{sourceLabel(row.source)}</td><td>{row.total}</td><td>{row.ordered} ({pct(row.ordered, row.total)})</td><td>{row.issued} ({pct(row.issued, row.total)})</td></tr>)}</tbody></table></div><p className="admin-muted admin-formula">Обращения, созданные за период (CRM).</p></section>
      <section className="admin-card"><h2>Воронка по операторам</h2><div className="admin-table-scroll"><table className="admin-table"><thead><tr><th>Кто ведёт</th><th>Обращений</th><th>С заказом</th><th>Выдано</th></tr></thead><tbody>{data.crm.operators.map((row) => <tr key={row.name}><td>{row.name}</td><td>{row.total}</td><td>{row.ordered}</td><td>{row.issued}</td></tr>)}</tbody></table></div><p className="admin-muted admin-formula">Ответственный в обращении.</p></section>
      <section className="admin-card"><h2>Первый ответ</h2><p className="admin-stat"><strong>{data.crm.firstAnswer ? `${data.crm.firstAnswer.median} мин` : "—"}</strong></p><p className="admin-muted admin-formula">Медиана рабочих минут (8:00–20:00) от создания обращения до первого действия сотрудника; обращений с ответом: {data.crm.firstAnswer?.count ?? 0}. Заказы с сайта не входят — у них свой счёт.</p></section>
      <section className="admin-card"><h2>Причины отказов</h2>{data.crm.refusals.length ? data.crm.refusals.map((row) => <div className="admin-row" key={row.refusal}><span>{row.refusal}</span><strong>{row.total}</strong></div>) : <p className="admin-muted">Отказов за период нет.</p>}</section>
      <section className="admin-card"><h2>Искали и не нашли</h2>{data.crm.misses.length ? data.crm.misses.map((row) => <div className="admin-row" key={row.query}><span>{row.query}</span><strong>{row.total}</strong></div>) : <p className="admin-muted">Пустых поисков за период нет.</p>}<p className="admin-muted admin-formula">Журнал поисков без результата на сайте (П5).</p></section>
      <section className="admin-card"><h2>Возраст остатков</h2>{data.crm.ages.map((row) => <div className="admin-row" key={row.bucket}><span>{row.bucket}</span><span>{row.parts} поз. · {rub(Number(row.value))}</span></div>)}<p className="admin-muted admin-formula">Детали в наличии по дате заведения; сумма — остаток × цена продажи (оценка).</p></section>
      <section className="admin-card"><h2>Полнота карточек</h2>{data.crm.completeness && [["Фото", data.crm.completeness.photo], ["OEM", data.crm.completeness.oem], ["Характеристики", data.crm.completeness.attrs], ["RO-название", data.crm.completeness.ro]].map(([title, value]) => <div className="admin-row" key={String(title)}><span>{title}</span><strong>{pct(Number(value), data.crm.completeness!.total)}</strong></div>)}<p className="admin-muted admin-formula">Доля видимых на сайте деталей ({data.crm.completeness?.total ?? 0}), у которых поле заполнено.</p></section>
    </div>
  </div>;
}
