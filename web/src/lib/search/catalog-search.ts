import { searchCandidates, visibleBrandNames } from "@/lib/catalog-sql";
import { getLiveHomepage } from "@/lib/live-catalog";
import type { Product } from "@/domain/catalog";

import { normalizeStockCode } from "@/lib/stock-code";

import { normalizeArticle, normalizeQuery, parseQuery } from "./query";
import type { SearchBrand, SearchCategory, SearchSuggestionResponse } from "./types";

const categoryAliases: Record<string, string[]> = {
  engine: ["двигател", "мотор"],
  brakes: ["тормоз", "колодк", "диск"],
  suspension: ["подвес", "амортиз"],
  transmission: ["трансмисс", "коробк"],
  electrical: ["аккумулятор", "генератор", "стартер", "электр"],
  cooling: ["охлажден", "радиатор"],
  filters: ["фильтр", "масло"],
};

function searchTokens(value: string) {
  return normalizeQuery(value).split(" ").filter((item) => item.length > 1);
}

function containsEveryToken(source: string, query: string) {
  const normalizedSource = normalizeQuery(source);
  return searchTokens(query).every((token) => normalizedSource.includes(token));
}

function categoryScore(category: SearchCategory, query: string) {
  const normalized = normalizeQuery(query);
  const aliases = categoryAliases[category.slug] ?? [];
  if (normalizeQuery(category.name) === normalized) return 100;
  if (aliases.some((alias) => normalized.includes(alias))) return 80;
  return containsEveryToken(`${category.name} ${category.path}`, normalized) ? 50 : 0;
}

function productScore(product: Product, query: string, stockCode = "") {
  const article = normalizeArticle(query);
  if (article.length > 3 && normalizeArticle(product.sku) === article) return 1000;
  // П25: складской код, который покупатель называет по телефону или вводит в поиск.
  // Ищем по коду всегда (searchCode), показываем — только если включено в настройках (stockCode).
  // Кириллица-двойник (М212А) приводится к латинице, как при вводе кода в админке.
  const code = normalizeArticle(normalizeStockCode(query));
  const own = normalizeArticle(stockCode || product.stockCode || "");
  if (code.length > 3 && own && own === code) return 1000;
  if (code.length > 3 && own && own.includes(code)) return 800;
  if (normalizeArticle(product.sku).includes(article) && article.length > 3) return 800;
  if (normalizeArticle(product.oem ?? "") === article && article.length > 3) return 1000;
  if (normalizeArticle(product.oem ?? "").includes(article) && article.length > 3) return 800;
  if (containsEveryToken(`${product.name} ${product.brand} ${product.sku} ${product.oem ?? ""}`, query)) return 100;
  return 0;
}

function uniqueBySku(items: Product[]) {
  // Одна деталь — одна подсказка: склад передаётся первым, поэтому оставляем первое вхождение id.
  const seen = new Map<string, Product>();
  for (const item of items) if (!seen.has(item.id)) seen.set(item.id, item);
  return [...seen.values()];
}

export async function searchCatalog(query: string) {
  // Подсказки ищут по тому же складу, что и выдача: детали из админки, а не только демонабор.
  // П10: кандидаты выбирает база (любое слово запроса или номер), весь склад в память не читается.
  // Порядок и отбор — прежние: productScore ниже.
  const parsed = parseQuery(query);
  const searchedForCandidates = parsed.text || parsed.normalized;
  const [homepage, { products: candidates, codes }, brandNames] = await Promise.all([
    getLiveHomepage(),
    searchCandidates(searchTokens(searchedForCandidates), normalizeArticle(searchedForCandidates)),
    visibleBrandNames(),
  ]);
  const products = uniqueBySku([...candidates, ...homepage.popularProducts, ...homepage.recommendedProducts]);
  const categories: SearchCategory[] = homepage.categories.map((category) => ({
    name: category.name,
    path: `Запчасти / ${category.name}`,
    slug: category.slug,
  }));
  const searchedText = parsed.text || parsed.normalized;
  const filteredProducts = products
    .map((product) => ({ product, score: productScore(product, searchedText, codes.get(product.id)) }))
    .filter((item) => item.score > 0)
    .filter(({ product }) => !parsed.brand || normalizeQuery(product.brand) === parsed.brand)
    .sort((left, right) => right.score - left.score)
    .map(({ product }) => product);
  const filteredCategories = categories
    .map((category) => ({ category, score: categoryScore(category, searchedText) }))
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score)
    .map(({ category }) => category);
  const brands: SearchBrand[] = [...new Set([...brandNames, ...homepage.popularProducts.map((product) => product.brand)])]
    .filter((brand) => containsEveryToken(brand, searchedText))
    .map((name) => ({ name, slug: normalizeQuery(name).replace(/\s+/g, "-") }));

  return { categories: filteredCategories, parsed, products: filteredProducts, brands };
}

export async function getSuggestions(query: string): Promise<SearchSuggestionResponse> {
  const result = await searchCatalog(query);
  const exactCategory = result.categories.find((category) => normalizeQuery(category.name) === result.parsed.text);
  const searchParams = new URLSearchParams({ from_global: "true", q: query });


  return {
    products: result.products.slice(0, 6).map((product) => ({
      id: product.id,
      slug: product.id,
      name: product.name,
      sku: product.sku,
      stockCode: product.stockCode ?? "",
      brand: product.brand,
      price: product.priceMdl,
      thumb: product.image,
    })),
    categories: result.categories.slice(0, 4),
    brands: result.brands.slice(0, 3),
    redirect: exactCategory ? `/catalog/legkovye/${exactCategory.slug}?${searchParams}` : undefined,
  };
}
