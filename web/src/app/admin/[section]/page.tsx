import { CrmWorkspace } from "@/components/admin/crm/CrmWorkspace";
import { TelegramConnect } from "@/components/admin/TelegramConnect";
import { VacanciesAdmin } from "@/components/admin/VacanciesAdmin";
import { NewsAdmin } from "@/components/admin/NewsAdmin";
import { ReviewsAdmin } from "@/components/admin/ReviewsAdmin";
import { AdsAdmin } from "@/components/admin/AdsAdmin";
import { OwnerDashboard } from "@/components/admin/OwnerDashboard";
import { OperatorDashboard } from "@/components/admin/OperatorDashboard";
import Link from "@/components/ui/LocaleLink";
import { notFound, redirect } from "next/navigation";
import { MoneyOverview } from "@/components/admin/money/MoneyOverview";
import { ExpensesBoard } from "@/components/admin/money/ExpensesBoard";
import { currentRates, donorFinance, expenseCategories, listExpenses, priceRules } from "@/lib/money-db";
import { AdminAction } from "@/components/admin/AdminActions";
import { AdminSessionGuard } from "@/components/admin/AdminSessionGuard";
import { AdminShell } from "@/components/admin/AdminShell";
import { sections, type Section } from "@/components/admin/admin-sections";
import { RecordList } from "@/components/admin/RecordList";
import { CategoryTree } from "@/components/admin/reference/CategoryTree";
import { PartTypes } from "@/components/admin/reference/PartTypes";
import { VehicleTree } from "@/components/admin/reference/VehicleTree";
import { Brands } from "@/components/admin/reference/Brands";
import { categoryTree, flatCategories, listBrands, listPartTypes, vehicleTree } from "@/lib/reference-db";
import { OrderBoard } from "@/components/admin/orders/OrderBoard";
import { ReturnsBoard } from "@/components/admin/orders/ReturnsBoard";
import { PartsBoard } from "@/components/admin/parts/PartsBoard";
import { DonorsBoard } from "@/components/admin/parts/DonorsBoard";
import { SitePages } from "@/components/admin/pages/SitePages";
import { StaffAccess } from "@/components/admin/StaffAccess";
import { listOrderRows, listReturns, statusLabel } from "@/lib/orders-db";
import { listDonors, listPartsPage, locationSuggestions, partFilterCounts, partTypeUsage } from "@/lib/parts-db";
import { allPages, placements } from "@/lib/pages-db";
import { getSettings } from "@/lib/checkout-db";
import { requireStaff } from "@/lib/staff-auth";
import { adminCounts, listAudit, listCosts, listUsers } from "@/lib/staff-db";
import { listSearchMisses } from "@/lib/search-misses";
import { listAttrTemplates } from "@/lib/attributes-db";
import { one } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const amount = (value: unknown) => `${Number(value ?? 0).toLocaleString("ru-RU")} руб.`;
const referenceTabs = [{ id: "categories", label: "Категории" }, { id: "types", label: "Типы деталей" }, { id: "vehicles", label: "Марки и модели" }, { id: "brands", label: "Бренды" }] as const;

