import "server-only";
import { many, one, run, transaction } from "@/lib/db";
import { audit, toInternational, type Staff } from "@/lib/staff-db";
import { clientDiscount, discountedPrice } from "@/lib/client-pricing";
import { createCallOrder } from "@/lib/orders-db";
import { manualSources, noReplyMinutes, offerSilenceMinutes, sourceLabel, type QueueItem } from "@/lib/crm-shared";
import { workMinutesBetween } from "@/lib/working-hours";

export const stages = [{id:"new",label:"Новое"},{id:"working",label:"В работе"},{id:"offered",label:"Предложение отправлено"},{id:"waiting",label:"Ждём клиента"},{id:"issued",label:"Выдано"},{id:"refused",label:"Отказ"}];
export const refusals = ["нет на складе","дорого","купил в другом месте","не отвечает","не подошло"];
export type CrmClient = { id:number; phone:string; name:string; email:string; telegram_username:string; kind:string; discount:number; tags:string; notes:string; vehicles:string; purchases:number; orders:number };
/** П14: деталь, выбранная в обращении. */
export type CrmPart = { id:string; name:string; sku:string; priceMdl:number|null; stock:number; hidden:boolean };
export type CrmCase = { inquiry_photos?: { id:number; position:number }[]; id:number; client_id:number; name:string; phone:string; need:string; source:string; stage:string; refusal:string; owner_id:number|null; owner_name:string|null; order_id:number|null; order_status:string|null; inquiry_id:number|null; created_at:string; updated_at:string; version:number; next_task:string|null; due_at:string|null; product_ids:string[]; parts:CrmPart[]; offer_text:string; offer_prepared_at:string|null; offer_sent_at:string|null; offer_channel:string };
export type CrmTask = {id:number;case_id:number;owner_id:number;title:string;due_at:string;done:boolean;name:string;need:string};
export type CrmEvent = {id:number;actor:string;title:string;detail:string;at:string};
const string = (v:unknown,max=1000) => typeof v==='string'?v.trim().slice(0,max):'';
const idOf=(v:unknown)=>{const id=Number(v);if(!Number.isSafeInteger(id)||id<1)throw new Error('Неверный номер записи.');return id;};
export async function clients(query='',id:number|null=null):Promise<CrmClient[]> {
 return many<CrmClient>(`SELECT c.*,COALESCE(s.purchases,0)::integer purchases,COALESCE(s.orders,0)::integer orders FROM crm_clients c LEFT JOIN
 (SELECT COALESCE(a.client_id,k.id) client_id,SUM(o.total_mdl+o.delivery_cost_mdl) FILTER(WHERE o.status='issued') purchases,COUNT(*) orders FROM orders o LEFT JOIN crm_phone_aliases a ON a.phone=crm_phone(o.phone) LEFT JOIN crm_clients k ON k.phone=crm_phone(o.phone) GROUP BY COALESCE(a.client_id,k.id)) s ON s.client_id=c.id
 WHERE ($2::integer IS NULL OR c.id=$2) AND ($1='%%' OR c.id IN (SELECT id FROM crm_clients WHERE name ILIKE $1 UNION SELECT id FROM crm_clients WHERE phone LIKE $1 UNION SELECT id FROM crm_clients WHERE tags ILIKE $1)) ORDER BY c.id DESC LIMIT 300`,[`%${query}%`,id]);
 // П11: поиск — UNION трёх запросов по trigram-индексам (pg_trgm): с OR планировщик читал всю таблицу клиентов.
}
// П14: список в порядке создания (новые сверху), а не по updated_at: после действия карточка не прыгает под курсором.
export async function cases():Promise<CrmCase[]> {return many<CrmCase>(`SELECT k.*,COALESCE((SELECT json_agg(json_build_object('id',f.id,'position',f.position) ORDER BY f.position) FROM inquiry_photos f WHERE f.inquiry_id=k.inquiry_id),'[]') inquiry_photos,c.name,c.phone,t.title next_task,t.due_at,s.name owner_name,o.status order_status,
 COALESCE((SELECT json_agg(json_build_object('id',p.id,'name',p.name,'sku',COALESCE(p.sku,''),'priceMdl',p.price_mdl,'stock',p.stock,'hidden',p.hidden=1) ORDER BY array_position(k.product_ids,p.id)) FROM catalog_products p WHERE p.id=ANY(k.product_ids)),'[]') parts
 FROM crm_cases k JOIN crm_clients c ON c.id=k.client_id LEFT JOIN staff_users s ON s.id=k.owner_id LEFT JOIN orders o ON o.id=k.order_id
 LEFT JOIN LATERAL(SELECT title,due_at FROM crm_tasks WHERE case_id=k.id AND NOT done ORDER BY due_at LIMIT 1)t ON true ORDER BY k.created_at DESC,k.id DESC LIMIT 400`);}
