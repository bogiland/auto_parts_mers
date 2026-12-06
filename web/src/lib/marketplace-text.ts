import { formatPrice } from "./money";
export type Marketplace = "999" | "makler";
export type ListingCurrency = "MDL" | "USD" | "EUR";
export type ListingInput = { nameRu: string; nameRo: string; oem: string; cars: string[]; conditionRu: string; conditionRo: string; price: number | null; restricted: boolean; returnDays: number; url: string; phone: string };
export function listingText(input: ListingInput, lang: "ru" | "ro", platform: Marketplace, currency: ListingCurrency, rate: number | null) {
  const ro = lang === "ro";
  if (ro && !input.nameRo.trim()) return "";
  const url = new URL(input.url);
  url.searchParams.set("utm_source", platform);
  url.searchParams.set("utm_medium", "classified");
  let price = ro ? "Preț la cerere" : "Цена по запросу";
  if (input.price != null && rate && rate > 0) price = currency === "MDL" ? formatPrice(input.price, "ro", rate) : `${Math.ceil(input.price / rate).toLocaleString(ro ? "ro-MD" : "ru-RU")} ${currency}`;
  return [ro ? input.nameRo : input.nameRu, input.oem ? `OEM: ${input.oem}` : "", ...new Set(input.cars), ro ? input.conditionRo : input.conditionRu, price,
    input.restricted ? (ro ? "Fără retur" : "Без возврата") : (ro ? `Retur ${input.returnDays} zile` : `Возврат ${input.returnDays} дня`), input.phone, url.toString()].filter(Boolean).join("\n");
}
