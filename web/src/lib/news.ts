import {notDemo} from '@/lib/demo';
import 'server-only';
import {many,one,run} from '@/lib/db';
import {audit,type Staff} from '@/lib/staff-db';
import {saveImage,slugify} from '@/lib/reference-db';
import {donorById} from '@/lib/parts-db';
import {notePublishProblems} from '@/lib/donor-notes';
// П31: «Статья» — тема по умолчанию. Три подписанных фото донора требуются только для темы «Разбор машины».
export const topics=['Разбор машины','Как выбрать деталь','Ремонт и советы','Новости магазина','Статья'] as const;
export const defaultTopic='Статья';
export type Article={id:number;slug:string;title_ru:string;title_ro:string;body_ru:string;body_ro:string;image:string;inline_image:string;inline_caption:string;topic:string;published:boolean;published_at:string;updated_at?:string;product_ids:string[];donor_id:string|null};
/** П22: заметка о доноре — статья темы «Разбор машины» с привязанной машиной. Её может вести и оператор. */
export const isDonorNote=(a:Pick<Article,'topic'|'donor_id'>)=>a.topic==='Разбор машины'&&Boolean(a.donor_id);
/** Старый адрес статьи после смены (П22): /news/старый → 301 на новый. */
export async function movedArticle(slug:string){return one<{slug:string}>(`SELECT a.slug FROM news_slug_history h JOIN news_articles a ON a.id=h.article_id WHERE h.slug=$1 AND a.published AND a.published_at<=now() AND ${notDemo('a')}`,[slug]);}
export async function articles(includeDrafts=false){return many<Article>(`SELECT * FROM news_articles ${includeDrafts?'':`WHERE published AND published_at<=now() AND ${notDemo()}`} ORDER BY published_at DESC,id DESC`);}
export async function article(slug:string){return one<Article>(`SELECT * FROM news_articles WHERE slug=$1 AND published AND published_at<=now() AND ${notDemo()}`,[slug]);}
const val=(v:unknown,n:number)=>typeof v==='string'?v.trim().slice(0,n):'';

/**
 * П16: адрес статьи — транслитом из заголовка, если его не задали; занятый адрес получает «-2», «-3».
 * Дата приходит из формы как момент времени (ISO): форма показывает местное время, а не UTC.
 * Детали и донор выбираются поиском: в базу идут их id, которые проверяются здесь.
 */
export async function saveArticle(actor:Staff,input:Record<string,unknown>){
 const title=val(input.title_ru,160),body=val(input.body_ru,40000),topic=val(input.topic,80),date=new Date(String(input.published_at??''));
 const id=Number(input.id)||0;
 const before=id?await one<Article>('SELECT * FROM news_articles WHERE id=$1',[id]):null;
 if(id&&!before)throw new Error('Статья не найдена.');
 // Оператор ведёт только заметки о донорах (П22): и ту, что правит, и ту, что получится после правки.
 if(actor.role!=='owner'&&!(isDonorNote({topic,donor_id:val(input.donor_id,80)||null})&&(!before||isDonorNote(before))))throw new Error('Оператор может вести только заметки о машинах-донорах.');
 let slug=slugify(val(input.slug,80)||title)||'statya';
 if(title.length<2||body.length<10||!topics.includes(topic as typeof topics[number])||!Number.isFinite(date.getTime()))throw new Error('Проверьте заголовок, текст (от 10 знаков), тему и дату.');
 for(let n=2;await one('SELECT id FROM news_articles WHERE slug=$1 AND id<>$2 UNION ALL SELECT article_id FROM news_slug_history WHERE slug=$1 AND article_id<>$2',[slug,id]);n++)slug=`${slug.replace(/-\d+$/,'')}-${n}`;
 const wanted=Array.isArray(input.product_ids)?input.product_ids.filter((x):x is string=>typeof x==='string'&&x.length>0).slice(0,30):[];
 const ids=wanted.length?(await many<{id:string}>('SELECT id FROM catalog_products WHERE id=ANY($1::text[])',[wanted])).map(r=>r.id):[];
 if(ids.length!==wanted.length)throw new Error('Одна из выбранных деталей не найдена.');
 const donor=val(input.donor_id,80)||null;if(donor&&!await one('SELECT id FROM donors WHERE id=$1',[donor]))throw new Error('Донор не найден.');
 if(input.published===true&&donor&&isDonorNote({topic,donor_id:donor})){const car=await donorById(donor);const problems=car?notePublishProblems(car,body):['Донор не найден.'];if(problems.length)throw new Error(problems[0]);}
 const image=await saveImage(val(input.image,5000000)),inlineImage=await saveImage(val(input.inline_image,5000000));
 const args=[slug,title,val(input.title_ro,160),body,val(input.body_ro,40000),image,topic,input.published===true,date.toISOString(),ordered(wanted,ids),inlineImage,val(input.inline_caption,200),donor];
 let saved=id;
 if(id){if(!await run('UPDATE news_articles SET slug=$1,title_ru=$2,title_ro=$3,body_ru=$4,body_ro=$5,image=$6,topic=$7,published=$8,published_at=$9,product_ids=$10,inline_image=$11,inline_caption=$12,donor_id=$13 WHERE id=$14',[...args,id]))throw new Error('Статья не найдена.');
  // Адрес сменился: прежний ведёт на новый. Если вернули старый адрес — запись истории о нём больше не нужна.
  if(before&&before.slug!==slug){await run('INSERT INTO news_slug_history(slug,article_id) VALUES($1,$2) ON CONFLICT (slug) DO UPDATE SET article_id=EXCLUDED.article_id',[before.slug,id]);await run('DELETE FROM news_slug_history WHERE slug=$1',[slug]);}}
 else saved=(await one<{id:number}>('INSERT INTO news_articles(slug,title_ru,title_ro,body_ru,body_ro,image,topic,published,published_at,product_ids,inline_image,inline_caption,donor_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id',args))!.id;
 await audit(actor,input.published===true?'Статья опубликована':'Статья сохранена черновиком',`№ ${saved}: ${title} · /news/${slug}`);
 return {id:saved,slug};
}
const ordered=(wanted:string[],found:string[])=>wanted.filter(id=>found.includes(id));
