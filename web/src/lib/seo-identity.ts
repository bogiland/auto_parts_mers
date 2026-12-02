import "server-only";
import { createHash } from "node:crypto";
import { many } from "@/lib/db";
import { shared } from "@/lib/shared-cache";
import { notDemo } from "@/lib/demo";

export const shortIdentity = (id: string) => createHash("sha256").update(id).digest("hex").slice(0,8);
export async function productIdentity(part: { id: string; sku: string }): Promise<string> {
  const duplicates = await shared("seo-duplicate-skus", async () => new Set((await many<{ sku: string }>(`SELECT p.sku FROM catalog_products p WHERE p.hidden=0 AND p.sku IS NOT NULL AND ${notDemo("p")} GROUP BY p.sku HAVING COUNT(*)>1`)).map((row) => row.sku)));
  return duplicates.has(part.sku) ? `${part.sku}-${shortIdentity(part.id)}` : part.sku;
}
