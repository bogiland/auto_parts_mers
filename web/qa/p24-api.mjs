import "../scripts/env.mjs";
import pg from "pg";
import { randomBytes, createHash } from "node:crypto";
import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = process.argv[2] || "http://localhost:3002";
if (!["localhost", "127.0.0.1"].includes(new URL(process.env.DATABASE_URL).hostname)) throw new Error("Local database only");
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const id = `p24-qa-${Date.now()}`;
const token = randomBytes(32).toString("hex");
let staff;
async function call(body, auth = true, origin = base) {
  const res = await fetch(`${base}/api/staff/marketplace`, { method: "POST", headers: { "Content-Type": "application/json", Origin: origin, ...(auth ? { Cookie: `naa_staff_session=${token}` } : {}) }, body: JSON.stringify({ id, platform: "999", currency: "MDL", ...body }) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}
try {
  staff = (await db.query("INSERT INTO staff_users(name,phone,role) VALUES($1,$2,'operator') RETURNING id", [id, id])).rows[0].id;
  await db.query("INSERT INTO staff_sessions(token_hash,user_id,last_seen) VALUES($1,$2,$3)", [createHash("sha256").update(token).digest("hex"), staff, Date.now()]);
  await db.query("INSERT INTO catalog_products(id,slug,sku,name,name_ro,stock,price_mdl,price_mode,condition,created_at) VALUES($1,$1,$1,'Фара QA','Far QA',1,100,'fixed','good',$2)", [id, new Date().toISOString()]);
  assert.equal((await call({ action: "bundle" }, false)).status, 401);
  assert.equal((await call({ action: "bundle" }, true, "https://other.example")).status, 403);
  const bundle = await call({ action: "bundle" });
  assert.equal(bundle.status, 200); assert.match(bundle.body.ro, /Far QA/); assert.match(bundle.body.ru, /utm_source=999/);
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const context = await browser.newContext();
    await context.addCookies([{ name: "naa_staff_session", value: token, url: base }]);
    const page = await context.newPage();
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${base}/admin/inventory?q=${id}`, { waitUntil: "load", timeout: 90000 });
      await page.getByRole("button", { name: "Изменить", exact: true }).click();
      await page.getByRole("button", { name: "Объявление", exact: true }).click();
      await page.getByLabel("Язык").selectOption("ro");
      await page.getByRole("button", { name: "Скопировать текст", exact: true }).waitFor();
      await page.waitForFunction(() => document.querySelector('textarea[aria-label="Текст объявления"]')?.value.includes("Far QA"));
      await page.screenshot({ path: `qa/shots/p24-listing-${width}.png`, fullPage: true });
    }
    await context.close();
  } finally { await browser.close(); }
  assert.equal((await call({ action: "mark", url: "https://evil.example/" })).status, 400);
  assert.equal((await call({ action: "mark", url: "https://999.md/ru/qa" })).status, 200);
  await db.query("UPDATE catalog_products SET stock=0,sold_at=$2 WHERE id=$1", [id, new Date().toISOString()]);
  const dashboard = await fetch(`${base}/admin/dashboard`, { headers: { Cookie: `naa_staff_session=${token}` } });
  assert.equal(dashboard.status, 200); assert.match(await dashboard.text(), /Снять объявление/);
  assert.equal((await call({ action: "remove" })).status, 200);
  const mark = (await db.query("SELECT removed_at FROM marketplace_listings WHERE product_id=$1", [id])).rows[0];
  assert.ok(mark.removed_at);
  const product = await fetch(`${base}/ro/products/${id}`); assert.equal(product.status, 200);
  assert.match(await product.text(), /Far QA/);
  await db.query("UPDATE catalog_products SET name_ro='' WHERE id=$1", [id]);
  const untranslated = await fetch(`${base}/ro/products/${id}`); assert.match(await untranslated.text(), /noindex/);
  console.log("P24: guest/origin rejection, RU/RO bundle, URL validation, publication, sold reminder, removal, product fallback: OK");
} finally {
  await db.query("DELETE FROM catalog_products WHERE id=$1", [id]);
  // Audit is append-only, including QA. Only disable the temporary session/account.
  if (staff) { await db.query("UPDATE staff_sessions SET revoked=1 WHERE user_id=$1", [staff]); await db.query("UPDATE staff_users SET active=0 WHERE id=$1", [staff]); }
  await db.end();
}
