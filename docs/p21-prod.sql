-- П21: новые стартовые тексты страниц. Каждое поле меняется, только если в нём прежний стартовый текст.
BEGIN;
UPDATE site_pages SET body_ru = $p21$Отправляем детали в любую точку ПМР и Молдовы: по Слободзее, в Тирасполь, Бендеры, Кишинёв и дальше. Везём маршруткой, своей машиной или отправляем почтой.

## Цена и способ
Тарифов по зонам нет. Способ и цену доставки оператор обговаривает с вами по телефону, когда подтверждает заказ: они зависят от детали и от того, куда её везти. Деталь уезжает после того, как вы подтвердили заказ и сумму.

## Самовывоз
Деталь можно забрать на складе в Слободзее в часы его работы. Позвоните перед приездом, чтобы её успели достать и подготовить к осмотру.

Онлайн-оплаты на сайте нет: платите при получении или переводом после подтверждения заказа.$p21$ WHERE slug = $p21$delivery$p21$ AND body_ru = $p21$Забрать деталь можно самому или договориться о доставке. Точную стоимость доставки называет оператор, когда подтверждает заказ: она зависит от веса детали, расстояния и перевозчика.

## Самовывоз
Слободзея, ул. Новосовицкая 25. Точка работает с 9:00 до 18:00. Деталь лежит на складе — приезжайте и забирайте, предварительно позвоните, чтобы её достали и подготовили к осмотру.

## До 20 км — по договорённости
Слободзея и соседние села: привезём сами, время и условия обсуждаем по телефону. Крупные узлы — двигатель, коробку, двери — согласовываем отдельно: нужна машина с багажником подходящего размера.

## Дальше — маршруткой или службой доставки
По ПМР и Молдове отправляем попутной маршруткой или курьерской службой. Доставка платная, сумму называет оператор до отправки. Отправляем только после того, как вы подтвердили заказ и способ оплаты.

## Как это выглядит по шагам
- Вы оформляете заказ на сайте или звоните.
- Оператор проверяет наличие и перезванивает с 8:00 до 20:00.
- Вместе выбираете способ получения и считаете стоимость доставки.
- Деталь уезжает к вам или ждёт на складе.

Онлайн-оплаты на сайте нет. Платить можно при получении или переводом после подтверждения заказа.$p21$;
UPDATE site_pages SET body_ro = $p21$Expediem piese în orice localitate din Transnistria și Moldova: prin Slobozia, la Tiraspol, Tighina, Chișinău și mai departe. Le trimitem cu maxi-taxi, cu mașina noastră sau prin poștă.

## Prețul și modul
Nu avem tarife pe zone. Modul și prețul livrării le stabilește operatorul cu dumneavoastră la telefon, când confirmă comanda: depind de piesă și de destinație. Piesa pleacă după ce ați confirmat comanda și suma.

## Ridicare personală
Piesa poate fi ridicată de la depozitul din Slobozia în orele de lucru. Sunați înainte de a veni, ca piesa să fie scoasă și pregătită pentru examinare.

Pe site nu există plată online: plătiți la primire sau prin transfer după confirmarea comenzii.$p21$ WHERE slug = $p21$delivery$p21$ AND body_ro = $p21$Puteți ridica piesa personal sau puteți conveni livrarea. Costul exact al livrării îl comunică operatorul la confirmarea comenzii: depinde de greutatea piesei, de distanță și de transportator.

## Ridicare personală
Slobozia, str. Novosavițkaia 25. Punctul lucrează de la 9:00 până la 18:00. Piesa este la depozit — sunați înainte, ca să fie scoasă și pregătită pentru examinare.

## Până la 20 km — prin înțelegere
Slobozia și satele vecine: aducem noi, ora și condițiile le discutăm la telefon. Agregatele mari — motor, cutie de viteze, uși — le convenim separat: este nevoie de o mașină cu portbagaj potrivit.

## Mai departe — cu maxi-taxi sau curier
În Transnistria și în Moldova expediem cu maxi-taxi sau prin serviciu de curierat. Livrarea se plătește, suma o comunică operatorul înainte de expediere. Expediem doar după ce ați confirmat comanda și modul de plată.

## Pe pași
- Plasați comanda pe site sau sunați.
- Operatorul verifică stocul și vă sună de la 8:00 până la 20:00.
- Alegeți împreună modul de primire și calculați costul livrării.
- Piesa pleacă spre dumneavoastră sau vă așteaptă la depozit.

Pe site nu există plată online. Puteți plăti la primire sau prin transfer după confirmarea comenzii.$p21$;
UPDATE site_pages SET seo_title = $p21$Доставка запчастей по ПМР и Молдове$p21$ WHERE slug = $p21$delivery$p21$ AND seo_title = $p21$Доставка запчастей по ПМР и Молдове — NAA.md$p21$;
UPDATE site_pages SET seo_description = $p21$Самовывоз со склада в Слободзее. Отправляем в Тирасполь, Бендеры, Кишинёв и в любую точку ПМР и Молдовы маршруткой, нашей машиной или почтой.$p21$ WHERE slug = $p21$delivery$p21$ AND seo_description = $p21$Самовывоз в Слободзее, доставка до 20 км по договорённости, дальше маршруткой или курьерской службой. Стоимость называет оператор.$p21$;
UPDATE site_pages SET body_ru = $p21$Платить нужно только после того, как оператор подтвердил наличие детали и назвал итоговую сумму.

## При получении
Забираете деталь на складе или при доставке, осматриваете и платите на месте.

## Переводом
Если деталь едет маршруткой или почтой, оператор после подтверждения заказа присылает реквизиты. Деталь отправляем, когда перевод пришёл.

## В какой валюте
Все цены на сайте в рублях ПМР, оплата тоже в рублях. Точную сумму вместе с доставкой оператор подтверждает по телефону.

Оплаты картой на сайте, рассрочки и кредита нет. На покупку выдаём товарный чек: номер заказа, детали, суммы, способ оплаты и получения. Если для бухгалтерии нужен фискальный чек, скажите об этом оператору заранее.$p21$ WHERE slug = $p21$payment$p21$ AND body_ru = $p21$Платить на сайте не нужно: сначала оператор подтверждает наличие и итоговую сумму, и только потом вы платите.

