import { bodyFailure, bodyLimits, humanOrFallback, readJson } from "@/lib/http";
import {currentStaff,sameOrigin} from '@/lib/staff-auth';
import {articles,isDonorNote,saveArticle} from '@/lib/news';
import {many} from '@/lib/db';
export const runtime='nodejs';
// П22: владелец видит все статьи, оператор — только заметки о донорах (их он дописывает и публикует).
export async function GET(){const actor=await currentStaff();if(!actor)return new Response(null,{status:403});const all=await articles(true);const list=actor.role==='owner'?all:all.filter(isDonorNote);const ids=[...new Set(list.flatMap(a=>a.product_ids))];return Response.json({articles:list,role:actor.role,products:ids.length?await many('SELECT id,name,sku FROM catalog_products WHERE id=ANY($1::text[])',[ids]):[],donors:await many("SELECT id,make,model,generation,year FROM donors ORDER BY created_at DESC LIMIT 300")},{headers:{'Cache-Control':'no-store'}});}
export async function POST(request:Request){if(!sameOrigin(request))return new Response(null,{status:403});const actor=await currentStaff();if(!actor)return new Response(null,{status:403});try{const saved=await saveArticle(actor,await readJson(request, bodyLimits.gallery));return Response.json({ok:true,...saved});}catch(e){const failed=bodyFailure(e);if(failed)return failed;return Response.json({message:humanOrFallback(e,'Ошибка сохранения.')},{status:400});}}
