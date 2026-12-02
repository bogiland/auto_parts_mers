"use client";
// Клиентский: карточка заказа — всё, что оператор делает с заказом, в одном месте, без перезагрузки.
// Версия заказа едет с каждым изменением — если заказ уже правил другой человек, сервер не даст перезаписать.

import Link from "@/components/ui/LocaleLink";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, FileDown, MessageSquare, Phone, Printer, Send, X } from "lucide-react";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { money, staffCall, waitingLabel, when } from "@/components/admin/staff-client";
import type { Photo } from "@/lib/photos";
import { sourceLabel } from "@/lib/crm-shared";

type Item = { productId: string; name: string; sku: string; quantity: number; unitPriceMdl: number; unitPriceRub: number | null; stock: number; returnRestricted: boolean; condition: string };
type History = { from: string; to: string; actor: string; comment: string; at: string };
type ReturnRow = { id: number; productName: string; decision: string; amountMdl: number; reason: string; actor: string; at: string };
export type OrderDetail = {
  id: number; number: number; token: string; status: string; createdAt: string; source: string; name: string;
  phoneMasked: string; address: string; comment: string; notes: string; deliveryTitle: string;
  deliveryMethod: string; paymentTitle: string; paymentMethod: string; deliveryCostMdl: number; deliveryCostAgreed: boolean; totalMdl: number;
  totalRub: number | null; againstAdvice: boolean; restricted: boolean; items: Item[]; history: History[];
  issuePhotos: Photo[]; receiptToken: string | null; receiptAt: string | null; stockWritten: boolean;
  cancelReason: string; waitingMinutes: number | null; version: number; next: string[];
  deliveryWay: string; deliveryAt: string; messageSentAt: string | null; messageSentStatus: string;
  origin: { caseId: number; inquiryId: number | null; need: string; source: string } | null;
};

type Option = { id: string; title: string; needsAddress?: boolean };
export type OrderCardProps = {
  id: number;
  statusLabels: Record<string, string>;
  deliveryMethods: Option[];
  paymentMethods: Option[];
  viberBase: string;
  telegramBase: string;
  onClose: () => void;
  onChanged: () => void;
};

const decisionLabels: Record<string, string> = { full: "Полный возврат", partial: "Частичный возврат", refused: "Отказ" };
const ways = [{ id: "minibus", label: "Маршрутка" }, { id: "own_car", label: "Наша машина" }, { id: "post", label: "Почта" }, { id: "other", label: "Другое" }];

/**
 * П13: кнопки статусов стоят на постоянных местах в одном и том же порядке. Недоступная кнопка
 * не исчезает, а гаснет — на месте «Отправлен» никогда не окажется «Отменён». Отмена и возврат —
 * отдельно, справа, и только с подтверждением и причиной.
 */
const rail = [
  { id: "confirmed", label: "Подтвердить" },
  { id: "ready", label: "Готов к выдаче" },
  { id: "shipped", label: "Отправлен" },
  { id: "issued", label: "Выдать + чек" },
] as const;

