"use client";
// Клиентский компонент: кнопки «−1 продал» и «Где лежит» на странице детали по QR (П25).

import { useState } from "react";

import { staffCall } from "@/components/admin/staff-client";

export function PartQuickActions({ id, stock: initialStock, price, location: initialLocation }: { id: string; stock: number; price: number | null; location: string }) {
  const [stock, setStock] = useState(initialStock);
  const [location, setLocation] = useState(initialLocation);
  const [selling, setSelling] = useState(false);
  const [where, setWhere] = useState(false);
  const [amount, setAmount] = useState(price === null ? "" : String(price));
  const [draft, setDraft] = useState(initialLocation);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function sell() {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await staffCall<{ stock: number; amount: number }>("parts", { action: "sell-offline", id, money: { amount, currency: "RUB", rate: "" } });
      setStock(result.stock); setSelling(false);
      setNotice(`Продано за ${result.amount.toLocaleString("ru-RU")} руб. Остаток ${result.stock} шт. Отменить можно в списке деталей в течение 5 минут.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось списать"); }
    finally { setBusy(false); }
  }

  async function saveLocation() {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await staffCall<{ location: string }>("parts", { action: "part-location", id, location: draft });
      setLocation(result.location); setNotice("Место сохранено.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось сохранить место"); }
    finally { setBusy(false); }
  }

  return <div className="admin-qr-actions">
    <div className="admin-qr-buttons">
      <button className="admin-button admin-big-button" data-qr-sell disabled={busy || stock < 1} onClick={() => { setSelling(true); setWhere(false); }} type="button">−1 продал</button>
      <button className="admin-ghost-button admin-big-button" data-qr-where onClick={() => { setWhere(true); setSelling(false); }} type="button">Где лежит</button>
    </div>
    {stock < 1 && <p className="admin-muted">Остаток ноль — продавать нечего.</p>}
    {selling && <div className="admin-card" data-qr-sell-form>
      <label className="admin-field">Цена продажи, руб. ПМР<input autoFocus inputMode="numeric" onChange={(event) => setAmount(event.target.value)} value={amount} /></label>
      <div className="admin-qr-buttons">
        <button className="admin-button admin-big-button" data-qr-sell-confirm disabled={busy || !amount.trim()} onClick={() => void sell()} type="button">{busy ? "Списываем…" : "Подтвердить −1"}</button>
        <button className="admin-ghost-button" onClick={() => setSelling(false)} type="button">Отмена</button>
      </div>
    </div>}
    {where && <div className="admin-card" data-qr-where-panel>
      <p className="admin-qr-location" data-qr-location>{location || "Место не указано"}</p>
      <label className="admin-field">Поменять место<input onChange={(event) => setDraft(event.target.value)} placeholder="Стеллаж Б, полка 3" value={draft} /></label>
      <button className="admin-ghost-button" data-qr-location-save disabled={busy || draft === location} onClick={() => void saveLocation()} type="button">Сохранить место</button>
    </div>}
    {notice && <p className="admin-success" role="status">{notice}</p>}
    {error && <p className="admin-error" role="alert">{error}</p>}
  </div>;
}
