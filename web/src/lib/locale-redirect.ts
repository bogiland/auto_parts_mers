import { permanentRedirect as nextPermanent, redirect as nextRedirect } from "next/navigation";

import { withLocale } from "@/lib/locale";

/** П19. Переходы на сервере — сразу на адрес с языком, без лишнего 301 через /catalog → /ru/catalog. */
export function redirect(href: string): never { return nextRedirect(withLocale(href)); }
export function permanentRedirect(href: string): never { return nextPermanent(withLocale(href)); }