export async function tasks():Promise<CrmTask[]> {return many<CrmTask>(`SELECT t.*,c.name,k.need FROM crm_tasks t JOIN crm_cases k ON k.id=t.case_id JOIN crm_clients c ON c.id=k.client_id WHERE NOT t.done ORDER BY t.due_at LIMIT 400`);}
export async function clientDetail(id:number) {
 const client=(await clients('',id))[0];if(!client)throw new Error('Клиент не найден.');
 return {client,cases:(await cases()).filter(k=>k.client_id===id),events:await many<CrmEvent>('SELECT * FROM crm_events WHERE client_id=$1 ORDER BY at DESC,id DESC LIMIT 200',[id]),orders:await many('SELECT id,status,total_mdl,delivery_cost_mdl,created_at FROM orders WHERE crm_phone(phone)=$1 OR crm_phone(phone) IN(SELECT phone FROM crm_phone_aliases WHERE client_id=$2) ORDER BY id DESC',[client.phone,id])};
}
/** П14: клиент по телефону — карточка, покупки и открытые обращения. Ищем и по дополнительным номерам после объединения. */
export async function clientByPhone(raw:string){const phone=toInternational(string(raw,40));if(!/^\+\d{8,15}$/.test(phone))return null;
 const alias=await one<{id:number}>('SELECT client_id id FROM crm_phone_aliases WHERE phone=$1',[phone]);const direct=alias??await one<{id:number}>('SELECT id FROM crm_clients WHERE phone=$1',[phone]);
 if(!direct)return null;const client=(await clients('',direct.id))[0]??null;if(!client)return null;
 const open=await many<{id:number;need:string;stage:string}>("SELECT id,need,stage FROM crm_cases WHERE client_id=$1 AND stage NOT IN ('issued','refused') ORDER BY id DESC LIMIT 5",[client.id]);
 return {client,open};}
