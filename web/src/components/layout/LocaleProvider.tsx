"use client";
import { createContext, useContext, useCallback, type ReactNode } from "react";
import type { Locale } from "@/lib/locale";
import { formatPrice } from "@/lib/money";
const Context = createContext<{ lang: Locale; rate: number | null }>({ lang: "ru", rate: null });
export function LocaleProvider({ lang, rate, children }: { lang: Locale; rate: number | null; children: ReactNode }) {
  return <Context.Provider value={{ lang, rate }}>{children}</Context.Provider>;
}
export function usePrice() {
  const { lang, rate } = useContext(Context);
  return useCallback((value: number | null | undefined) => formatPrice(value, lang, rate), [lang, rate]);
}
