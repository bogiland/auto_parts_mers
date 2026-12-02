import { notFound } from "next/navigation";
import Link from "@/components/ui/LocaleLink";
import { SiteHeader } from "@/components/header/SiteHeader";
import { SiteFooter } from "@/components/layout/site-footer";
import { ContactLine } from "@/components/forms/RequestParts";
import { geoPages } from "@/lib/geo-pages";
import { getLiveHomepage } from "@/lib/live-catalog";
import { fitTitle, fitDescription, pageMetadata, siteName } from "@/lib/seo";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ city: string }> };
function find(city: string) { return geoPages[city as keyof typeof geoPages]; }
export async function generateMetadata({ params }: Props) {
  const { city } = await params; const page = find(city);
  if (!page) return { robots: { index: false } };
  return pageMetadata({ path: `/locations/${city}`, title: fitTitle([page.title], await siteName()), description: fitDescription([page.text]) });
}
export default async function Page({ params }: Props) {
  const page = find((await params).city); if (!page) notFound();
  const home = await getLiveHomepage();
  return <><SiteHeader hours={home.hours} phone={home.phone} /><main className="container-site section-stack"><section className="rounded-ui bg-white p-4 xl:p-8"><h1 className="text-section font-bold">{page.title}</h1><p className="mt-4 text-body text-ink-2">{page.text}</p>
    <h2 className="mt-8 text-block font-bold">Как получить запчасти</h2><p className="mt-4 text-body text-ink-2">Самовывоз — со склада в Слободзее. Доставка до 20 км — по договорённости, дальше — маршруткой или службой доставки за отдельную плату. Способ, сроки и стоимость оператор подтвердит перед заказом.</p>
    <h2 className="mt-8 text-block font-bold">Заказ и оплата</h2><p className="mt-4 text-body text-ink-2">Выберите деталь в каталоге. Оплата при получении либо переводом после подтверждения оператором. Оператор отвечает с 08:00 до 20:00.</p>
    <Link className="mt-4 inline-flex h-control items-center rounded-ui bg-accent px-4 text-btn font-bold text-white" href="/catalog/legkovye">Подобрать запчасть</Link><div className="mt-8"><ContactLine /></div>
  </section></main><SiteFooter /></>;
}
