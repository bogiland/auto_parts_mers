import "server-only";

import { categoryBasePath, categoryHref } from "@/data/directions.seed";
import { getHomepage } from "@/lib/catalog-gateway";
import { getCheckoutCatalog, getSettings } from "@/lib/checkout-db";
import { cache } from "react";
import { publicCategories } from "@/lib/reference-db";
import { conditionLabel, type PartRow } from "@/lib/parts-db";
import type { Category, Product } from "@/domain/catalog";
import { rating,ratings } from "@/lib/reviews";
import { requestLocale } from "./request-locale";

// Категории из справочника владельца вытесняют демонстрационные, как только в справочнике появилась первая запись.
export async function liveCategories(fallback: Category[]): Promise<Category[]> {
  const own = (await publicCategories());
  if (!own.length) return fallback;
  return own.map((category) => ({
    id: category.id,
    slug: category.slug,
    name: category.name,
    productCount: category.parts,
    image: { alt: category.name, url: category.image },
    isVisible: true,
  }));
}

// Для блока категорий на главной: верхний уровень справочника становится вкладками, вложенные — плитками.
export async function ownCategoryGroups() {
  return (await publicCategories()).map((category) => ({
    id: category.id,
    label: category.name,
    href: categoryHref(category.slug),
    image: category.image,
    children: category.children.map((child) => ({ id: child.id, title: child.name, href: `${categoryBasePath(category.slug)}/${child.slug}`, image: child.image })),
  }));
}

// Нет своих фото — честная заглушка, а не чужая деталь со стока.
const placeholder = "/images/no-photo.png";

/** Деталь из склада в том виде, в котором её показывает витрина. */
export async function toStoreProduct(part: PartRow): Promise<Product> {
  const product = mapStoreProduct(part, null, await rating(part.id));
  if (await requestLocale() === "ro" && part.nameRo) product.name = part.nameRo;
  return product;
}

/** Много деталей сразу: рейтинги читаются один раз, а не на каждую карточку (страница донора, статья). */
export async function toStoreProducts(parts: PartRow[]): Promise<Product[]> {
  if (!parts.length) return [];
  const summary = await ratings();
  return parts.map((part) => mapStoreProduct(part, null, summary.get(part.id)));
}

export function mapStoreProduct(part: PartRow, rate: number | null, summary?: { average: number; count: number } | null): Product {
  const cover = part.photos[0]?.preview || part.photos[0]?.src || "";
  return {
    id: part.id,
    slug: part.slug || undefined,
    sku: part.sku || part.id,
    stockCode: part.publicCode || undefined,
    oem: part.oem || undefined,
    name: part.nameRu,
    nameRo: part.nameRo || undefined,
    // Бренд — производитель детали. Донор уезжает в своё поле ниже: раньше он стоял
    // здесь, и фильтр «Производитель» показывал «Mercedes-Benz E-класс W212 2013»
    // и «NAA.md» вместо Bosch и Zimmermann.
    brand: part.brandName,
    priceMdl: part.priceMdl,
    priceMode: part.priceMode === "on_request" ? "on_request" : "fixed",
    rating: summary?.average??0,
    reviewCount: summary?.count??0,
    image: { alt: part.nameRu, url: cover || placeholder },
    images: part.photos.length ? part.photos.map((photo) => ({ alt: part.nameRu, url: photo.src })) : undefined,
    stock: part.stock,
    priceRub: undefined,
    condition: conditionLabel(part.condition) || undefined,
    donor: part.donorTitle || undefined,
    donorId: part.donorId ?? undefined,
    categoryId: part.categoryId ?? undefined,
    // Без возврата: так помечен сам товар, его тип или это новый расходник.
    returnRestricted: part.returnRestricted || part.typeReturnRestricted || (part.condition === "new" && part.consumable),
    attrs: part.attrs,
    crossNumbers: part.crossNumbers,
    conditionId: part.condition || undefined,
    conditionNote: part.conditionNote || undefined,
    partTypeId: part.partTypeId ?? undefined,
    donorCar: part.donor ?? undefined,
    thumbs: part.photos.length ? part.photos.map((photo) => photo.thumb || photo.preview || photo.src) : undefined,
    closeups: part.photos.length ? part.photos.map((photo) => photo.closeup) : undefined,
  };
}

/**
 * Общее для страниц витрины: шапка (телефон, часы), категории и стартовые подборки с живыми ценами и остатками.
 * Склад целиком больше не читается (П10): выдача, главная, карточка и корзина берут свои детали
 * отдельными запросами с LIMIT (catalog-sql.ts). Один раз на запрос — шапка и страница делят результат.
 */
export const getLiveHomepage = cache(async () => {
  const [homepage, settings, summary] = await Promise.all([getHomepage(), getSettings(), ratings()]);
  const ids = [...new Set([...homepage.popularProducts, ...homepage.recommendedProducts].map(({ id }) => id))];
  const [checkoutProducts, categories] = await Promise.all([
    getCheckoutCatalog({ ids }),
    liveCategories(homepage.categories),
  ]);
  const current = new Map(checkoutProducts.map((product) => [product.id, product]));
  const live = (product: Product): Product => {
    const row = current.get(product.id);
    const review = summary.get(product.id);
    const details = row ? { stock: row.stock, priceMdl: row.priceMdl, priceRub: undefined, priceMode: row.priceMode === "on_request" ? "on_request" as const : "fixed" as const } : { stock: 0 };
    return { ...product, ...details, rating: review?.average ?? 0, reviewCount: review?.count ?? 0 };
  };
  return {
    ...homepage,
    categories,
    liveProducts: [] as Product[],
    phone: settings.phones.moldova,
    hours: settings.operatorHours,
    popularProducts: homepage.popularProducts.map(live),
    recommendedProducts: homepage.recommendedProducts.map(live),
  };
});