async function event(actor:Staff,caseId:number,title:string,detail='') {
 await run('INSERT INTO crm_events(client_id,case_id,actor,title,detail) SELECT client_id,id,$2,$3,$4 FROM crm_cases WHERE id=$1',[caseId,actor.name,title,detail]);
 await audit(actor,title,`Обращение № ${caseId}: ${detail}`);
}
export async function call(actor:Staff,input:Record<string,unknown>) {return transaction(async()=>{
 const phone=toInternational(string(input.phone,40));if(!/^\+\d{8,15}$/.test(phone))throw new Error('Проверьте телефон.');
 const need=string(input.need);if(need.length<2)throw new Error('Напишите, что нужно клиенту.');
 const source=string(input.source,40)||'call';if(!(manualSources as readonly string[]).includes(source))throw new Error('Выберите источник.');
 const productIds=await validParts(input.productIds);
 const alias=await one<{id:number}>('SELECT client_id id FROM crm_phone_aliases WHERE phone=$1',[phone]);
 const client=alias??await one<{id:number}>('INSERT INTO crm_clients(phone,name) VALUES($1,$2) ON CONFLICT(phone) DO UPDATE SET name=CASE WHEN crm_clients.name=\'\' THEN EXCLUDED.name ELSE crm_clients.name END RETURNING id',[phone,string(input.name,100)]);
 // Оператор говорит с клиентом сам: он ответственный, обращение сразу «В работе», а не «Новое».
 const created=await one<{id:number}>("INSERT INTO crm_cases(client_id,need,source,owner_id,product_ids,stage) VALUES($1,$2,$3,$4,$5,'working') RETURNING id",[client!.id,need,source,actor.id,productIds]);
 await event(actor,created!.id,'Новое обращение',need);return created!.id;
});}
export async function stage(actor:Staff,input:Record<string,unknown>){return transaction(async()=>{
 const id=idOf(input.id), row=await one<{version:number;offer_sent_at:string|null}>('SELECT version,offer_sent_at FROM crm_cases WHERE id=$1 FOR UPDATE',[id]);
 if(!row)throw new Error('Обращение не найдено.');if(Number(input.version)!==row.version)throw new Error('Обращение изменил другой человек, обновите страницу.');
 const stage=string(input.stage,20),reason=string(input.refusal,100);if(!stages.some(s=>s.id===stage))throw new Error('Неизвестный этап.');
 // П14: «Предложение отправлено» — только после отправки (кнопка «Отправил»), вручную этап не ставится.
 if(stage==='offered'&&!row.offer_sent_at)throw new Error('Сначала подготовьте и отправьте предложение: этап поставится сам.');
 if(stage==='refused'&&!refusals.includes(reason))throw new Error('Выберите причину отказа.');
 await run('UPDATE crm_cases SET stage=$2,refusal=$3,updated_at=now(),version=version+1 WHERE id=$1',[id,stage,stage==='refused'?reason:'']);await event(actor,id,'Этап обращения',`${stages.find(s=>s.id===stage)?.label} ${reason}`);
});}
export async function saveClient(actor:Staff,input:Record<string,unknown>){return transaction(async()=>{
 const id=idOf(input.id),kind=string(input.kind,20),discount=Number(input.discount??0);if(!['private','sto','reseller'].includes(kind)||!Number.isInteger(discount)||discount<0||discount>100)throw new Error('Проверьте тип и скидку.');
 const previous=await one<{discount:number}>('SELECT discount FROM crm_clients WHERE id=$1 FOR UPDATE',[id]);
 if(discount!==(previous?.discount??0)&&actor.role!=='owner')throw new Error('Персональную скидку назначает владелец.');
 const telegram=typeof input.telegram_username==='string'?string(input.telegram_username,33).replace(/^@/,''):null;if(telegram&&!/^[a-zA-Z0-9_]{5,32}$/.test(telegram))throw new Error('Проверьте имя пользователя Telegram.');
 const changed=await run('UPDATE crm_clients SET name=$2,email=$3,kind=$4,discount=$5,tags=$6,notes=$7,vehicles=$8,telegram_username=COALESCE($9,telegram_username) WHERE id=$1',[id,string(input.name,100),string(input.email,120),kind,kind==='sto'?discount:0,string(input.tags,300),string(input.notes,3000),string(input.vehicles,2000),telegram]);if(!changed)throw new Error('Клиент не найден.');
 await run('INSERT INTO crm_events(client_id,actor,title) VALUES($1,$2,\'Карточка клиента обновлена\')',[id,actor.name]);await audit(actor,'Карточка клиента',String(id));
});}
export async function mergeClients(actor:Staff,from:number,to:number){return transaction(async()=>{
 if(actor.role!=='owner')throw new Error('Объединение доступно владельцу.');if(from===to)throw new Error('Выберите другого клиента.');
 const rows=await many<CrmClient>('SELECT * FROM crm_clients WHERE id=ANY($1::integer[]) ORDER BY id FOR UPDATE',[[from,to]]);if(rows.length!==2)throw new Error('Клиент не найден.');
 const original=rows.find(c=>c.id===from)!,target=rows.find(c=>c.id===to)!;
 await run('UPDATE crm_cases SET client_id=$2 WHERE client_id=$1',[from,to]);await run('UPDATE crm_events SET client_id=$2 WHERE client_id=$1',[from,to]);
 await run('UPDATE crm_clients SET notes=$2,vehicles=$3,tags=$4,telegram_username=$5 WHERE id=$1',[to,[target.notes,original.notes,`Дополнительный телефон: ${original.phone}`,target.telegram_username&&original.telegram_username&&target.telegram_username!==original.telegram_username?`Дополнительный Telegram: @${original.telegram_username}`:''].filter(Boolean).join('\n'),[target.vehicles,original.vehicles].filter(Boolean).join('\n'),[target.tags,original.tags].filter(Boolean).join(', '),target.telegram_username||original.telegram_username]);
 await run('INSERT INTO crm_phone_aliases(phone,client_id) VALUES($1,$2) ON CONFLICT(phone) DO UPDATE SET client_id=EXCLUDED.client_id',[original.phone,to]);
 await run('UPDATE crm_phone_aliases SET client_id=$2 WHERE client_id=$1',[from,to]);await run('DELETE FROM crm_clients WHERE id=$1',[from]);await audit(actor,'Клиенты объединены',`${from} → ${to}`);
});}
export async function addTask(actor:Staff,input:Record<string,unknown>){return transaction(async()=>{
 const caseId=idOf(input.caseId),title=string(input.title,200),date=new Date(String(input.dueAt));if(title.length<2||!Number.isFinite(date.getTime()))throw new Error('Укажите задачу и время.');
 const ownerId=input.ownerId?idOf(input.ownerId):actor.id;if(ownerId!==actor.id&&actor.role!=='owner')throw new Error('Можно назначить задачу только себе.');
 if(!await one('SELECT id FROM crm_cases WHERE id=$1',[caseId]))throw new Error('Обращение не найдено.');
 await run('INSERT INTO crm_tasks(case_id,owner_id,title,due_at) VALUES($1,$2,$3,$4)',[caseId,ownerId,title,date.toISOString()]);await event(actor,caseId,'Задача',`${title}: ${date.toISOString()}`);
});}
export async function completeTask(actor:Staff,id:number){return transaction(async()=>{
 const task=await one<CrmTask>('SELECT * FROM crm_tasks WHERE id=$1 FOR UPDATE',[id]);if(!task)throw new Error('Задача не найдена.');if(task.owner_id!==actor.id&&actor.role!=='owner')throw new Error('Это задача другого сотрудника.');
 if(!task.done){await run('UPDATE crm_tasks SET done=true WHERE id=$1',[id]);await event(actor,task.case_id,'Задача выполнена',task.title);}
});}
async function validParts(raw:unknown){const ids=Array.isArray(raw)?[...new Set(raw.map(String).filter(Boolean))]:[];if(ids.length>30)throw new Error('Не больше 30 деталей в обращении.');
 if(!ids.length)return [] as string[];const found=await many<{id:string}>('SELECT id FROM catalog_products WHERE id=ANY($1::text[])',[ids]);if(found.length!==ids.length)throw new Error('Одна из деталей не найдена.');return ids;}
