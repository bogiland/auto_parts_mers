import nextEnv from "@next/env";
import pg from "pg";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
nextEnv.loadEnvConfig(process.cwd());
const url = new URL(process.env.DATABASE_URL);
if (!["localhost", "127.0.0.1"].includes(url.hostname)) throw new Error("Only local QA database allowed");
const db = new pg.Client({ connectionString: url.toString() });
await db.connect();
let untranslated = [];
try {
  await db.query(await fs.readFile("db/p24-marketplace.sql", "utf8"));
  await db.query(await fs.readFile("db/p24-marketplace.sql", "utf8"));
  console.log("Local marketplace migration: twice OK");
  await db.query("UPDATE staff_sessions SET revoked=1 WHERE user_id IN (SELECT id FROM staff_users WHERE name LIKE 'p24-qa-%')");
  await db.query("UPDATE staff_users SET active=0 WHERE name LIKE 'p24-qa-%'");
  untranslated = (await db.query("SELECT id,slug FROM catalog_products WHERE trim(coalesce(name_ro,''))=''")).rows;
} finally { await db.end(); }
const base = process.argv[2] || "http://localhost:3000";
const sitemap = await (await fetch(`${base}/sitemap.xml`)).text();
for (const part of untranslated) assert.ok(!sitemap.includes(`/ro/products/${part.slug || part.id}</loc>`), "Untranslated product in RO sitemap");
assert.match(sitemap, /hreflang="x-default"/);
console.log("RO sitemap excludes untranslated products; hreflang x-default present");
for (const lang of ["ru", "ro"]) {
  const response = await fetch(`${base}/${lang}/catalog/legkovye/mercedes-benz/w212`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, lang === "ro" ? /<title>Piese/ : /<title>Запчасти/);
  assert.match(html, lang === "ro" ? / L/ : /руб\./);
}
console.log("W212: Romanian title/L and Russian title/RUB OK");
for (const lang of ["ru", "ro"]) {
  const response = await fetch(`${base}/${lang}`);
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, new RegExp(`<html[^>]*lang="${lang}"`));
  console.log(`${lang}: page 200, html lang OK`);
}
// The file is created AFTER server startup, which reproduced the old production bug.
await fs.mkdir("public/uploads", { recursive: true });
const file = `p23-qa-${Date.now()}.png`;
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1kAAAAASUVORK5CYII=", "base64");
try {
  await fs.writeFile(`public/uploads/${file}`, png, { flag: "wx" });
  const response = await fetch(`${base}/uploads/${file}`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "image/png");
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
  assert.equal((await fetch(`${base}/api/public-upload/.env`)).status, 404);
  console.log("New upload after server startup: byte-for-byte OK; private path rejected");
} finally { await fs.unlink(`public/uploads/${file}`); }
