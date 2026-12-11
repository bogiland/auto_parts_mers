"use client";
// Доноры: машины, с которых снимают детали. У каждой своя страница на сайте со списком доступных деталей.

import Link from "@/components/ui/LocaleLink";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ExternalLink, Eye, EyeOff, FileText, Pencil, Plus, Trash, X, Printer } from "lucide-react";
import { ImagePicker } from "@/components/admin/ImagePicker";
import { money, staffCall, when } from "@/components/admin/staff-client";
import { MoneyInput, emptyMoney, moneyRub, type MoneyValue, type RatesView } from "@/components/admin/MoneyInput";
import { ExpenseForm, original, type CategoryOption, type ExpenseView } from "@/components/admin/money/ExpensesBoard";
import type { VehicleMake } from "@/lib/reference-db";

type Photo = { src: string; closeup: boolean; preview?: string; thumb?: string; alt?: string };
/** П22: подсказки к подписи фото донора — из неё alt в заметке. */
const photoHints = ["спереди", "сбоку", "сзади", "салон", "мотор", "табличка", "багажник", "приборная панель"];
type Donor = {
  id: string; makeId: string | null; modelId: string | null; generationId: string | null;
  make: string; model: string; generation: string; year: number | null; engine: string; mileage: number | null;
  note: string; photos: Photo[]; visible: boolean; parts: number; createdAt: string; dismantleReason: string;
  /** П25: номер машины на площадке, выдаётся сам при заведении. */
  yardNo?: number | null;
};
type Draft = Omit<Donor, "year" | "mileage" | "parts" | "createdAt" | "yardNo"> & { year: string; mileage: string };
/** П12: деньги по машине. Приходят только владельцу; у оператора null — сумм он не видит. */
type Finance = { invested: number; sold: number; partsLeft: number; unitsLeft: number; partsSold: number; purchase: ExpenseView | null };

const label = (donor: { make: string; model: string; generation: string; year: number | null }) =>
  [donor.make, donor.model, donor.generation, donor.year ? String(donor.year) : ""].filter(Boolean).join(" ");

const empty: Draft = { id: "", makeId: null, modelId: null, generationId: null, make: "", model: "", generation: "", year: "", engine: "", mileage: "", note: "", photos: [], visible: true, dismantleReason: "" };

