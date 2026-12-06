"use client";
import { useEffect, useState } from "react";
type Bundle = { ru: string; ro: string; photos: string[]; missingRate: boolean; marks: { platform: string; url: string; published_at: string; removed_at: string | null }[] };
export function MarketplacePanel({ id }: { id: string }) {
  const [opened, setOpened] = useState(false);
  const [platform, updatePlatform] = useState("999");
  const [currency, updateCurrency] = useState("MDL");
  const [lang, setLang] = useState<"ru" | "ro">("ru");
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [url, setUrl] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  function setPlatform(value: string) { setBundle(null); setNotice(""); updatePlatform(value); }
  function setCurrency(value: string) { setBundle(null); setNotice(""); updateCurrency(value); }
  async function call(action: string, signal?: AbortSignal) {
    const result = await fetch("/api/staff/marketplace", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, id, platform, currency, url }), signal });
    const data = await result.json();
    if (!result.ok) throw new Error(data.message || "Не удалось загрузить объявление");
    return data as Bundle;
  }
  useEffect(() => {
    if (!opened) return;
    const controller = new AbortController();
    call("bundle", controller.signal).then(data => { setBundle(data); setUrl(data.marks.find(mark => mark.platform === platform)?.url ?? ""); }, error => { if (!controller.signal.aborted) setNotice(error.message); });
    return () => controller.abort();
    // url is an editable field; loading depends only on the selected listing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, platform, currency, opened]);
  async function mark(action: string) {
    setBusy(true); setNotice("");
    try { setBundle(await call(action)); setNotice(action === "remove" ? "Отмечено как снятое" : "Отметка сохранена"); } catch (error) { setNotice((error as Error).message); } finally { setBusy(false); }
  }
  async function share() {
    if (!bundle) return;
    try {
      const files = await Promise.all(bundle.photos.map(async (src, index) => { const result = await fetch(src); if (!result.ok) throw new Error("Фото не загрузилось"); const blob = await result.blob(); return new File([blob], `photo-${index + 1}.${blob.type.split("/")[1] || "webp"}`, { type: blob.type }); }));
      if (navigator.canShare?.({ files })) await navigator.share({ files });
      else setNotice("Скачайте фото по ссылкам ниже");
    } catch (error) { if ((error as Error).name !== "AbortError") setNotice((error as Error).message); }
  }
  return <section className="admin-card"><button className="admin-btn" onClick={() => { setBundle(null); setNotice(""); setOpened(!opened); }} type="button">Объявление</button>{opened && <div className="admin-list">
    <div className="admin-form-grid"><label className="admin-field">Площадка<select value={platform} onChange={event => setPlatform(event.target.value)}><option value="999">999.md</option><option value="makler">makler.md</option></select></label><label className="admin-field">Валюта<select value={currency} onChange={event => setCurrency(event.target.value)}>{["MDL", "USD", "EUR"].map(value => <option key={value}>{value}</option>)}</select></label><label className="admin-field">Язык<select value={lang} onChange={event => setLang(event.target.value as "ru" | "ro")}><option value="ru">Русский</option><option value="ro">Română</option></select></label></div>
    {bundle ? <>{bundle.missingRate && <p className="admin-warning">Курс валюты не задан: цена по запросу.</p>}{lang === "ro" && !bundle.ro && <p className="admin-warning">Сначала заполните название RO и сохраните деталь.</p>}<textarea aria-label="Текст объявления" readOnly rows={12} value={bundle[lang]} /><button className="admin-btn" disabled={!bundle[lang]} onClick={async () => { try { await navigator.clipboard.writeText(bundle[lang]); setNotice("Текст скопирован"); } catch { setNotice("Выделите текст и скопируйте вручную"); } }} type="button">Скопировать текст</button>
    <div className="flex flex-wrap gap-4">{bundle.photos.map((src, index) => <a className="text-body text-accent underline" download href={src} key={src}>Скачать фото {index + 1}</a>)}</div>{bundle.photos.length > 0 && <button className="admin-btn" onClick={share} type="button">Поделиться фото</button>}{!bundle.photos.length && <p className="admin-muted">У детали пока нет фото.</p>}
    {bundle.marks.filter(mark => !mark.removed_at).map(mark => <p key={mark.platform}>Выставлено на {mark.platform}: {new Date(mark.published_at).toLocaleDateString("ru-RU")}{mark.url && <> · <a href={mark.url} rel="noopener noreferrer" target="_blank">Открыть объявление</a></>}</p>)}
    <label className="admin-field">Ссылка на объявление<input type="url" value={url} onChange={event => setUrl(event.target.value)} /></label><div className="flex flex-wrap gap-4"><button className="admin-btn" disabled={busy} onClick={() => mark("mark")} type="button">Выставлено на {platform}</button><button className="admin-btn" disabled={busy} onClick={() => mark("remove")} type="button">Объявление снято</button></div></> : <p>Загрузка…</p>}
    {notice && <p role="status">{notice}</p>}
  </div>}</section>;
}
