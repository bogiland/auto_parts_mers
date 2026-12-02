import { describe, expect, it } from "vitest";
import { fitDescription, fitTitle, stockTitle, compactOem, ldJson } from "./seo";

describe("SEO limits and identity", () => {
  it("keeps distinct stock items distinct after truncating a long name", () => {
    const fields = ["Тормозной диск передний вентилируемый Mercedes-Benz W212", "A2124210912"];
    const first = stockTitle(fields, "NAA-000123", "Магазин");
    const second = stockTitle(fields, "NAA-000124", "Магазин");
    expect(first.length).toBeLessThanOrEqual(60);
    expect(second.length).toBeLessThanOrEqual(60);
    expect(first).not.toBe(second);
    expect(first).toContain("NAA-000123 | Магазин");
  });
  it("omits empty fields and trims long descriptions", () => {
    expect(fitTitle(["Оптика", "", null, "Оптика"], "Магазин")).toBe("Оптика | Магазин");
    expect(fitDescription(["слово ".repeat(100), "Доставка"]).length).toBeLessThanOrEqual(160);
    expect(compactOem("A 212 820 03 39")).toBe("A2128200339");
  });
  it("prevents catalog content from terminating JSON-LD script tags", () => {
    const json = ldJson({ name: "</script><script>alert(1)</script>" });
    expect(json).not.toContain("<");
    expect(JSON.parse(json).name).toContain("</script>");
  });
});
