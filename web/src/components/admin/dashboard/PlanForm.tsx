"use client";
// Клиентский: план месяца вводится прямо на дашборде, страница пересчитывается после сохранения.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { staffCall } from "@/components/admin/staff-client";

export function PlanForm({ month, current }: { month: string; current: number | null }) {
  const router = useRouter();
  const [value, setValue] = useState(current === null ? "" : String(current));
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  return <form className="admin-quick-add" data-plan-form onSubmit={async (event) => {
    event.preventDefault(); setBusy(true); setStatus("");
    try { await staffCall("dashboard", { action: "plan", month, plan: value }); setStatus("План сохранён."); router.refresh(); }
    catch (reason) { setStatus(reason instanceof Error ? reason.message : "Не удалось сохранить план"); }
    finally { setBusy(false); }
  }}>
    <input aria-label="План выручки на месяц, руб. ПМР" data-plan-input inputMode="numeric" onChange={(event) => setValue(event.target.value)} placeholder="План выручки, руб. ПМР" value={value} />
    <button className="admin-button" disabled={busy || !value.trim()} type="submit">{current === null ? "Задать план" : "Изменить план"}</button>
    {status && <span className="admin-muted" role="status">{status}</span>}
  </form>;
}
