import assert from "node:assert/strict";
const base = process.env.BASE || "http://localhost:3000";
const routes = ["/ru/buyout", "/ru/catalog/legkovye/mercedes-benz/w212", "/ru/catalog/legkovye/mercedes-benz/w212/elektrika", "/ru/assemblies", "/ru/engines/om651", "/ru/transmissions/722-9", "/ru/brands", "/ru/autoservice", "/ru/russification", "/ru/carwash", "/ru/locations/tiraspol", "/ru/locations/bendery", "/ru/locations/kishinev"];
for (const route of routes) {
  const response = await fetch(base+route, { headers: { "User-Agent": "Twitterbot/1.0" } });
  assert.equal(response.status, 200, route);
  const html = await response.text();
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, `${route}: h1`);
  assert.match(html, /rel="canonical"/, `${route}: canonical`);
  if (/\/(autoservice|russification|carwash)$/.test(route)) assert.match(html, /name="robots" content="[^"]*noindex/, `${route}: pending owner material`);
  console.log(`PASS ${route}`);
}
const xml = await (await fetch(`${base}/sitemap.xml`)).text();
for (const slug of ["autoservice", "russification", "carwash"]) assert.ok(!xml.includes(`/ru/${slug}</loc>`), `${slug} must not be in sitemap before owner approval`);
assert.ok(xml.includes("/ru/buyout</loc>"));
console.log("PASS sitemap excludes unapproved services and includes buyout");
