"use client";
// Клиентский: форма расхода, история правок и отмена — без перезагрузки страницы.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { History, Pencil, Plus, X } from "lucide-react";
import { MoneyInput, moneyRub, type MoneyValue, type RatesView } from "@/components/admin/MoneyInput";
import { money, staffCall, when } from "@/components/admin/staff-client";

export type ExpenseView = {
  id: number; category: string; categoryLabel: string; amountRub: number; amount: number; currency: string; rate: number;
  spentOn: string; donorId: string | null; donorTitle: string; note: string; voided: boolean; createdBy: string; createdAt: string; version: number;
};
type HistoryRow = { action: string; actor: string; at: string; amount: number; currency: string; rate: number; amountRub: number; category: string; spentOn: string; note: string };
export type DonorOption = { id: string; title: string };
export type CategoryOption = { id: string; label: string };

const today = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
const symbols: Record<string, string> = { RUB: "руб.", USD: "$", EUR: "€", MDL: "MDL" };
/** «2 000 $ по 16,5» — исходная сумма видна всегда, даже когда курс в настройках уже другой. */
export const original = (row: { amount: number; currency: string; rate: number }) =>
  row.currency === "RUB" ? "" : `${row.amount.toLocaleString("ru-RU")} ${symbols[row.currency] ?? row.currency} по курсу ${row.rate.toLocaleString("ru-RU")}`;
const actionLabels: Record<string, string> = { created: "Заведён", edited: "Изменён", voided: "Отменён" };

