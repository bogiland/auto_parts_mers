/**
 * П19. Язык в адресе: /ru/… сейчас, /ro/… — когда будет перевод (задача 20).
 * Пока румынского текста нет, /ro/ не открывается: выдавать русскую страницу под румынским
 * адресом — значит завести в индексе дубли. Включается добавлением "ro" в `activeLocales`.
 */
export const allLocales = ["ru", "ro"] as const;
export type Locale = (typeof allLocales)[number];
export const activeLocales: readonly Locale[] = ["ru"];
export const defaultLocale: Locale = "ru";

export function isActiveLocale(value: string): value is Locale {
  return (activeLocales as readonly string[]).includes(value);
}

/** Адреса без языка: админка, служебные запросы, файлы. */
const unprefixed = /^\/(admin|api|_next|uploads|images|demo|banners)(\/|$)|^\/[^/?#]+\.[a-z0-9]{2,5}([?#]|$)/i;
const prefixed = /^\/(ru|ro)(\/|$|\?|#)/;

/** «/catalog/legkovye» → «/ru/catalog/legkovye». Внешние, служебные и уже с языком — как есть. */
export function withLocale(href: string, lang: Locale = defaultLocale): string {
  if (typeof href !== "string" || !href.startsWith("/") || href.startsWith("//")) return href;
  if (prefixed.test(href) || unprefixed.test(href)) return href;
  if (href === "/") return `/${lang}`;
  if (href.startsWith("/?") || href.startsWith("/#")) return `/${lang}${href.slice(1)}`;
  return `/${lang}${href}`;
}

/** «/ru/catalog» → «/catalog». */
export function stripLocale(path: string): string {
  const stripped = path.replace(/^\/(ru|ro)(?=\/|$)/, "");
  return stripped || "/";
}

/** Нужен ли адресу язык: всё, что не админка, не API и не файл. */
export function needsLocale(path: string): boolean {
  return !prefixed.test(path) && !unprefixed.test(path);
}
