"use client";
// Клиентский: панель записи открывается и закрывается в браузере, Esc закрывает её.

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";

/**
 * П16: одна панель просмотра и правки записи для всей админки — справа, на телефоне во весь экран.
 * Раньше формы статьи, баннера и вакансии открывались под списком, а карточки — справа или поверх.
 */
export function RecordPanel({ title, onClose, children, wide = false, name }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; name?: string }) {
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  return <div className="admin-detail-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section aria-label={title} className={`admin-detail ${wide ? "admin-detail-wide" : ""}`} data-record-panel={name ?? ""} role="dialog">
      <header><h2>{title}</h2><button aria-label="Закрыть" onClick={onClose} type="button"><X size={22} /></button></header>
      {children}
    </section>
  </div>;
}
