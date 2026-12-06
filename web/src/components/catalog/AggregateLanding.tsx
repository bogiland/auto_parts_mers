import { T } from "@/components/ui/T";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/header/SiteHeader";
import { SiteFooter } from "@/components/layout/site-footer";
import { ProductCard } from "@/components/product/ProductCard";
import Link from "@/components/ui/LocaleLink";
import { getLiveHomepage, toStoreProducts } from "@/lib/live-catalog";
import { aggregateInventory, codeInventory, aggregateCodes, type AggregateKind } from "@/lib/aggregate-landing";
import { fitTitle, fitDescription, pageMetadata, siteName } from "@/lib/seo";
import { vehicleSlug } from "@/lib/vehicles-db";

export async function aggregateMetadata(kind?: AggregateKind, code?: string) {
  const inventory = kind && code ? await codeInventory(kind, code) : await aggregateInventory();
  const title = kind && code ? `${kind === "engines" ? "Двигатель" : "Коробка передач"} ${code.toUpperCase()}` : "Моторы и КПП в сборе";
  return pageMetadata({ path: kind ? `/${kind}/${code}` : "/assemblies", title: fitTitle([title], await siteName()), description: fitDescription([`${title}: ${inventory.total} позиций в наличии на авторазборке в Слободзее`, "Наличие, состояние и совместимость уточнит оператор"]), noindex: inventory.total === 0 });
}
export async function AggregateLanding({ kind, code, page = 1 }: { kind?: AggregateKind; code?: string; page?: number }) {
  if (code && !/^[a-z0-9][a-z0-9-]{1,39}$/.test(code)) notFound();
  const [home, inventory, codes] = await Promise.all([getLiveHomepage(), kind && code ? codeInventory(kind, code, page) : aggregateInventory(page), aggregateCodes()]);
  const title = kind && code ? `${kind === "engines" ? "Двигатель" : "Коробка передач"} ${code.toUpperCase()}` : "Моторы и КПП в сборе";
  const current = inventory.page;
  const products = await toStoreProducts(inventory.parts);
  const bodies = inventory.bodies;
  return <><SiteHeader hours={home.hours} phone={home.phone} /><main className="container-site section-stack"><section className="rounded-ui bg-white p-4 xl:p-8"><h1 className="text-section font-bold">{title}</h1>
    <p className="mt-4 text-body text-ink-2"><T text="В наличии" />{inventory.total} позиций. Совместимость и комплектность уточнит оператор перед подтверждением заказа. Двигатели и коробки передач возврату не подлежат.</p>
    {bodies.length > 0 && <section className="mt-8"><h2 className="text-block font-bold">Кузова доноров</h2><div className="mt-4 flex flex-wrap gap-4">{bodies.map((donor) => <Link className="text-body text-accent" href={`/catalog/legkovye/${vehicleSlug(donor.make)}/${vehicleSlug(donor.generation)}`} key={`${donor.make}-${donor.generation}`}>{donor.make} {donor.generation}</Link>)}</div><p className="mt-2 text-meta text-ink-2">Это кузова наших доноров; применяемость к вашему автомобилю нужно подтвердить.</p></section>}
    {products.length ? <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{products.map((product) => <ProductCard key={product.id} product={product} />)}</div> : <p className="mt-8 text-body">Позиций с этим кодом пока нет. Уточните наличие у оператора.</p>}
    {inventory.total > 24 && <nav className="mt-4 flex gap-4">{current > 1 && <Link href={`?page=${current-1}`}><T text="Назад" /></Link>}{current * 24 < inventory.total && <Link href={`?page=${current+1}`}><T text="Далее" /></Link>}</nav>}
    {codes.length > 0 && <nav className="mt-8 flex flex-wrap gap-4" aria-label="Коды агрегатов">{codes.map((href) => <Link className="text-body text-accent" href={href} key={href}>{href.split("/").pop()?.toUpperCase()}</Link>)}</nav>}
    <Link className="mt-8 inline-flex text-body text-accent" href="/contacts">Уточнить наличие и совместимость</Link>
  </section></main><SiteFooter /></>;
}