export function OrderCard({ id, statusLabels, deliveryMethods, paymentMethods, viberBase, telegramBase, onClose, onChanged }: OrderCardProps) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [returns, setReturns] = useState<ReturnRow[]>([]);
  const [message, setMessage] = useState<{ ru: string; ro: string }>({ ru: "", ro: "" });
  const [language, setLanguage] = useState<"ru" | "ro">("ru");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [copied, setCopied] = useState(false);
  const [ask, setAsk] = useState<null | "cancelled" | "returned" | "shipped">(null);
  const [comment, setComment] = useState("");
  const [opened, setOpened] = useState<string | null>(null);
  const [plan, setPlan] = useState({ way: "", cost: "", date: "", time: "" });
  // Двойной клик: второе нажатие приходит, пока первое ещё в пути, — его просто не отправляем.
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    try {
      const data = await staffCall<{ order: OrderDetail; returns: ReturnRow[]; message: { ru: string; ro: string } }>("orders", { action: "order-detail", id });
      setOrder(data.order);
      setReturns(data.returns ?? []);
      setMessage(data.message);
      setNotes(data.order.notes);
      const [date = "", time = ""] = (data.order.deliveryAt || "").split(" ");
      setPlan({ way: data.order.deliveryWay, cost: data.order.deliveryCostAgreed ? String(data.order.deliveryCostMdl) : "", date, time });
      setError("");
      return data.order;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось открыть заказ");
      return null;
    }
  }, [id]);

  // Номер клиента показывается сразу, без отдельного клика: сотрудник с доступом к заказам имеет на это право,
  // а сам показ по-прежнему идёт журналируемым действием «order-phone» (П1) — каждое открытие карточки в журнале.
  useEffect(() => {
    const frame = requestAnimationFrame(async () => {
      const loaded = await load();
      if (!loaded) return;
      try { setPhone((await staffCall<{ phone: string }>("orders", { action: "order-phone", id: loaded.id })).phone); } catch { setPhone(null); }
    });
    return () => cancelAnimationFrame(frame);
  }, [load]);

  async function run(body: Record<string, unknown>, success: string) {
    if (!order || inFlight.current) return false;
    inFlight.current = true;
    setBusy(true); setError(""); setNotice("");
    try {
      await staffCall("orders", { ...body, id: order.id, version: order.version });
      setNotice(success);
      await load();
      onChanged();
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось сохранить");
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (!order) return <div className="admin-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section aria-label="Заказ" className="admin-detail" role="dialog"><header><h2>Заказ</h2><button aria-label="Закрыть" onClick={onClose} type="button"><X size={22} /></button></header>{error ? <p className="admin-error" role="alert">{error}</p> : <p className="admin-muted">Открываем…</p>}</section>
  </div>;

  const tel = (phone ?? "").replace(/[^\d+]/g, "");
  const digits = tel.replace(/\D/g, "");
  const viberChat = viberBase || (tel ? `viber://chat?number=${encodeURIComponent(tel)}` : "");
  const telegramChat = telegramBase || (tel ? `https://t.me/+${digits}` : "");
  const goods = order.items.reduce((sum, item) => sum + item.unitPriceMdl * item.quantity, 0);
  const pickup = order.deliveryMethod === "pickup";
  const total = goods + order.deliveryCostMdl;
  const delivery = deliveryMethods.find((option) => option.id === order.deliveryMethod);
  const receiptUrl = order.receiptToken ? `${window.location.origin}/ru/receipt/${order.receiptToken}` : "";
  const text = message[language];
  // Текст уже содержит ссылку на чек (после «Выдать + чек»). Viber и Telegram открывают выбор чата, WhatsApp — сразу чат клиента.
  const send = {
    viber: `viber://forward?text=${encodeURIComponent(text)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(receiptUrl || `${window.location.origin}/ru/order/s/${order.token}`)}&text=${encodeURIComponent(text)}`,
    whatsapp: `https://wa.me/${digits}?text=${encodeURIComponent(text)}`,
  };
  const canGo = (status: string) => order.next.includes(status);
  const messageMarked = order.messageSentAt && order.messageSentStatus === order.status;

  function press(status: string) {
    if (status === "shipped") { setAsk("shipped"); return; }
    if (status === "issued") { void run({ action: "issue-receipt", from: order!.status }, "Выдан. Чек сформирован, ссылка — в тексте сообщения."); return; }
    void run({ action: "order-status", status, from: order!.status }, `Статус: ${statusLabels[status] ?? status}`);
  }

  return <div className="admin-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section aria-label={`Заказ № ${order.number}`} className="admin-detail" data-order-card={order.id} role="dialog">
      <header>
        <h2>Заказ № {order.number}</h2>
        <button aria-label="Закрыть" onClick={onClose} type="button"><X size={22} /></button>
      </header>

      <div className="admin-row">
        <span className="admin-chip" data-order-status={order.status} data-status={order.status}>{statusLabels[order.status] ?? order.status}</span>
        <span className="admin-muted">{when(order.createdAt)} · {order.source === "call" ? "по телефону" : order.source === "site" ? "с сайта" : sourceLabel(order.source)} · {order.deliveryTitle} · итого {money(total)}</span>
        {order.waitingMinutes !== null && order.waitingMinutes >= 30 && <span className="admin-chip admin-chip-alert">{waitingLabel(order.waitingMinutes)}</span>}
      </div>
      {/* П14: из какой заявки заказ — ссылкой на обращение. */}
      {order.origin && <p className="admin-note" data-order-origin={order.origin.caseId}>Из <Link href={`/admin/requests?case=${order.origin.caseId}`}>обращения № {order.origin.caseId}</Link>{order.origin.inquiryId ? ` · заявка с сайта № ${order.origin.inquiryId}` : ""} · {sourceLabel(order.origin.source)}: {order.origin.need}</p>}
      {notice && <p className="admin-success" role="status">{notice}</p>}
      {error && <p className="admin-error" role="alert">{error}</p>}

      {/* Первый экран: статусы, чек и сообщение клиенту. */}
      <div className="admin-card admin-sub-card" data-status-rail>
        <div className="admin-status-rail">
          {rail.map((step) => <button className="admin-button" data-rail={step.id} disabled={busy || !canGo(step.id)} key={step.id} onClick={() => press(step.id)} title={canGo(step.id) ? "" : step.id === "shipped" && pickup ? "Самовывоз — отправлять нечего" : "Из текущего статуса сюда перейти нельзя"} type="button">{step.label}</button>)}
          <span className="admin-status-rail-gap" />
          {order.status === "issued"
            ? <button className="admin-ghost-button" data-rail="returned" disabled={busy || !canGo("returned")} onClick={() => setAsk("returned")} type="button">Возврат…</button>
            : <button className="admin-ghost-button admin-danger" data-rail="cancelled" disabled={busy || !canGo("cancelled")} onClick={() => setAsk("cancelled")} type="button">Отменить…</button>}
        </div>
        {order.next.length === 0 && <p className="admin-muted">Заказ закрыт: {statusLabels[order.status]}. {order.cancelReason && `Причина: ${order.cancelReason}`}</p>}
        {order.status === "received" && <p className="admin-note">«Подтвердить» списывает остаток. Если деталей не хватает, заказ не подтвердится и покажет, сколько осталось.</p>}
        {ask && <div className="admin-confirm" data-confirm={ask} role="alertdialog">
          {ask === "shipped"
            ? <p><strong>Отметить заказ отправленным?</strong> {order.deliveryWay ? `${ways.find((way) => way.id === order.deliveryWay)?.label ?? ""}${order.deliveryAt ? `, ${order.deliveryAt}` : ""}.` : "Способ и дату доставки ещё не записали — это можно сделать ниже."} Отметка ставится только после того, как деталь действительно уехала.</p>
            : <><p><strong>{ask === "cancelled" ? "Отменить заказ?" : "Оформить возврат всего заказа?"}</strong> {order.stockWritten ? "Остаток вернётся на склад." : ""} {ask === "returned" ? "Выручка уменьшится отдельной строкой." : ""}</p>
                <label className="admin-field admin-field-wide">Причина (обязательно, останется в истории)<textarea autoFocus onChange={(event) => setComment(event.target.value)} rows={2} value={comment} /></label></>}
          <div className="admin-image-actions">
            <button className="admin-button" data-confirm-yes disabled={busy || (ask !== "shipped" && comment.trim().length < 3)} onClick={async () => { if (await run({ action: "order-status", status: ask, comment, from: order.status }, `Статус: ${statusLabels[ask]}`)) { setAsk(null); setComment(""); } }} type="button">{ask === "shipped" ? "Да, отправлено" : ask === "cancelled" ? "Да, отменить" : "Да, оформить возврат"}</button>
            <button className="admin-ghost-button" onClick={() => { setAsk(null); setComment(""); }} type="button">{ask === "cancelled" ? "Не отменять" : "Назад"}</button>
          </div>
        </div>}

        <div className="admin-receipt-line" data-receipt-block>
          {order.receiptToken
            ? <>
                <strong>Чек от {order.receiptAt ? when(order.receiptAt) : ""}</strong>
                <a className="admin-ghost-button" data-receipt-open href={`/receipt/${order.receiptToken}`} rel="noreferrer" target="_blank"><FileDown size={16} />Чек</a>
                <a className="admin-ghost-button" href={`/receipt/${order.receiptToken}?print=1`} rel="noreferrer" target="_blank"><Printer size={16} />Печать</a>
                <a className="admin-ghost-button" href={`/receipt/${order.receiptToken}?doc=invoice`} rel="noreferrer" target="_blank">Накладная</a>
              </>
            : order.status === "issued"
              ? <button className="admin-button" disabled={busy} onClick={async () => void (await run({ action: "receipt" }, "Чек сформирован"))} type="button">Сформировать чек</button>
              : <span className="admin-muted">Чек создаётся кнопкой «Выдать + чек».</span>}
        </div>

        <div className="admin-message-block" data-message-block>
          <div className="admin-tabs">
            <button className={language === "ru" ? "is-active" : ""} onClick={() => setLanguage("ru")} type="button">Русский</button>
            <button className={language === "ro" ? "is-active" : ""} onClick={() => setLanguage("ro")} type="button">Румынский</button>
          </div>
          <textarea aria-label="Сообщение клиенту" className="admin-message" data-message-text readOnly rows={3} value={text} />
          <div className="admin-image-actions">
            {/* Viber — в новой вкладке: переход по viber:// в этой вкладке без установленного Viber останавливает страницу. */}
            <a className="admin-ghost-button" data-send="viber" href={send.viber} onClick={() => setOpened("Viber")} rel="noreferrer" target="_blank"><MessageSquare size={16} />Viber</a>
            <a className="admin-ghost-button" data-send="telegram" href={send.telegram} onClick={() => setOpened("Telegram")} rel="noreferrer" target="_blank"><Send size={16} />Telegram</a>
            {digits && <a className="admin-ghost-button" data-send="whatsapp" href={send.whatsapp} onClick={() => setOpened("WhatsApp")} rel="noreferrer" target="_blank"><MessageSquare size={16} />WhatsApp</a>}
            <button className="admin-ghost-button" onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); } }} type="button">{copied ? <><Check size={16} />Скопировано</> : <><Copy size={16} />Скопировать</>}</button>
          </div>
          {messageMarked
            ? <p className="admin-muted" data-message-sent>Сообщение отправлено {when(order.messageSentAt!)}.</p>
            : opened && <p className="admin-note">Открыли {opened}. Сообщение ушло? <button className="admin-button" data-message-sent-yes disabled={busy} onClick={async () => { if (await run({ action: "message-sent" }, "Отмечено: сообщение отправлено")) setOpened(null); }} type="button">Да, отправлено</button></p>}
        </div>
      </div>

      <div className="admin-card admin-sub-card">
        <div className="admin-row">
          <div className="admin-tree-name"><strong>{order.name}</strong><small className="admin-muted" data-client-phone>{phone ?? order.phoneMasked}</small></div>
          {tel && <div className="admin-image-actions">
            <a className="admin-ghost-button" href={`tel:${tel}`}><Phone size={16} />Позвонить</a>
            {viberChat && <a className="admin-ghost-button" href={viberChat}><MessageSquare size={16} />Viber</a>}
            {telegramChat && <a className="admin-ghost-button" href={telegramChat} rel="noreferrer" target="_blank"><Send size={16} />Telegram</a>}
          </div>}
        </div>
        {order.comment && <p className="admin-note">Комментарий клиента: {order.comment}</p>}
      </div>

      <div className="admin-card admin-sub-card">
        <h3>Состав</h3>
        <div className="admin-list">
          {order.items.map((item) => <div className="admin-row" key={item.productId}>
            <div className="admin-tree-name">
              <Link href={`/products/${item.productId}`} target="_blank"><strong>{item.name}</strong></Link>
              <small className="admin-muted">{item.sku || "без артикула"}{item.condition ? ` · ${item.condition}` : ""} · {item.quantity} шт. × {money(item.unitPriceMdl)}</small>
            </div>
            <span className="admin-tree-count">
              {order.stockWritten ? <>остаток {item.stock} (списано {item.quantity})</> : <>остаток {item.stock} → {item.stock - item.quantity}</>}
            </span>
            {item.returnRestricted && <span className="admin-chip admin-chip-alert">без возврата</span>}
          </div>)}
        </div>
      </div>

      <div className="admin-card admin-sub-card" data-delivery-block>
        <h3>Получение и оплата</h3>
        <div className="admin-tabs">
          {deliveryMethods.map((option) => <button className={option.id === order.deliveryMethod ? "is-active" : ""} disabled={busy} key={option.id} onClick={async () => void (await run({ action: "delivery-method", method: option.id, address: order.address }, "Способ получения изменён"))} type="button">{option.title}</button>)}
        </div>
        {pickup
          ? <p className="admin-muted" data-pickup-free>Самовывоз: доставка 0 руб., согласовывать нечего. Итого {money(total)}.</p>
          : <>
              {delivery?.needsAddress && <label className="admin-field">Адрес доставки<input defaultValue={order.address} onBlur={async (event) => { if (event.target.value !== order.address) void (await run({ action: "delivery-method", method: order.deliveryMethod, address: event.target.value }, "Адрес сохранён")); }} /></label>}
              <p className="admin-muted">Тарифов по зонам нет: после разговора с клиентом выберите, как везём, и запишите стоимость, дату и время.</p>
              <div className="admin-tabs" role="radiogroup" aria-label="Как везём">{ways.map((way) => <button aria-checked={plan.way === way.id} className={plan.way === way.id ? "is-active" : ""} data-way={way.id} key={way.id} onClick={() => setPlan({ ...plan, way: way.id })} role="radio" type="button">{way.label}</button>)}</div>
              <div className="admin-form-grid">
                <label className="admin-field">Стоимость доставки, руб.<input min="0" name="deliveryCost" onChange={(event) => setPlan({ ...plan, cost: event.target.value })} type="number" value={plan.cost} /></label>
                <label className="admin-field">Дата<input name="deliveryDate" onChange={(event) => setPlan({ ...plan, date: event.target.value })} type="date" value={plan.date} /></label>
                <label className="admin-field">Время<input name="deliveryTime" onChange={(event) => setPlan({ ...plan, time: event.target.value })} type="time" value={plan.time} /></label>
                <div className="admin-field"><span>Итого с доставкой</span><strong>{money(goods + Number(plan.cost || 0))}</strong></div>
              </div>
              {!order.deliveryCostAgreed && <p className="admin-warning">Стоимость доставки ещё не согласована — в сообщении клиенту она «уточняется».</p>}
              <button className="admin-button" data-save-plan disabled={busy || !plan.way || plan.cost === "" || !plan.date} onClick={async () => void (await run({ action: "delivery-plan", way: plan.way, cost: Number(plan.cost), date: plan.date, time: plan.time }, "Доставка согласована"))} type="button">Сохранить доставку</button>
            </>}
        <div className="admin-tabs">
          {paymentMethods.map((option) => <button className={option.id === order.paymentMethod ? "is-active" : ""} disabled={busy} key={option.id} onClick={async () => void (await run({ action: "payment-method", method: option.id }, "Способ оплаты изменён"))} type="button">{option.title}</button>)}
        </div>
        {order.totalRub !== null && <small className="admin-muted">товары ≈ {order.totalRub.toLocaleString("ru-RU")} руб</small>}
        <label className="admin-field admin-field-check">
          <input checked={order.againstAdvice} disabled={busy} onChange={async (event) => void (await run({ action: "against-advice", value: event.target.checked }, "Отметка сохранена"))} type="checkbox" />
          Клиент выбрал вопреки рекомендации подборщика
        </label>
        {order.againstAdvice && <p className="admin-warning">По такому выбору возврата не будет — предупредите клиента до выдачи.</p>}
      </div>

      {order.receiptToken && <div className="admin-card admin-sub-card">
        <h3>Чек: ссылка и фискальный номер</h3>
        <p className="admin-muted">Чек сохранён в заказе — его можно открыть повторно. Публичная ссылка действует ограниченный срок; посторонний по ней видит чек без имени, телефона и адреса.</p>
        <div className="admin-image-actions">
          <button className="admin-ghost-button" disabled={busy} onClick={async () => { if (window.confirm("Отозвать ссылку на чек? Адрес перестанет открываться, сам чек останется в заказе.")) void (await run({ action: "receipt-revoke" }, "Ссылка отозвана")); }} type="button">Отозвать ссылку</button>
        </div>
        <label className="admin-field">Номер фискального чека, если он нужен бухгалтеру<input defaultValue="" onBlur={async (event) => { if (event.target.value.trim()) void (await run({ action: "fiscal-number", value: event.target.value }, "Номер фискального чека сохранён")); }} /></label>
        <p className="admin-note">Ссылка для отзыва: <a href="/reviews" target="_blank" rel="noreferrer">страница отзывов</a></p>
      </div>}

      <div className="admin-card admin-sub-card">
        <h3>Фото при выдаче</h3>
        <p className="admin-muted">Снимок детали в момент выдачи защищает и покупателя, и магазин при разборе возврата.</p>
        {order.issuePhotos.length > 0 && <div className="admin-gallery-grid">{order.issuePhotos.map((photo) => <figure className="admin-gallery-item" key={photo.src}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt="" decoding="async" height={160} loading="lazy" src={photo.src} width={160} />
        </figure>)}</div>}
        <ImagePicker label="Добавить фото выдачи" onChange={async (next) => { const src = Object.values(next)[0]; if (src) void (await run({ action: "issue-photos", photos: [...order.issuePhotos.map((photo) => ({ src: photo.src, closeup: photo.closeup })), { src, closeup: false }] }, "Фото добавлено")); }} presets={["part"]} value={{}} />
      </div>

      <div className="admin-card admin-sub-card">
        <h3>Внутренние заметки</h3>
        <textarea onChange={(event) => setNotes(event.target.value)} rows={3} value={notes} />
        <button className="admin-ghost-button" disabled={busy || notes === order.notes} onClick={async () => void (await run({ action: "order-notes", notes }, "Заметка сохранена"))} type="button">Сохранить заметку</button>
      </div>

      {returns.length > 0 && <div className="admin-card admin-sub-card">
        <h3>Возвраты по заказу</h3>
        <div className="admin-list">{returns.map((row) => <div className="admin-row" key={row.id}>
          <div className="admin-tree-name"><strong>{row.productName}</strong><small className="admin-muted">{decisionLabels[row.decision] ?? row.decision} · {money(row.amountMdl)} · {row.reason}</small></div>
          <span className="admin-muted">{row.actor} · {when(row.at)}</span>
        </div>)}</div>
      </div>}

      <div className="admin-card admin-sub-card">
        <h3>История</h3>
        <div className="admin-list">
          {order.history.map((entry, index) => <div className="admin-row" key={index}>
            <div className="admin-tree-name"><strong>{entry.from ? `${statusLabels[entry.from] ?? entry.from} → ` : ""}{statusLabels[entry.to] ?? entry.to}</strong>{entry.comment && <small className="admin-muted">{entry.comment}</small>}</div>
            <span className="admin-muted">{entry.actor} · {when(entry.at)}</span>
          </div>)}
          {!order.history.length && <p className="admin-muted">Записей пока нет.</p>}
        </div>
      </div>
    </section>
  </div>;
}
