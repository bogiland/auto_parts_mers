"use client";
// Клиентский: доска обращений живёт в браузере — поиск детали по мере ввода, панель обращения, перетаскивание.

import Link from "@/components/ui/LocaleLink";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { CrmCase, CrmClient, CrmEvent, CrmPart, CrmTask } from "@/lib/crm";
import { manualSources, queueLabels, sourceFilters, sourceLabel, stageLabels, type QueueItem, type QueueKind } from "@/lib/crm-shared";

const columns = [["new", "Новое"], ["working", "В работе"], ["offered", "Предложение отправлено"], ["waiting", "Ждём клиента"], ["issued", "Выдано"], ["refused", "Отказ"]] as const;
const reasons = ["нет на складе", "дорого", "купил в другом месте", "не отвечает", "не подошло"];
const queueOrder: QueueKind[] = ["no_reply", "overdue_task", "unassigned", "offer_silent", "order_ready", "part_arrived", "send_error"];
type Report = { sources: { source: string; total: number; issued: number }[]; refusals: { refusal: string; total: number }[]; clients: { total: number; sto: number }; repeat: { total: number } };
type Data = { clients: CrmClient[]; cases: CrmCase[]; tasks: CrmTask[]; queue: QueueItem[]; actor: { id: number; role: string }; report: Report | null };
type Detail = { client: CrmClient; events: CrmEvent[]; cases: CrmCase[]; orders: { id: number; status: string; total_mdl: number }[] };
type Found = { id: string; name: string; sku: string; priceMdl: number | null; stock: number };
type Lookup = { client: CrmClient; open: { id: number; need: string; stage: string }[] } | null;
type Method = { id: string; title: string; needsAddress?: boolean };

async function send(body: Record<string, unknown>) {
  const response = await fetch("/api/staff/crm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((data as { message?: string }).message ?? "Ошибка");
  return data as Record<string, unknown>;
}
const stamp = (value: string) => new Date(value).toLocaleString("ru-RU", { timeZone: "Europe/Chisinau", dateStyle: "short", timeStyle: "short" });
const nowMs = () => Date.now();
const elapsed = (value: string) => {
  const minutes = Math.max(0, Math.floor((nowMs() - new Date(value).getTime()) / 60000));
  return minutes < 60 ? `${minutes} мин` : minutes < 1440 ? `${Math.floor(minutes / 60)} ч ${minutes % 60} мин` : `${Math.floor(minutes / 1440)} дн`;
};
const workTime = (minutes: number | null) => minutes === null ? "" : minutes < 60 ? `${minutes} мин` : `${Math.floor(minutes / 60)} ч ${minutes % 60} мин`;
const money = (value: number | null) => value === null ? "цена по запросу" : `${value.toLocaleString("ru-RU")} руб.`;

/**
 * П14: поиск детали по мере ввода. Запрос уходит через 250 мс тишины, прошлый отменяется,
 * а старая выдача остаётся на месте, пока не придёт новая: список не мигает и не прыгает под курсором.
 */
function usePartSearch() {
  const [found, setFound] = useState<Found[]>([]);
  const [searching, setSearching] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const control = useRef<AbortController | null>(null);
  function search(text: string) {
    if (timer.current) clearTimeout(timer.current);
    const query = text.trim();
    if (query.length < 2) { control.current?.abort(); setFound([]); setSearching(false); return; }
    timer.current = setTimeout(async () => {
      control.current?.abort();
      const controller = new AbortController();
      control.current = controller;
      setSearching(true);
      try {
        const response = await fetch("/api/staff/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "search-parts", query }), signal: controller.signal });
        const data = await response.json() as { parts?: Found[] };
        if (!controller.signal.aborted) setFound(data.parts ?? []);
      } catch { /* отменённый запрос или сеть: оставляем прошлую выдачу */ }
      finally { if (!controller.signal.aborted) setSearching(false); }
    }, 250);
  }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); control.current?.abort(); }, []);
  return { found, searching, search, clear: () => setFound([]) };
}

