import { listingsToRemove } from "@/lib/marketplace-db";
export async function MarketplaceReminders() {
  const rows = await listingsToRemove();
  if (!rows.length) return null;
  return <section className="admin-card"><h2>Снять объявление</h2>{rows.map(row => <p key={`${row.product_id}-${row.platform}`}>{row.name} · {row.platform} {row.url && <a href={row.url} rel="noopener noreferrer" target="_blank">Открыть объявление</a>} · <a href={`/admin/inventory?q=${encodeURIComponent(row.name)}`}>Отметить снятие в карточке</a></p>)}</section>;
}
