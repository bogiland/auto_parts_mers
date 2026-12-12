import { normalizeStockCode } from "@/lib/stock-code";
import "server-only";

import { homepageSeed } from "@/data/homepage.seed";
import type { Category, Product } from "@/domain/catalog";
import { formatValue, type AttrTemplate } from "@/lib/attributes";
import { attrSelections, parseCatalogFilters, type AttrFacet, type BrandFacet, type CatalogListing, type SearchParamsRecord } from "@/lib/catalog-listing";
import { many } from "@/lib/db";
import { notDemo } from "@/lib/demo";
import { mapStoreProduct } from "@/lib/live-catalog";
import { donorTitleSql, partColumns, partFrom, toPart, type PartDbRow } from "@/lib/parts-db";
import { ratings } from "@/lib/reviews";

/**
 * Выдача каталога в SQL (П10). Раньше страница читала весь склад и фильтровала, сортировала и резала
 * на страницы в JS (catalog-listing.ts → createCatalogListing). Теперь фильтры, сортировка и LIMIT/OFFSET
 * идут в базе, а в память попадают только 24 детали страницы и счётчики фильтров.
 *
 * Правила те же, что в createCatalogListing (она осталась как эталон и для модульных тестов):
 * qa/p10-listing-compare.mjs сверяет обе выдачи на одних и тех же адресах.
 */

const PAGE_SIZE = 24;

/** Видимая на витрине деталь. */
const visible = () => `COALESCE(p.hidden, 0) = 0 AND p.sku IS NOT NULL AND ${notDemo("p")}`;

// Нормализация текста, как в matchesQuery: нижний регистр, ё → е; «компактная» форма — без всего, кроме букв и цифр.
const lowerSql = (expr: string) => `replace(lower(${expr}), 'ё', 'е')`;
const compactSql = (expr: string) => `regexp_replace(${lowerSql(expr)}, '[^a-zа-я0-9]', '', 'g')`;
const sourceSql = `concat_ws(' ', p.name, COALESCE(b.name, ''), COALESCE(p.sku, p.id), COALESCE(p.stock_code, ''), COALESCE(p.oem_number, ''), ${donorTitleSql})`;

export function compactText(value: string) {
  return value.toLocaleLowerCase("ru-RU").replace(/ё/g, "е").replace(/[^a-zа-я0-9]/gi, "");
}

/** Порядок «по умолчанию»: стартовая витрина в своём порядке, затем склад от новых к старым — как раньше в Map. */
const seedOrder = [...homepageSeed.popularProducts, ...homepageSeed.recommendedProducts].map((product) => product.id);

class Params {
  values: unknown[] = [];
  add(value: unknown) { this.values.push(value); return `$${this.values.length}`; }
}

/** Угадывание раздела по названию — только для встроенных разделов, когда справочник владельца пуст. */
const legacyCategorySql = `CASE
  WHEN lower(p.id || ' ' || p.name) ~ '(колодк|тормозн|brake|disc)' THEN 'brakes'
  WHEN lower(p.id || ' ' || p.name) ~ '(фильтр|filter)' THEN 'filters'
  WHEN lower(p.id || ' ' || p.name) ~ '(аккумулятор|battery)' THEN 'electrical'
  WHEN lower(p.id || ' ' || p.name) ~ '(стойк|strut)' THEN 'suspension'
  WHEN lower(p.id || ' ' || p.name) ~ '(масло|oil|свеч)' THEN 'engine'
  ELSE 'accessories' END`;

export type ListingScope = {
  categorySlug?: string;
  ownCategoryIds?: string[];
  carDonorIds?: string[];
  attrTemplates?: AttrTemplate[];
};

type Parsed = ReturnType<typeof parseCatalogFilters> & { donors: string[]; attrs: Map<string, string[]> };

function parse(params: SearchParamsRecord): Parsed {
  const filters = parseCatalogFilters(params);
  const donorsParam = Array.isArray(params.donors) ? params.donors[0] : params.donors;
  return { ...filters, donors: donorsParam ? donorsParam.split(",").filter(Boolean) : [], attrs: attrSelections(params) };
}