## При получении
Самый простой способ. Забираете деталь на складе или у курьера, осматриваете её и платите на месте.

## Переводом после подтверждения
Если деталь едет к вам маршруткой или службой доставки, оператор присылает реквизиты после подтверждения заказа. Отправляем после поступления оплаты.

## Валюты
Все цены на сайте — в рублях ПМР. Точную сумму оператор подтверждает по телефону.

## Чего на сайте нет
- Нет оплаты картой на сайте.
- Нет рассрочки и кредита.
- Не просим предоплату до разговора с оператором.

На покупку даём товарный чек: номер заказа, список деталей, суммы, способ оплаты и получения. Вопрос фискального чека и кассового аппарата решается по правилам ПМР отдельно — уточните у оператора, если он нужен для бухгалтерии.$p21$;
UPDATE site_pages SET body_ro = $p21$Plătiți doar după ce operatorul a confirmat că piesa există și a comunicat suma finală.

## La primire
Ridicați piesa de la depozit sau la livrare, o examinați și plătiți pe loc.

## Prin transfer
Dacă piesa vine cu maxi-taxi sau prin poștă, operatorul trimite datele de plată după confirmarea comenzii. Expediem piesa când transferul a sosit.

## Prețurile
Prețurile în lei sunt calculate după cursul magazinului, ca orientare. Plata se face în ruble transnistrene, iar suma exactă cu livrare o confirmă operatorul la telefon.

Pe site nu există plată cu cardul, rate sau credit. La cumpărare eliberăm un bon de marfă: numărul comenzii, piesele, sumele, modul de plată și de primire. Dacă aveți nevoie de bon fiscal pentru contabilitate, spuneți-i operatorului din timp.$p21$ WHERE slug = $p21$payment$p21$ AND body_ro = $p21$Nu trebuie să plătiți pe site: mai întâi operatorul confirmă stocul și suma finală, abia apoi plătiți.

## La primire
Cel mai simplu. Ridicați piesa de la depozit sau de la curier, o examinați și plătiți pe loc.

## Prin transfer după confirmare
Dacă piesa vine la dumneavoastră cu maxi-taxi sau prin curier, operatorul trimite datele de plată după confirmarea comenzii. Expediem după încasare.

## Valute
Prețurile sunt în lei (MDL). Dacă proprietarul a indicat cursul, afișăm alături suma în ruble transnistrene — este o conversie informativă după cursul magazinului, nu un preț separat.

## Ce nu există pe site
- Nu există plată cu cardul pe site.
- Nu există rate sau credit.
- Nu cerem avans înainte de discuția cu operatorul.

Pentru cumpărare eliberăm un bon de marfă: numărul comenzii, lista pieselor, sumele, modul de plată și de primire. Chestiunea bonului fiscal se rezolvă separat, după regulile din Transnistria — întrebați operatorul dacă vă trebuie pentru contabilitate.$p21$;
UPDATE site_pages SET seo_title = $p21$Оплата запчастей при получении или переводом$p21$ WHERE slug = $p21$payment$p21$ AND seo_title = $p21$Способы оплаты запчастей — NAA.md$p21$;
UPDATE site_pages SET seo_description = $p21$Платите при получении или переводом после того, как оператор подтвердил заказ. Цены в рублях ПМР, онлайн-оплаты на сайте нет.$p21$ WHERE slug = $p21$payment$p21$ AND seo_description = $p21$Оплата при получении или переводом после подтверждения заказа оператором. Цены в рублях ПМР. Онлайн-оплаты нет.$p21$;
UPDATE site_pages SET body_ru = $p21$Вернуть деталь можно в течение 2 дней. Принимаем только деталь с нашей меткой: по ней видно, что она с нашего склада. Не срывайте метку, пока не убедились, что деталь подошла.

## Что не возвращается
Новые расходники, моторы и другие громоздкие детали, а также детали, которые могут испортиться при перевозке. Если в заказе есть такая деталь, оператор скажет об этом до подтверждения заказа.

## Как вернуть
Позвоните оператору и назовите номер заказа. Деталь можно привезти на склад самому, передать маршруткой или отправить почтой. Доставку обратно оплачивает покупатель.$p21$ WHERE slug = $p21$returns$p21$ AND body_ru = $p21$Деталь с разборки — не новый товар в коробке, поэтому у возврата есть понятные границы. Прочитайте их до покупки, чтобы потом не было неожиданностей.

## Что можно вернуть
- Деталь в том же состоянии, в котором вы её забрали.
- Метки и наклейки магазина на месте и не повреждены.
- Деталь не ставили на автомобиль или ставили аккуратно, без следов вмешательства.

## Что вернуть нельзя
- Двигатели, коробки передач и агрегаты в сборе — возврату не подлежат.
- Деталь, которую повредили при установке или перевозке. Здесь возможен частичный возврат или отказ — решаем по результатам осмотра.
- Деталь, которую вы выбрали вопреки рекомендации подборщика. Если оператор предупредил, что она не подойдёт, а вы настояли — возврата не будет. Такой выбор мы отмечаем в заказе.
- Деталь без меток и наклеек магазина: мы не можем подтвердить, что она наша.

## Осмотр при выдаче
Осматривайте деталь при получении, вместе с сотрудником. Мы делаем фото при выдаче и прикладываем его к заказу — это защищает и вас, и нас.

## Как оформить возврат
- Позвоните оператору с 8:00 до 20:00 и назовите номер заказа.
- Привезите деталь на склад: Слободзея, ул. Новосовицкая 25, с 9:00 до 18:00.
- Сотрудник осматривает деталь и фотографирует её.
- Решение — полный возврат, частичный или отказ — объясняем и фиксируем с причиной.

_Текст об условиях возврата проверяет юрист. Окончательные формулировки могут быть уточнены._$p21$;
UPDATE site_pages SET body_ro = $p21$Piesa poate fi returnată în termen de 2 zile. Primim doar piesa cu marcajul nostru: după el se vede că este de la depozitul nostru. Nu scoateți marcajul până nu v-ați convins că piesa se potrivește.

## Ce nu se returnează
Consumabilele noi, motoarele și alte piese voluminoase, precum și piesele care se pot deteriora la transport. Dacă în comandă există o astfel de piesă, operatorul vă spune asta înainte de confirmarea comenzii.

