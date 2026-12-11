import { redirect } from "next/navigation";

import { PrintButton } from "@/components/admin/parts/PrintButton";
import { labelParts } from "@/lib/parts-db";
import { qrSvg } from "@/lib/qr";
import { siteUrl } from "@/lib/seo";
import { currentStaff } from "@/lib/staff-auth";
import { yardLabel } from "@/lib/stock-code";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * П25. Бирки деталей: код крупно, QR на деталь в админке, название и донор.
 *   /admin/labels?ids=part-1,part-2           — выбранные детали
 *   /admin/labels?donor=donor-…                — все детали донора
 *   &format=a4                                 — листом A4 (3 × 7 = 21 бирка), по умолчанию 58×40 мм для термопринтера
 * QR ведёт на /admin/part/<id>: там «−1 продал» и «Где лежит».
 */
export default async function LabelsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  const one = (key: string) => (Array.isArray(query[key]) ? query[key][0] : query[key]) ?? "";
  const ids = one("ids").split(",").map((id) => id.trim()).filter(Boolean);
  const donor = one("donor");
  const format = one("format") === "a4" ? "a4" : "thermo";
  const staff = await currentStaff();
  if (!staff) redirect(`/admin/login?next=${encodeURIComponent(`/admin/labels?${new URLSearchParams(Object.entries({ ids: ids.join(","), donor, format }).filter(([, value]) => value)).toString()}`)}`);
  const parts = await labelParts({ ids, donorId: donor });
  const base = siteUrl();
  const link = (next: string) => `/admin/labels?${new URLSearchParams(Object.entries({ ids: ids.join(","), donor, format: next }).filter(([, value]) => value)).toString()}`;
  const page = format === "a4" ? "@page { size: A4; margin: 8mm; }" : "@page { size: 58mm 40mm; margin: 0; }";

  return <main className="labels-page" data-format={format}>
    <style>{page}</style>
    <div className="labels-toolbar">
      <strong>Бирки: {parts.length}</strong>
      <a aria-current={format === "thermo"} href={link("thermo")}>Термопринтер 58×40 мм</a>
      <a aria-current={format === "a4"} href={link("a4")}>Лист A4</a>
      <PrintButton />
      {!parts.length && <span>Деталей не нашлось: проверьте ссылку.</span>}
    </div>
    <div className="labels-sheet">
      {parts.map((part) => {
        const url = `${base}/admin/part/${encodeURIComponent(part.id)}`;
        const donorLine = part.donorTitle ? `${part.yardNo ? `№ ${yardLabel(part.yardNo)} · ` : ""}${part.donorTitle}` : "без донора";
        return <article className="label" data-label={part.id} key={part.id}>
          <div className="label-text">
            {/* Длинный код — мельче, чтобы влез в строку и переносился по дефису, а не посреди числа. */}
            <p className="label-code" data-label-code data-size={(part.stockCode || "").length > 12 ? "s" : (part.stockCode || "").length > 8 ? "m" : "l"}>{part.stockCode || "код не выдан"}</p>
            <p className="label-name">{part.nameRu}</p>
            <p className="label-donor">{donorLine}</p>
          </div>
          <div className="label-qr" dangerouslySetInnerHTML={{ __html: qrSvg(url, 96, `QR: деталь ${part.stockCode} в админке`) }} />
        </article>;
      })}
    </div>
  </main>;
}
