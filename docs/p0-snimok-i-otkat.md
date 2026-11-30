# П0. Снимок базы и список тестовых записей

Дата снятия: 24.11.2026. База: локальная PostgreSQL в контейнере `naa-postgres`.
Рабочую базу не трогали.

## Дамп

| Что | Где |
|---|---|
| Полный дамп локальной базы | `backups/naa-local-2026-11-24_1354.sql` (216 КБ, `pg_dump --clean --if-exists`) |
| Снят до правок | Да — до миграции П1 и до сида каталога |
| В git | Нет: каталог `backups/` добавлен в `.gitignore`, чтобы персональные данные не попали в репозиторий |

Восстановление:

```
docker exec -i naa-postgres psql -U naa -d naa < backups/naa-local-2026-11-24_1354.sql
```

## Как отличить тестовые записи

В базе есть штатный признак `demo_tag`:

| Значение | Что это |
|---|---|
| `naa-demo-v1` | демонстрационный набор из `npm run seed:demo` |
| `p1-verify-2026-11-24` | записи, созданные проверками П1 в этой сессии (проставлены после прогона) |
| пусто / NULL | то, что заводили руками аудиторы и владелец |

## Таблица отката

Откат делается в П9 штатными операциями. Удалять строки напрямую можно только там,
где в колонке «Как откатить» это написано явно.

### Заказы аудиторов

| Запись | Связанные записи | Как откатить |
|---|---|---|
| Заказ № 1051 (id 51, «Выдан») | движение склада id 21 (`recommended-air-filter-om654`, −1), обращение CRM № 119, чек (`receipt_token`) | Отзыв ссылки на чек в карточке заказа → смена статуса на «Возврат» с комментарием: остаток вернётся обратным движением. Строку заказа не удалять: на ней висит движение склада и обращение |
| Заказ № 1052 (id 52, «Новый») | обращение CRM № 120, заявка эксперту № 34 | Отмена заказа с указанием причины. Остаток не списан (`stock_written = 0`), возвращать нечего |
| Заказ № 1053 (id 53, «Новый») | обращение CRM № 116 | Отмена заказа с указанием причины. Остаток не списан |
| Заказ № 1002 (id 2, «Подтверждён», `TEST TELEGRAM ONLY`) | движение склада id 2 (`live-telegram-qa`, −1), обращение CRM | Отмена заказа: остаток `live-telegram-qa` вернётся обратным движением |

### Обращения, заявки, отклики, отзывы

| Запись | Связанные записи | Как откатить |
|---|---|---|
| Обращение CRM № 121 («Стартер Mercedes W212», этап «Предложено», клиент 158) | нет заказа, нет заявки | Перевести в «Отказ» с причиной. Клиента 158 не удалять, если на нём есть другие обращения |
| Обращение CRM № 122 (из заявки № 35) | заявка эксперту № 35 | Перевести в «Отказ», заявку закрыть |
| Заявка эксперту № 34 («Колодки W204 (тест)») | обращение № 120, заказ № 1052 | Закрыть вместе с отменой заказа № 1052 |
| Заявка эксперту № 35 («ZZ999-000-11 (тест)») | обращение № 122 | Закрыть вместе с обращением № 122 |
| Отклик на вакансию № 13 («Тест Кандидат», вакансия 6) | ничего | Перевести в «Отказ». Строку можно удалить: других связей нет |
| Отзыв № 25 («Тест», на проверке, без товара) | ничего | Снять с публикации / удалить: не опубликован и ни к чему не привязан |
| Отзывы № 22–24 («Демо клиент 1–3») | товары demo-part-0/2/7 | Это `naa-demo-v1`, часть демо-набора. Снять с публикации вместе со всем демо-набором, а не поштучно |

### Справочники и товары