## Cum se returnează
Sunați operatorul și spuneți numărul comenzii. Piesa poate fi adusă la depozit personal, trimisă cu maxi-taxi sau prin poștă. Transportul la retur îl plătește cumpărătorul.$p21$ WHERE slug = $p21$returns$p21$ AND body_ro = $p21$O piesă de la dezmembrări nu este marfă nouă în cutie, de aceea returul are limite clare. Citiți-le înainte de cumpărare.

## Ce se poate returna
- Piesa în aceeași stare în care ați ridicat-o.
- Marcajele și etichetele magazinului intacte.
- Piesa nu a fost montată pe automobil sau a fost montată cu grijă, fără urme de intervenție.

## Ce nu se returnează
- Motoarele, cutiile de viteze și agregatele complete nu se returnează.
- Piesa deteriorată la montaj sau la transport. Aici este posibil retur parțial sau refuz — decidem după examinare.
- Piesa aleasă contrar recomandării consultantului. Dacă operatorul a avertizat că nu se potrivește, iar dumneavoastră ați insistat, returul nu se face. Notăm această alegere în comandă.
- Piesa fără marcajele și etichetele magazinului: nu putem confirma că este a noastră.

## Examinarea la predare
Examinați piesa la primire, împreună cu angajatul. Facem o fotografie la predare și o atașăm comenzii — asta vă protejează și pe dumneavoastră, și pe noi.

## Cum se face returul
- Sunați operatorul între 8:00 și 20:00 și spuneți numărul comenzii.
- Aduceți piesa la depozit: Slobozia, str. Novosavițkaia 25, între 9:00 și 18:00.
- Angajatul examinează piesa și o fotografiază.
- Decizia — retur integral, parțial sau refuz — este explicată și consemnată cu motivul.

_Textul despre condițiile de retur este verificat de jurist. Formulările finale pot fi precizate._$p21$;
UPDATE site_pages SET seo_title = $p21$Возврат запчастей: 2 дня, деталь с нашей меткой$p21$ WHERE slug = $p21$returns$p21$ AND seo_title = $p21$Условия возврата запчастей — NAA.md$p21$;
UPDATE site_pages SET seo_description = $p21$Вернуть деталь можно в течение 2 дней, если на ней наша метка. Новые расходники, моторы и громоздкие детали не возвращаются. Доставку обратно оплачивает покупатель.$p21$ WHERE slug = $p21$returns$p21$ AND seo_description = $p21$Возврат деталей с сохранёнными метками и наклейками, в исходном состоянии. Двигатели, коробки и агрегаты возврату не подлежат.$p21$;
UPDATE site_pages SET body_ru = $p21$Б/у деталь продаём такой, какой она показана на фото и описана в карточке. Состояние указано у каждой детали отдельно.

## Срок гарантии
Он зависит от детали и её состояния, поэтому его называет оператор при подтверждении заказа. Если срок не прозвучал, спросите.

## Что проверить при получении
- Номер и наша метка на детали совпадают с заказом.
- Нет новых трещин и сколов, резьба и разъёмы целые.

## Когда гарантия не поможет
Если деталь сломалась из-за неправильной установки или износилась в пределах состояния, указанного в карточке. Какие детали не возвращаются, написано на странице «Возврат».

Если деталь не подошла, позвоните оператору и назовите номер заказа.$p21$ WHERE slug = $p21$warranty$p21$ AND body_ru = $p21$Мы продаём два разных товара, и гарантия у них разная.

## Детали с разборки
Это б/у детали со снятых машин. Мы гарантируем, что деталь — та самая, что на фото и в описании, и что её состояние соответствует указанному. Срок гарантии и её условия оператор называет при подтверждении заказа: он зависит от детали и её состояния.

## Новые расходники
Фильтры, масла, прокладки и прочие новые детали идут с гарантией производителя. Чек сохраняйте: без него подтвердить покупку сложнее.

## Что проверить при получении
- Деталь целая, без новых трещин и сколов.
- Номер и бирка совпадают с тем, что указано в заказе.
- Посадочные места, резьба и разъёмы не сорваны.
- Метки и наклейки магазина на месте — они нужны для возврата.

## Что гарантией не закрывается
- Двигатели, коробки и агрегаты в сборе — на них возврата нет, это отдельно оговаривается в заказе.
- Поломка из-за неправильной установки.
- Деталь, выбранная вопреки рекомендации подборщика.
- Естественный износ б/у детали за пределами заявленного состояния.

Если деталь не подошла, звоните оператору с 8:00 до 20:00: разберёмся по заказу и по фото выдачи.

_Текст о гарантии проверяет юрист. Окончательные формулировки могут быть уточнены._$p21$;
UPDATE site_pages SET body_ro = $p21$Piesa folosită o vindem așa cum este arătată în fotografie și descrisă în fișă. Starea este indicată separat pentru fiecare piesă.

## Termenul de garanție
Depinde de piesă și de starea ei, de aceea îl comunică operatorul la confirmarea comenzii. Dacă nu l-ați auzit, întrebați.

## Ce verificați la primire
- Numărul și marcajul nostru de pe piesă corespund comenzii.
- Nu există fisuri sau ciobituri noi, filetul și conectorii sunt întregi.

## Când garanția nu ajută
Dacă piesa s-a defectat din cauza montajului greșit sau s-a uzat în limita stării indicate în fișă. Ce piese nu se returnează este scris pe pagina „Retur”.

Dacă piesa nu s-a potrivit, sunați operatorul și spuneți numărul comenzii.$p21$ WHERE slug = $p21$warranty$p21$ AND body_ro = $p21$Vindem două tipuri de marfă, iar garanția este diferită.

## Piese de la dezmembrări
Sunt piese folosite, scoase de pe automobile. Garantăm că piesa este exact cea din fotografie și din descriere și că starea ei corespunde celei indicate. Termenul de garanție și condițiile le comunică operatorul la confirmarea comenzii: depind de piesă și de starea ei.

## Consumabile noi
Filtrele, uleiurile, garniturile și alte piese noi au garanția producătorului. Păstrați bonul: fără el este mai greu de confirmat cumpărarea.

