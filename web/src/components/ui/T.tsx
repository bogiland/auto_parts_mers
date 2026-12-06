"use client";
import { useLocale } from "./LocaleLink";
import { translate } from "@/lib/dictionaries";
export function useT() { const lang = useLocale(); return (text: string) => translate(lang, text); }
export function T({ text }: { text: string }) { return translate(useLocale(), text); }