| Запись | Связанные записи | Как откатить |
|---|---|---|
| Детали NAA-000036…39 (`part-3180950b…`, `part-194be55c…`, `part-84bfe6aa…`, `part-f8dc14f7…`) | категория «Оптика», типы «Фара», «Зеркало», «Стартер»; в заказах не участвуют; остаток по 1 | Скрыть с витрины (`hidden`). Удалять только после проверки, что деталь не попала ни в один заказ |
| Категория «Электрика» (`cat-6eaf8aba64d5`, /elektrika) | **теперь 7 подкатегорий и 7 типов деталей, добавленных в этой сессии** | Не удалять. Если раздел не нужен — снять галочку «Показывать» |
| Тип детали «Катушка зажигания» (`type-64a0f6b83baf`) | до этой сессии был без категории; теперь привязан к подкатегории «Катушки зажигания» | Оставить: тип рабочий |
| Фильтр A654-094-00-04 (`air-filter-om654` / `recommended-air-filter-om654`) | `recommended-air-filter-om654` ушёл в «Продано» из-за заказа № 1051 | Остаток вернётся сам при отмене/возврате заказа № 1051. Руками статус не править |
| Списание генератора DEMO-0025 (`demo-part-24`, движение id 22, `offline_sale`) | офлайн-продажа без заказа | Обратное списание на складе (+1) с комментарием «отмена тестовой офлайн-продажи» |
| Черновик статьи `test-starter` (id 20, не опубликован) | ничего | Снять публикацию уже снята; строку можно удалить |

### Записи, созданные проверками П1 в этой сессии

Все помечены `demo_tag = 'p1-verify-2026-11-24'`.

| Запись | Сколько | Связанные записи | Как откатить |
|---|---|---|---|
| Заказы (комментарий «автопроверка П1»), id 54–117 | 28 шт., статус «Новый» | по одному обращению CRM на каждый; остаток не списан | Отмена заказа. Движений склада нет |
| Заказ id 118 (№ 1118, «Выдан») | 1 шт. | движение склада id 23 (`demo-part-49`, −1), чек, 1 фото выдачи в `web/private-uploads/issue/` | Отзыв ссылки на чек → «Возврат»: остаток вернётся. Файл фото удалить вручную из `web/private-uploads/issue/` |
| Обращения CRM по этим заказам | 29 шт. | — | Закрываются вместе с отменой заказов |
| Кабинет покупателя `p1-verify@example.invalid` (id 5) | 1 шт. | доступ сотрудника id 75 | Снять галочку «Активен» в кабинете. Удалять нельзя: на кабинете висят сессии и доступ сотрудника |
| Доступ сотрудника id 75 («Проверка П1», +373 60 ***11, оператор) | 1 шт. | привязан к кабинету id 5 | Отключить в разделе «Доступ». Записи журнала по нему сохранить |

Эти записи есть только в локальной базе. На прод они не попадали.

## Что не сделано в П0

- Записи **не удалялись** — ни одна.
- Сам откат не выполнялся: он относится к П9.
- Дамп снят только с локальной базы. Дамп прода владелец делает своими средствами.

---

## Записи, созданные проверками П2 и П3 (26.11.2026)

Все заказы помечены `demo_tag = 'p2p3-verify-2026-11-26'`, детали — тем же тегом,
бренды и заявки узнаются по началу названия `xss…`.

| Запись | Сколько | Связанные записи | Как откатить |
|---|---|---|---|
| Заказы проверок (комментарии «автопроверка П2», «автопроверка П3», «автопроверка чека»; имена «Проверка П…», `xss…`) | 272 | обращения CRM, движения склада у подтверждённых, один чек | Отмена заказа с комментарием. У подтверждённых остаток вернётся обратным движением сам |
| Заказ № 1325 («Выдан», с чеком и фото выдачи) | 1 | движение склада по `demo-part-48`, чек, фото в `web/private-uploads/issue/` | Отзыв ссылки на чек → «Возврат». Файл фото удалить вручную |
| Детали с названиями `xss…` | 21 | нет заказов | Скрыть с витрины. Удалять только после проверки, что деталь не попала в заказ |
| Бренды `xss…` в справочнике | 18 | привязок к деталям нет | Удалить в админке: Справочники → Бренды |
| Заявки эксперту `xss…` | 24 | обращения CRM | Перевести в «Отказ» |
| Доступы «Проверка П2 владелец» (+373 60 ***21) и «Проверка П2 оператор» (+373 60 ***22) | 2 | записи журнала по ним | Отключить в разделе «Пользователи». Записи журнала сохранить |
| Отметки подтверждения паролем в `staff_confirmations` | — | нет | Строки одноразовые и живут 5 минут, чистить не нужно |
| Счётчик обращений `rate_hits` | — | нет | Таблица чистится сама: строки старше суток удаляются при обращении |

