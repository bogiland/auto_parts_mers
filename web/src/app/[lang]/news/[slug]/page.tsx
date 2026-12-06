import { T } from "@/components/ui/T";
import Image from 'next/image';
import {AdSlot} from '@/components/ads/AdSlot';
import Link from '@/components/ui/LocaleLink';
import {notFound} from 'next/navigation';
import {SiteHeader} from '@/components/header/SiteHeader';
import {SiteFooter} from '@/components/layout/site-footer';
import {getLiveHomepage,toStoreProducts} from '@/lib/live-catalog';
import {conditionLabel,donorById,partById,type Donor} from '@/lib/parts-db';
import {ProductRail} from '@/components/product/ProductRail';
import {pageBlocks} from '@/lib/pages-db';
import {article,articles,isDonorNote,movedArticle} from '@/lib/news';
import {noteLinks,noteParts,type NotePart} from '@/lib/donor-notes';
import {formatRub} from '@/lib/money';
import {productPath} from '@/domain/catalog';
import {permanentRedirect} from '@/lib/locale-redirect';
export const dynamic='force-dynamic';
import { absolute, siteName, breadcrumbLd, siteUrl } from '@/lib/seo';
import { articleMetadata, articleLd } from '@/lib/seo-article';
import { JsonLd } from '@/components/seo/JsonLd';

/** П22: донор заметки — только видимый на сайте. Скрытая машина не показывается и в статье. */
async function noteDonor(donorId: string | null): Promise<Donor | null> {
  if (!donorId) return null;
  const donor = await donorById(donorId);
  return donor?.visible ? donor : null;
}
const carName = (donor: Donor) => [donor.make, donor.model, donor.generation, donor.year ? String(donor.year) : ''].filter(Boolean).join(' ');
const photoUrl = (src: string) => (src.startsWith('http') ? src : `${siteUrl()}${src}`);

export async function generateMetadata({params}:{params:Promise<{slug:string}>}) {
  const a=await article((await params).slug);
  if (!a) return {robots:{index:false}};
  const donor = isDonorNote(a) ? await noteDonor(a.donor_id) : null;
  const cover = a.image || donor?.photos[0]?.src || '';
  return articleMetadata({...a,image:cover},await siteName());
}

export default async function Page({params}:{params:Promise<{slug:string}>}){
  const {slug}=await params;
  const a=await article(slug);
  if(!a){
    // Адрес статьи сменили (П22): старый ведёт на новый постоянным 301.
    const moved=await movedArticle(slug);
    if(moved)permanentRedirect(`/news/${moved.slug}`);
    notFound();
  }
  const title=a.title_ru,body=a.body_ru;
  const home=await getLiveHomepage(),related=(await articles()).filter(x=>x.id!==a.id&&x.topic===a.topic).slice(0,3);
  const parts=(await Promise.all(a.product_ids.map(id=>partById(id)))).filter(p=>p&&!p.hidden&&p.stock>0),products=await toStoreProducts(parts.filter(p=>p!==null));
  const url=absolute(`/news/${a.slug}`);
  const note=isDonorNote(a);
  const donor=await noteDonor(a.donor_id);
  const [table,links]=note&&donor?await Promise.all([noteParts(donor.id),noteLinks(donor)]):[[] as NotePart[],[] as {href:string;label:string}[]];
  const gallery=note&&donor?donor.photos.filter(photo=>photo.alt):[];
  const name=await siteName();
  const ld=articleLd({...a,image:a.image||gallery[0]?.src||''},name);
  if(gallery.length) Object.assign(ld,{image:gallery.map(photo=>photoUrl(photo.src))});
  return <><SiteHeader hours={home.hours} phone={home.phone}/><main className="container-site section-stack">
    <JsonLd data={ld}/><JsonLd data={breadcrumbLd([{name:'Главная',path:'/'},{name:'Новости',path:'/news'},{name:title}])}/>
    <section><p className="text-meta text-ink-2"><Link href="/"><T text="Главная" /></Link> / <Link href="/news"><T text="Новости" /></Link> / {title}</p><h1 className="text-section font-bold mt-4">{title}</h1><p className="text-meta text-ink-2 mt-2">{new Date(a.published_at).toLocaleDateString('ru-RU')} · {a.topic}</p></section>
    <section className="min-w-0">
      {a.image&&<div className="relative aspect-[16/9] overflow-hidden rounded-ui"><Image alt={title} src={a.image} fill sizes="100vw" className="object-cover"/></div>}
      <div className="max-w-2xl mt-6">{pageBlocks(body).map((b,i)=>b.kind==='heading'?<h2 className="text-block font-bold mt-6" key={i}>{b.text}</h2>:b.kind==='list'?<ul className="mt-4" key={i}>{b.items.map(x=><li className="text-body" key={x}>• {x}</li>)}</ul>:/^!\[[^\]]*\]\((?:\/uploads\/|\/images\/)[A-Za-z0-9_./-]+\)$/.test(b.text)?<div className="relative aspect-[16/9] mt-4" key={i}><Image src={b.text.slice(b.text.indexOf('](')+2,-1)} alt={b.text.slice(2,b.text.indexOf(']('))} fill sizes="(min-width:768px) 50vw, 100vw" className="object-contain"/></div>:<p className="text-body mt-4" key={i}>{b.text}</p>)}</div>
      {a.inline_image&&<figure className="mt-6"><div className="relative aspect-[16/9]"><Image src={a.inline_image} alt={a.inline_caption||""} fill sizes="100vw" className="object-contain"/></div>{a.inline_caption&&<figcaption className="text-meta text-ink-2 mt-2">{a.inline_caption}</figcaption>}</figure>}
      {note&&donor?<DonorNote donor={donor} gallery={gallery} links={links} table={table}/>:donor&&<p className="text-body mt-6">Машина из статьи: <Link className="text-accent" href={`/donors/${donor.id}`}>{carName(donor)}</Link></p>}
      <div className="flex flex-wrap gap-4 mt-6"><a href={`https://t.me/share/url?url=${encodeURIComponent(url)}`}>Telegram</a><a href={`https://wa.me/?text=${encodeURIComponent(`${a.title_ru} ${url}`)}`}>WhatsApp</a><a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}>Facebook</a></div>
    </section>
    <AdSlot slot="article"/>
    {products.length>0&&<section><h2 className="text-section font-bold mb-4">Похожие детали в наличии</h2><ProductRail products={products}/></section>}
    {related.length>0&&<section><h2 className="text-section font-bold mb-4">Читайте также</h2>{related.map(x=><p className="text-body mt-2" key={x.id}><Link href={`/news/${x.slug}`} className="text-accent">{x.title_ru}</Link></p>)}</section>}
  </main><SiteFooter/></>;
}

