// Скриншоты подвала на 390/768/1200/1440 и замеры выравнивания.
// node qa/footer-shots.mjs <папка> [base]
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const out = process.argv[2] || "qa/shots/footer";
const base = process.argv[3] || process.env.QA_BASE || "http://localhost:3013";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const report = {};
for (const width of [390, 768, 1200, 1440]) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.goto(`${base}/ru`, { waitUntil: "networkidle" });
  const footer = page.locator("footer").last();
  await footer.evaluate((el) => el.querySelectorAll("details").forEach((d) => { d.open = true; }));
  await footer.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await footer.screenshot({ path: `${out}/footer-${width}.png` });
  report[width] = await footer.evaluate((el) => {
    const r = (n) => Math.round(n);
    const grid = [...el.querySelectorAll("[data-footer-grid] > section, .grid-cols-4 > section")].filter((s) => s.offsetParent);
    const cols = grid.map((s) => {
      const head = s.firstElementChild; const firstLink = s.querySelector("nav a, [data-footer-contacts] > *");
      return { head: [r(head.getBoundingClientRect().top), r(head.getBoundingClientRect().height)], first: r(firstLink.getBoundingClientRect().top) };
    });
    const visible = [...el.querySelectorAll("[data-footer-contacts]")].find((c) => c.offsetParent);
    const contacts = visible ? [...visible.querySelectorAll(":scope > p, :scope > a")].map((n) => {
      const text = [...n.childNodes].filter((c) => c.nodeType === 3 || (c.tagName === "SPAN" && !c.hasAttribute("aria-hidden"))).map((c) => { const rg = document.createRange(); rg.selectNodeContents(c); return rg.getBoundingClientRect().left; }).filter((x) => x > 0);
      return { tag: n.tagName, h: r(n.getBoundingClientRect().height), textLeft: r(Math.min(...text)) };
    }) : [];
    const links = [...el.querySelectorAll("nav a")].filter((a) => a.offsetParent).slice(0, 3).map((a) => r(a.getBoundingClientRect().height));
    const bottom = el.querySelector("[data-footer-bottom]") || el.lastElementChild.lastElementChild;
    const items = [...bottom.querySelectorAll(":scope > span, :scope > nav > a")].map((n) => { const b = n.getBoundingClientRect(); return [r(b.top), r(b.height), r(b.top + b.height / 2)]; });
    return { cols, contacts, links, bottom: items };
  });
  await page.close();
}
writeFileSync(`${out}/measure.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report));
await browser.close();
