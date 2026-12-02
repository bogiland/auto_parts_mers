import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import pg from "pg";
const base=process.env.BASE||"http://localhost:3000";
const env=Object.fromEntries(readFileSync(".env.local","utf8").split(/\r?\n/).map(line=>/^([A-Z_]+)=(.*)$/.exec(line.trim())).filter(Boolean).map(match=>[match[1],match[2].replace(/^["']|["']$/g,"")]));
assert.equal((process.env.NAA_SHOW_DEMO||env.NAA_SHOW_DEMO),"1","Run only with local demo data enabled");
assert.ok(new URL(base).hostname==="localhost" || new URL(base).hostname==="127.0.0.1","Local QA only");
const db=new pg.Client({connectionString:process.env.DATABASE_URL||env.DATABASE_URL});await db.connect();
const id=`p20-threshold-${randomUUID()}`;const body=`qa-${randomUUID()}`;const ids=[1,2,3].map(n=>`${id}-${n}`);
const path=`/ru/catalog/legkovye/mercedes-benz/${body}`;
try {
  await db.query("INSERT INTO donors(id,make,model,generation,visible,created_at,demo_tag) VALUES($1,'Mercedes-Benz','P20 QA',$2,1,$3,'naa-demo-p20-threshold')",[id,body,new Date().toISOString()]);
  for(const total of [0,2,3]) {
    if(total) for(const partId of ids.slice(0,total)) await db.query("INSERT INTO catalog_products(id,name,slug,sku,price_mode,stock,donor_id,hidden,photos_json,created_at,demo_tag) VALUES($1,'P20 QA threshold',$1,$1,'request',1,$2,0,'[]',$3,'naa-demo-p20-threshold') ON CONFLICT(id) DO NOTHING",[partId,id,new Date().toISOString()]);
    const response=await fetch(base+path,{headers:{"User-Agent":"Twitterbot/1.0"}});assert.equal(response.status,200);
    const html=await response.text();const noindex=/name="robots" content="[^"]*noindex/.test(html);
    assert.equal(noindex,total<3,`robots threshold ${total}`);
    const sitemap=await(await fetch(`${base}/sitemap.xml`)).text();
    assert.equal(sitemap.includes(`${path}</loc>`),total>=3,`sitemap threshold ${total}`);
    console.log(`PASS body threshold ${total}: noindex=${noindex}`);
  }
} finally {
  await db.query("DELETE FROM catalog_products WHERE id=ANY($1::text[])",[ids]);
  await db.query("DELETE FROM donors WHERE id=$1",[id]);
  await db.end();
}
