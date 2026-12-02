"use client";
// Клиентский: места, баннеры и отчёт рекламы; форма баннера с черновиком в браузере и проверкой дат.

import { useCallback, useEffect, useState } from "react";
import { SingleImageField } from "@/components/admin/ImagePicker";
import { RecordPanel } from "@/components/admin/RecordPanel";

type Banner = { id: number; advertiser: string; phone: string; image: string; url: string; placement: string; start_at: string; end_at: string; price_mdl: number; enabled: boolean; report_token: string; views: number; clicks: number; views_month: number };
const places = [{ id: "home", label: "Главная", size: "1064 × 160" }, { id: "catalog", label: "Каталог", size: "1064 × 160" }, { id: "article", label: "Статья", size: "1064 × 160" }, { id: "footer", label: "Подвал", size: "1336 × 120" }, { id: "product", label: "Страница детали", size: "1064 × 160" }];
const draftKey = "naa-banner-draft-v1";
const day = 86_400_000;
const localDateTime = (value: string | Date) => { const date = new Date(value); const pad = (n: number) => String(n).padStart(2, "0"); return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`; };
const shortDate = (value: string) => new Date(value).toLocaleDateString("ru-RU");
const nowMs = () => Date.now();

/** Пересечение с другим включённым баннером того же места — та же проверка, что на сервере. */
function overlap(draft: Banner, items: Banner[]) {
  if (!draft.enabled || !draft.start_at || !draft.end_at) return null;
  const start = new Date(draft.start_at).getTime(), end = new Date(draft.end_at).getTime();
  return items.find((item) => item.id !== draft.id && item.enabled && item.placement === draft.placement && new Date(item.start_at).getTime() < end && new Date(item.end_at).getTime() > start) ?? null;
}

/**
 * П16: место подставляет цену и даты — начало сразу после последнего баннера на этом месте (или сейчас),
 * конец через 30 дней. «Включён» по умолчанию. Черновик формы живёт в браузере до сохранения.
 */
function forPlace(base: Banner, placement: string, items: Banner[], prices: Record<string, number | null>): Banner {
  const busyUntil = items.filter((item) => item.placement === placement && item.enabled && item.id !== base.id).reduce((max, item) => Math.max(max, new Date(item.end_at).getTime()), 0);
  const start = Math.max(nowMs(), busyUntil);
  return { ...base, placement, start_at: localDateTime(new Date(start)), end_at: localDateTime(new Date(start + 30 * day)), price_mdl: prices[placement] ?? base.price_mdl };
}

export function AdsAdmin() {
  const [tab, setTab] = useState<"places" | "banners" | "report">("banners");
  const [items, setItems] = useState<Banner[]>([]);
  const [paths, setPaths] = useState<Record<string, string | null>>({});
  const [prices, setPrices] = useState<Record<string, number | null>>({});
  const [draft, setDraft] = useState<Banner | null>(null);
  const [preview, setPreview] = useState<Banner | null>(null);
  const [device, setDevice] = useState<"desktop" | "tablet" | "phone">("desktop");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    const response = await fetch("/api/staff/ads", { cache: "no-store" });
    if (!response.ok) { setError("Не удалось загрузить рекламу."); return; }
    const data = await response.json();
    setItems(data.banners); setPaths(data.previewPaths); setPrices(data.prices);
  }, []);
  useEffect(() => { const timer = setTimeout(() => void refresh(), 0); return () => clearTimeout(timer); }, [refresh]);
  // Черновик нового баннера пишется на каждое изменение и подхватывается при следующем «+ Баннер».
  useEffect(() => { if (draft && !draft.id) { try { localStorage.setItem(draftKey, JSON.stringify(draft)); } catch { /* хранилище недоступно */ } } }, [draft]);

  function startNew() {
    setError(""); setNotice("");
    let saved: Banner | null = null;
    try { saved = JSON.parse(localStorage.getItem(draftKey) ?? "null") as Banner | null; } catch { saved = null; }
    if (saved && !saved.id && (saved.advertiser || saved.image || saved.url)) { setDraft(saved); setNotice("Восстановлен несохранённый черновик баннера."); return; }
    setDraft(forPlace({ id: 0, advertiser: "", phone: "", image: "", url: "", placement: "catalog", start_at: "", end_at: "", price_mdl: 0, enabled: true, report_token: "", views: 0, clicks: 0, views_month: 0 }, "catalog", items, prices));
  }
  async function save() {
    if (!draft) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/staff/ads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...draft, start_at: new Date(draft.start_at).toISOString(), end_at: new Date(draft.end_at).toISOString() }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message);
      try { localStorage.removeItem(draftKey); } catch { /* хранилище недоступно */ }
      setNotice(`Баннер «${draft.advertiser}» сохранён: ${places.find((place) => place.id === draft.placement)?.label}, ${shortDate(draft.start_at)} — ${shortDate(draft.end_at)}, ${draft.enabled ? "включён — виден на сайте в эти даты" : "выключен — на сайте не виден"}. Запись в журнале добавлена.`);
      setDraft(null); setTab("banners"); await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Ошибка"); }
    finally { setBusy(false); }
  }
  const conflict = draft ? overlap(draft, items) : null;

  return <div className="flex flex-col gap-4" data-ads>
    <nav aria-label="Реклама" className="admin-tabs">{([["banners", "Баннеры"], ["places", "Места и цены"], ["report", "Отчёт"]] as const).map(([id, title]) => <button className={tab === id ? "is-active" : ""} key={id} onClick={() => setTab(id)} type="button">{title}</button>)}</nav>
    {notice && <p className="admin-success" data-notice role="status">{notice}</p>}
    {error && !draft && <p className="admin-error" role="alert">{error}</p>}

    {tab === "places" && places.map((place) => {
      const live = items.find((item) => item.placement === place.id && item.enabled && new Date(item.start_at) <= new Date() && new Date(item.end_at) > new Date());
      return <article className="admin-card" key={place.id}><h2 className="text-block font-bold">{place.label}</h2><p>Изображение {place.size} · показов за 30 дней: {items.filter((item) => item.placement === place.id).reduce((sum, item) => sum + item.views_month, 0)}</p><p>{live ? `Занято до ${shortDate(live.end_at)}` : "Свободно"}</p>
        <form className="flex flex-wrap gap-2 mt-4" key={`${place.id}-${prices[place.id]}`} onSubmit={async (event) => { event.preventDefault(); const value = new FormData(event.currentTarget).get("price"); const response = await fetch("/api/staff/ads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "slot-price", placement: place.id, price: value }) }); if (response.ok) { setNotice(`Цена места «${place.label}» сохранена.`); await refresh(); } else setError("Не удалось сохранить цену."); }}><label className="admin-field">Цена за период, руб.<input defaultValue={prices[place.id] ?? ""} min="0" name="price" type="number" /></label><button className="admin-button" type="submit">Сохранить</button></form>
      </article>;
    })}

    {tab === "banners" && <>
      <div className="admin-row"><p className="admin-muted">Цена и даты подставляются из места: начало — сразу после текущего баннера, конец — через 30 дней.</p><button className="admin-button" data-new-banner onClick={startNew} type="button">+ Баннер</button></div>
      <div className="admin-list">{items.map((item) => <div className="admin-card admin-row" data-banner={item.id} key={item.id}>
        <span className="admin-tree-name"><strong>{item.advertiser}</strong><small className="admin-muted">{places.find((place) => place.id === item.placement)?.label} · {shortDate(item.start_at)} — {shortDate(item.end_at)} · {item.price_mdl.toLocaleString("ru-RU")} руб.</small></span>
        <span className="admin-chip" data-status={item.enabled && new Date(item.end_at) > new Date() ? "issued" : "closed"}>{!item.enabled ? "Выключен" : new Date(item.end_at) <= new Date() ? "Закончился" : new Date(item.start_at) > new Date() ? "Запланирован" : "Показывается"}</span>
        <div className="admin-image-actions"><button className="admin-ghost-button" onClick={() => { setError(""); setDraft({ ...item, start_at: localDateTime(item.start_at), end_at: localDateTime(item.end_at) }); }} type="button">Изменить</button><button className="admin-ghost-button" onClick={() => setPreview(item)} type="button">Как на сайте</button></div>
      </div>)}{!items.length && <p className="admin-card admin-muted">Баннеров пока нет.</p>}</div>
    </>}

    {tab === "report" && items.map((item) => <article className="admin-card" key={item.id}><h2>{item.advertiser}</h2><p>Показы: {item.views} · переходы: {item.clicks} · CTR: {item.views ? (item.clicks / item.views * 100).toFixed(2) : "0.00"}%</p><p>{shortDate(item.start_at)} — {shortDate(item.end_at)} · {item.price_mdl} руб.</p><a href={`/ad-report/${item.report_token}`} rel="noreferrer" target="_blank">Отчёт для рекламодателя</a></article>)}

    {draft && <RecordPanel name="banner" onClose={() => setDraft(null)} title={draft.id ? `Баннер · ${draft.advertiser}` : "Новый баннер"} wide>
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <label className="admin-field">Рекламодатель<input data-field="advertiser" onChange={(event) => setDraft({ ...draft, advertiser: event.target.value })} required value={draft.advertiser} /></label>
        <label className="admin-field">Телефон рекламодателя<input data-field="phone" onChange={(event) => setDraft({ ...draft, phone: event.target.value })} required type="tel" value={draft.phone} /></label>
        <label className="admin-field">Место<select data-field="placement" onChange={(event) => setDraft(forPlace(draft, event.target.value, items, prices))} value={draft.placement}>{places.map((place) => <option key={place.id} value={place.id}>{place.label} · {place.size}{prices[place.id] ? ` · ${prices[place.id]} руб.` : ""}</option>)}</select></label>
        <SingleImageField label={`Баннер · ${places.find((place) => place.id === draft.placement)?.size}`} onChange={(image) => setDraft({ ...draft, image })} preset={draft.placement === "footer" ? "footer-banner" : "catalog-banner"} value={draft.image} />
        <label className="admin-field">Ссылка<input data-field="url" onChange={(event) => setDraft({ ...draft, url: event.target.value })} placeholder="https://" required type="url" value={draft.url} /></label>
        <div className="admin-form-grid">
          <label className="admin-field">Начало<input data-field="start" onChange={(event) => setDraft({ ...draft, start_at: event.target.value })} required type="datetime-local" value={draft.start_at} /></label>
          <label className="admin-field">Конец<input data-field="end" onChange={(event) => setDraft({ ...draft, end_at: event.target.value })} required type="datetime-local" value={draft.end_at} /></label>
          <label className="admin-field">Цена периода, руб.<input data-field="price" min="0" onChange={(event) => setDraft({ ...draft, price_mdl: Number(event.target.value) })} type="number" value={draft.price_mdl} /></label>
        </div>
        {conflict && <p className="admin-warning" data-overlap role="alert">Пересекается с баннером «{conflict.advertiser}» ({shortDate(conflict.start_at)} — {shortDate(conflict.end_at)}). Сдвиньте даты или выключите один из баннеров.</p>}
        <label className="admin-field-check"><input checked={draft.enabled} data-field="enabled" onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })} type="checkbox" /> Включён</label>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <div className="admin-image-actions"><button className="admin-button" data-save-banner disabled={busy || Boolean(conflict)} type="submit">{busy ? "Сохраняем…" : "Сохранить"}</button><button className="admin-ghost-button" onClick={() => setDraft(null)} type="button">Закрыть</button></div>
        {!draft.id && <p className="admin-muted">Закрыли форму — введённое останется черновиком до сохранения.</p>}
      </form>
    </RecordPanel>}

    {preview && <RecordPanel name="banner-preview" onClose={() => setPreview(null)} title={`Как на сайте · ${preview.advertiser}`} wide>
      <div className="admin-tabs">{([["desktop", "Компьютер"], ["tablet", "Планшет"], ["phone", "Телефон"]] as const).map(([id, title]) => <button className={device === id ? "is-active" : ""} key={id} onClick={() => setDevice(id)} type="button">{title}</button>)}</div>
      {paths[preview.placement] ? <iframe className={`w-full border border-line ${device === "phone" ? "max-w-sm" : device === "tablet" ? "max-w-2xl" : ""}`} src={`${paths[preview.placement]}?preview_ad=${preview.id}`} style={{ height: "70vh" }} title="Предпросмотр рекламы" /> : <p>Для предпросмотра сначала опубликуйте статью или добавьте деталь.</p>}
      <p className="admin-muted">Предпросмотр не учитывается в показах.</p>
    </RecordPanel>}
  </div>;
}