/** П22: машина, её фото, таблица снятых деталей (проданные отмечены сами) и ссылки на кузов. */
function DonorNote({donor,gallery,table,links}:{donor:Donor;gallery:Donor['photos'];table:NotePart[];links:{href:string;label:string}[]}){
  const car=carName(donor);
  const facts=[['Марка',donor.make],['Модель',donor.model],['Кузов',donor.generation],['Год',donor.year?String(donor.year):''],['Двигатель',donor.engine],['Пробег',donor.mileage!==null?`${donor.mileage.toLocaleString('ru-RU')} км`:''],['Причина разборки',donor.dismantleReason]].filter(([,value])=>value);
  return <div className="mt-8 flex min-w-0 flex-col gap-8" data-donor-note={donor.id}>
    <div className="max-w-2xl"><h2 className="text-block font-bold">Машина</h2><dl className="mt-4 grid grid-cols-2 gap-2 text-body">{facts.map(([label,value])=><div className="contents" key={label}><dt className="text-ink-2">{label}</dt><dd className="text-ink">{value}</dd></div>)}</dl></div>
    {gallery.length>0&&<div className="grid grid-cols-2 gap-4 md:grid-cols-3">{gallery.map(photo=><div className="relative aspect-[4/3] overflow-hidden rounded-ui bg-surface-2" key={photo.src}><Image alt={`${car}: ${photo.alt}`} className="object-cover" fill sizes="(min-width:768px) 33vw, 50vw" src={photo.preview||photo.src}/></div>)}</div>}
    <div className="min-w-0"><h2 className="text-block font-bold">Детали с этой машины</h2>
      {table.length?<div className="scroller-x mt-4"><table className="w-full text-left text-body" data-note-parts><thead><tr className="text-meta text-ink-2"><th className="py-2 pr-4 font-normal">Деталь</th><th className="py-2 pr-4 font-normal">Номер</th><th className="py-2 pr-4 font-normal"><T text="Состояние" /></th><th className="py-2 pr-4 font-normal"><T text="Цена" /></th><th className="py-2 font-normal">Наличие</th></tr></thead>
        <tbody>{table.map(part=><tr className="border-t border-line" data-note-part={part.id} data-sale={part.sale} key={part.id}>
          <td className="py-2 pr-4"><Link className="text-accent hover:text-accent-hover" href={productPath(part)}>{part.name}</Link></td>
          <td className="py-2 pr-4 text-ink-2">{part.oem}</td>
          <td className="py-2 pr-4 text-ink-2">{conditionLabel(part.condition)}</td>
          <td className="py-2 pr-4">{part.priceMode==='fixed'&&part.price?formatRub(part.price):'по запросу'}</td>
          <td className={`py-2 ${part.sale==='available'?'text-success':'text-ink-2'}`}>{part.sale==='available'?'В наличии':'Продано'}</td>
        </tr>)}</tbody></table></div>:<p className="mt-4 text-body text-ink-2">Детали с этой машины ещё не выложены. Спросите оператора, что уже снято.</p>}
    </div>
    <nav aria-label="Ещё по этой машине" className="flex flex-wrap gap-x-2 gap-y-1 text-body">{links.map((link,index)=><span key={link.href}>{index>0&&<span aria-hidden="true" className="mr-2 text-ink-3">·</span>}<Link className="text-accent hover:text-accent-hover" href={link.href}>{link.label}</Link></span>)}</nav>
  </div>;
}
