import "server-only";

import { categoryBasePath } from "@/data/directions.seed";
import { productPath, type Product } from "@/domain/catalog";
import { formatRub } from "@/lib/money";
import type { PartRow } from "@/lib/parts-db";
import { publicCategories } from "@/lib/reference-db";
import { absolute, breadcrumbLd, compactOem, spacedOem, fitDescription, stockTitle, siteUrl, type Crumb } from "@/lib/seo";
import { showroomVehicles, vehicleSlug } from "@/lib/vehicles-db";

/** Проданная деталь 90 дней остаётся на сайте с «Продано», потом уходит из индекса (noindex), но не в 404. */
export const soldKeepDays = 90;

export type SaleState = "available" | "sold" | "gone";

export function saleState(part: Pick<PartRow, "stock" | "soldAt">, now = Date.now()): SaleState {
  if (part.stock > 0) return "available";
  const sold = part.soldAt ? new Date(part.soldAt).getTime() : NaN;
  if (Number.isFinite(sold) && now - sold <= soldKeepDays * 86_400_000) return "sold";
  return "gone";
}

const isNew = (part: PartRow) => part.condition === "new";
/** «Тормозной диск 320 мм» из «Тормозной диск 320 мм Mercedes-Benz E-класс W212 2013». */
function typeName(part: PartRow): string {
  const title = part.donorTitle.trim();
  const name = part.nameRu.trim();
  return title && name.endsWith(title) ? name.slice(0, -title.length).trim() || name : name;
}

export function productTitle(part: PartRow, site: string, identity = part.sku, lang: "ru" | "ro" = "ru"): string {
  if (lang === "ro") return stockTitle([part.nameRo || part.nameRu, compactOem(part.oem), isNew(part) ? "nouă" : "SH"], identity, site);
  const oem = compactOem(part.oem);
  if (isNew(part) || !part.donor) return stockTitle([part.nameRu, part.brandName, oem, isNew(part) ? "новый" : "б/у"], identity, site);
  return stockTitle([typeName(part), part.donor.make, part.donor.generation || part.donor.model, oem, "б/у"], identity, site);
}

export function productDescription(part: PartRow, sale: SaleState, identity = part.sku, lang: "ru" | "ro" = "ru"): string {
  if (lang === "ro") return fitDescription([part.nameRo || part.nameRu, part.oem ? `OEM ${spacedOem(part.oem)}` : "", sale === "available" ? "Piese second hand din dezmembrare în Slobozia" : "Vândut", "Livrare în Moldova și Transnistria. Vorbim română"]);
  const donor = part.donor;
  const car = donor ? [donor.make, donor.model, donor.generation !== donor.model ? donor.generation : "", donor.year ?? ""].filter(Boolean).join(" ") : "";
  const price = part.priceMode === "fixed" && part.priceMdl ? `Цена ${formatRub(part.priceMdl)} ПМР` : "Цена по запросу";
  return fitDescription([
    `${identity ? `Артикул ${identity}: ` : ""}${typeName(part)}`,
    isNew(part) ? `${part.nameRu}${part.brandName ? `, ${part.brandName}` : ""}, новая` : `${typeName(part)} б/у${car ? ` с ${car}${donor?.engine ? `, ${donor.engine}` : ""}` : ""}`,
    part.oem ? `OEM ${spacedOem(part.oem)}` : "",
    sale === "available" ? `${price}, в наличии на складе в Слободзее` : "Продано. Похожие детали с этой машины есть на странице",
    "Доставка по ПМР и Молдове",
  ]);
}

/** Крошки: Главная / Mercedes-Benz / E-класс W212 / Трансмиссия / КПП / деталь. */
export async function productCrumbs(part: PartRow, product: Product): Promise<Crumb[]> {
  const crumbs: Crumb[] = [{ name: "Главная", path: "/" }];
  const [makes, categories] = await Promise.all([showroomVehicles(), publicCategories()]);
  if (part.donor) {
    const make = makes.find((item) => item.slug === vehicleSlug(part.donor!.make));
    const model = make?.models.find((item) => item.slug === vehicleSlug(part.donor!.model));
    const generation = model?.generations.find((item) => item.slug === vehicleSlug(part.donor!.generation));
    if (make) crumbs.push({ name: make.name, path: `/catalog/legkovye/${make.slug}` });
    if (make && model) crumbs.push({ name: [model.name, generation && generation.name !== model.name ? generation.name : ""].filter(Boolean).join(" "), path: `/catalog/legkovye/${[make.slug, model.slug, generation?.slug].filter(Boolean).join("/")}` });
  }
  for (const parent of categories) {
    const child = parent.children.find((item) => item.id === part.categoryId);
    if (parent.id === part.categoryId || child) {
      crumbs.push({ name: parent.name, path: `/catalog/legkovye/${parent.slug}` });
      if (child) crumbs.push({ name: child.name, path: `${categoryBasePath(parent.slug)}/${child.slug}` });
      break;
    }
  }
  crumbs.push({ name: product.name });
  return crumbs;
}

/**
 * Product + Offer. Цены в разметке на русской версии нет: у рубля ПМР нет кода ISO 4217
 * PRB нельзя выдавать за ISO-валюту. Наличие и состояние есть; реальная MDL-цена
 * может передаваться только вместе с видимой MDL-ценой на румынской странице.
 */
export async function productLd(part: PartRow, product: Product, sale: SaleState) {
  const { requestLocale } = await import("./request-locale");
  const { getSettings } = await import("./checkout-db");
  const lang = await requestLocale();
  const rate = lang === "ro" ? Number((await getSettings()).rates.mdl) : 0;
  const url = absolute(productPath(product), lang);
  const images = (product.images ?? [product.image]).map((image) => image.url).filter((src) => src && !src.includes("no-photo")).map((src) => (src.startsWith("http") ? src : `${siteUrl()}${src}`));
  const condition = isNew(part) ? "https://schema.org/NewCondition" : "https://schema.org/UsedCondition";
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: productDescription(part,sale,part.sku,lang),
    url,
    sku: part.sku || undefined,
    ...(part.oem ? { mpn: compactOem(part.oem) } : {}),
    ...((part.brandName || part.donor?.make) ? { brand: { "@type": "Brand", name: part.brandName || part.donor?.make } } : {}),
    ...(images.length ? { image: images } : {}),
    itemCondition: condition,
    ...(product.reviewCount ? { aggregateRating: { "@type": "AggregateRating", ratingValue: product.rating, reviewCount: product.reviewCount } } : {}),
    ...(part.priceMode === "fixed" && part.priceMdl !== null && part.priceMdl > 0 ? { offers: {
      "@type": "Offer",
      url,
      itemCondition: condition,
      availability: sale === "available" ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
      ...(lang === "ro" && rate > 0 ? { price: Math.ceil(part.priceMdl / rate), priceCurrency: "MDL" } : {}),
    } } : {}),
  };
}

export { breadcrumbLd };