export function DonorsBoard({ donors, makes, finance = null, rates = { USD: null, EUR: null, MDL: null }, categories = [] }: {
  donors: Donor[]; makes: VehicleMake[]; finance?: Record<string, Finance> | null; rates?: RatesView; categories?: CategoryOption[];
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [purchase, setPurchase] = useState<MoneyValue>(emptyMoney());
  const [expense, setExpense] = useState<Partial<ExpenseView> | null>(null);
  const [donorExpenses, setDonorExpenses] = useState<{ donorId: string; rows: ExpenseView[] } | null>(null);
  const owner = finance !== null;
  const donorOptions = donors.map((donor) => ({ id: donor.id, title: label(donor) }));
  async function loadExpenses(donorId: string) {
    try { setDonorExpenses({ donorId, rows: (await staffCall<{ expenses: ExpenseView[] }>("money", { action: "donor-expenses", donorId })).expenses }); }
    catch { setDonorExpenses({ donorId, rows: [] }); }
  }
  function openDraft(next: Draft) {
    setDraft(next); setError(""); setPurchase(emptyMoney()); setDonorExpenses(null);
    if (owner && next.id) void loadExpenses(next.id);
  }
  async function saveDraft(current: Draft) {
    setBusy(true); setError(""); setNotice("");
    try {
      const saved = await staffCall<{ id: string }>("parts", { action: "save-donor", ...current });
      // Цена покупки — расход «Покупка донора», привязанный к машине: сумма, валюта и курс на сегодня.
      if (owner && moneyRub(purchase)) await staffCall("money", { action: "save-expense", category: "donor_purchase", donorId: saved.id, amount: purchase.amount, currency: purchase.currency, rate: purchase.rate, spentOn: new Date().toISOString().slice(0, 10), note: "Цена покупки машины" });
      setNotice("Машина сохранена"); setDraft(null); router.refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось сохранить"); }
    finally { setBusy(false); }
  }
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const text = query.trim().toLowerCase();
  const visible = donors.filter((donor) => !text || `${label(donor)} ${donor.engine}`.toLowerCase().includes(text));

  async function run(body: Record<string, unknown>, success: string) {
    setBusy(true); setError(""); setNotice("");
    try { await staffCall("parts", body); setNotice(success); router.refresh(); return true; }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось сохранить"); return false; }
    finally { setBusy(false); }
  }

  // П22: черновик заметки из полей донора; если заметка уже есть — открываем её.
  async function createNote(donorId: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      const note = await staffCall<{ id: number; slug: string; created: boolean }>("parts", { action: "donor-note", donorId });
      router.push(`/admin/news?article=${note.id}`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось создать заметку"); setBusy(false); }
  }

  return <section className="admin-card">
    <div className="admin-row">
      <div>
        <h2>Машины-доноры</h2>
        <p className="admin-muted">Машина заводится за двадцать секунд: марка, модель, год и двигатель. Фото и пробег можно добавить потом.</p>
      </div>
      <button className="admin-button" onClick={() => openDraft({ ...empty })} type="button"><Plus size={16} />Донор</button>
    </div>
    <div className="admin-table-tools"><input aria-label="Поиск по машинам" onChange={(event) => setQuery(event.target.value)} placeholder="Марка, модель или двигатель" value={query} /></div>
    {notice && <p className="admin-success" role="status">{notice}</p>}
    {error && !draft && <p className="admin-error" role="alert">{error}</p>}

    <div className="admin-list">
      {visible.map((donor) => <div className="admin-card admin-row admin-sub-card" key={donor.id}>
        <span className="admin-part-photo">
          {donor.photos.length
            // eslint-disable-next-line @next/next/no-img-element
            ? <img alt="" decoding="async" height={48} loading="lazy" src={donor.photos[0].thumb || donor.photos[0].preview || donor.photos[0].src} width={48} />
            : <span className="admin-part-nophoto">нет фото</span>}
        </span>
        <div className="admin-tree-name">
          <strong>{donor.yardNo ? <span data-donor-yard={donor.id}>№ {String(donor.yardNo).padStart(2, "0")} · </span> : null}{label(donor)}</strong>
          <small className="admin-muted">{[donor.engine, donor.mileage === null ? "" : `${donor.mileage.toLocaleString("ru-RU")} км`, `деталей: ${donor.parts}`, `заведён ${when(donor.createdAt)}`].filter(Boolean).join(" · ")}</small>
          {finance?.[donor.id] && <small data-donor-finance={donor.id}>Вложено {money(finance[donor.id].invested)} · продано {money(finance[donor.id].sold)} · осталось {finance[donor.id].partsLeft} {plural(finance[donor.id].partsLeft)}</small>}
        </div>
        {!donor.visible && <span className="admin-chip" data-status="closed">скрыт</span>}
        <div className="admin-tree-actions">
          {donor.parts > 0 && <a aria-label="Бирки всех деталей" className="admin-icon-button" data-donor-labels={donor.id} href={`/admin/labels?donor=${encodeURIComponent(donor.id)}`} rel="noreferrer" target="_blank" title="Бирки всех деталей"><Printer size={16} /></a>}
          <button aria-label="Создать заметку" className="admin-icon-button" data-donor-note={donor.id} disabled={busy} onClick={() => void createNote(donor.id)} title="Создать заметку" type="button"><FileText size={16} /></button>
          {donor.visible && <Link aria-label="Открыть страницу машины" className="admin-icon-button" href={`/donors/${donor.id}`} target="_blank"><ExternalLink size={16} /></Link>}
          <button aria-label={donor.visible ? "Скрыть" : "Показать"} className="admin-icon-button" disabled={busy} onClick={async () => void (await run({ action: "save-donor", ...donor, year: donor.year ?? "", mileage: donor.mileage ?? "", visible: !donor.visible, photos: donor.photos }, donor.visible ? "Машина скрыта" : "Машина снова на сайте"))} type="button">{donor.visible ? <Eye size={16} /> : <EyeOff size={16} />}</button>
          <button aria-label="Изменить" className="admin-icon-button" onClick={() => openDraft({ ...donor, year: donor.year === null ? "" : String(donor.year), mileage: donor.mileage === null ? "" : String(donor.mileage) })} type="button"><Pencil size={16} /></button>
        </div>
      </div>)}
      {!visible.length && <p className="admin-muted">{text ? "Ничего не найдено" : "Машин пока нет."}</p>}
    </div>

    {draft && <div className="admin-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDraft(null); }}>
      <section aria-label="Машина-донор" className="admin-detail" role="dialog">
        <header><h2>{draft.id ? label({ ...draft, year: draft.year ? Number(draft.year) : null }) : "Новая машина"}</h2><button aria-label="Закрыть" onClick={() => setDraft(null)} type="button"><X size={22} /></button></header>
        <div className="admin-form-grid">
          <label className="admin-field">Марка<input list="donor-makes" onChange={(event) => setDraft({ ...draft, make: event.target.value })} value={draft.make} /></label>
          <label className="admin-field">Модель<input onChange={(event) => setDraft({ ...draft, model: event.target.value })} value={draft.model} /></label>
          <label className="admin-field">Поколение<input onChange={(event) => setDraft({ ...draft, generation: event.target.value })} placeholder="W212" value={draft.generation} /></label>
          <label className="admin-field">Год<input max={new Date().getFullYear() + 1} min="1950" onChange={(event) => setDraft({ ...draft, year: event.target.value })} type="number" value={draft.year} /></label>
          <label className="admin-field">Двигатель<input onChange={(event) => setDraft({ ...draft, engine: event.target.value })} placeholder="OM651 2.1 дизель" value={draft.engine} /></label>
          <label className="admin-field">Пробег, км<input min="0" onChange={(event) => setDraft({ ...draft, mileage: event.target.value })} type="number" value={draft.mileage} /></label>
          <label className="admin-field admin-field-wide">Причина разборки<input data-field="dismantle-reason" maxLength={120} onChange={(event) => setDraft({ ...draft, dismantleReason: event.target.value })} placeholder="после ДТП, задний удар" value={draft.dismantleReason} /></label>
          <label className="admin-field admin-field-wide">Заметка для страницы машины<textarea onChange={(event) => setDraft({ ...draft, note: event.target.value })} rows={2} value={draft.note} /></label>
          <label className="admin-field admin-field-check"><input checked={draft.visible} onChange={(event) => setDraft({ ...draft, visible: event.target.checked })} type="checkbox" />Показывать страницу машины на сайте</label>
        </div>
        <datalist id="donor-photo-hints">{photoHints.map((hint) => <option key={hint} value={hint} />)}</datalist>
        <datalist id="donor-makes">{makes.map((make) => <option key={make.id} value={make.name} />)}</datalist>
        {draft.photos.length > 0 && <div className="admin-gallery-grid">{draft.photos.map((photo, index) => <figure className="admin-gallery-item" key={photo.src}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt="" decoding="async" height={160} loading="lazy" src={photo.preview || photo.src} width={160} />
          <figcaption><input aria-label={`Что на фото ${index + 1}`} data-photo-alt={index} list="donor-photo-hints" maxLength={120} onChange={(event) => setDraft({ ...draft, photos: draft.photos.map((item, position) => position === index ? { ...item, alt: event.target.value } : item) })} placeholder="Что на фото" value={photo.alt ?? ""} /><button aria-label="Удалить фото" className="admin-icon-button" onClick={() => setDraft({ ...draft, photos: draft.photos.filter((_, position) => position !== index) })} type="button"><Trash size={14} /></button></figcaption>
        </figure>)}</div>}
        {draft.photos.length < 8 && <ImagePicker label="Фото машины" onChange={(next) => { const src = next.donor; if (src) setDraft({ ...draft, photos: [...draft.photos, { src, closeup: false, preview: next.preview ?? "" }] }); }} presets={["donor"]} previewPreset="part-preview" value={{}} />}
        {owner && <DonorMoney categories={categories} donorExpenses={donorExpenses?.donorId === draft.id ? donorExpenses.rows : null} draft={draft} finance={draft.id ? finance?.[draft.id] ?? null : null} onAdd={(initial) => setExpense(initial)} purchase={purchase} rates={rates} setPurchase={setPurchase} />}
        {error && <p className="admin-error" role="alert">{error}</p>}
        <div className="admin-image-actions">
          <button className="admin-button" data-save-donor disabled={busy} onClick={() => void saveDraft(draft)} type="button">{busy ? "Сохраняем…" : "Сохранить"}</button>
          <button className="admin-ghost-button" onClick={() => setDraft(null)} type="button">Отмена</button>
        </div>
      </section>
    </div>}
    {expense && <ExpenseForm categories={categories} donors={donorOptions} initial={expense} lockDonor onClose={() => setExpense(null)} onSaved={() => { const id = expense.donorId; setExpense(null); setNotice("Расход по машине сохранён"); router.refresh(); if (id) void loadExpenses(id); }} rates={rates} />}
  </section>;
}

const plural = (count: number) => (count % 10 === 1 && count % 100 !== 11 ? "деталь" : [2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100) ? "детали" : "деталей");

/**
 * Деньги в карточке машины: «вложено / продано / осталось N деталей» в руб. ПМР и расходы по ней.
 * Цена покупки и каждый расход показаны так, как вводились: 2 000 $ по курсу 16,5.
 */
function DonorMoney({ draft, finance, purchase, setPurchase, rates, donorExpenses, onAdd, categories }: {
  draft: Draft; finance: Finance | null; purchase: MoneyValue; setPurchase: (value: MoneyValue) => void; rates: RatesView;
  donorExpenses: ExpenseView[] | null; onAdd: (initial: Partial<ExpenseView>) => void; categories: CategoryOption[];
}) {
  const bought = finance?.purchase ?? null;
  return <div className="admin-card admin-sub-card" data-donor-money>
    <h3>Деньги по машине</h3>
    {finance && <p data-donor-summary><strong>Вложено {money(finance.invested)} · продано {money(finance.sold)} · осталось {finance.partsLeft} {plural(finance.partsLeft)}</strong>{finance.unitsLeft !== finance.partsLeft ? <span className="admin-muted"> ({finance.unitsLeft} шт.)</span> : null}</p>}
    {bought
      ? <p className="admin-muted" data-donor-purchase>Куплена за {original(bought) || money(bought.amountRub)}{original(bought) ? ` = ${money(bought.amountRub)}` : ""}, {bought.spentOn.split("-").reverse().join(".")}. <button className="admin-ghost-button" onClick={() => onAdd(bought)} type="button">Изменить цену покупки</button></p>
      : draft.id
        ? <button className="admin-ghost-button" data-add-purchase onClick={() => onAdd({ category: "donor_purchase", donorId: draft.id, note: "Цена покупки машины" })} type="button">+ Цена покупки</button>
        : <MoneyInput label="Цена покупки (необязательно)" name="purchase" onChange={setPurchase} rates={rates} value={purchase} />}
    {draft.id && <>
      <button className="admin-ghost-button" data-add-donor-expense onClick={() => onAdd({ category: categories.find((item) => item.id === "dismantling")?.id ?? "other", donorId: draft.id })} type="button">+ Расход по машине</button>
      <div className="admin-list" data-donor-expenses>
        {(donorExpenses ?? []).map((row) => <div className="admin-row" key={row.id}>
          <div className="admin-tree-name"><strong>{row.categoryLabel} · {money(row.amountRub)}{row.voided ? " · отменён" : ""}</strong><small className="admin-muted">{row.spentOn.split("-").reverse().join(".")}{original(row) ? ` · ${original(row)}` : ""}{row.note ? ` · ${row.note}` : ""}</small></div>
          {!row.voided && <button className="admin-ghost-button" onClick={() => onAdd(row)} type="button">Изменить</button>}
        </div>)}
        {donorExpenses && !donorExpenses.length && <p className="admin-muted">Расходов по машине пока нет.</p>}
      </div>
      <DonorCosts donorId={draft.id} />
    </>}
  </div>;
}

type CostRow = { id: string; name: string; sku: string; priceMdl: number | null; costMdl: number | null; stock: number };

/**
 * П15: себестоимость всех деталей машины — одной формой в карточке донора, а не 75 правок по одной
 * в отдельном разделе. Пустое поле — себестоимость не указана.
 */
function DonorCosts({ donorId }: { donorId: string }) {
  const [rows, setRows] = useState<CostRow[] | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  async function load() {
    try {
      const data = await staffCall<{ rows: CostRow[] }>("parts", { action: "donor-cost-rows", donorId });
      setRows(data.rows);
      setValues(Object.fromEntries(data.rows.map((row) => [row.id, row.costMdl === null ? "" : String(row.costMdl)])));
    } catch (reason) { setStatus(reason instanceof Error ? reason.message : "Не удалось загрузить детали"); }
  }
  async function save() {
    if (!rows) return;
    setBusy(true); setStatus("");
    try {
      const data = await staffCall<{ changed: number }>("parts", { action: "donor-costs", donorId, items: rows.map((row) => ({ id: row.id, cost: values[row.id] ?? "" })) });
      setStatus(`Сохранено: изменено ${data.changed}.`);
      await load();
    } catch (reason) { setStatus(reason instanceof Error ? reason.message : "Не удалось сохранить"); }
    finally { setBusy(false); }
  }
  return <details className="admin-card admin-sub-card" data-donor-costs onToggle={(event) => { if ((event.target as HTMLDetailsElement).open && !rows) void load(); }}>
    <summary>Себестоимость деталей машины{rows ? ` · ${rows.length}` : ""}</summary>
    {!rows ? <p className="admin-muted">Загружаем…</p> : !rows.length ? <p className="admin-muted">С этой машины деталей пока нет.</p> : <>
      <div className="admin-list">{rows.map((row) => <label className="admin-row" data-cost-row={row.id} key={row.id}>
        <span className="admin-tree-name"><strong>{row.name}</strong><small className="admin-muted">{row.sku || "без артикула"} · цена {row.priceMdl === null ? "по запросу" : money(row.priceMdl)} · остаток {row.stock}</small></span>
        <input aria-label={`Себестоимость: ${row.name}`} className="admin-cost-input" inputMode="numeric" onChange={(event) => setValues({ ...values, [row.id]: event.target.value })} placeholder="руб. ПМР" value={values[row.id] ?? ""} />
      </label>)}</div>
      <div className="admin-image-actions"><button className="admin-button" data-save-costs disabled={busy} onClick={() => void save()} type="button">{busy ? "Сохраняем…" : "Сохранить себестоимость"}</button></div>
    </>}
    {status && <p className="admin-muted" role="status">{status}</p>}
  </details>;
}
