import { describe, expect, it } from "vitest";

import { codeBody, fillTemplate, normalizeStockCode, stockCodeProblem, templateProblem, yardLabel } from "./stock-code";

describe("П25: складской код", () => {
  it("регистр не важен, кириллица-двойник становится латиницей", () => {
    expect(normalizeStockCode(" m212a ")).toBe("M212A");
    expect(normalizeStockCode("М212А")).toBe("M212A"); // кириллические М и А
    expect(normalizeStockCode("w212-07-015")).toBe("W212-07-015");
  });
  it("свой код: буквы и цифры, дефис между ними, без пробелов", () => {
    expect(stockCodeProblem("M212A")).toBeNull();
    expect(stockCodeProblem("W212-07-015")).toBeNull();
    expect(stockCodeProblem("")).toBeNull();
    expect(stockCodeProblem("M 212")).toMatch(/без пробелов/);
    expect(stockCodeProblem("-M212")).toMatch(/дефис/);
    expect(stockCodeProblem("M212--A")).toMatch(/дефис/);
    expect(stockCodeProblem("M212/A")).toMatch(/буквы и цифры/);
    expect(stockCodeProblem("A".repeat(25))).toMatch(/24/);
  });
  it("код по шаблону: кузов, номер машины, номер детали", () => {
    expect(fillTemplate("{body}-{donor}-{n}", { body: codeBody({ generation: "W212", model: "E-класс", make: "Mercedes-Benz" }), donor: yardLabel(7), n: 15 })).toBe("W212-07-015");
    expect(fillTemplate("{body}-{donor}-{n}", { body: codeBody(null), donor: yardLabel(null), n: 3 })).toBe("N-00-003");
    expect(fillTemplate("{body}-{donor}-{n}", { body: "F10", donor: yardLabel(123), n: 1234 })).toBe("F10-123-1234");
    expect(codeBody({ generation: "", model: "Model 3", make: "Tesla" })).toBe("MODEL3");
    expect(codeBody({ generation: "E-класс", model: "", make: "" })).toBe("E");
    expect(codeBody({ generation: "", model: "Е-класс", make: "Mercedes-Benz" })).toBe("MERCEDES"); // кириллическая Е — не латиница
  });
  it("шаблон из настроек проверяется", () => {
    expect(templateProblem("{body}-{donor}-{n}")).toBeNull();
    expect(templateProblem("{body}-{donor}")).toMatch(/\{n\}/);
    expect(templateProblem("{body}-{x}-{n}")).toMatch(/только/);
    expect(templateProblem("{body}_{n}")).toMatch(/латинские/);
  });
});
