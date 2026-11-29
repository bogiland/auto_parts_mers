/**
 * П15: название детали из типа, стороны и положения с правильным родом:
 * «Зеркало левое», «Фара левая», «Фонарь левый», «Колодки передние».
 * Без "server-only": тот же расчёт показывает подсказку названия в форме до сохранения.
 */

export type Gender = "m" | "f" | "n" | "pl";
export const genders: { id: Gender; label: string; sample: string }[] = [
  { id: "m", label: "мужской", sample: "левый, передний" },
  { id: "f", label: "женский", sample: "левая, передняя" },
  { id: "n", label: "средний", sample: "левое, переднее" },
  { id: "pl", label: "множественное", sample: "левые, передние" },
];

const sideWords: Record<string, Record<Gender, string>> = {
  left: { m: "левый", f: "левая", n: "левое", pl: "левые" },
  right: { m: "правый", f: "правая", n: "правое", pl: "правые" },
};
const positionWords: Record<string, Record<Gender, string>> = {
  front: { m: "передний", f: "передняя", n: "переднее", pl: "передние" },
  rear: { m: "задний", f: "задняя", n: "заднее", pl: "задние" },
};

// Существительные на «-ь» женского рода, которые встречаются в названиях деталей. Остальные на «-ь» — мужские (фонарь, двигатель).
const feminineSoft = ["дверь", "панель", "ось", "полуось", "тяга", "петля", "крестовина", "мембрана"];
const adjectiveEndings = ["ый", "ий", "ой", "ая", "яя", "ое", "ее", "ые", "ие"];

/**
 * Род по названию — для старых типов, у которых род не задан. Берём первое слово, похожее на
 * существительное («Тормозной диск» → «диск», «Головка блока» → «головка»), и смотрим окончание.
 */
export function guessGender(name: string): Gender {
  const original = name.trim().split(/[\s-]+/).filter(Boolean);
  const words = original.map((word) => word.toLowerCase().replace(/ё/g, "е"));
  const index = words.findIndex((word) => !adjectiveEndings.some((ending) => word.length > 3 && word.endsWith(ending)));
  const noun = words[index < 0 ? 0 : index] ?? "";
  if (!noun) return "m";
  // Сокращения: КПП, ГБЦ — «коробка», «головка».
  if (/^[А-ЯЁ]{2,4}$/.test(original[index < 0 ? 0 : index] ?? "")) return "f";
  if (feminineSoft.includes(noun)) return "f";
  if (/(а|я)$/.test(noun)) return "f";
  if (/(о|е)$/.test(noun)) return "n";
  if (/(ы|и)$/.test(noun)) return "pl";
  return "m";
}

export type NamedType = { nameRu: string; nameRo: string; hasSide: boolean; hasPosition: boolean; gender?: Gender | null };

export function typeGender(type: NamedType): Gender {
  return type.gender ?? guessGender(type.nameRu);
}

export function partName(type: NamedType, side: string, position: string) {
  const gender = typeGender(type);
  const sideLabel = type.hasSide ? sideWords[side]?.[gender] ?? "" : "";
  const positionLabel = type.hasPosition ? positionWords[position]?.[gender] ?? "" : "";
  return [type.nameRu, sideLabel, positionLabel].filter(Boolean).join(" ");
}

/** RO-название берётся из справочника; у румынских прилагательных стороны род не меняется. */
export function partNameRo(type: NamedType, side: string, position: string) {
  if (!type.nameRo) return "";
  const sideLabel = type.hasSide ? ({ left: "stânga", right: "dreapta" } as Record<string, string>)[side] ?? "" : "";
  const positionLabel = type.hasPosition ? ({ front: "față", rear: "spate" } as Record<string, string>)[position] ?? "" : "";
  return [type.nameRo, sideLabel, positionLabel].filter(Boolean).join(" ");
}
