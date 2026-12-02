import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { HomepageData, Product } from "@/domain/catalog";

/**
 * П10: выдача в SQL (catalogListing) должна совпадать со старой выдачей в JS (createCatalogListing)
 * на тех же данных. Сверка на локальной базе только чтением: весь склад читается так же, как раньше
 * читала витрина, и обе выдачи сравниваются по итогу, наличию, деталям страницы и счётчикам фильтров.
 */
let sql: typeof import("./catalog-sql");
let listing: typeof import("./catalog-listing");
let homepage: HomepageData;
let db: typeof import("./db");
let cases: { name: string; params: Record<string, string>; scope: import("./catalog-sql").ListingScope }[] = [];
let templates: import("./attributes").AttrTemplate[] = [];

beforeAll(async () => {
  for (const line of readFileSync(".env.local", "utf8").replace(/^﻿/, "").split(/\r?\n/)) {
    const match = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
  db = await import("./db");
  sql = await import("./catalog-sql");
  listing = await import("./catalog-listing");
  const { publicParts } = await import("./parts-db");
  const { mapStoreProduct } = await import("./live-catalog");
  const { ratings } = await import("./reviews");
  const { listAttrTemplates, categoryTree } = await import("./attributes-db");
  const { homepageSeed } = await import("@/data/homepage.seed");
  const summary = await ratings();
  // Детали с одинаковым временем заведения старая витрина отдавала в случайном порядке базы;
  // в SQL-выдаче порядок закреплён по ID — эталон упорядочен так же.
  const parts = (await publicParts()).sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "") || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const all: Product[] = parts.map((part) => mapStoreProduct(part, null, summary.get(part.id)));
  // Старая витрина: стартовые товары в своём порядке, затем склад от новых к старым.
  const seedIds = homepageSeed.popularProducts.map((product) => product.id);
  const seeds = seedIds.map((id) => all.find((product) => product.id === id)).filter((product): product is Product => Boolean(product));
  homepage = { phone: "", hours: "", heroSlides: [], categories: [], posts: [], popularProducts: seeds, recommendedProducts: [], liveProducts: all.filter((product) => !seedIds.includes(product.id)) };
  templates = (await listAttrTemplates()).filter((template) => template.filterable);

  const brand = all.find((product) => product.brand)?.brand ?? "Bosch";
  const diameter = all.find((product) => product.attrs?.diameter_mm !== undefined)?.attrs?.diameter_mm;
  const donors = [...new Set(all.map((product) => product.donorId).filter(Boolean))] as string[];
  const categories = [...new Set(all.map((product) => product.categoryId).filter(Boolean))] as string[];
  const base: { name: string; params: Record<string, string> }[] = [
    { name: "всё", params: {} },
    { name: "поиск «диск»", params: { q: "диск" } },
    { name: "поиск по номеру A654", params: { q: "A654" } },
    { name: "поиск двумя словами", params: { q: "тормозной диск" } },
    { name: "цена по возрастанию", params: { sort: "price_asc" } },
    { name: "цена по убыванию, стр. 2", params: { sort: "price_desc", page: "2" } },
    { name: "сначала в наличии", params: { sort: "availability" } },
    { name: "только в наличии", params: { availability: "in_stock" } },
    { name: "бренд", params: { brand } },
    { name: "цена 500–2000", params: { price_from: "500", price_to: "2000" } },
    { name: "страница 99", params: { page: "99" } },
    { name: "доноры", params: { donors: donors.slice(0, 2).join(",") } },
    ...(diameter !== undefined ? [{ name: "диаметр", params: { a_diameter_mm: String(diameter) } }, { name: "диаметр и бренд", params: { a_diameter_mm: String(diameter), brand } }] : []),
  ];
  cases = base.map((item) => ({ ...item, scope: { attrTemplates: templates } }));
  for (const category of categories.slice(0, 8)) {
    const ids = await categoryTree(category);
    cases.push({ name: `раздел ${category}`, params: {}, scope: { ownCategoryIds: ids, attrTemplates: templates } });
    cases.push({ name: `раздел ${category}, цена ↑`, params: { sort: "price_asc" }, scope: { ownCategoryIds: ids, attrTemplates: templates } });
  }
  cases.push({ name: "машина", params: {}, scope: { carDonorIds: donors.slice(0, 3), attrTemplates: templates } });
  cases.push({ name: "машина без доноров", params: {}, scope: { carDonorIds: [], attrTemplates: templates } });
  cases.push({ name: "встроенный раздел «тормоза»", params: {}, scope: { categorySlug: "brakes", attrTemplates: templates } });
  cases.push({ name: "встроенный раздел «прочее»", params: {}, scope: { categorySlug: "accessories", attrTemplates: templates } });
}, 60000);

afterAll(async () => { await db?.pool().end(); });

describe("SQL-выдача совпадает со старой выдачей в JS", () => {
  it("на всех проверочных адресах", async () => {
    expect(cases.length).toBeGreaterThan(10);
    const differences: string[] = [];
    for (const item of cases) {
      const before = listing.createCatalogListing(homepage, item.params, item.scope.categorySlug, item.scope.ownCategoryIds, item.scope.carDonorIds, templates);
      const after = await sql.catalogListing(item.params, item.scope, []);
      const pick = (value: typeof before) => ({
        total: value.total, available: value.availableCount, page: value.filters.page, pages: value.pageCount,
        ids: value.products.map((product) => product.id),
        brands: value.brandFacets.map((facet) => `${facet.name}:${facet.count}:${facet.fromPrice}`),
        attrs: value.attrFacets.map((facet) => `${facet.key}=${facet.values.map((entry) => `${entry.value}:${entry.count}:${entry.checked}`).join(",")}`),
      });
      const left = JSON.stringify(pick(before)), right = JSON.stringify(pick(after));
      if (left !== right) differences.push(`${item.name}\n  JS:  ${left.slice(0, 600)}\n  SQL: ${right.slice(0, 600)}`);
    }
    console.log(`сверено адресов: ${cases.length}, расхождений: ${differences.length}`);
    expect(differences).toEqual([]);
  }, 120000);
});
