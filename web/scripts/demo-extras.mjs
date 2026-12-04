import { randomBytes } from "node:crypto";

export const extraTables = ["orders", "inquiries", "crm_clients", "crm_cases", "crm_events", "crm_tasks", "product_reviews", "news_articles", "vacancies", "vacancy_applications", "ad_banners"];
const partForOrder = (index) => `demo-part-${index === 1 ? 7 : index}`;

export async function extras(db, tag, helpers) {
  const owner = (await db.query("SELECT id FROM staff_users WHERE demo_tag=$1 AND role='owner'", [tag])).rows[0].id;
  const clients = [["+37377799100", "Демо: Андрей", "private", "@andrei_demo"], ["+37377799101", "Демо: СТО Север", "sto", "@sto_sever_demo"], ["+37377799102", "Демо: Виктор", "private", ""]];
  for (const [phone, name, kind, username] of clients) await db.query("INSERT INTO crm_clients(phone,name,kind,tags,telegram_username,demo_tag) VALUES($1,$2,$3,'DEMO',$4,$5)", [phone, name, kind, username, tag]);

  const states = ["received", "confirmed", "ready", "issued", "cancelled", "returned"];
  for (let index = 0; index < states.length; index += 1) {
    const status = states[index]; const productId = partForOrder(index); const product = (await db.query("SELECT * FROM catalog_products WHERE id=$1", [productId])).rows[0];
    const created = new Date(Date.now() - (index + 1) * 86400000); if (index === 0) created.setUTCHours(0, 30, 0, 0);
    const delivery = index === 2; const price = product.price_mdl ?? 1800;
    const order = (await db.query("INSERT INTO orders(idempotency_key,token,name,phone,contact_method,delivery_method,delivery_title,address,payment_method,payment_title,comment,total_mdl,status,created_at,source,delivery_cost_mdl,delivery_cost_agreed,confirmed_at,issued_at,stock_written,demo_tag) VALUES($1,$2,$3,$4,'phone',$5,$6,$7,'cash','При получении','Демонстрационный заказ',$8,$9,$10,'demo',$11,$12,$13,$14,$15,$16) RETURNING id", [`demo-order-${index}`, randomBytes(24).toString("hex"), `Демо покупатель ${index % 3 + 1}`, clients[index % 3][0], delivery ? "courier" : "pickup", delivery ? "Доставка" : "Самовывоз", delivery ? "Тирасполь, демонстрационный адрес" : "", price + (delivery ? 80 : 0), status, created.toISOString(), delivery ? 80 : 0, delivery, index > 0 ? created.toISOString() : null, ["issued", "returned"].includes(status) ? helpers.now : null, ["confirmed", "ready", "issued"].includes(status) ? 1 : 0, tag])).rows[0].id;
    await db.query("INSERT INTO order_items(order_id,product_id,name,quantity,unit_price_mdl,unit_cost_mdl) VALUES($1,$2,$3,1,$4,$5)", [order, productId, product.name, price, Math.round(price * .55)]);
    await db.query("INSERT INTO order_status_history(order_id,from_status,to_status,actor_name,comment,at) VALUES($1,$2,$3,'DEMO владелец','Демонстрационная история',$4)", [order, "received", status, helpers.now]);
    if (["confirmed", "ready", "issued"].includes(status)) { await db.query("UPDATE catalog_products SET stock=0 WHERE id=$1", [productId]); await db.query("INSERT INTO stock_moves(product_id,delta,reason,order_id,actor_name,note,at) VALUES($1,-1,'Заказ',$2,'DEMO владелец','Демозаказ',$3)", [productId, order, helpers.now]); }
    if (status === "returned") await db.query("INSERT INTO order_returns(order_id,product_id,product_name,inspection,photos_json,decision,amount_mdl,reason,actor_name,at) VALUES($1,$2,$3,'Осмотрено, без повреждений','[]','full',$4,'Демонстрационный возврат','DEMO владелец',$5)", [order, productId, product.name, price, helpers.now]);
  }
  const inquiries = ["Фара левая", "Крыло переднее", "Зеркало", "Фильтр салона"];
  for (let index = 0; index < inquiries.length; index += 1) await db.query("INSERT INTO inquiries(phone,part,vehicle,source,created_at,demo_tag) VALUES($1,$2,$3,'expert',$4,$5)", [clients[index % clients.length][0], inquiries[index], ["Mercedes-Benz E W212", "Mercedes-Benz C W204", "BMW F10", "Toyota Camry XV50"][index], helpers.now, tag]);
  await db.query("UPDATE crm_cases SET demo_tag=$1,owner_id=$2 WHERE client_id IN (SELECT id FROM crm_clients WHERE demo_tag=$1)", [tag, owner]);
  await db.query("UPDATE crm_events SET demo_tag=$1 WHERE client_id IN (SELECT id FROM crm_clients WHERE demo_tag=$1)", [tag]);
  const demoClients = (await db.query("SELECT id FROM crm_clients WHERE demo_tag=$1 ORDER BY id", [tag])).rows;
  for (let index = 0; index < 2; index += 1) { const caseId = (await db.query("INSERT INTO crm_cases(client_id,need,source,stage,owner_id,demo_tag) VALUES($1,'Подобрать деталь по образцу','call',$2,$3,$4) RETURNING id", [demoClients[index].id, index ? "waiting" : "working", owner, tag])).rows[0].id; await db.query("INSERT INTO crm_tasks(case_id,owner_id,title,due_at,demo_tag) VALUES($1,$2,'Перезвонить клиенту',now()+interval '1 day',$3)", [caseId, owner, tag]); }
  for (let index = 0; index < 3; index += 1) await db.query("INSERT INTO product_reviews(product_id,name,phone,rating,body,status,demo_tag) VALUES($1,$2,$3,$4,$5,$6,$7)", [partForOrder(index), `Демо клиент ${index + 1}`, `+3737779910${index}`, 5 - index, "Демонстрационный отзыв: деталь осмотрели при выдаче, состояние соответствует описанию.", index === 2 ? "pending" : "published", tag]);
  // П22: статьи демонабора в формате заметки о доноре и справочной статьи (тексты — scripts/p22-articles.mjs).
  const { p22Articles } = await import("./p22-articles.mjs");
  for (const a of p22Articles) await db.query("INSERT INTO news_articles(slug,title_ru,title_ro,body_ru,body_ro,image,topic,published,product_ids,donor_id,demo_tag) VALUES($1,$2,$3,$4,$5,'',$6,true,$7,$8,$9)", [a.slug, a.title_ru, a.title_ro, a.body_ru, a.body_ro, a.topic, a.resetProducts ? [] : [partForOrder(0)], a.donor_id, tag]);
  const vacancy = (await db.query("INSERT INTO vacancies(title,description,schedule,location,image,demo_tag) VALUES('DEMO: Кладовщик','Приём, маркировка и выдача автозапчастей. Обучение работе со складом.','5/2, 9:00–18:00','Слободзея','/demo/portrait.svg',$1) RETURNING id", [tag])).rows[0].id;
  for (let index = 0; index < 2; index += 1) await db.query("INSERT INTO vacancy_applications(vacancy_id,vacancy_title,name,phone,messenger,about,demo_tag) VALUES($1,'DEMO: Кладовщик',$2,$3,'Telegram','Демонстрационный кандидат, опыт работы на складе.',$4)", [vacancy, `Демо кандидат ${index + 1}`, `+3737779920${index}`, tag]);
  await db.query("INSERT INTO ad_banners(advertiser,phone,image,url,placement,start_at,end_at,price_mdl,enabled,report_token,demo_tag) VALUES('DEMO: Автосервис','+37377799300','/demo/banner.svg','https://example.com','home',now()-interval '1 day',now()+interval '14 days',2500,true,$1,$2)", [randomBytes(24).toString("hex"), tag]);
}
