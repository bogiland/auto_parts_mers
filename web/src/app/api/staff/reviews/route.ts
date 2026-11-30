import { bodyFailure, bodyLimits, humanOrFallback, readJson } from "@/lib/http";
import {currentStaff,sameOrigin} from '@/lib/staff-auth';
import {many} from '@/lib/db';
import {moderateReview} from '@/lib/reviews';
export const runtime='nodejs';
export async function GET(){if(!await currentStaff())return new Response(null,{status:401});return Response.json({reviews:await many("SELECT r.*, COALESCE(p.name,'') product_name, COALESCE(p.sku,'') product_sku FROM product_reviews r LEFT JOIN catalog_products p ON p.id=r.product_id ORDER BY (r.status='pending') DESC, r.created_at DESC LIMIT 300")},{headers:{'Cache-Control':'no-store'}});}
export async function POST(request:Request){if(!sameOrigin(request))return new Response(null,{status:403});const actor=await currentStaff();if(!actor)return new Response(null,{status:401});try{await moderateReview(actor,await readJson(request, bodyLimits.gallery));return Response.json({ok:true});}catch(e){const failed=bodyFailure(e);if(failed)return failed;return Response.json({message:humanOrFallback(e,'Ошибка.')},{status:400});}}
