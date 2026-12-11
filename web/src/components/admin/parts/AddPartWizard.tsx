"use client";
// Клиентский: «+ Деталь» для телефона — шаги, камера, черновик в браузере и пересчёт цены до сохранения.

/**
 * П15: короткий путь — 4 экрана: Фото (+ донор) → Тип плиткой → Бренд → Цена → «Сохранить».
 * Обязательны только фото, тип, бренд и цена. Всё остальное (сторона, состояние, OEM, характеристики,
 * место, название) — в свёрнутом блоке «Дополнительно»; не заполнили — деталь попадёт в список
 * «Дозаполнить», сохранение это не блокирует. Категория ставится из типа (не от прошлой детали),
 * артикул выдаёт сервер, название с правильным родом собирается само. Черновик переживает перезагрузку.
 */

import Link from "@/components/ui/LocaleLink";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Plus, X } from "lucide-react";
import { staffCall } from "@/components/admin/staff-client";
import { MoneyInput, emptyMoney, moneyLine, moneyRub, type MoneyValue, type RatesView } from "@/components/admin/MoneyInput";
import type { PartType, VehicleMake } from "@/lib/reference-db";
import { nameHint, type AttrTemplate } from "@/lib/attributes";
import { partName } from "@/lib/part-naming";
import { AttributeFields, fieldsFor, type AttrDraft, type CategoryRef } from "./AttributeFields";
import { clearDraft, readDraftFields, readDraftPhotos, rememberBrand, writeDraftFields, writeDraftPhotos, type WizardDraft, type WizardPhoto } from "./wizard/draft";
import { DonorPicker, PhotoPicker, donorLabel, type WizardDonor } from "./wizard/PhotoStep";
import { BrandList, TypeTiles } from "./wizard/ChoiceSteps";
import { StockCodeField } from "./wizard/StockCodeField";

type Category = { id: string; nameRu: string; depth: number };
type Hint = { count: number; min: number; max: number; median: number } | null;

const conditions = [
  { id: "", label: "Не указано" },
  { id: "new", label: "Новая" },
  { id: "good", label: "Б/у, хорошее" },
  { id: "defect", label: "С дефектом" },
  { id: "parts", label: "На запчасти" },
];
const steps = ["Фото", "Тип", "Бренд", "Цена"];
const rub = (value: number) => `${value.toLocaleString("ru-RU")} руб.`;

function blank(keep: Partial<WizardDraft> = {}): WizardDraft {
  return {
    step: 0, donorId: "", typeId: "", brandId: "", money: emptyMoney(), onRequest: false, side: "", position: "", condition: "",
    oem: "", stock: "1", location: "", nameRu: "", nameRo: "", categoryId: "", categoryTouched: false, applicability: "", includes: "",
    conditionNote: "", crossText: "", attrs: {}, savedAt: 0, stockCode: "", ...keep,
  };
}