Остаток детали `cabin-filter` проверки меняли и вернули к единице.
Остаток `demo-part-48` уменьшен на единицу выданным заказом № 1325 — вернётся при возврате заказа.

Эти записи есть только в локальной базе. На прод они не попадали.

## Демонабор Lexus и Tesla (по просьбе владельца, 26.11.2026)

| Запись | Сколько | Как откатить |
|---|---|---|
| Доноры Lexus RX AL10, Lexus IS XE30, Tesla Model 3, Tesla Model S | 4 | `npm run seed:demo-more -- --clean` — убирает только записи `naa-demo-v2` |
| Детали этих доноров (DEMO2-0001…) | 102 | та же команда; если деталь уже в заказе, скрипт откажется и деталь снимается с витрины вручную |
| Марки Lexus и Tesla, модели и кузова в справочнике | 2 марки, 4 модели | та же команда |

Каталожные номера, год, мотор и пробег не заполнены. Цены демонстрационные.

## П4–П5: изменения схемы и записи проверок (26.11.2026)

### SQL для прода

Все изменения совместимы со старыми записями: новые поля заявки получают пустые значения,
старые заявки выглядят в CRM как раньше. Таблица `search_misses` на проде уже есть
(`db/operations.sql`) — её не создаём, только начинаем писать.

```sql
-- 1. Подробности заявки «Узнать цену» (db/schema.sql, конец файла)
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS product_id text;
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS oem text NOT NULL DEFAULT '';
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS donor text NOT NULL DEFAULT '';
ALTER TABLE inquiries ADD COLUMN IF NOT EXISTS search_query text NOT NULL DEFAULT '';
-- 2. Функция crm_capture: подпись обращения с деталью, OEM, донором и машиной клиента.
--    Накатывается целиком из db/operations.sql (CREATE OR REPLACE FUNCTION crm_capture ...).
```

Порядок: снимок базы → `npm run db:migrate` с `DATABASE_URL` прода → выкладка кода.
Откат схемы не нужен: старый код новых полей не читает. Откат функции — накатить
`crm_capture` из предыдущего коммита (`git show e3f9b85:web/db/operations.sql`).

### Записи, созданные проверками П4–П5 (только локальная база)

| Запись | Сколько | Как откатить |
|---|---|---|
| Заказы с комментарием `p45-…` (имя «Проверка p45-…») | 2 | Отмена заказа с комментарием. Один из них проведён до «Выдан» проверкой чека П1 — вернуть «Возвратом» |
| Заявки `p45-… проверка` | 4 | Уже переведены в «закрыта» самой проверкой |
| Заявки «Узнать цену» и «проверим склад» (телефоны +373 68 ***00…02, +373 68 ***56) | 8 | Уже закрыты проверкой. Обращения CRM перевести в «Отказ» |
| Отклики на вакансию от `p45-…` | 2 | Удалить в разделе «Вакансии» |
| Заявки на рекламу от `p45-…` | 2 | Обращения CRM перевести в «Отказ» |
| Строки журнала пустых поисков (A2128200339 и тестовые запросы) | 21 | `DELETE FROM search_misses WHERE demo_tag IS NULL AND requested_at >= '2026-11-26'` — только на локальной базе |
| Детали `xss…` из проверки экранирования | 35 | Сняты с витрины (`hidden = 1`), из базы не удалялись |
| Пароль тестового кабинета `p1-verify@example.invalid` и связанного сотрудника +373 60 ***11 | 1 | Сброшен заново на локальной базе для проверки П1; новый пароль выдаёт сама проверка (`P1_PASS_NOW`) |

## П6–П7: характеристики, применимость, фото (27.11.2026)

### SQL для прода

Всё совместимо со старыми записями: характеристики, кроссы и состояние словами
получают пустые значения по умолчанию, старая карточка выглядит и сохраняется как раньше.
Новые таблицы и поля — в конце `web/db/schema.sql` (блок «П6»):

