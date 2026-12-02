// Проверка П16 и П17 настоящим браузером на production-сборке (локальная база).
//   node qa/p16p17-check.mjs [http://localhost:3000]
//
//  П16: баннер (черновик формы, «Включён» по умолчанию, цена и даты из места, пересечение дат, подтверждение,
//       журнал, виден на сайте); новость (адрес транслитом, местное время, подпись на кириллице, деталь и донор
//       поиском); отзыв («Опубликовать» на карточке, фильтр «На проверке», название детали); вакансия
//       (черновик «Кладовщик» → условия → публикация, разметка JobPosting); меню без дублей.
//  П17: цифры дашборда совпадают с разделами; план месяца; оператор денег не видит.
import { chromium } from "playwright";
import pg from "pg";
import sharp from "sharp";
import "../scripts/env.mjs";

const BASE = process.argv.slice(2).find((arg) => arg.startsWith("http")) ?? "http://localhost:3000";
const SECRET = process.env.NAA_QA_PASSWORD ?? "proverka-p2-2026-stroka";
if (!/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "")) { console.error("Только для локальной базы."); process.exit(1); }
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const q = async (sql, values = []) => (await db.query(sql, values)).rows;
const results = [];
const record = (name, runs, hits, detail) => { results.push({ name, runs, hits }); console.log(`\n### ${name}\n  прогонов: ${runs} · проблема воспроизвелась: ${hits}\n  ${detail}`); };
const tag = Date.now().toString(36).slice(-5);
const OWNER = "+37360900021", OPERATOR = "+37360900022";

let logins = Math.floor(Math.random() * 150);
async function login(phone) {
  const res = await fetch(`${BASE}/api/staff/login`, { method: "POST", headers: { Origin: BASE, "Content-Type": "application/json", "x-forwarded-for": `198.51.100.${100 + (logins++ % 150)}` }, body: JSON.stringify({ phone, password: SECRET }) });
  if (res.status !== 200) throw new Error(`вход: ${res.status}`);
  return (res.headers.getSetCookie?.() ?? []).map((raw) => raw.split(";")[0]);
}
const browser = await chromium.launch({ channel: "chrome" });
async function staffPage(phone, viewport = { width: 1440, height: 900 }) {
  const cookies = await login(phone);
  const context = await browser.newContext({ viewport });
  await context.addCookies(cookies.map((pair) => { const i = pair.indexOf("="); return { name: pair.slice(0, i), value: pair.slice(i + 1), url: BASE }; }));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  return { page, cookies, errors, context };
}
const image = async (width, height) => ({ name: "qa.jpg", mimeType: "image/jpeg", buffer: await sharp({ create: { width, height, channels: 3, background: { r: 200, g: 40, b: 40 } } }).jpeg().toBuffer() });
async function pickImage(page, scope, width, height, index = 0) {
  await page.locator(`${scope} input[type=file]:not([capture])`).nth(index).setInputFiles(await image(width, height));
  await page.getByRole("button", { name: "Готово", exact: true }).click();
  await page.locator("[aria-label='Обрезка картинки']").waitFor({ state: "detached" }).catch(() => {});
}
const owner = await staffPage(OWNER);
const audit = async (action, since) => (await q("SELECT action, details FROM staff_audit WHERE action=$1 AND at >= $2 ORDER BY id DESC LIMIT 1", [action, since]))[0] ?? null;