## Ce să verificați la primire
- Piesa este întreagă, fără fisuri și ciobituri noi.
- Numărul și eticheta corespund cu cele din comandă.
- Locurile de montaj, filetul și conectorii nu sunt rupte.
- Marcajele și etichetele magazinului sunt la locul lor — sunt necesare pentru retur.

## Ce nu acoperă garanția
- Motoarele, cutiile și agregatele complete — pentru ele nu există retur, se stipulează separat în comandă.
- Defectarea din cauza montajului greșit.
- Piesa aleasă contrar recomandării consultantului.
- Uzura naturală a unei piese folosite, în limita stării declarate.

Dacă piesa nu s-a potrivit, sunați operatorul între 8:00 și 20:00.

_Textul despre garanție este verificat de jurist. Formulările finale pot fi precizate._$p21$;
UPDATE site_pages SET seo_title = $p21$Гарантия на детали с разборки$p21$ WHERE slug = $p21$warranty$p21$ AND seo_title = $p21$Гарантия на детали с разборки — NAA.md$p21$;
UPDATE site_pages SET seo_description = $p21$Деталь соответствует фото и описанию в карточке. Срок гарантии зависит от детали, его называет оператор при подтверждении заказа.$p21$ WHERE slug = $p21$warranty$p21$ AND seo_description = $p21$Что мы гарантируем на б/у детали и новые расходники, как проверить деталь при получении и что делать, если она не подошла.$p21$;
UPDATE site_pages SET body_ru = $p21$Склад: пн–пт 9–18, сб 9–14, вс выходной · Звонки: пн–пт 8–20, сб 9–14 · Писать можно в любое время

На звонки отвечаем с 8 утра, а склад открывается в 9: позвонить можно раньше, а забрать деталь только в часы работы склада. Сообщения в Viber и Telegram принимаем в любое время, ответ придёт в часы звонков.

## Как удобнее
Если детали нет в каталоге, позвоните: многое с машин-доноров ещё не выложено на сайт. Фото сломанной детали проще прислать в Viber или Telegram. Перед приездом на склад позвоните, чтобы деталь достали.

Отвечаем на русском и румынском, по телефону и в переписке.$p21$ WHERE slug = $p21$contacts$p21$ AND body_ru = $p21$Звоните, пишите в Viber или Telegram, приезжайте на склад. Оператор отвечает с 8:00 до 20:00 — без автоответчиков и ботов, отвечает человек.

## Как лучше связаться
- Нужна деталь, которой нет в каталоге — звоните: мы знаем, что лежит на складе, и посмотрим по машинам-донорам.
- Хотите показать фото сломанной детали — Viber или Telegram.
- Приехать посмотреть деталь вживую — приезжайте в часы работы точки, но позвоните заранее, чтобы её достали.

## Когда мы отвечаем, а когда работает точка
Оператор на телефоне с 8:00 до 20:00. Склад и точка выдачи открыты с 9:00 до 18:00. Это разные часы: позвонить можно раньше и позже, а забрать деталь — только когда открыт склад.$p21$;
UPDATE site_pages SET body_ro = $p21$Depozit: lun–vin 9–18, sâm 9–14, duminică liber · Apeluri: lun–vin 8–20, sâm 9–14 · Ne puteți scrie oricând

La telefon răspundem de la ora 8, iar depozitul se deschide la 9: puteți suna mai devreme, dar piesa se ridică doar în orele de lucru ale depozitului. Mesajele pe Viber și Telegram le primim oricând, răspunsul vine în orele de apel.

## Cum e mai comod
Dacă piesa nu este în catalog, sunați: multe piese de pe automobilele donatoare nu sunt încă pe site. Fotografia piesei defecte e mai simplu de trimis pe Viber sau Telegram. Înainte de a veni la depozit, sunați ca piesa să fie scoasă.

Răspundem în rusă și în română, la telefon și în mesaje.$p21$ WHERE slug = $p21$contacts$p21$ AND body_ro = $p21$Sunați, scrieți pe Viber sau Telegram, veniți la depozit. Operatorul răspunde între 8:00 și 20:00 — fără roboți, răspunde o persoană.

## Cum e mai bine să ne contactați
- Vă trebuie o piesă care nu este în catalog — sunați: știm ce avem la depozit și verificăm pe automobilele donatoare.
- Vreți să arătați o fotografie a piesei defecte — Viber sau Telegram.
- Vreți să vedeți piesa pe viu — veniți în orele de lucru ale punctului, dar sunați înainte.

## Când răspundem și când lucrează punctul
Operatorul este la telefon între 8:00 și 20:00. Depozitul și punctul de predare sunt deschise între 9:00 și 18:00. Sunt ore diferite: puteți suna mai devreme sau mai târziu, dar piesa o ridicați doar când depozitul este deschis.$p21$;
UPDATE site_pages SET seo_title = $p21$Контакты разборки в Слободзее, ул. Новосовицкая 25$p21$ WHERE slug = $p21$contacts$p21$ AND seo_title = $p21$Контакты NAA.md — Слободзея, ул. Новосовицкая 25$p21$;
UPDATE site_pages SET seo_description = $p21$Склад: пн–пт 9–18, сб 9–14, вс выходной. Звонки: пн–пт 8–20, сб 9–14. Писать в Viber и Telegram можно в любое время, на русском или румынском.$p21$ WHERE slug = $p21$contacts$p21$ AND seo_description = $p21$Адрес склада, часы работы точки и оператора, телефоны ПМР и Молдовы, Viber и Telegram.$p21$;
UPDATE site_pages SET body_ru = $p21$Мы разбираем машины в Слободзее и продаём с них детали. На площадке около 150 машин-доноров, многие стоят в сборе, вместе с мотором и коробкой. Ещё продаём новые расходники.

## Как идёт заказ
Находите деталь в каталоге или звоните. Оператор проверяет наличие и состояние, называет цену и способ получения. Платите при получении или переводом после подтверждения.

## Если детали нет на сайте
Каталог пополняется постепенно, и не всё снятое уже выложено. Спросите оператора: он проверит машины на площадке.

## Куда отправляем
По всему ПМР и Молдове: маршруткой, нашей машиной или почтой. Можно забрать и самому со склада. Говорим на русском и румынском.

