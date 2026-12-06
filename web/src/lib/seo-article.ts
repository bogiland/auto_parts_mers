import "server-only";
import type { Article } from "@/lib/news";
import { absolute, fitDescription, fitTitle, pageMetadata, siteUrl } from "@/lib/seo";

export function articleDescription(body: string) {
  const text = body.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/^[#>*-]+\s*/gm, "").replace(/[*_`]/g, "");
  return fitDescription([text]);
}
export async function articleMetadata(article: Article, name: string) {
  const metadata = await pageMetadata({ path: `/news/${article.slug}`, title: fitTitle([article.title_ru], name), description: articleDescription(article.body_ru), image: article.image || undefined, type: "article" });
  return { ...metadata, openGraph: { ...metadata.openGraph, type: "article" as const, publishedTime: new Date(article.published_at).toISOString(), ...(article.updated_at ? { modifiedTime: new Date(article.updated_at).toISOString() } : {}) } };
}
export function articleLd(article: Article, name: string) {
  const url = absolute(`/news/${article.slug}`);
  return {
    "@context": "https://schema.org", "@type": "Article", "@id": `${url}#article`,
    headline: article.title_ru, description: articleDescription(article.body_ru),
    inLanguage: "ru", url, mainEntityOfPage: { "@type": "WebPage", "@id": url },
    datePublished: new Date(article.published_at).toISOString(),
    ...(article.updated_at ? { dateModified: new Date(article.updated_at).toISOString() } : {}),
    ...(article.image ? { image: [article.image.startsWith("http") ? article.image : `${siteUrl()}${article.image}`] } : {}),
    author: { "@type": "Organization", name, url: absolute("/") },
    publisher: { "@type": "Organization", name, url: absolute("/") },
  };
}
