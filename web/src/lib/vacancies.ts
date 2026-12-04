import {notDemo} from '@/lib/demo';
import 'server-only';
import {one,many,run,transaction} from '@/lib/db';
import {audit,type Staff} from '@/lib/staff-db';
import {saveImage} from '@/lib/reference-db';
import {parsePhoneNumberFromString} from 'libphonenumber-js';

/**
 * П16: вакансия по полям — «Чем занимается», «График», «Зарплата» (сумма, вилка или «обсуждается
 * на собеседовании»), «Требования», «Что даём», «Как откликнуться». Старые вакансии хранили всё
 * в description: пока новые поля пусты, сайт показывает старый текст.
 */
export type SalaryKind=''|'amount'|'range'|'interview';
export type ApplyWay='form'|'phone'|'viber';
export type Vacancy={id:number;title:string;description:string;schedule:string;location:string;image:string;is_open:boolean;
 duties:string;requirements:string;benefits:string;salary_kind:SalaryKind;salary_from:number|null;salary_to:number|null;apply_ways:ApplyWay[];created_at:string;updated_at:string};
export const applyWays:{id:ApplyWay;label:string}[]=[{id:'form',label:'Форма на сайте'},{id:'phone',label:'Звонок'},{id:'viber',label:'Viber'}];

export function salaryText(v:Pick<Vacancy,'salary_kind'|'salary_from'|'salary_to'>){
 const rub=(n:number|null)=>n===null?'':`${n.toLocaleString('ru-RU')} руб.`;
 if(v.salary_kind==='amount')return rub(v.salary_from);
 if(v.salary_kind==='range')return `${(v.salary_from??0).toLocaleString('ru-RU')}–${rub(v.salary_to)}`;
 if(v.salary_kind==='interview')return 'Обсуждается на собеседовании';
 return '';
}
/** Чего не хватает для публикации: условия заполняет владелец, без них вакансию не открыть. */
export function missingForPublish(v:Pick<Vacancy,'title'|'duties'|'description'|'schedule'|'salary_kind'|'salary_from'|'salary_to'|'apply_ways'>){
 const missing:string[]=[];
 if(v.title.trim().length<2)missing.push('название');
 if(!v.duties.trim()&&v.description.trim().length<10)missing.push('чем занимается');
 if(!v.schedule.trim())missing.push('график');
 if(!v.salary_kind||(v.salary_kind==='amount'&&!v.salary_from)||(v.salary_kind==='range'&&(!v.salary_from||!v.salary_to)))missing.push('зарплата');
 if(!v.apply_ways.length)missing.push('как откликнуться');
 return missing;
}

export async function vacancies(openOnly=true){return many<Vacancy>(`SELECT * FROM vacancies ${openOnly?`WHERE is_open AND ${notDemo()}`:''} ORDER BY is_open DESC, id DESC`);}
// П21: демо-вакансия не открывается и по прямой ссылке, как и в списке.
export async function vacancy(id:number){return one<Vacancy>(`SELECT * FROM vacancies WHERE id=$1 AND is_open AND ${notDemo()}`,[id]);}
const field=(v:unknown,n:number)=>typeof v==='string'?v.trim().slice(0,n):'';
const money=(v:unknown)=>{if(v===''||v===null||v===undefined)return null;const n=Number(String(v).replace(/\s/g,''));if(!Number.isSafeInteger(n)||n<0||n>10_000_000)throw new Error('Зарплата: целое число рублей.');return n;};

export async function saveVacancy(actor:Staff,data:Record<string,unknown>){
 if(actor.role!=='owner')throw new Error('Доступно только владельцу.');
 const kind=String(data.salary_kind??'') as SalaryKind;if(!['','amount','range','interview'].includes(kind))throw new Error('Выберите вид зарплаты.');
 const ways=(Array.isArray(data.apply_ways)?data.apply_ways:[]).map(String).filter((w):w is ApplyWay=>applyWays.some(a=>a.id===w));
 const v={title:field(data.title,120),description:field(data.description,10000),schedule:field(data.schedule,120),location:field(data.location,160),
  duties:field(data.duties,4000),requirements:field(data.requirements,4000),benefits:field(data.benefits,4000),salary_kind:kind,
  salary_from:kind==='interview'||!kind?null:money(data.salary_from),salary_to:kind==='range'?money(data.salary_to):null,apply_ways:[...new Set(ways)]};
 if(v.salary_kind==='range'&&v.salary_from!==null&&v.salary_to!==null&&v.salary_to<v.salary_from)throw new Error('В вилке «до» меньше, чем «от».');
 if(v.title.length<2)throw new Error('Заполните название.');
 const open=data.is_open===true;
 if(open){const missing=missingForPublish(v);if(missing.length)throw new Error(`Чтобы опубликовать, заполните: ${missing.join(', ')}.`);}
 const image=await saveImage(field(data.image,5000000));const id=Number(data.id);
 const args=[v.title,v.description,v.schedule,v.location,image,open,v.duties,v.requirements,v.benefits,v.salary_kind,v.salary_from,v.salary_to,v.apply_ways];
 let saved=id;
 if(id){if(!await run('UPDATE vacancies SET title=$1,description=$2,schedule=$3,location=$4,image=$5,is_open=$6,duties=$7,requirements=$8,benefits=$9,salary_kind=$10,salary_from=$11,salary_to=$12,apply_ways=$13,updated_at=now() WHERE id=$14',[...args,id]))throw new Error('Вакансия не найдена.');}
 else saved=(await one<{id:number}>('INSERT INTO vacancies(title,description,schedule,location,image,is_open,duties,requirements,benefits,salary_kind,salary_from,salary_to,apply_ways) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id',args))!.id;
 await audit(actor,open?'Вакансия опубликована':'Вакансия сохранена черновиком',`№ ${saved}: ${v.title}`);
 return saved;
}

export async function applyVacancy(data:Record<string,unknown>){const name=field(data.name,100),about=field(data.about,3000),messenger=field(data.messenger,30),raw=field(data.phone,30);const phone=parsePhoneNumberFromString(raw,'MD');if(name.length<2||!phone?.isValid()||data.agreed!==true||!['phone','telegram','viber','whatsapp'].includes(messenger))throw new Error('Проверьте имя, телефон, мессенджер и согласие.');const id=data.vacancyId?Number(data.vacancyId):null;return transaction(async()=>{const v=id?await vacancy(id):null;if(id&&!v)throw new Error('Вакансия закрыта.');const row=await one<{id:number}>('INSERT INTO vacancy_applications(vacancy_id,vacancy_title,name,phone,messenger,about) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',[id,v?.title??'Общий отклик',name,phone.number,messenger,about]);await run("INSERT INTO operations_events(kind,entity_id) VALUES('vacancy_application',$1)",[String(row!.id)]);return row!.id;});}