function PartPicker({ label, chosen, onToggle, placeholder }: { label: string; chosen: string[]; onToggle: (part: Found) => void; placeholder: string }) {
  const { found, searching, search } = usePartSearch();
  return <div className="admin-field admin-field-wide" data-part-picker>
    <label className="admin-field">{label}<input autoComplete="off" data-part-search onChange={(event) => search(event.target.value)} placeholder={placeholder} /></label>
    {/* Высота выдачи зарезервирована: появление и смена результатов не сдвигают кнопки ниже. */}
    <div className="admin-crm-found" aria-busy={searching} aria-live="polite">
      {found.map((part) => <label className="admin-crm-found-row" data-found={part.id} key={part.id}>
        <input checked={chosen.includes(part.id)} onChange={() => onToggle(part)} type="checkbox" />
        <span>{part.name}<small className="admin-muted"> · {part.sku || "без артикула"} · {money(part.priceMdl)}{part.stock < 1 ? " · нет в наличии" : ""}</small></span>
      </label>)}
      {!found.length && <small className="admin-muted">{searching ? "Ищем…" : "Начните писать название, номер или машину — детали склада появятся здесь."}</small>}
    </div>
  </div>;
}

export function CrmWorkspace({ mode, openNew = false, initialTab = "cases", initialQuery = "", initialCase = null, deliveryMethods = [] }: {
  mode: "requests" | "clients" | "tasks" | "reports"; openNew?: boolean; initialTab?: "cases" | "queue" | "tasks"; initialQuery?: string; initialCase?: number | null;
  deliveryMethods?: Method[];
}) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [filter, setFilter] = useState("all");
  const [source, setSource] = useState("all");
  const [tab, setTab] = useState(mode === "tasks" ? "tasks" : initialTab);
  const [adding, setAdding] = useState(openNew);
  const router = useRouter();
  // «+ Обращение» на уже открытой странице приходит событием от AdminShell, а не сменой адреса.
  useEffect(() => {
    const open = (event: Event) => { if ((event as CustomEvent).detail === "requests") setAdding(true); };
    window.addEventListener("naa:quick-add", open);
    return () => window.removeEventListener("naa:quick-add", open);
  }, []);
  const closeAdding = () => { setAdding(false); if (openNew) router.replace("/admin/requests", { scroll: false }); };
  const [selectedId, setSelectedId] = useState<number | null>(initialCase);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [refusing, setRefusing] = useState<CrmCase | null>(null);

  async function load() {
    const response = await fetch("/api/staff/crm", { cache: "no-store" });
    if (!response.ok) throw new Error("Не удалось загрузить обращения.");
    setData(await response.json());
  }
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/staff/crm", { cache: "no-store", signal: controller.signal })
      .then(async (response) => { if (!response.ok) throw new Error("Не удалось загрузить обращения."); return response.json(); })
      .then(setData)
      .catch((reason) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Ошибка"); });
    return () => controller.abort();
  }, []);
  async function act(body: Record<string, unknown>) {
    setBusy(true); setError("");
    try { const result = await send(body); await load(); return result; }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Ошибка"); return null; }
    finally { setBusy(false); }
  }
  async function openClient(id: number) {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/staff/crm?client=${id}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message);
      setDetail(body);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Ошибка"); }
    finally { setBusy(false); }
  }
  async function change(item: CrmCase, stage: string) {
    if (stage === item.stage) return;
    if (stage === "refused") { setRefusing(item); return; }
    if (stage === "offered") { setError("«Предложение отправлено» ставится само, когда вы отметите отправку предложения."); return; }
    await act({ action: "stage", id: item.id, version: item.version, stage });
  }

  if (!data) return <div className="admin-card" role="status">{error || "Загружаем обращения…"}</div>;
  const selected = data.cases.find((item) => item.id === selectedId) ?? null;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Chisinau" }).format(new Date());
  const sameDay = (value: string, offset = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Chisinau" }).format(new Date(new Date(value).getTime() - offset * 86400000)) === today;
  const match = sourceFilters.find((item) => item.id === source)?.match ?? [];
  const text = query.trim().toLowerCase();
  const visible = data.cases.filter((item) =>
    (!text || `${item.id} ${item.name} ${item.phone} ${item.need}`.toLowerCase().includes(text))
    && (!match.length || (match as readonly string[]).includes(item.source))
    && (filter === "mine" ? item.owner_id === data.actor.id : filter === "nobody" ? item.owner_id === null && !item.order_id : filter === "overdue" ? data.tasks.some((task) => task.case_id === item.id && new Date(task.due_at) < new Date()) : true));
  const sourceCount = (id: string) => { const list = sourceFilters.find((item) => item.id === id)?.match ?? []; return list.length ? data.cases.filter((item) => (list as readonly string[]).includes(item.source)).length : data.cases.length; };

  function card(item: CrmCase) {
    return <article className="admin-card admin-crm-card min-w-0" data-case={item.id} draggable key={item.id} onDragStart={(event) => event.dataTransfer.setData("text/plain", String(item.id))}>
      {/* П14: карточка кликается целиком — вся она одна кнопка. */}
      <button className="admin-crm-card-button" data-case-open={item.id} onClick={() => setSelectedId(item.id)} type="button">
        <strong className="text-body">{item.name || item.phone} · № {item.id}</strong>
        <span className="text-body break-words">{item.need}</span>
        {item.parts.length > 0 && <span className="text-meta">Деталь: {item.parts.map((part) => part.name).join(", ")}</span>}
        <span className="text-meta">{sourceLabel(item.source)} · {stageLabels[item.stage]} · {item.owner_name ? `ведёт ${item.owner_name}` : "без ответственного"} · без движения {elapsed(item.updated_at)}</span>
        {item.order_id && <span className="text-meta">Заказ № {item.order_id + 1000}</span>}
        {item.next_task && <span className="text-meta">Задача: {item.next_task} · {stamp(item.due_at!)}</span>}
      </button>
    </article>;
  }
  const queueCount = data.queue.length;
  const taskCount = data.tasks.length;

  return <div className="flex flex-col gap-4 min-w-0" data-crm>
    {error && !selected && !adding && <p className="admin-card text-body" role="alert">{error}</p>}
    {mode === "requests" && <nav aria-label="Разделы обращений" className="admin-tabs" data-crm-tabs>
      <button className={tab === "cases" ? "is-active" : ""} data-tab="cases" onClick={() => setTab("cases")} type="button">Обращения <small>{data.cases.filter((item) => !["issued", "refused"].includes(item.stage)).length}</small></button>
      <button className={tab === "queue" ? "is-active" : ""} data-tab="queue" onClick={() => setTab("queue")} type="button">Очередь смены <small>{queueCount}</small></button>
      <button className={tab === "tasks" ? "is-active" : ""} data-tab="tasks" onClick={() => setTab("tasks")} type="button">Задачи <small>{taskCount}</small></button>
    </nav>}
    <div className="flex flex-wrap gap-2">
      <button className="admin-button" data-new-case onClick={() => { setAdding(true); setError(""); }} type="button">+ Обращение</button>
      <input aria-label="Поиск по обращениям" className="min-w-0 flex-1 rounded-ui border border-line p-3 text-body" onChange={(event) => setQuery(event.target.value)} placeholder="Номер, имя, телефон, что нужно" value={query} />
      {mode === "requests" && tab === "cases" && <select aria-label="Фильтр обращений" onChange={(event) => setFilter(event.target.value)} value={filter}><option value="all">Все</option><option value="mine">Мои</option><option value="nobody">Без ответственного</option><option value="overdue">Просрочено</option></select>}
    </div>
    {mode === "requests" && tab === "cases" && <div aria-label="Источник" className="admin-chips" data-source-filter role="group">
      {sourceFilters.map((item) => <button className={source === item.id ? "is-active" : ""} data-source={item.id} key={item.id} onClick={() => setSource(item.id)} type="button">{item.label}<small>{sourceCount(item.id)}</small></button>)}
    </div>}

    {mode === "requests" && tab === "cases" && <>
      <div className="hidden xl:grid grid-cols-6 gap-4 min-w-0">{columns.map(([id, label]) => <section className="min-w-0 flex flex-col gap-2" key={id} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const item = data.cases.find((row) => row.id === Number(event.dataTransfer.getData("text/plain"))); if (item) void change(item, id); }}>
        <h2 className="text-block font-bold">{label} · {visible.filter((item) => item.stage === id).length}</h2>
        {visible.filter((item) => item.stage === id).map(card)}
      </section>)}</div>
      <div className="flex flex-col gap-2 xl:hidden">{visible.map(card)}</div>
      {!visible.length && <p className="admin-card admin-muted">Обращений по этому фильтру нет.</p>}
    </>}

    {mode === "requests" && tab === "queue" && <div className="flex flex-col gap-4" data-queue>
      <p className="admin-muted">Сроки считаются в рабочих часах: с 8:00 до 20:00 по Кишинёву. Ночь не копится.</p>
      {queueOrder.map((kind) => { const rows = data.queue.filter((item) => item.kind === kind); return <section className="admin-card" data-queue-kind={kind} key={kind}>
        <h2 className="text-block font-bold">{queueLabels[kind]} · {rows.length}</h2>
        {rows.length ? <div className="admin-list">{rows.map((item) => <div className="admin-row" data-queue-item={item.key} key={item.key}>
          <div className="admin-tree-name"><strong>{item.title}</strong><small className="admin-muted">{[item.detail, item.workMinutes !== null ? `ждёт ${workTime(item.workMinutes)} рабочего времени` : ""].filter(Boolean).join(" · ")}</small></div>
          <div className="admin-image-actions">
            {item.caseId && <button className="admin-ghost-button" onClick={() => { setSelectedId(item.caseId); }} type="button">Открыть обращение</button>}
            {item.orderId && <Link className="admin-ghost-button" href={`/admin/orders?order=${item.orderId}`}>Заказ № {item.orderId + 1000}</Link>}
            {kind === "part_arrived" && <button className="admin-ghost-button" disabled={busy} onClick={() => void act({ action: "close-wait", id: Number(item.key.split(":")[1]) })} type="button">Сообщил клиенту</button>}
          </div>
        </div>)}</div> : <p className="admin-muted">Пусто.</p>}
      </section>; })}
    </div>}

    {(mode === "tasks" || (mode === "requests" && tab === "tasks")) && <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">{[["overdue", "Просрочено"], ["today", "Сегодня"], ["tomorrow", "Завтра"]].map(([id, label]) => <section className="flex flex-col gap-2 min-w-0" key={id}>
      <h2 className="text-block font-bold">{label}</h2>
      {data.tasks.filter((task) => id === "overdue" ? new Date(task.due_at) < new Date() && !sameDay(task.due_at) : sameDay(task.due_at, id === "tomorrow" ? 1 : 0)).map((task) => <article className="admin-card" key={task.id}>
        <strong>{task.title}</strong><p>{task.name} · {task.need}</p><p>{stamp(task.due_at)}</p>
        <div className="admin-image-actions"><button className="admin-ghost-button" disabled={busy} onClick={() => void act({ action: "done", id: task.id })} type="button">Выполнено</button><button className="admin-ghost-button" onClick={() => setSelectedId(task.case_id)} type="button">Открыть обращение</button></div>
      </article>)}
    </section>)}</div>}

    {mode === "clients" && <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">{data.clients.filter((client) => `${client.name} ${client.phone} ${client.tags}`.toLowerCase().includes(text)).map((client) => <button className="admin-card min-w-0 text-left" key={client.id} onClick={() => void openClient(client.id)} type="button"><strong className="text-block">{client.name || "Без имени"}</strong><p>{client.phone}</p><p>{client.kind === "sto" ? "СТО" : client.kind === "reseller" ? "Перекупщик" : "Частник"} · {client.tags}</p><p>Покупки: {client.purchases} руб. · заказов {client.orders}</p></button>)}</div>}
    {mode === "reports" && data.report && <div className="admin-card"><h2 className="text-block font-bold">Воронка по источникам</h2><table className="w-full text-body"><thead><tr><th>Источник</th><th>Обращения</th><th>Выдано</th><th>Конверсия</th></tr></thead><tbody>{data.report.sources.map((row) => <tr key={row.source}><td>{sourceLabel(row.source)}</td><td>{row.total}</td><td>{row.issued}</td><td>{row.total ? Math.round(row.issued / row.total * 100) : 0}%</td></tr>)}</tbody></table><p className="mt-4">Клиентов: {data.report.clients.total} · СТО: {data.report.clients.sto} · повторных покупателей: {data.report.repeat.total}</p><h2 className="text-block font-bold mt-4">Причины отказов</h2>{data.report.refusals.map((row) => <p key={row.refusal}>{row.refusal}: {row.total}</p>)}</div>}

    {adding && <NewCase busy={busy} error={error} onClose={closeAdding} onCreate={async (body) => { const result = await act({ action: "call", ...body }); if (result) { closeAdding(); setSelectedId(Number(result.id)); setTab("cases"); } }} onOpenCase={(id) => { closeAdding(); setSelectedId(id); }} />}
    {selected && <CasePanel act={act} busy={busy} deliveryMethods={deliveryMethods} error={error} item={selected} key={selected.id} onClient={() => void openClient(selected.client_id)} onClose={() => { setSelectedId(null); setError(""); }} onRefuse={() => setRefusing(selected)} onStage={(stage) => void change(selected, stage)} />}
    {refusing && <div className="admin-detail-backdrop"><section aria-label="Причина отказа" className="admin-detail" role="dialog"><header><h2>Причина отказа</h2><button onClick={() => setRefusing(null)} type="button">Закрыть</button></header>{error && <p className="admin-error" role="alert">{error}</p>}<form className="flex flex-col gap-4" onSubmit={async (event) => { event.preventDefault(); const reason = new FormData(event.currentTarget).get("refusal"); if (await act({ action: "stage", id: refusing.id, version: refusing.version, stage: "refused", refusal: reason })) setRefusing(null); }}><select name="refusal" required>{reasons.map((reason) => <option key={reason}>{reason}</option>)}</select><button className="admin-button" disabled={busy} type="submit">Сохранить отказ</button></form></section></div>}
    {detail && <ClientCard actor={data.actor} act={act} busy={busy} clients={data.clients} detail={detail} error={error} onClose={() => setDetail(null)} onOpenCase={(id) => { setDetail(null); setSelectedId(id); }} reload={() => void openClient(detail.client.id)} />}
  </div>;
}

