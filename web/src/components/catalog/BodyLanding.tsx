import { T } from "@/components/ui/T";
import Link from "@/components/ui/LocaleLink";
import { ProductCard } from "@/components/product/ProductCard";
import { DonorRequest } from "@/components/donors/DonorRequest";
import { catalogListing } from "@/lib/catalog-sql";
import { bodyLanding } from "@/lib/body-landing";
import type { SearchParamsRecord } from "@/lib/catalog-listing";
import { JsonLd } from "@/components/seo/JsonLd";
import { breadcrumbLd } from "@/lib/seo";

export async function BodyLanding({ data, query }: { data: NonNullable<Awaited<ReturnType<typeof bodyLanding>>>; query: SearchParamsRecord }) {
  const listing = await catalogListing(query, { carDonorIds: data.donorIds, ownCategoryIds: data.categoryIds }, []);
  const page = listing.filters.page;
  return <main className="container-site section-stack"><section className="rounded-ui bg-white p-4 xl:p-8">
    <JsonLd data={breadcrumbLd([{ name: "Главная", path: "/" }, { name: data.name, path: data.path.split("/").slice(0, 5).join("/") }, { name: data.title }])} />
    <Link className="text-body text-ink-2 hover:text-accent" href="/catalog/legkovye"><T text="Каталог" /></Link>
    <h1 className="mt-4 text-section font-bold">{data.title}</h1><p className="mt-4 text-body text-ink-2">{data.text}</p>
    {!data.categoryIds && data.categories.length > 0 && <nav aria-label="Категории деталей кузова" className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">{data.categories.map((category) => <Link className="min-w-0 rounded-ui bg-surface-2 p-3 text-body hover:text-accent" href={`${data.path}/${category.slug}`} key={category.slug}>{category.name} · {category.count}</Link>)}</nav>}
    {listing.products.length ? <div className="mt-8 grid min-w-0 grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{listing.products.map((product) => <ProductCard key={product.id} product={product} />)}</div> : <p className="mt-4 text-body"><T text="Деталей в этой категории пока нет. Оставьте заявку, и оператор уточнит наличие на машине." /></p>}
    {listing.total > 24 && <nav aria-label="Страницы" className="mt-4 flex gap-4">{page > 1 && <Link href={`${data.path}?page=${page-1}`}><T text="Назад" /></Link>}{page * 24 < listing.total && <Link href={`${data.path}?page=${page+1}`}><T text="Далее" /></Link>}</nav>}
    <div className="mt-8"><DonorRequest vehicle={data.name} /></div>
  </section></main>;
}