export default async function Page({ params, searchParams }: { params: Promise<{ section: string }>; searchParams: Promise<{ new?: string; tab?: string; add?: string; period?: string; q?: string; filter?: string; page?: string; case?: string; inquiry?: string }> }) {
  const { section } = await params;
  const query = await searchParams;
  const openNew = query.new === "1";
  const tab = referenceTabs.some((item) => item.id === query.tab) ? query.tab : "categories";
  const staff = await requireStaff();
  if (!(section in sections)) notFound();
  const id = section as Section;
  if ("owner" in sections[id] && staff.role !== "owner") notFound();
  // П13: экспорт — кнопкой в «Заказах»; старый адрес раздела продолжает работать и ведёт туда.
  if (id === "export") redirect("/admin/orders");
  // П14: «Заявки», «Обращения» и «Задачи» — один экран. Старые адреса работают и ведут туда.
  if (id === "applications") redirect(`/admin/requests${query.q ? `?q=${encodeURIComponent(query.q)}` : ""}`);
  if (id === "tasks") redirect("/admin/requests?tab=tasks");
  // П16: отклики — вкладка раздела «Вакансии»; отчёты — на дашборде (П17).
  if (id === "candidates") redirect("/admin/vacancies?tab=candidates");
  if (id === "reports") redirect("/admin/dashboard");
  // П11: счётчики разделов — одним запросом COUNT, а не тремя выборками по 200 строк на каждом разделе.
  const tally = await adminCounts();
  const counts = { orders: tally.orders, requests: tally.requests, applications: tally.applications, new: tally.received + tally.newRequests };
  // Часовой пояс читается один раз на страницу, а не на каждую из 200 дат журнала.
  const dateFormat = new Intl.DateTimeFormat("ru-RU", { dateStyle: "short", timeStyle: "short", timeZone: (await getSettings()).timezone });
  const when = (value: unknown) => dateFormat.format(new Date(String(value)));
  const settings = id === "settings" ? (await getSettings()) : null;
  const statusLabels = Object.fromEntries(["received", "confirmed", "ready", "shipped", "issued", "cancelled", "returned"].map((status) => [status, statusLabel(status)]));
  const withReference = ["inventory", "reference", "donors", "orders"].includes(id);
  const referenceFlat = withReference ? (await flatCategories()) : [];
  const partTypes = withReference ? (await listPartTypes()) : [];
  const referenceMakes = withReference ? (await vehicleTree()) : [];
  // Бренды нужны форме добавления детали: бренд — производитель, он отдельно от донора.
  const referenceBrands = withReference ? (await listBrands()).map(({ id, name }) => ({ id, name })) : [];
  return <AdminShell counts={counts} name={staff.name} role={staff.role} section={id}><AdminSessionGuard />
    {id === "dashboard" && (staff.role === "owner" ? <OwnerDashboard period={query.period} /> : <OperatorDashboard staffId={staff.id} />)}
    {id === "profile" && <div className="admin-card"><TelegramConnect /></div>}
    {id === "vacancies" && <VacanciesAdmin initialTab={query.tab === "candidates" ? "candidates" : "jobs"} warehouseHours={(await getSettings()).pickupHours} />}
    {id === "news" && <NewsAdmin />}
    {id === "advertising" && <AdsAdmin />}
    {id === "reviews" && <ReviewsAdmin />}
    {id === "orders" && <OrderBoard canExport={staff.role === "owner"} deliveryMethods={(await getSettings()).deliveryMethods} openNew={openNew} paymentMethods={(await getSettings()).paymentMethods} rows={(await listOrderRows())} statusLabels={statusLabels} telegramBase={(await getSettings()).messengers.telegram} viberBase={(await getSettings()).messengers.viber} />}
    {id === "clients" && <CrmWorkspace mode="clients" />}
    {/* П11: позиции заказа загружаются, когда заказ выбран в форме возврата, — а не все выданные заказы целиком при открытии раздела. */}
    {id === "returns" && <ReturnsBoard candidates={(await listOrderRows()).filter((row) => ["issued", "returned"].includes(row.status)).map((row) => ({ id: row.id, number: row.number, name: row.name, status: row.status }))} rows={(await listReturns())} />}
    {id === "requests" && <CrmWorkspace deliveryMethods={(await getSettings()).deliveryMethods.map(({ id: methodId, title, needsAddress }) => ({ id: methodId, title, needsAddress }))} initialCase={Number(query.case) || (query.inquiry ? (await one<{ id: number }>("SELECT id FROM crm_cases WHERE inquiry_id = $1", [Number(query.inquiry) || 0]))?.id ?? null : null)} initialQuery={query.q ?? ""} initialTab={query.tab === "tasks" || query.tab === "queue" ? query.tab : "cases"} mode="requests" openNew={openNew} />}
    {id === "requests" && <SearchMisses />}
    {/* Быстрой формы без фото больше нет: фото детали обязательно (П6). Деталь заводят мастером по шагам. */}
    {id === "inventory" && <><PartsBoard brands={referenceBrands.map(({ id, name }) => ({ id, name }))} categoryRefs={referenceFlat.map((node) => ({ id: node.id, parentId: node.parentId }))} templates={(await listAttrTemplates())} categories={referenceFlat.map((node) => ({ id: node.id, nameRu: node.nameRu, depth: node.depth }))} donors={(await listDonors())} locations={(await locationSuggestions())} makes={referenceMakes} openWizard={query.add === "1" || openNew} page={(await listPartsPage({ filter: query.filter, query: query.q, page: Number(query.page) || 1 }))} counts={(await partFilterCounts())} filter={query.filter ?? "all"} query={query.q ?? ""} typeUsage={(await partTypeUsage())} types={partTypes} rates={await currentRates()} priceRules={await priceRules()} owner={staff.role === "owner"} /></>}
    {id === "donors" && await (async () => {
      const donors = await listDonors();
      // П12: деньги по машине (вложено / продано / осталось) — только владельцу; оператор видит машины без сумм.
      const finance = staff.role === "owner" ? await donorFinance(donors.map((donor) => donor.id)) : null;
      const rates = await currentRates();
      return <DonorsBoard categories={[...expenseCategories]} donors={donors} finance={finance} makes={referenceMakes} rates={{ USD: rates.USD, EUR: rates.EUR, MDL: rates.MDL }} />;
    })()}
    {id === "expenses" && await (async () => {
      const [expenses, donors, rates] = await Promise.all([listExpenses(), listDonors(), currentRates()]);
      return <ExpensesBoard categories={[...expenseCategories]} donors={donors.map((donor) => ({ id: donor.id, title: [donor.make, donor.model, donor.generation, donor.year ?? ""].filter(Boolean).join(" ") }))} expenses={expenses} rates={{ USD: rates.USD, EUR: rates.EUR, MDL: rates.MDL }} />;
    })()}
    {id === "pages" && <SitePages pages={(await allPages())} placements={[...placements]} />}
    {id === "reference" && <><div className="admin-tabs">{referenceTabs.map((item) => <Link className={tab === item.id ? "is-active" : ""} href={`/admin/reference?tab=${item.id}`} key={item.id}>{item.label}</Link>)}</div>{tab === "categories" && <CategoryTree flat={referenceFlat} tree={(await categoryTree())} />}{tab === "types" && <PartTypes categories={referenceFlat} types={partTypes} />}{tab === "vehicles" && <VehicleTree makes={referenceMakes} />}{tab === "brands" && <Brands brands={(await listBrands())} />}</>}
    {id === "import" && <div className="admin-card"><h2>Обновление склада CSV</h2><p className="admin-muted">Одна строка на деталь: id,price,stock</p><AdminAction action="import" fields={{}} submitLabel="Импортировать"><label className="admin-field">Данные CSV<textarea name="csv" required rows={8} /></label></AdminAction></div>}
    {id === "money" && <MoneyOverview period={query.period} timezone={(await getSettings()).timezone} />}
    {id === "settings" && settings && <div className="admin-card"><h2>Контакты и условия магазина</h2><p className="admin-muted">Все цены — в рублях ПМР. Курсы ниже нужны для ввода цены в USD или EUR и для румынской версии.</p><AdminAction action="settings" fields={{}}><label className="admin-field">Название сайта в заголовках страниц<input defaultValue={(settings as { siteName?: string }).siteName ?? ""} maxLength={40} name="siteName" placeholder="Пусто — домен сайта" /></label><label className="admin-field">Телефон ПМР<input defaultValue={settings.phones.pmr} name="phonePmr" required type="tel" /></label><label className="admin-field">Телефон Молдова<input defaultValue={settings.phones.moldova} name="phoneMoldova" required type="tel" /></label><label className="admin-field">Адрес самовывоза<input defaultValue={settings.pickupAddress} name="pickupAddress" required /></label><label className="admin-field">Часы точки<input defaultValue={settings.pickupHours} name="pickupHours" required /></label><label className="admin-field">Часы оператора<input defaultValue={settings.operatorHours} name="operatorHours" required /></label><label className="admin-field">Срок возврата б/у детали, дней<input defaultValue={settings.returnDays} max="60" min="0" name="returnDays" type="number" /></label><fieldset className="admin-field admin-field-wide" data-stock-code-settings><legend>Код на складе (П25)</legend><input name="stockCodeForm" type="hidden" value="1" /><label className="admin-field">Шаблон кода, если поле оставили пустым<input defaultValue={(settings as { stockCode?: { template?: string } }).stockCode?.template ?? "{body}-{donor}-{n}"} maxLength={40} name="stockCodeTemplate" /></label><p className="admin-muted">{"{body}"} — кузов донора (W212), {"{donor}"} — номер машины на площадке (07), {"{n}"} — номер детали с этой машины (015). Пример: W212-07-015. Без донора: N-00-015.</p><label className="admin-field admin-field-check"><input defaultChecked={(settings as { stockCode?: { showOnSite?: boolean } }).stockCode?.showOnSite === true} name="stockCodeShow" type="checkbox" /> Показывать код на карточке сайта («Код: W212-07-015»). По умолчанию выключено</label></fieldset><fieldset className="admin-field admin-field-wide" data-retention-settings><legend>Хранение служебных записей</legend><label className="admin-field">Журнал событий и отправленные сообщения Telegram, дней<input defaultValue={(settings as { retention?: { eventsDays?: number } }).retention?.eventsDays ?? 90} max="3650" min="7" name="eventsDays" type="number" /></label><label className="admin-field">Уменьшенные копии картинок, дней<input defaultValue={(settings as { retention?: { imageCacheDays?: number } }).retention?.imageCacheDays ?? 30} max="3650" min="7" name="imageCacheDays" type="number" /></label><p className="admin-muted">Очистка раз в сутки. Журнал действий сотрудников не удаляется. Истёкшие входы удаляются сами.</p></fieldset><fieldset className="admin-field admin-field-wide"><legend>Курсы: рублей ПМР за единицу валюты</legend><p className="admin-muted">Покупатель видит только рубли ПМР. USD и EUR — для ввода цены в админке, MDL — для румынской версии. Обновлено: {settings.rates?.updatedAt ? new Date(settings.rates.updatedAt).toLocaleDateString("ru-RU") : "ещё не обновлялись — стоят стартовые значения"}.</p><div className="admin-form-grid"><label className="admin-field">USD<input defaultValue={settings.rates?.usd ?? ""} inputMode="decimal" name="rateUsd" placeholder="16,50" /></label><label className="admin-field">EUR<input defaultValue={settings.rates?.eur ?? ""} inputMode="decimal" name="rateEur" placeholder="18,71" /></label><label className="admin-field">MDL<input defaultValue={settings.rates?.mdl ?? ""} inputMode="decimal" name="rateMdl" placeholder="0,8414" /></label></div><p className="admin-muted">Курс для цен деталей: по нему цена, введённая в $, € или L, переводится в рубли. Ставьте курс, по которому сами купите валюту обратно, — тогда вы не теряете на обмене. Пусто — берётся курс выше.</p><div className="admin-form-grid"><label className="admin-field">USD для цен<input defaultValue={(settings as { priceRules?: { usd?: number } }).priceRules?.usd ?? ""} inputMode="decimal" name="priceRateUsd" placeholder={String(settings.rates?.usd ?? "")} /></label><label className="admin-field">EUR для цен<input defaultValue={(settings as { priceRules?: { eur?: number } }).priceRules?.eur ?? ""} inputMode="decimal" name="priceRateEur" placeholder={String(settings.rates?.eur ?? "")} /></label><label className="admin-field">MDL (леи) для цен<input defaultValue={(settings as { priceRules?: { mdl?: number } }).priceRules?.mdl ?? ""} inputMode="decimal" name="priceRateMdl" placeholder={String(settings.rates?.mdl ?? "")} /></label><label className="admin-field">Округлять цену вверх до, руб.<select defaultValue={String((settings as { priceRules?: { roundTo?: number } }).priceRules?.roundTo ?? 10)} name="priceRoundTo">{[1, 5, 10, 50, 100].map((step) => <option key={step} value={step}>{step}</option>)}</select></label></div></fieldset><fieldset className="admin-field admin-field-wide"><legend>Сигналы дашборда</legend><p className="admin-muted">Когда карточка на дашборде загорается.</p><div className="admin-form-grid">{([["replyHours", "Заказ без ответа, часов", 2], ["illiquidDays", "Неликвид: не продаётся, дней", 180], ["clientIdleDays", "Клиент без покупок, дней", 60], ["donorDays", "Донор не окупился за, дней", 180], ["ratesDays", "Курсы не обновлялись, дней", 30]] as const).map(([key, title, fallback]) => <label className="admin-field" key={key}>{title}<input defaultValue={(settings as { dashboard?: Record<string, number> }).dashboard?.[key] ?? fallback} inputMode="numeric" name={`limit_${key}`} /></label>)}</div></fieldset><label className="admin-field">Ссылка Viber (необязательно)<input defaultValue={settings.messengers.viber} name="viberUrl" placeholder="viber:// или https://" /></label><label className="admin-field">Ссылка Telegram (необязательно)<input defaultValue={settings.messengers.telegram} name="telegramUrl" placeholder="https://t.me/..." /></label>{(["whatsapp","instagram","youtube","messenger"] as const).map(key=><label className="admin-field" key={key}>{key}<input type="url" defaultValue={settings.socials[key]} name={`social_${key}`} placeholder="https://" /></label>)}<label className="admin-field admin-field-wide">Шапка чека<input defaultValue={settings.receipt.header} name="receiptHeader" /></label><label className="admin-field admin-field-wide">Реквизиты в чеке<textarea defaultValue={settings.receipt.requisites} name="receiptRequisites" rows={3} /></label><label className="admin-field admin-field-wide">Подпись в чеке<input defaultValue={settings.receipt.signature} name="receiptSignature" /></label><label className="admin-field admin-field-wide">Строка «Гарантия и возврат»<textarea defaultValue={settings.receipt.warranty} name="receiptWarranty" rows={3} /></label><label className="admin-field">Название второго документа<input defaultValue={settings.receipt.invoiceTitle} name="receiptInvoiceTitle" /></label><label className="admin-field">Номер фискального чека по умолчанию<input defaultValue={settings.receipt.fiscalNumber} name="receiptFiscalNumber" placeholder="Оставьте пустым, если не нужен" /></label></AdminAction><p className="admin-note">Фискальный чек и кассовый аппарат — отдельный вопрос к бухгалтеру по правилам ПМР. Сайт выдаёт товарный чек; поле для номера фискального чека есть в заказе и здесь.</p></div>}
    {id === "users" && <div className="admin-list"><StaffAccess /><div className="admin-card"><h2>Завести сотрудника отдельным логином</h2><p className="admin-muted">Нужно, если у человека нет кабинета на сайте. Пароль — не короче 12 символов.</p><AdminAction action="add-user" fields={{}}><label className="admin-field">Имя<input name="name" required /></label><label className="admin-field">Телефон<input name="phone" required type="tel" /></label><label className="admin-field">Пароль<input minLength={12} name="password" required type="password" /></label><label className="admin-field">Роль<select name="role"><option value="operator">Operator</option><option value="owner">Owner</option></select></label></AdminAction></div>{(await listUsers()).map((row) => <div className="admin-card" key={String(row.id)}><div className="admin-row"><strong>{row.name}</strong><span>{row.phone} · {row.role === "owner" ? "владелец" : "оператор"}{row.customer_id ? ` · кабинет № ${row.customer_id}` : " · отдельный логин"}</span></div><AdminAction action="role" fields={{ id: Number(row.id) }}><label className="admin-field">Роль<select defaultValue={String(row.role)} name="role"><option value="operator">Operator</option><option value="owner">Owner</option></select></label></AdminAction><AdminAction action="delete-user" fields={{ id: Number(row.id) }} submitLabel="Удалить сотрудника">{null}</AdminAction></div>)}</div>}
    {id === "journal" && <JournalList when={when} />}
    {id === "costs" && <RecordList empty="Деталей пока нет" rows={(await listCosts()).map((row) => ({ key: String(row.id), title: String(row.name), meta: `Цена ${amount(row.price_mdl)}`, search: `${row.id} ${row.name}`, content: <AdminAction action="cost" fields={{ id: String(row.id) }}><label className="admin-field">Себестоимость руб.<input defaultValue={row.cost_mdl === null ? "" : Number(row.cost_mdl)} min="0" name="cost" required type="number" /></label></AdminAction> }))} />}
  </AdminShell>;
}