/* ---------- П16: баннер ---------- */
{
  const { page, errors } = owner;
  const since = new Date().toISOString();
  await q("INSERT INTO ad_slot_settings(placement, price_mdl) VALUES('catalog', 1500) ON CONFLICT (placement) DO UPDATE SET price_mdl=1500");
  await q("UPDATE ad_banners SET enabled=false WHERE advertiser LIKE 'QA П16%'");
  await page.goto(`${BASE}/admin/advertising`, { waitUntil: "networkidle" });
  await page.evaluate(() => { try { localStorage.removeItem("naa-banner-draft-v1"); } catch { /* */ } });
  await page.locator("[data-new-banner]").click();
  const enabledDefault = await page.locator("[data-field=enabled]").isChecked();
  const price = await page.locator("[data-field=price]").inputValue();
  const start = await page.locator("[data-field=start]").inputValue();
  const end = await page.locator("[data-field=end]").inputValue();
  // Черновик: заполнили, закрыли, открыли снова — введённое на месте.
  const advertiser = `QA П16 Шиномонтаж ${tag}`;
  await page.locator("[data-field=advertiser]").fill(advertiser);
  await page.locator("[data-record-panel=banner] header button").click();
  await page.locator("[data-new-banner]").click();
  const restored = await page.locator("[data-field=advertiser]").inputValue();
  await page.locator("[data-field=phone]").fill("+37377700161");
  await page.locator("[data-field=url]").fill("https://example.com/qa-p16");
  await pickImage(page, "[data-record-panel=banner]", 1300, 200);
  await page.locator("[data-save-banner]").click();
  await page.locator("[data-notice]").waitFor();
  const notice = await page.locator("[data-notice]").textContent();
  const [banner] = await q("SELECT id, enabled, price_mdl, placement, start_at, end_at FROM ad_banners WHERE advertiser=$1", [advertiser]);
  const journal = await audit("Баннер создан", since);
  // Пересечение: второй баннер на то же место и те же даты.
  await page.locator("[data-new-banner]").click();
  await page.locator("[data-field=advertiser]").fill(`QA П16 второй ${tag}`);
  await page.locator("[data-field=start]").fill(start);
  await page.locator("[data-field=end]").fill(end);
  const overlapShown = await page.locator("[data-overlap]").isVisible();
  const saveBlocked = await page.locator("[data-save-banner]").isDisabled();
  await page.locator("[data-record-panel=banner] header button").click();
  await page.evaluate(() => { try { localStorage.removeItem("naa-banner-draft-v1"); } catch { /* */ } });
  // На сайте: страница каталога в даты показа. Баннер начинается сразу, если место было свободно.
  const live = banner && new Date(banner.start_at) <= new Date();
  const site = live ? await (await fetch(`${BASE}/catalog`)).text() : "";
  const shown = live ? site.includes(String(banner.id)) || site.includes(advertiser) : null;
  const problems = [!enabledDefault && "«Включён» не стоит по умолчанию", price !== "1500" && `цена не из места: ${price}`, !start || !end ? "даты не подставились" : "", restored !== advertiser && "черновик не восстановился",
    !banner && "баннер не сохранён", banner && !banner.enabled && "сохранён выключенным", !/сохранён/.test(notice ?? "") && "нет подтверждения", !journal && "нет записи в журнале", !overlapShown && "пересечение не показано", !saveBlocked && "сохранение при пересечении не заблокировано",
    live && !shown && "на сайте баннера нет", errors.length && errors.join("; ")].filter(Boolean);
  record("П16: баннер", 1, problems.length ? 1 : 0, `«Включён» по умолчанию: ${enabledDefault}; цена из места: ${price}; даты: ${start} — ${end}; черновик восстановлен: ${restored === advertiser}; подтверждение: «${notice?.trim()}»; журнал: «${journal?.details ?? "нет"}»; пересечение: предупреждение ${overlapShown}, сохранение заблокировано ${saveBlocked}; на сайте: ${live ? (shown ? "виден" : "не виден") : `начнётся ${new Date(banner?.start_at).toLocaleDateString("ru-RU")} (место занято раньше)`}. ${problems.join("; ")}`);
}

