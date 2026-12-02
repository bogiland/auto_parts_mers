import Image from "next/image";
import Link from "@/components/ui/LocaleLink";
import { SiteHeader } from "@/components/header/SiteHeader";
import { SiteFooter } from "@/components/layout/site-footer";
import { getLiveHomepage } from "@/lib/live-catalog";
import { stockedBrands } from "@/lib/brand-landing";
import { fitTitle, pageMetadata, siteName } from "@/lib/seo";
export const dynamic="force-dynamic";
export async function generateMetadata() { return pageMetadata({ path: "/brands", title: fitTitle(["Бренды автозапчастей"], await siteName()), description: "Бренды деталей и расходников в наличии на складе в Слободзее. Каталог производителей, цены и подбор для вашего автомобиля." }); }
export default async function Page() {
  const [home, brands] = await Promise.all([getLiveHomepage(), stockedBrands()]);
  return <><SiteHeader hours={home.hours} phone={home.phone}/><main className="container-site section-stack"><section className="rounded-ui bg-white p-4 xl:p-8"><h1 className="text-section font-bold">Бренды автозапчастей</h1><div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">{brands.filter((brand) => brand.count>0).map((brand) => <Link className="min-w-0 rounded-ui border border-line p-4 text-body" href={`/brands/${brand.slug}`} key={brand.id}>{brand.logo && <div className="relative aspect-[2/1]"><Image alt={brand.name} className="object-contain" fill sizes="(min-width: 1200px) 20vw, 50vw" src={brand.logo}/></div>}<span className="mt-2 block font-bold">{brand.name}</span><span className="text-meta text-ink-2">{brand.count} в наличии</span></Link>)}</div></section></main><SiteFooter/></>;
}
