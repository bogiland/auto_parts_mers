"use client";
// Клиентский компонент: кнопка «Узнать цену» / «Узнать наличие» открывает окно заявки.
//
// Окно (форма, телефон, проверка «не робот») раньше лежало закрытым в каждой карточке списка:
// лишняя разметка в HTML и код в первой загрузке. П31: код окна подгружается при первом нажатии,
// вид и поведение кнопки и окна прежние.
import dynamic from "next/dynamic";
import { useState } from "react";

import type { Product } from "@/domain/catalog";

const PriceRequestDialog = dynamic(() => import("./PriceRequestDialog").then((module) => module.PriceRequestDialog), { ssr: false });

/**
 * «Узнать цену» / «Узнать наличие».
 *
 * Раньше кнопка уводила на главную к пустой общей форме, и оператор получал
 * «позвоните мне» без единого слова о детали. Теперь окно открывается на месте,
 * деталь уже подставлена (название, OEM, донор), машина — из выбранной покупателем.
 * На сервер уходит только номер детали в каталоге, остальное сервер берёт из базы.
 */
export function PriceRequest({ product, className = "", label = "Узнать цену" }: { product: Product; className?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  return <>
    <button className={`flex h-11 items-center justify-center rounded-ui border border-accent px-3 text-btn font-bold text-accent hover:bg-accent hover:text-white ${className}`} data-price-request={product.id} onClick={() => { setUsed(true); setOpen(true); }} type="button">{label}</button>
    {used && <PriceRequestDialog label={label} onClose={() => setOpen(false)} open={open} product={product} />}
  </>;
}