```sql
CREATE TABLE IF NOT EXISTS ref_attr_templates (...);          -- шаблон характеристик
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS attrs jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS catalog_products_attrs ON catalog_products USING gin (attrs jsonb_path_ops);
-- отдельные индексы только по фильтруемым полям: diameter_mm, capacity_ah, viscosity
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS cross_numbers jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS condition_note text NOT NULL DEFAULT '';
ALTER TABLE ref_part_types ADD COLUMN IF NOT EXISTS consumable integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS part_fitments (...);               -- применимость с отметкой «проверено»
CREATE TABLE IF NOT EXISTS ref_related_categories (...);      -- сопутствующие категории
```

Порядок: снимок базы → `npm run db:migrate` → `npm run seed:attributes` → выкладка кода.
На проде задать `OPERATIONS_SECRET` (без него не работает проверка в форме отзыва;
в `.env.example` описано, как получить строку). В `config/checkout-settings.json` добавлен `returnDays: 2`.

`seed:attributes` делает четыре вещи, все повторяемые:
- заводит разделы «Подвеска → Амортизаторы и стойки» и «Колёса и шины» и типы «Амортизатор», «Шина», «Колёсный диск», «Колесо в сборе»;
- заводит 39 полей шаблона, флаг «расходник» и 8 связей сопутствующих категорий;
- у 12 стартовых товаров (`pads-w213`, `filter-om654` и т. д.) переносит номер из «артикула» в поле OEM и выдаёт внутренний артикул NAA-…;
- ставит им тип, категорию, состояние «новая» и характеристики, взятые из их же названия: «5W-30, 5 л», «AGM 95 Ah», «R18».

Трогает только строки без артикула.
Откат: `npm run seed:attributes -- --clean`; новые разделы он не удаляет, если в них уже есть детали.

### Записи, созданные проверками (только локальная база)

| Запись | Сколько | Как откатить |
|---|---|---|
| Проверочные тормозные диски `demo_tag` = `p67-…` | 20 | Уже скрыты с витрины. Удалять после проверки, что их нет в заказах |
| Их фото в `web/public/uploads/parts/` | 84 файла | Папка не в git (`.gitignore`), удалить вручную |
| Тормоза W212 в демонаборе (`demo2-part-w212-brakes-0…4`) | 5 | `npm run seed:demo-more -- --clean` |
| Детали `xss…` из повторной проверки экранирования | 7 | Скрыты с витрины |
| Корзина и отзывы | — | Проверки в корзину ничего не оформляли, отзывы не отправляли |

### Дозаполнение стартовых товаров по номерам OEM (27.11.2026)

`npm run fill:starters` (повторный запуск ничего не дублирует, откат — `-- --clean`).
Источники перечислены в начале `web/scripts/fill-starters.mjs`.

| Что | Где |
|---|---|
| Бренд Mercedes-Benz в справочнике и у 12 стартовых товаров | `ref_brands`, `catalog_products.brand_id` |
| Колодки `pads-w213`: 95 × 53 × 18 мм, кросс WVA 21055, применимость W201 2.0 1982–1993 «проверено» (сверка владельца) | `attrs`, `cross_numbers`, `part_fitments` |
| Воздушный фильтр: коды двигателя OM654, кроссы Mahle и Blue Print, W205 и W213 «по номеру, не сверено» | то же |
| Салонный фильтр: новый номер A2058352700, W205 2015–2021 «не сверено» | то же |
| Масляный фильтр: OM654, кросс Hengst E159H; диск W205: кросс Brembo 09.B769.5S; свечи: кросс Bosch ZR6SII3320, двигатели M272/M273/M278/M157 «не сверено» | то же |

## П8–П9: рубль ПМР, курсы, чистка витрины (27.11.2026)

### SQL и команды для прода

Порядок: снимок базы (`pg_dump -Fc`) → `npm run db:migrate` → `npm run migrate:rub` (предпросмотр) →
`npm run migrate:rub -- --apply` → выкладка кода. Код без перевода цен показывал бы рубли на суммах в леях,
поэтому перевод — до выкладки, в одно окно.

Схема (конец `web/db/schema.sql`, совместимо со старыми записями — только новая таблица):

```sql
CREATE TABLE IF NOT EXISTS currency_migration_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  table_name text NOT NULL, row_id text NOT NULL, column_name text NOT NULL,
  old_value integer NOT NULL, rate numeric(12,6) NOT NULL, new_value integer NOT NULL,
  migrated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (table_name, row_id, column_name)
);
```

