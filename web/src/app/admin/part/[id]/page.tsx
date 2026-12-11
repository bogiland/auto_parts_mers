import NextLink from "next/link";
import { notFound, redirect } from "next/navigation";

import { PartQuickActions } from "@/components/admin/parts/PartQuickActions";
import { partById } from "@/lib/parts-db";
import { one } from "@/lib/db";
import { currentStaff } from "@/lib/staff-auth";
import { yardLabel } from "@/lib/stock-code";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * П25. Деталь по QR с бирки: открывается с телефона сотрудника.
 * Код крупно, цена, остаток и две кнопки: «−1 продал» и «Где лежит».
 * Не вошёл — сначала вход, потом сюда же.
 */
export default async function PartByQr({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await currentStaff();
  if (!staff) redirect(`/admin/login?next=${encodeURIComponent(`/admin/part/${id}`)}`);
  const part = await partById(decodeURIComponent(id));
  if (!part) notFound();
  const yard = part.donorId ? (await one<{ yard_no: number | null }>("SELECT yard_no FROM donors WHERE id=$1", [part.donorId]))?.yard_no ?? null : null;
  const photo = part.photos[0];
  const price = part.priceMode === "fixed" && part.priceMdl !== null ? part.priceMdl : null;

  // Оформление админки (тёмная тема .admin-shell) без бокового меню: страница открывается с телефона по QR.
  return <div className="admin-shell"><main className="admin-qr-part" data-qr-part={part.id}>
    <p className="admin-muted"><NextLink href="/admin/inventory">← Все детали</NextLink></p>
    <p className="admin-qr-code" data-qr-code>{part.stockCode || "код не выдан"}</p>
    <h1>{part.nameRu}</h1>
    {/* eslint-disable-next-line @next/next/no-img-element -- превью 400 px с диска, без оптимизатора */}
    {photo && <img alt="" className="admin-qr-photo" src={photo.preview || photo.src} />}
    <dl className="admin-qr-facts">
      <div><dt>Цена</dt><dd>{price === null ? "по запросу" : `${price.toLocaleString("ru-RU")} руб.`}</dd></div>
      <div><dt>Остаток</dt><dd data-qr-stock>{part.stock} шт.</dd></div>
      <div><dt>Донор</dt><dd>{part.donorTitle ? `${yard ? `№ ${yardLabel(yard)} · ` : ""}${part.donorTitle}` : "без донора"}</dd></div>
      {part.hidden && <div><dt>На сайте</dt><dd>скрыта</dd></div>}
    </dl>
    <PartQuickActions id={part.id} location={part.location} price={price} stock={part.stock} />
  </main></div>;
}
