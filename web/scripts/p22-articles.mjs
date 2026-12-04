// П22: две демо-статьи под новые адреса и формат.
//   demo-w212     → razborka-mercedes-w212-2013-2-2-cdi (заметка о доноре: таблица деталей строится на странице сама)
//   demo-headlamp → kak-proverit-bu-faru
//   node scripts/p22-articles.mjs            — показать, что изменится
//   node scripts/p22-articles.mjs --apply    — записать в локальную базу
//   node scripts/p22-articles.mjs --sql FILE — SQL для прода
// id статьи сохраняется, прежний адрес пишется в news_slug_history и ведёт на новый постоянным 301.
// Метка демонабора остаётся: на боевом сервере без NAA_SHOW_DEMO эти статьи не показываются.
import "./env.mjs";
import pg from "pg";
import { writeFileSync } from "node:fs";

export const p22Articles = [
  {
    from: "demo-w212",
    slug: "razborka-mercedes-w212-2013-2-2-cdi",
    title_ru: "Разобрали Mercedes W212 2013 2.2 CDI",
    title_ro: "Am dezmembrat Mercedes W212 2013 2.2 CDI",
    topic: "Разбор машины",
    donor_id: "demo-donor-0",
    // Раньше к статье были привязаны две детали с Toyota Camry — к W212 они не относятся. Таблица деталей донора теперь своя.
    resetProducts: true,
    body_ru: `Mercedes-Benz E-класс W212 2013 года, двигатель 2.2 CDI, пробег 180 000 км.

Машина стоит на площадке в Слободзее, детали с неё снимаем по мере заказов. Если нужной детали нет в таблице, спросите оператора: он посмотрит на машине.`,
    body_ro: `Mercedes-Benz E-Klasse W212 2013, motor 2.2 CDI, rulaj 180 000 km.

Mașina este în parcarea din Slobozia, piesele de pe ea le demontăm pe măsura comenzilor. Dacă piesa necesară nu este în tabel, întrebați operatorul: el verifică pe mașină.`,
  },
  {
    from: "demo-headlamp",
    slug: "kak-proverit-bu-faru",
    title_ru: "Как проверить б/у фару перед покупкой",
    title_ro: "Cum verificați un far folosit înainte de cumpărare",
    topic: "Как выбрать деталь",
    donor_id: null,
    body_ru: `Фару с разборки проверяют до оплаты, пока она у вас в руках. На это уходит несколько минут.

## Номер
Найдите номер на корпусе фары и сверьте его с номером в карточке детали. Совпадение номера надёжнее, чем совпадение марки и года: у одной модели до и после рестайлинга фары часто разные.

## Корпус и крепления
Осмотрите ушки крепления. Трещины и следы пайки на них встречаются чаще всего, и об этом лучше знать до покупки.

## Стекло
Помутневшее или пожелтевшее стекло можно отполировать, трещину и скол нельзя. Влага или капли внутри говорят о том, что фара негерметична.

## Разъёмы и корректор
Разъёмы должны быть целыми, без следов оплавления. Если у фары есть электрокорректор, посмотрите, цел ли он.

Если сомневаетесь, подойдёт ли фара к вашей машине, оператор сверит номер до подтверждения заказа.`,
    body_ro: `Farul de la dezmembrări se verifică înainte de plată, cât este în mâinile dumneavoastră. Durează câteva minute.

## Numărul
Găsiți numărul pe carcasa farului și comparați-l cu numărul din fișa piesei. Numărul este mai sigur decât marca și anul: la același model, înainte și după facelift, farurile diferă des.

## Carcasa și prinderile
Examinați urechile de prindere. Fisurile și urmele de lipire apar cel mai des acolo și e bine să le știți înainte de cumpărare.

## Sticla
Sticla mată sau îngălbenită se poate polișa, fisura și ciobitura nu. Umezeala sau picăturile din interior arată că farul nu este etanș.

## Conectorii și corectorul
Conectorii trebuie să fie întregi, fără urme de topire. Dacă farul are corector electric, verificați dacă este întreg.

Dacă nu sunteți sigur că farul se potrivește mașinii, operatorul verifică numărul înainte de confirmarea comenzii.`,
  },
];

const fields = ["slug", "title_ru", "title_ro", "topic", "donor_id", "body_ru", "body_ro"];

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}` || process.argv[1]?.endsWith("p22-articles.mjs")) {
  const args = process.argv.slice(2);
  const sqlFile = args.includes("--sql") ? args[args.indexOf("--sql") + 1] : "";
  if (sqlFile) {
    const q = (value) => (value === null ? "NULL" : `$p22$${value}$p22$`);
    const lines = ["-- П22: демо-статьи под новые адреса. Меняется только запись демонабора со старым адресом; id сохраняется.", "BEGIN;"];
    for (const a of p22Articles) {
      lines.push(`INSERT INTO news_slug_history(slug, article_id) SELECT ${q(a.from)}, id FROM news_articles WHERE slug = ${q(a.from)} AND demo_tag LIKE 'naa-demo%' ON CONFLICT (slug) DO NOTHING;`);
      lines.push(`UPDATE news_articles SET ${fields.map((f) => `${f} = ${a[f] === null ? "NULL" : q(a[f])}`).join(", ")}${a.resetProducts ? ", product_ids = '{}'" : ""} WHERE slug = ${q(a.from)} AND demo_tag LIKE 'naa-demo%' AND NOT EXISTS (SELECT 1 FROM news_articles WHERE slug = ${q(a.slug)});`);
    }
    lines.push("COMMIT;", "");
    writeFileSync(sqlFile, lines.join("\n"));
    console.log(`SQL записан: ${sqlFile}`);
    process.exit(0);
  }
  const apply = args.includes("--apply");
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query("BEGIN");
    for (const a of p22Articles) {
      const row = (await db.query("SELECT id, slug, demo_tag FROM news_articles WHERE slug = ANY($1::text[]) ORDER BY slug = $2 DESC LIMIT 1", [[a.from, a.slug], a.slug])).rows[0];
      if (!row) { console.log(`  ${a.from}: статьи нет — пропуск`); continue; }
      if (row.slug === a.from) {
        if ((await db.query("SELECT 1 FROM news_articles WHERE slug = $1", [a.slug])).rowCount) { console.log(`  ${a.from}: адрес ${a.slug} уже занят другой статьёй — пропуск`); continue; }
        await db.query("INSERT INTO news_slug_history(slug, article_id) VALUES($1, $2) ON CONFLICT (slug) DO NOTHING", [a.from, row.id]);
      }
      await db.query(`UPDATE news_articles SET ${fields.map((f, i) => `${f} = $${i + 1}`).join(", ")}${a.resetProducts ? ", product_ids = '{}'" : ""} WHERE id =$${fields.length + 1}`, [...fields.map((f) => a[f]), row.id]);
      console.log(`  № ${row.id}: /news/${row.slug} → /news/${a.slug}${row.slug === a.from ? " (старый адрес в истории, 301)" : " (уже на новом адресе, текст обновлён)"}`);
    }
    await db.query(apply ? "COMMIT" : "ROLLBACK");
    console.log(apply ? "Записано." : "Проверка без записи. Запустите с --apply.");
  } catch (error) { await db.query("ROLLBACK"); throw error; } finally { await db.end(); }
}