Что делает `migrate:rub -- --apply` (одна транзакция, под advisory-lock, повторный запуск ничего не делает):

```sql
-- для каждой денежной колонки: catalog_products.price_mdl, cost_mdl; part_offers.price_mdl;
-- orders.total_mdl, delivery_cost_mdl; order_items.unit_price_mdl, unit_cost_mdl;
-- order_returns.amount_mdl; ad_banners.price_mdl; ad_slot_settings.price_mdl
INSERT INTO currency_migration_log(table_name,row_id,column_name,old_value,rate,new_value)
  SELECT '<таблица>', <ключ>::text, '<колонка>', <колонка>, 0.8414, ROUND(<колонка> * 0.8414::numeric)
  FROM <таблица> WHERE <колонка> IS NOT NULL;
UPDATE <таблица> SET <колонка> = ROUND(<колонка> * 0.8414::numeric) WHERE <колонка> IS NOT NULL;
-- настройки: baseCurrency = 'rub', rates = {usd 16.5, eur 18.71, mdl 0.8414, updatedAt}, rubPerMdl = null
-- страница «Оплата»: фраза про леи в тексте и в SEO-описании заменена на «…в рублях ПМР»
```

Колонки `*_mdl` сохранили имена (на них завязаны индексы, выгрузки и журнал), но теперь хранят рубли ПМР.
Курс берётся из `settings.rates.mdl`, если его нет — стартовый 0,8414 из «Ответов владельца».

Откат перевода:

```sql
UPDATE catalog_products t SET price_mdl = l.old_value FROM currency_migration_log l
 WHERE l.table_name = 'catalog_products' AND l.column_name = 'price_mdl' AND l.row_id = t.id;
-- так же для остальных колонок; затем в settings убрать baseCurrency
```

Проверка на локальной базе: 2210 значений; цены деталей 331 707 L × 0,8414 = 279 098, в базе 279 094 руб.
(разница — округление каждой цены до рубля, не больше 0,5 руб. на строку). Дамп до перевода — в папке сессии,
не в git.

Демо скрывается признаком окружения: на проде `NAA_SHOW_DEMO` не задавать (или пусто) — строки с
`demo_tag` `naa-demo…` не попадают на витрину, в поиск и в карту сайта. Сид не меняется.

### Откат тестовых записей (П9, только локальная база)

`node web/qa/p9-rollback.mjs` — предпросмотр, `--apply` — выполнить. Откат идёт штатными операциями
админки от владельца, строки не удаляются: остаток возвращается обратным движением склада, каждый шаг
пишется в историю заказа и журнал.

| Что | Как |
|---|---|
| Активные заказы аудиторов и проверок | «Отменён» с комментарием «Откат тестовых записей перед запуском (П9)» |
| Выданные заказы | Ссылка на чек отзывается, затем «Возврат» — деталь возвращается на склад |
| Открытые заявки | «Закрыта» |
| Бренды `xss…` | Удалены через справочник |
| Детали NAA-000036…39, `xss…`, `p67-…`, `p2p3-…` | Скрыты с витрины |
| Журнал пустых поисков проверок с 26.11.2026 | `DELETE` только на локальной базе |

## П10–П11: скорость витрины и админки (28.11.2026)

### SQL и команды для прода

Всё повторяемо и совместимо со старыми записями: новая таблица, триггеры и индексы, данные не меняются.
Порядок: снимок базы → `npm run db:migrate` (накатывает `db/schema.sql` и `db/operations.sql`) → выкладка кода.
На новой, пустой базе после миграции — `npm run seed:site`: сайт больше не вставляет настройки, стартовые
товары и страницы сам при первом запросе.