async function lockCase(id:number,version?:unknown){const row=await one<{version:number;stage:string;owner_id:number|null;order_id:number|null}>('SELECT version,stage,owner_id,order_id FROM crm_cases WHERE id=$1 FOR UPDATE',[id]);
 if(!row)throw new Error('Обращение не найдено.');if(version!==undefined&&version!==null&&Number(version)!==row.version)throw new Error('Обращение изменил другой человек, обновите страницу.');return row;}
/** П14: детали обращения. Заявка с сайта приходит с деталью; оператор добавляет или убирает. */
export async function setCaseParts(actor:Staff,caseId:number,raw:unknown){return transaction(async()=>{await lockCase(caseId);const ids=await validParts(raw);
 await run('UPDATE crm_cases SET product_ids=$2,version=version+1,updated_at=now() WHERE id=$1',[caseId,ids]);await event(actor,caseId,'Детали обращения',ids.length?`${ids.length} поз.`:'список очищен');});}
/** П14: «Беру» — оператор становится ответственным, новое обращение уходит «В работу». */
export async function takeCase(actor:Staff,caseId:number,version:unknown){return transaction(async()=>{const row=await lockCase(caseId,version);
 if(row.owner_id&&row.owner_id!==actor.id&&actor.role!=='owner')throw new Error('У обращения уже есть ответственный.');
 await run("UPDATE crm_cases SET owner_id=$2,stage=CASE WHEN stage='new' THEN 'working' ELSE stage END,version=version+1,updated_at=now() WHERE id=$1",[caseId,actor.id]);await event(actor,caseId,'Ответственный',actor.name);});}
