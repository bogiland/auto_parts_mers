"use client";
// Клиентский: поле суммы пересчитывает рубли ПМР на лету, пока человек печатает.

/**
 * П12–П15: сумма в любой валюте — один компонент для цены детали, расходов, цены донора и
 * офлайн-продажи. Одно поле суммы и выбор валюты (руб. ПМР по умолчанию, $, €, L). Прямо под полем,
 * до сохранения, — пересчёт по курсу из настроек: «120 $ ≈ 1 980 руб. ПМР». Курс можно поправить под
 * фактический. На сервер уходят сумма, валюта и курс; сервер хранит все три, поэтому смена курса
 * в настройках потом прошлые суммы не перепишет.
 */
export type MoneyValue = { amount: string; currency: string; rate: string };
export type RatesView = { USD: number | null; EUR: number | null; MDL: number | null };

export const moneyCurrencies = [
  { id: "RUB", label: "руб. ПМР", sign: "руб. ПМР" },
  { id: "USD", label: "$", sign: "$" },
  { id: "EUR", label: "€", sign: "€" },
  { id: "MDL", label: "L", sign: "L" },
] as const;

const parse = (value: string) => Number(value.replace(",", ".").replace(/\s/g, ""));
const sign = (currency: string) => moneyCurrencies.find((item) => item.id === currency)?.sign ?? currency;

export function moneyRub(value: MoneyValue) {
  if (value.amount.trim() === "") return null;
  const amount = parse(value.amount);
  const rate = value.currency === "RUB" ? 1 : parse(value.rate);
  return Number.isFinite(amount) && Number.isFinite(rate) && rate > 0 ? Math.round(amount * rate) : null;
}

export function emptyMoney(): MoneyValue {
  return { amount: "", currency: "RUB", rate: "" };
}

/** Сумма в рублях ПМР как значение поля (например, цена сайта для офлайн-продажи). */
export function rubMoney(amount: number | null): MoneyValue {
  return { amount: amount === null ? "" : String(amount), currency: "RUB", rate: "" };
}

/** «120 $ ≈ 1 980 руб. ПМР» — строка пересчёта для истории и подсказок. */
export function moneyLine(value: { amount: number | string; currency: string; rate?: number | string | null }, rub: number | null) {
  const amount = Number(value.amount).toLocaleString("ru-RU");
  if (value.currency === "RUB") return `${amount} руб. ПМР`;
  return `${amount} ${sign(value.currency)} ≈ ${rub === null ? "—" : rub.toLocaleString("ru-RU")} руб. ПМР${value.rate ? ` по курсу ${String(value.rate).replace(".", ",")}` : ""}`;
}

export function MoneyInput({ label, value, onChange, rates, name = "money", required = true, autoFocus = false, disabled = false }: {
  label: string; value: MoneyValue; onChange: (next: MoneyValue) => void; rates: RatesView; name?: string; required?: boolean; autoFocus?: boolean; disabled?: boolean;
}) {
  const rub = moneyRub(value);
  const foreign = value.currency !== "RUB";
  const setCurrency = (currency: string) => {
    const rate = currency === "RUB" ? "" : String(rates[currency as keyof RatesView] ?? "");
    onChange({ ...value, currency, rate });
  };
  const missingRate = foreign && !(parse(value.rate) > 0);
  return <fieldset className="admin-field admin-field-wide admin-money" data-money-input={name} disabled={disabled}>
    <legend>{label}</legend>
    <div className="admin-money-row">
      <input aria-label={`${label}: сумма`} autoFocus={autoFocus} inputMode="decimal" name={`${name}-amount`} onChange={(event) => onChange({ ...value, amount: event.target.value })} placeholder="0" required={required} value={value.amount} />
      <select aria-label={`${label}: валюта`} name={`${name}-currency`} onChange={(event) => setCurrency(event.target.value)} value={value.currency}>{moneyCurrencies.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select>
    </div>
    <p className="admin-money-line" data-money-rub aria-live="polite">
      {rub === null
        ? (missingRate ? `Курса ${sign(value.currency)} нет в настройках — впишите курс ниже.` : "Введите сумму")
        : foreign ? `${parse(value.amount).toLocaleString("ru-RU")} ${sign(value.currency)} ≈ ${rub.toLocaleString("ru-RU")} руб. ПМР` : `${rub.toLocaleString("ru-RU")} руб. ПМР`}
    </p>
    {foreign && <label className="admin-money-rate">Курс: руб. ПМР за 1 {sign(value.currency)}<input inputMode="decimal" name={`${name}-rate`} onChange={(event) => onChange({ ...value, rate: event.target.value })} placeholder="16,50" required={required} value={value.rate} /><small className="admin-muted">из настроек, можно поправить; сохранится вместе с суммой</small></label>}
  </fieldset>;
}