Подбора по VIN и госномеру у нас нет: деталь подбираем по марке, модели, кузову и номеру детали.$p21$ WHERE slug = $p21$about$p21$ AND body_ru = $p21$NAA.md — разборка автомобилей в Слободзее. Мы разбираем машины и продаём с них детали, а рядом держим новые расходники, которые чаще всего нужны вместе с б/у деталью.

## Что у нас есть
- Детали примерно с 150 машин-доноров. Многие машины стоят в сборе — можно взять мотор или коробку целиком.
- Новые расходники: фильтры, прокладки, масла и прочее, что меняют заодно.
- Знание того, что лежит на складе. Если детали нет в каталоге — спросите, часто она есть, просто ещё не выложена.

## Как мы работаем
Вы находите деталь в каталоге или звоните. Оператор проверяет наличие и состояние, называет итог и способ получения. Платите при получении или переводом после подтверждения — предоплату до разговора мы не просим.

## Где мы работаем
ПМР и Молдова. Самовывоз в Слободзее, доставка до 20 км по договорённости, дальше — маршруткой или службой доставки. Говорим по-русски и по-румынски.

## Чего мы не делаем
- Не подбираем по VIN и госномеру: такого поиска у нас нет.
- Не обещаем «ответ за 15 минут» и круглосуточную работу. Оператор отвечает с 8:00 до 20:00.
- Не продаём детали, состояние которых не видели сами.$p21$;
UPDATE site_pages SET body_ro = $p21$Dezmembrăm automobile în Slobozia și vindem piesele de pe ele. În parcare sunt circa 150 de automobile donatoare, multe sunt întregi, cu motor și cutie de viteze. Vindem și consumabile noi.

## Cum decurge comanda
Găsiți piesa în catalog sau sunați. Operatorul verifică stocul și starea, spune prețul și modul de primire. Plătiți la primire sau prin transfer după confirmare.

## Dacă piesa nu este pe site
Catalogul se completează treptat și nu tot ce s-a demontat este deja publicat. Întrebați operatorul: el verifică mașinile din parcare.

## Unde expediem
În toată Transnistria și Moldova: cu maxi-taxi, cu mașina noastră sau prin poștă. Piesa poate fi ridicată și personal de la depozit. Vorbim rusește și românește.

Nu căutăm după VIN sau număr de înmatriculare: piesa o selectăm după marcă, model, caroserie și numărul piesei.$p21$ WHERE slug = $p21$about$p21$ AND body_ro = $p21$NAA.md este o dezmembrare auto în Slobozia. Dezmembrăm automobile și vindem piese de pe ele, iar alături ținem consumabile noi, care sunt cel mai des necesare împreună cu o piesă folosită.

## Ce avem
- Piese de pe aproximativ 150 de automobile donatoare. Multe mașini sunt întregi — se poate lua motorul sau cutia complet.
- Consumabile noi: filtre, garnituri, uleiuri și tot ce se schimbă odată cu piesa.
- Știm ce este la depozit. Dacă piesa nu este în catalog, întrebați: deseori există, doar nu a fost încă publicată.

## Cum lucrăm
Găsiți piesa în catalog sau sunați. Operatorul verifică stocul și starea, comunică totalul și modul de primire. Plătiți la primire sau prin transfer după confirmare — avans înainte de discuție nu cerem.

## Unde lucrăm
Transnistria și Moldova. Ridicare personală în Slobozia, livrare până la 20 km prin înțelegere, mai departe cu maxi-taxi sau serviciu de curierat. Vorbim rusește și românește.

## Ce nu facem
- Nu selectăm după VIN sau număr de înmatriculare: această căutare nu există la noi.
- Nu promitem „răspuns în 15 minute" și lucru non-stop. Operatorul răspunde între 8:00 și 20:00.
- Nu vindem piese a căror stare nu am văzut-o personal.$p21$;
UPDATE site_pages SET seo_title = $p21$О разборке в Слободзее$p21$ WHERE slug = $p21$about$p21$ AND seo_title = $p21$О компании NAA.md — разборка в Слободзее$p21$;
UPDATE site_pages SET seo_description = $p21$Разборка в Слободзее: б/у детали примерно со 150 машин-доноров и новые расходники. Самовывоз и доставка по ПМР и Молдове.$p21$ WHERE slug = $p21$about$p21$ AND seo_description = $p21$Разборка автомобилей в Слободзее: детали примерно с 150 машин-доноров, новые расходники, подбор по марке и модели.$p21$;
UPDATE site_pages SET seo_title = $p21$Автосервис в Слободзее$p21$ WHERE slug = $p21$autoservice$p21$ AND seo_title = $p21$Автосервис в Слободзее — NAA.md$p21$;
UPDATE site_pages SET seo_description = $p21$Поможем поставить деталь, купленную на разборке. Запись и стоимость по телефону.$p21$ WHERE slug = $p21$autoservice$p21$ AND seo_description = $p21$Поможем поставить деталь, купленную на разборке. Запись и стоимость — по телефону, оператор отвечает с 8:00 до 20:00.$p21$;
UPDATE site_pages SET seo_title = $p21$Русификация магнитолы и приборной панели$p21$ WHERE slug = $p21$russification$p21$ AND seo_title = $p21$Русификация магнитолы и приборной панели — NAA.md$p21$;
UPDATE site_pages SET seo_description = $p21$Русское меню в штатной магнитоле и приборной панели. Срок и стоимость называем по телефону.$p21$ WHERE slug = $p21$russification$p21$ AND seo_description = $p21$Русское меню в штатной магнитоле и приборной панели. Срок и стоимость — по телефону, оператор отвечает с 8:00 до 20:00.$p21$;
UPDATE site_pages SET body_ru = $p21$Здесь машины, которые стоят у нас на площадке. С каждой можно заказать детали, а некоторые продаём целиком.

## Как купить машину целиком
Позвоните и скажите, что ищете: марку, бюджет, нужна машина на ходу или на запчасти. Оператор расскажет, что есть сейчас, в каком состоянии и за сколько. Посмотреть машину можно в часы работы склада.

Машины уходят быстро, поэтому наличие уточняйте по телефону.$p21$ WHERE slug = $p21$cars$p21$ AND body_ru = $p21$Иногда машина уходит целиком, а не по деталям. Такие машины стоят у нас на площадке, и их можно купить.

