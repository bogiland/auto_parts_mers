// Local acceptance check: creates one clearly labelled QA inquiry with five photos.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import pg from "pg";
import sharp from "sharp";
const base = process.env.BASE || "http://localhost:3000";
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).map((line) => /^([A-Z_]+)=(.*)$/.exec(line.trim())).filter(Boolean).map((match) => [match[1], match[2].replace(/^["']|["']$/g, "")]));
const photo = `data:image/png;base64,${(await sharp({ create: { width: 30, height: 20, channels: 3, background: "red" } }).png().toBuffer()).toString("base64")}`;
const input = { make: "П20 QA", model: "Проверка выкупа", year: 2013, running: "no", damage: "Тест формы", location: "Локальная проверка", phone: `+37368${Math.floor(100000 + Math.random() * 800000)}` };
const send = (body) => fetch(`${base}/api/buyout`, { method: "POST", headers: { Origin: base, "Content-Type": "application/json", Cookie: `naa_traffic=${encodeURIComponent(JSON.stringify({ utm_source: "p20-qa" }))}` }, body: JSON.stringify(body) });
assert.equal((await send({ ...input, photos: Array(6).fill(photo) })).status, 400);
assert.equal((await send(input)).status, 400);
const config = await (await fetch(`${base}/api/human-check`)).json();
assert.equal(config.mode, "development", "Only run against the local development server");
const answer = String(config.question.split(" + ").map(Number).reduce((sum, value) => sum + value, 0));
const response = await send({ ...input, photos: Array(5).fill(photo), humanToken: config.token, humanAnswer: answer });
const body = await response.json();
assert.equal(response.status, 201, body.message);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL || env.DATABASE_URL });
await db.connect();
try {
  const { rows: [row] } = await db.query(`SELECT i.source,i.buyout_data,i.traffic_source,
    (SELECT count(*)::int FROM inquiry_photos WHERE inquiry_id=i.id) photos,
    (SELECT source FROM crm_cases WHERE inquiry_id=i.id LIMIT 1) crm_source
    FROM inquiries i WHERE i.id=$1`, [body.id]);
  assert.equal(row.source, "buyout"); assert.equal(row.crm_source, "buyout"); assert.equal(row.photos, 5);
  assert.equal(row.buyout_data.running, "no"); assert.equal(row.traffic_source.utm_source, "p20-qa");
  const { rows: [photoRow] } = await db.query("SELECT id,image FROM inquiry_photos WHERE inquiry_id=$1 LIMIT 1", [body.id]);
  assert.equal((await sharp(photoRow.image).metadata()).format, "webp");
  assert.equal((await fetch(`${base}/api/staff/inquiry-photo/${photoRow.id}`)).status, 401);
  console.log(`PASS buyout inquiry ${body.id}: 5 WebP photos, CRM source, UTM and private access`);
  const { rows: [crm] } = await db.query("SELECT client_id FROM crm_cases WHERE inquiry_id=$1", [body.id]);
  const { rows: [manual] } = await db.query("INSERT INTO crm_cases(client_id,need,source) VALUES($1,'P20 QA source separation','call') RETURNING id", [crm.client_id]);
  const check = await (await fetch(`${base}/api/human-check`)).json();
  const serviceResponse = await fetch(`${base}/api/inquiries`, { method: "POST", headers: { Origin: base, "Content-Type": "application/json" }, body: JSON.stringify({ phone: input.phone, part: "П20 QA запись на обслуживание", vehicle: "Тестовый автомобиль", source: "service", service: "autoservice", humanToken: check.token, humanAnswer: String(check.question.split(" + ").map(Number).reduce((a,b)=>a+b,0)) }) });
  assert.equal(serviceResponse.status,201);
  const service = await serviceResponse.json();
  const { rows: [serviceCase] } = await db.query("SELECT id,source FROM crm_cases WHERE inquiry_id=$1", [service.id]);
  assert.equal(serviceCase.source,"service"); assert.notEqual(serviceCase.id,manual.id);
  const { rows: [preserved] } = await db.query("SELECT inquiry_id FROM crm_cases WHERE id=$1", [manual.id]);
  assert.equal(preserved.inquiry_id,null);
  console.log(`PASS service inquiry ${service.id}: separate CRM source, existing call preserved`);
} finally { await db.end(); }
