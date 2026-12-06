import { T } from "@/components/ui/T";
import { BuyoutForm } from "@/components/forms/BuyoutForm";
import { SiteHeader } from "@/components/header/SiteHeader";
import { SiteFooter } from "@/components/layout/site-footer";
import Link from "@/components/ui/LocaleLink";
import { getLiveHomepage } from "@/lib/live-catalog";
import { fitTitle, pageMetadata, siteName } from "@/lib/seo";
export const dynamic = "force-dynamic";
export async function generateMetadata() {
  return pageMetadata({ path: "/buyout", title: fitTitle(["Выкуп авто на разборку в ПМР и Молдове"], await siteName()), description: "Выкупаем автомобили на разборку по ПМР и Молдове. Оценка по фото и телефону: отправьте данные автомобиля и до пяти фотографий." });
}
export default async function Page() {
  const home = await getLiveHomepage();
  return <><SiteHeader hours={home.hours} phone={home.phone} /><main className="container-site section-stack"><section className="rounded-ui bg-white p-4 xl:p-8"><Link className="text-body text-ink-2 hover:text-accent" href="/"><T text="Главная" /></Link><h1 className="mt-4 text-section font-bold">Выкупаем авто на разборку</h1><p className="mt-4 text-body text-ink-2">Выкупаем автомобили по ПМР и Молдове. Оценка по фото и телефону. Оператор уточнит состояние автомобиля и обсудит условия.</p><div className="mt-8"><BuyoutForm /></div></section></main><SiteFooter /></>;
}
