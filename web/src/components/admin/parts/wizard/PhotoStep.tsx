"use client";
// Клиентский: камера телефона, сжатие фото в браузере и выбор донора — до отправки на сервер.

import { useState } from "react";
import { Camera, ImagePlus, Plus, Trash } from "lucide-react";
import { shrinkPhoto, type WizardPhoto } from "./draft";

export type WizardDonor = { id: string; make: string; model: string; generation: string; year: number | null; engine: string; mileage: number | null; parts: number };
export const donorLabel = (donor: WizardDonor) => [donor.make, donor.model, donor.generation, donor.year ? String(donor.year) : ""].filter(Boolean).join(" ");

/** Фото: «Снять» сразу открывает камеру, можно несколько кадров подряд; «Из галереи» — несколько файлов. */
export function PhotoPicker({ photos, onChange, compact = false }: { photos: WizardPhoto[]; onChange: (next: WizardPhoto[]) => void; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function add(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true); setError("");
    const next = [...photos];
    try {
      for (const file of [...files].slice(0, 10 - next.length)) next.push({ src: await shrinkPhoto(file), closeup: false });
      onChange(next);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось добавить фото."); onChange(next); }
    finally { setBusy(false); }
  }
  return <div className="admin-quick-photos" data-quick-photos>
    <div className="admin-image-actions">
      <label className="admin-button admin-big-button"><Camera size={20} />{busy ? "Обрабатываем…" : photos.length ? "Ещё фото" : "Снять"}<input accept="image/*" capture="environment" className="sr-only" data-photo-camera disabled={busy || photos.length >= 10} multiple onChange={async (event) => { await add(event.target.files); event.target.value = ""; }} type="file" /></label>
      <label className="admin-ghost-button admin-big-button"><ImagePlus size={20} />Из галереи<input accept="image/*" className="sr-only" data-photo-file disabled={busy || photos.length >= 10} multiple onChange={async (event) => { await add(event.target.files); event.target.value = ""; }} type="file" /></label>
    </div>
    {error && <p className="admin-error" role="alert">{error}</p>}
    {photos.length > 0 && <div className="admin-gallery-grid">{photos.map((photo, index) => <figure className="admin-gallery-item" data-photo-item key={`${index}-${photo.src.slice(-24)}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- снимок ещё не на сервере: data URL, оптимизатор картинок тут не нужен */}
      <img alt="" src={photo.src} />
      {index === 0 && <span className="admin-gallery-cover">Обложка</span>}
      <figcaption>
        <label><input checked={photo.closeup} onChange={(event) => onChange(photos.map((item, position) => (position === index ? { ...item, closeup: event.target.checked } : item)))} type="checkbox" />крупный план</label>
        <button aria-label="Удалить фото" className="admin-icon-button" onClick={() => onChange(photos.filter((_, position) => position !== index))} type="button"><Trash size={14} /></button>
      </figcaption>
    </figure>)}</div>}
    {!compact && <p className="admin-muted">{photos.length ? `Фото: ${photos.length} из 10. Первое — обложка.` : "Деталь целиком, при дневном свете. Номер или бирку — отдельным кадром."}</p>}
  </div>;
}

export function DonorPicker({ donors, donorId, onChange, onCreate, makes }: {
  donors: WizardDonor[]; donorId: string; onChange: (id: string) => void; onCreate: (input: { make: string; model: string; year: string; engine: string }) => Promise<void>; makes: { id: string; name: string }[];
}) {
  const [creating, setCreating] = useState<{ make: string; model: string; year: string; engine: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return <div className="admin-field admin-field-wide" data-donor-picker>
    <label className="admin-field">С какой машины (донор)
      <select data-donor-select onChange={(event) => onChange(event.target.value)} value={donorId}>
        <option value="">Без донора</option>
        {donors.map((donor) => <option key={donor.id} value={donor.id}>{donorLabel(donor)}{donor.parts ? ` · деталей ${donor.parts}` : ""}</option>)}
      </select>
    </label>
    {creating
      ? <div className="admin-card admin-sub-card">
          <div className="admin-form-grid">
            <label className="admin-field">Марка<input list="wizard-makes" onChange={(event) => setCreating({ ...creating, make: event.target.value })} value={creating.make} /></label>
            <label className="admin-field">Модель<input onChange={(event) => setCreating({ ...creating, model: event.target.value })} value={creating.model} /></label>
            <label className="admin-field">Год<input inputMode="numeric" onChange={(event) => setCreating({ ...creating, year: event.target.value })} value={creating.year} /></label>
            <label className="admin-field">Двигатель<input onChange={(event) => setCreating({ ...creating, engine: event.target.value })} value={creating.engine} /></label>
          </div>
          <datalist id="wizard-makes">{makes.map((make) => <option key={make.id} value={make.name} />)}</datalist>
          <div className="admin-image-actions">
            <button className="admin-button" disabled={busy || !creating.make.trim()} onClick={async () => { setBusy(true); try { await onCreate(creating); setCreating(null); } finally { setBusy(false); } }} type="button">Сохранить донора</button>
            <button className="admin-ghost-button" onClick={() => setCreating(null)} type="button">Отмена</button>
          </div>
        </div>
      : <button className="admin-link-button" onClick={() => setCreating({ make: "", model: "", year: "", engine: "" })} type="button"><Plus size={12} /> Новый донор</button>}
  </div>;
}