/** Условие поиска по тексту — то же, что matchesQuery: номер без оформления или все слова запроса. */
function querySql(q: Params, query: string) {
  if (!query) return null;
  const compactQuery = compactText(query);
  const parts: string[] = [];
  if (compactQuery.length >= 4) {
    // П25: код набирают и кириллицей («М212А» вместо «M212A»).
    const latin = compactText(normalizeStockCode(query));
    if (latin !== compactQuery) parts.push(`strpos(${compactSql("COALESCE(p.stock_code, '')")}, ${q.add(latin)}) > 0`);
    const value = q.add(compactQuery);
    parts.push(`(strpos(${compactSql("COALESCE(p.sku, p.id)")}, ${value}) > 0 OR strpos(${compactSql("COALESCE(p.stock_code, '')")}, ${value}) > 0 OR strpos(${compactSql("COALESCE(p.oem_number, '')")}, ${value}) > 0)`);
  }
  const tokens = query.toLocaleLowerCase("ru-RU").replace(/ё/g, "е").split(/\s+/).filter(Boolean);
  const every = tokens.map((token) => {
    const plain = q.add(token);
    const compact = compactText(token);
    return compact ? `(strpos(${lowerSql(sourceSql)}, ${plain}) > 0 OR strpos(${compactSql(sourceSql)}, ${q.add(compact)}) > 0)` : `strpos(${lowerSql(sourceSql)}, ${plain}) > 0`;
  });
  if (every.length) parts.push(`(${every.join(" AND ")})`);
  return parts.length ? `(${parts.join(" OR ")})` : null;
}

type Skip = { brand?: boolean; attrKey?: string; allAttrs?: boolean };

/** Все условия выдачи. skip убирает фильтр для счётчика его собственных значений. */
function where(q: Params, filters: Parsed, scope: ListingScope, skip: Skip = {}, scopeOnly = false) {
  const conditions = [visible()];
  if (scope.ownCategoryIds) conditions.push(`p.category_id = ANY(${q.add(scope.ownCategoryIds)}::text[])`);
  else if (scope.categorySlug) conditions.push(`${legacyCategorySql} = ${q.add(scope.categorySlug)}`);
  if (scopeOnly) return conditions;
  if (filters.donors.length) conditions.push(`p.donor_id = ANY(${q.add(filters.donors)}::text[])`);
  const text = querySql(q, filters.query);
  if (text) conditions.push(text);
  if (filters.priceFrom) conditions.push(`COALESCE(p.price_mdl, 0) >= ${q.add(filters.priceFrom)}`);
  if (filters.priceTo) conditions.push(`COALESCE(p.price_mdl, 0) <= ${q.add(filters.priceTo)}`);
  if (filters.availability) conditions.push("p.stock > 0");
  // Выбранная машина: только детали с таких же доноров (пустой список — ничего).
  if (scope.carDonorIds) conditions.push(`p.donor_id = ANY(${q.add(scope.carDonorIds)}::text[])`);
  if (!skip.brand && filters.brands.length) conditions.push(`COALESCE(b.name, '') = ANY(${q.add(filters.brands)}::text[])`);
  if (!skip.allAttrs) {
    for (const [key, wanted] of filters.attrs) {
      if (key === skip.attrKey) continue;
      conditions.push(`COALESCE(p.attrs ->> ${q.add(key)}, '') = ANY(${q.add(wanted)}::text[])`);
    }
  }
  return conditions;
}

function orderSql(q: Params, sort: Parsed["sort"]) {
  const base = `array_position(${q.add(seedOrder)}::text[], p.id) NULLS LAST, COALESCE(p.created_at, '') DESC, p.id`;
  if (sort === "price_asc") return `p.price_mdl ASC NULLS LAST, ${base}`;
  if (sort === "price_desc") return `p.price_mdl DESC NULLS LAST, ${base}`;
  if (sort === "availability") return `(p.stock > 0) DESC, ${base}`;
  return base;
}

/** Карточки витрины из строк базы: рейтинги и курс берутся один раз, а не на каждую деталь. */
export async function toProducts(rows: PartDbRow[]): Promise<Product[]> {
  if (!rows.length) return [];
  const summary = await ratings();
  return rows.map((row) => { const part = toPart(row); return mapStoreProduct(part, null, summary.get(part.id)); });
}

