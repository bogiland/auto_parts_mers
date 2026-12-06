/**
 * Деньги на сайте (П8). Основная и единственная валюта русской версии — рубль ПМР.
 * Колонки *_mdl в базе после перевода (scripts/migrate-currency-rub.mjs) хранят рубли ПМР:
 * имена оставлены, чтобы не ломать старые записи и выгрузки. Леи появятся только на румынской версии
 * пересчётом по курсу из настроек (settings.rates.mdl).
 */
export function formatRub(value: number | null | undefined): string {
  return `${Math.round(Number(value ?? 0)).toLocaleString("ru-RU")} руб.`;
}

/** settings.rates.mdl is RUB per one MDL, same direction as staff money input. */
export function formatPrice(value: number | null | undefined, lang: "ru" | "ro", mdlRate: number | null): string {
  if (value == null || !Number.isFinite(value)) return lang === "ro" ? "Preț la cerere" : "Цена по запросу";
  if (lang === "ru") return formatRub(value);
  if (!mdlRate || !Number.isFinite(mdlRate) || mdlRate <= 0) return "Preț la cerere";
  return `${Math.ceil(value / mdlRate).toLocaleString("ro-MD")} L`;
}
