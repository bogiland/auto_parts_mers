import "server-only";

import type { Metadata } from "next";

import { getSettings } from "@/lib/checkout-db";
import { defaultLocale, withLocale, type Locale } from "@/lib/locale";

/**
 * П19. Заголовки, описания, canonical и разметка для всех страниц витрины.
 *
 * Правила:
 * - title — до 60 символов вместе с « | {название сайта}»; собирается из непустых полей
 *   по порядку важности и режется с конца целыми полями, а последнее — по слову;
 * - description — до 160 символов, режется с конца целыми предложениями;
 * - название сайта — из настроек (поле «Название сайта»), пусто — домен из адреса сайта.
 *   В коде имени нет: домен и название ещё выбираются;
 * - canonical — на адрес без параметров (?sort, ?page, ?q, ?car ведут на чистый).
 */

export const titleMax = 60;
export const descriptionMax = 160;

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

export async function siteName(): Promise<string> {
  const settings = await getSettings().catch(() => null);
  const own = (settings as { siteName?: string } | null)?.siteName?.trim();
  if (own) return own;
  try { return new URL(siteUrl()).hostname.replace(/^www\./, ""); } catch { return ""; }
}

const clean = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();

/** Обрезка по слову без многоточия: заголовок не должен кончаться на «…». */
function cutWords(value: string, max: number): string {
  if (max <= 0) return "";
  if (value.length <= max) return value;
  const cut = value.slice(0, max + 1);
  const space = cut.lastIndexOf(" ");
  return (space > max * 0.5 ? cut.slice(0, space) : value.slice(0, max)).replace(/[\s,.;:–-]+$/, "");
}

/** Убирает слово, которое уже есть раньше в строке (марка в названии и в отдельном поле). */
function dedupeParts(parts: string[]): string[] {
  const out: string[] = [];
  for (const part of parts) {
    const joined = out.join(" ").toLowerCase();
    if (part && !joined.includes(part.toLowerCase())) out.push(part);
  }
  return out;
}

export function fitTitle(parts: unknown[], site: string, max = titleMax): string {
  const siteLabel = cutWords(clean(site), Math.max(0,max-4));
  const suffix = siteLabel ? ` | ${siteLabel}` : "";
  const budget = max - suffix.length;
  const fields = dedupeParts(parts.map(clean).filter(Boolean));
  while (fields.length > 1 && fields.join(" ").length > budget) fields.pop();
  const body = cutWords(fields.join(" "), budget);
  return body ? `${body}${suffix}` : siteLabel;
}

export function fitDescription(sentences: unknown[], max = descriptionMax): string {
  const list = sentences.map(clean).filter(Boolean).map((s) => (/[.!?]$/.test(s) ? s : `${s}.`));
  while (list.length > 1 && list.join(" ").length > max) list.pop();
  return cutWords(list.join(" "), max);
}

/** Keep the stock identifier when two physical parts have the same name/OEM. */
export function stockTitle(parts: unknown[], identifier: string, site: string): string {
  const siteLabel = cutWords(clean(site), 40);
  const suffix = siteLabel ? ` | ${siteLabel}` : "";
  const maxIdentity = Math.max(1,titleMax-suffix.length-4);
  const id = clean(identifier).slice(-maxIdentity);
  if (!id) return fitTitle(parts, site);
  const identity = ` ${id}`;
  const name = fitTitle(parts, "", Math.max(1, titleMax - suffix.length - identity.length));
  return `${name}${identity}${suffix}`;
}

/** OEM: слитно в title (A2124210912), с пробелами — как в каталоге — в тексте. */
export function compactOem(oem: string): string {
  return clean(oem).replace(/[\s.-]+/g, "").toUpperCase();
}

/** Preserve manufacturer formatting; format compact Mercedes OEMs for prose. */
export function spacedOem(oem: string): string {
  const compact = compactOem(oem);
  if (/^[A-Z]\d{10}$/.test(compact)) return compact.replace(/^([A-Z]\d{3})(\d{3})(\d{2})(\d{2})$/, "$1 $2 $3 $4");
  if (/^\d{10}$/.test(compact)) return compact.replace(/^(\d{3})(\d{3})(\d{2})(\d{2})$/, "$1 $2 $3 $4");
  return clean(oem);
}

export function absolute(path: string, lang: Locale = defaultLocale): string {
  return `${siteUrl()}${withLocale(path, lang)}`;
}

export type PageSeo = {
  title: string;
  description: string;
  /** Адрес без языка: «/products/…». Язык и домен добавляются здесь. */
  path: string;
  image?: string;
  noindex?: boolean;
  type?: "website" | "article";
};

export async function pageMetadata(seo: PageSeo): Promise<Metadata> {
  const { requestLocale } = await import("./request-locale");
  const { translatedPath } = await import("./translated-path");
  const lang = await requestLocale();
  const translated = await translatedPath(seo.path);
  const url = absolute(seo.path, lang);
  const image = seo.image ? (seo.image.startsWith("http") ? seo.image : `${siteUrl()}${seo.image}`) : undefined;
  return {
    title: { absolute: seo.title },
    description: seo.description,
    alternates: { canonical: url, languages: { ru: absolute(seo.path, "ru"), ...(translated ? { ro: absolute(seo.path, "ro") } : {}), "x-default": absolute(seo.path, "ru") } },
    robots: seo.noindex || (lang === "ro" && !translated) ? { index: false, follow: true } : undefined,
    openGraph: { title: seo.title, description: seo.description, url, type: seo.type ?? "website", locale: lang === "ro" ? "ro_MD" : "ru_RU", ...(image ? { images: [{ url: image }] } : {}) },
  };
}

/* ---------- Разметка schema.org ---------- */

export type Crumb = { name: string; path?: string };

export function breadcrumbLd(crumbs: Crumb[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem", position: index + 1, name: crumb.name,
      ...(crumb.path ? { item: absolute(crumb.path) } : {}),
    })),
  };
}

/** JSON для <script type="application/ld+json">: закрываем «</script>» внутри текста. */
export function ldJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/**
 * Магазин для Google: адрес и часы из настроек и ответов владельца (склад пн–пт 9–18, сб 9–14).
 * Домен .com не даёт сигнала страны — его дают адрес здесь, Google Business и местные ссылки.
 * Координат нет в данных — их не пишем.
 */
export async function storeLd() {
  const [settings, name] = await Promise.all([getSettings().catch(() => null), siteName()]);
  const address = clean(settings?.pickupAddress);
  const [locality, ...street] = address.split(",").map(clean);
  const phones = [settings?.phones?.pmr, settings?.phones?.moldova].map(clean).filter(Boolean);
  return {
    "@context": "https://schema.org",
    "@type": "AutoPartsStore",
    name,
    url: absolute("/"),
    ...(address ? { address: { "@type": "PostalAddress", streetAddress: street.join(", ") || address, addressLocality: locality, addressCountry: "MD" } } : {}),
    ...(phones.length ? { telephone: phones[0] } : {}),
    openingHoursSpecification: [
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: "09:00", closes: "18:00" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: "Saturday", opens: "09:00", closes: "14:00" },
    ],
    areaServed: ["Приднестровье", "Молдова"],
  };
}
