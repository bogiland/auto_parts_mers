"use client";
// Клиентский: плитки типов и список брендов с поиском — выбор одним касанием.

import { useMemo, useState } from "react";
import { Check, Plus } from "lucide-react";
import type { PartType } from "@/lib/reference-db";
import { recentBrands } from "./draft";

/**
 * П15: плитки типов — крупные, под палец, в ФИКСИРОВАННОМ порядке справочника (sort_order, затем
 * название). Раньше порядок шёл по частоте и менялся после каждой сохранённой детали: палец попадал
 * в «Двигатель» вместо «Зеркала». Счётчик остался подписью, на порядок он не влияет.
 */
export function TypeTiles({ types, typeId, usage, onPick, onCreate, busy }: {
  types: PartType[]; typeId: string; usage: Record<string, number>; onPick: (id: string) => void; onCreate: (name: string) => Promise<void>; busy: boolean;
}) {
  const [search, setSearch] = useState("");
  const text = search.trim().toLowerCase();
  const visible = useMemo(() => types.filter((item) => !text || `${item.nameRu} ${item.nameRo}`.toLowerCase().includes(text)), [types, text]);
  return <div className="admin-step" data-type-step>
    <label className="admin-field">Найти тип<input data-type-search onChange={(event) => setSearch(event.target.value)} placeholder="Зеркало, фара, стартер" value={search} /></label>
    <div className="admin-type-tiles">
      {visible.map((item) => <button aria-pressed={typeId === item.id} className={`admin-type-tile ${typeId === item.id ? "is-active" : ""}`} data-type-tile={item.id} key={item.id} onClick={() => onPick(item.id)} type="button">
        <span>{item.nameRu}</span>
        {usage[item.id] ? <small>{usage[item.id]}</small> : null}
      </button>)}
    </div>
    {text.length >= 2 && !types.some((item) => item.nameRu.toLowerCase() === text) && <button className="admin-ghost-button" data-type-create disabled={busy} onClick={() => void onCreate(search.trim())} type="button"><Plus size={16} />Нет в списке → добавить тип «{search.trim()}»</button>}
  </div>;
}

/** Бренд детали: поиск, последние использованные сверху, «Нет в списке → добавить». */
export function BrandList({ brands, brandId, onPick, onCreate, busy }: {
  brands: { id: string; name: string }[]; brandId: string; onPick: (id: string) => void; onCreate: (name: string) => Promise<void>; busy: boolean;
}) {
  const [search, setSearch] = useState("");
  const [recent] = useState(recentBrands);
  const text = search.trim().toLowerCase();
  const sorted = useMemo(() => {
    const top = recent.map((id) => brands.find((brand) => brand.id === id)).filter((brand): brand is { id: string; name: string } => Boolean(brand));
    const rest = brands.filter((brand) => !recent.includes(brand.id)).sort((left, right) => left.name.localeCompare(right.name, "ru"));
    return [...top, ...rest].filter((brand) => !text || brand.name.toLowerCase().includes(text));
  }, [brands, recent, text]);
  return <div className="admin-step" data-brand-step>
    <p className="admin-note">Производитель самой детали: Bosch, Valeo, Mercedes-Benz. Не марка машины-донора.</p>
    <label className="admin-field">Найти бренд<input data-brand-search onChange={(event) => setSearch(event.target.value)} placeholder="Bosch" value={search} /></label>
    <div className="admin-brand-list">
      {sorted.map((brand, index) => <button aria-pressed={brandId === brand.id} className={`admin-brand-item ${brandId === brand.id ? "is-active" : ""}`} data-brand={brand.id} key={brand.id} onClick={() => onPick(brand.id)} type="button">
        <span>{brand.name}</span>
        {index < recent.length && !text && recent.includes(brand.id) ? <small className="admin-muted">недавний</small> : null}
        {brandId === brand.id && <Check size={18} />}
      </button>)}
      {!sorted.length && <p className="admin-muted">Такого бренда нет.</p>}
    </div>
    {text.length >= 2 && !brands.some((brand) => brand.name.toLowerCase() === text) && <button className="admin-ghost-button" data-brand-create disabled={busy} onClick={() => void onCreate(search.trim())} type="button"><Plus size={16} />Нет в списке → добавить «{search.trim()}»</button>}
  </div>;
}
