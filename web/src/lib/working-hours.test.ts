import { describe, expect, it } from "vitest";

import { chisinauHour, isAfterHours, replyPromise, workMinutesBetween } from "./working-hours";

describe("часы ответа оператора", () => {
  it("23:00 по Кишинёву — нерабочее время, ответ с 8:00", () => {
    // Ноябрь: Кишинёв в UTC+2, значит 21:00 UTC — это 23:00 по местному.
    const late = new Date("2026-11-26T21:00:00Z");
    expect(chisinauHour(late)).toBe(23);
    expect(isAfterHours(late)).toBe(true);
    expect(replyPromise(isAfterHours(late))).toContain("Ответим в часы звонков: пн–пт 8–20, сб 9–14");
  });
  it("границы: 7:59 и 20:00 — ночь, 8:00 и 19:59 — день", () => {
    expect(isAfterHours(new Date("2026-11-26T05:59:00Z"))).toBe(true);
    expect(isAfterHours(new Date("2026-11-26T06:00:00Z"))).toBe(false);
    expect(isAfterHours(new Date("2026-11-26T17:59:00Z"))).toBe(false);
    expect(isAfterHours(new Date("2026-11-26T18:00:00Z"))).toBe(true);
  });
  it("суббота 9–14, воскресенье выходной (Ответы владельца)", () => {
    // 28.11.2026 — суббота, 29.11.2026 — воскресенье; UTC+2.
    expect(isAfterHours(new Date("2026-11-28T06:30:00Z"))).toBe(true);   // сб 8:30
    expect(isAfterHours(new Date("2026-11-28T07:00:00Z"))).toBe(false);  // сб 9:00
    expect(isAfterHours(new Date("2026-11-28T11:59:00Z"))).toBe(false);  // сб 13:59
    expect(isAfterHours(new Date("2026-11-28T12:00:00Z"))).toBe(true);   // сб 14:00
    expect(isAfterHours(new Date("2026-11-29T10:00:00Z"))).toBe(true);   // вс 12:00
  });
  it("летом учитывается переход на UTC+3", () => {
    expect(chisinauHour(new Date("2026-07-01T20:00:00Z"))).toBe(23);
  });
});

describe("П14: рабочие минуты для сроков ответа", () => {
  it("внутри дня считаются все минуты", () => {
    // 10:00–12:30 по Кишинёву (UTC+2 в ноябре).
    expect(workMinutesBetween(new Date("2026-11-26T08:00:00Z"), new Date("2026-11-26T10:30:00Z"))).toBe(150);
  });
  it("ночь не считается: 19:30 → 9:00 следующего дня = 90 минут", () => {
    expect(workMinutesBetween(new Date("2026-11-26T17:30:00Z"), new Date("2026-11-27T07:00:00Z"))).toBe(90);
  });
  it("заявка ночью: 23:00 → 9:30 = 90 минут", () => {
    expect(workMinutesBetween(new Date("2026-11-26T21:00:00Z"), new Date("2026-11-27T07:30:00Z"))).toBe(90);
  });
  it("летнее время UTC+3 и несколько дней подряд", () => {
    // 1 июля 19:00 → 3 июля 9:00 по Кишинёву: 60 + 720 + 60.
    expect(workMinutesBetween(new Date("2026-07-01T16:00:00Z"), new Date("2026-07-03T06:00:00Z"))).toBe(840);
  });
  it("перевод часов в конце октября не ломает счёт", () => {
    // 24 октября 2026 19:00 (UTC+3) → 26 октября 9:00 (UTC+2).
    expect(workMinutesBetween(new Date("2026-10-24T16:00:00Z"), new Date("2026-10-26T07:00:00Z"))).toBe(840);
  });
  it("обратный порядок — ноль", () => {
    expect(workMinutesBetween(new Date("2026-11-27T07:00:00Z"), new Date("2026-11-26T07:00:00Z"))).toBe(0);
  });
});