export function ExpensesBoard({ expenses, donors, categories, rates }: { expenses: ExpenseView[]; donors: DonorOption[]; categories: CategoryOption[]; rates: RatesView }) {
  const router = useRouter();
  const [form, setForm] = useState<Partial<ExpenseView> | null>(null);
  const [history, setHistory] = useState<{ id: number; rows: HistoryRow[] } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showVoided, setShowVoided] = useState(false);
  const visible = expenses.filter((row) => showVoided || !row.voided);
  const total = visible.filter((row) => !row.voided).reduce((sum, row) => sum + row.amountRub, 0);

  async function openHistory(id: number) {
    try { setHistory({ id, rows: (await staffCall<{ history: HistoryRow[] }>("money", { action: "expense-history", id })).history }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось открыть историю"); }
  }
  async function cancel(row: ExpenseView) {
    if (!window.confirm(`Отменить расход «${row.categoryLabel}» на ${money(row.amountRub)}? Запись останется в истории.`)) return;
    try { await staffCall("money", { action: "void-expense", id: row.id, version: row.version }); setNotice("Расход отменён"); router.refresh(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось отменить"); }
  }

  return <section className="admin-card" data-expenses>
    <div className="admin-row">
      <div><h2>Расходы</h2><p className="admin-muted">Все суммы — в руб. ПМР. Если платили в долларах или евро, введите как платили: сумма, валюта и курс сохранятся вместе с расходом.</p></div>
      <button className="admin-button" data-add-expense onClick={() => { setForm({}); setError(""); }} type="button"><Plus size={16} />Расход</button>
    </div>
    {notice && <p className="admin-success" role="status">{notice}</p>}
    {error && !form && <p className="admin-error" role="alert">{error}</p>}
    <div className="admin-row"><strong data-expenses-total>Итого в списке: {money(total)}</strong><label className="admin-field-check"><input checked={showVoided} onChange={(event) => setShowVoided(event.target.checked)} type="checkbox" />Показывать отменённые</label></div>
    <div className="admin-list">
      {visible.map((row) => <div className="admin-card admin-row admin-sub-card" data-expense={row.id} key={row.id}>
        <div className="admin-tree-name">
          <strong>{row.categoryLabel} · {money(row.amountRub)}{row.voided ? " · отменён" : ""}</strong>
          <small className="admin-muted">{row.spentOn.split("-").reverse().join(".")}{original(row) ? ` · ${original(row)}` : ""}{row.donorTitle ? ` · ${row.donorTitle}` : ""}{row.note ? ` · ${row.note}` : ""} · {row.createdBy}</small>
        </div>
        <div className="admin-tree-actions">
          <button aria-label="История правок" className="admin-icon-button" onClick={() => void openHistory(row.id)} type="button"><History size={16} /></button>
          {!row.voided && <button aria-label="Изменить" className="admin-icon-button" onClick={() => { setForm(row); setError(""); }} type="button"><Pencil size={16} /></button>}
          {!row.voided && <button aria-label="Отменить расход" className="admin-icon-button" onClick={() => void cancel(row)} type="button"><X size={16} /></button>}
        </div>
      </div>)}
      {!visible.length && <p className="admin-muted">Расходов пока нет. Нажмите «+ Расход».</p>}
    </div>
    {form && <ExpenseForm categories={categories} donors={donors} initial={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); setNotice("Расход сохранён"); router.refresh(); }} rates={rates} />}
    {history && <div className="admin-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setHistory(null); }}>
      <section aria-label="История расхода" className="admin-detail" data-expense-history role="dialog">
        <header><h2>История расхода № {history.id}</h2><button aria-label="Закрыть" onClick={() => setHistory(null)} type="button"><X size={22} /></button></header>
        <div className="admin-list">{history.rows.map((row, index) => <div className="admin-row" key={index}>
          <div className="admin-tree-name"><strong>{actionLabels[row.action] ?? row.action}: {row.category}, {money(row.amountRub)}</strong><small className="admin-muted">{original(row) || "в руб. ПМР"} · дата {row.spentOn.split("-").reverse().join(".")}{row.note ? ` · ${row.note}` : ""}</small></div>
          <span className="admin-muted">{row.actor} · {when(row.at)}</span>
        </div>)}</div>
      </section>
    </div>}
  </section>;
}

/** Форма расхода. Её же открывает карточка донора — с подставленной машиной и категорией. */
export function ExpenseForm({ initial, donors, categories, rates, onClose, onSaved, lockDonor = false }: {
  initial: Partial<ExpenseView>; donors: DonorOption[]; categories: CategoryOption[]; rates: RatesView;
  onClose: () => void; onSaved: () => void; lockDonor?: boolean;
}) {
  const [category, setCategory] = useState(initial.category ?? categories[0]?.id ?? "other");
  const [value, setValue] = useState<MoneyValue>(initial.id
    ? { amount: String(initial.amount ?? ""), currency: initial.currency ?? "RUB", rate: initial.currency && initial.currency !== "RUB" ? String(initial.rate ?? "") : "" }
    : { amount: "", currency: initial.currency ?? "RUB", rate: initial.currency && initial.currency !== "RUB" ? String(rates[initial.currency as keyof RatesView] ?? "") : "" });
  const [spentOn, setSpentOn] = useState(initial.spentOn ?? today());
  const [donorId, setDonorId] = useState(initial.donorId ?? "");
  const [note, setNote] = useState(initial.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const rub = moneyRub(value);

  async function save() {
    setBusy(true); setError("");
    try {
      await staffCall("money", { action: "save-expense", id: initial.id, version: initial.version, category, amount: value.amount, currency: value.currency, rate: value.rate, spentOn, donorId: donorId || null, note });
      onSaved();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось сохранить"); }
    finally { setBusy(false); }
  }

  return <div className="admin-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section aria-label="Расход" className="admin-detail" data-expense-form role="dialog">
      <header><h2>{initial.id ? `Расход № ${initial.id}` : "Новый расход"}</h2><button aria-label="Закрыть" onClick={onClose} type="button"><X size={22} /></button></header>
      {initial.id ? <p className="admin-muted">Правка не стирает старое значение: в истории останется, что было и кто изменил.</p> : null}
      <div className="admin-form-grid">
        <label className="admin-field">Категория<select name="category" onChange={(event) => setCategory(event.target.value)} value={category}>{categories.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <label className="admin-field">Дата<input name="spentOn" onChange={(event) => setSpentOn(event.target.value)} type="date" value={spentOn} /></label>
        <MoneyInput label="Сумма" name="expense" onChange={setValue} rates={rates} value={value} />
        <label className="admin-field">Машина-донор (если расход по ней)<select disabled={lockDonor} name="donorId" onChange={(event) => setDonorId(event.target.value)} value={donorId}><option value="">не привязан</option>{donors.map((donor) => <option key={donor.id} value={donor.id}>{donor.title}</option>)}</select></label>
        <label className="admin-field admin-field-wide">Заметка<input maxLength={300} name="note" onChange={(event) => setNote(event.target.value)} placeholder="у кого, за что" value={note} /></label>
      </div>
      {error && <p className="admin-error" role="alert">{error}</p>}
      <div className="admin-image-actions">
        <button className="admin-button" data-save-expense disabled={busy || !rub} onClick={() => void save()} type="button">{busy ? "Сохраняем…" : rub ? `Сохранить ${rub.toLocaleString("ru-RU")} руб.` : "Сохранить"}</button>
        <button className="admin-ghost-button" onClick={onClose} type="button">Отмена</button>
      </div>
    </section>
  </div>;
}
