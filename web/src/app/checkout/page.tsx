import type { Metadata } from "next";
import { cookies } from "next/headers";
import { CheckoutPage, type CheckoutAccount } from "@/components/checkout/CheckoutPage";
import { SiteHeader } from "@/components/header/SiteHeader";
import { SiteFooter } from "@/components/layout/site-footer";
import { getCheckoutCatalog, getSettings } from "@/lib/checkout-db";
import { currentCustomer } from "@/lib/customer-auth";
import { listAddresses } from "@/lib/customer-db";
import { getLiveHomepage } from "@/lib/live-catalog";
import { cartCookie, parseCart } from "@/lib/store-cookies";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Оформление заказа — NAA.md", robots: { index: false, follow: false } };
export default async function Page() {
  // П10: всё, что нужно форме, — в первом ответе: настройки, детали из корзины (по куке), данные покупателя.
  const ids = parseCart((await cookies()).get(cartCookie)?.value).map((item) => item.id);
  const [homepage, settings, catalog, customer] = await Promise.all([getLiveHomepage(), getSettings(), ids.length ? getCheckoutCatalog({ ids }) : Promise.resolve([]), currentCustomer()]);
  const account: CheckoutAccount = customer ? { customer: { name: customer.name, surname: customer.surname, phone: customer.phone }, addresses: (await listAddresses(customer.id)).map(({ street, city, isDefault }) => ({ street, city, isDefault })) } : null;
  return <><SiteHeader hours={homepage.hours} phone={homepage.phone} /><CheckoutPage initialAccount={account} initialCatalog={catalog} initialSettings={settings} /><SiteFooter /></>;
}
