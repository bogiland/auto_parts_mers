import { describe, expect, it } from "vitest";
import { landingSource, readTrafficSource } from "./traffic-source";

describe("traffic attribution", () => {
  it("keeps campaign fields while dropping referrer secrets and unrelated parameters", () => {
    expect(landingSource(new URL("https://shop.test/ru/catalog?utm_source=google&gclid=abc&phone=123"), "https://search.test/path?token=secret")).toEqual({ utm_source: "google", gclid: "abc", referrer: "search.test", landing: "/ru/catalog" });
  });
  it("does not store private receipt links or internal referrers", () => {
    expect(landingSource(new URL("https://shop.test/ru/receipt/private-token"), "https://shop.test/ru")).toEqual({ landing: "/" });
  });
  it("ignores malformed cookies and rejects unbounded data", () => {
    for (const cookie of ["naa_traffic=%", "naa_traffic=null", "naa_traffic=[]", `naa_traffic=${"x".repeat(4001)}`]) {
      expect(readTrafficSource(new Request("https://shop.test", { headers: { cookie } }))).toBeNull();
    }
  });
  it("reads the campaign cookie without accepting arbitrary fields", () => {
    const cookie = `naa_traffic=${encodeURIComponent(JSON.stringify({ utm_source: "viber", secret: "discard", gclid: "x".repeat(500) }))}`;
    expect(readTrafficSource(new Request("https://shop.test", { headers: { cookie } }))).toEqual({ utm_source: "viber", gclid: "x".repeat(200) });
  });
});
