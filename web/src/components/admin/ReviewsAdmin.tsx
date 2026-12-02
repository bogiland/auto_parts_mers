"use client";
// Клиентский: модерация отзывов прямо в списке — кнопки на карточке, фильтр по статусу.

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";

type Review = { id: number; product_id: string; product_name: string; product_sku: string; name: string; phone: string; rating: number; body: string; photo: string; reply: string; status: string; created_at: string };
const statuses = [["pending", "На проверке"], ["published", "Опубликованы"], ["hidden", "Скрыты"], ["all", "Все"]] as const;
const label: Record<string, string> = { pending: "На проверке", published: "Опубликован", hidden: "Скрыт" };
const tone: Record<string, string> = { pending: "received", published: "issued", hidden: "closed" };

/**
 * П16: «Опубликовать / Скрыть» — прямо на карточке, статус виден сразу, фильтр «На проверке» открыт
 * по умолчанию. Вместо id детали (demo-part-2) — её название и артикул.
 */
export function ReviewsAdmin() {
  const [items, setItems] = useState<Review[]>([]);
  const [filter, setFilter] = useState<string>("pending");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const response = await fetch("/api/staff/reviews", { cache: "no-store" });
    if (response.ok) setItems((await response.json()).reviews); else setError("Не удалось загрузить отзывы.");
  }, []);
  useEffect(() => { const timer = setTimeout(() => void refresh(), 0); return () => clearTimeout(timer); }, [refresh]);
  async function moderate(item: Review, status: string, reply?: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/staff/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id, status, ...(reply === undefined ? {} : { reply }) }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message);
      setNotice(`Отзыв ${item.name}: ${status === "published" ? "опубликован — виден на сайте" : status === "hidden" ? "скрыт с сайта" : "сохранён"}.`);
      await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Ошибка"); }
    finally { setBusy(false); }
  }
  const visible = items.filter((item) => filter === "all" || item.status === filter);
  const count = (id: string) => (id === "all" ? items.length : items.filter((item) => item.status === id).length);
  return <div className="flex flex-col gap-4" data-reviews>
    <nav aria-label="Статус отзывов" className="admin-tabs">{statuses.map(([id, title]) => <button className={filter === id ? "is-active" : ""} data-review-filter={id} key={id} onClick={() => setFilter(id)} type="button">{title} <small>{count(id)}</small></button>)}</nav>
    {notice && <p className="admin-success" data-notice role="status">{notice}</p>}
    {error && <p className="admin-error" role="alert">{error}</p>}
    {!visible.length && <p className="admin-card admin-muted">{filter === "pending" ? "Новых отзывов на проверке нет." : "Отзывов нет."}</p>}
    {visible.map((item) => <article className="admin-card flex flex-col gap-2" data-review={item.id} key={item.id}>
      <div className="admin-row">
        <span className="admin-tree-name"><strong>{item.name} · {"★".repeat(item.rating)}{"☆".repeat(5 - item.rating)}</strong><small className="admin-muted">{item.product_id ? (item.product_name ? `${item.product_name}${item.product_sku ? ` · ${item.product_sku}` : ""}` : "деталь удалена") : "Отзыв о магазине"} · {new Date(item.created_at).toLocaleDateString("ru-RU")} · {item.phone}</small></span>
        <span className="admin-chip" data-review-status={item.status} data-status={tone[item.status]}>{label[item.status] ?? item.status}</span>
      </div>
      <p className="whitespace-pre-wrap">{item.body}</p>
      {item.photo && <Image alt="Фото к отзыву" className="rounded-ui object-contain" height={300} src={item.photo} unoptimized width={400} />}
      <div className="admin-image-actions">
        {item.status !== "published" && <button className="admin-button" data-publish={item.id} disabled={busy} onClick={() => void moderate(item, "published")} type="button">Опубликовать</button>}
        {item.status !== "hidden" && <button className="admin-ghost-button" data-hide={item.id} disabled={busy} onClick={() => void moderate(item, "hidden")} type="button">Скрыть</button>}
      </div>
      <form className="flex flex-col gap-2" onSubmit={(event) => { event.preventDefault(); void moderate(item, item.status, String(new FormData(event.currentTarget).get("reply") ?? "")); }}>
        <label className="admin-field">Ответ магазина<textarea defaultValue={item.reply} name="reply" rows={2} /></label>
        <button className="admin-ghost-button" disabled={busy} type="submit">Сохранить ответ</button>
      </form>
    </article>)}
  </div>;
}
