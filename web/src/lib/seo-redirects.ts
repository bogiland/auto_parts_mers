import "server-only";
import { many } from "@/lib/db";
import { notDemo } from "@/lib/demo";
import { shared } from "@/lib/shared-cache";

/** Resolve public legacy product links before rendering so HTTP can be 301. */
export async function productDestination(alias: string): Promise<string | null> {
  const aliases = await shared("seo-product-aliases", async () => {
    const publicPart = `p.hidden=0 AND p.sku IS NOT NULL AND p.slug IS NOT NULL AND p.slug<>'' AND ${notDemo("p")}`;
    const rows = await many<{ alias: string; slug: string }>(`
      SELECT p.id AS alias,p.slug FROM catalog_products p WHERE ${publicPart}
      UNION ALL SELECT r.old_id,p.slug FROM product_redirects r JOIN catalog_products p ON p.id=r.product_id WHERE ${publicPart}
      UNION ALL SELECT h.slug,p.slug FROM product_slug_history h JOIN catalog_products p ON p.id=h.product_id WHERE ${publicPart}`);
    return new Map(rows.map((row) => [row.alias,row.slug]));
  });
  return aliases.get(alias) ?? null;
}
