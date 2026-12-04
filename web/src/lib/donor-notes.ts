import "server-only";

import { many, one, run, transaction } from "@/lib/db";
import { notDemo } from "@/lib/demo";
import { bodyLanding } from "@/lib/body-landing";
import { donorById, donorTitle, type Donor } from "@/lib/parts-db";
import { publicCategories } from "@/lib/reference-db";
import { saleState, type SaleState } from "@/lib/seo-product";
import { slugify } from "@/lib/slug";
import { audit, type Staff } from "@/lib/staff-db";
import { vehicleSlug } from "@/lib/vehicles-db";

/**
 * П22. Заметка о доноре: статья-посадочная под кузов почти без ручного труда.
 *
 * Черновик собирается из полей донора (марка, кузов, год, двигатель, пробег, причина разборки).
 * Таблицу снятых деталей в текст не пишем: страница статьи строит её из базы при каждом показе,
 * поэтому проданная деталь сама получает отметку «Продано», а новая появляется без правки статьи.
 * Оператор дописывает 2–3 предложения и публикует. Для публикации нужно минимум 3 своих фото
 * донора, у каждого подпись «что на фото» — из неё alt.
 */

export const donorNoteTopic = "Разбор машины";
export const minNotePhotos = 3;

/** «Mercedes-Benz» в заголовке звучит как «Mercedes» — так машину ищут. Остальные марки как есть. */
const shortMake = (make: string) => make.replace(/^Mercedes-Benz$/i, "Mercedes");
/** Кузов, если он есть («W212»), иначе модель. */
const bodyName = (donor: Pick<Donor, "model" | "generation">) => donor.generation || donor.model;
/** Двигатель для заголовка и адреса: «2.2 CDI», без мощности («170 л. с.» остаётся в таблице машины). */
const engineName = (engine: string) => engine.replace(/\s*\d+\s*л\.\s?с\.?/giu, "").trim();
/** Сравнение текста без разницы в пробелах: в пробеге стоит неразрывный пробел («241 000»). */
const flat = (value: string) => value.replace(/[\s  ]+/g, " ").trim();

export function noteTitle(donor: Donor) {
  return ["Разобрали", shortMake(donor.make), bodyName(donor), donor.year ? String(donor.year) : "", engineName(donor.engine)].filter(Boolean).join(" ");
}

/** razborka-mercedes-w212-2013-2-2-cdi */
export function noteSlug(donor: Donor) {
  return slugify(["razborka", shortMake(donor.make), bodyName(donor), donor.year ? String(donor.year) : "", engineName(donor.engine)].filter(Boolean).join(" "), 80);
}

/** Абзац из полей донора. Только то, что заполнено: ничего не дописываем от себя. */
export function noteFacts(donor: Donor) {
  const car = [donor.make, donor.model, donor.generation].filter(Boolean).join(" ");
  const parts = [`${car}${donor.year ? ` ${donor.year} года` : ""}`];
  if (donor.engine) parts.push(`двигатель ${donor.engine}`);
  if (donor.mileage !== null) parts.push(`пробег ${donor.mileage.toLocaleString("ru-RU")} км`);
  const sentences = [`${parts.join(", ")}.`];
  if (donor.dismantleReason) sentences.push(`Причина разборки: ${donor.dismantleReason.replace(/[.\s]+$/, "")}.`);
  return sentences.join(" ");
}

/**
 * Кнопка «Создать заметку» в карточке донора. Если заметка о машине уже есть, возвращается она:
 * вторая статья о той же машине не нужна.
 */
