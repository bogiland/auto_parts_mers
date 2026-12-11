"use client";

// Клиентский компонент: обёртка над next/link, добавляет язык к внутренним адресам (П19).
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useParams } from "next/navigation";
import { useMemo, type ComponentProps } from "react";

import { defaultLocale, isActiveLocale, withLocale, type Locale } from "@/lib/locale";

export function useLocale(): Locale {
  const params = useParams<{ lang?: string }>();
  const lang = params?.lang ?? "";
  return isActiveLocale(lang) ? lang : defaultLocale;
}

type Props = ComponentProps<typeof NextLink>;

/**
 * П31: без предзагрузки по умолчанию. Страницы витрины динамические, и каждая видимая ссылка
 * раньше давала запрос к серверу сразу после загрузки (на карточке — 30+ запросов), отнимая
 * сеть и процессор телефона у первого экрана. Нужна предзагрузка — передать prefetch явно.
 */
export default function Link({ href, prefetch = false, ...props }: Props) {
  const lang = useLocale();
  const target = typeof href === "string" ? withLocale(href, lang)
    : href && typeof href === "object" && typeof href.pathname === "string" ? { ...href, pathname: withLocale(href.pathname, lang) }
    : href;
  return <NextLink href={target} prefetch={prefetch} {...props} />;
}

/** router.push/replace с языком. */
export function useLocaleRouter() {
  const router = useRouter();
  const lang = useLocale();
  return useMemo(() => ({
    ...router,
    push: (href: string, options?: Parameters<typeof router.push>[1]) => router.push(withLocale(href, lang), options),
    replace: (href: string, options?: Parameters<typeof router.replace>[1]) => router.replace(withLocale(href, lang), options),
  }), [router, lang]);
}