## Какие машины бывают
- Машины на ходу — можно посмотреть и послушать.
- Машины на запчасти — целые, но не на ходу: берут ради мотора, коробки или кузовных деталей.
- Машины после разборки — остатки кузова и то, что ещё не снято.

## Как купить
Позвоните и скажите, что ищете: марку, бюджет, на ходу или на запчасти. Оператор скажет, что есть сейчас, в каком состоянии и сколько стоит. Приезжайте смотреть в часы работы точки, с 9:00 до 18:00.

Список машин на этой странице владелец ведёт вручную. Актуальное наличие всегда уточняйте по телефону — машины уходят быстро.$p21$;
UPDATE site_pages SET body_ro = $p21$Aici sunt mașinile din parcarea noastră. De pe fiecare se pot comanda piese, iar unele le vindem întregi.

## Cum cumpărați o mașină întreagă
Sunați și spuneți ce căutați: marca, bugetul, funcțională sau pentru piese. Operatorul vă spune ce există acum, în ce stare și la ce preț. Mașina se poate vedea în orele de lucru ale depozitului.

Mașinile pleacă repede, de aceea verificați disponibilitatea la telefon.$p21$ WHERE slug = $p21$cars$p21$ AND body_ro = $p21$Uneori o mașină pleacă întreagă, nu pe piese. Astfel de mașini sunt la noi în parcare și pot fi cumpărate.

## Ce mașini sunt
- Mașini funcționale — se pot vedea și asculta.
- Mașini pentru piese — întregi, dar nefuncționale: se iau pentru motor, cutie sau piese de caroserie.
- Mașini după dezmembrare — ce a rămas din caroserie și ce nu a fost încă demontat.

## Cum se cumpără
Sunați și spuneți ce căutați: marca, bugetul, funcțională sau pentru piese. Operatorul vă spune ce este acum, în ce stare și cât costă. Veniți să vedeți între 9:00 și 18:00.

Lista mașinilor de pe această pagină este ținută manual de proprietar. Disponibilitatea curentă se verifică la telefon — mașinile pleacă repede.$p21$;
UPDATE site_pages SET seo_title = $p21$Машины-доноры и автомобили на продажу в Слободзее$p21$ WHERE slug = $p21$cars$p21$ AND seo_title = $p21$Продажа автомобилей — NAA.md, Слободзея$p21$;
UPDATE site_pages SET seo_description = $p21$Машины на разборке в Слободзее: с каких можно снять детали и какие продаются целиком. Состояние и цену называет оператор по телефону.$p21$ WHERE slug = $p21$cars$p21$ AND seo_description = $p21$Машины на продажу целиком и машины-доноры. Состояние и цену называет оператор по телефону.$p21$;
UPDATE site_pages SET seo_title = $p21$Автомойка в Слободзее$p21$ WHERE slug = $p21$carwash$p21$ AND seo_title = $p21$Автомойка в Слободзее — NAA.md$p21$;
UPDATE site_pages SET seo_description = $p21$Мойка кузова и салона рядом со складом запчастей. Запись и цена по телефону.$p21$ WHERE slug = $p21$carwash$p21$ AND seo_description = $p21$Мойка кузова и салона рядом со складом запчастей. Запись и цена — по телефону.$p21$;
UPDATE site_pages SET body_ru = $p21$Когда на складе появляется скидка или выгодный комплект, мы пишем о нём на этой странице.

Подходит ли ваша деталь под скидку, оператор скажет при подтверждении заказа.$p21$ WHERE slug = $p21$promotions$p21$ AND body_ru = $p21$Здесь собраны действующие предложения. Страницу ведёт владелец: когда акция заканчивается, он её убирает.

## Что бывает
- Скидка на детали с конкретной машины-донора, когда её нужно разобрать быстрее.
- Комплект вместо одной детали: взять пару или узел в сборе выгоднее, чем по отдельности.
- Новые расходники со скидкой при покупке б/у детали — фильтр или прокладку к мотору.

## Как узнать об акции
Спросите у оператора при подтверждении заказа: он видит склад и скажет, попадает ли ваша деталь под предложение.

Сейчас активных акций может не быть — это нормально. Предложения появляются, когда на склад попадает подходящая машина.$p21$;
UPDATE site_pages SET body_ro = $p21$Când la depozit apare o reducere sau un set avantajos, scriem despre el pe această pagină.

Dacă piesa dumneavoastră intră în reducere, vă spune operatorul la confirmarea comenzii.$p21$ WHERE slug = $p21$promotions$p21$ AND body_ro = $p21$Aici sunt ofertele în vigoare. Pagina este ținută de proprietar: când promoția se încheie, o scoate.

## Ce poate fi
- Reducere la piesele de pe un anumit automobil donator, când trebuie dezmembrat mai repede.
- Set în loc de o singură piesă: o pereche sau un agregat complet este mai avantajos decât separat.
- Consumabile noi cu reducere la cumpărarea unei piese folosite — un filtru sau o garnitură pentru motor.

## Cum aflați despre promoție
Întrebați operatorul la confirmarea comenzii: el vede depozitul și vă spune dacă piesa dumneavoastră intră în ofertă.

Acum s-ar putea să nu existe promoții active — este normal. Ofertele apar când la depozit ajunge o mașină potrivită.$p21$;
UPDATE site_pages SET seo_title = $p21$Акции и скидки на запчасти с разборки$p21$ WHERE slug = $p21$promotions$p21$ AND seo_title = $p21$Акции и скидки на запчасти — NAA.md$p21$;
UPDATE site_pages SET seo_description = $p21$Действующие скидки и комплекты на детали с разборки в Слободзее. Подходит ли ваша деталь, скажет оператор.$p21$ WHERE slug = $p21$promotions$p21$ AND seo_description = $p21$Действующие предложения разборки NAA.md. Условия каждой акции владелец ведёт вручную.$p21$;
UPDATE site_pages SET body_ru = $p21$Данные нужны нам, чтобы подтвердить заказ и передать вам деталь.

## Что мы просим
Имя и телефон, чтобы оператор перезвонил. Адрес, если выбрана доставка. Комментарий к заказу, если вы его написали.