```sql
-- версия общих данных витрины: по ней сайт сбрасывает кэш настроек, категорий, рейтингов, баннеров
CREATE TABLE IF NOT EXISTS cache_versions (key text PRIMARY KEY, version bigint NOT NULL DEFAULT 0);
INSERT INTO cache_versions (key) VALUES ('storefront') ON CONFLICT (key) DO NOTHING;
CREATE OR REPLACE FUNCTION bump_storefront_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN UPDATE cache_versions SET version = version + 1 WHERE key = 'storefront'; RETURN NULL; END $$;
-- триггер AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE … FOR EACH STATEMENT на таблицах:
-- settings, catalog_products, part_offers, ref_categories, ref_category_redirects, ref_part_types, ref_makes,
-- ref_models, ref_generations, ref_brands, donors, site_pages, product_redirects, ref_attr_templates,
-- part_fitments, ref_related_categories, news_articles, product_reviews, ad_banners, ad_slot_settings, vacancies

-- поиск по подстроке в заказах и CRM
CREATE EXTENSION IF NOT EXISTS pg_trgm;   -- доверенное расширение, владельцу базы хватает своих прав
-- gin (… gin_trgm_ops) на orders(name), orders(phone), order_items(name),
-- crm_clients(name), crm_clients(phone), crm_clients(tags); класс операторов берётся из схемы расширения
-- (на Supabase это extensions) — см. конец db/operations.sql
```

Строка `cache_versions` блокируется на время транзакции, которая меняет каталог (например, подтверждение
заказа). Такие транзакции и так идут по строкам остатка, на замерах ожиданий не было; если на проде появятся —
счётчик можно вынести в sequence.

Переменные окружения: `NAA_PERF=1` включает счётчик запросов и `/api/perf` только для замеров — на проде
её не задавать (без неё `/api/perf` отвечает 404).

### Записи замеров (только локально)

| Что | Где | Как убрать |
|---|---|---|
| База для замеров `naa_perf` — копия `naa` + 1000 деталей `p10-perf-…`, 20 000 заказов `p11-…` и 20 000 клиентов CRM | отдельная база в контейнере | `DROP DATABASE naa_perf;` (рабочая `naa` не менялась) |
| Корзина/избранное в куках `naa_cart`, `naa_fav` | браузер | только ID деталей и количество, без ПД |

## П12–П13: журнал денег, расходы, доставка в заказе (29.11.2026)

### SQL для прода

Порядок: снимок базы → `npm run db:migrate` (накатывает `db/operations.sql`) → выкладка кода. Всё повторяемо:
таблицы и индексы `IF NOT EXISTS`, перенос старых записей — `ON CONFLICT DO NOTHING`. Старые записи не меняются,
кроме одной отметки у самовывоза (ниже). Полный текст — в конце `db/operations.sql`, блок «П12».

```sql
-- расходы: сумма в руб. ПМР + исходная сумма, валюта и курс на дату ввода; правка — снимок в истории
CREATE TABLE IF NOT EXISTS expenses (… category, amount_rub, amount, currency, rate, spent_on, donor_id, note, voided, created_by, version …);
CREATE TABLE IF NOT EXISTS expense_history (… expense_id, action created|edited|voided, snapshot jsonb, actor_name, at …);
-- журнал денег: поступления и возвраты со знаком; отмена — обратная строка с reverses_id
CREATE TABLE IF NOT EXISTS money_entries (… kind order_sale|order_delivery|offline_sale|offline_undo|refund, amount_rub, order_id, product_id, stock_move_id, return_id, reverses_id …);
-- уникальные индексы против двойного поступления: money_order_sale_once, money_order_delivery_once,
-- money_offline_once, money_reverse_once, money_return_once, money_order_refund_once

-- перенос старых записей в журнал денег (по датам выдачи и возврата):
--   выданные и возвращённые заказы → order_sale по позициям и order_delivery;
--   решения по возврату с суммой → refund; заказы в статусе «Возврат» → refund на невозвращённый остаток.
-- старые офлайн-продажи НЕ переносятся: их цена не записывалась. Посмотреть их:
--   SELECT m.id, m.product_id, p.name, m.at FROM stock_moves m LEFT JOIN catalog_products p ON p.id = m.product_id
--   WHERE m.reason = 'offline_sale' AND m.undone = 0 ORDER BY m.at;

-- заказ: способ доставки после разговора, дата и время, отметка «сообщение отправлено»
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_way text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_at text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS message_sent_at text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS message_sent_status text;
-- единственное изменение старых строк: самовывоз с нулевой доставкой считается согласованным
UPDATE orders SET delivery_cost_agreed = true WHERE delivery_method = 'pickup' AND delivery_cost_agreed IS NULL AND delivery_cost_mdl = 0;
```

Проверка после миграции на проде (сумма журнала по выданным заказам = сумма заказов с доставкой):

