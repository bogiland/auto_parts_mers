CREATE TABLE IF NOT EXISTS marketplace_listings (
  product_id text NOT NULL REFERENCES catalog_products(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('999','makler')),
  url text NOT NULL DEFAULT '',
  published_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  PRIMARY KEY(product_id,platform)
);
