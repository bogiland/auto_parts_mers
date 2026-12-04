-- П22: демо-статьи под новые адреса. Меняется только запись демонабора со старым адресом; id сохраняется.
BEGIN;
INSERT INTO news_slug_history(slug, article_id) SELECT $p22$demo-w212$p22$, id FROM news_articles WHERE slug = $p22$demo-w212$p22$ AND demo_tag LIKE 'naa-demo%' ON CONFLICT (slug) DO NOTHING;
UPDATE news_articles SET slug = $p22$razborka-mercedes-w212-2013-2-2-cdi$p22$, title_ru = $p22$Разобрали Mercedes W212 2013 2.2 CDI$p22$, title_ro = $p22$Am dezmembrat Mercedes W212 2013 2.2 CDI$p22$, topic = $p22$Разбор машины$p22$, donor_id = $p22$demo-donor-0$p22$, body_ru = $p22$Mercedes-Benz E-класс W212 2013 года, двигатель 2.2 CDI, пробег 180 000 км.

Машина стоит на площадке в Слободзее, детали с неё снимаем по мере заказов. Если нужной детали нет в таблице, спросите оператора: он посмотрит на машине.$p22$, body_ro = $p22$Mercedes-Benz E-Klasse W212 2013, motor 2.2 CDI, rulaj 180 000 km.

Mașina este în parcarea din Slobozia, piesele de pe ea le demontăm pe măsura comenzilor. Dacă piesa necesară nu este în tabel, întrebați operatorul: el verifică pe mașină.$p22$, product_ids = '{}' WHERE slug = $p22$demo-w212$p22$ AND demo_tag LIKE 'naa-demo%' AND NOT EXISTS (SELECT 1 FROM news_articles WHERE slug = $p22$razborka-mercedes-w212-2013-2-2-cdi$p22$);
INSERT INTO news_slug_history(slug, article_id) SELECT $p22$demo-headlamp$p22$, id FROM news_articles WHERE slug = $p22$demo-headlamp$p22$ AND demo_tag LIKE 'naa-demo%' ON CONFLICT (slug) DO NOTHING;
UPDATE news_articles SET slug = $p22$kak-proverit-bu-faru$p22$, title_ru = $p22$Как проверить б/у фару перед покупкой$p22$, title_ro = $p22$Cum verificați un far folosit înainte de cumpărare$p22$, topic = $p22$Как выбрать деталь$p22$, donor_id = NULL, body_ru = $p22$Фару с разборки проверяют до оплаты, пока она у вас в руках. На это уходит несколько минут.

## Номер
Найдите номер на корпусе фары и сверьте его с номером в карточке детали. Совпадение номера надёжнее, чем совпадение марки и года: у одной модели до и после рестайлинга фары часто разные.

## Корпус и крепления
Осмотрите ушки крепления. Трещины и следы пайки на них встречаются чаще всего, и об этом лучше знать до покупки.

## Стекло
Помутневшее или пожелтевшее стекло можно отполировать, трещину и скол нельзя. Влага или капли внутри говорят о том, что фара негерметична.

## Разъёмы и корректор
Разъёмы должны быть целыми, без следов оплавления. Если у фары есть электрокорректор, посмотрите, цел ли он.

Если сомневаетесь, подойдёт ли фара к вашей машине, оператор сверит номер до подтверждения заказа.$p22$, body_ro = $p22$Farul de la dezmembrări se verifică înainte de plată, cât este în mâinile dumneavoastră. Durează câteva minute.

## Numărul
Găsiți numărul pe carcasa farului și comparați-l cu numărul din fișa piesei. Numărul este mai sigur decât marca și anul: la același model, înainte și după facelift, farurile diferă des.

## Carcasa și prinderile
Examinați urechile de prindere. Fisurile și urmele de lipire apar cel mai des acolo și e bine să le știți înainte de cumpărare.

## Sticla
Sticla mată sau îngălbenită se poate polișa, fisura și ciobitura nu. Umezeala sau picăturile din interior arată că farul nu este etanș.

## Conectorii și corectorul
Conectorii trebuie să fie întregi, fără urme de topire. Dacă farul are corector electric, verificați dacă este întreg.

Dacă nu sunteți sigur că farul se potrivește mașinii, operatorul verifică numărul înainte de confirmarea comenzii.$p22$ WHERE slug = $p22$demo-headlamp$p22$ AND demo_tag LIKE 'naa-demo%' AND NOT EXISTS (SELECT 1 FROM news_articles WHERE slug = $p22$kak-proverit-bu-faru$p22$);
COMMIT;