/** Новое обращение: телефон ищет клиента, «Что нужно» сразу ищет детали склада. */
function NewCase({ busy, error, onClose, onCreate, onOpenCase }: { busy: boolean; error: string; onClose: () => void; onCreate: (body: Record<string, unknown>) => Promise<void>; onOpenCase: (id: number) => void }) {
  const [lookup, setLookup] = useState<Lookup>(null);
  const [name, setName] = useState("");
  const [chosen, setChosen] = useState<Found[]>([]);
  const [need, setNeed] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { found, searching, search } = usePartSearch();
  function phoneChanged(value: string) {
    if (timer.current) clearTimeout(timer.current);
    if (value.replace(/\D/g, "").length < 8) { setLookup(null); return; }
    timer.current = setTimeout(async () => {
      try {
        const response = await fetch(`/api/staff/crm?phone=${encodeURIComponent(value)}`, { cache: "no-store" });
        const body = await response.json() as Lookup;
        setLookup(body);
        if (body?.client.name) setName((current) => current || body.client.name);
      } catch { setLookup(null); }
    }, 300);
  }
  function toggle(part: Found) { setChosen((current) => current.some((item) => item.id === part.id) ? current.filter((item) => item.id !== part.id) : [...current, part]); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    await onCreate({ phone: form.phone, name, need, source: form.source, productIds: chosen.map((part) => part.id) });
  }
  return <div className="admin-detail-backdrop"><section aria-label="Новое обращение" className="admin-detail" role="dialog">
    <header><h2>Новое обращение</h2><button onClick={onClose} type="button">Закрыть</button></header>
    {error && <p className="admin-error" role="alert">{error}</p>}
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <label className="admin-field">Телефон<input autoFocus data-new-phone inputMode="tel" name="phone" onChange={(event) => phoneChanged(event.target.value)} required type="tel" /></label>
      {lookup && <div className="admin-card" data-client-found>
        <strong>{lookup.client.name || "Клиент без имени"}</strong> · заказов {lookup.client.orders} · покупки {lookup.client.purchases.toLocaleString("ru-RU")} руб.
        {lookup.open.map((item) => <button className="admin-link-button block" key={item.id} onClick={() => onOpenCase(item.id)} type="button">Уже открыто: № {item.id} · {item.need} · {stageLabels[item.stage]}</button>)}
      </div>}
      <label className="admin-field">Имя<input data-new-name onChange={(event) => setName(event.target.value)} value={name} /></label>
      <label className="admin-field">Что нужно<textarea data-new-need minLength={2} onChange={(event) => { setNeed(event.target.value); search(event.target.value); }} required rows={2} value={need} /></label>
      <div className="admin-crm-found" aria-busy={searching} aria-live="polite" data-need-found>
        {found.map((part) => <label className="admin-crm-found-row" data-found={part.id} key={part.id}><input checked={chosen.some((item) => item.id === part.id)} onChange={() => toggle(part)} type="checkbox" /><span>{part.name}<small className="admin-muted"> · {part.sku || "без артикула"} · {money(part.priceMdl)}{part.stock < 1 ? " · нет в наличии" : ""}</small></span></label>)}
        {!found.length && <small className="admin-muted">{searching ? "Ищем на складе…" : "Пока пишете, здесь появятся подходящие детали склада. Отметьте нужную."}</small>}
      </div>
      {chosen.length > 0 && <p className="admin-note" data-chosen>Выбрано: {chosen.map((part) => part.name).join(", ")}</p>}
      <label className="admin-field">Источник<select defaultValue="call" name="source">{manualSources.map((id) => <option key={id} value={id}>{sourceLabel(id)}</option>)}</select></label>
      <button className="admin-button" data-create-case disabled={busy} type="submit">Создать обращение</button>
    </form>
  </section></div>;
}