/**
 * П14: текст предложения клиенту — название, цена и ссылка. Служебного «остаток 1» в нём нет.
 * Подготовка текста этап не меняет: «Предложение отправлено» ставит только offerSent после отправки.
 */
export async function offer(actor:Staff,caseId:number,ids:string[]) {return transaction(async()=>{
 if(!ids.length||ids.length>30)throw new Error('Выберите от 1 до 30 деталей.');
 const items=await many<{id:string;name:string;price_mdl:number|null}>('SELECT id,name,price_mdl FROM catalog_products WHERE id=ANY($1::text[]) AND hidden=0 ORDER BY array_position($1::text[],id)',[ids]);if(items.length!==new Set(ids).size)throw new Error('Одна из деталей недоступна.');
 const customer=await one<{phone:string}>('SELECT c.phone FROM crm_cases k JOIN crm_clients c ON c.id=k.client_id WHERE k.id=$1',[caseId]);if(!customer)throw new Error('Обращение не найдено.');
 const discount=await clientDiscount(customer.phone);for(const item of items)if(item.price_mdl!==null)item.price_mdl=discountedPrice(item.price_mdl,discount);
 const origin=(process.env.NEXT_PUBLIC_SITE_URL??'http://localhost:3000').replace(/\/$/,'');
 const text='NAA.md — подобрали для вас:\n\n'+items.map(p=>`${p.name} — ${p.price_mdl===null?'цена по запросу':`${p.price_mdl.toLocaleString('ru-RU')} руб.`}\n${origin}/ru/products/${p.id}`).join('\n\n');
 const updated=await run('UPDATE crm_cases SET product_ids=$2,offer_text=$3,offer_prepared_at=now(),version=version+1,updated_at=now() WHERE id=$1',[caseId,ids,text]);if(!updated)throw new Error('Обращение не найдено.');await event(actor,caseId,'Предложение подготовлено',text);return text;
});}
/** П14: оператор подтвердил, что отправил предложение (Viber, Telegram или другим способом). */
export async function offerSent(actor:Staff,caseId:number,channel:string,version:unknown){return transaction(async()=>{const row=await lockCase(caseId,version);
 const k=await one<{offer_text:string}>('SELECT offer_text FROM crm_cases WHERE id=$1',[caseId]);if(!k?.offer_text)throw new Error('Сначала подготовьте предложение.');
 if(!['viber','telegram','whatsapp','other'].includes(channel))throw new Error('Выберите, куда отправили.');
 const stage=['issued','refused','waiting'].includes(row.stage)?row.stage:'offered';
 await run('UPDATE crm_cases SET stage=$2,offer_sent_at=now(),offer_channel=$3,owner_id=COALESCE(owner_id,$4),version=version+1,updated_at=now() WHERE id=$1',[caseId,stage,channel,actor.id]);
 await event(actor,caseId,'Предложение отправлено',sourceLabel(channel));});}
/**
 * П14: заказ из обращения. Клиент, детали и источник берутся из обращения — ничего не вводится второй раз.
 * Ссылка в обе стороны: orders.crm_case_id и crm_cases.order_id. Обращение уходит из «Новое» в «Ждём клиента».
 */
