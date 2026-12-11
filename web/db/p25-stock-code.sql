-- П25. Складской код детали и номер машины на площадке. Повторяемо: npm run db:migrate.
-- Совместимо со старыми записями: новые колонки пустые, затем заполняются только там, где пусто.
-- ID, артикулы NAA-…, адреса страниц, заказы и движения склада не меняются.

-- Номер машины на площадке («07»): выдаётся при заведении донора, старым — по дате заведения.
ALTER TABLE donors ADD COLUMN IF NOT EXISTS yard_no integer;
CREATE UNIQUE INDEX IF NOT EXISTS donors_yard_no_key ON donors (yard_no) WHERE yard_no IS NOT NULL;
WITH base AS (SELECT COALESCE(MAX(yard_no), 0) AS top FROM donors),
     fresh AS (SELECT id, row_number() OVER (ORDER BY created_at, id) AS rn FROM donors WHERE yard_no IS NULL)
UPDATE donors d SET yard_no = base.top + fresh.rn FROM fresh, base WHERE d.id = fresh.id;

-- Код на складе: хранится в верхнем регистре, уникален без учёта регистра.
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS stock_code text;
CREATE UNIQUE INDEX IF NOT EXISTS catalog_products_stock_code_key ON catalog_products (upper(stock_code)) WHERE stock_code IS NOT NULL;

-- Старым деталям — код по шаблону из настроек (по умолчанию {body}-{donor}-{n}), как в src/lib/stock-code.ts:
-- кузов донора латиницей, номер машины на площадке, номер детали с этой машины по дате заведения.
DO $$
DECLARE
  template text := COALESCE((SELECT NULLIF(value::jsonb #>> '{stockCode,template}', '') FROM settings WHERE id = 1), '{body}-{donor}-{n}');
  part record;
  body text;
  yard text;
  n integer;
  candidate text;
BEGIN
  FOR part IN
    SELECT p.id, p.donor_id, d.generation, d.model, d.make, d.yard_no
    FROM catalog_products p LEFT JOIN donors d ON d.id = p.donor_id
    WHERE p.stock_code IS NULL
    ORDER BY p.donor_id NULLS LAST, p.created_at NULLS FIRST, p.id
  LOOP
    IF part.donor_id IS NULL OR part.make IS NULL THEN
      body := 'N';
    ELSE
      body := COALESCE(
        NULLIF(left(regexp_replace(upper(COALESCE(part.generation, '')), '[^A-Z0-9]', '', 'g'), 8), ''),
        NULLIF(left(regexp_replace(upper(COALESCE(part.model, '')), '[^A-Z0-9]', '', 'g'), 8), ''),
        NULLIF(left(regexp_replace(upper(COALESCE(part.make, '')), '[^A-Z0-9]', '', 'g'), 8), ''),
        'X');
    END IF;
    yard := CASE WHEN part.yard_no IS NULL THEN '00' WHEN part.yard_no >= 10 THEN part.yard_no::text ELSE lpad(part.yard_no::text, 2, '0') END;
    SELECT COUNT(*) + 1 INTO n FROM catalog_products
      WHERE stock_code IS NOT NULL AND donor_id IS NOT DISTINCT FROM part.donor_id;
    LOOP
      candidate := upper(replace(replace(replace(template, '{body}', body), '{donor}', yard), '{n}', CASE WHEN n >= 100 THEN n::text ELSE lpad(n::text, 3, '0') END));
      EXIT WHEN NOT EXISTS (SELECT 1 FROM catalog_products WHERE upper(stock_code) = candidate);
      n := n + 1;
    END LOOP;
    UPDATE catalog_products SET stock_code = candidate WHERE id = part.id;
  END LOOP;
END $$;
