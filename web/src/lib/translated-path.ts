import "server-only";
import { one } from "./db";
/** Conservative until each page family has complete Romanian copy. */
export async function translatedPath(path: string): Promise<boolean> {
  const product = /^\/products\/([^/]+)$/.exec(path);
  if (product) return Boolean(await one("SELECT id FROM catalog_products WHERE (slug=$1 OR id=$1) AND hidden=0 AND trim(coalesce(name_ro,''))<>''", [product[1]]));
  const body = /^\/catalog\/legkovye\/([^/]+)\/([^/]+)(?:\/([^/]+))?$/.exec(path);
  if (body) {
    const donor = await one("SELECT id FROM donors WHERE visible=1 AND lower(regexp_replace(make,'[^a-zA-Z0-9]+','-','g'))=$1 AND lower(regexp_replace(generation,'[^a-zA-Z0-9]+','-','g'))=$2 LIMIT 1", [body[1], body[2]]);
    if (!donor) return false;
    return !body[3] || Boolean(await one("SELECT id FROM ref_categories WHERE slug=$1 AND visible=1 AND trim(name_ro)<>''", [body[3]]));
  }
  return false;
}
