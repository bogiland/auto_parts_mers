import { bodyFailure, bodyLimits, humanOrFallback, readJson } from "@/lib/http";
import { currentStaff, sameOrigin } from "@/lib/staff-auth";
import { addTask, call, cases, clientByPhone, clientDetail, clients, closeWait, completeTask, crmReport, mergeClients, offer, offerSent, orderFromCase, saveClient, setCaseParts, shiftQueue, stage, takeCase, tasks, waitForPart } from "@/lib/crm";
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:Request){const actor=await currentStaff();if(!actor)return new Response(null,{status:401});const url=new URL(request.url);try{
 if(url.searchParams.has('client'))return Response.json(await clientDetail(Number(url.searchParams.get('client'))));
 // П14: поиск клиента по телефону при новом обращении — на сервере, по всем клиентам и дополнительным номерам.
 if(url.searchParams.has('phone'))return Response.json(await clientByPhone(url.searchParams.get('phone')??''));
 if(url.searchParams.has('queue'))return Response.json({queue:await shiftQueue()});
 return Response.json({clients:await clients(url.searchParams.get('q')??''),cases:await cases(),tasks:await tasks(),queue:await shiftQueue(),report:actor.role==='owner'?await crmReport():null,actor});
}catch(e){const failed=bodyFailure(e);if(failed)return failed;return Response.json({message:humanOrFallback(e,'Ошибка')},{status:400});}}
export async function POST(request:Request){if(!sameOrigin(request))return new Response(null,{status:403});const actor=await currentStaff();if(!actor)return new Response(null,{status:401});try{
 const b=await readJson(request, bodyLimits.gallery);if(!b||typeof b!=='object')throw new Error('Некорректный запрос.');
 switch(b.action){case 'call':return Response.json({id:await call(actor,b)});case 'stage':await stage(actor,b);break;case 'client':await saveClient(actor,b);break;
 case 'merge':await mergeClients(actor,Number(b.from),Number(b.to));break;case 'task':await addTask(actor,b);break;case 'done':await completeTask(actor,Number(b.id));break;
 case 'offer':return Response.json({text:await offer(actor,Number(b.caseId),Array.isArray(b.ids)?b.ids.map(String):[])});case 'wait':await waitForPart(actor,b);break;
 case 'offer-sent':await offerSent(actor,Number(b.caseId),String(b.channel??''),b.version);break;
 case 'take':await takeCase(actor,Number(b.caseId),b.version);break;
 case 'case-parts':await setCaseParts(actor,Number(b.caseId),b.ids);break;
 case 'order':return Response.json(await orderFromCase(actor,b));
 case 'close-wait':await closeWait(actor,Number(b.id));break;
 default:throw new Error('Неизвестное действие.');}
 return Response.json({ok:true});
}catch(e){const failed=bodyFailure(e);if(failed)return failed;return Response.json({message:humanOrFallback(e,'Ошибка')},{status:400});}}