export async function orderFromCase(actor:Staff,input:Record<string,unknown>){return transaction(async()=>{
 const caseId=idOf(input.caseId);const row=await lockCase(caseId,input.version);
 if(row.order_id){const active=await one<{status:string}>('SELECT status FROM orders WHERE id=$1',[row.order_id]);if(active&&!['cancelled','returned'].includes(active.status))throw new Error(`По обращению уже есть заказ № ${row.order_id+1000}.`);}
 const k=await one<{phone:string;name:string;product_ids:string[];need:string}>('SELECT c.phone,c.name,k.product_ids,k.need FROM crm_cases k JOIN crm_clients c ON c.id=k.client_id WHERE k.id=$1',[caseId]);
 const ids=Array.isArray(input.ids)?input.ids.map(String):k!.product_ids;if(!ids.length)throw new Error('Выберите в обращении деталь для заказа.');
 const created=await createCallOrder(actor,{phone:k!.phone,name:k!.name,items:ids.map(id=>({id,quantity:1})),deliveryMethod:input.deliveryMethod,paymentMethod:input.paymentMethod,address:input.address,
  comment:string(input.comment,500)||`Обращение № ${caseId}: ${k!.need}`.slice(0,500),caseId,confirmed:input.confirmed===true,confirmNow:input.confirmNow===true});
 await run("UPDATE crm_cases SET order_id=$2,product_ids=$3,owner_id=COALESCE(owner_id,$4),stage=CASE WHEN stage IN ('new','working','offered') THEN 'waiting' ELSE stage END,version=version+1,updated_at=now() WHERE id=$1",[caseId,created.id,ids,actor.id]);
 await event(actor,caseId,'Создан заказ из обращения',`№ ${created.number}`);return created;
});}
/**
 * П14: очередь смены — что горит прямо сейчас. Сроки в рабочих минутах (8:00–20:00 по Кишинёву).
 * Обращение с заказом «без ответа» не считается: у заказа свои напоминания.
 */
