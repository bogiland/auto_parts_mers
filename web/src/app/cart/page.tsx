import type { Metadata } from "next";
import { cookies } from "next/headers";
import { CartPage } from "@/components/cart/CartPage";
import { SiteHeader } from "@/components/header/SiteHeader";
import { SiteFooter } from "@/components/layout/site-footer";
import { productsByIds } from "@/lib/catalog-sql";
import { getLiveHomepage } from "@/lib/live-catalog";
import { cartCookie, parseCart } from "@/lib/store-cookies";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Корзина — NAA.md",
  robots: { index: false, follow: false },
};

export default async function Page() {
  // П10: корзина берёт только свои детали — по копии корзины в куке, одним запросом. Раньше в HTML
  // уходил весь склад (856 КБ на 1000 деталей). Склад идёт последним и вытесняет стартовые дубли.
  const ids = parseCart((await cookies()).get(cartCookie)?.value).map((item) => item.id);
  const [homepage, stock] = await Promise.all([getLiveHomepage(), productsByIds(ids)]);
  const wanted = new Set(ids);
  const starters = [...homepage.popularProducts, ...homepage.recommendedProducts].filter((product) => wanted.has(product.id));
  const products = [...new Map([...starters, ...stock].map((product) => [product.id, product])).values()];
  return <><SiteHeader hours={homepage.hours} phone={homepage.phone} /><CartPage products={products} /><SiteFooter /></>;
}