/* ---------- П16: новость ---------- */
{
  const { page, errors } = owner;
  const since = new Date().toISOString();
  const title = `Проверка П16: разбор фары ${tag}`;
  const caption = "Фара после полировки, вид сбоку";
  const [part] = await q("SELECT id, name FROM catalog_products WHERE hidden=0 AND stock>0 AND name ILIKE 'Фара%' ORDER BY id LIMIT 1");
  const [donor] = await q("SELECT id FROM donors ORDER BY created_at DESC LIMIT 1");
  await page.goto(`${BASE}/admin/news`, { waitUntil: "networkidle" });
  await page.locator("[data-new-article]").click();
  const defaultDate = await page.locator("[data-field=date]").inputValue();
  await page.locator("[data-field=title]").fill(title);
  const slug = await page.locator("[data-field=slug]").inputValue();
  await page.locator("[data-field=body]").fill("Как мы проверяем фару перед продажей: стекло, крепления, корректор.");
  await page.locator("[data-field=caption]").fill(caption);
  await pickImage(page, "[data-record-panel=article]", 1300, 700, 1); // «Фото в тексте» — к нему подпись
  await page.locator("[data-field=part-search]").fill(part.name.split(" ")[0]);
  await page.locator(`[data-record-panel=article] [data-found="${part.id}"]`).click();
  if (donor) await page.locator("[data-field=donor]").selectOption(donor.id);
  await page.locator("[data-save-article]").click();
  await page.locator("[data-notice]").waitFor();
  const [row] = await q("SELECT slug, inline_caption, published_at, product_ids, donor_id, published FROM news_articles WHERE title_ru=$1", [title]);
  const journal = await audit("Статья опубликована", since);
  const html = row ? await (await fetch(`${BASE}/news/${row.slug}`)).text() : "";
  const drift = row ? Math.abs(new Date(row.published_at).getTime() - Date.now()) / 60000 : null;
  const problems = [!/^proverka-p16-razbor-fary/.test(slug) && `адрес «${slug}»`, !row && "не сохранена", row && row.inline_caption !== caption && `подпись в базе: «${row?.inline_caption}»`, drift !== null && drift > 5 && `время уехало на ${Math.round(drift)} мин`,
    row && JSON.stringify(row.product_ids) !== JSON.stringify([part.id]) && "деталь не привязана", donor && row?.donor_id !== donor.id && "донор не привязан", !html.includes(caption) && "подписи нет на сайте", !html.includes(title) && "статьи нет на сайте", !journal && "нет записи в журнале", errors.length && errors.join("; ")].filter(Boolean);
  record("П16: новость", 1, problems.length ? 1 : 0, `адрес из заголовка: /news/${slug}; время в форме по умолчанию: ${defaultDate} (местное); расхождение с сейчас: ${drift?.toFixed(1)} мин; подпись в базе: «${row?.inline_caption}»; деталь «${part.name}» и донор выбраны поиском; на сайте: ${html.includes(title) ? "видна" : "нет"}; журнал: «${journal?.details ?? "нет"}». ${problems.join("; ")}`);
}

/* ---------- П16: отзыв ---------- */
{
  const { page, errors } = owner;
  const since = new Date().toISOString();
  const [part] = await q("SELECT id, name FROM catalog_products WHERE hidden=0 ORDER BY id LIMIT 1");
  const [review] = await q("INSERT INTO product_reviews(product_id,name,phone,rating,body) VALUES($1,$2,$3,5,'Деталь пришла как на фото, спасибо за быструю выдачу.') RETURNING id", [part.id, `Проверка П16 ${tag}`, `+3737771${String(Date.now()).slice(-4)}`]);
  await page.goto(`${BASE}/admin/reviews`, { waitUntil: "networkidle" });
  const pendingActive = await page.locator("[data-review-filter=pending].is-active").count();
  const card = page.locator(`[data-review="${review.id}"]`);
  const cardText = await card.textContent();
  const statusBefore = await card.locator("[data-review-status]").getAttribute("data-review-status");
  await card.locator(`[data-publish="${review.id}"]`).click();
  await page.locator("[data-notice]").waitFor();
  await page.locator("[data-review-filter=published]").click();
  const statusAfter = await page.locator(`[data-review="${review.id}"] [data-review-status]`).getAttribute("data-review-status");
  const [row] = await q("SELECT status FROM product_reviews WHERE id=$1", [review.id]);
  const journal = await audit("Отзыв опубликован", since);
  const problems = [!pendingActive && "фильтр «На проверке» не открыт по умолчанию", !cardText.includes(part.name) && "нет названия детали", cardText.includes(part.id) && part.id !== part.name && "виден id детали", statusBefore !== "pending" && "статус до не «На проверке»", statusAfter !== "published" || row.status !== "published" ? "не опубликован" : "", !journal && "нет записи в журнале", errors.length && errors.join("; ")].filter(Boolean);
  record("П16: отзыв", 1, problems.length ? 1 : 0, `карточка показывает «${part.name}»; статус ${statusBefore} → ${statusAfter} одной кнопкой; журнал: «${journal?.details ?? "нет"}». ${problems.join("; ")}`);
  await q("UPDATE product_reviews SET status='hidden' WHERE id=$1", [review.id]);
}