```sql
SELECT (SELECT COALESCE(SUM(total_mdl + delivery_cost_mdl), 0) FROM orders WHERE status = 'issued' AND issued_at IS NOT NULL) AS orders,
       (SELECT COALESCE(SUM(amount_rub), 0) FROM money_entries m JOIN orders o ON o.id = m.order_id WHERE o.status = 'issued') AS ledger;
```

Скидки клиентов уже сидят в `unit_price_mdl` позиций, поэтому эти две цифры совпадают. Если на проде у заказа
`total_mdl` правили вручную, разница покажет такие заказы.

### Записи проверок (только локально)

| Что | Метка | Как убрать |
|---|---|---|
| Проверочные детали «Фара проверочная П12», «Зеркало проверочное П13», детали проверочных машин | `catalog_products.demo_tag = 'p12-qa'` | скрыты `qa/p9-rollback.mjs --apply` |
| Проверочные машины «E-Class (проверка П12 …)» | `donors.demo_tag = 'p12-qa'` | скрыты тем же откатом |
| Расходы по этим машинам | `expenses.donor_id` → машины `p12-qa` | отменены штатно (`void-expense`), в истории видно |
| Заказы по телефону на +37377799101…104 | телефоны проверки | отменены или возвращены откатом, деньги ушли обратными строками |
| Офлайн-продажи проверочных деталей в `money_entries` | `product_id` деталей `p12-qa` | остаются в локальном журнале (окно отмены прошло); на прод не попадают |

## П14–П15: обращение → заказ, очередь смены; добавление детали и цена в валюте

Миграция — в конце `web/db/operations.sql` и перед функцией `crm_capture()` (колонки нужны функции).
Локально применена дважды (`npm run db:migrate`), второй прогон ничего не меняет. Старые записи не теряются:
колонки добавляются со значениями по умолчанию, ID, связи заказов, движения склада и журнал не трогаются.

SQL для прода (тот же, что в файле миграции; применять через `npm run db:migrate` на снимке базы):

```sql
-- П14: детали обращения, текст и отправка предложения, ссылка «заказ → обращение»
ALTER TABLE crm_cases ADD COLUMN IF NOT EXISTS product_ids text[] NOT NULL DEFAULT '{}';
ALTER TABLE crm_cases ADD COLUMN IF NOT EXISTS offer_text text NOT NULL DEFAULT '';
ALTER TABLE crm_cases ADD COLUMN IF NOT EXISTS offer_prepared_at timestamptz;
ALTER TABLE crm_cases ADD COLUMN IF NOT EXISTS offer_sent_at timestamptz;
ALTER TABLE crm_cases ADD COLUMN IF NOT EXISTS offer_channel text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS crm_case_id integer REFERENCES crm_cases(id) ON DELETE SET NULL;
-- crm_capture(): заказ с crm_case_id привязывается к своему обращению; деталь заявки «Узнать цену»
-- сразу попадает в product_ids обращения (CREATE OR REPLACE FUNCTION — см. файл миграции)

-- перенос старых записей: ссылка заказ → обращение и деталь заявки в обращении
UPDATE orders o SET crm_case_id = k.id FROM crm_cases k WHERE k.order_id = o.id AND o.crm_case_id IS NULL;
UPDATE crm_cases k SET product_ids = ARRAY[i.product_id] FROM inquiries i
  WHERE i.id = k.inquiry_id AND NULLIF(i.product_id, '') IS NOT NULL AND k.product_ids = '{}';
CREATE INDEX IF NOT EXISTS crm_cases_open ON crm_cases (stage, updated_at) WHERE stage NOT IN ('issued','refused');

-- П15: род типа для названия; NULL — угадывается по названию
ALTER TABLE ref_part_types ADD COLUMN IF NOT EXISTS gender text;
ALTER TABLE ref_part_types DROP CONSTRAINT IF EXISTS ref_part_types_gender_check;
ALTER TABLE ref_part_types ADD CONSTRAINT ref_part_types_gender_check CHECK (gender IS NULL OR gender IN ('m','f','n','pl'));
-- П15: цена детали как введена (сумма, валюта, курс) и история цены
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS price_amount numeric(14,2);
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS price_currency text;
ALTER TABLE catalog_products ADD COLUMN IF NOT EXISTS price_rate numeric(12,4);
CREATE TABLE IF NOT EXISTS part_price_history (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, product_id text NOT NULL,
  price_rub integer, amount numeric(14,2), currency text NOT NULL DEFAULT 'RUB' CHECK (currency IN ('RUB','USD','EUR','MDL')),
  rate numeric(12,4), actor_name text NOT NULL, at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS part_price_history_product ON part_price_history (product_id, at DESC);
-- П15: исходная сумма офлайн-продажи в валюте
ALTER TABLE money_entries ADD COLUMN IF NOT EXISTS amount numeric(14,2);
ALTER TABLE money_entries ADD COLUMN IF NOT EXISTS currency text;
ALTER TABLE money_entries ADD COLUMN IF NOT EXISTS rate numeric(12,4);
```

