import {submitReview} from '@/lib/reviews';
import {humanCheckConfig} from '@/lib/human-check';
import {sameOrigin} from '@/lib/staff-auth';
import {clientIp} from '@/lib/http';
import {allow,tooMany,windows} from '@/lib/rate-limit';
export const runtime='nodejs';
// П18: та же проверка, что у остальных форм (Turnstile или одноразовый пример в разработке).
export async function GET(){const config=humanCheckConfig();if(config.mode==='unavailable')return Response.json({message:'Проверка временно недоступна.'},{status:503});return Response.json(config,{headers:{'Cache-Control':'no-store'}});}
export async function POST(request:Request){if(!sameOrigin(request))return new Response(null,{status:403});if(!(await allow('review:ip',clientIp(request),windows.reviewIp)))return tooMany();try{const declared=Number(request.headers.get('content-length')??0);if(declared>850000)return new Response(null,{status:413});const text=await request.text();if(text.length>850000)return new Response(null,{status:413});await submitReview(JSON.parse(text));return Response.json({ok:true});}catch(e){const message=e instanceof Error?e.message:'';return Response.json({message:['Проверьте поля и ответ на проверочный вопрос.','Деталь не найдена.','Проверьте формат и размер фотографии.','Отзыв с этого номера уже отправлен.'].includes(message)?message:'Не удалось отправить отзыв.'},{status:400});}}
