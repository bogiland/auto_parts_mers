import { ldJson } from "@/lib/seo";

/** П19. Разметка schema.org на странице. Пустое значение — ничего не выводим. */
export function JsonLd({ data }: { data: unknown }) {
  if (!data) return null;
  return <script dangerouslySetInnerHTML={{ __html: ldJson(data) }} type="application/ld+json" />;
}
