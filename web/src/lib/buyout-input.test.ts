import { describe, expect, it } from "vitest";
import { buyoutInput } from "./buyout-input";
const valid = { make: "Mercedes-Benz", model: "E-класс", year: 2013, running: "no", damage: "Кузов после ДТП", location: "Слободзея" };
describe("buyout input", () => {
  it("accepts a request without photos and up to five photos", () => {
    expect(buyoutInput(valid).photos).toEqual([]);
    expect(buyoutInput({ ...valid, photos: Array(5).fill("data:image/png;base64,AAAA") }).photos).toHaveLength(5);
  });
  it("rejects six photos, SVG and invalid photo payloads", () => {
    for (const photos of [Array(6).fill("data:image/png;base64,AAAA"), ["data:image/svg+xml;base64,AAAA"], [1], "photo"]) expect(() => buyoutInput({ ...valid, photos })).toThrow();
  });
  it("requires a plausible year and an explicit running state", () => {
    for (const year of ["", 1899, new Date().getFullYear() + 2, 2013.5]) expect(() => buyoutInput({ ...valid, year })).toThrow();
    expect(() => buyoutInput({ ...valid, running: "" })).toThrow();
  });
  it("rejects missing or oversized required fields", () => {
    expect(() => buyoutInput({ ...valid, location: " " })).toThrow();
    expect(() => buyoutInput({ ...valid, damage: "x".repeat(1001) })).toThrow();
  });
});
