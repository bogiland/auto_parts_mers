import { T } from "@/components/ui/T";
import Link from "@/components/ui/LocaleLink";
import { cache } from "react";
import { notFound } from "next/navigation";
import { permanentRedirect } from "@/lib/locale-redirect";

import { SiteHeader } from "@/components/header/SiteHeader";
import { SiteFooter } from "@/components/layout/site-footer";
import { ProductDetails, type CardFacts } from "@/components/product/ProductDetails";
import { ProductRail } from "@/components/product/ProductRail";
import { SectionHeader } from "@/components/ui/section-header";
import { getHomepage } from "@/lib/catalog-gateway";
import { relatedProducts } from "@/lib/catalog-sql";
import { getLiveHomepage, toStoreProduct } from "@/lib/live-catalog";
import { partByPublicId, productRedirect, slugRedirect } from "@/lib/parts-db";
import { JsonLd } from "@/components/seo/JsonLd";
import { fitDescription, fitTitle, pageMetadata, siteName } from "@/lib/seo";
import { breadcrumbLd, productCrumbs, productDescription, productLd, productTitle, saleState } from "@/lib/seo-product";
import { productPath } from "@/domain/catalog";
import { ReviewsBlock } from "@/components/reviews/ReviewsBlock";
import { AdSlot } from "@/components/ads/AdSlot";
import { rating } from "@/lib/reviews";
import { selectedCar } from "@/lib/selected-car";
import { showDemo } from "@/lib/demo";
import { getSettings } from "@/lib/checkout-db";
import { categoryPath, fitmentsOf, listAttrTemplates, relatedCategories } from "@/lib/attributes-db";
import { formatAttrs, templatesFor } from "@/lib/attributes";
import { categoryBasePath } from "@/data/directions.seed";
import { donorsOf, showroomVehicles, vehicleSlug } from "@/lib/vehicles-db";
import type { Product } from "@/domain/catalog";
import { productIdentity } from "@/lib/seo-identity";

// Одна деталь по ID — один запрос на страницу: заголовок (generateMetadata) и сама страница делят результат.
const partForPage = cache(partByPublicId);

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/products/[id]">) {
  const { id, lang } = await params;
  const [own, site] = await Promise.all([partForPage(id), siteName()]);
  if (own && !own.hidden && own.sku && (showDemo() || !own.demo)) {
    const sale = saleState(own);
    const product = await toStoreProduct(own);
    const identity = await productIdentity(own);
    return pageMetadata({ path: productPath(product), title: productTitle(own, site, identity, lang === "ro" ? "ro" : "ru"), description: productDescription(own, sale, identity, lang === "ro" ? "ro" : "ru"), image: product.images?.[0]?.url, noindex: sale === "gone" || (lang === "ro" && !own.nameRo.trim()) });
  }
  const homepage = await getHomepage();
  const starter = [...homepage.popularProducts, ...homepage.recommendedProducts].find((item) => item.id === id);
  if (starter) return pageMetadata({ path: productPath(starter), title: fitTitle([starter.name, starter.brand, starter.sku, "новый"], site), description: fitDescription([`${starter.name}${starter.brand ? `, ${starter.brand}` : ""}`, starter.sku ? `Артикул ${starter.sku}` : "", "Самовывоз в Слободзее, доставка по ПМР и Молдове"]) });
  return { title: { absolute: fitTitle(["Деталь не найдена"], site) }, robots: { index: false } };
}

function daysWord(count: number) {
  const tail = count % 100 >= 11 && count % 100 <= 14 ? 0 : count % 10;
  if (tail === 1) return "день";
  if (tail >= 2 && tail <= 4) return "дня";
  return "дней";
}

