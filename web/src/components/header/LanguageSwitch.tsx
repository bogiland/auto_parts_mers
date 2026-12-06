"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { stripLocale, withLocale } from "@/lib/locale";
export function LanguageSwitch() {
  const path = usePathname();
  const query = useSearchParams().toString();
  return <nav aria-label="Limba / Язык" className="flex shrink-0 items-center gap-2 text-body text-white">{(["ru", "ro"] as const).map((lang) => <Link aria-current={path.startsWith(`/${lang}`) ? "page" : undefined} className="rounded-ui px-2 py-1 hover:text-accent" href={`${withLocale(stripLocale(path), lang)}${query ? `?${query}` : ""}`} hrefLang={lang} key={lang}>{lang.toUpperCase()}</Link>)}</nav>;
}
