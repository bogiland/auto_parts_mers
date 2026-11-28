import type { Metadata } from "next";
import { cookies } from "next/headers";
import { roboto } from "./fonts";
import "./globals.css";
import { Suspense } from "react";
import { NavigationProgress } from "@/components/layout/NavigationProgress";
import { StoreSeed } from "@/components/layout/StoreSeed";
import { cartCookie, favoritesCookie, parseCart, parseFavorites } from "@/lib/store-cookies";

export const metadata: Metadata = {
  title: "NAA.md — автозапчасти с разборки в Слободзее",
  description: "Б/у запчасти с разборки и новые расходники — Mercedes-Benz, Lexus, BMW, Toyota, Ford, Chevrolet. Слободзея, ПМР и Молдова.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // П10: корзина и избранное из кук — первый рендер сразу с закрашенными сердечками и счётчиками.
  const jar = await cookies();
  const cart = parseCart(jar.get(cartCookie)?.value);
  const favorites = parseFavorites(jar.get(favoritesCookie)?.value);
  return <html lang="ru" className={roboto.variable}><body className="min-h-full pb-tabbar desktop:pb-0"><StoreSeed cart={cart} favorites={favorites}><Suspense fallback={null}><NavigationProgress /></Suspense>{children}</StoreSeed></body></html>;
}
