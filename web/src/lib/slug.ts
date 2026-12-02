/**
 * П19. Адреса латиницей. Без server-only: тем же кодом пользуются скрипты миграции.
 *
 * Раньше «Citroën» давал «citro-n» (ë не было в таблице) — ссылка на марку вела в 404.
 * Теперь диакритика снимается разложением NFD: ë → e, é → e, ş → s.
 */
const cyrillic: Record<string, string> = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "c", ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya" };

export function slugify(value: string, max = 60): string {
  const latin = String(value ?? "").toLowerCase().split("").map((letter) => cyrillic[letter] ?? letter).join("")
    .normalize("NFD").replace(/[̀-ͯ]/g, "");
  const slug = latin.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (slug.length <= max) return slug;
  const cut = slug.slice(0, max + 1);
  const dash = cut.lastIndexOf("-");
  return (dash > max * 0.5 ? cut.slice(0, dash) : slug.slice(0, max)).replace(/-+$/, "");
}

/**
 * Адрес детали: /products/{название}-{марка}-{кузов}-{oem}.
 * Название детали уже содержит марку, модель, кузов и год донора («… Mercedes-Benz E-класс W212 2013»),
 * поэтому берём его целиком (до 80 знаков по слову) и добавляем OEM слитно, если его там нет.
 */
export function productSlugBase(name: string, oem = ""): string {
  const title = slugify(name, 80);
  const number = slugify(String(oem ?? "").replace(/[\s.-]+/g, ""), 30);
  if (!number || title.includes(number)) return title || "detal";
  return [title, number].filter(Boolean).join("-");
}
