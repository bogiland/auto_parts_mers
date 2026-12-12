import type { Metadata } from "next";
import { permanentRedirect } from "@/lib/locale-redirect";

import { DirectionHome } from "@/components/catalog/direction-home";
import { SiteHeader } from "@/components/header/SiteHeader";
import { SiteFooter } from "@/components/layout/site-footer";
import { getDirectionHome } from "@/data/directions.seed";
import { getHomepage } from "@/lib/catalog-gateway";
import { getLiveHomepage } from "@/lib/live-catalog";
import { storefrontBrands, publicCategories } from "@/lib/reference-db";
import { showroomVehicles } from "@/lib/vehicles-db";
import { listAttrTemplates } from "@/lib/attributes-db";
import { categorySlugFromPath, type SearchParamsRecord } from "@/lib/catalog-listing";
import { fitTitle, fitDescription, pageMetadata, siteName } from "@/lib/seo";

type CatalogDirectionPageProps = {
  params: Promise<{ direction: string }>;
  searchParams: Promise<SearchParamsRecord>;
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: CatalogDirectionPageProps): Promise<Metadata> {
  const { direction } = await params;
  const homepage = await getHomepage();
  const category = homepage.categories.find((item) => item.slug === categorySlugFromPath(direction));
  const directionHome = getDirectionHome(direction);
  const name = directionHome?.name ?? category?.name ?? "Каталог запчастей";
  return pageMetadata({ path: `/catalog/${direction}`, title: fitTitle([name, "купить автозапчасти"], await siteName()), description: fitDescription([`${name}: цены и наличие на складе в Слободзее`, "Б/у детали и новые расходники. Подбор и доставка по ПМР и Молдове"]) });
}

export default async function CatalogDirectionPage({ params, searchParams }: CatalogDirectionPageProps) {
  const [{ direction: segment }, homepage, query] = await Promise.all([params, (await getLiveHomepage()), searchParams]);
  const direction = getDirectionHome(segment);
  if (direction) {
    // Раздел справочника с тем же адресом, что и направление: его подкатегории и показываем.
    const roots = await publicCategories();
    const own = roots.find((category) => category.slug === direction.slug);
    // П21: у автохимии в разделах ещё и масла — это отдельный корневой раздел справочника («Масла»).
    const extra = direction.slug === "avtohimiya" ? roots.filter((category) => category.slug !== direction.slug && /^масл/i.test(category.name)) : [];
    const ownCategories = [...extra, ...(own?.children ?? [])].map((child) => ({
      id: child.id, slug: child.slug, name: child.name, productCount: 0,
      image: { alt: child.name, url: child.image }, isVisible: true,
    }));
    // Машины и бренды деталей — из общего справочника, одного для меню, каталога и подбора.
    const [makes, partBrands, templates] = await Promise.all([showroomVehicles(), storefrontBrands(), listAttrTemplates()]);
    // Автохимия подбирается по вязкости и допуску — варианты из шаблона характеристик масел.
    const chemistry = { viscosities: templates.find((t) => t.key === "viscosity")?.options ?? [], approvals: templates.find((t) => t.key === "mb_approval")?.options ?? [] };
    return <><SiteHeader hours={homepage.hours} phone={homepage.phone} /><DirectionHome chemistry={chemistry} direction={direction} homepage={homepage} makes={makes} ownCategories={ownCategories} partBrands={partBrands.map(({ id, name }) => ({ id, name }))} /><SiteFooter /></>;
  }

  // Адрес старого вида /catalog/<раздел>: раздел живёт внутри легковых. Перенаправляем
  // туда с теми же фильтрами, а не отдаём 404 — по таким ссылкам приходят из закладок и поиска.
  const rest = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) for (const entry of Array.isArray(value) ? value : value === undefined ? [] : [value]) rest.append(key, entry);
  permanentRedirect(`/catalog/legkovye/${encodeURIComponent(segment)}${rest.size ? `?${rest}` : ""}`);
}
