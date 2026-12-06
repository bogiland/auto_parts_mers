import { T } from "@/components/ui/T";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/header/SiteHeader";
import { SiteFooter } from "@/components/layout/site-footer";
import { ProductCard } from "@/components/product/ProductCard";
import Link from "@/components/ui/LocaleLink";
import { getLiveHomepage } from "@/lib/live-catalog";
import { brandLanding } from "@/lib/brand-landing";
import { catalogListing } from "@/lib/catalog-sql";
import { fitTitle, fitDescription, pageMetadata, siteName } from "@/lib/seo";
import type { SearchParamsRecord } from "@/lib/catalog-listing";
export const dynamic="force-dynamic";
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SearchParamsRecord> };
export async function generateMetadata({ params }: Props) {
  const brand=await brandLanding((await params).slug);
  if (!brand) return { robots: { index: false } };
  return pageMetadata({ path:`/brands/${brand.slug}`, title:fitTitle([`Запчасти ${brand.name}`],await siteName()), description:fitDescription([brand.text]), noindex:brand.count===0 });
}
export default async function Page({params,searchParams}:Props) {
  const brand=await brandLanding((await params).slug); if(!brand)notFound();
  const home=await getLiveHomepage(); const query=await searchParams;
  const listing=await catalogListing({...query,brand:brand.name},{},[]);
  const current=listing.filters.page;
  return <><SiteHeader hours={home.hours} phone={home.phone}/><main className="container-site section-stack"><section className="rounded-ui bg-white p-4 xl:p-8"><Link className="text-body text-ink-2" href="/brands">Все бренды</Link><h1 className="mt-4 text-section font-bold">Запчасти {brand.name}</h1><p className="mt-4 whitespace-pre-line text-body text-ink-2">{brand.text}</p><div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{listing.products.map(product=><ProductCard key={product.id} product={product}/>)}</div>{listing.total>24&&<nav className="mt-4 flex gap-4">{current>1&&<Link href={`?page=${current-1}`}><T text="Назад" /></Link>}{current*24<listing.total&&<Link href={`?page=${current+1}`}><T text="Далее" /></Link>}</nav>}</section></main><SiteFooter/></>;
}
