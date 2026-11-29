"use client";
// Клиентский: поле суммы пересчитывает рубли ПМР на лету, пока человек печатает.

/**
 * П12: сумма в любой валюте — один компонент для расходов, цены донора и (в П15) цены детали.
 * Человек вводит сумму так, как платил: 2000 $. Рядом — курс на сегодня из настроек (его можно
 * поправить под фактический курс покупки) и итог в руб. ПМР. На сервер уходят все три поля,
 * и сервер хранит исходную сумму, валюту и курс: смена курса потом прошлые суммы не перепишет.
 */
export type MoneyValue = { amount: string; currency: string; rate: string };
export type RatesView = { USD: number | null; EUR: number | null; MDL: number | null };

const options = [
  { id: "RUB", label: "руб. ПМР" },
  { id: "USD", label: "$ доллары" },
  { id: "EUR", label: "€ евро" },
  { id: "MDL", label: "MDL леи" },
] as const;

const parse = (value: string) => Number(value.replace(",", ".").replace(/\s/g, ""));

export function moneyRub(value: MoneyValue) {
  const amount = parse(value.amount);
  const rate = value.currency === "RUB" ? 1 : parse(value.rate);
  return Number.isFinite(amount) && Number.isFinite(rate) && rate > 0 ? Math.round(amount * rate) : null;
}

export function emptyMoney(): MoneyValue {
  return { amount: "", currency: "RUB", rate: "" };
}

export function MoneyInput({ label, value, onChange, rates, name = "money" }: { label: string; value: MoneyValue; onChange: (next: MoneyValue) => void; rates: RatesView; name?: string }) {
  const rub = moneyRub(value);
  const foreign = value.currency !== "RUB";
  const setCurrency = (currency: string) => {
    const rate = currency === "RUB" ? "" : String(rates[currency as keyof RatesView] ?? "");
    onChange({ ...value, currency, rate });
  };
  return <fieldset className="admin-field admin-field-wide" data-money-input={name}>
    <legend>{label}</legend>
    <div className="admin-form-grid">
      <label className="admin-field">Сумма<input inputMode="decimal" name={`${name}-amount`} onChange={(event) => onChange({ ...value, amount: event.target.value })} placeholder="0" required value={value.amount} /></label>
      <label className="admin-field">Валюта<select name={`${name}-currency`} onChange={(event) => setCurrency(event.target.value)} value={value.currency}>{options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
      {foreign && <label className="admin-field">Курс: руб. ПМР за 1 {value.currency}<input inputMode="decimal" name={`${name}-rate`} onChange={(event) => onChange({ ...value, rate: event.target.value })} placeholder="16,50" required value={value.rate} /></label>}
    </div>
    <p className="admin-muted" data-money-rub>{rub === null ? "Введите сумму" : foreign ? `= ${rub.toLocaleString("ru-RU")} руб. ПМР по курсу ${value.rate || "—"}. Курс сохранится вместе с суммой.` : `${rub.toLocaleString("ru-RU")} руб. ПМР`}</p>
  </fieldset>;
}