export async function catalogListing(params: SearchParamsRecord, scope: ListingScope, categories: Category[]): Promise<CatalogListing> {
  const filters = parse(params);
  const filterable = (scope.attrTemplates ?? []).filter((template) => template.filterable);

  // 1. Счётчики: сколько под фильтром и сколько в наличии в разделе.
  const countQ = new Params();
  const scoped = where(countQ, filters, scope, {}, true).join(" AND ");
  const full = where(countQ, filters, scope).join(" AND ");
  const [counts] = await many<{ total: number; available: number }>(
    `SELECT COUNT(*) FILTER (WHERE ${full})::int AS total, COUNT(*) FILTER (WHERE p.stock > 0)::int AS available ${partFrom} WHERE ${scoped}`, countQ.values);
  const total = counts?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(filters.page, pageCount);

  // 2. Страница выдачи.
  const pageQ = new Params();
  const pageWhere = where(pageQ, filters, scope).join(" AND ");
  const order = orderSql(pageQ, filters.sort);
  const rowsPromise = many<PartDbRow>(`SELECT ${partColumns} ${partFrom} WHERE ${pageWhere} ORDER BY ${order} LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}`, pageQ.values);

  // 3. Фильтры: бренды (со всеми характеристиками) и каждое поле шаблона (без своего собственного значения).
  // Поиск по тексту и прочие условия считаются один раз (base), счётчики — уже по этому набору.
  const facetQ = new Params();
  const baseWhere = where(facetQ, filters, scope, { brand: true, allAttrs: true }).join(" AND ");
  // Параметр бренда добавляется, только если его использует хотя бы один запрос по характеристикам:
  // лишний параметр без ссылки на него Postgres отвергает («bind message supplies 1 parameters»).
  const brandCondition = filters.brands.length && filterable.length ? `brand = ANY(${facetQ.add(filters.brands)}::text[])` : "TRUE";
  const attrCondition = (skip?: string) => [...filters.attrs].filter(([key]) => key !== skip)
    .map(([key, wanted]) => `COALESCE(attrs ->> ${facetQ.add(key)}, '') = ANY(${facetQ.add(wanted)}::text[])`).join(" AND ") || "TRUE";
  const facetParts = [`SELECT 'brand' AS kind, brand AS key, '' AS value, COUNT(*)::int AS count, MIN(price_mdl)::int AS min_price FROM base WHERE ${attrCondition()} AND brand <> '' GROUP BY 2`];
  for (const template of filterable) {
    const key = facetQ.add(template.key);
    facetParts.push(`SELECT 'attr', ${key}::text, attrs ->> ${key}, COUNT(*)::int, NULL::int FROM base WHERE ${brandCondition} AND ${attrCondition(template.key)} AND COALESCE(attrs ->> ${key}, '') <> '' GROUP BY 3`);
  }
  const facetSql = `WITH base AS MATERIALIZED (SELECT COALESCE(b.name, '') AS brand, p.price_mdl, p.attrs ${partFrom} WHERE ${baseWhere}) ${facetParts.join(" UNION ALL ")}`;
  const [rows, facets] = await Promise.all([rowsPromise, many<{ kind: string; key: string; value: string; count: number; min_price: number | null }>(facetSql, facetQ.values)]);

  const brandFacets: BrandFacet[] = facets.filter((row) => row.kind === "brand")
    .map((row) => ({ name: row.key, count: row.count, fromPrice: row.min_price }))
    .sort((left, right) => left.name.localeCompare(right.name, "ru"));
  const attrFacets: AttrFacet[] = filterable.map((template) => {
    const chosen = filters.attrs.get(template.key) ?? [];
    return {
      key: template.key, label: template.labelRu,
      values: facets.filter((row) => row.kind === "attr" && row.key === template.key).map((row) => ({
        value: row.value, count: row.count, checked: chosen.includes(row.value),
        label: formatValue(template, template.kind === "number" ? Number(row.value) : template.kind === "bool" ? row.value === "true" : row.value),
      })).sort((left, right) => template.kind === "number" ? Number(left.value) - Number(right.value) : left.label.localeCompare(right.label, "ru")),
    };
  }).filter((facet) => facet.values.length > 0);

  const { donors: _donors, attrs: _attrs, ...plain } = filters;
  void _donors; void _attrs;
  return { availableCount: counts?.available ?? 0, brandFacets, attrFacets, categories, filters: { ...plain, page }, pageCount, products: await toProducts(rows), total };
}