export async function shiftQueue(now=new Date()):Promise<QueueItem[]>{
 const items:QueueItem[]=[];const label=(k:{name:string;phone:string})=>k.name||k.phone.replace(/\d(?=\d{3})/g,'•');
 const open=await many<{id:number;name:string;phone:string;need:string;stage:string;owner_id:number|null;order_id:number|null;created_at:string;offer_sent_at:string|null}>(
  "SELECT k.id,c.name,c.phone,k.need,k.stage,k.owner_id,k.order_id,k.created_at,k.offer_sent_at FROM crm_cases k JOIN crm_clients c ON c.id=k.client_id WHERE k.stage NOT IN ('issued','refused') AND k.source<>'demo' AND k.order_id IS NULL ORDER BY k.created_at LIMIT 500");
 for(const k of open){
  const age=workMinutesBetween(new Date(k.created_at),now);
  if(k.stage==='new'&&age>=noReplyMinutes)items.push({kind:'no_reply',key:`no_reply:${k.id}`,title:`Обращение № ${k.id} · ${label(k)}`,detail:k.need,caseId:k.id,orderId:null,since:k.created_at,workMinutes:age});
  if(!k.owner_id)items.push({kind:'unassigned',key:`unassigned:${k.id}`,title:`Обращение № ${k.id} · ${label(k)}`,detail:k.need,caseId:k.id,orderId:null,since:k.created_at,workMinutes:age});
  if(k.stage==='offered'&&k.offer_sent_at){const minutes=workMinutesBetween(new Date(k.offer_sent_at),now);if(minutes>=offerSilenceMinutes)items.push({kind:'offer_silent',key:`offer_silent:${k.id}`,title:`Обращение № ${k.id} · ${label(k)}`,detail:'Предложение отправлено, клиент не ответил',caseId:k.id,orderId:null,since:k.offer_sent_at,workMinutes:minutes});}
 }
 for(const t of await many<{id:number;case_id:number;title:string;due_at:string;name:string;phone:string}>('SELECT t.id,t.case_id,t.title,t.due_at,c.name,c.phone FROM crm_tasks t JOIN crm_cases k ON k.id=t.case_id JOIN crm_clients c ON c.id=k.client_id WHERE NOT t.done AND t.due_at<$1 ORDER BY t.due_at LIMIT 200',[now.toISOString()]))
  items.push({kind:'overdue_task',key:`overdue_task:${t.id}`,title:`${t.title} · ${label(t)}`,detail:`Обращение № ${t.case_id}`,caseId:t.case_id,orderId:null,since:t.due_at,workMinutes:workMinutesBetween(new Date(t.due_at),now)});
 for(const o of await many<{id:number;name:string;phone:string;case_id:number|null;at:string}>("SELECT o.id,o.name,o.phone,k.id case_id,COALESCE((SELECT MAX(h.at) FROM order_status_history h WHERE h.order_id=o.id AND h.to_status='ready'),o.created_at) at FROM orders o LEFT JOIN crm_cases k ON k.order_id=o.id WHERE o.status='ready' ORDER BY o.id LIMIT 100"))
  items.push({kind:'order_ready',key:`order_ready:${o.id}`,title:`Заказ № ${o.id+1000} · ${label(o)}`,detail:'Готов к выдаче: позвоните клиенту',caseId:o.case_id,orderId:o.id,since:o.at,workMinutes:null});
 for(const w of await many<{id:number;case_id:number;query:string;name:string;phone:string;product:string|null}>('SELECT w.id,w.case_id,w.query,c.name,c.phone,p.name product FROM crm_waits w JOIN crm_cases k ON k.id=w.case_id JOIN crm_clients c ON c.id=k.client_id LEFT JOIN catalog_products p ON p.id=w.notified_product WHERE w.active AND w.notified_product IS NOT NULL ORDER BY w.id LIMIT 100'))
  items.push({kind:'part_arrived',key:`part_arrived:${w.id}`,title:`${w.product??w.query} · ${label(w)}`,detail:`Клиент ждал «${w.query}» (обращение № ${w.case_id})`,caseId:w.case_id,orderId:null,since:'',workMinutes:null});
 for(const e of await many<{id:string;method:string;error:string;next_at:string;attempts:number;kind:string|null;entity_id:string|null}>("SELECT id,method,error,next_at,attempts,kind,entity_id FROM telegram_outbox WHERE error IS NOT NULL AND (sent_at IS NULL OR error='Recipient disconnected') AND next_at>now()-interval '7 days' ORDER BY id DESC LIMIT 50"))
  items.push({kind:'send_error',key:`send_error:${e.id}`,title:`Telegram: ${e.error==='Recipient disconnected'?'сотрудник отключил бота':e.error}`,detail:`${e.kind==='orders'?`заказ № ${Number(e.entity_id)+1000}`:e.kind==='inquiries'?`заявка № ${e.entity_id}`:e.method} · попыток ${e.attempts}`,caseId:null,orderId:e.kind==='orders'?Number(e.entity_id):null,since:e.next_at,workMinutes:null});
 return items;
}
/** Закрыть «пришла ожидаемая деталь»: оператор сообщил клиенту. */
export async function closeWait(actor:Staff,id:number){const w=await one<{case_id:number}>('UPDATE crm_waits SET active=false WHERE id=$1 RETURNING case_id',[id]);if(!w)throw new Error('Ожидание не найдено.');await event(actor,w.case_id,'Клиенту сообщили о поступлении');}
export async function waitForPart(actor:Staff,input:Record<string,unknown>){const query=string(input.query,200);if(query.length<2)throw new Error('Укажите название ожидаемой детали.');const caseId=idOf(input.caseId);await run('INSERT INTO crm_waits(case_id,query,category_id,donor_id) VALUES($1,$2,$3,$4)',[caseId,query,string(input.categoryId,100)||null,string(input.donorId,100)||null]);await event(actor,caseId,'Ожидание поступления',query);}
export async function crmReport(){return {sources:await many("SELECT source,COUNT(*)::integer total,COUNT(*) FILTER(WHERE stage='issued')::integer issued FROM crm_cases GROUP BY source ORDER BY total DESC"),refusals:await many("SELECT refusal,COUNT(*)::integer total FROM crm_cases WHERE stage='refused' GROUP BY refusal"),clients:await one("SELECT COUNT(*)::integer total,COUNT(*) FILTER(WHERE kind='sto')::integer sto FROM crm_clients"),repeat:await one('SELECT COUNT(*)::integer total FROM(SELECT crm_phone(phone) FROM orders WHERE status=\'issued\' GROUP BY crm_phone(phone) HAVING COUNT(*)>1)s')};}