export default async function ProductPage({ params }: PageProps<"/[lang]/products/[id]">) {
  const { id } = await params;
  const homepage = await getLiveHomepage();
  const starters = [...homepage.popularProducts, ...homepage.recommendedProducts];
  // Склад — единственный источник: если деталь заведена в базе, карточка берёт данные оттуда
  // (тип, характеристики, донор, состояние). Стартовая витрина — только запасной вариант.
  const own = (await partForPage(id));
  // Демо-деталь на боевом сервере (NAA_SHOW_DEMO не задан) не открывается — как скрытая.
  const product: Product | undefined = own && !own.hidden && own.sku && (showDemo() || !own.demo) ? await toStoreProduct(own) : starters.find((item) => item.id === id || item.sku === id);

  // П19: адрес по id или прежнему slug — постоянным 301 на нынешний.
  if (product && own && own.slug && id !== own.slug) permanentRedirect(productPath(product));
  if (!product) {
    const renamed = await slugRedirect(id);
    if (renamed) permanentRedirect(`/products/${renamed}`);
    // Старый адрес дубля ведёт на основную карточку: ссылки из переписки и поиска
    // продолжают работать, а поисковик склеивает две страницы в одну.
    const moved = await productRedirect(id);
    if (moved) permanentRedirect(`/products/${moved}`);
    notFound();
  }

  const [{ car }, settings, templates, path, fitments, makes] = await Promise.all([
    selectedCar(), getSettings(), listAttrTemplates(), categoryPath(own?.categoryId ?? null), own ? fitmentsOf(own.id) : Promise.resolve([]), showroomVehicles(),
  ]);
  const summary = await rating(product.id); product.rating = summary?.average ?? 0; product.reviewCount = summary?.count ?? 0;

  // Таблица характеристик по шаблону категории и типа. Пустые поля не показываются.
  const specs = own ? formatAttrs(templatesFor(templates, path, own.partTypeId), own.attrs) : [];
  const returnDays = Number((settings as { returnDays?: number }).returnDays ?? 2);
  const facts: CardFacts = {
    specs,
    fitments: fitments.map((item) => ({ ...item })),
    returnLine: product.returnRestricted
      ? { restricted: true, text: "Возврату не подлежит. Осмотрите деталь при получении." }
      : { restricted: false, text: `Возврат ${returnDays} ${daysWord(returnDays)}: деталь с нашей меткой, доставку обратно оплачивает покупатель.` },
    conditionNote: own?.conditionNote ?? "",
    applicability: own?.applicability ?? "",
  };

  // «Эта же категория» — для выбранной машины, а если её нет — для машины-донора этой детали.
  const donorCar = own?.donor ?? null;
  const targetCar = car ?? (donorCar ? (() => {
    const make = makes.find((item) => item.slug === vehicleSlug(donorCar.make));
    const model = make?.models.find((item) => item.slug === vehicleSlug(donorCar.model));
    const generation = model?.generations.find((item) => item.slug === vehicleSlug(donorCar.generation));
    if (!make || !model) return null;
    return { label: [make.name, model.name, generation?.name !== model.name ? generation?.name : ""].filter(Boolean).join(" "), donorIds: donorsOf(make, model.slug, generation?.slug), slug: [make.slug, model.slug, generation?.slug].filter(Boolean).join("/") };
  })() : null);
  // П10: похожие — отдельными запросами с LIMIT 6, а не выборкой из всего склада.
  const sameDonor = own?.donorId ? await relatedProducts({ exclude: [product.id], donorId: own.donorId, limit: 6 }) : [];
  // Сопутствующие разделы: к диску — колодки и датчики, к маслу — фильтры.
  const [sameCategory, related] = await Promise.all([
    own?.categoryId ? relatedProducts({ exclude: [product.id, ...sameDonor.map((item) => item.id)], categoryId: own.categoryId, donorIds: targetCar?.donorIds, limit: 6 }) : Promise.resolve([]),
    relatedCategories(path),
  ]);
  // П19: проданная деталь — сверху «Ещё с W212»: детали того же кузова со всех доноров.
  const sale = own ? saleState(own) : "available";
  const sameBody = sale !== "available" && targetCar?.donorIds?.length ? await relatedProducts({ exclude: [product.id], donorIds: targetCar.donorIds, limit: 12 }) : [];
  const crumbs = own ? await productCrumbs(own, product) : [{ name: "Главная", path: "/" }, { name: "Каталог", path: "/catalog/legkovye" }, { name: product.name }];
  const carQuery = targetCar ? `?car=${encodeURIComponent(targetCar.slug)}` : "";

  return (
    <>
      <SiteHeader hours={homepage.hours} phone={homepage.phone} />
      <main className="container-site section-stack bg-surface">
        <nav aria-label="Хлебные крошки" className="min-w-0 break-words text-meta text-ink-2">
          {crumbs.map((crumb, index) => <span key={`${crumb.name}-${index}`}>{index ? <span aria-hidden="true"> / </span> : null}{crumb.path ? <Link className="hover:text-accent" href={crumb.path}>{crumb.name}</Link> : <span className="text-ink">{crumb.name}</span>}</span>)}
        </nav>
        {own ? <JsonLd data={await productLd(own, product, sale)} /> : null}
        <JsonLd data={breadcrumbLd(crumbs)} />
        {sale !== "available" && own ? <section className="grid min-w-0 gap-3 rounded-ui border border-line bg-white p-4" data-sold>
          <p className="text-block font-bold text-ink"><T text="Продано" />{own.soldAt ? ` ${new Date(own.soldAt).toLocaleDateString("ru-RU")}` : ""}</p>
          <p className="text-body text-ink-2">Эту деталь уже купили. {sameBody.length ? `Ниже то, что ещё есть с ${targetCar?.label ?? "этой машины"}.` : "Оставьте заявку, и мы проверим, нет ли такой же с другой машины."}</p>
          {sameBody.length ? <><SectionHeader href={targetCar ? `/catalog/legkovye/${targetCar.slug}` : undefined} linkText="Все детали" title={`Ещё с ${targetCar?.label ?? "этой машины"}`} /><ProductRail products={sameBody} /></> : null}
        </section> : null}
        <ProductDetails car={car} facts={facts} key={product.id} product={product} />
        {related.length ? <section className="min-w-0" data-related>
          <SectionHeader title="Вместе с этой деталью берут" />
          <div className="flex min-w-0 flex-wrap gap-2">{related.map((item) => <Link className="inline-flex min-h-11 items-center rounded-ui bg-surface-2 px-3 text-body font-bold text-ink hover:text-accent" href={`${item.parentSlug ? categoryBasePath(item.parentSlug) : "/catalog/legkovye"}/${item.slug}${carQuery}`} key={item.id}>{item.name}{targetCar ? ` для ${targetCar.label}` : ""}</Link>)}</div>
        </section> : null}
        {sameDonor.length ? <section className="min-w-0" data-same-donor>
          <SectionHeader href={own?.donorId ? `/donors/${own.donorId}` : undefined} linkText="Все детали с этой машины" title="Ещё с этого донора" />
          <ProductRail products={sameDonor} />
        </section> : null}
        {sameCategory.length ? <section className="min-w-0" data-same-category>
          <SectionHeader title={`Эта же категория${targetCar ? ` для ${targetCar.label}` : ""}`} />
          <ProductRail products={sameCategory} />
        </section> : null}
        <AdSlot slot="product" />
        <ReviewsBlock productId={product.id} compact />
      </main>
      <SiteFooter />
    </>
  );
}
