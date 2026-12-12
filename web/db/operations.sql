CREATE TABLE IF NOT EXISTS crm_clients (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, phone text UNIQUE NOT NULL, name text NOT NULL DEFAULT '',
 email text NOT NULL DEFAULT '', kind text NOT NULL DEFAULT 'private' CHECK(kind IN ('private','sto','reseller')),
 discount integer NOT NULL DEFAULT 0 CHECK(discount BETWEEN 0 AND 100), tags text NOT NULL DEFAULT '',
 notes text NOT NULL DEFAULT '', vehicles text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS crm_cases (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, client_id integer NOT NULL REFERENCES crm_clients(id),
 need text NOT NULL, source text NOT NULL, stage text NOT NULL DEFAULT 'new' CHECK(stage IN ('new','working','offered','waiting','issued','refused')),
 refusal text NOT NULL DEFAULT '', owner_id integer REFERENCES staff_users(id) ON DELETE SET NULL,
 order_id integer REFERENCES orders(id) ON DELETE SET NULL, inquiry_id integer REFERENCES inquiries(id) ON DELETE SET NULL,
 updated_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(), version integer NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS crm_phone_aliases(phone text PRIMARY KEY,client_id integer NOT NULL REFERENCES crm_clients(id));
CREATE UNIQUE INDEX IF NOT EXISTS crm_case_order ON crm_cases(order_id) WHERE order_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS crm_case_inquiry ON crm_cases(inquiry_id) WHERE inquiry_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS crm_events (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, client_id integer NOT NULL REFERENCES crm_clients(id),
 case_id integer REFERENCES crm_cases(id), actor text NOT NULL, title text NOT NULL, detail text NOT NULL DEFAULT '', at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS crm_tasks (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, case_id integer NOT NULL REFERENCES crm_cases(id),
 owner_id integer NOT NULL REFERENCES staff_users(id), title text NOT NULL, due_at timestamptz NOT NULL,
 done boolean NOT NULL DEFAULT false, reminded boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crm_task_due ON crm_tasks(due_at) WHERE NOT done;
CREATE TABLE IF NOT EXISTS crm_waits (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, case_id integer NOT NULL REFERENCES crm_cases(id),
 query text NOT NULL, category_id text, donor_id text, notified_product text, active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS operations_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, kind text NOT NULL, entity_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), processed_at timestamptz
);
CREATE TABLE IF NOT EXISTS telegram_links (
 staff_id integer PRIMARY KEY REFERENCES staff_users(id) ON DELETE CASCADE, user_id text UNIQUE NOT NULL, chat_id text UNIQUE NOT NULL,
 pending jsonb, linked_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS telegram_invites (
 token_hash text PRIMARY KEY, staff_id integer NOT NULL REFERENCES staff_users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL, used_at timestamptz
);
CREATE TABLE IF NOT EXISTS telegram_updates (
 id bigint PRIMARY KEY, payload jsonb NOT NULL, processed_at timestamptz, error text, attempts integer NOT NULL DEFAULT 0,
 next_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS telegram_messages (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, chat_id text NOT NULL, message_id integer NOT NULL,
 kind text NOT NULL, entity_id text NOT NULL, UNIQUE(chat_id,message_id)
);
CREATE TABLE IF NOT EXISTS telegram_outbox (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, dedupe text UNIQUE NOT NULL, method text NOT NULL, payload jsonb NOT NULL,
 kind text, entity_id text, attempts integer NOT NULL DEFAULT 0, next_at timestamptz NOT NULL DEFAULT now(), sent_at timestamptz, error text
);
CREATE INDEX IF NOT EXISTS telegram_outbox_pending ON telegram_outbox(next_at) WHERE sent_at IS NULL;
CREATE TABLE IF NOT EXISTS telegram_state (key text PRIMARY KEY, value text NOT NULL);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_cost_agreed boolean;
ALTER TABLE telegram_links ADD COLUMN IF NOT EXISTS username text;
ALTER TABLE telegram_links ADD COLUMN IF NOT EXISTS notify_orders boolean NOT NULL DEFAULT true;
ALTER TABLE telegram_links ADD COLUMN IF NOT EXISTS notify_inquiries boolean NOT NULL DEFAULT true;
ALTER TABLE telegram_links ADD COLUMN IF NOT EXISTS notify_tasks boolean NOT NULL DEFAULT true;
ALTER TABLE telegram_links ADD COLUMN IF NOT EXISTS notify_stock boolean NOT NULL DEFAULT true;
ALTER TABLE crm_clients ADD COLUMN IF NOT EXISTS telegram_username text NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS vacancies (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, title text NOT NULL, description text NOT NULL DEFAULT '', schedule text NOT NULL DEFAULT '', location text NOT NULL DEFAULT '', image text NOT NULL DEFAULT '', is_open boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS vacancy_applications (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, vacancy_id integer REFERENCES vacancies(id), vacancy_title text NOT NULL, name text NOT NULL, phone text NOT NULL, messenger text NOT NULL DEFAULT '', about text NOT NULL DEFAULT '', stage text NOT NULL DEFAULT 'new' CHECK(stage IN ('new','contacted','interview','hired','refused')), notes text NOT NULL DEFAULT '', task text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS news_articles (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, slug text NOT NULL UNIQUE, title_ru text NOT NULL, title_ro text NOT NULL DEFAULT '', body_ru text NOT NULL, body_ro text NOT NULL DEFAULT '', image text NOT NULL DEFAULT '', topic text NOT NULL, published boolean NOT NULL DEFAULT false, published_at timestamptz NOT NULL DEFAULT now(), product_ids text[] NOT NULL DEFAULT '{}');
ALTER TABLE news_articles ADD COLUMN IF NOT EXISTS inline_image text NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS product_reviews (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, product_id text NOT NULL DEFAULT '', name text NOT NULL, phone text NOT NULL, rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5), body text NOT NULL, photo text NOT NULL DEFAULT '', reply text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','hidden')), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(product_id,phone));
CREATE TABLE IF NOT EXISTS ad_banners (id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, advertiser text NOT NULL, phone text NOT NULL, image text NOT NULL, url text NOT NULL, placement text NOT NULL CHECK(placement IN ('catalog','article','footer','product')), start_at timestamptz NOT NULL, end_at timestamptz NOT NULL, price_mdl integer NOT NULL DEFAULT 0 CHECK(price_mdl>=0), enabled boolean NOT NULL DEFAULT false, report_token text NOT NULL UNIQUE, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS ad_events (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,banner_id integer NOT NULL REFERENCES ad_banners(id) ON DELETE CASCADE,kind text NOT NULL CHECK(kind IN ('view','click')),created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS ad_events_banner ON ad_events(banner_id,created_at);
CREATE TABLE IF NOT EXISTS search_misses (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 query text NOT NULL,
 vehicle text NOT NULL DEFAULT '',
 requested_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS search_misses_requested ON search_misses(requested_at DESC);
CREATE TABLE IF NOT EXISTS ad_slot_settings (placement text PRIMARY KEY CHECK(placement IN ('catalog','article','footer','product')), price_mdl integer CHECK(price_mdl IS NULL OR price_mdl>=0));
ALTER TABLE ad_banners DROP CONSTRAINT IF EXISTS ad_banners_placement_check;
ALTER TABLE ad_banners ADD CONSTRAINT ad_banners_placement_check CHECK (placement IN ('home','catalog','article','footer','product'));
ALTER TABLE ad_slot_settings DROP CONSTRAINT IF EXISTS ad_slot_settings_placement_check;
ALTER TABLE ad_slot_settings ADD CONSTRAINT ad_slot_settings_placement_check CHECK (placement IN ('home','catalog','article','footer','product'));

CREATE OR REPLACE FUNCTION crm_phone(raw text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE WHEN regexp_replace(raw,'\D','','g') LIKE '373%' THEN '+' || regexp_replace(regexp_replace(raw,'\D','','g'),'^3730','373')
 WHEN raw LIKE '+%' THEN '+' || regexp_replace(raw,'\D','','g') ELSE '+373' || regexp_replace(regexp_replace(raw,'\D','','g'),'^0+','') END
$$;
-- П14: обращение → предложение → заказ. Колонки нужны до функции ниже: она уже пишет в них.
-- product_ids — детали, выбранные в обращении (с сайта приходит одна, оператор добавляет свои);
-- orders.crm_case_id — из какого обращения создан заказ (ссылка в обе стороны вместе с crm_cases.order_id).
ALTER TABLE crm_cases ADD COLUMN IF NOT EXISTS product_ids text[] NOT NULL DEFAULT '{}';
ALTER TABLE crm_cases ADD COLUMN IF NOT EXISTS offer_text text NOT NULL DEFAULT '';
ALTER TABLE crm_cases ADD COLUMN IF NOT EXISTS offer_prepared_at timestamptz;
ALTER TABLE crm_cases ADD COLUMN IF NOT EXISTS offer_sent_at timestamptz;
ALTER TABLE crm_cases ADD COLUMN IF NOT EXISTS offer_channel text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS crm_case_id integer REFERENCES crm_cases(id) ON DELETE SET NULL;
CREATE OR REPLACE FUNCTION crm_capture() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE cid integer; caseid integer; label text; src text; target integer;
BEGIN
 IF TG_TABLE_NAME='orders' THEN label := 'Заказ № ' || (NEW.id+1000); src := NEW.source; ELSE
   -- Оператор видит в карточке всё сразу: деталь, номер, донора и машину клиента. У старых заявок этих полей нет — останется прежний текст.
   label:=concat_ws(' · ', NULLIF(NEW.part,''), 'OEM ' || NULLIF(to_jsonb(NEW)->>'oem',''), 'ID ' || NULLIF(to_jsonb(NEW)->>'product_id',''), 'с машины ' || NULLIF(to_jsonb(NEW)->>'donor',''), 'машина клиента: ' || NULLIF(NEW.vehicle,''), 'искали: ' || NULLIF(NULLIF(to_jsonb(NEW)->>'search_query',''),NEW.part)); src:=NEW.source; END IF;
 SELECT client_id INTO cid FROM crm_phone_aliases WHERE phone=crm_phone(NEW.phone);
 IF cid IS NULL THEN INSERT INTO crm_clients(phone,name) VALUES(crm_phone(NEW.phone),CASE WHEN TG_TABLE_NAME='orders' THEN to_jsonb(NEW)->>'name' ELSE '' END)
 ON CONFLICT(phone) DO UPDATE SET name=CASE WHEN crm_clients.name='' THEN EXCLUDED.name ELSE crm_clients.name END RETURNING id INTO cid;
 END IF;
 IF TG_TABLE_NAME='orders' THEN
   -- П14: заказ, созданный из обращения, привязывается именно к нему, а не к последнему открытому.
   target := NULLIF(to_jsonb(NEW)->>'crm_case_id','')::integer;
   IF target IS NOT NULL AND EXISTS(SELECT 1 FROM crm_cases WHERE id=target) THEN
     caseid := target; SELECT client_id INTO cid FROM crm_cases WHERE id=target;
     UPDATE crm_cases SET order_id=NEW.id,updated_at=now() WHERE id=caseid AND order_id IS DISTINCT FROM NEW.id;
   ELSE SELECT id INTO caseid FROM crm_cases WHERE order_id=NEW.id; END IF;
 ELSE SELECT id INTO caseid FROM crm_cases WHERE inquiry_id=NEW.id; END IF;
 IF caseid IS NULL THEN
   SELECT id INTO caseid FROM crm_cases WHERE client_id=cid AND stage NOT IN ('issued','refused') AND
    CASE WHEN TG_TABLE_NAME='orders' THEN order_id IS NULL ELSE inquiry_id IS NULL END
    AND (src NOT IN ('buyout','service') OR source=src) ORDER BY updated_at DESC LIMIT 1 FOR UPDATE;
   IF caseid IS NULL THEN INSERT INTO crm_cases(client_id,need,source) VALUES(cid,label,src) RETURNING id INTO caseid; END IF;
   IF TG_TABLE_NAME='orders' THEN UPDATE crm_cases SET order_id=NEW.id,updated_at=now() WHERE id=caseid;
   ELSE UPDATE crm_cases SET inquiry_id=NEW.id,updated_at=now(),
     -- П14: деталь из заявки «Узнать цену» сразу выбрана в обращении: оператор её не ищет заново.
     product_ids=CASE WHEN NULLIF(to_jsonb(NEW)->>'product_id','') IS NULL OR (to_jsonb(NEW)->>'product_id')=ANY(product_ids) THEN product_ids ELSE product_ids || (to_jsonb(NEW)->>'product_id') END
     WHERE id=caseid; END IF;
 END IF;
 IF TG_OP='INSERT' OR (TG_TABLE_NAME='orders' AND to_jsonb(OLD)->>'status' IS DISTINCT FROM to_jsonb(NEW)->>'status') THEN
   INSERT INTO crm_events(client_id,case_id,actor,title,detail) VALUES(cid,caseid,'Система',label,COALESCE(to_jsonb(NEW)->>'status','new'));
   INSERT INTO operations_events(kind,entity_id) VALUES(TG_TABLE_NAME,NEW.id::text);
 END IF;
 IF TG_TABLE_NAME='orders' AND to_jsonb(NEW)->>'status'='issued' THEN
  UPDATE crm_cases SET stage='issued',version=version+1,updated_at=now() WHERE id=caseid AND stage<>'issued';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS orders_crm ON orders;
CREATE TRIGGER orders_crm AFTER INSERT OR UPDATE OF status ON orders FOR EACH ROW EXECUTE FUNCTION crm_capture();
DROP TRIGGER IF EXISTS inquiries_crm ON inquiries;
CREATE TRIGGER inquiries_crm AFTER INSERT OR UPDATE OF status ON inquiries FOR EACH ROW EXECUTE FUNCTION crm_capture();
CREATE OR REPLACE FUNCTION stock_capture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 UPDATE part_offers SET stock=NEW.stock,price_mdl=NEW.price_mdl WHERE product_id=NEW.id AND supplier='own';
 IF NEW.stock>0 AND NEW.hidden=0 AND (TG_OP='INSERT' OR OLD.stock=0) THEN INSERT INTO operations_events(kind,entity_id) VALUES('stock',NEW.id); END IF; RETURN NEW; END $$;
DROP TRIGGER IF EXISTS stock_crm ON catalog_products;
CREATE TRIGGER stock_crm AFTER INSERT OR UPDATE OF stock ON catalog_products FOR EACH ROW EXECUTE FUNCTION stock_capture();
UPDATE orders SET status=status WHERE NOT EXISTS(SELECT 1 FROM crm_cases WHERE order_id=orders.id);
UPDATE inquiries SET status=status WHERE NOT EXISTS(SELECT 1 FROM crm_cases WHERE inquiry_id=inquiries.id);

-- П10: версия общих данных витрины. Сайт держит в памяти настройки, категории, рейтинги, баннеры и
-- справочники и перечитывает их, только когда версия выросла. Версию поднимает триггер на любое
-- изменение этих таблиц — из админки, Telegram-бота, импорта или ручного SQL, — поэтому кэш
-- не может пропустить правку. Заказы, сессии, журнал и показы рекламы сюда не входят.
CREATE TABLE IF NOT EXISTS cache_versions (
  key text PRIMARY KEY,
  version bigint NOT NULL DEFAULT 0
);
INSERT INTO cache_versions (key) VALUES ('storefront') ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION bump_storefront_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE cache_versions SET version = version + 1 WHERE key = 'storefront';
  RETURN NULL;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['settings','catalog_products','part_offers','ref_categories','ref_category_redirects','ref_part_types',
    'ref_makes','ref_models','ref_generations','ref_brands','donors','site_pages','product_redirects','ref_attr_templates',
    'part_fitments','ref_related_categories','news_articles','product_reviews','ad_banners','ad_slot_settings','vacancies'] LOOP
    IF to_regclass(t) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS storefront_version ON %I', t);
      EXECUTE format('CREATE TRIGGER storefront_version AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON %I FOR EACH STATEMENT EXECUTE FUNCTION bump_storefront_version()', t);
    END IF;
  END LOOP;
END $$;

-- П11: поиск по подстроке в заказах и CRM. ILIKE '%…%' без индекса читает таблицу целиком;
-- trigram-индексы (pg_trgm) находят совпадения по индексу. pg_trgm — доверенное расширение
-- (PostgreSQL 13+), его может включить владелец базы без прав суперпользователя.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
-- Класс операторов берётся из схемы, где установлено расширение (на Supabase это schema extensions).
DO $$
DECLARE ext text;
BEGIN
  SELECT n.nspname INTO ext FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace WHERE e.extname = 'pg_trgm';
  EXECUTE format('CREATE INDEX IF NOT EXISTS orders_name_trgm ON orders USING gin (name %I.gin_trgm_ops)', ext);
  EXECUTE format('CREATE INDEX IF NOT EXISTS orders_phone_trgm ON orders USING gin (phone %I.gin_trgm_ops)', ext);
  EXECUTE format('CREATE INDEX IF NOT EXISTS order_items_name_trgm ON order_items USING gin (name %I.gin_trgm_ops)', ext);
  EXECUTE format('CREATE INDEX IF NOT EXISTS crm_clients_name_trgm ON crm_clients USING gin (name %I.gin_trgm_ops)', ext);
  EXECUTE format('CREATE INDEX IF NOT EXISTS crm_clients_phone_trgm ON crm_clients USING gin (phone %I.gin_trgm_ops)', ext);
  EXECUTE format('CREATE INDEX IF NOT EXISTS crm_clients_tags_trgm ON crm_clients USING gin (tags %I.gin_trgm_ops)', ext);
END $$;

-- П12 · деньги. Каждый рубль, вошедший и вышедший, — отдельная строка.
-- Расход хранит сумму в руб. ПМР И исходную сумму, валюту и курс на дату ввода:
-- смена курса в настройках прошлые расходы не пересчитывает. Правка не перезаписывает
-- молча — в expense_history остаётся снимок «до» и «после», кто и когда.
CREATE TABLE IF NOT EXISTS expenses (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  category text NOT NULL CHECK (category IN ('donor_purchase','donor_delivery','dismantling','supplies','rent','ads','other')),
  amount_rub integer NOT NULL CHECK (amount_rub >= 0),
  amount numeric(14,2) NOT NULL CHECK (amount >= 0),
  currency text NOT NULL CHECK (currency IN ('RUB','USD','EUR','MDL')),
  rate numeric(12,4) NOT NULL CHECK (rate > 0),
  spent_on date NOT NULL,
  donor_id text REFERENCES donors (id) ON DELETE SET NULL,
  note text NOT NULL DEFAULT '',
  voided boolean NOT NULL DEFAULT false,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS expenses_spent ON expenses (spent_on DESC, id DESC);
CREATE INDEX IF NOT EXISTS expenses_donor ON expenses (donor_id) WHERE donor_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS expense_history (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  expense_id integer NOT NULL REFERENCES expenses (id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('created','edited','voided')),
  snapshot jsonb NOT NULL,
  actor_name text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS expense_history_expense ON expense_history (expense_id, id);

-- Поступления и возвраты денег. Сумма со знаком: продажа «+», возврат и отмена продажи «−».
-- Отмена — обратная строка со ссылкой reverses_id, исходная строка не удаляется и не меняется.
CREATE TABLE IF NOT EXISTS money_entries (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('order_sale','order_delivery','offline_sale','offline_undo','refund')),
  amount_rub integer NOT NULL,
  order_id integer REFERENCES orders (id) ON DELETE SET NULL,
  product_id text,
  stock_move_id integer,
  return_id integer,
  reverses_id bigint REFERENCES money_entries (id),
  actor_name text NOT NULL,
  note text NOT NULL DEFAULT '',
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS money_entries_at ON money_entries (at DESC, id DESC);
CREATE INDEX IF NOT EXISTS money_entries_product ON money_entries (product_id) WHERE product_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS money_entries_order ON money_entries (order_id) WHERE order_id IS NOT NULL;
-- Защита от двойного поступления: одна строка выручки на позицию заказа, одна — на доставку,
-- одна — на офлайн-продажу, одна отмена на строку, один возврат на решение по возврату.
CREATE UNIQUE INDEX IF NOT EXISTS money_order_sale_once ON money_entries (order_id, product_id) WHERE kind = 'order_sale';
CREATE UNIQUE INDEX IF NOT EXISTS money_order_delivery_once ON money_entries (order_id) WHERE kind = 'order_delivery';
CREATE UNIQUE INDEX IF NOT EXISTS money_offline_once ON money_entries (stock_move_id) WHERE kind = 'offline_sale';
CREATE UNIQUE INDEX IF NOT EXISTS money_reverse_once ON money_entries (reverses_id) WHERE reverses_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS money_return_once ON money_entries (return_id) WHERE return_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS money_order_refund_once ON money_entries (order_id, COALESCE(product_id, '')) WHERE kind = 'refund' AND return_id IS NULL;

-- Старые записи: выданные (и потом возвращённые) заказы получают строки выручки на дату выдачи,
-- возвращённые — строку возврата на дату возврата, решения по возврату с суммой — свою строку.
-- Повторный прогон ничего не дублирует (уникальные индексы выше + ON CONFLICT DO NOTHING).
-- Старые офлайн-продажи не переносятся: цена продажи тогда не записывалась (см. отчёт П12).
INSERT INTO money_entries (kind, amount_rub, order_id, product_id, actor_name, note, at)
  SELECT 'order_sale', i.unit_price_mdl * i.quantity, o.id, i.product_id, 'перенос П12', 'Выдача заказа (перенесено из старых записей)', COALESCE(o.issued_at, o.created_at)::timestamptz
  FROM orders o JOIN order_items i ON i.order_id = o.id
  WHERE o.status IN ('issued', 'returned') AND o.issued_at IS NOT NULL
  ON CONFLICT DO NOTHING;
INSERT INTO money_entries (kind, amount_rub, order_id, actor_name, note, at)
  SELECT 'order_delivery', o.delivery_cost_mdl, o.id, 'перенос П12', 'Доставка (перенесено из старых записей)', o.issued_at::timestamptz
  FROM orders o WHERE o.status IN ('issued', 'returned') AND o.issued_at IS NOT NULL AND o.delivery_cost_mdl > 0
  ON CONFLICT DO NOTHING;
INSERT INTO money_entries (kind, amount_rub, order_id, return_id, product_id, actor_name, note, at)
  SELECT 'refund', -r.amount_mdl, r.order_id, r.id, r.product_id, 'перенос П12', 'Возврат по решению (перенесено из старых записей)', r.at::timestamptz
  FROM order_returns r JOIN orders o ON o.id = r.order_id
  WHERE r.amount_mdl > 0 AND o.issued_at IS NOT NULL
  ON CONFLICT DO NOTHING;
INSERT INTO money_entries (kind, amount_rub, order_id, actor_name, note, at)
  SELECT 'refund', -(sales.total + COALESCE(refunds.total, 0)), o.id, 'перенос П12', 'Возврат заказа (перенесено из старых записей)',
    COALESCE((SELECT MAX(h.at) FROM order_status_history h WHERE h.order_id = o.id AND h.to_status = 'returned'), o.issued_at)::timestamptz
  FROM orders o
  JOIN LATERAL (SELECT COALESCE(SUM(amount_rub), 0) AS total FROM money_entries m WHERE m.order_id = o.id AND m.kind IN ('order_sale','order_delivery')) sales ON true
  LEFT JOIN LATERAL (SELECT SUM(amount_rub) AS total FROM money_entries m WHERE m.order_id = o.id AND m.kind = 'refund') refunds ON true
  WHERE o.status = 'returned' AND o.issued_at IS NOT NULL AND sales.total + COALESCE(refunds.total, 0) > 0
  ON CONFLICT DO NOTHING;

-- П13 · доставка без тарифов по зонам: оператор после разговора пишет способ, стоимость, дату и время.
-- message_sent_at — когда оператор подтвердил, что сообщение клиенту отправлено (само открытие Viber этого не значит).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_way text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_at text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS message_sent_at text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS message_sent_status text;
-- Самовывоз — доставка 0 без вопроса: у старых заказов самовывоза стоимость считается согласованной.
UPDATE orders SET delivery_cost_agreed = true WHERE delivery_method = 'pickup' AND delivery_cost_agreed IS NULL AND delivery_cost_mdl = 0;

-- П14 · ссылки «обращение ↔ заказ» и детали обращения для старых записей.
UPDATE orders o SET crm_case_id = k.id FROM crm_cases k WHERE k.order_id = o.id AND o.crm_case_id IS NULL;
UPDATE crm_cases k SET product_ids = ARRAY[i.product_id] FROM inquiries i
  WHERE i.id = k.inquiry_id AND NULLIF(i.product_id, '') IS NOT NULL AND k.product_ids = '{}';
-- Старое «Предложение отправлено» ставилось уже при подготовке текста. Время отправки у таких
-- записей неизвестно: offer_sent_at остаётся пустым, этап не трогаем.
CREATE INDEX IF NOT EXISTS crm_cases_open ON crm_cases (stage, updated_at) WHERE stage NOT IN ('issued','refused');

-- П15 · род типа детали для названия: «Зеркало левое», «Фара левая», «Фонарь левый».
-- NULL — род угадывается по названию (старые типы); владелец может поправить в справочнике.
ALTER TABLE ref_part_types ADD COLUMN IF NOT EXISTS gender text;
ALTER TABLE ref_part_types DROP CONSTRAINT IF EXISTS ref_part_types_gender_check;
ALTER TABLE ref_part_types ADD CONSTRAINT ref_part_types_gender_check CHECK (gender IS NULL OR gender IN ('m','f','n','pl'));

-- П15 · цена детали в любой валюте: price_mdl остаётся ценой в руб. ПМР (по ней продаёт сайт),
-- рядом — как её ввели: исходная сумма, валюта и курс. История цены — отдельной таблицей.
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS price_amount numeric(14,2);
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS price_currency text;
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS price_rate numeric(12,4);
CREATE TABLE IF NOT EXISTS part_price_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id text NOT NULL,
  price_rub integer,
  amount numeric(14,2),
  currency text NOT NULL DEFAULT 'RUB' CHECK (currency IN ('RUB','USD','EUR','MDL')),
  rate numeric(12,4),
  actor_name text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS part_price_history_product ON part_price_history (product_id, at DESC);
-- Офлайн-продажа тоже может быть в валюте: сумма в руб. ПМР в amount_rub, исходная — рядом.
ALTER TABLE money_entries ADD COLUMN IF NOT EXISTS amount numeric(14,2);
ALTER TABLE money_entries ADD COLUMN IF NOT EXISTS currency text;
ALTER TABLE money_entries ADD COLUMN IF NOT EXISTS rate numeric(12,4);

-- П16 · статья: подпись к фото в тексте и связанная машина-донор (выбираются поиском, а не вводом ID).
ALTER TABLE news_articles ADD COLUMN IF NOT EXISTS inline_caption text NOT NULL DEFAULT '';
ALTER TABLE news_articles ADD COLUMN IF NOT EXISTS donor_id text;
-- П16 · вакансия по полям: чем занимается, требования, что даём, зарплата (сумма, вилка или «на собеседовании»),
-- как откликнуться. Старые вакансии сохраняют текст в description — он показывается, пока поля пусты.
ALTER TABLE vacancies ADD COLUMN IF NOT EXISTS duties text NOT NULL DEFAULT '';
ALTER TABLE vacancies ADD COLUMN IF NOT EXISTS requirements text NOT NULL DEFAULT '';
ALTER TABLE vacancies ADD COLUMN IF NOT EXISTS benefits text NOT NULL DEFAULT '';
ALTER TABLE vacancies ADD COLUMN IF NOT EXISTS salary_kind text NOT NULL DEFAULT '';
ALTER TABLE vacancies ADD COLUMN IF NOT EXISTS salary_from integer;
ALTER TABLE vacancies ADD COLUMN IF NOT EXISTS salary_to integer;
ALTER TABLE vacancies ADD COLUMN IF NOT EXISTS apply_ways text[] NOT NULL DEFAULT '{form,phone,viber}';
ALTER TABLE vacancies ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE vacancies DROP CONSTRAINT IF EXISTS vacancies_salary_kind_check;
ALTER TABLE vacancies ADD CONSTRAINT vacancies_salary_kind_check CHECK (salary_kind IN ('','amount','range','interview'));
ALTER TABLE vacancy_applications ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
-- Два черновика (закрыты, не видны на сайте): обязанности заполнены, условия — пустые, их заполняет владелец.
INSERT INTO vacancies (title, duties, requirements, benefits, schedule, location, is_open, description)
SELECT 'Кладовщик на склад запчастей',
  E'Приёмка деталей с разборки: осмотр, фото, бирка с артикулом.\nРазмещение по полкам и учёт места хранения.\nПодбор и выдача деталей по заказам, упаковка для отправки.\nИнвентаризация и порядок на складе.',
  '', '', '', 'Слободзея', false, ''
WHERE NOT EXISTS (SELECT 1 FROM vacancies WHERE title = 'Кладовщик на склад запчастей');
INSERT INTO vacancies (title, duties, requirements, benefits, schedule, location, is_open, description)
SELECT 'Разборщик автомобилей',
  E'Разборка автомобилей-доноров на запчасти по списку.\nАккуратный демонтаж узлов и агрегатов без повреждений.\nОчистка и первичная проверка снятых деталей.\nСортировка деталей и передача на склад с отметкой донора.',
  '', '', '', 'Слободзея', false, ''
WHERE NOT EXISTS (SELECT 1 FROM vacancies WHERE title = 'Разборщик автомобилей');

-- П17 · план месяца: выручку на месяц вводит владелец.
CREATE TABLE IF NOT EXISTS owner_plans (month text PRIMARY KEY CHECK (month ~ '^\d{4}-\d{2}$'), revenue_plan integer NOT NULL CHECK (revenue_plan >= 0), updated_at timestamptz NOT NULL DEFAULT now(), actor_name text NOT NULL DEFAULT '');

-- П18. Метка демонабора. Её создавал только демо-скрипт, а витрина фильтрует по ней (notDemo):
-- на чистой боевой базе без этой колонки сайт отдавал 500. Добавление безопасно для старых записей.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['ad_banners','catalog_products','crm_cases','crm_clients','crm_events','crm_tasks','donors','inquiries','news_articles','orders','product_reviews','ref_categories','ref_generations','ref_makes','ref_models','ref_part_types','search_misses','staff_users','vacancies','vacancy_applications'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE %I ADD COLUMN IF NOT EXISTS demo_tag text', t);
    END IF;
  END LOOP;
END $$;

-- П19. Старые адреса деталей. Адрес детали теперь собирается из названия и OEM
-- (/products/tormoznoy-disk-…-w212-2013-a2124210912). Прежний slug и id ведут сюда постоянным 301.
CREATE TABLE IF NOT EXISTS product_slug_history (
  slug text PRIMARY KEY,
  product_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS product_slug_history_product ON product_slug_history(product_id);

-- П19. Источник перехода в заказе и заявке: utm, gclid, сайт-источник, страница входа.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS traffic_source jsonb;
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS traffic_source jsonb;
-- П20. Выкуп: обращение и приватные фотографии хранятся в одной базе/бэкапе.
ALTER TABLE inquiries DROP CONSTRAINT IF EXISTS inquiries_source_check;
ALTER TABLE inquiries ADD CONSTRAINT inquiries_source_check CHECK (source IN ('expert','catalog','buyout','service'));
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS buyout_data jsonb;
ALTER TABLE site_pages ADD COLUMN IF NOT EXISTS service_ready integer NOT NULL DEFAULT 0;
ALTER TABLE ref_categories ADD COLUMN IF NOT EXISTS seo_text text NOT NULL DEFAULT '';
ALTER TABLE ref_generations ADD COLUMN IF NOT EXISTS seo_text text NOT NULL DEFAULT '';
ALTER TABLE ref_brands ADD COLUMN IF NOT EXISTS seo_text text NOT NULL DEFAULT '';
INSERT INTO ref_attr_templates(id,key,label_ru,label_ro,kind,filterable,sort_order)
VALUES ('p20-engine-code','engine_code','Код двигателя','Cod motor','text',true,80),
       ('p20-transmission-code','transmission_code','Код коробки передач','Cod cutie de viteze','text',true,81)
ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS inquiry_photos (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  inquiry_id integer NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,
  position integer NOT NULL CHECK (position BETWEEN 1 AND 5),
  image bytea NOT NULL CHECK (octet_length(image) <= 300000),
  UNIQUE(inquiry_id,position)
);

-- П19. Дата изменения детали и донора — для lastmod в карте сайта. Заполняется один раз из created_at,
-- дальше её ставит триггер при любом изменении записи (продажа, правка цены, фото).
CREATE OR REPLACE FUNCTION naa_touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['catalog_products','donors'] LOOP
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=t AND column_name='updated_at') THEN
      EXECUTE format('ALTER TABLE %I ADD COLUMN updated_at timestamptz', t);
      EXECUTE format($q$UPDATE %I SET updated_at = COALESCE(NULLIF(created_at, '')::timestamptz, now())$q$, t);
      EXECUTE format('ALTER TABLE %I ALTER COLUMN updated_at SET DEFAULT now()', t);
    END IF;
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON %I', t || '_touch', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION naa_touch_updated_at()', t || '_touch', t);
  END LOOP;
END $$;

-- П22. Заметки о донорах. Причина разборки — необязательное поле донора (старые записи получают пустую строку).
ALTER TABLE donors ADD COLUMN IF NOT EXISTS dismantle_reason text NOT NULL DEFAULT '';
-- Дата обновления статьи — для dateModified в разметке Article. У старых статей берётся дата публикации.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='news_articles' AND column_name='updated_at') THEN
    ALTER TABLE news_articles ADD COLUMN updated_at timestamptz;
    UPDATE news_articles SET updated_at = published_at;
    ALTER TABLE news_articles ALTER COLUMN updated_at SET DEFAULT now();
  END IF;
END $$;
DROP TRIGGER IF EXISTS news_articles_touch ON news_articles;
CREATE TRIGGER news_articles_touch BEFORE UPDATE ON news_articles FOR EACH ROW EXECUTE FUNCTION naa_touch_updated_at();
-- Старые адреса статей: при смене адреса прежний ведёт на новый постоянным 301.
CREATE TABLE IF NOT EXISTS news_slug_history (
  slug text PRIMARY KEY,
  article_id integer NOT NULL REFERENCES news_articles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
