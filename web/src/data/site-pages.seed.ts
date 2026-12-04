// Стартовый текст страниц. Владелец правит его в «Сайт → Страницы» без программиста.
// Разметка простая: «## » — подзаголовок, «- » — пункт списка, пустая строка — новый абзац.
// П21: условия взяты из «Ответов владельца» (ПРОЕКТ.md) и docs/product-context.md. Адрес, часы и телефоны
// на странице показывает боковой блок контактов, поэтому в тексте они не повторяются.
// Тексты услуг (автосервис, русификация, мойка) пишет владелец перед запуском: здесь только их заголовки для поиска.
// Обновление уже заведённых страниц: scripts/p21-site-texts.mjs (меняет только то, что не правили руками).

export type PagePlacement = "nav" | "header" | "footer-company" | "footer-buyer" | "none";

export type SitePageSeed = {
  slug: string;
  titleRu: string;
  titleRo: string;
  bodyRu: string;
  bodyRo: string;
  image: string;
  seoTitle: string;
  seoDescription: string;
  showContacts: boolean;
  placement: PagePlacement;
  inHeader: boolean;
};

export const sitePagesSeed: SitePageSeed[] = [
  {
    slug: "delivery",
    titleRu: "Доставка",
    titleRo: "Livrare",
    image: "/images/banners/maintenance-kit-wide.png",
    seoTitle: "Доставка запчастей по ПМР и Молдове",
    seoDescription: "Самовывоз со склада в Слободзее. Отправляем в Тирасполь, Бендеры, Кишинёв и в любую точку ПМР и Молдовы маршруткой, нашей машиной или почтой.",
    inHeader: true,
    showContacts: true,
    placement: "footer-buyer",
    bodyRu: `Отправляем детали в любую точку ПМР и Молдовы: по Слободзее, в Тирасполь, Бендеры, Кишинёв и дальше. Везём маршруткой, своей машиной или отправляем почтой.

## Цена и способ
Тарифов по зонам нет. Способ и цену доставки оператор обговаривает с вами по телефону, когда подтверждает заказ: они зависят от детали и от того, куда её везти. Деталь уезжает после того, как вы подтвердили заказ и сумму.

## Самовывоз
Деталь можно забрать на складе в Слободзее в часы его работы. Позвоните перед приездом, чтобы её успели достать и подготовить к осмотру.

Онлайн-оплаты на сайте нет: платите при получении или переводом после подтверждения заказа.`,
    bodyRo: `Expediem piese în orice localitate din Transnistria și Moldova: prin Slobozia, la Tiraspol, Tighina, Chișinău și mai departe. Le trimitem cu maxi-taxi, cu mașina noastră sau prin poștă.

## Prețul și modul
Nu avem tarife pe zone. Modul și prețul livrării le stabilește operatorul cu dumneavoastră la telefon, când confirmă comanda: depind de piesă și de destinație. Piesa pleacă după ce ați confirmat comanda și suma.

## Ridicare personală
Piesa poate fi ridicată de la depozitul din Slobozia în orele de lucru. Sunați înainte de a veni, ca piesa să fie scoasă și pregătită pentru examinare.

Pe site nu există plată online: plătiți la primire sau prin transfer după confirmarea comenzii.`,
  },
  {
    slug: "payment",
    titleRu: "Оплата",
    titleRo: "Plata",
    image: "/images/categories/fasteners.png",
    seoTitle: "Оплата запчастей при получении или переводом",
    seoDescription: "Платите при получении или переводом после того, как оператор подтвердил заказ. Цены в рублях ПМР, онлайн-оплаты на сайте нет.",
    inHeader: false,
    showContacts: true,
    placement: "footer-buyer",
    bodyRu: `Платить нужно только после того, как оператор подтвердил наличие детали и назвал итоговую сумму.

## При получении
Забираете деталь на складе или при доставке, осматриваете и платите на месте.

## Переводом
Если деталь едет маршруткой или почтой, оператор после подтверждения заказа присылает реквизиты. Деталь отправляем, когда перевод пришёл.

## В какой валюте
Все цены на сайте в рублях ПМР, оплата тоже в рублях. Точную сумму вместе с доставкой оператор подтверждает по телефону.

Оплаты картой на сайте, рассрочки и кредита нет. На покупку выдаём товарный чек: номер заказа, детали, суммы, способ оплаты и получения. Если для бухгалтерии нужен фискальный чек, скажите об этом оператору заранее.`,
    bodyRo: `Plătiți doar după ce operatorul a confirmat că piesa există și a comunicat suma finală.

## La primire
Ridicați piesa de la depozit sau la livrare, o examinați și plătiți pe loc.

## Prin transfer
Dacă piesa vine cu maxi-taxi sau prin poștă, operatorul trimite datele de plată după confirmarea comenzii. Expediem piesa când transferul a sosit.

## Prețurile
Prețurile în lei sunt calculate după cursul magazinului, ca orientare. Plata se face în ruble transnistrene, iar suma exactă cu livrare o confirmă operatorul la telefon.

Pe site nu există plată cu cardul, rate sau credit. La cumpărare eliberăm un bon de marfă: numărul comenzii, piesele, sumele, modul de plată și de primire. Dacă aveți nevoie de bon fiscal pentru contabilitate, spuneți-i operatorului din timp.`,
  },
  {
    slug: "returns",
    titleRu: "Возврат",
    titleRo: "Retur",
    image: "/images/categories/engine.png",
    seoTitle: "Возврат запчастей: 2 дня, деталь с нашей меткой",
    seoDescription: "Вернуть деталь можно в течение 2 дней, если на ней наша метка. Новые расходники, моторы и громоздкие детали не возвращаются. Доставку обратно оплачивает покупатель.",
    inHeader: false,
    showContacts: true,
    placement: "footer-buyer",
    bodyRu: `Вернуть деталь можно в течение 2 дней. Принимаем только деталь с нашей меткой: по ней видно, что она с нашего склада. Не срывайте метку, пока не убедились, что деталь подошла.

## Что не возвращается
Новые расходники, моторы и другие громоздкие детали, а также детали, которые могут испортиться при перевозке. Если в заказе есть такая деталь, оператор скажет об этом до подтверждения заказа.

## Как вернуть
Позвоните оператору и назовите номер заказа. Деталь можно привезти на склад самому, передать маршруткой или отправить почтой. Доставку обратно оплачивает покупатель.`,
    bodyRo: `Piesa poate fi returnată în termen de 2 zile. Primim doar piesa cu marcajul nostru: după el se vede că este de la depozitul nostru. Nu scoateți marcajul până nu v-ați convins că piesa se potrivește.

## Ce nu se returnează
Consumabilele noi, motoarele și alte piese voluminoase, precum și piesele care se pot deteriora la transport. Dacă în comandă există o astfel de piesă, operatorul vă spune asta înainte de confirmarea comenzii.

## Cum se returnează
Sunați operatorul și spuneți numărul comenzii. Piesa poate fi adusă la depozit personal, trimisă cu maxi-taxi sau prin poștă. Transportul la retur îl plătește cumpărătorul.`,
  },
  {
    slug: "warranty",
    titleRu: "Гарантия",
    titleRo: "Garanție",
    image: "/images/categories/brakes.png",
    seoTitle: "Гарантия на детали с разборки",
    seoDescription: "Деталь соответствует фото и описанию в карточке. Срок гарантии зависит от детали, его называет оператор при подтверждении заказа.",
    inHeader: false,
    showContacts: true,
    placement: "footer-buyer",
    bodyRu: `Б/у деталь продаём такой, какой она показана на фото и описана в карточке. Состояние указано у каждой детали отдельно.

## Срок гарантии
Он зависит от детали и её состояния, поэтому его называет оператор при подтверждении заказа. Если срок не прозвучал, спросите.

## Что проверить при получении
- Номер и наша метка на детали совпадают с заказом.
- Нет новых трещин и сколов, резьба и разъёмы целые.

## Когда гарантия не поможет
Если деталь сломалась из-за неправильной установки или износилась в пределах состояния, указанного в карточке. Какие детали не возвращаются, написано на странице «Возврат».

Если деталь не подошла, позвоните оператору и назовите номер заказа.`,
    bodyRo: `Piesa folosită o vindem așa cum este arătată în fotografie și descrisă în fișă. Starea este indicată separat pentru fiecare piesă.

## Termenul de garanție
Depinde de piesă și de starea ei, de aceea îl comunică operatorul la confirmarea comenzii. Dacă nu l-ați auzit, întrebați.

## Ce verificați la primire
- Numărul și marcajul nostru de pe piesă corespund comenzii.
- Nu există fisuri sau ciobituri noi, filetul și conectorii sunt întregi.

## Când garanția nu ajută
Dacă piesa s-a defectat din cauza montajului greșit sau s-a uzat în limita stării indicate în fișă. Ce piese nu se returnează este scris pe pagina „Retur”.

Dacă piesa nu s-a potrivit, sunați operatorul și spuneți numărul comenzii.`,
  },
  {
    slug: "contacts",
    titleRu: "Контакты",
    titleRo: "Contacte",
    image: "",
    seoTitle: "Контакты разборки в Слободзее, ул. Новосовицкая 25",
    seoDescription: "Склад: пн–пт 9–18, сб 9–14, вс выходной. Звонки: пн–пт 8–20, сб 9–14. Писать в Viber и Telegram можно в любое время, на русском или румынском.",
    inHeader: true,
    showContacts: true,
    placement: "none",
    bodyRu: `Склад: пн–пт 9–18, сб 9–14, вс выходной · Звонки: пн–пт 8–20, сб 9–14 · Писать можно в любое время

На звонки отвечаем с 8 утра, а склад открывается в 9: позвонить можно раньше, а забрать деталь только в часы работы склада. Сообщения в Viber и Telegram принимаем в любое время, ответ придёт в часы звонков.

## Как удобнее
Если детали нет в каталоге, позвоните: многое с машин-доноров ещё не выложено на сайт. Фото сломанной детали проще прислать в Viber или Telegram. Перед приездом на склад позвоните, чтобы деталь достали.

Отвечаем на русском и румынском, по телефону и в переписке.`,
    bodyRo: `Depozit: lun–vin 9–18, sâm 9–14, duminică liber · Apeluri: lun–vin 8–20, sâm 9–14 · Ne puteți scrie oricând

La telefon răspundem de la ora 8, iar depozitul se deschide la 9: puteți suna mai devreme, dar piesa se ridică doar în orele de lucru ale depozitului. Mesajele pe Viber și Telegram le primim oricând, răspunsul vine în orele de apel.

## Cum e mai comod
Dacă piesa nu este în catalog, sunați: multe piese de pe automobilele donatoare nu sunt încă pe site. Fotografia piesei defecte e mai simplu de trimis pe Viber sau Telegram. Înainte de a veni la depozit, sunați ca piesa să fie scoasă.

Răspundem în rusă și în română, la telefon și în mesaje.`,
  },
  {
    slug: "about",
    titleRu: "О компании",
    titleRo: "Despre companie",
    image: "/images/team/parts-expert.png",
    seoTitle: "О разборке в Слободзее",
    seoDescription: "Разборка в Слободзее: б/у детали примерно со 150 машин-доноров и новые расходники. Самовывоз и доставка по ПМР и Молдове.",
    inHeader: true,
    showContacts: true,
    placement: "footer-company",
    bodyRu: `Мы разбираем машины в Слободзее и продаём с них детали. На площадке около 150 машин-доноров, многие стоят в сборе, вместе с мотором и коробкой. Ещё продаём новые расходники.

## Как идёт заказ
Находите деталь в каталоге или звоните. Оператор проверяет наличие и состояние, называет цену и способ получения. Платите при получении или переводом после подтверждения.

## Если детали нет на сайте
Каталог пополняется постепенно, и не всё снятое уже выложено. Спросите оператора: он проверит машины на площадке.

## Куда отправляем
По всему ПМР и Молдове: маршруткой, нашей машиной или почтой. Можно забрать и самому со склада. Говорим на русском и румынском.

Подбора по VIN и госномеру у нас нет: деталь подбираем по марке, модели, кузову и номеру детали.`,
    bodyRo: `Dezmembrăm automobile în Slobozia și vindem piesele de pe ele. În parcare sunt circa 150 de automobile donatoare, multe sunt întregi, cu motor și cutie de viteze. Vindem și consumabile noi.

## Cum decurge comanda
Găsiți piesa în catalog sau sunați. Operatorul verifică stocul și starea, spune prețul și modul de primire. Plătiți la primire sau prin transfer după confirmare.

## Dacă piesa nu este pe site
Catalogul se completează treptat și nu tot ce s-a demontat este deja publicat. Întrebați operatorul: el verifică mașinile din parcare.

## Unde expediem
În toată Transnistria și Moldova: cu maxi-taxi, cu mașina noastră sau prin poștă. Piesa poate fi ridicată și personal de la depozit. Vorbim rusește și românește.

Nu căutăm după VIN sau număr de înmatriculare: piesa o selectăm după marcă, model, caroserie și numărul piesei.`,
  },
  {
    slug: "autoservice",
    titleRu: "Автосервис",
    titleRo: "Service auto",
    image: "/images/banners/autoservice-banner.png",
    seoTitle: "Автосервис в Слободзее",
    seoDescription: "Поможем поставить деталь, купленную на разборке. Запись и стоимость по телефону.",
    inHeader: false,
    showContacts: true,
    placement: "nav",
    bodyRu: `Купили деталь и нужен кто-то, кто её поставит — звоните. Договариваемся по телефону: смотрим, что за работа, называем срок и стоимость.

## Чем помогаем
- Поставить деталь, купленную у нас.
- Посмотреть, та ли деталь нужна, пока машина на подъёмнике.
- Снять с вашей машины узел, который вы хотите продать или заменить.

## Как записаться
Только по телефону. Оператор отвечает с 8:00 до 20:00, работы ведутся в часы работы точки — с 9:00 до 18:00. Онлайн-записи и расчёта стоимости на сайте нет: цена зависит от машины и от того, что реально придётся делать.

Заранее скажите марку, модель, год и что нужно сделать — так разговор будет короче.`,
    bodyRo: `Ați cumpărat o piesă și aveți nevoie de cineva să o monteze — sunați. Ne înțelegem la telefon: vedem despre ce lucrare este vorba, spunem termenul și costul.

## Cu ce ajutăm
- Montăm piesa cumpărată la noi.
- Verificăm dacă este chiar piesa necesară, cât timp mașina este pe elevator.
- Demontăm de pe mașina dumneavoastră agregatul pe care vreți să îl vindeți sau să îl schimbați.

## Cum vă programați
Doar la telefon. Operatorul răspunde între 8:00 și 20:00, lucrările se fac în orele punctului — între 9:00 și 18:00. Programare online și calcul de preț pe site nu există: prețul depinde de mașină și de ce trebuie făcut efectiv.

Spuneți din start marca, modelul, anul și ce trebuie făcut.`,
  },
  {
    slug: "russification",
    titleRu: "Русификация",
    titleRo: "Rusificare",
    image: "/images/categories/interior.png",
    seoTitle: "Русификация магнитолы и приборной панели",
    seoDescription: "Русское меню в штатной магнитоле и приборной панели. Срок и стоимость называем по телефону.",
    inHeader: false,
    showContacts: true,
    placement: "nav",
    bodyRu: `Машина пришла из-за границы и меню в магнитоле не на русском — поможем. Делаем русское меню в штатной магнитоле и приборной панели.

## Что обычно просят
- Русское меню в штатной магнитоле.
- Русский язык в приборной панели и бортовом компьютере.
- Голосовые подсказки навигации на русском, если машина их поддерживает.

## Что нужно знать заранее
Не каждую машину можно русифицировать: это зависит от марки, года и конкретной прошивки. Поэтому сначала звонок: называете марку, модель, год и что за магнитола, и мы говорим, берёмся или нет.

Срок и стоимость называем по телефону. Онлайн-расчёта на сайте нет. Оператор отвечает с 8:00 до 20:00, работы — в часы работы точки, с 9:00 до 18:00.`,
    bodyRo: `Mașina a venit din străinătate și meniul casetofonului nu este în rusă — vă ajutăm. Facem meniu rusesc în casetofonul din fabrică și în tabloul de bord.

## Ce se cere de obicei
- Meniu rusesc în casetofonul din fabrică.
- Limba rusă în tabloul de bord și în computerul de bord.
- Indicații vocale de navigație în rusă, dacă mașina le suportă.

## Ce trebuie știut din start
Nu orice mașină poate fi rusificată: depinde de marcă, de an și de firmware. De aceea mai întâi un telefon: spuneți marca, modelul, anul și ce casetofon este, iar noi vă spunem dacă ne ocupăm.

Termenul și costul le comunicăm la telefon. Calcul online pe site nu există. Operatorul răspunde între 8:00 și 20:00, lucrările — între 9:00 și 18:00.`,
  },
  {
    slug: "cars",
    titleRu: "Автомобили в наличии",
    titleRo: "Automobile disponibile",
    image: "/images/hero/mercedes-sedan-parts.png",
    seoTitle: "Машины-доноры и автомобили на продажу в Слободзее",
    seoDescription: "Машины на разборке в Слободзее: с каких можно снять детали и какие продаются целиком. Состояние и цену называет оператор по телефону.",
    inHeader: false,
    showContacts: true,
    placement: "nav",
    bodyRu: `Здесь машины, которые стоят у нас на площадке. С каждой можно заказать детали, а некоторые продаём целиком.

## Как купить машину целиком
Позвоните и скажите, что ищете: марку, бюджет, нужна машина на ходу или на запчасти. Оператор расскажет, что есть сейчас, в каком состоянии и за сколько. Посмотреть машину можно в часы работы склада.

Машины уходят быстро, поэтому наличие уточняйте по телефону.`,
    bodyRo: `Aici sunt mașinile din parcarea noastră. De pe fiecare se pot comanda piese, iar unele le vindem întregi.

## Cum cumpărați o mașină întreagă
Sunați și spuneți ce căutați: marca, bugetul, funcțională sau pentru piese. Operatorul vă spune ce există acum, în ce stare și la ce preț. Mașina se poate vedea în orele de lucru ale depozitului.

Mașinile pleacă repede, de aceea verificați disponibilitatea la telefon.`,
  },
  {
    slug: "carwash",
    titleRu: "Автомойка",
    titleRo: "Spălătorie auto",
    image: "/images/posts/tires.png",
    seoTitle: "Автомойка в Слободзее",
    seoDescription: "Мойка кузова и салона рядом со складом запчастей. Запись и цена по телефону.",
    inHeader: false,
    showContacts: true,
    placement: "none",
    bodyRu: `Моем кузов и салон. Удобно, если машина уже приехала к нам за деталью или на работы.

## Что делаем
- Мойка кузова снаружи.
- Уборка салона: пылесос, панель, стёкла.
- Мойка двигательного отсека — по согласованию, не на каждой машине.

## Как записаться
По телефону, оператор отвечает с 8:00 до 20:00. Моем в часы работы точки, с 9:00 до 18:00. Цена зависит от машины и от того, насколько она грязная — называем по телефону или на месте. Онлайн-записи и прайса на сайте нет.`,
    bodyRo: `Spălăm caroseria și interiorul. Comod, dacă mașina a venit oricum la noi după o piesă sau pentru lucrări.

## Ce facem
- Spălarea exterioară a caroseriei.
- Curățarea interiorului: aspirator, bord, geamuri.
- Spălarea compartimentului motor — prin acord, nu pe orice mașină.

## Cum vă programați
La telefon, operatorul răspunde între 8:00 și 20:00. Spălăm între 9:00 și 18:00. Prețul depinde de mașină și de cât de murdară este — îl spunem la telefon sau pe loc. Programare online și listă de prețuri pe site nu există.`,
  },
  {
    slug: "promotions",
    titleRu: "Акции",
    titleRo: "Promoții",
    image: "/images/banners/maintenance-kit.png",
    seoTitle: "Акции и скидки на запчасти с разборки",
    seoDescription: "Действующие скидки и комплекты на детали с разборки в Слободзее. Подходит ли ваша деталь, скажет оператор.",
    inHeader: false,
    showContacts: false,
    placement: "nav",
    bodyRu: `Когда на складе появляется скидка или выгодный комплект, мы пишем о нём на этой странице.

Подходит ли ваша деталь под скидку, оператор скажет при подтверждении заказа.`,
    bodyRo: `Când la depozit apare o reducere sau un set avantajos, scriem despre el pe această pagină.

Dacă piesa dumneavoastră intră în reducere, vă spune operatorul la confirmarea comenzii.`,
  },
  {
    slug: "privacy",
    titleRu: "Политика конфиденциальности",
    titleRo: "Politica de confidențialitate",
    image: "",
    seoTitle: "Политика конфиденциальности",
    seoDescription: "Какие данные собирает сайт разборки, зачем они нужны и как их удалить.",
    inHeader: false,
    showContacts: true,
    placement: "footer-company",
    bodyRu: `Данные нужны нам, чтобы подтвердить заказ и передать вам деталь.

## Что мы просим
Имя и телефон, чтобы оператор перезвонил. Адрес, если выбрана доставка. Комментарий к заказу, если вы его написали.

## Как используем
Только чтобы обработать заказ: позвонить, подтвердить наличие, договориться о доставке и оплате. Сотрудники видят телефон не полностью и открывают его, когда это нужно для заказа. Каждое открытие записывается в журнал.

## Чего не делаем
Не продаём и не передаём данные для рекламы. Оплаты на сайте нет, поэтому данных банковских карт у нас нет. VIN и госномера не собираем.

## Что хранится в браузере
Корзина, избранное и просмотренные детали хранятся в вашем браузере. Очистка данных сайта в браузере их удаляет.

## Как удалить свои данные
Позвоните оператору и попросите удалить заказ и контакты. Удаляем, если по заказу нет незакрытых обязательств.`,
    bodyRo: `Datele ne trebuie ca să confirmăm comanda și să vă predăm piesa.

## Ce cerem
Numele și telefonul, ca operatorul să vă sune. Adresa, dacă ați ales livrarea. Comentariul la comandă, dacă l-ați scris.

## Cum le folosim
Doar pentru a procesa comanda: să sunăm, să confirmăm stocul, să convenim livrarea și plata. Angajații văd telefonul parțial și îl deschid când este necesar pentru comandă. Fiecare deschidere se înscrie în jurnal.

## Ce nu facem
Nu vindem și nu transmitem date pentru publicitate. Pe site nu există plată, deci date de card nu avem. Nu colectăm VIN și numere de înmatriculare.

## Ce se păstrează în browser
Coșul, favoritele și piesele vizualizate se păstrează în browserul dumneavoastră. Ștergerea datelor site-ului din browser le elimină.

## Cum vă ștergeți datele
Sunați operatorul și cereți ștergerea comenzii și a contactelor. Ștergem dacă pe comandă nu există obligații neîncheiate.`,
  },
  {
    slug: "vacancies",
    titleRu: "Вакансии",
    titleRo: "Locuri de muncă",
    image: "/images/team/parts-expert.png",
    seoTitle: "Работа на разборке в Слободзее",
    seoDescription: "Открытые вакансии разборки в Слободзее. Условия обсуждаем лично, резюме не обязательно.",
    inHeader: true,
    showContacts: true,
    placement: "footer-company",
    bodyRu: `Работа на разборке в Слободзее. Резюме не обязательно: позвоните или напишите в Viber или Telegram и расскажите, что умеете.

Открытые вакансии ниже. Зарплату и график обсуждаем лично.`,
    bodyRo: `Lucru la dezmembrarea din Slobozia. CV-ul nu este obligatoriu: sunați sau scrieți pe Viber sau Telegram și spuneți ce știți să faceți.

Posturile deschise sunt mai jos. Salariul și programul le discutăm personal.`,
  },
  {
    slug: "media",
    titleRu: "Новости",
    titleRo: "Noutăți",
    image: "/images/posts/oil-change.png",
    seoTitle: "Новости разборки в Слободзее",
    seoDescription: "Какие машины разобрали, что изменилось в работе склада и как выбрать б/у деталь.",
    inHeader: false,
    showContacts: false,
    placement: "footer-company",
    bodyRu: `Пишем, какие машины поступили на разборку и какие детали с них уже сняты. Здесь же изменения в работе склада и советы, как выбрать б/у деталь.`,
    bodyRo: `Scriem ce mașini au ajuns la dezmembrare și ce piese au fost deja demontate de pe ele. Tot aici sunt schimbările în lucrul depozitului și sfaturi despre alegerea unei piese folosite.`,
  },
  {
    slug: "reviews",
    titleRu: "Отзывы клиентов",
    titleRo: "Recenziile clienților",
    image: "",
    seoTitle: "Отзывы покупателей разборки в Слободзее",
    seoDescription: "Отзывы покупателей о деталях, доставке и работе оператора. Как оставить свой отзыв.",
    inHeader: false,
    showContacts: true,
    placement: "footer-company",
    bodyRu: `Отзывы покупателей из звонков и сообщений. Мы их не придумываем и не правим.

## Как оставить отзыв
Позвоните или напишите в Viber или Telegram и назовите номер заказа. Расскажите, подошла ли деталь, совпало ли состояние с описанием и сколько ждали доставку. Замечания нам тоже нужны.`,
    bodyRo: `Recenziile cumpărătorilor din apeluri și mesaje. Nu le inventăm și nu le corectăm.

## Cum lăsați o recenzie
Sunați sau scrieți pe Viber sau Telegram și spuneți numărul comenzii. Spuneți dacă piesa s-a potrivit, dacă starea a corespuns descrierii și cât ați așteptat livrarea. Observațiile ne sunt la fel de utile.`,
  },
];