## Как используем
Только чтобы обработать заказ: позвонить, подтвердить наличие, договориться о доставке и оплате. Сотрудники видят телефон не полностью и открывают его, когда это нужно для заказа. Каждое открытие записывается в журнал.

## Чего не делаем
Не продаём и не передаём данные для рекламы. Оплаты на сайте нет, поэтому данных банковских карт у нас нет. VIN и госномера не собираем.

## Что хранится в браузере
Корзина, избранное и просмотренные детали хранятся в вашем браузере. Очистка данных сайта в браузере их удаляет.

## Как удалить свои данные
Позвоните оператору и попросите удалить заказ и контакты. Удаляем, если по заказу нет незакрытых обязательств.$p21$ WHERE slug = $p21$privacy$p21$ AND body_ru = $p21$Мы собираем ровно столько данных, сколько нужно, чтобы довезти до вас деталь.

## Что мы просим
- Имя и телефон — чтобы оператор перезвонил и подтвердил заказ.
- Адрес — только если выбрана доставка.
- Комментарий к заказу — если вы его написали.

## Что мы с этим делаем
Используем, чтобы обработать заказ: позвонить, подтвердить наличие, согласовать доставку и оплату. Телефон в админке показан не полностью: сотрудник открывает его только когда это нужно для заказа, и это действие записывается в журнал.

## Чего мы не делаем
- Не продаём и не передаём данные третьим лицам для рекламы.
- Не принимаем на сайте оплату, поэтому данных карт у нас нет и быть не может.
- Не собираем VIN и госномера: такого поиска на сайте нет.

## Что хранится в вашем браузере
Корзина, избранное и просмотренные детали хранятся в самом браузере, а не у нас. Очистка данных сайта в браузере их удаляет.

## Как удалить свои данные
Позвоните оператору с 8:00 до 20:00 и попросите удалить заказ и контакты. Удаляем, если по заказу нет незакрытых обязательств.

_Текст политики проверяет юрист. Окончательные формулировки могут быть уточнены._$p21$;
UPDATE site_pages SET body_ro = $p21$Datele ne trebuie ca să confirmăm comanda și să vă predăm piesa.

## Ce cerem
Numele și telefonul, ca operatorul să vă sune. Adresa, dacă ați ales livrarea. Comentariul la comandă, dacă l-ați scris.

## Cum le folosim
Doar pentru a procesa comanda: să sunăm, să confirmăm stocul, să convenim livrarea și plata. Angajații văd telefonul parțial și îl deschid când este necesar pentru comandă. Fiecare deschidere se înscrie în jurnal.

## Ce nu facem
Nu vindem și nu transmitem date pentru publicitate. Pe site nu există plată, deci date de card nu avem. Nu colectăm VIN și numere de înmatriculare.

## Ce se păstrează în browser
Coșul, favoritele și piesele vizualizate se păstrează în browserul dumneavoastră. Ștergerea datelor site-ului din browser le elimină.

## Cum vă ștergeți datele
Sunați operatorul și cereți ștergerea comenzii și a contactelor. Ștergem dacă pe comandă nu există obligații neîncheiate.$p21$ WHERE slug = $p21$privacy$p21$ AND body_ro = $p21$Colectăm exact atâtea date cât este nevoie ca să vă aducem piesa.

## Ce cerem
- Numele și telefonul — ca operatorul să vă sune și să confirme comanda.
- Adresa — doar dacă ați ales livrarea.
- Comentariul la comandă — dacă l-ați scris.

## Ce facem cu ele
Le folosim pentru a procesa comanda: să sunăm, să confirmăm stocul, să convenim livrarea și plata. În panoul de administrare telefonul este afișat parțial: angajatul îl deschide doar când este necesar, iar acțiunea se înscrie în jurnal.

## Ce nu facem
- Nu vindem și nu transmitem date terților pentru publicitate.
- Nu încasăm plăți pe site, deci date de card nu avem și nu putem avea.
- Nu colectăm VIN și numere de înmatriculare: această căutare nu există pe site.

## Ce se păstrează în browserul dumneavoastră
Coșul, favoritele și piesele vizualizate se păstrează în browser, nu la noi. Ștergerea datelor site-ului din browser le elimină.

## Cum vă ștergeți datele
Sunați operatorul între 8:00 și 20:00 și cereți ștergerea comenzii și a contactelor. Ștergem dacă pe comandă nu există obligații neîncheiate.

_Textul politicii este verificat de jurist. Formulările finale pot fi precizate._$p21$;
UPDATE site_pages SET seo_title = $p21$Политика конфиденциальности$p21$ WHERE slug = $p21$privacy$p21$ AND seo_title = $p21$Политика конфиденциальности — NAA.md$p21$;
UPDATE site_pages SET seo_description = $p21$Какие данные собирает сайт разборки, зачем они нужны и как их удалить.$p21$ WHERE slug = $p21$privacy$p21$ AND seo_description = $p21$Какие данные собирает сайт NAA.md, зачем они нужны и как их удалить.$p21$;
UPDATE site_pages SET body_ru = $p21$Работа на разборке в Слободзее. Резюме не обязательно: позвоните или напишите в Viber или Telegram и расскажите, что умеете.

Открытые вакансии ниже. Зарплату и график обсуждаем лично.$p21$ WHERE slug = $p21$vacancies$p21$ AND body_ru = $p21$Нам нужны руки и люди, которые разбираются в машинах. Резюме не обязательно — позвоните и расскажите, что умеете.

## Кого ищем
- Разборщик: снимать детали с машин, аккуратно и без лишних поломок.
- Подборщик деталей: знать, что подойдёт на какую машину, и уметь объяснить это покупателю.
- Помощник на склад: принять, разметить, положить на место, выдать.

## Что от нас
Работа в Слободзее, на одной площадке. Зарплату и график обсуждаем лично — зависит от опыта и от того, что вы умеете.

## Как откликнуться
Позвоните с 8:00 до 20:00 или напишите в Viber или Telegram. Скажите, на какую работу и какой у вас опыт.$p21$;
UPDATE site_pages SET body_ro = $p21$Lucru la dezmembrarea din Slobozia. CV-ul nu este obligatoriu: sunați sau scrieți pe Viber sau Telegram și spuneți ce știți să faceți.