/** Последние поступления: б/у или новые, только в наличии. Для главной вместо чтения всего склада. */
export async function latestProducts({ condition, limit }: { condition: "used" | "new"; limit: number }): Promise<Product[]> {
  const rows = await many<PartDbRow>(
    `SELECT ${partColumns} ${partFrom} WHERE ${visible()} AND p.stock > 0 AND ${condition === "new" ? "p.condition = 'new'" : "COALESCE(p.condition, '') <> 'new'"}
     ORDER BY COALESCE(p.created_at, '') DESC, p.id LIMIT $1`, [limit]);
  return toProducts(rows);
}

/** Похожие для карточки — отдельным запросом с LIMIT, а не из всего склада. */
export async function relatedProducts({ exclude, donorId, categoryId, donorIds, limit }: { exclude: string[]; donorId?: string | null; categoryId?: string | null; donorIds?: string[]; limit: number }): Promise<Product[]> {
  const q = new Params();
  const conditions = [visible(), "p.stock > 0", `NOT (p.id = ANY(${q.add(exclude)}::text[]))`];
  if (donorId) conditions.push(`p.donor_id = ${q.add(donorId)}`);
  if (categoryId) conditions.push(`p.category_id = ${q.add(categoryId)}`);
  if (donorIds) conditions.push(`p.donor_id = ANY(${q.add(donorIds)}::text[])`);
  if (!donorId && !categoryId) return [];
  const rows = await many<PartDbRow>(`SELECT ${partColumns} ${partFrom} WHERE ${conditions.join(" AND ")} ORDER BY COALESCE(p.created_at, '') DESC, p.id LIMIT ${Math.max(1, Math.min(limit, 50))}`, q.values);
  return toProducts(rows);
}

/** Карточки по списку ID — корзина, избранное, оформление. */
export async function productsByIds(ids: string[]): Promise<Product[]> {
  const unique = [...new Set(ids.filter((id) => typeof id === "string" && id.length <= 120))].slice(0, 100);
  if (!unique.length) return [];
  const rows = await many<PartDbRow>(`SELECT ${partColumns} ${partFrom} WHERE p.id = ANY($1::text[]) AND ${visible()}`, [unique]);
  return toProducts(rows);
}

/** Кандидаты для подсказок поиска: любая из частей запроса или номер. Точный порядок — в JS (productScore). */
/**
 * Кандидаты поиска сайта. `codes` — складские коды найденных деталей (П25) только для серверного подсчёта
 * релевантности: в Product их нет, чтобы код не уходил на страницу, когда показ кода выключен в настройках.
 */
export async function searchCandidates(tokens: string[], article: string, limit = 300): Promise<{ products: Product[]; codes: Map<string, string> }> {
  const q = new Params();
  const normalized = `regexp_replace(${lowerSql(`concat_ws(' ', p.name, COALESCE(b.name, ''), COALESCE(p.sku, p.id), COALESCE(p.stock_code, ''), COALESCE(p.oem_number, ''))`)}, '[._-]+', ' ', 'g')`;
  const any = tokens.map((token) => `strpos(${normalized}, ${q.add(token)}) > 0`);
  if (article.length > 3) {
    const value = q.add(article);
    any.push(`strpos(${compactSql("COALESCE(p.sku, p.id)")}, ${value}) > 0`, `strpos(${compactSql("COALESCE(p.stock_code, '')")}, ${value}) > 0`, `strpos(${compactSql("COALESCE(p.oem_number, '')")}, ${value}) > 0`);
    // Код, набранный кириллицей-двойником (М212А), ищем и в латинице.
    const latin = normalizeStockCode(article).toLowerCase();
    if (latin !== article) any.push(`strpos(${compactSql("COALESCE(p.stock_code, '')")}, ${q.add(latin)}) > 0`);
  }
  if (!any.length) return { products: [], codes: new Map() };
  const rows = await many<PartDbRow>(`SELECT ${partColumns} ${partFrom} WHERE ${visible()} AND (${any.join(" OR ")}) ORDER BY COALESCE(p.created_at, '') DESC LIMIT ${limit}`, q.values);
  const codes = new Map(rows.filter((row) => row.stock_code).map((row) => [String(row.id), String(row.stock_code)]));
  return { products: await toProducts(rows), codes };
}

/** Бренды деталей на витрине — для подсказок поиска. */
export async function visibleBrandNames(): Promise<string[]> {
  return (await many<{ name: string }>(`SELECT DISTINCT b.name ${partFrom} WHERE ${visible()} AND b.name IS NOT NULL ORDER BY 1`)).map((row) => row.name);
}
