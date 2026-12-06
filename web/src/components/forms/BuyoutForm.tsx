"use client";
import { T } from "@/components/ui/T";
import { useState, type FormEvent } from "react";
import { PhoneField } from "@/components/forms/PhoneField";
import { ContactLine, FormError, SentNotice, firstMissing } from "@/components/forms/RequestParts";
import { useHumanCheck } from "@/components/forms/HumanCheck";

async function photoData(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 10_000_000) throw new Error("Выберите JPG, PNG или WebP до 10 МБ.");
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Не удалось подготовить фото. Попробуйте другой браузер.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL("image/webp", 0.65);
    if (result.length > 1_100_000) throw new Error("Фотография слишком большая. Выберите снимок меньшего размера.");
    return result;
  } finally { bitmap.close(); }
}

const inputClass = "h-control min-w-0 rounded-ui border border-line bg-white px-3 text-body text-ink outline-none focus:border-accent";
export function BuyoutForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<{ afterHours: boolean } | null>(null);
  const human = useHumanCheck();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    const form = event.currentTarget;
    const missing = firstMissing(form); if (missing) { setError(missing); return; }
    if (!human.ready) { setError("Подтвердите, что вы не робот."); return; }
    const values = new FormData(form);
    const files = values.getAll("photos").filter((file): file is File => file instanceof File && file.size > 0);
    if (files.length > 5) { setError("Добавьте не больше пяти фотографий."); return; }
    setBusy(true); setError("");
    try {
      const photos: string[] = [];
      for (const file of files) photos.push(await photoData(file));
      const body = Object.fromEntries(["make", "model", "year", "running", "damage", "location", "phone"].map((key) => [key, values.get(key)]));
      const response = await fetch("/api/buyout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, photos, ...human.fields() }) });
      const data = await response.json().catch(() => ({}));
      human.reset();
      if (!response.ok) throw new Error(data.message || "Не удалось отправить заявку.");
      setSent({ afterHours: Boolean(data.afterHours) });
    } catch (error) { setError(error instanceof Error ? error.message : "Нет связи с сервером. Повторите попытку."); }
    finally { setBusy(false); }
  }
  if (sent) return <div className="grid gap-4"><SentNotice afterHours={sent.afterHours} /><ContactLine /></div>;
  return <form className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2" onSubmit={submit}>
    <label className="grid min-w-0 gap-1 text-body"><T text="Марка" /><input className={inputClass} maxLength={80} name="make" required /></label>
    <label className="grid min-w-0 gap-1 text-body"><T text="Модель" /><input className={inputClass} maxLength={100} name="model" required /></label>
    <label className="grid min-w-0 gap-1 text-body">Год выпуска<input className={inputClass} max={new Date().getFullYear()+1} min={1900} name="year" required type="number" /></label>
    <label className="grid min-w-0 gap-1 text-body">На ходу<select className={inputClass} defaultValue="" name="running" required><option disabled value="">Выберите</option><option value="yes">Да</option><option value="no">Нет</option><option value="unknown">Не знаю</option></select></label>
    <label className="grid min-w-0 gap-1 text-body md:col-span-2">Что повреждено<textarea className="min-w-0 rounded-ui border border-line p-3 text-body" maxLength={1000} name="damage" placeholder="Опишите повреждения или напишите, что их нет" required rows={3} /></label>
    <label className="grid min-w-0 gap-1 text-body md:col-span-2">Где стоит автомобиль<input className={inputClass} maxLength={300} name="location" required /></label>
    <label className="grid min-w-0 gap-1 text-body"><T text="Телефон" /><PhoneField /></label>
    <label className="grid min-w-0 gap-1 text-body">До пяти фото<input accept="image/jpeg,image/png,image/webp" className="min-w-0 text-meta" multiple name="photos" type="file" /><span className="text-meta text-ink-2">JPG, PNG или WebP, до 10 МБ на исходный снимок.</span></label>
    <div className="md:col-span-2">{human.widget}<FormError message={error} /></div>
    <button className="h-control rounded-ui bg-accent px-4 text-btn font-bold text-white hover:bg-accent-hover disabled:opacity-50 md:col-span-2" disabled={busy} type="submit">{busy ? "Отправляем…" : "Отправить на оценку"}</button>
    <div className="md:col-span-2"><ContactLine /></div>
  </form>;
}
