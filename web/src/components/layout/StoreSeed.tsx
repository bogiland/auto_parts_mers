"use client";

// Клиентский компонент: передаёт сторам корзины и избранного то, что сервер прочитал из кук,
// — это «серверный снимок» useSyncExternalStore, по нему же идёт гидратация.
import { createContext, useMemo, type ReactNode } from "react";

import type { StoredCartItem } from "@/lib/store-cookies";

export type StoreSeedValue = { cart: StoredCartItem[]; favorites: string[] };
export const StoreSeedContext = createContext<StoreSeedValue | null>(null);

export function StoreSeed({ cart, favorites, children }: StoreSeedValue & { children: ReactNode }) {
  const value = useMemo(() => ({ cart, favorites }), [cart, favorites]);
  return <StoreSeedContext.Provider value={value}>{children}</StoreSeedContext.Provider>;
}
