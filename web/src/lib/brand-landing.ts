import "server-only";
import { cache } from "react";
import { storefrontBrands, slugify } from "@/lib/reference-db";
import { many } from "@/lib/db";
import { notDemo } from "@/lib/demo";
import { inventoryText } from "@/lib/inventory-text";
export const stockedBrands = cache(async () => {
  const [brands, rows] = await Promise.all([storefrontBrands(), many<{ brand_id: string; count: string }>(`SELECT p.brand_id,COUNT(*) AS count FROM catalog_products p WHERE p.hidden=0 AND p.stock>0 AND p.sku IS NOT NULL AND ${notDemo("p")} GROUP BY p.brand_id`)]);
  return brands.map((brand) => ({ ...brand, slug: slugify(brand.name), count: Number(rows.find((row) => row.brand_id===brand.id)?.count ?? 0) }));
});
export const brandLanding = cache(async (slug: string) => {
  const brand = (await stockedBrands()).find((brand) => brand.slug===slug);
  return brand ? { ...brand, text: brand.seoText || await inventoryText(brand.name, { brandId: brand.id }) } : null;
});