/** П11: журнал читается один раз (раньше — дважды: для списка и для проверки «пусто»). */
async function JournalList({ when }: { when: (value: unknown) => string }) {
  const rows = await listAudit();
  return <div className="admin-list">{rows.map((row, index) => <div className="admin-card" key={index}><div className="admin-row"><strong>{row.actor_name} · {row.action}</strong><span className="admin-muted">{when(row.at)}</span></div>{row.details && <p className="admin-muted">{row.details}</p>}</div>)}{!rows.length && <div className="admin-card">Записей пока нет.</div>}</div>;
}

/**
 * Что искали на сайте и не нашли. Без телефонов и имён: только запрос, машина и время.
 * Это список того, что стоит завести на склад или на сайт, и подсказка для SEO.
 */
async function SearchMisses() {
  const misses = await listSearchMisses(50);
  return <section className="admin-card"><h2>Искали и не нашли</h2>
    {misses.length ? <table className="admin-table"><thead><tr><th>Запрос</th><th>Машина</th><th>Раз</th><th>Последний</th></tr></thead><tbody>
      {misses.map((miss) => <tr key={`${miss.query}-${miss.vehicle}`}><td>{miss.query}</td><td>{miss.vehicle || "—"}</td><td>{miss.hits}</td><td>{new Date(miss.last_at).toLocaleString("ru-RU", { timeZone: "Europe/Chisinau" })}</td></tr>)}
    </tbody></table> : <p className="admin-muted">Пустых поисков пока не было.</p>}
  </section>;
}