export async function createDonorNote(actor: Staff, donorId: string) {
  return transaction(async () => {
  const donor = await donorById(donorId);
  if (!donor) throw new Error("Донор не найден.");
  // Двойное нажатие и две вкладки: вторая заявка ждёт первую и находит уже созданную заметку.
  await run("SELECT pg_advisory_xact_lock(hashtext($1))", [`donor-note:${donor.id}`]);
  const existing = await one<{ id: number; slug: string }>("SELECT id, slug FROM news_articles WHERE donor_id=$1 AND topic=$2 ORDER BY id LIMIT 1", [donor.id, donorNoteTopic]);
  if (existing) return { ...existing, created: false };
  let slug = noteSlug(donor) || "razborka";
  for (let n = 2; await one("SELECT 1 FROM news_articles WHERE slug=$1 UNION ALL SELECT 1 FROM news_slug_history WHERE slug=$1", [slug]); n++) slug = `${noteSlug(donor)}-${n}`;
  const saved = await one<{ id: number }>(
    "INSERT INTO news_articles(slug,title_ru,body_ru,topic,published,published_at,donor_id) VALUES($1,$2,$3,$4,false,now(),$5) RETURNING id",
    [slug, noteTitle(donor), noteFacts(donor), donorNoteTopic, donor.id]);
  await audit(actor, "Заметка о доноре создана", `№ ${saved!.id}: ${noteTitle(donor)} · /news/${slug}`);
  return { id: saved!.id, slug, created: true };
  });
}

/** Что не даёт опубликовать заметку. Пустой список — можно. */
export function notePublishProblems(donor: Donor, body: string) {
  const problems: string[] = [];
  // Фото донора загружают сотрудники в карточке машины; условные демо-картинки parsePhotos отбрасывает.
  const own = donor.photos;
  if (own.length < minNotePhotos) problems.push(`Добавьте донору минимум ${minNotePhotos} своих фото (сейчас ${own.length}).`);
  else if (own.some((photo) => !photo.alt)) problems.push("Подпишите каждое фото донора: что на нём («спереди», «салон», «мотор»).");
  if (flat(body) === flat(noteFacts(donor))) problems.push("Допишите 2–3 предложения о машине: в каком она состоянии и что с неё уже снято.");
  return problems;
}

export type NotePart = { id: string; slug: string; name: string; oem: string; condition: string; price: number | null; priceMode: string; sale: SaleState };

/** Все детали донора для таблицы в заметке: в наличии и проданные (90 дней), без скрытых. */
export async function noteParts(donorId: string): Promise<NotePart[]> {
  const rows = await many<{ id: string; slug: string | null; name: string; oem_number: string | null; condition: string | null; price_mdl: number | null; price_mode: string; stock: number; sold_at: string | null }>(
    `SELECT p.id,p.slug,p.name,p.oem_number,p.condition,p.price_mdl,p.price_mode,p.stock,p.sold_at FROM catalog_products p
     WHERE p.donor_id=$1 AND p.hidden=0 AND p.sku IS NOT NULL AND ${notDemo("p")} ORDER BY (p.stock>0) DESC, p.name`, [donorId]);
  return rows
    .map((row) => ({ id: row.id, slug: row.slug ?? "", name: row.name, oem: row.oem_number ?? "", condition: row.condition ?? "", price: row.price_mdl, priceMode: row.price_mode, sale: saleState({ stock: Number(row.stock), soldAt: row.sold_at }) }))
    .filter((part) => part.sale !== "gone");
}

/** Ссылки под заметкой: «Все детали этого донора · Все запчасти W212 · Двигатели W212». Пустые страницы не показываем. */
export async function noteLinks(donor: Donor) {
  const links: { href: string; label: string }[] = [{ href: `/donors/${donor.id}`, label: "Все детали этого донора" }];
  if (!donor.generation) return links;
  const make = vehicleSlug(donor.make), body = vehicleSlug(donor.generation);
  const all = await bodyLanding(make, body);
  if (all && all.total > 0) links.push({ href: all.path, label: `Все запчасти ${donor.generation}` });
  const engine = (await publicCategories()).find((category) => /^двигател/i.test(category.name));
  const engines = engine ? await bodyLanding(make, body, engine.slug) : null;
  if (engines && engines.total > 0) links.push({ href: engines.path, label: `Двигатели ${donor.generation}` });
  return links;
}

export { donorTitle };
