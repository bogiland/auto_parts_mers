import Link from "@/components/ui/LocaleLink";
import { MarketplaceReminders } from "./MarketplaceReminders";
import { one } from "@/lib/db";
import { shiftQueue } from "@/lib/crm";
import { partFilterCounts } from "@/lib/parts-db";
import { thresholds } from "@/lib/dashboard-db";

/** П17: экран оператора — заказы, обращения, задачи и склад. Денег, себестоимости и прибыли здесь нет. */
export async function OperatorDashboard({ staffId }: { staffId: number }) {
  const limits = await thresholds();
  const [row, queue, parts] = await Promise.all([
    one<{ received: number; late: number; ready: number; tasks: number; overdue: number }>(`SELECT
      (SELECT COUNT(*)::int FROM orders WHERE status='received') AS received,
      (SELECT COUNT(*)::int FROM orders WHERE status='received' AND created_at::timestamptz < now() - ($1::int * interval '1 hour')) AS late,
      (SELECT COUNT(*)::int FROM orders WHERE status='ready') AS ready,
      (SELECT COUNT(*)::int FROM crm_tasks WHERE NOT done AND owner_id=$2 AND (due_at AT TIME ZONE 'Europe/Chisinau')::date = (now() AT TIME ZONE 'Europe/Chisinau')::date) AS tasks,
      (SELECT COUNT(*)::int FROM crm_tasks WHERE NOT done AND owner_id=$2 AND due_at < now()) AS overdue`, [limits.replyHours, staffId]),
    shiftQueue(), partFilterCounts(),
  ]);
  const cards = [
    { key: "received", value: row?.received ?? 0, title: "Новые заказы", href: "/admin/orders" },
    { key: "late", value: row?.late ?? 0, title: `Заказы без ответа дольше ${limits.replyHours} ч`, href: "/admin/orders" },
    { key: "ready", value: row?.ready ?? 0, title: "Готовы к выдаче", href: "/admin/orders" },
    { key: "queue", value: queue.length, title: "Очередь смены", href: "/admin/requests?tab=queue" },
    { key: "tasks", value: row?.tasks ?? 0, title: "Мои задачи на сегодня", href: "/admin/requests?tab=tasks" },
    { key: "overdue", value: row?.overdue ?? 0, title: "Мои просроченные задачи", href: "/admin/requests?tab=tasks" },
    { key: "no_photo", value: parts.no_photo, title: "Детали без фото", href: "/admin/inventory?filter=no_photo" },
    { key: "no_price", value: parts.no_price, title: "Детали без цены", href: "/admin/inventory?filter=no_price" },
    { key: "to_fill", value: parts.to_fill, title: "Дозаполнить: нет OEM или характеристик", href: "/admin/inventory?filter=to_fill" },
  ];
  return <><MarketplaceReminders /><div className="admin-grid" data-operator-dashboard>{cards.map((card) => <Link className={`admin-card admin-signal ${card.value ? "is-hot" : ""}`} data-signal={card.key} href={card.href} key={card.key}><strong>{card.value}</strong><span>{card.title}</span></Link>)}</div></>;
}
