"use client";
// Клиентский: форма новости в панели — адрес из заголовка, местное время, поиск деталей и донора.

import { useCallback, useEffect, useRef, useState } from "react";
import { SingleImageField } from "@/components/admin/ImagePicker";
import { RecordPanel } from "@/components/admin/RecordPanel";
import { slugPreview } from "@/components/admin/reference/reference-client";

type Draft = { id: number; slug: string; title_ru: string; title_ro: string; body_ru: string; body_ro: string; image: string; inline_image: string; inline_caption: string; topic: string; published: boolean; published_at: string; product_ids: string[]; donor_id: string | null };
type Part = { id: string; name: string; sku: string };
type Donor = { id: string; make: string; model: string; generation: string; year: number | null };
// П31: тема по умолчанию «Статья»: с ней статью с привязанным донором можно опубликовать без трёх фото донора.
const topics = ["Статья", "Разбор машины", "Как выбрать деталь", "Ремонт и советы", "Новости магазина"];

/** Значение для datetime-local в МЕСТНОМ времени браузера (раньше бралось UTC — дата уезжала на 2 часа назад). */
function localInput(value: string | Date) {
  const date = new Date(value);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
const donorTitle = (donor: Donor) => [donor.make, donor.model, donor.generation, donor.year ? String(donor.year) : ""].filter(Boolean).join(" ");
const fresh = (): Draft => ({ id: 0, slug: "", title_ru: "", title_ro: "", body_ru: "", body_ro: "", image: "", inline_image: "", inline_caption: "", topic: topics[0]!, published: true, published_at: localInput(new Date()), product_ids: [], donor_id: null });

export function NewsAdmin() {
  const [list, setList] = useState<Draft[]>([]);
  const [role, setRole] = useState<"owner" | "operator">("owner");
  const [names, setNames] = useState<Record<string, Part>>({});
  const [donors, setDonors] = useState<Donor[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ text: string; href: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Part[]>([]);
  const typing = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/staff/news", { cache: "no-store" });
    if (!response.ok) { setError("Не удалось загрузить новости."); return; }
    const data = await response.json() as { articles: Draft[]; products: Part[]; donors: Donor[]; role: "owner" | "operator" };
    setList(data.articles); setDonors(data.donors); setRole(data.role);
    // П22: из карточки донора приходят с ?article=ID — сразу открываем заметку.
    const wanted = Number(new URLSearchParams(window.location.search).get("article"));
    const target = wanted ? data.articles.find((item) => item.id === wanted) : undefined;
    if (target) { setDraft({ ...target, inline_caption: target.inline_caption ?? "", donor_id: target.donor_id ?? null, published_at: localInput(target.published_at) }); setSlugTouched(true); window.history.replaceState(null, "", window.location.pathname); }
    setNames((current) => ({ ...current, ...Object.fromEntries(data.products.map((part) => [part.id, part])) }));
  }, []);
  useEffect(() => { const timer = setTimeout(() => void refresh(), 0); return () => clearTimeout(timer); }, [refresh]);

  function search(text: string) {
    if (typing.current) clearTimeout(typing.current);
    if (text.trim().length < 2) { setFound([]); return; }
    typing.current = setTimeout(async () => {
      const response = await fetch("/api/staff/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "search-parts", query: text }) });
      if (response.ok) setFound(((await response.json()) as { parts: Part[] }).parts ?? []);
    }, 250);
  }
  function open(next: Draft) { setDraft(next); setSlugTouched(Boolean(next.id)); setError(""); setFound([]); }

  async function save() {
    if (!draft) return;
    setBusy(true); setError(""); setNotice(null);
    try {
      const response = await fetch("/api/staff/news", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...draft, published_at: new Date(draft.published_at).toISOString() }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message);
      setNotice({ text: draft.published ? `Новость «${draft.title_ru}» опубликована` : `Новость «${draft.title_ru}» сохранена черновиком`, href: `/news/${body.slug}` });
      setDraft(null); await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Ошибка"); }
    finally { setBusy(false); }
  }

  return <div className="flex flex-col gap-4" data-news>
    {notice && <p className="admin-success" data-notice role="status">{notice.text}. Запись в журнале добавлена. <a href={notice.href} rel="noreferrer" target="_blank">Открыть на сайте →</a></p>}
    {error && !draft && <p className="admin-error" role="alert">{error}</p>}
    <div className="admin-row"><p className="admin-muted">{role === "owner" ? "Новости и статьи на сайте: разборы машин, советы, новости магазина." : "Заметки о машинах-донорах. Новая заметка создаётся кнопкой «Создать заметку» в карточке донора."}</p>{role === "owner" && <button className="admin-button" data-new-article onClick={() => open(fresh())} type="button">+ Новость</button>}</div>
    <div className="admin-list">{list.map((item) => <button className="admin-card admin-record admin-row" data-article={item.id} key={item.id} onClick={() => open({ ...item, inline_caption: item.inline_caption ?? "", donor_id: item.donor_id ?? null, published_at: localInput(item.published_at) })} type="button">
      <span className="admin-tree-name"><strong>{item.title_ru}</strong><small className="admin-muted">/news/{item.slug} · {item.topic} · {new Date(item.published_at).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })}</small></span>
      <span className="admin-chip" data-status={item.published ? "issued" : "received"}>{item.published ? "Опубликована" : "Черновик"}</span>
    </button>)}</div>

    {draft && <RecordPanel name="article" onClose={() => setDraft(null)} title={draft.id ? "Новость" : "Новая новость"} wide>
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <label className="admin-field">Заголовок RU<input data-field="title" onChange={(event) => setDraft({ ...draft, title_ru: event.target.value, slug: slugTouched ? draft.slug : slugPreview(event.target.value) })} required value={draft.title_ru} /></label>
        <label className="admin-field">Адрес страницы<input data-field="slug" onChange={(event) => { setSlugTouched(true); setDraft({ ...draft, slug: slugPreview(event.target.value) }); }} value={draft.slug} /><span className="admin-note">/news/{draft.slug || "…"} — собирается из заголовка транслитом</span></label>
        <label className="admin-field">Заголовок RO<input onChange={(event) => setDraft({ ...draft, title_ro: event.target.value })} value={draft.title_ro} /></label>
        <label className="admin-field">Текст RU<textarea data-field="body" onChange={(event) => setDraft({ ...draft, body_ru: event.target.value })} required rows={8} value={draft.body_ru} /><span className="admin-note">{draft.topic === "Разбор машины" && draft.donor_id ? "Первая строка собрана из полей донора. Допишите 2–3 предложения: в каком состоянии машина, что с неё уже снято. Таблица деталей с ценами, фото донора и ссылки на кузов добавятся на странице сами." : "Подзаголовок — строка с ## в начале."}</span></label>
        <label className="admin-field">Текст RO<textarea onChange={(event) => setDraft({ ...draft, body_ro: event.target.value })} rows={6} value={draft.body_ro} /></label>
        <label className="admin-field">Тема<select disabled={role !== "owner"} onChange={(event) => setDraft({ ...draft, topic: event.target.value })} value={draft.topic}>{topics.map((topic) => <option key={topic}>{topic}</option>)}</select></label>
        <label className="admin-field">Дата и время публикации (местное)<input data-field="date" onChange={(event) => setDraft({ ...draft, published_at: event.target.value })} required type="datetime-local" value={draft.published_at} /></label>
        <SingleImageField label="Обложка" onChange={(image) => setDraft({ ...draft, image })} preset="article" value={draft.image} />
        <SingleImageField label="Фото в тексте" onChange={(inline_image) => setDraft({ ...draft, inline_image })} preset="article" value={draft.inline_image} />
        <label className="admin-field">Подпись к фото в тексте<input data-field="caption" maxLength={200} onChange={(event) => setDraft({ ...draft, inline_caption: event.target.value })} placeholder="Фара после полировки" value={draft.inline_caption} /></label>
        <fieldset className="admin-field"><legend>Детали в статье</legend>
          {draft.product_ids.map((id) => <div className="admin-row" data-article-part={id} key={id}><span>{names[id]?.name ?? id}<small className="admin-muted"> · {names[id]?.sku ?? ""}</small></span><button className="admin-ghost-button" onClick={() => setDraft({ ...draft, product_ids: draft.product_ids.filter((item) => item !== id) })} type="button">Убрать</button></div>)}
          <input aria-label="Найти деталь" data-field="part-search" onChange={(event) => search(event.target.value)} placeholder="Найти деталь: название, артикул, машина" />
          <div className="admin-crm-found">{found.map((part) => <button className="admin-crm-found-row" data-found={part.id} disabled={draft.product_ids.includes(part.id)} key={part.id} onClick={() => { setNames({ ...names, [part.id]: part }); setDraft({ ...draft, product_ids: [...draft.product_ids, part.id] }); }} type="button">+ {part.name}<small className="admin-muted"> · {part.sku}</small></button>)}{!found.length && <small className="admin-muted">Начните писать — появятся детали склада.</small>}</div>
        </fieldset>
        <label className="admin-field">Машина-донор в статье<select data-field="donor" disabled={role !== "owner"} onChange={(event) => setDraft({ ...draft, donor_id: event.target.value || null })} value={draft.donor_id ?? ""}><option value="">Без донора</option>{donors.map((donor) => <option key={donor.id} value={donor.id}>{donorTitle(donor)}</option>)}</select></label>
        <label className="admin-field-check"><input checked={draft.published} data-field="published" onChange={(event) => setDraft({ ...draft, published: event.target.checked })} type="checkbox" /> Опубликовать на сайте</label>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <div className="admin-image-actions"><button className="admin-button" data-save-article disabled={busy} type="submit">{busy ? "Сохраняем…" : draft.published ? "Опубликовать" : "Сохранить черновик"}</button><button className="admin-ghost-button" onClick={() => setDraft(null)} type="button">Закрыть</button></div>
      </form>
    </RecordPanel>}
  </div>;
}
