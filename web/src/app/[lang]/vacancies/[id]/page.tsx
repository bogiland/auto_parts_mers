import { T } from "@/components/ui/T";
import Link from '@/components/ui/LocaleLink';
import Image from 'next/image';
import {notFound} from 'next/navigation';
import {SiteHeader} from '@/components/header/SiteHeader';
import {SiteFooter} from '@/components/layout/site-footer';
import {ApplicationForm} from '@/components/vacancies/ApplicationForm';
import {salaryText,vacancy} from '@/lib/vacancies';
import {findPage} from '@/lib/pages-db';
import {getLiveHomepage} from '@/lib/live-catalog';
import {getSettings} from '@/lib/checkout-db';
import {fitDescription,fitTitle,pageMetadata,siteName} from '@/lib/seo';
export const dynamic='force-dynamic';
const site=(process.env.NEXT_PUBLIC_SITE_URL??'https://naa.md').replace(/\/$/,'');

export async function generateMetadata({params}:{params:Promise<{id:string}>}){const job=await vacancy(Number((await params).id));if(!job)return {};const text=(job.duties||job.description).replace(/\s+/g,' ').slice(0,160);return pageMetadata({path:`/vacancies/${job.id}`,title:fitTitle([job.title,'вакансия в Слободзее'],await siteName()),description:fitDescription([text])});}

/**
 * П16: страница вакансии по полям и разметка JobPosting для Google. Зарплату в разметку не пишем:
 * Google принимает только коды валют ISO 4217, а у рубля ПМР такого кода нет — на странице она видна.
 */
export default async function Page({params}:{params:Promise<{id:string}>}){
 const {id}=await params;const job=await vacancy(Number(id));if(!job||!await findPage('vacancies'))notFound();
 const home=await getLiveHomepage();const settings=await getSettings();
 const salary=salaryText(job);
 const sections=[['Чем занимается',job.duties||job.description],['Требования',job.requirements],['Что даём',job.benefits]].filter(([,text])=>text.trim());
 const phone=settings.phones.pmr;
 const jsonLd={'@context':'https://schema.org','@type':'JobPosting',title:job.title,
  description:sections.map(([title,text])=>`<p><strong>${title}</strong></p><p>${text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/\n/g,'<br>')}</p>`).join(''),
  datePosted:new Date(job.created_at).toISOString().slice(0,10),directApply:job.apply_ways.includes('form'),
  hiringOrganization:{'@type':'Organization',name:'NAA.md',sameAs:site},
  jobLocation:{'@type':'Place',address:{'@type':'PostalAddress',addressLocality:job.location||'Слободзея',addressCountry:'MD'}},
  ...(job.schedule?{workHours:job.schedule}:{})};
 return <><SiteHeader hours={home.hours} phone={home.phone}/><main className="container-site py-8">
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(jsonLd).replace(/</g,'\\u003c')}}/>
  <p className="text-meta text-ink-2"><Link href="/"><T text="Главная" /></Link> / <Link href="/vacancies"><T text="Вакансии" /></Link> / {job.title}</p>
  <h1 className="text-section font-bold mt-4">{job.title}</h1>
  <p className="text-body mt-4">{[job.schedule,job.location,salary].filter(Boolean).join(' · ')}</p>
  <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 mt-6"><div className="min-w-0">
   {job.image&&<div className="relative aspect-[16/9] overflow-hidden rounded-ui"><Image src={job.image} alt="" fill sizes="(min-width: 1200px) 50vw, 100vw" className="object-cover"/></div>}
   {sections.map(([title,text])=><section className="mt-4" key={title}><h2 className="text-block font-bold">{title}</h2><p className="text-body whitespace-pre-wrap mt-2">{text}</p></section>)}
   {salary&&<section className="mt-4"><h2 className="text-block font-bold">Зарплата</h2><p className="text-body mt-2">{salary}</p></section>}
   <section className="mt-4"><h2 className="text-block font-bold">Как откликнуться</h2><ul className="text-body mt-2">
    {job.apply_ways.includes('form')&&<li>• Заполните форму на этой странице</li>}
    {job.apply_ways.includes('phone')&&phone&&<li>• Позвоните: <a className="text-accent" href={`tel:${phone}`}>{phone}</a></li>}
    {job.apply_ways.includes('viber')&&phone&&<li>• Напишите в Viber: <a className="text-accent" href={settings.messengers.viber||`viber://chat?number=${encodeURIComponent(phone)}`}>{phone}</a></li>}
   </ul></section>
  </div>{job.apply_ways.includes('form')&&<ApplicationForm vacancyId={job.id}/>}</div></main><SiteFooter/></>;
}