Старые записи: у старых деталей `price_amount` пустой — карточка показывает цену в руб. ПМР, история цены начинается
с первой правки. Старые обращения на этапе «Предложение отправлено» остаются на нём, но `offer_sent_at` у них пустой
(когда отправляли, неизвестно) — в очередь «предложение без ответа» они не попадают.

Проверка после миграции:

```sql
SELECT COUNT(*) FILTER (WHERE o.crm_case_id IS NULL) AS orders_without_link
  FROM orders o JOIN crm_cases k ON k.order_id = o.id;   -- ожидается 0
```

### Записи проверок П14–П15 (только локально)

| Что | Метка | Как убрать |
|---|---|---|
| Деталь «Зеркало проверочное П14», детали проверочного донора «Mercedes-Benz QA П15» | `demo_tag = 'p12-qa'`, скрыты в конце `qa/p14p15-check.mjs` | уже скрыты; `qa/p9-rollback.mjs --apply` их тоже покрывает |
| Донор «QA П15» | `donors.demo_tag = 'p12-qa'`, `visible = 0` | скрыт |
| Заказы из обращений по заявкам «Зеркало проверочное П14» | телефоны +3737790…, комментарий «Откат проверки П14» | выданы и сразу возвращены штатно: деньги и склад обратными строками |
| Обращения проверки (+3737790…, «QA очередь») | телефоны проверки | «QA очередь» закрыты отказом; обращения из «нового обращения» остались «В работе» в локальной базе |

## П16–П17 и правило цены: публикации, вакансии, дашборд

Миграция — в конце `web/db/operations.sql`, локально применена дважды. SQL для прода:

```sql
-- статья: подпись к фото в тексте и машина-донор
ALTER TABLE news_articles ADD COLUMN IF NOT EXISTS inline_caption text NOT NULL DEFAULT '';
ALTER TABLE news_articles ADD COLUMN IF NOT EXISTS donor_id text;
-- вакансия по полям; старые вакансии сохраняют текст в description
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
-- два черновика (закрыты, на сайте не видны): «Кладовщик на склад запчастей» и «Разборщик автомобилей»
-- — INSERT … WHERE NOT EXISTS, см. файл миграции
-- план месяца
CREATE TABLE IF NOT EXISTS owner_plans (month text PRIMARY KEY CHECK (month ~ '^\d{4}-\d{2}$'), revenue_plan integer NOT NULL CHECK (revenue_plan >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(), actor_name text NOT NULL DEFAULT '');
```

Настройки (в JSON `settings`, без миграции): `priceRules` — курс для цен деталей ($, €, L) и шаг округления вверх
(по умолчанию 10 руб.); `dashboard` — пороги сигналов. Пока их не сохранили в «Настройках», действуют значения
по умолчанию: курс для цен = общий курс, округление до 10, пороги 2 ч / 180 / 60 / 180 / 30 дней.

Старые записи: у отклика, созданного до миграции, дата — время применения миграции (точной даты нет).
Старые вакансии без зарплаты остаются открытыми, но при следующей правке их нельзя сохранить открытыми
без зарплаты, графика и способа отклика.

### Записи проверок П16–П17 (только локально)

| Что | Метка | Состояние |
|---|---|---|
| Баннеры «QA П16 …» | рекламодатель | выключены |
| Новости «Проверка П16: разбор фары …» | заголовок | сняты с публикации |
| Отзывы «Проверка П16 …» | имя | скрыты |
| Вакансия «Кладовщик на склад запчастей» | — | возвращена в черновик с пустыми условиями |
