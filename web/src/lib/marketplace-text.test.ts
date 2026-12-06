import { describe, expect, it } from "vitest";
import { listingText, type ListingInput } from "./marketplace-text";
import { formatPrice } from "./money";
const part: ListingInput = { nameRu: "Фара W212", nameRo: "Far W212", oem: "A2128200339", cars: ["Mercedes-Benz W212 2013", "Mercedes-Benz W212 2013", "Mercedes-Benz W212 2014"], conditionRu: "Б/у", conditionRo: "Second hand", price: 100, restricted: true, returnDays: 2, url: "https://parts.example/ro/products/far?x=1", phone: "+373 *** ** ***" };
describe("public and marketplace prices", () => {
  it("uses RUB per MDL, rounds upwards, and never substitutes a missing rate", () => {
    expect(formatPrice(100, "ro", 0.8)).toBe("125 L");
    expect(formatPrice(101, "ro", 0.8)).toBe("127 L");
    expect(formatPrice(100, "ru", null)).toBe("100 руб.");
    expect(formatPrice(100, "ro", null)).toBe("Preț la cerere");
    expect(formatPrice(100, "ro", -1)).toBe("Preț la cerere");
  });
  it("keeps each compatible car on its own line, removes duplicates, and identifies the source", () => {
    const text = listingText(part, "ro", "makler", "MDL", 0.8);
    expect(text).toContain("Far W212\nOEM: A2128200339\nMercedes-Benz W212 2013\nMercedes-Benz W212 2014");
    expect(text).toContain("125 L\nFără retur");
    expect(text).toContain("utm_source=makler");
    expect(text).not.toMatch(/[А-Яа-я]/);
  });
  it("does not pass off an untranslated product as Romanian", () => {
    expect(listingText({ ...part, nameRo: "" }, "ro", "999", "USD", 16.5)).toBe("");
    expect(listingText(part, "ru", "999", "USD", 16.5)).toContain("7 USD");
    expect(listingText(part, "ru", "999", "MDL", null)).toContain("Цена по запросу");
  });
});
