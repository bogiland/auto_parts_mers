import { T } from "@/components/ui/T";
import Link from '@/components/ui/LocaleLink';
import {notFound} from 'next/navigation';
import {SiteHeader} from '@/components/header/SiteHeader';
import {SiteFooter} from '@/components/layout/site-footer';
import {ReviewsBlock} from '@/components/reviews/ReviewsBlock';
import {getLiveHomepage} from '@/lib/live-catalog';
import {findPage} from '@/lib/pages-db';
export const dynamic='force-dynamic';
import { fitTitle, pageMetadata, siteName } from '@/lib/seo';
export async function generateMetadata() {
  return pageMetadata({ path: '/reviews', title: fitTitle(['Отзывы покупателей'], await siteName()), description: 'Отзывы о магазине автозапчастей в Слободзее: опыт покупателей, обслуживание и получение заказа.' });
}
export default async function Page(){if(!await findPage('reviews'))notFound();const home=await getLiveHomepage();return <><SiteHeader hours={home.hours} phone={home.phone}/><main className="container-site py-8"><p className="text-meta text-ink-2"><Link href="/"><T text="Главная" /></Link> / Отзывы</p><h1 className="mt-4 text-section font-bold"><T text="Отзывы" /></h1><div className="mt-6"><ReviewsBlock/></div></main><SiteFooter/></>}
