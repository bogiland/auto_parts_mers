import { bodyFailure, bodyLimits, humanOrFallback, readJson } from "@/lib/http";
import {currentStaff,sameOrigin} from '@/lib/staff-auth';
import {articles,saveArticle} from '@/lib/news';
import {many} from '@/lib/db';
export const runtime='nodejs';
export async function GET(){const actor=await currentStaff();if(actor?.role!=='owner')return new Response(null,{status:403});const list=await articles(true);const ids=[...new Set(list.flatMap(a=>a.product_ids))];return Response.json({articles:list,products:ids.length?await many('SELECT id,name,sku FROM catalog_products WHERE id=ANY($1::text[])',[ids]):[],donors:await many("SELECT id,make,model,generation,year FROM donors ORDER BY created_at DESC LIMIT 300")},{headers:{'Cache-Control':'no-store'}});}
export async function POST(request:Request){if(!sameOrigin(request))return new Response(null,{status:403});const actor=await currentStaff();if(actor?.role!=='owner')return new Response(null,{status:403});try{const saved=await saveArticle(actor,await readJson(request, bodyLimits.gallery));return Response.json({ok:true,...saved});}catch(e){const failed=bodyFailure(e);if(failed)return failed;return Response.json({message:humanOrFallback(e,'Ошибка сохранения.')},{status:400});}}
