import { T } from "@/components/ui/T";
import Image from 'next/image';
import Link from '@/components/ui/LocaleLink';
import {SiteHeader} from '@/components/header/SiteHeader';
import {SiteFooter} from '@/components/layout/site-footer';
import {getLiveHomepage} from '@/lib/live-catalog';
import {articles,topics} from '@/lib/news';
export const dynamic='force-dynamic';
import { fitTitle, pageMetadata, siteName } from '@/lib/seo';
export async function generateMetadata() {
  return pageMetadata({ path: '/news', title: fitTitle(['Новости и статьи'], await siteName()), description: 'Новости авторазборки в Слободзее, статьи о запчастях и выборе деталей для автомобиля.' });
}
export default async function Page({searchParams}:{searchParams:Promise<{topic?:string;page?:string}>}){const q=await searchParams,all=await articles(),filtered=topics.includes(q.topic as typeof topics[number])?all.filter(a=>a.topic===q.topic):all,pages=Math.max(1,Math.ceil(filtered.length/9)),page=Math.max(1,Math.min(pages,Number(q.page)||1)),home=await getLiveHomepage();return <><SiteHeader hours={home.hours} phone={home.phone}/><main className="container-site py-8"><p className="text-meta text-ink-2"><Link href="/"><T text="Главная" /></Link> / Новости</p><h1 className="text-section font-bold mt-4">Новости и статьи</h1><nav className="flex flex-wrap gap-2 mt-4"><Link href="/news" className="rounded-ui bg-surface-2 p-2 text-body"><T text="Все" /></Link>{topics.map(t=><Link key={t} href={`/news?topic=${encodeURIComponent(t)}`} className="rounded-ui bg-surface-2 p-2 text-body">{t}</Link>)}</nav>{filtered.length?<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mt-6">{filtered.slice((page-1)*9,page*9).map(a=><article className="min-w-0 rounded-ui border border-line p-4" key={a.id}>{a.image&&<div className="relative aspect-[16/9] overflow-hidden rounded-ui"><Image src={a.image} alt="" fill sizes="(min-width:1200px) 33vw, (min-width:768px) 50vw, 100vw" className="object-cover"/></div>}<p className="text-meta text-ink-2 mt-4">{new Date(a.published_at).toLocaleDateString('ru-RU')} · {a.topic}</p><h2 className="text-block font-bold mt-2"><Link href={`/news/${a.slug}`}>{a.title_ru}</Link></h2><p className="text-body line-clamp-2 mt-2">{a.body_ru}</p></article>)}</div>:<p className="text-body mt-6">Статей пока нет.</p>}{pages>1&&<nav className="flex gap-2 mt-6">{Array.from({length:pages},(_,i)=><Link className="rounded-ui bg-surface-2 p-2" key={i} href={`/news?page=${i+1}${q.topic?`&topic=${encodeURIComponent(q.topic)}`:''}`}>{i+1}</Link>)}</nav>}</main><SiteFooter/></>}