/** Панель обращения: детали, предложение клиенту, заказ — всё из одних данных, без повторного ввода. */
function CasePanel({ item, busy, error, act, onClose, onClient, onStage, onRefuse, deliveryMethods }: {
  item: CrmCase; busy: boolean; error: string; act: (body: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
  onClose: () => void; onClient: () => void; onStage: (stage: string) => void; onRefuse: () => void; deliveryMethods: Method[];
}) {
  const [opened, setOpened] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [delivery, setDelivery] = useState(deliveryMethods.find((method) => method.id === "pickup")?.id ?? deliveryMethods[0]?.id ?? "");
  const [address, setAddress] = useState("");
  const [created, setCreated] = useState<number | null>(null);
  const ids = item.parts.map((part) => part.id);
  const method = deliveryMethods.find((row) => row.id === delivery);
  const text = item.offer_text;
  const digits = item.phone.replace(/\D/g, "");
  const links = {
    viber: `viber://forward?text=${encodeURIComponent(text)}`,
    telegram: `https://t.me/share/url?url=&text=${encodeURIComponent(text)}`,
  };
  const chat = { viber: `viber://chat?number=%2B${digits}`, telegram: `https://t.me/+${digits}` };
  const total = item.parts.reduce((sum, part) => sum + (part.priceMdl ?? 0), 0);
  const unpriced = item.parts.some((part) => part.priceMdl === null);
  const orderOpen = item.order_id && !["cancelled", "returned"].includes(item.order_status ?? "");
  async function setParts(next: string[]) { await act({ action: "case-parts", caseId: item.id, ids: next }); }

  return <div className="admin-detail-backdrop"><section aria-label={`Обращение ${item.id}`} className="admin-detail" data-case-panel={item.id} role="dialog">
    <header><h2>Обращение № {item.id}</h2><button onClick={onClose} type="button">Закрыть</button></header>
    {error && <p className="admin-error" role="alert">{error}</p>}
    <p><strong>{item.name || "Без имени"}</strong> · <a href={`tel:${item.phone}`}>{item.phone}</a> · <button className="admin-link-button" onClick={onClient} type="button">карточка клиента</button></p>
    <p data-case-meta>{sourceLabel(item.source)}{item.inquiry_id ? ` · заявка с сайта № ${item.inquiry_id}` : ""} · {stageLabels[item.stage]} · {item.owner_name ? `ведёт ${item.owner_name}` : "без ответственного"}</p>
    <p className="text-body break-words">{item.need}</p>
    <div className="admin-image-actions">
      {item.owner_id === null && <button className="admin-button" data-take disabled={busy} onClick={() => void act({ action: "take", caseId: item.id, version: item.version })} type="button">Беру</button>}
      {item.stage === "new" && item.owner_id !== null && <button className="admin-ghost-button" disabled={busy} onClick={() => onStage("working")} type="button">В работу</button>}
      {!["waiting", "issued", "refused"].includes(item.stage) && <button className="admin-ghost-button" disabled={busy} onClick={() => onStage("waiting")} type="button">Ждём клиента</button>}
      {!["issued", "refused"].includes(item.stage) && <button className="admin-ghost-button" disabled={busy} onClick={onRefuse} type="button">Отказ</button>}
    </div>

    {Boolean(item.inquiry_photos?.length) && <section className="mt-4"><h3 className="text-block font-bold">Фотографии автомобиля</h3><div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-3">{item.inquiry_photos?.map((photo) => <a className="relative aspect-[4/3] min-w-0 overflow-hidden rounded-ui" href={`/api/staff/inquiry-photo/${photo.id}`} key={photo.id} rel="noreferrer" target="_blank"><Image alt={`Фото автомобиля ${photo.position}`} className="object-cover" fill sizes="(min-width: 768px) 25vw, 50vw" src={`/api/staff/inquiry-photo/${photo.id}`} unoptimized /></a>)}</div></section>}
    <h3 className="text-block font-bold mt-4">Детали</h3>
    {item.parts.length ? <ul className="admin-list" data-case-parts>{item.parts.map((part) => <li className="admin-row" data-case-part={part.id} key={part.id}>
      <span>{part.name}<small className="admin-muted"> · {part.sku || "без артикула"} · {money(part.priceMdl)}{part.stock < 1 ? " · нет в наличии" : ""}{part.hidden ? " · скрыта с сайта" : ""}</small></span>
      <button aria-label={`Убрать ${part.name}`} className="admin-ghost-button" disabled={busy || Boolean(orderOpen)} onClick={() => void setParts(ids.filter((id) => id !== part.id))} type="button">Убрать</button>
    </li>)}</ul> : <p className="admin-muted">Деталь ещё не выбрана.</p>}
    {!orderOpen && <PartPicker chosen={ids} label="Найти деталь на складе" onToggle={(part) => void setParts(ids.includes(part.id) ? ids.filter((id) => id !== part.id) : [...ids, part.id])} placeholder="Название, артикул, OEM или машина" />}

    <h3 className="text-block font-bold mt-4">Предложение клиенту</h3>
    <button className="admin-ghost-button" data-offer-prepare disabled={busy || !ids.length} onClick={() => { setOpened(""); void act({ action: "offer", caseId: item.id, ids }); }} type="button">{text ? "Обновить текст предложения" : "Подготовить предложение"}</button>
    {text && <div className="admin-message-block" data-offer>
      <textarea className="w-full mt-2 p-3" data-offer-text readOnly rows={6} value={text} />
      <div className="admin-image-actions">
        {/* Сообщение открывается в Viber или Telegram с готовым текстом; отправляет оператор сам. */}
        <a className="admin-ghost-button" data-offer-send="viber" href={links.viber} onClick={() => setOpened("viber")} rel="noreferrer" target="_blank">Viber</a>
        <a className="admin-ghost-button" data-offer-send="telegram" href={links.telegram} onClick={() => setOpened("telegram")} rel="noreferrer" target="_blank">Telegram</a>
        <button className="admin-ghost-button" onClick={() => { void navigator.clipboard?.writeText(text).catch(() => undefined); setOpened("other"); }} type="button">Скопировать</button>
      </div>
      <p className="admin-muted">Чат клиента: <a href={chat.viber}>Viber</a> · <a href={chat.telegram} rel="noreferrer" target="_blank">Telegram</a></p>
      {item.offer_sent_at
        ? <p className="admin-success" data-offer-sent>Отправлено {stamp(item.offer_sent_at)} · {sourceLabel(item.offer_channel)}</p>
        : opened && <div className="admin-confirm" data-offer-confirm><p>Предложение отправлено клиенту?</p><button className="admin-button" data-offer-sent-yes disabled={busy} onClick={async () => { if (await act({ action: "offer-sent", caseId: item.id, channel: opened, version: item.version })) setOpened(""); }} type="button">Да, отправил</button> <button className="admin-ghost-button" onClick={() => setOpened("")} type="button">Нет</button></div>}
    </div>}

    <h3 className="text-block font-bold mt-4">Заказ</h3>
    {orderOpen || created
      ? <Link className="admin-button" data-case-order href={`/admin/orders?order=${item.order_id ?? (created! - 1000)}`}>Открыть заказ № {(item.order_id ?? created! - 1000) + 1000}</Link>
      : <div className="flex flex-col gap-2" data-order-form>
        <p className="admin-muted">Клиент, детали и источник «{sourceLabel(item.source)}» подставятся из обращения.{item.parts.length ? ` Итого ${total.toLocaleString("ru-RU")} руб.${unpriced ? " У одной из деталей нет цены — сначала поставьте цену." : ""}` : ""}</p>
        {deliveryMethods.length > 0 && <label className="admin-field">Получение<select data-order-delivery onChange={(event) => setDelivery(event.target.value)} value={delivery}>{deliveryMethods.map((row) => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label>}
        {method?.needsAddress && <label className="admin-field">Адрес<input onChange={(event) => setAddress(event.target.value)} value={address} /></label>}
        <label className="admin-field admin-field-check"><input checked={confirmed} data-order-confirmed onChange={(event) => setConfirmed(event.target.checked)} type="checkbox" /><span>Цену и совместимость с машиной клиента проверил</span></label>
        <button className="admin-button" data-order-create disabled={busy || !ids.length || !confirmed || unpriced} onClick={async () => { const result = await act({ action: "order", caseId: item.id, version: item.version, ids, confirmed, deliveryMethod: delivery, address }); if (result?.number) setCreated(Number(result.number)); }} type="button">Создать заказ</button>
      </div>}

    <form className="flex flex-col gap-2 mt-4" onSubmit={async (event) => { event.preventDefault(); const form = event.currentTarget; const values = Object.fromEntries(new FormData(form)); if (await act({ action: "task", caseId: item.id, ...values, dueAt: new Date(String(values.dueAt)).toISOString() })) form.reset(); }}>
      <h3 className="text-block font-bold">Следующая задача</h3>
      <input className="p-3 rounded-ui" name="title" placeholder="Перезвонить" required />
      <input className="p-3 rounded-ui" name="dueAt" required type="datetime-local" />
      <button className="admin-ghost-button" disabled={busy} type="submit">Назначить себе</button>
    </form>
    <form className="flex flex-col gap-2 mt-4" onSubmit={async (event) => { event.preventDefault(); const form = event.currentTarget; if (await act({ action: "wait", caseId: item.id, ...Object.fromEntries(new FormData(form)) })) form.reset(); }}>
      <h3 className="text-block font-bold">Сообщить о поступлении</h3>
      <input className="p-3 rounded-ui" minLength={2} name="query" placeholder="Название детали" required />
      <button className="admin-ghost-button" disabled={busy} type="submit">Ждать поступления</button>
    </form>
  </section></div>;
}

function ClientCard({ detail, clients, actor, busy, error, act, onClose, onOpenCase, reload }: {
  detail: Detail; clients: CrmClient[]; actor: { id: number; role: string }; busy: boolean; error: string;
  act: (body: Record<string, unknown>) => Promise<Record<string, unknown> | null>; onClose: () => void; onOpenCase: (id: number) => void; reload: () => void;
}) {
  const digits = detail.client.phone.replace(/\D/g, "");
  return <div className="admin-detail-backdrop"><section aria-label="Карточка клиента" className="admin-detail" role="dialog">
    <header><h2>{detail.client.name || detail.client.phone}</h2><button onClick={onClose} type="button">Закрыть</button></header>
    {error && <p className="admin-error" role="alert">{error}</p>}
    <p><a href={`tel:${detail.client.phone}`}>{detail.client.phone}</a> · <a href={`viber://chat?number=%2B${digits}`}>Viber</a> · <a href={`https://t.me/+${digits}`} rel="noreferrer" target="_blank">Telegram</a> · <a href={`https://wa.me/${digits}`} rel="noreferrer" target="_blank">WhatsApp</a></p>
    <p>Покупки: {detail.client.purchases} руб.</p>
    <form className="flex flex-col gap-2 mt-4" key={detail.client.id} onSubmit={async (event) => { event.preventDefault(); if (await act({ action: "client", id: detail.client.id, ...Object.fromEntries(new FormData(event.currentTarget)) })) reload(); }}>
      {[["name", "Имя"], ["email", "Почта"], ["tags", "Теги"], ["vehicles", "Машины клиента"], ["notes", "Заметки"]].map(([key, label]) => <label className="admin-field" key={key}>{label}<textarea defaultValue={String(detail.client[key as keyof CrmClient] ?? "")} name={key} /></label>)}
      <label className="admin-field">Тип<select defaultValue={detail.client.kind} name="kind"><option value="private">Частник</option><option value="sto">СТО</option><option value="reseller">Перекупщик</option></select></label>
      <label className="admin-field">Скидка СТО, %<input defaultValue={detail.client.discount} max={100} min={0} name="discount" type="number" /></label>
      <button className="admin-button" disabled={busy} type="submit">Сохранить</button>
    </form>
    {actor.role === "owner" && <form className="flex gap-2 mt-4" onSubmit={async (event) => { event.preventDefault(); const to = Number(new FormData(event.currentTarget).get("to")); if (window.confirm("Объединить клиента, историю и обращения с выбранной карточкой?") && await act({ action: "merge", from: detail.client.id, to })) onClose(); }}><select className="min-w-0" name="to" required>{clients.filter((client) => client.id !== detail.client.id).map((client) => <option key={client.id} value={client.id}>{client.name} {client.phone}</option>)}</select><button disabled={busy} type="submit">Объединить</button></form>}
    <h3 className="text-block font-bold mt-4">Обращения и заказы</h3>
    {detail.cases.map((row) => <button className="block mt-2" key={row.id} onClick={() => onOpenCase(row.id)} type="button">№ {row.id} · {row.need} · {stageLabels[row.stage]}</button>)}
    {detail.orders.map((order) => <Link className="block mt-2" href={`/admin/orders?order=${order.id}`} key={order.id}>Заказ № {order.id + 1000} · {order.status} · {order.total_mdl} руб.</Link>)}
    <h3 className="text-block font-bold mt-4">Лента событий</h3>
    {detail.events.map((event) => <article className="border-b border-line py-3 min-w-0" key={event.id}><strong>{event.title}</strong><p className="text-meta">{event.actor} · {stamp(event.at)}</p><p className="text-body whitespace-pre-wrap break-words">{event.detail}</p></article>)}
  </section></div>;
}

export type { CrmPart };
