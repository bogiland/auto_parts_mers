import { describe, expect, it } from "vitest";
import { guessGender, partName } from "./part-naming";

const type = (nameRu: string, hasSide = true, hasPosition = false) => ({ nameRu, nameRo: "", hasSide, hasPosition });

describe("П15: род в названии детали", () => {
  it("зеркало — средний род: «Зеркало левое», а не «Зеркало левая»", () => {
    expect(partName(type("Зеркало"), "left", "")).toBe("Зеркало левое");
  });
  it("фара, дверь — женский; фонарь, рычаг — мужской", () => {
    expect(partName(type("Фара"), "right", "")).toBe("Фара правая");
    expect(partName(type("Дверь", true, true), "left", "front")).toBe("Дверь левая передняя");
    expect(partName(type("Фонарь", true, true), "left", "rear")).toBe("Фонарь левый задний");
    expect(partName(type("Рычаг", true, true), "right", "front")).toBe("Рычаг правый передний");
  });
  it("множественное число и составные названия", () => {
    expect(partName(type("Колодки", false, true), "", "front")).toBe("Колодки передние");
    expect(guessGender("Тормозной диск")).toBe("m");
    expect(guessGender("Противотуманная фара")).toBe("f");
    expect(guessGender("Головка блока цилиндров")).toBe("f");
    expect(guessGender("Двигатель в сборе")).toBe("m");
    expect(guessGender("КПП")).toBe("f");
  });
  it("заданный в справочнике род важнее угаданного", () => {
    expect(partName({ ...type("Амортизатор", true, true), gender: "m" }, "left", "front")).toBe("Амортизатор левый передний");
    expect(partName({ ...type("Стекло"), gender: "n" }, "right", "")).toBe("Стекло правое");
  });
  it("без стороны у типа слово стороны не добавляется", () => {
    expect(partName(type("Стартер", false), "left", "")).toBe("Стартер");
  });
});
