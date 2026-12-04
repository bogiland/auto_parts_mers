import Image from "next/image";
import Link from "@/components/ui/LocaleLink";
import { notFound } from "next/navigation";

import { DonorRequest } from "@/components/donors/DonorRequest";
import { SiteHeader } from "@/components/header/SiteHeader";
import { SiteFooter } from "@/components/layout/site-footer";
import { ProductCard } from "@/components/product/ProductCard";
import { getLiveHomepage, toStoreProducts } from "@/lib/live-catalog";
import { donorTitle, publicDonor } from "@/lib/parts-db";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbLd, fitDescription, stockTitle, pageMetadata, siteName } from "@/lib/seo";
import { formatRub } from "@/lib/money";
import { showroomVehicles, vehicleSlug } from "@/lib/vehicles-db";

type Props = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** П19. Донор: «Разборка Mercedes-Benz E-класс W212 2013 2.2 CDI | сайт», в описании — цифры склада. */
export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const [donor, site] = await Promise.all([publicDonor(id), siteName()]);
  if (!donor) return { title: "Машина не найдена", robots: { index: false, follow: false } };
  const title = donorTitle(donor);
  const available = donor.parts.filter((part) => part.stock > 0);
  const prices = available.map((part) => part.priceMdl).filter((value): value is number => typeof value === "number" && value > 0);
  return pageMetadata({
    path: `/donors/${donor.id}`,
    title: stockTitle(["Разборка", title, donor.engine], donor.id, site),
    description: fitDescription([
      `Донор ${donor.id}: ${title}`,
      available.length ? `На складе ${available.length} ${available.length === 1 ? "деталь" : available.length < 5 ? "детали" : "деталей"} с ${title}${prices.length ? `, от ${formatRub(Math.min(...prices))}` : ""}` : `Детали с ${title}: что осталось на машине, уточнит оператор`,
      donor.engine ? `Двигатель ${donor.engine}` : "",
      donor.mileage ? `Пробег ${donor.mileage.toLocaleString("ru-RU")} км` : "",
      "Самовывоз в Слободзее, доставка по ПМР и Молдове",
    ]),
    image: donor.photos[0]?.src,
  });
}

export default async function DonorPage({ params }: Props) {
  const { id } = await params;
  const donor = (await publicDonor(id));
  if (!donor) notFound();
  const homepage = await getLiveHomepage();
  const title = donorTitle(donor);
  const available = donor.parts.filter((part) => part.stock > 0);
  const sold = donor.parts.filter((part) => part.stock === 0);
  const makes = await showroomVehicles();
  const make = makes.find((item) => item.slug === vehicleSlug(donor.make));
  const model = make?.models.find((item) => item.slug === vehicleSlug(donor.model));
  const crumbs = [{ name: "Главная", path: "/" }, ...(make ? [{ name: make.name, path: `/catalog/legkovye/${make.slug}` }] : []), ...(make && model ? [{ name: [model.name, donor.generation && donor.generation !== model.name ? donor.generation : ""].filter(Boolean).join(" "), path: `/catalog/legkovye/${make.slug}/${model.slug}` }] : []), { name: `Донор ${donor.year ?? ""}`.trim() }];
  const facts: [string, string][] = [
    ["Марка", donor.make],
    ["Модель", [donor.model, donor.generation].filter(Boolean).join(" ")],
    ["Год", donor.year ? String(donor.year) : "не указан"],
    ["Двигатель", donor.engine || "не указан"],
    ["Пробег", donor.mileage === null ? "не указан" : `${donor.mileage.toLocaleString("ru-RU")} км`],
  ];

  return <>
    <SiteHeader hours={homepage.hours} phone={homepage.phone} />
    <main className="container-site section-stack">
      <section className="min-w-0">
        <nav aria-label="Хлебные крошки" className="text-meta text-ink-2">{crumbs.map((crumb, index) => <span key={`${crumb.name}-${index}`}>{index ? " / " : ""}{crumb.path ? <Link className="hover:text-accent" href={crumb.path}>{crumb.name}</Link> : crumb.name}</span>)}</nav>
        <JsonLd data={breadcrumbLd(crumbs)} />
        <h1 className="mt-2 text-section font-bold text-ink">Запчасти с {title}</h1>
      </section>

      <section className="grid grid-cols-1 gap-6 rounded-ui bg-white p-4 shadow-card desktop:grid-cols-2 desktop:p-6">
        <div className="min-w-0">
          {donor.photos.length
            ? <div className="grid grid-cols-2 gap-2">{donor.photos.slice(0, 4).map((photo) => <div className="relative aspect-[4/3] overflow-hidden rounded-ui bg-surface-2" key={photo.src}><Image alt={title} className="object-cover" fill sizes="(min-width: 1200px) 25vw, 50vw" src={photo.src} /></div>)}</div>
            : <div className="grid aspect-[4/3] place-items-center rounded-ui bg-surface-2 text-body text-ink-2">Фото этой машины ещё не загружены</div>}
        </div>
        <div className="min-w-0">
          <h2 className="text-block font-bold text-ink">Машина</h2>
          <dl className="mt-3 flex flex-col gap-2 text-body">
            {facts.filter(([, value]) => value).map(([label, value]) => <div className="flex gap-2" key={label}><dt className="text-ink-2">{label}:</dt><dd className="min-w-0 font-medium text-ink">{value}</dd></div>)}
            <div className="flex gap-2"><dt className="text-ink-2">Деталей на складе:</dt><dd className="font-medium text-ink">{available.length}</dd></div>
          </dl>
          {donor.note && <p className="mt-4 text-body text-ink-2">{donor.note}</p>}
          <p className="mt-4 text-meta text-ink-2">Состояние каждой детали указано в её карточке. Если нужной детали нет в списке, спросите оператора, он видит машину на площадке.</p>
        </div>
      </section>

      <section className="min-w-0">
        <h2 className="text-section font-bold text-ink">Детали с этой машины</h2>
        {available.length
          ? <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-3 desktop:grid-cols-4">{(await toStoreProducts(available)).map((product) => <ProductCard key={product.id} product={product} />)}</div>
          : <p className="mt-2 text-body text-ink-2">Сейчас с этой машины ничего не выложено. Напишите, что нужно, и мы посмотрим на месте.</p>}
        {sold.length > 0 && <p className="mt-4 text-meta text-ink-2">Ещё {sold.length} дет. с этой машины уже проданы, их страницы остаются открытыми.</p>}
      </section>

      <DonorRequest vehicle={title} />
    </main>
    <SiteFooter />
  </>;
}
