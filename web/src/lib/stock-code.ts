/**
 * П25. Складской код детали: короткий, его вводят сами или он собирается по шаблону из настроек.
 * По нему деталь ищут на складе, в админке и по телефону; он же «наша метка» для возврата.
 * Системный артикул NAA-000123 остаётся внутренним.
 *
 * Шаблон по умолчанию «{body}-{donor}-{n}»: кузов донора, номер машины на площадке (2 знака)
 * и номер детали с этой машины (3 знака) — W212-07-015. Деталь без донора: кузов «N», машина «00».
 * Та же логика повторена в SQL для старых деталей: db/p25-stock-code.sql.
 */
export const defaultStockCodeTemplate = "{body}-{donor}-{n}";
export const stockCodeMaxLength = 24;

// Кириллица, похожая на латиницу, вводится по ошибке раскладки: «М212А» и «M212A» — один код.
const lookalikes: Record<string, string> = { А: "A", В: "B", Е: "E", Ё: "E", К: "K", М: "M", Н: "H", О: "O", Р: "P", С: "C", Т: "T", Х: "X", У: "Y" };

/** Верхний регистр, похожие кириллические буквы — латиницей. Пробелы по краям убираются. */
export function normalizeStockCode(value: string) {
  return value.trim().toUpperCase().replace(/[АВЕЁКМНОРСТХУ]/g, (letter) => lookalikes[letter] ?? letter);
}

/** Своё значение: буквы и цифры, дефис между ними, без пробелов. Пусто — код соберётся по шаблону. */
export function stockCodeProblem(value: string): string | null {
  if (!value) return null;
  if (value.length > stockCodeMaxLength) return `Код на складе — не длиннее ${stockCodeMaxLength} знаков.`;
  if (/\s/.test(value)) return "Код на складе — без пробелов: буквы, цифры и дефис.";
  if (!/^[\p{Lu}\d]+(?:-[\p{Lu}\d]+)*$/u.test(value)) return "Код на складе — буквы и цифры, дефис можно только между ними.";
  return null;
}

/** Кузов для кода: из поколения (W212), иначе из модели, только латиница и цифры, до 8 знаков. */
export function codeBody(donor: { generation?: string; model?: string; make?: string } | null) {
  if (!donor) return "N";
  for (const source of [donor.generation, donor.model, donor.make]) {
    // Только латиница и цифры из исходной строки: «E-класс» → «E», а не «EKACC» через двойники кириллицы.
    const clean = (source ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
    if (clean) return clean;
  }
  return "X";
}

export const yardLabel = (yardNo: number | null | undefined) => (yardNo ? String(yardNo).padStart(2, "0") : "00");

/** Шаблон проверяется при сохранении настроек: обязательно {n}, остальное — буквы, цифры и дефис. */
export function templateProblem(template: string): string | null {
  if (!template.includes("{n}")) return "В шаблоне кода нужен номер детали {n}.";
  const rest = template.replace(/\{(body|donor|n)\}/g, "");
  if (/[{}]/.test(rest)) return "В шаблоне кода можно использовать только {body}, {donor} и {n}.";
  if (!/^[A-Za-z0-9-]*$/.test(rest)) return "Шаблон кода: латинские буквы, цифры, дефис и {body}, {donor}, {n}.";
  return null;
}

export function fillTemplate(template: string, parts: { body: string; donor: string; n: number }) {
  return normalizeStockCode(template.replaceAll("{body}", parts.body).replaceAll("{donor}", parts.donor).replaceAll("{n}", String(parts.n).padStart(3, "0")));
}
