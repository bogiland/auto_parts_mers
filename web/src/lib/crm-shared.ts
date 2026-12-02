/**
 * П14: общее для сервера и браузера — источники обращений, этапы и пороги очереди смены.
 * Без "server-only": этот файл импортирует и экран обращений.
 */

export const sources = [
  { id: "catalog", label: "Сайт" },
  { id: "expert", label: "Эксперт" },
  { id: "buyout", label: "Выкуп" },
  { id: "service", label: "Услуги" },
  { id: "call", label: "Звонок" },
  { id: "telegram", label: "Telegram" },
  { id: "viber", label: "Viber" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "site", label: "Заказ с сайта" },
  { id: "advertising", label: "Реклама" },
  { id: "other", label: "Другое" },
] as const;

/** Источники, которые оператор выбирает руками при звонке или переписке. */
export const manualSources = ["call", "telegram", "viber", "whatsapp", "other"] as const;

export function sourceLabel(id: string) {
  return sources.find((item) => item.id === id)?.label ?? (id === "demo" ? "Демо" : id || "—");
}

/** Фильтр источника на экране «Обращения»: «Сайт» — заявки «Узнать цену» и заказы с сайта. */
export const sourceFilters = [
  { id: "all", label: "Все", match: [] as string[] },
  { id: "site", label: "Сайт", match: ["catalog", "site"] },
  { id: "expert", label: "Эксперт", match: ["expert"] },
  { id: "buyout", label: "Выкуп", match: ["buyout"] },
  { id: "service", label: "Услуги", match: ["service"] },
  { id: "call", label: "Звонок", match: ["call"] },
  { id: "telegram", label: "Telegram", match: ["telegram"] },
  { id: "other", label: "Другие", match: ["viber", "whatsapp", "advertising", "other", "demo"] },
] as const;

export const stageLabels: Record<string, string> = {
  new: "Новое", working: "В работе", offered: "Предложение отправлено", waiting: "Ждём клиента", issued: "Выдано", refused: "Отказ",
};

/**
 * Пороги очереди смены в рабочих минутах (8:00–20:00 по Кишинёву).
 * 2 часа без ответа — из задачи П14. 4 часа на ответ по предложению — наше допущение,
 * владелец может поменять число здесь.
 */
export const noReplyMinutes = 120;
export const offerSilenceMinutes = 240;

export type QueueKind = "unassigned" | "no_reply" | "overdue_task" | "offer_silent" | "order_ready" | "part_arrived" | "send_error";

export const queueLabels: Record<QueueKind, string> = {
  no_reply: "Без ответа дольше 2 рабочих часов",
  overdue_task: "Просроченные контакты",
  unassigned: "Обращения без ответственного",
  offer_silent: "Предложение без ответа клиента",
  order_ready: "Заказ готов к выдаче",
  part_arrived: "Пришла ожидаемая деталь",
  send_error: "Ошибки отправки уведомлений",
};

export type QueueItem = { kind: QueueKind; key: string; title: string; detail: string; caseId: number | null; orderId: number | null; since: string; workMinutes: number | null };
