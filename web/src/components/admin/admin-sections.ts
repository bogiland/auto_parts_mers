import { Boxes, Car, ChartNoAxesCombined, ClipboardList, Contact, Download, FileText, LayoutDashboard, LayoutTemplate, Library, Package, Receipt, Settings, Shield, Undo2, Users, Wallet } from "lucide-react";

export const sections = {
  dashboard: { label: "Дашборд", group: "Обзор", icon: LayoutDashboard, subtitle: "Сводка работы магазина" },
  requests: { label: "Обращения", group: "Продажи", icon: Contact, subtitle: "Заявки с сайта, эксперт, звонки и Telegram, очередь смены и задачи — один экран" },
  orders: { label: "Заказы", group: "Продажи", icon: ClipboardList, subtitle: "Подтверждение и выдача заказов" },
  clients: { label: "Клиенты", group: "Продажи", icon: Users, subtitle: "Покупатели и история заказов" },
  // П14: «Задачи» и «Заявки» — вкладка и фильтр на экране «Обращения»; старые адреса ведут туда.
  tasks: { label: "Задачи", group: "Продажи", icon: ClipboardList, subtitle: "Сегодня, завтра и просроченные звонки", hidden: true },
  // П16: профиль открывается по аватарке внизу меню, отдельного пункта нет.
  profile: { label: "Мой профиль", group: "Команда", icon: Contact, subtitle: "Подключение Telegram", hidden: true },
  // П16: «Вакансии» и «Отклики» — один раздел с вкладками; адрес /admin/candidates ведёт туда.
  candidates: { label: "Отклики", group: "Команда", icon: Users, subtitle: "Отклики на вакансии", owner: true, hidden: true },
  vacancies: { label: "Вакансии и отклики", group: "Команда", icon: FileText, subtitle: "Вакансии на сайте и отклики кандидатов", owner: true },
  applications: { label: "Заявки", group: "Продажи", icon: FileText, subtitle: "Заявки на детали из каталога", hidden: true },
  returns: { label: "Возвраты", group: "Продажи", icon: Undo2, subtitle: "Осмотр, решение и сумма возврата" },
  reviews: { label: "Отзывы", group: "Продажи", icon: FileText, subtitle: "Проверка отзывов и ответы" },
  inventory: { label: "Детали", group: "Склад", icon: Package, subtitle: "Цены и остатки" },
  donors: { label: "Доноры", group: "Склад", icon: Car, subtitle: "Машины, с которых снимают детали" },
  import: { label: "Импорт", group: "Служебное", icon: Download, subtitle: "Обновление склада из CSV" },
  reference: { label: "Справочники", group: "Склад", icon: Library, subtitle: "Категории, типы деталей, марки и бренды", owner: true },
  money: { label: "Деньги", group: "Финансы", icon: Wallet, subtitle: "Поступления, возвраты, расходы и прибыль за период", owner: true },
  expenses: { label: "Расходы", group: "Финансы", icon: Receipt, subtitle: "Покупка доноров, разборка, аренда, реклама — в руб. ПМР", owner: true },
  // П16–П17: воронка и отчёты переехали на дашборд; адрес /admin/reports ведёт туда.
  reports: { label: "Отчёты", group: "Финансы", icon: ChartNoAxesCombined, subtitle: "Показатели продаж", owner: true, hidden: true },
  // П15: себестоимость — полем в карточке детали и одной формой в карточке донора. Старый раздел скрыт из меню, адрес работает.
  costs: { label: "Себестоимость", group: "Финансы", icon: Boxes, subtitle: "Закупочная стоимость деталей. Удобнее — в карточке донора: все детали машины одной формой", owner: true, hidden: true },
  // П13: экспорт теперь кнопкой в «Заказах». Раздел скрыт из меню, адрес /admin/export ведёт в «Заказы».
  export: { label: "Экспорт", group: "Финансы", icon: Download, subtitle: "Выгрузка заказов", owner: true, hidden: true },
  pages: { label: "Страницы", group: "Сайт", icon: LayoutTemplate, subtitle: "Текст, фото и порядок страниц сайта", owner: true },
  // П22: оператору раздел открыт ради заметок о донорах; остальные статьи он не видит и не правит (lib/news.ts).
  news: { label: "Новости", group: "Сайт", icon: FileText, subtitle: "Новости, статьи и заметки о машинах-донорах" },
  advertising: { label: "Реклама на сайте", group: "Маркетинг", icon: LayoutTemplate, subtitle: "Места, баннеры и отчёты", owner: true },
  users: { label: "Пользователи", group: "Команда", icon: Users, subtitle: "Доступ сотрудников", owner: true },
  settings: { label: "Настройки", group: "Система", icon: Settings, subtitle: "Контакты, часы и курс валют", owner: true },
  journal: { label: "Журнал", group: "Служебное", icon: Shield, subtitle: "История действий сотрудников", owner: true },
} as const;
export type Section = keyof typeof sections;
