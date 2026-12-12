import { T } from "@/components/ui/T";
import Link from "@/components/ui/LocaleLink";
import { notFound } from "next/navigation";
import { permanentRedirect, redirect } from "@/lib/locale-redirect";

import { CatalogResultsPage } from "@/components/catalog/CatalogResultsPage";
import { VehicleJourney } from "@/components/catalog/vehicle-journey";
import { SiteHeader } from "@/components/header/SiteHeader";
import { SiteFooter } from "@/components/layout/site-footer";
import { fitTitle, fitDescription, pageMetadata, siteName } from "@/lib/seo";
import { getDirectionHome, sourceCategorySlug } from "@/data/directions.seed";
import { getHomepage } from "@/lib/catalog-gateway";
import { getLiveHomepage } from "@/lib/live-catalog";
import { categorySlugFromPath, type SearchParamsRecord } from "@/lib/catalog-listing";
import { showroomMake, showroomVehicles } from "@/lib/vehicles-db";
import { findPublicCategory, storefrontBrands } from "@/lib/reference-db";
import { categoriesForDirection, categoryHref, categoryBasePath } from "@/data/directions.seed";
import { publicCategories } from "@/lib/reference-db";
import { bodyLanding } from "@/lib/body-landing";
import { BodyLanding } from "@/components/catalog/BodyLanding";
import { categoryInventoryText } from "@/lib/inventory-text";
import { shortIdentity } from "@/lib/seo-identity";
import { stockTitle } from "@/lib/seo";

type CatalogCategoryPageProps = {
  params: Promise<{ categoryPath: string[]; direction: string }>;
  searchParams: Promise<SearchParamsRecord>;
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: CatalogCategoryPageProps) {
  const { categoryPath, direction } = await params;
  const site = await siteName();
  const path = `/catalog/${direction}/${categoryPath.join("/")}`;
  const home = getDirectionHome(direction);
  const special: Record<string, string> = { all: "Все запчасти", brands: "Бренды", categories: "Категории" };
  const first = categoryPath[0];
  const body = direction === "legkovye" && categoryPath.length >= 2 && categoryPath.length <= 3 ? await bodyLanding(first, categoryPath[1], categoryPath[2] ?? "") : null;
  if (body) return pageMetadata({ path: body.path, title: fitTitle([body.title], site), description: fitDescription([body.text]), noindex: body.total < 3 });
  if (categoryPath.length === 1 && special[first]) {
    const name = `${special[first]}: ${home?.name ?? direction}`;
    return pageMetadata({ path, title: fitTitle([name], site), description: fitDescription([`${name}. Каталог с ценами и наличием на складе в Слободзее`, "Подбор деталей и доставка по ПМР и Молдове"]) });
  }
  const make = direction === "legkovye" ? await showroomMake(first) : null;
  if (make) {
    const model = make.models.find((item) => item.slug === categoryPath[1]);
    const generation = model?.generations.find((item) => item.slug === categoryPath[2]);
    if (generation) {
      const landing = await bodyLanding(make.slug, generation.slug, "");
      if (landing) return pageMetadata({ path: landing.path, title: fitTitle([landing.title], site), description: fitDescription([landing.text]), noindex: landing.total < 3 });
    }
    const name = [make.name, model?.name, generation?.name].filter(Boolean).join(" ");
    const count = generation?.parts ?? model?.parts ?? make.parts;
    const fullTitle = `Запчасти ${name}`;
    const title = fullTitle.length + site.length + 3 > 60 ? stockTitle([fullTitle], shortIdentity(path), site) : fitTitle([fullTitle], site);
    return pageMetadata({ path, title, description: fitDescription([`Запчасти для ${name}: ${count} деталей на складе в Слободзее`, "Цены и наличие, подбор с донора. Доставка по ПМР и Молдове"]), noindex: Boolean(generation && count < 3) });
  }
  const own = await findPublicCategory(categoryPath.at(-1) ?? "");
  if (own && own.status !== "redirect") {
    if (own.status === "hidden") return pageMetadata({ path, title: fitTitle(["Раздел временно недоступен"], site), description: "Раздел каталога временно недоступен.", noindex: true });
    const categories = await publicCategories();
    const parent = categories.find((item) => item.id === own.id || item.children.some((child) => child.id === own.id));
    const canonical = parent ? parent.id === own.id ? categoryHref(parent.slug) : `${categoryBasePath(parent.slug)}/${own.slug}` : path;
    return pageMetadata({ path: canonical, title: fitTitle([own.seoTitle || own.name], site), description: fitDescription([own.seoDescription || `${own.name}: автозапчасти, цены и наличие на складе в Слободзее`, "Подбор и доставка по ПМР и Молдове"]) });
  }
  const category = (await getHomepage()).categories.find((item) => item.slug === categorySlugFromPath(categoryPath.at(-1) ?? ""));
  const name = category?.name ?? home?.name ?? "Каталог запчастей";
  return pageMetadata({ path, title: fitTitle([name, home?.name], site), description: fitDescription([`${name}: цены и наличие автозапчастей в Слободзее`, "Подбор деталей, доставка по ПМР и Молдове"]) });
}

