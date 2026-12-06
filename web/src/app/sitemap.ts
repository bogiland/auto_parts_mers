import type { MetadataRoute } from "next";
import { categoryBasePath, categoryHref, directionHomes } from "@/data/directions.seed";
import { many } from "@/lib/db";
import { notDemo } from "@/lib/demo";
import { showroomVehicles } from "@/lib/vehicles-db";
import { publicCategories } from "@/lib/reference-db";
import { visiblePages } from "@/lib/pages-db";
import { articles } from "@/lib/news";
import { absolute } from "@/lib/seo";
import { bodySitemapEntries } from "@/lib/body-landing";
import { aggregateCodes, aggregateInventory } from "@/lib/aggregate-landing";
import { geoPages } from "@/lib/geo-pages";
import { stockedBrands } from "@/lib/brand-landing";
import { translatedPath } from "@/lib/translated-path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries = new Map<string, MetadataRoute.Sitemap[number]>();
  const add = (path: string, priority: number, updated?: string | Date | null) => {
    const url = absolute(path);
    const date = updated ? new Date(updated) : null;
    entries.set(url, { url, priority, changeFrequency: "weekly", ...(date && Number.isFinite(date.getTime()) ? { lastModified: date } : {}) });
  };
  add("/", 1);
  add("/buyout", 0.7);
  for (const city of Object.keys(geoPages)) add(`/locations/${city}`, 0.5);
  if ((await aggregateInventory()).total) add("/assemblies", 0.7);
  for (const path of await aggregateCodes()) add(path, 0.6);
  const brands = (await stockedBrands()).filter((brand) => brand.count > 0);
  if (brands.length) add("/brands", 0.6);
  for (const brand of brands) add(`/brands/${brand.slug}`, 0.6);
  const excluded = new Set(["carwash", "media", "cart", "checkout", "search", "favorites", "account", "login", "register"]);
  for (const page of await visiblePages()) {
    if (["autoservice", "russification", "carwash"].includes(page.slug) && !page.serviceReady) continue;
    if (!excluded.has(page.slug) && page.bodyRu.replace(/<[^>]*>/g, "").trim()) add(`/${page.slug}`, 0.5);
  }
  const news = await articles();
  if (news.length) add("/news", 0.5);
  for (const article of news) add(`/news/${article.slug}`, 0.5, article.published_at);
  const categories = await publicCategories();
  const counts = await many<{ category_id: string; count: string; updated: Date }>(`
    SELECT p.category_id, COUNT(*) AS count, MAX(p.updated_at) AS updated
    FROM catalog_products p WHERE p.hidden=0 AND p.sku IS NOT NULL AND ${notDemo("p")}
    AND (p.stock>0 OR NULLIF(p.sold_at,'')::timestamptz > now()-interval '90 days') GROUP BY p.category_id`);
  const byCategory = new Map(counts.map((row) => [row.category_id, row]));
  for (const category of categories) {
    const own = byCategory.get(category.id);
    const children = category.children.filter((child) => byCategory.has(child.id));
    if (!own && !children.length) continue;
    const base = categoryBasePath(category.slug);
    add(categoryHref(category.slug), 0.7, own?.updated);
    for (const child of children) add(`${base}/${child.slug}`, 0.6, byCategory.get(child.id)?.updated);
  }
  for (const direction of directionHomes) {
    if (direction.slug === "legkovye" ? counts.length > 0 : categories.some((category) => category.slug === direction.slug && category.parts > 0)) add(`/catalog/${direction.slug}`, 0.8);
  }
  for (const make of await showroomVehicles()) {
    if (make.models.length > 1) add(`/catalog/legkovye/${make.slug}`, 0.6);
    for (const model of make.models) {
      if (model.parts >= 3) add(`/catalog/legkovye/${make.slug}/${model.slug}`, 0.6);
    }
  }
  for (const body of await bodySitemapEntries()) add(body.path,0.6,body.updated);
  const donors = await many<{ id: string; updated_at: Date }>(`SELECT d.id,d.updated_at FROM donors d
    WHERE d.visible=1 AND ${notDemo("d")} AND EXISTS (SELECT 1 FROM catalog_products p
    WHERE p.donor_id=d.id AND p.hidden=0 AND p.sku IS NOT NULL AND ${notDemo("p")}
    AND (p.stock>0 OR NULLIF(p.sold_at,'')::timestamptz > now()-interval '90 days')) ORDER BY d.updated_at DESC`);
  for (const donor of donors) add(`/donors/${donor.id}`, 0.6, donor.updated_at);
  const products = await many<{ id: string; slug: string | null; updated_at: Date }>(`
    SELECT p.id,p.slug,p.updated_at FROM catalog_products p
    WHERE p.hidden=0 AND p.sku IS NOT NULL AND ${notDemo("p")}
    AND (p.stock>0 OR NULLIF(p.sold_at,'')::timestamptz > now()-interval '90 days')
    ORDER BY CASE WHEN p.stock>0 THEN 0 ELSE 1 END,p.updated_at DESC`);
  for (const product of products) add(`/products/${product.slug || product.id}`, 0.6, product.updated_at);
  for (const entry of [...entries.values()]) {
    const path = new URL(entry.url).pathname.replace(/^\/ru/, "") || "/";
    if (!await translatedPath(path)) continue;
    const ro = absolute(path, "ro");
    const languages = { ru: entry.url, ro, "x-default": entry.url };
    entry.alternates = { languages };
    entries.set(ro, { ...entry, url: ro, alternates: { languages } });
  }
  return [...entries.values()];
}
