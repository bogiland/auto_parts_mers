/**
 * Когда оператор ответит. Писать можно в любое время, а звонки по «Ответам владельца» (ПРОЕКТ.md):
 * пн–пт 8–20, сб 9–14, вс выходной, по времени Молдовы. Заявка, пришедшая ночью или в воскресенье,
 * получает честное «Ответим в часы звонков», а не обещание перезвонить сейчас.
 */
export const operatorOpens = 8;
export const operatorCloses = 20;
/** Часы звонков по дням недели (0 — воскресенье). null — выходной. */
export const callHours: (readonly [number, number] | null)[] = [null, [8, 20], [8, 20], [8, 20], [8, 20], [8, 20], [9, 14]];
export const callHoursLine = "пн–пт 8–20, сб 9–14";

/** Час по Кишинёву: сервер может стоять в другом часовом поясе. */
export function chisinauHour(date: Date) {
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Europe/Chisinau" }).format(date));
}

/** День недели по Кишинёву: 0 — воскресенье. */
export function chisinauWeekday(date: Date) {
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "Europe/Chisinau" }).format(date));
}

export function isAfterHours(date: Date = new Date()) {
  const hours = callHours[chisinauWeekday(date)];
  const hour = chisinauHour(date);
  return !hours || hour < hours[0] || hour >= hours[1];
}

export function replyPromise(afterHours: boolean) {
  return afterHours
    ? `Сейчас нерабочее время. Ответим в часы звонков: ${callHoursLine}.`
    : `Оператор свяжется с вами в часы звонков: ${callHoursLine}.`;
}

/** Смещение Кишинёва от UTC в минутах на момент date (летом +180, зимой +120). */
function chisinauOffset(date: Date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Chisinau", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(date).map((part) => [part.type, part.value]));
  const local = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
  return Math.round((local - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** Момент «hour:00 по Кишинёву» в день, на который приходится date по Кишинёву. */
function chisinauAt(date: Date, hour: number) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Chisinau" }).format(date).split("-").map(Number);
  const guess = Date.UTC(day[0]!, day[1]! - 1, day[2]!, hour);
  return new Date(guess - chisinauOffset(new Date(guess)) * 60000);
}

/**
 * П14: сколько рабочих минут (8:00–20:00 по Кишинёву, каждый день) прошло между from и to.
 * Заявка, пришедшая в 19:30, к 9:00 утра «ждёт» 90 минут, а не 13,5 часа: ночь не считается.
 */
export function workMinutesBetween(from: Date, to: Date) {
  if (!(to > from)) return 0;
  let total = 0;
  let cursor = from;
  for (let guard = 0; guard < 400 && cursor < to; guard++) {
    const open = chisinauAt(cursor, operatorOpens), close = chisinauAt(cursor, operatorCloses);
    const start = cursor > open ? cursor : open, end = to < close ? to : close;
    if (end > start) total += (end.getTime() - start.getTime()) / 60000;
    // Следующий день: закрытие + 12 ч — это уже завтра по Кишинёву при любом переводе часов; берём его полночь.
    cursor = chisinauAt(new Date(close.getTime() + 12 * 3600000), 0);
  }
  return Math.floor(total);
}
