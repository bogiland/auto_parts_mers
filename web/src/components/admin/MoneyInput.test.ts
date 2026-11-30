import { describe, expect, it } from "vitest";
import { moneyRub } from "./MoneyInput";

describe("цена детали в валюте: округление вверх до шага", () => {
  const rule = { roundTo: 10 };
  it("345,12 → 350; 421,47 → 430", () => {
    expect(moneyRub({ amount: "20.92", currency: "USD", rate: "16.5" }, rule)).toBe(350); // 345,18
    expect(moneyRub({ amount: "500.9", currency: "MDL", rate: "0.8414" }, rule)).toBe(430); // 421,46
  });
  it("ровная сумма не растёт: 120 $ по 16,50 = 1 980", () => {
    expect(moneyRub({ amount: "120", currency: "USD", rate: "16.5" }, rule)).toBe(1980);
  });
  it("в рублях — как ввели, без округления", () => {
    expect(moneyRub({ amount: "345", currency: "RUB", rate: "" }, rule)).toBe(345);
  });
  it("расходы и продажи (без правила) — обычное округление до рубля", () => {
    expect(moneyRub({ amount: "20.92", currency: "USD", rate: "16.5" })).toBe(345);
  });
});
