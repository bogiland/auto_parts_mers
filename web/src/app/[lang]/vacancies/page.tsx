import { T } from "@/components/ui/T";
import Link from '@/components/ui/LocaleLink';
import Image from 'next/image';
import {SiteHeader} from '@/components/header/SiteHeader';
import {SiteFooter} from '@/components/layout/site-footer';
import {ApplicationForm} from '@/components/vacancies/ApplicationForm';
import {vacancies} from '@/lib/vacancies';
import {findPage} from '@/lib/pages-db';
import {getLiveHomepage} from '@/lib/live-catalog';
import {notFound} from 'next/navigation';
export const dynamic='force-dynamic';
import { fitTitle, pageMetadata, siteName } from '@/lib/seo';
export async function generateMetadata() {
  return pageMetadata({ path: '/vacancies', title: fitTitle(['Вакансии'], await siteName()), description: 'Работа на авторазборке в Слободзее. Открытые вакансии, условия и форма отклика.' });
}
export default async function Page(){if(!await findPage('vacancies'))notFound();const jobs=await vacancies(),home=await getLiveHomepage();return <><SiteHeader hours={home.hours} phone={home.phone}/><main className="container-site py-8"><p className="text-meta text-ink-2"><Link href="/"><T text="Главная" /></Link> / Вакансии</p><h1 className="text-section font-bold mt-4">Работа в {await siteName()}</h1><p className="text-body mt-4">Работа на разборке в Слободзее. Резюме не обязательно: позвоните или напишите в Viber или Telegram и расскажите, что умеете. Зарплату и график обсуждаем лично.</p>{jobs.length?<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mt-6">{jobs.map(job=><article key={job.id} className="min-w-0 rounded-ui border border-line p-4">{job.image&&<div className="relative aspect-[16/9] overflow-hidden rounded-ui"><Image src={job.image} alt="" fill sizes="(min-width: 1200px) 33vw, 100vw" className="object-cover"/></div>}<h2 className="text-block font-bold mt-4">{job.title}</h2><p className="text-meta text-ink-2 mt-2">{job.schedule} · {job.location}</p><p className="text-body mt-4 line-clamp-2">{job.duties||job.description}</p><Link className="mt-4 inline-flex min-h-11 items-center text-body text-accent" href={`/vacancies/${job.id}`}>Подробнее →</Link></article>)}</div>:<div className="mt-6"><p className="text-body mb-4">Сейчас вакансий нет, оставьте контакты.</p><ApplicationForm/></div>}</main><SiteFooter/></>}