Posturile deschise sunt mai jos. Salariul și programul le discutăm personal.$p21$ WHERE slug = $p21$vacancies$p21$ AND body_ro = $p21$Avem nevoie de oameni care se descurcă cu mașinile. CV-ul nu este obligatoriu — sunați și spuneți ce știți să faceți.

## Pe cine căutăm
- Dezmembrator: să demonteze piese de pe mașini, cu grijă.
- Consultant de piese: să știe ce se potrivește pe fiecare mașină și să poată explica cumpărătorului.
- Ajutor la depozit: să primească, să marcheze, să aranjeze și să predea.

## Ce oferim
Lucru în Slobozia, pe o singură platformă. Salariul și programul le discutăm personal — depind de experiență.

## Cum aplicați
Sunați între 8:00 și 20:00 sau scrieți pe Viber sau Telegram. Spuneți pentru ce post și ce experiență aveți.$p21$;
UPDATE site_pages SET seo_title = $p21$Работа на разборке в Слободзее$p21$ WHERE slug = $p21$vacancies$p21$ AND seo_title = $p21$Работа в NAA.md — Слободзея$p21$;
UPDATE site_pages SET seo_description = $p21$Открытые вакансии разборки в Слободзее. Условия обсуждаем лично, резюме не обязательно.$p21$ WHERE slug = $p21$vacancies$p21$ AND seo_description = $p21$Кого мы ищем на разборку в Слободзее и как с нами связаться.$p21$;
UPDATE site_pages SET body_ru = $p21$Пишем, какие машины поступили на разборку и какие детали с них уже сняты. Здесь же изменения в работе склада и советы, как выбрать б/у деталь.$p21$ WHERE slug = $p21$media$p21$ AND body_ru = $p21$Короткие заметки о том, что происходит на складе. Страницу ведёт владелец вручную.

## О чём пишем
- Пришла новая машина-донор: марка, модель, год — значит, появятся детали с неё.
- Изменились часы работы или условия доставки.
- Полезное из практики: на что смотреть при покупке б/у детали, что меняют заодно.

Пока записей нет — здесь появится первая, как только владелец её добавит.$p21$;
UPDATE site_pages SET body_ro = $p21$Scriem ce mașini au ajuns la dezmembrare și ce piese au fost deja demontate de pe ele. Tot aici sunt schimbările în lucrul depozitului și sfaturi despre alegerea unei piese folosite.$p21$ WHERE slug = $p21$media$p21$ AND body_ro = $p21$Note scurte despre ce se întâmplă la depozit. Pagina este ținută manual de proprietar.

## Despre ce scriem
- A venit un automobil donator nou: marca, modelul, anul — deci vor apărea piese de pe el.
- S-au schimbat orele de lucru sau condițiile de livrare.
- Lucruri utile din practică: la ce să vă uitați când cumpărați o piesă folosită.

Deocamdată nu există înregistrări — prima va apărea când proprietarul o va adăuga.$p21$;
UPDATE site_pages SET seo_title = $p21$Новости разборки в Слободзее$p21$ WHERE slug = $p21$media$p21$ AND seo_title = $p21$Новости NAA.md$p21$;
UPDATE site_pages SET seo_description = $p21$Какие машины разобрали, что изменилось в работе склада и как выбрать б/у деталь.$p21$ WHERE slug = $p21$media$p21$ AND seo_description = $p21$Что нового на разборке: поступления машин-доноров, изменения в работе, полезные заметки.$p21$;
UPDATE site_pages SET body_ru = $p21$Отзывы покупателей из звонков и сообщений. Мы их не придумываем и не правим.

## Как оставить отзыв
Позвоните или напишите в Viber или Telegram и назовите номер заказа. Расскажите, подошла ли деталь, совпало ли состояние с описанием и сколько ждали доставку. Замечания нам тоже нужны.$p21$ WHERE slug = $p21$reviews$p21$ AND body_ru = $p21$Отзывы на этой странице добавляет владелец вручную, из звонков и сообщений. Выдуманных отзывов здесь нет — если страница пустая, значит, настоящих ещё не добавили.

## Как оставить отзыв
Позвоните оператору с 8:00 до 20:00 или напишите в Viber или Telegram. Скажите номер заказа и что хотите добавить — и хорошее, и плохое.

## Что нам полезнее всего услышать
- Подошла ли деталь и как прошла установка.
- Совпало ли состояние с тем, что назвал оператор.
- Сколько ждали доставку.$p21$;
UPDATE site_pages SET body_ro = $p21$Recenziile cumpărătorilor din apeluri și mesaje. Nu le inventăm și nu le corectăm.

## Cum lăsați o recenzie
Sunați sau scrieți pe Viber sau Telegram și spuneți numărul comenzii. Spuneți dacă piesa s-a potrivit, dacă starea a corespuns descrierii și cât ați așteptat livrarea. Observațiile ne sunt la fel de utile.$p21$ WHERE slug = $p21$reviews$p21$ AND body_ro = $p21$Recenziile de pe această pagină sunt adăugate manual de proprietar, din apeluri și mesaje. Recenzii inventate aici nu există — dacă pagina este goală, înseamnă că încă nu au fost adăugate recenzii reale.

## Cum lăsați o recenzie
Sunați operatorul între 8:00 și 20:00 sau scrieți pe Viber sau Telegram. Spuneți numărul comenzii și ce vreți să adăugați — și bun, și rău.

## Ce ne este cel mai util să auzim
- Dacă piesa s-a potrivit și cum a mers montajul.
- Dacă starea a corespuns cu ce a spus operatorul.
- Cât ați așteptat livrarea.$p21$;
UPDATE site_pages SET seo_title = $p21$Отзывы покупателей разборки в Слободзее$p21$ WHERE slug = $p21$reviews$p21$ AND seo_title = $p21$Отзывы о NAA.md$p21$;
UPDATE site_pages SET seo_description = $p21$Отзывы покупателей о деталях, доставке и работе оператора. Как оставить свой отзыв.$p21$ WHERE slug = $p21$reviews$p21$ AND seo_description = $p21$Что говорят покупатели разборки в Слободзее и как оставить отзыв.$p21$;
COMMIT;
