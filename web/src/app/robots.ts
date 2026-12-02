import type { MetadataRoute } from "next";
import { activeLocales } from "@/lib/locale";
import { siteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const privatePaths = ["/cart", "/checkout", "/favorites", "/account", "/login", "/register", "/search", "/order/", "/receipt/", "/ad-report/"];
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: [
      "/admin", "/api", ...privatePaths,
      ...activeLocales.flatMap((lang) => privatePaths.map((path) => `/${lang}${path}`)),
      "/*?*sort=", "/*?*page=", "/*?*q=",
    ] }],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
