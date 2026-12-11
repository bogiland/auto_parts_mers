import { telegramTick } from '@/lib/telegram';
import { runCleanup } from '@/lib/cleanup';
import { matchesSecret } from '@/lib/operations-auth';
export const runtime='nodejs';
export const maxDuration=60;
// П31: тот же цикл воркера раз в сутки чистит старый журнал событий, истёкшие сессии и кэш картинок (src/lib/cleanup.ts).
export async function POST(request:Request){if(!matchesSecret(request.headers.get('authorization'),process.env.OPERATIONS_SECRET?`Bearer ${process.env.OPERATIONS_SECRET}`:undefined))return new Response(null,{status:403});const telegram=await telegramTick();let cleanup:unknown=null;try{cleanup=await runCleanup();}catch(error){console.error('Очистка:',error instanceof Error?error.message:'ошибка');}return Response.json({...(telegram as object),cleanup});}
