import Image from "next/image";

import { AdImpression, AdPreview } from "@/components/ads/AdClient";
import { liveBanner } from "@/lib/advertising";

type Slot = "home" | "catalog" | "article" | "footer" | "product";

/**
 * Рекламное место (П10). Баннер приходит в первом ответе сервера — раньше каждое место после загрузки
 * отдельно спрашивало /api/ads, и на странице каталога таких запросов было два-четыре. Список действующих
 * баннеров общий для всех страниц и читается один раз на версию витрины. Показ засчитывается, когда
 * баннер виден на экране; предпросмотр для владельца (?preview_ad=) по-прежнему работает в браузере.
 */
export async function AdSlot({ slot }: { slot: Slot }) {
  const banner = await liveBanner(slot);
  if (!banner) return <AdPreview slot={slot} />;
  return <AdImpression id={banner.id}>
    <p className="text-meta text-ink-2">Реклама</p>
    <a aria-label={`Реклама: ${banner.advertiser}`} href={`/api/ads/${banner.id}`} rel="sponsored noopener noreferrer" target="_blank">
      <span className={`relative block overflow-hidden rounded-ui ${slot === "footer" ? "aspect-[1336/120]" : "aspect-[1064/160]"}`}><Image alt={banner.advertiser} className="object-contain" fill sizes="100vw" src={banner.image} /></span>
    </a>
  </AdImpression>;
}
