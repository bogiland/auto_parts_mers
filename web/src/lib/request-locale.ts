import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import type { Locale } from "./locale";
export const requestLocale = cache(async (): Promise<Locale> => {
  try { return (await headers()).get("x-naa-path")?.match(/^\/ro(?:\/|$)/) ? "ro" : "ru"; }
  catch { return "ru"; } // CLI seeds and sitemap have no language-prefixed request.
});
