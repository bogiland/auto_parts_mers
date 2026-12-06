import "server-only";
import { many, run, transaction } from "./db";
import { audit, type Staff } from "./staff-db";
import { partById, conditionLabel } from "./parts-db";
import { fitmentsOf } from "./attributes-db";
import { getSettings } from "./checkout-db";
import { siteUrl } from "./seo";
import { listingText, type Marketplace, type ListingCurrency } from "./marketplace-text";

export function listingUrl(value: unknown, platform: Marketplace) {
  if (!value) return "";
  const url = new URL(String(value));
  const host = platform === "999" ? "999.md" : "makler.md";
  if (url.protocol !== "https:" || (url.hostname !== host && !url.hostname.endsWith(`.${host}`)) || url.username || url.password) throw new Error("Нужна HTTPS-ссылка на выбранную площадку");
  return url.toString();
}
export async function listingBundle(id: string, platform: Marketplace, currency: ListingCurrency) {
  const [part, settings, fits] = await Promise.all([partById(id), getSettings(), fitmentsOf(id)]);
  if (!part) throw new Error("Деталь не найдена");
  const cars = [part.donor ? [part.donor.make, part.donor.model, part.donor.generation, part.donor.year, part.donor.engine].filter(Boolean).join(" ") : "", ...fits.map(car => [car.make, car.model, car.generation, car.yearFrom, car.yearTo, car.engine].filter(Boolean).join(" "))].filter(Boolean);
  const conditionRo: Record<string, string> = { new: "Nouă", good: "Second hand, stare bună", defect: "Cu defect", parts: "Pentru piese" };
  const input = { nameRu: part.nameRu, nameRo: part.nameRo, oem: part.oem, cars, conditionRu: conditionLabel(part.condition), conditionRo: conditionRo[part.condition] ?? "", price: part.priceMode === "fixed" ? part.priceMdl : null, restricted: part.returnRestricted || part.typeReturnRestricted || (part.condition === "new" && part.consumable), returnDays: Number(settings.returnDays) || 2, url: `${siteUrl()}/ru/products/${part.slug || part.id}`, phone: "+373 777 45 636" };
  const rate = Number(settings.rates[currency.toLowerCase() as "mdl" | "usd" | "eur"]) || null;
  return { ru: listingText(input, "ru", platform, currency, rate), ro: listingText({ ...input, url: input.url.replace("/ru/", "/ro/") }, "ro", platform, currency, rate), photos: part.photos.slice(0, 5).map(photo => photo.src), marks: await many("SELECT platform,url,published_at,removed_at FROM marketplace_listings WHERE product_id=$1 ORDER BY platform", [id]), currency, missingRate: !rate };
}
export async function markListing(actor: Staff, id: string, platform: Marketplace, url: unknown, removed: boolean) {
  const link = listingUrl(url, platform);
  if (!await partById(id)) throw new Error("Деталь не найдена");
  await transaction(async () => {
    if (removed) await run("UPDATE marketplace_listings SET removed_at=now() WHERE product_id=$1 AND platform=$2", [id, platform]);
    else await run("INSERT INTO marketplace_listings(product_id,platform,url) VALUES($1,$2,$3) ON CONFLICT(product_id,platform) DO UPDATE SET url=excluded.url,published_at=now(),removed_at=NULL", [id, platform, link]);
    await audit(actor, removed ? "Объявление снято" : "Деталь выставлена", `${id}: ${platform}`);
  });
}
export async function listingsToRemove() {
  return many<{ product_id: string; platform: Marketplace; url: string; name: string }>("SELECT l.product_id,l.platform,l.url,p.name FROM marketplace_listings l JOIN catalog_products p ON p.id=l.product_id WHERE l.removed_at IS NULL AND p.stock<=0 ORDER BY l.published_at");
}