export function AddPartWizard({ donors, types, categories, makes, locations, typeUsage, onClose, templates = [], brands = [], categoryRefs = [], priceRules }: {
  donors: WizardDonor[]; types: PartType[]; categories: Category[]; makes: VehicleMake[]; locations: string[];
  typeUsage: Record<string, number>; onClose: () => void;
    templates?: AttrTemplate[]; brands?: { id: string; name: string }[]; categoryRefs?: CategoryRef[];
  /** Курс для цен деталей и шаг округления вверх: 120 $ по 16,80 = 2 016 → 2 020 руб. */
  priceRules: RatesView & { roundTo: number };
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<WizardDraft>(() => blank());
  const [photos, setPhotos] = useState<WizardPhoto[]>([]);
  const [restored, setRestored] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [donorList, setDonorList] = useState(donors);
  const [typeList, setTypeList] = useState(types);
  const [brandList, setBrandList] = useState(brands);
  const [hint, setHint] = useState<Hint>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ id: string; sku: string; stockCode: string; name: string; priceLine: string } | null>(null);
  const startedAt = useRef(0);

  // Черновик и последнее место на складе читаются после первой отрисовки: на сервере хранилища нет.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const fields = readDraftFields();
      const stored = fields ? await readDraftPhotos() : [];
      if (cancelled) return;
      if (fields && (fields.typeId || stored.length || fields.money.amount)) { setDraft(fields); setPhotos(stored); setRestored(fields.savedAt); }
      else {
        let location = "";
        try { location = window.localStorage.getItem("naa-admin-location") ?? ""; } catch { /* хранилище недоступно */ }
        setDraft((current) => ({ ...current, location }));
      }
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, []);
  useEffect(() => { if (ready) writeDraftFields({ ...draft, savedAt: Date.now() }); }, [draft, ready]);
  useEffect(() => { if (ready) void writeDraftPhotos(photos); }, [photos, ready]);

  const type = typeList.find((item) => item.id === draft.typeId) ?? null;
  const donor = donorList.find((item) => item.id === draft.donorId) ?? null;
  const update = (patch: Partial<WizardDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const go = (step: number) => update({ step });

  // Подсказка цены по проданным деталям того же типа.
  useEffect(() => {
    if (!draft.typeId) return;
    let cancelled = false;
    staffCall<{ hint: Hint }>("parts", { action: "price-hint", typeId: draft.typeId }).then((data) => { if (!cancelled) setHint(data.hint); }).catch(() => { if (!cancelled) setHint(null); });
    return () => { cancelled = true; };
  }, [draft.typeId]);

  const categoryId = draft.categoryTouched ? draft.categoryId : type?.categoryId ?? "";
  const fields = useMemo(() => fieldsFor(templates, categoryRefs, categoryId || null, draft.typeId || null), [templates, categoryRefs, categoryId, draft.typeId]);
  const autoName = useMemo(() => {
    if (!type) return "";
    const values = Object.fromEntries(Object.entries(draft.attrs).filter(([, value]) => value !== "").map(([key, value]) => [key, value === "true" ? true : value === "false" ? false : value]));
    return [nameHint(partName(type, draft.side, draft.position), fields, values), donor ? donorLabel(donor) : ""].filter(Boolean).join(" ");
  }, [type, draft.side, draft.position, draft.attrs, donor, fields]);
  const priceRub = moneyRub(draft.money, priceRules);
  const priceReady = draft.onRequest || priceRub !== null;
  const missing = [!photos.length && "фото", !draft.typeId && "тип", !draft.brandId && "бренд", !priceReady && "цена"].filter(Boolean) as string[];

  function pickType(id: string) {
    if (!startedAt.current) startedAt.current = performance.now();
    const next = typeList.find((item) => item.id === id);
    update({ typeId: id, side: "", position: "", includes: next?.assembly ? next.assemblyIncludes : "", step: 2 });
  }
  function pickBrand(id: string) { rememberBrand(id); update({ brandId: id, step: 3 }); }

  async function createDonor(input: { make: string; model: string; year: string; engine: string }) {
    setError("");
    try {
      const data = await staffCall<{ id: string }>("parts", { action: "save-donor", ...input });
      setDonorList((current) => [{ id: data.id, make: input.make, model: input.model, generation: "", year: input.year ? Number(input.year) : null, engine: input.engine, mileage: null, parts: 0 }, ...current]);
      update({ donorId: data.id });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось сохранить донора"); }
  }
  async function createType(name: string) {
    setBusy(true); setError("");
    try {
      const data = await staffCall<{ id: string; type: PartType }>("parts", { action: "quick-type", nameRu: name });
      setTypeList((current) => current.some((item) => item.id === data.id) ? current : [...current, data.type]);
      pickType(data.id);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось добавить тип"); }
    finally { setBusy(false); }
  }
  async function createBrand(name: string) {
    setBusy(true); setError("");
    try {
      const data = await staffCall<{ id: string; name: string }>("parts", { action: "quick-brand", name });
      setBrandList((current) => current.some((item) => item.id === data.id) ? current : [...current, { id: data.id, name: data.name }]);
      pickBrand(data.id);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось добавить бренд"); }
    finally { setBusy(false); }
  }

  async function save() {
    if (missing.length) { setError(`Не хватает: ${missing.join(", ")}.`); return; }
    setBusy(true); setError("");
    try {
      const data = await staffCall<{ id: string; sku: string; stockCode: string; name: string }>("parts", {
        action: "add-part", partTypeId: draft.typeId, side: draft.side, position: draft.position, donorId: draft.donorId, condition: draft.condition,
        money: draft.onRequest ? undefined : draft.money, priceOnRequest: draft.onRequest, stock: draft.stock, location: draft.location,
        // Название и категория уходят, только если их поправили руками: иначе сервер ставит их из типа.
        nameRu: draft.nameRu, nameRo: draft.nameRo, categoryId: draft.categoryTouched ? draft.categoryId : "",
        includes: draft.includes, applicability: draft.applicability, brandId: draft.brandId, oem: draft.oem, attrs: draft.attrs,
        crossNumbers: draft.crossText, conditionNote: draft.conditionNote, stockCode: draft.stockCode ?? "",
        photos: photos.map((photo) => ({ src: photo.src, preview: "", closeup: photo.closeup })),
      });
      try { window.localStorage.setItem("naa-admin-location", draft.location); } catch { /* хранилище недоступно */ }
      const priceLine = draft.onRequest ? "цена по запросу" : moneyLine(draft.money, priceRub);
      await clearDraft();
      setSaved({ ...data, priceLine });
      router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось сохранить деталь"); }
    finally { setBusy(false); }
  }

  /** «Ещё с этого донора»: донор, место и бренд остаются, сразу шаг «Тип». */
  function again() {
    setSaved(null); setPhotos([]); setHint(null); setError(""); setRestored(null);
    startedAt.current = performance.now();
    setDraft(blank({ donorId: draft.donorId, location: draft.location, brandId: draft.brandId, step: 1 }));
  }
  function discard() {
    if (!window.confirm("Удалить черновик и начать заново?")) return;
    void clearDraft();
    setPhotos([]); setRestored(null); setHint(null);
    setDraft(blank({ location: draft.location }));
  }

  if (saved) return <div className="admin-dialog-backdrop">
    <section aria-label="Деталь сохранена" className="admin-detail" data-part-saved={saved.id} role="dialog">
      <header><h2>Деталь сохранена</h2><button aria-label="Закрыть" onClick={onClose} type="button"><X size={22} /></button></header>
      <p className="admin-success" data-saved-name>{saved.name}</p>
      <p className="admin-success" data-saved-code>Код на складе: <strong>{saved.stockCode}</strong></p>
      <p className="admin-muted">Цена: {saved.priceLine}.</p>
      <div className="admin-image-actions">
        <a className="admin-button admin-big-button" data-print-label href={`/admin/labels?ids=${encodeURIComponent(saved.id)}`} rel="noreferrer" target="_blank">Печать бирки</a>
        {draft.donorId && <button className="admin-button admin-big-button" data-again onClick={again} type="button"><Plus size={18} />Ещё с этого донора</button>}
        <button className="admin-ghost-button" data-again-new onClick={() => { again(); setDraft((current) => ({ ...current, donorId: "", step: 0 })); }} type="button">Новая деталь</button>
        <Link className="admin-ghost-button" href={`/products/${saved.id}`} target="_blank">Открыть на сайте</Link>
        <button className="admin-ghost-button" onClick={onClose} type="button">Готово</button>
      </div>
    </section>
  </div>;

  const step = draft.step;
  return <div className="admin-dialog-backdrop">
    <section aria-label="Новая деталь" className="admin-detail admin-wizard" data-wizard-step={step} role="dialog">
      <header>
        <h2>Деталь · {steps[step]} · {step + 1} из {steps.length}</h2>
        <button aria-label="Закрыть" onClick={onClose} title="Введённое останется черновиком" type="button"><X size={22} /></button>
      </header>
      <ol className="admin-steps">{steps.map((label, index) => <li aria-current={index === step ? "step" : undefined} className={index <= step ? "is-done" : ""} key={label}><button disabled={index > step && !(index === 3 && draft.brandId) } onClick={() => go(index)} type="button">{label}</button></li>)}</ol>
      {restored !== null && <p className="admin-note" data-draft-restored>Восстановлен черновик от {new Date(restored).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}. <button className="admin-link-button" onClick={discard} type="button">Начать заново</button></p>}
      {donor && step > 0 && <p className="admin-muted" data-wizard-donor>Донор: {donorLabel(donor)}{draft.location ? ` · место ${draft.location}` : ""}</p>}

      {step === 0 && <div className="admin-step">
        <PhotoPicker onChange={setPhotos} photos={photos} />
        <DonorPicker donorId={draft.donorId} donors={donorList} makes={makes} onChange={(id) => update({ donorId: id })} onCreate={createDonor} />
      </div>}
      {step === 1 && <TypeTiles busy={busy} onCreate={createType} onPick={pickType} typeId={draft.typeId} types={typeList} usage={typeUsage} />}
      {step === 2 && <BrandList brandId={draft.brandId} brands={brandList} busy={busy} onCreate={createBrand} onPick={pickBrand} />}
      {step === 3 && <div className="admin-step" data-price-step>
        {type && <p className="admin-note" data-name-preview>В каталоге: <strong>{draft.nameRu || autoName}</strong></p>}
        <MoneyInput autoFocus disabled={draft.onRequest} label="Цена" name="price" onChange={(money: MoneyValue) => update({ money })} price={priceRules} rates={priceRules} required={!draft.onRequest} value={draft.money} />
        {hint
          ? <p className="admin-muted" data-price-hint>Такие продавали: {hint.count} шт., от {rub(hint.min)} до {rub(hint.max)}, обычно {rub(hint.median)}. <button className="admin-link-button" onClick={() => update({ money: { amount: String(hint.median), currency: "RUB", rate: "" }, onRequest: false })} type="button">Поставить {rub(hint.median)}</button></p>
          : draft.typeId ? <p className="admin-muted" data-price-hint>Продаж такого типа ещё не было — подсказки нет.</p> : null}
        <label className="admin-field admin-field-check"><input checked={draft.onRequest} onChange={(event) => update({ onRequest: event.target.checked })} type="checkbox" />Цена по запросу</label>
        <StockCodeField onChange={(stockCode) => update({ stockCode })} value={draft.stockCode ?? ""} />
        {!photos.length && <div className="admin-warning" data-need-photo><p>Нужно хотя бы одно фото детали.</p><PhotoPicker compact onChange={setPhotos} photos={photos} /></div>}
        {photos.length > 0 && <p className="admin-muted">Фото: {photos.length}. <button className="admin-link-button" onClick={() => go(0)} type="button">изменить</button></p>}

        <details className="admin-card admin-sub-card" data-extra>
          <summary>Дополнительно — сторона, состояние, OEM, место, характеристики. Можно дозаполнить потом с компьютера</summary>
          <div className="admin-form-grid">
            {type?.hasSide && <label className="admin-field">Сторона<select data-extra-side onChange={(event) => update({ side: event.target.value })} value={draft.side}><option value="">Не указана</option><option value="left">Левая</option><option value="right">Правая</option></select></label>}
            {type?.hasPosition && <label className="admin-field">Положение<select onChange={(event) => update({ position: event.target.value })} value={draft.position}><option value="">Не указано</option><option value="front">Перед</option><option value="rear">Зад</option></select></label>}
            <label className="admin-field">Состояние<select onChange={(event) => update({ condition: event.target.value })} value={draft.condition}>{conditions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
            <label className="admin-field">Номер OEM<input autoCapitalize="characters" data-extra-oem onChange={(event) => update({ oem: event.target.value })} placeholder="с таблички на детали" value={draft.oem} /></label>
            <label className="admin-field">Остаток<input inputMode="numeric" onChange={(event) => update({ stock: event.target.value })} value={draft.stock} /></label>
            <label className="admin-field">Место на складе<input list="wizard-locations" onChange={(event) => update({ location: event.target.value })} placeholder="Стеллаж Б, полка 3" value={draft.location} /></label>
            <label className="admin-field admin-field-wide">Название RU<input onChange={(event) => update({ nameRu: event.target.value })} placeholder={autoName} value={draft.nameRu} /></label>
            <label className="admin-field admin-field-wide">Название RO<input onChange={(event) => update({ nameRo: event.target.value })} placeholder={type?.nameRo ? "из справочника" : "у типа нет RO-названия"} value={draft.nameRo} /></label>
            <label className="admin-field">Категория<select onChange={(event) => update({ categoryId: event.target.value, categoryTouched: true })} value={categoryId}><option value="">Без категории</option>{categories.map((item) => <option key={item.id} value={item.id}>{"— ".repeat(Math.max(0, item.depth - 1))}{item.nameRu}</option>)}</select><span className="admin-note">{draft.categoryTouched ? "выбрана вручную" : "из типа детали"}</span></label>
            <label className="admin-field admin-field-wide">Применимость<input onChange={(event) => update({ applicability: event.target.value })} placeholder={donor ? donorLabel(donor) : ""} value={draft.applicability} /></label>
            {type?.assembly && <label className="admin-field admin-field-wide">Что входит в сборку<textarea onChange={(event) => update({ includes: event.target.value })} rows={2} value={draft.includes} /></label>}
            <label className="admin-field admin-field-wide">Состояние словами<input onChange={(event) => update({ conditionNote: event.target.value })} placeholder="скол на нижнем ухе, стекло целое" value={draft.conditionNote} /></label>
          </div>
          <datalist id="wizard-locations">{locations.map((item) => <option key={item} value={item} />)}</datalist>
          <AttributeFields onChange={(attrs: AttrDraft) => update({ attrs })} templates={fields} value={draft.attrs} />
          <label className="admin-field admin-field-wide">Кросс-номера<input onChange={(event) => update({ crossText: event.target.value })} placeholder="Brembo: P 50 011; Bosch: 0986494071" value={draft.crossText} /></label>
        </details>
        {type?.returnRestricted && <p className="admin-warning">Этот тип возврату не подлежит — отметка поставится сама.</p>}
      </div>}

      {error && <p className="admin-error" role="alert">{error}</p>}
      <footer className="admin-wizard-footer">
        <button className="admin-ghost-button" disabled={step === 0} onClick={() => go(Math.max(0, step - 1))} type="button"><ArrowLeft size={16} />Назад</button>
        {step === 0 && <button className="admin-button admin-big-button" data-next disabled={!photos.length} onClick={() => { if (!startedAt.current) startedAt.current = performance.now(); go(1); }} type="button">Дальше<ArrowRight size={16} /></button>}
        {(step === 1 || step === 2) && <button className="admin-ghost-button" data-next disabled={step === 1 ? !draft.typeId : !draft.brandId} onClick={() => go(step + 1)} type="button">Дальше<ArrowRight size={16} /></button>}
        {step === 3 && <button className="admin-button admin-big-button" data-save disabled={busy} onClick={save} type="button">{busy ? "Сохраняем…" : missing.length ? `Сохранить (нет: ${missing.join(", ")})` : "Сохранить"}</button>}
      </footer>
    </section>
  </div>;
}
