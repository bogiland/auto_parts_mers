// Страницы админки для замера П11 (qa/p10-perf.mjs --admin). Вход — владелец QA.
export const adminPages = [
  ["Админка: дашборд", "/admin/dashboard"],
  ["Админка: детали", "/admin/inventory"],
  ["Админка: детали, поиск №1000", "/admin/inventory?q=P10-001000"],
  ["Админка: доноры", "/admin/donors"],
  ["Админка: заказы", "/admin/orders"],
  ["Админка: возвраты", "/admin/returns"],
  ["Админка: журнал", "/admin/journal"],
];
