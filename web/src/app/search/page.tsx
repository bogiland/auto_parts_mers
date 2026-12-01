import type { Metadata } from "next";

import { CatalogResultsPage } from "@/components/catalog/CatalogResultsPage";
import { SiteHeader } from "@/components/header/SiteHeader";
import { SiteFooter } from "@/components/layout/site-footer";
import { getLiveHomepage } from "@/lib/live-catalog";
import type { SearchParamsRecord } from "@/lib/catalog-listing";
import { headers } from "next/headers";
import { clientIp } from "@/lib/http";
import { allow, windows } from "@/lib/rate-limit";

type SearchPageProps = {
  searchParams: Promise<SearchParamsRecord>;
};
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  description: "Поиск автозапчастей по названию, артикулу, категории и производителю.",
  robots: { follow: true, index: false },
  title: "Поиск запчастей — NAA.md",
};

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const [homepage, params] = await Promise.all([(await getLiveHomepage()), searchParams]);
  // П18: страница поиска — самый тяжёлый запрос витрины, поэтому у неё свой предел по адресу.
  const ip = clientIp(new Request("http://local", { headers: await headers() }));
  if (!(await allow("search:ip", ip, windows.searchPageIp))) {
    return <><SiteHeader hours={homepage.hours} phone={homepage.phone} /><main className="container-site section-stack pb-12 pt-4"><section className="rounded-ui bg-white p-4"><h1 className="text-section font-bold text-ink">Слишком много запросов</h1><p className="mt-2 text-body text-ink-2">Повторите поиск через минуту.</p></section></main><SiteFooter /></>;
  }

  return <><SiteHeader hours={homepage.hours} phone={homepage.phone} /><CatalogResultsPage homepage={homepage} isSearch searchParams={params} /><SiteFooter /></>;
}
