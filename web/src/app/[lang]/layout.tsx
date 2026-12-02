import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import { isActiveLocale } from "@/lib/locale";
import { siteName, siteUrl } from "@/lib/seo";

/**
 * Canonical по умолчанию — адрес страницы без параметров: ?sort, ?page, ?q, ?car и метки
 * рекламы ведут на чистый адрес. Страница со своим canonical (деталь, донор) его перекрывает.
 */
export async function generateMetadata(): Promise<Metadata> {
  const path = (await headers()).get("x-naa-path") ?? "/ru";
  const url = `${siteUrl()}${path}`;
  const name = await siteName();
  return { title: { template: `%s | ${name}`, default: name }, alternates: { canonical: url, languages: { ru: url } }, openGraph: { siteName: name, locale: "ru_RU", url } };
}

/**
 * П19. Все страницы витрины живут под /ru/… (позже /ro/…). Язык без перевода — 404,
 * а не русская страница под чужим адресом.
 */
export default async function LangLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isActiveLocale(lang)) notFound();
  return children;
}
