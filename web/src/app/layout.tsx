import type { Metadata } from "next";
import { cookies } from "next/headers";
import { requestLocale } from "@/lib/request-locale";
import { getSettings } from "@/lib/checkout-db";
import { LocaleProvider } from "@/components/layout/LocaleProvider";
import { roboto } from "./fonts";
import "./globals.css";
import { Suspense } from "react";
import { NavigationProgress } from "@/components/layout/NavigationProgress";
import { StoreSeed } from "@/components/layout/StoreSeed";
import { cartCookie, favoritesCookie, parseCart, parseFavorites } from "@/lib/store-cookies";

// П19: заголовок и описание задаёт каждая страница сама. Общего описания нет намеренно:
// раньше 276 страниц из 366 отдавали описание главной.
export const metadata: Metadata = {
  metadataBase: new URL((process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "")),
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // П10: корзина и избранное из кук — первый рендер сразу с закрашенными сердечками и счётчиками.
  const jar = await cookies();
  const cart = parseCart(jar.get(cartCookie)?.value);
  const favorites = parseFavorites(jar.get(favoritesCookie)?.value);
  const lang = await requestLocale();
  const settings = await getSettings();
  return <html lang={lang} className={roboto.variable}><body className="min-h-full pb-tabbar desktop:pb-0"><LocaleProvider lang={lang} rate={Number(settings.rates.mdl) || null}><StoreSeed cart={cart} favorites={favorites}><Suspense fallback={null}><NavigationProgress /></Suspense>{children}</StoreSeed></LocaleProvider></body></html>;
}