export default async function CatalogCategoryPage({ params, searchParams }: CatalogCategoryPageProps) {
  const [{ categoryPath, direction: directionSlug }, query] = await Promise.all([params, searchParams]);
  const direction = getDirectionHome(directionSlug);
  if (!direction) notFound();
  const homepage = await getLiveHomepage();
  const [first] = categoryPath;
  const vehicleBrand = directionSlug === "legkovye" ? await showroomMake(first ?? "") : null;
  const own = (await findPublicCategory(categoryPath.at(-1) ?? ""));
  if (own?.status === "redirect") permanentRedirect(`/catalog/${directionSlug}/${own.slug}`);

  // Фильтр отправляется туда же, где стоит человек. Раньше он уходил на /catalog/<раздел> —
  // такого адреса нет, и «Применить» открывало чёрную английскую 404.
  const here = `/catalog/${directionSlug}/${categoryPath.join("/")}`;
  let content: React.ReactNode;
  const body = directionSlug === "legkovye" && categoryPath.length >= 2 && categoryPath.length <= 3 ? await bodyLanding(first, categoryPath[1], categoryPath[2] ?? "") : null;
  if (body) {
    content = <BodyLanding data={body} query={query} />;
  } else if (directionSlug === "legkovye" && first === "brands") {
    // Марка показывается, только если у неё есть деталь: ссылок в пустоту больше нет.
    const makes = await showroomVehicles();
    content = <main className="container-site section-stack bg-surface-2 pb-12 pt-4"><section className="rounded-ui bg-white p-4 desktop:p-6"><h1 className="text-section font-bold text-ink">Все марки автомобилей</h1><p className="mt-2 text-body text-ink-2">Показаны марки, детали с которых есть у нас на складе.</p><div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4 desktop:grid-cols-5">{makes.map((make) => <Link className="rounded-ui p-3 text-body font-bold text-ink hover:bg-surface-2" href={`/catalog/legkovye/${make.slug}`} key={make.slug}>{make.name}<span className="block text-meta font-normal text-ink-2">{make.inStock} в наличии</span></Link>)}</div></section></main>;
  } else if (directionSlug === "legkovye" && first === "categories") {
    content = <main className="container-site section-stack bg-surface-2 pb-12 pt-4"><section className="rounded-ui bg-white p-4 desktop:p-6"><h1 className="mb-4 text-section font-bold text-ink"><T text="Все категории" /></h1><div className="grid grid-cols-2 gap-2 md:grid-cols-4 desktop:grid-cols-6">{homepage.categories.map((category) => <Link className="rounded-ui bg-surface-2 p-3 text-body font-bold text-ink hover:text-accent" href={`/catalog/legkovye/${category.slug}`} key={category.id}>{category.name}</Link>)}</div></section></main>;
  } else if (directionSlug === "legkovye" && first === "all") {
    content = <CatalogResultsPage categoryName="Все запчасти" pathOverride="/catalog/legkovye/all" homepage={homepage} searchParams={query} />;
  } else if (directionSlug !== "legkovye" && first === "all" && categoryPath.length === 1) {
    // П19: «Смотреть каталог» и бренды автохимии вели в 404 — /all был только у легковых.
    const scope = await findPublicCategory(directionSlug);
    content = <CatalogResultsPage categoryName={direction.name} homepage={homepage} ownCategoryId={scope && scope.status === "ok" ? scope.id : undefined} pathOverride={here} searchParams={query} />;
  } else if (directionSlug !== "legkovye" && first === "brands" && categoryPath.length === 1) {
    const own = await storefrontBrands();
    const names = own.length ? own.map((brand) => brand.name) : direction.slug === "avtohimiya" ? direction.brands : [];
    content = <main className="container-site section-stack bg-surface-2 pb-12 pt-4"><section className="rounded-ui bg-white p-4 desktop:p-6"><h1 className="text-section font-bold text-ink">Бренды: {direction.name}</h1><div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4 desktop:grid-cols-5">{names.map((name) => <Link className="rounded-ui p-3 text-body font-bold text-ink hover:bg-surface-2" href={`/catalog/${directionSlug}/all?brand=${encodeURIComponent(name)}`} key={name}>{name}</Link>)}</div></section></main>;
  } else if (directionSlug !== "legkovye" && first === "categories" && categoryPath.length === 1) {
    const list = categoriesForDirection(homepage.categories, direction);
    content = <main className="container-site section-stack bg-surface-2 pb-12 pt-4"><section className="rounded-ui bg-white p-4 desktop:p-6"><h1 className="text-section font-bold text-ink">Категории: {direction.name}</h1><div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4 desktop:grid-cols-6">{list.map((category) => <Link className="rounded-ui bg-surface-2 p-3 text-body font-bold text-ink hover:text-accent" href={`/catalog/${directionSlug}/${category.slug}`} key={category.id}>{category.name}</Link>)}</div></section></main>;
  } else if (vehicleBrand) {
    content = await VehicleJourney({ homepage, path: categoryPath });
    if (!content) notFound();
  } else if (own && own.status === "hidden") {
    content = <main className="container-site section-stack bg-surface-2 pb-12 pt-4"><section className="rounded-ui bg-white p-4 desktop:p-6"><h1 className="text-section font-bold text-ink">Раздел временно недоступен</h1><p className="mt-2 text-body text-ink-2">Этот раздел каталога сейчас закрыт. Загляните позже или напишите оператору, и мы подберём деталь вручную.</p><Link className="mt-4 inline-flex rounded-ui bg-accent px-4 py-3 text-btn font-bold text-white hover:bg-accent-hover" href="/catalog/legkovye">Вернуться в каталог</Link></section></main>;
  } else if (own && own.status === "ok") {
    content = <CatalogResultsPage categoryName={own.name} categorySlug={own.slug} homepage={homepage} intro={own.seoText || own.intro || await categoryInventoryText(own.id, own.name)} ownCategoryId={own.id} pathOverride={here} searchParams={query} />;
  } else {
    // The homepage also links to the built-in categories when the live
    // directory contains a different set of slugs.
    const builtInCategories = (await getHomepage()).categories;
    const categorySlug = categorySlugFromPath(sourceCategorySlug(categoryPath.at(-1) ?? ""));
    const category = builtInCategories.find((item) => item.slug === categorySlug);
    if (!category) {
      // Подраздела ещё нет в каталоге: вместо ошибки уводим в ближайший раздел выше по пути.
      for (let depth = categoryPath.length - 1; depth > 0; depth -= 1) {
        const parent = categorySlugFromPath(sourceCategorySlug(categoryPath[depth - 1]));
        if (builtInCategories.some((item) => item.slug === parent)) redirect(`/catalog/${directionSlug}/${categoryPath[depth - 1]}`);
      }
      notFound();
    }
    content = <CatalogResultsPage categoryName={category.name} categorySlug={category.slug} homepage={homepage} pathOverride={here} searchParams={query} />;
  }

  return <><SiteHeader hours={homepage.hours} phone={homepage.phone} />{content}<SiteFooter /></>;
}
