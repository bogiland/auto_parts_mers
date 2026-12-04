import type { Category } from "@/domain/catalog";

export interface DirectionHomeDefinition {
  slug: "legkovye" | "avtohimiya" | "gruzovye";
  name: string;
  pageTitle: string;
  description: string;
  selectionTitle: string;
  selectionHint: string;
  brands: string[];
  categoryIds: string[];
  productOffset: number;
  /** П21: текст внизу страницы направления — свой у каждого направления. */
  seoHeading: string;
  seoText: string[];
}

export const directionHomes: DirectionHomeDefinition[] = [
  {
    slug: "legkovye",
    name: "Легковые запчасти",
    pageTitle: "Запчасти для легковых автомобилей",
    description: "Б/у детали с машин-доноров на складе в Слободзее и новые расходники. Подбор по марке, модели и номеру детали.",
    selectionTitle: "Подберём запчасть для легкового авто",
    selectionHint: "Укажите марку, модель или артикул детали.",
    brands: ["Audi", "BMW", "Chevrolet", "Citroën", "Ford", "Honda", "Hyundai", "Kia", "Mazda", "Mercedes-Benz", "Mitsubishi", "Nissan", "Opel", "Renault", "Skoda", "Toyota", "Volkswagen", "Volvo"],
    categoryIds: ["category-engine", "category-brakes", "category-suspension", "category-transmission", "category-electrical", "category-cooling", "category-body", "category-interior", "category-exhaust"],
    productOffset: 0,
    seoHeading: "Б/у запчасти с разборки и новые расходники",
    seoText: [
      "Детали снимаем с машин-доноров на нашей площадке в Слободзее, рядом продаём новые фильтры, масла и другие расходники. Начните с марки и модели в подборе или введите номер детали в поиске.",
      "Если не уверены, что деталь подойдёт, оставьте заявку: оператор сверит номер с вашей машиной.",
    ],
  },
  {
    slug: "avtohimiya",
    name: "Автохимия и масла",
    pageTitle: "Автохимия и масла",
    description: "Масла, технические жидкости и уход за автомобилем с подбором по допуску.",
    selectionTitle: "Подберём масло или автохимию",
    selectionHint: "Укажите марку, модель, двигатель или нужный допуск.",
    brands: ["Addinol", "Areol", "Bardahl", "Castrol", "Comma", "Febi", "Liqui Moly", "Mannol", "Motul", "Ravenol", "Sintec", "Total", "Valvoline", "Wolf", "ZIC"],
    // П21: у автохимии только свои разделы (масла, антифризы, жидкости). Своего раздела нет — пусто, а не тормоза и кузов.
    categoryIds: [],
    productOffset: 1,
    seoHeading: "Масла и автохимия со склада в Слободзее",
    seoText: [
      "Моторные и трансмиссионные масла, антифризы, тормозные жидкости и средства ухода за машиной. Масло удобнее подбирать по вязкости и допуску производителя.",
      "Если не знаете нужный допуск, оставьте заявку: оператор подскажет по марке и мотору.",
    ],
  },
  {
    slug: "gruzovye",
    name: "Грузовые запчасти",
    pageTitle: "Запчасти для грузовых автомобилей",
    description: "Расходники и детали для грузовой техники с подбором по модели и номеру детали.",
    selectionTitle: "Подберём запчасть для грузового авто",
    selectionHint: "Укажите марку грузовика или номер детали.",
    brands: ["DAF", "Iveco", "MAN", "Mercedes-Benz Trucks", "Renault Trucks", "Scania", "Volvo Trucks", "КамАЗ", "МАЗ"],
    categoryIds: ["category-engine", "category-brakes", "category-suspension", "category-transmission", "category-bearings", "category-filters"],
    productOffset: 3,
    seoHeading: "Запчасти для грузовых автомобилей",
    seoText: ["Расходники и детали для грузовой техники. Начните с марки грузовика или номера детали, а если нужной позиции нет, оставьте заявку."],
  },
];

const categoryPathSlugs: Record<string, string> = {
  engine: "dvigatel",
  brakes: "tormoza",
  suspension: "podveska",
  transmission: "transmissiya",
  electrical: "elektrooborudovanie",
  cooling: "ohlazhdenie",
  body: "kuzov",
  interior: "interer",
  exhaust: "vyhlop",
  filters: "filtry",
  bearings: "podshipniki",
  accessories: "aksessuary",
};

export function categoryPathSlug(categorySlug: string) {
  return categoryPathSlugs[categorySlug] ?? categorySlug;
}

export function sourceCategorySlug(categoryPathSlugValue: string) {
  return Object.entries(categoryPathSlugs).find(([, publicSlug]) => publicSlug === categoryPathSlugValue)?.[0] ?? categoryPathSlugValue;
}

/**
 * Адрес раздела каталога. Если у раздела есть собственная страница направления
 * («Автохимия» — /catalog/avtohimiya), ссылка ведёт туда, а не внутрь легковых:
 * иначе один и тот же раздел живёт по двум адресам.
 */
export function categoryBasePath(categorySlug: string) {
  return directionHomes.some((direction) => direction.slug === categorySlug) ? `/catalog/${categorySlug}` : "/catalog/legkovye";
}

export function categoryHref(categorySlug: string) {
  const base = categoryBasePath(categorySlug);
  return base === `/catalog/${categorySlug}` ? base : `${base}/${categorySlug}`;
}

export function getDirectionHome(slug: string) {
  return directionHomes.find((direction) => direction.slug === slug);
}

export function categoriesForDirection(categories: Category[], direction: DirectionHomeDefinition) {
  if (!direction.categoryIds.length) return [];
  const picked = direction.categoryIds
    .map((id) => categories.find((category) => category.id === id))
    .filter((category): category is Category => Boolean(category));
  // Как только владелец завёл собственные категории, подборка по направлениям из seed перестаёт совпадать по id.
  return picked.length ? picked : categories;
}
