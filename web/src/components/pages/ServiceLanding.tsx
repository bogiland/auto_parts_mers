import Image from "next/image";
import { DonorRequest } from "@/components/donors/DonorRequest";
import { ContactLine } from "@/components/forms/RequestParts";
import type { SitePage } from "@/lib/pages-db";
export function ServiceLanding({ page, phone }: { page: SitePage; phone: string }) {
  return <main className="container-site section-stack"><section className="rounded-ui bg-white p-4 xl:p-8">
    <h1 className="text-section font-bold">{page.titleRu}</h1>
    <div className="mt-8 grid grid-cols-1 gap-8 xl:grid-cols-2"><div className="min-w-0">
      <h2 className="text-block font-bold">Что делаем</h2><p className="mt-4 whitespace-pre-line text-body text-ink-2">{page.serviceReady ? page.bodyRu : "Подробное описание услуги готовится. Уточните работы и стоимость у оператора."}</p>
      <h2 className="mt-8 text-block font-bold">Для каких машин</h2><p className="mt-4 text-body text-ink-2">Укажите марку и модель автомобиля при записи. Оператор подтвердит возможность выполнения работ.</p>
      <h2 className="mt-8 text-block font-bold">Как записаться</h2><p className="mt-4 text-body text-ink-2">Позвоните, напишите в Viber или оставьте заявку. Оператор отвечает с 08:00 до 20:00.</p>
      <a className="mt-4 inline-flex h-control items-center rounded-ui bg-accent px-4 text-btn font-bold text-white" href={`tel:${phone.replace(/[^+\d]/g, "")}`}>Позвонить</a><div className="mt-4"><ContactLine /></div>
    </div><div className="min-w-0"><div className="relative aspect-[4/3] overflow-hidden rounded-ui bg-surface-2">{page.serviceReady && page.image ? <Image alt={page.titleRu} className="object-cover" fill sizes="(min-width: 1200px) 50vw, 100vw" src={page.image} /> : <p className="p-4 text-body text-ink-2">Фотографии услуги скоро появятся.</p>}</div><p className="mt-4 text-body text-ink-2">Стоимость и время выполнения уточнит оператор.</p></div></div>
    <div className="mt-8"><DonorRequest service={page.slug} vehicle={page.titleRu} /></div>
  </section></main>;
}
