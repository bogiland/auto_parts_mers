import { notFound } from "next/navigation";

import { SiteHeader } from "@/components/header/SiteHeader";
import { SiteFooter } from "@/components/layout/site-footer";
import { SitePageView } from "@/components/pages/SitePageView";
import { getSettings } from "@/lib/checkout-db";
import { getLiveHomepage } from "@/lib/live-catalog";
import { findPage } from "@/lib/pages-db";
import { publicDonors } from "@/lib/parts-db";
import { fitTitle, fitDescription, pageMetadata, siteName } from "@/lib/seo";
import { ServiceLanding } from "@/components/pages/ServiceLanding";

type Props = { params: Promise<{ page: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props) {
  const { page: slug } = await params;
  const page = (await findPage(slug));
  if (!page) return { title: "Страница не найдена", robots: { index: false, follow: false } };
  // /cars показывает только реальных доноров. Пока их нет — страница не индексируется.
  const body = page.bodyRu.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  const noIndex = (slug === "cars" && !(await publicDonors()).length) ||
    (["autoservice", "russification", "carwash"].includes(slug) && (!body || !page.serviceReady));
  return pageMetadata({ path: `/${slug}`, title: fitTitle([page.seoTitle || page.titleRu], await siteName()),
    description: fitDescription([page.seoDescription || `${page.titleRu}: ${body || "информация для покупателей магазина автозапчастей в Слободзее"}`]), noindex: noIndex });
}

export default async function SitePageRoute({ params }: Props) {
  const { page: slug } = await params;
  // Выключенная страница недоступна: findPage её не вернёт, и посетитель получит 404.
  const page = (await findPage(slug));
  if (!page) notFound();
  const homepage = await getLiveHomepage();
  return <>
    <SiteHeader hours={homepage.hours} phone={homepage.phone} />
    {["autoservice", "russification", "carwash"].includes(slug) ? <ServiceLanding page={page} phone={homepage.phone} /> : <SitePageView donors={slug === "cars" ? (await publicDonors()) : undefined} page={page} settings={(await getSettings())} />}
    <SiteFooter />
  </>;
}