/* ---------- П16: вакансия «Кладовщик» за 2 минуты ---------- */
{
  const { page, errors } = owner;
  const since = new Date().toISOString();
  await q("UPDATE vacancies SET is_open=false, salary_kind='', salary_from=NULL, salary_to=NULL, benefits='', requirements='' WHERE title='Кладовщик на склад запчастей'");
  const [job] = await q("SELECT id, duties FROM vacancies WHERE title='Кладовщик на склад запчастей'");
  const started = Date.now();
  await page.goto(`${BASE}/admin/vacancies`, { waitUntil: "networkidle" });
  await page.locator(`[data-vacancy="${job.id}"]`).click();
  const schedule = await page.locator("[data-field=schedule]").inputValue();
  await page.locator("[data-field=publish]").check();
  const blocked = await page.locator("[data-save-vacancy]").isDisabled();
  await page.locator("[data-field=salary-kind]").selectOption("range");
  await page.locator("[data-field=salary-from]").fill("6000");
  await page.locator("[data-field=salary-to]").fill("8000");
  await page.locator("[data-field=requirements]").fill("Аккуратность, базовое знание деталей.");
  await page.locator("[data-field=benefits]").fill("Оформление, обучение на месте.");
  await page.locator("[data-save-vacancy]").click();
  await page.locator("[data-notice]").waitFor();
  const seconds = (Date.now() - started) / 1000;
  const [row] = await q("SELECT is_open, salary_kind, salary_from, salary_to FROM vacancies WHERE id=$1", [job.id]);
  const html = await (await fetch(`${BASE}/vacancies/${job.id}`)).text();
  const ld = /<script type="application\/ld\+json">([^<]+)<\/script>/.exec(html);
  const posting = ld ? JSON.parse(ld[1]) : null;
  const journal = await audit("Вакансия опубликована", since);
  // Отклики — вкладка того же раздела; у отклика текст кандидата и дата.
  await page.locator("[data-tab=candidates]").click();
  const firstApplication = page.locator("[data-application]").first();
  let applicationText = "откликов нет";
  if (await firstApplication.count()) { await firstApplication.click(); applicationText = (await page.locator("[data-application-text]").textContent()) ?? ""; await page.locator("[data-record-panel=application] header button").click(); }
  const problems = [!job.duties && "в черновике нет обязанностей", !schedule && "график не подставился", !blocked && "без условий опубликовать можно", !row.is_open && "не опубликована", posting?.["@type"] !== "JobPosting" && "нет разметки JobPosting", !/6\s000–8\s000 руб\./.test(html) && "зарплаты нет на сайте", !journal && "нет записи в журнале", seconds > 120 && `заняло ${seconds} с`, errors.length && errors.join("; ")].filter(Boolean);
  record("П16: вакансия «Кладовщик» — черновик → публикация", 1, problems.length ? 1 : 0, `график подставлен: «${schedule}»; без зарплаты кнопка заблокирована: ${blocked}; от открытия до публикации (автомат): ${seconds.toFixed(1)} с; на сайте JobPosting: ${posting ? `${posting.title}, ${posting.datePosted}, ${posting.jobLocation?.address?.addressLocality}` : "нет"}; журнал: «${journal?.details ?? "нет"}»; первый отклик: «${applicationText.slice(0, 60)}». ${problems.join("; ")}`);
}

/* ---------- П16: меню ---------- */
{
  const { page } = owner;
  await page.goto(`${BASE}/admin/dashboard`, { waitUntil: "networkidle" });
  const links = await page.locator(".admin-sidebar nav a").evaluateAll((items) => items.map((a) => ({ href: a.getAttribute("href"), text: a.textContent?.trim() })));
  const hrefs = links.map((item) => item.href);
  const duplicates = hrefs.filter((href, index) => hrefs.indexOf(href) !== index);
  const groups = await page.locator(".admin-nav-group").evaluateAll((items) => items.map((g) => ({ title: g.querySelector("p")?.textContent, items: [...g.querySelectorAll("a")].map((a) => a.textContent?.trim()) })));
  const service = groups.find((group) => group.title === "Служебное");
  const avatar = await page.locator("[data-profile-link]").getAttribute("href");
  const period = await page.locator(".admin-period").count();
  const forbidden = links.filter((item) => /Отчёты|Отклики|Мой профиль|Задачи|Заявки|Себестоимость|Экспорт/.test(item.text ?? ""));
  const problems = [duplicates.length && `дубли: ${duplicates.join(", ")}`, forbidden.length && `лишние пункты: ${forbidden.map((item) => item.text).join(", ")}`, !service?.items.some((text) => /Импорт/.test(text)) || !service?.items.some((text) => /Журнал/.test(text)) ? "импорт и журнал не в «Служебном»" : "", avatar !== "/admin/profile" && "профиль не под аватаркой", period && "«Всё время» осталось в шапке", !links.some((item) => /Возвраты/.test(item.text)) || !links.some((item) => /Пользователи/.test(item.text)) || !links.some((item) => /Настройки/.test(item.text)) ? "возвраты, пользователи или настройки пропали" : ""].filter(Boolean);
  record("П16: меню", 1, problems.length ? 1 : 0, `пунктов: ${links.length}, дублей адресов: ${duplicates.length}; группы: ${groups.map((group) => `${group.title} (${group.items.length})`).join(", ")}; профиль — по аватарке. ${problems.join("; ")}`);
}

