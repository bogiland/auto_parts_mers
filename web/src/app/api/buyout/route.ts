import { isValidPhoneNumber } from "libphonenumber-js";
import { buyoutInput } from "@/lib/buyout-input";
import { createInquiry, toInternational } from "@/lib/staff-db";
import { run, transaction } from "@/lib/db";
import { encodeImage, ImageRejected } from "@/lib/images";
import { BodyTooLarge, clientIp, logFailure, readJson, sameOriginRequest } from "@/lib/http";
import { allow, tooMany, windows } from "@/lib/rate-limit";
import { humanFields, humanRefused, verifyHuman } from "@/lib/human-check";
import { readTrafficSource } from "@/lib/traffic-source";
import { isAfterHours } from "@/lib/working-hours";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!sameOriginRequest(request)) return new Response(null, { status: 403 });
  const ip = clientIp(request);
  if (!(await allow("buyout:ip", ip, windows.applyIp))) return tooMany();
  let body: Record<string, unknown>;
  try { body = await readJson(request, 8_000_000); }
  catch (error) { return Response.json({ message: "Не удалось прочитать заявку. Уменьшите размер фотографий." }, { status: error instanceof BodyTooLarge ? 413 : 400 }); }
  const phone = toInternational(typeof body.phone === "string" ? body.phone : "");
  if (!isValidPhoneNumber(phone)) return Response.json({ message: "Проверьте номер телефона." }, { status: 400 });
  let input;
  try { input = buyoutInput(body); } catch (error) { return Response.json({ message: (error as Error).message }, { status: 400 }); }
  if (!(await allow("buyout:phone", phone, windows.applyPhone))) return tooMany();
  if (!(await verifyHuman(humanFields(body)))) return humanRefused();
  try {
    const photos: Buffer[] = [];
    for (const photo of input.photos) photos.push((await encodeImage(photo, 250_000)).bytes);
    const { photos: _photos, ...vehicleData } = input;
    const vehicle = `${input.make} ${input.model} ${input.year}`;
    const running = input.running === "yes" ? "на ходу" : input.running === "no" ? "не на ходу" : "ход неизвестен";
    const id = await transaction(async () => {
      const id = await createInquiry(phone, `Выкуп: ${vehicle}, ${running}. Повреждения: ${input.damage}. Стоит: ${input.location}`, vehicle, "buyout", { trafficSource: readTrafficSource(request) });
      await run("UPDATE inquiries SET buyout_data=$1::jsonb WHERE id=$2", [JSON.stringify(vehicleData), id]);
      for (const [index, photo] of photos.entries()) await run("INSERT INTO inquiry_photos(inquiry_id,position,image) VALUES($1,$2,$3)", [id, index + 1, photo]);
      return id;
    });
    return Response.json({ id, afterHours: isAfterHours() }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ImageRejected) return Response.json({ message: error.message }, { status: 400 });
    logFailure("Заявка на выкуп", error);
    return Response.json({ message: "Не удалось отправить заявку. Повторите попытку или позвоните оператору." }, { status: 500 });
  }
}