/* ---------- П17: цифры дашборда = цифры разделов ---------- */
{
  const { page, errors, cookies } = owner;
  const mismatches = []; const runs = 4;
  for (const period of ["7", "30", "90", "365"]) {
    await page.goto(`${BASE}/admin/dashboard?period=${period}`, { waitUntil: "networkidle" });
    const dash = await page.locator("[data-kpi=revenue] [data-kpi-value]").textContent();
    const profit = await page.locator("[data-profit-value] strong").textContent();
    await page.goto(`${BASE}/admin/money?period=${period}`, { waitUntil: "networkidle" });
    const money = await page.locator("[data-money-card=revenue] strong").textContent();
    const moneyProfit = await page.locator("[data-money-card=profit] strong").textContent();
    const digits = (text) => (text ?? "").replace(/\D/g, "");
    if (digits(dash) !== digits(money)) mismatches.push(`${period} дн.: выручка ${dash} ≠ ${money}`);
    if (digits(profit) !== digits(moneyProfit)) mismatches.push(`${period} дн.: прибыль ${profit} ≠ ${moneyProfit}`);
  }
  await page.goto(`${BASE}/admin/dashboard`, { waitUntil: "networkidle" });
  const photo = Number((await page.locator("[data-signal=no_photo] strong").textContent()).replace(/\D/g, ""));
  await page.goto(`${BASE}/admin/inventory?filter=no_photo`, { waitUntil: "networkidle" });
  const listed = Number((await page.locator("[data-parts-total]").textContent()).replace(/\D/g, ""));
  if (photo !== listed) mismatches.push(`без фото: дашборд ${photo}, список ${listed}`);
  // План месяца.
  await page.goto(`${BASE}/admin/dashboard`, { waitUntil: "networkidle" });
  await page.locator("[data-plan-input]").fill("500000");
  await page.locator("[data-plan-form] button").click();
  await page.locator("[data-plan-fact]").waitFor();
  const fact = (await page.locator("[data-plan-fact]").textContent()).replace(/\D/g, "");
  const [sql] = await q("SELECT COALESCE(SUM(amount_rub),0)::int AS fact FROM money_entries WHERE to_char(at AT TIME ZONE 'Europe/Chisinau','YYYY-MM') = to_char(now() AT TIME ZONE 'Europe/Chisinau','YYYY-MM')");
  if (fact !== String(sql.fact)) mismatches.push(`факт месяца ${fact} ≠ ${sql.fact}`);
  void cookies;
  record("П17: цифры дашборда совпадают с разделами", runs, mismatches.length, `выручка и прибыль сверены с «Деньгами» за 7, 30, 90 и 365 дней; «без фото» — со списком деталей (${photo}); факт месяца — с журналом денег (${fact}). ${mismatches.join("; ")}${errors.length ? ` ошибки: ${errors.join("; ")}` : ""}`);
}

/* ---------- П17: оператор ---------- */
{
  const operator = await staffPage(OPERATOR);
  await operator.page.goto(`${BASE}/admin/dashboard`, { waitUntil: "networkidle" });
  const text = await operator.page.locator("main").textContent();
  const money = /руб\.|Выручка|прибыль|Окупаемость/i.test(text ?? "");
  const cards = await operator.page.locator("[data-operator-dashboard] [data-signal]").count();
  const res = await fetch(`${BASE}/api/staff/dashboard`, { method: "POST", headers: { Origin: BASE, "Content-Type": "application/json", Cookie: operator.cookies.join("; ") }, body: JSON.stringify({ action: "plan", month: "2026-11", plan: 1 }) });
  record("П17: оператор видит только заказы, обращения, задачи и склад", 1, money || res.status !== 404 ? 1 : 0, `карточек: ${cards}; денег на экране: ${money ? "есть" : "нет"}; запись плана оператором: ${res.status}`);
  await operator.context.close();
}

await q("DELETE FROM owner_plans WHERE revenue_plan=500000 AND actor_name LIKE 'Проверка%'").catch(() => {});
await browser.close();
await db.end();
const failed = results.filter((item) => item.hits > 0);
console.log(`\nИтого: ${results.length - failed.length}/${results.length} проверок без проблем.`);
process.exit(failed.length ? 1 : 0);
