"use client";
// Список деталей: быстрые действия прямо в строке и фильтры на то, что чаще всего забывают заполнить.

import Image from "next/image";
import { MarketplacePanel } from "./MarketplacePanel";
import dynamic from "next/dynamic";
import Link from "@/components/ui/LocaleLink";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, History, Minus, Pencil, Trash, Undo2, X, Printer } from "lucide-react";
import { money, staffCall, when } from "@/components/admin/staff-client";
import type { PartListRow } from "@/lib/parts-db";
// П11: мастер добавления и загрузчик фото тяжёлые — грузятся, когда их открыли, а не со списком.
const ImagePicker = dynamic(() => import("@/components/admin/ImagePicker").then((module) => module.ImagePicker), { ssr: false });
const AddPartWizard = dynamic(() => import("./AddPartWizard").then((module) => module.AddPartWizard), { ssr: false });
import type { PartType, VehicleMake } from "@/lib/reference-db";
import type { AttrTemplate, Attrs } from "@/lib/attributes";
import { MoneyInput, moneyLine, moneyRub, rubMoney, type MoneyValue, type RatesView } from "@/components/admin/MoneyInput";
/** Курс для цен деталей и шаг округления вверх (настройки). */
type PriceRulesView = RatesView & { roundTo: number };
import { StockCodeField } from "./wizard/StockCodeField";
import { AttributeFields, crossToText, draftFrom, fieldsFor, type AttrDraft, type CategoryRef } from "./AttributeFields";

type Photo = { src: string; closeup: boolean; preview?: string };
type Part = {
  id: string; sku: string; stockCode: string; nameRu: string; nameRo: string; priceMdl: number | null; priceMode: string; stock: number;
  condition: string; location: string; donorId: string | null; donorTitle: string; categoryId: string | null;
  includes: string; applicability: string; photos: Photo[]; returnRestricted: boolean; hidden: boolean;
  soldAt: string | null; createdAt: string;
  oem: string; brandId: string | null; partTypeId: string | null; attrs: Attrs; crossNumbers: { number: string; source: string }[]; conditionNote: string;
};
type PartMoney = { price: { amount: number; currency: string; rate: number | null } | null; history: { priceRub: number | null; amount: number | null; currency: string; rate: number | null; actor: string; at: string }[]; cost?: number | null };
type Fitment = { id: number; make: string; model: string; generation: string; yearFrom: number | null; yearTo: number | null; engine: string; verified: boolean; verifiedBy: string; note: string };
type Move = { id: number; delta: number; reason: string; orderId: number | null; actor: string; at: string; canUndo: boolean };
type Category = { id: string; nameRu: string; depth: number };
type Donor = { id: string; make: string; model: string; generation: string; year: number | null; engine: string; mileage: number | null; parts: number };

const conditions = [
  { id: "new", label: "Новая" },
  { id: "good", label: "Б/у, хорошее" },
  { id: "defect", label: "С дефектом" },
  { id: "parts", label: "На запчасти" },
];
const conditionLabel = (id: string) => conditions.find((item) => item.id === id)?.label ?? "не указано";
const reasons: Record<string, string> = {
  order_confirm: "Списано по заказу", order_cancel: "Возвращено при отмене", order_return: "Возвращено по возврату",
  offline_sale: "Продано офлайн", offline_undo: "Отмена офлайн-продажи", manual: "Правка вручную",
};
const filters = [
  { id: "all", label: "Все" },
  { id: "no_photo", label: "Нет фото" },
  { id: "no_price", label: "Нет цены" },
  { id: "no_ro", label: "Нет RO" },
  { id: "no_stock", label: "Остаток 0" },
  { id: "stale", label: "Давно не продавалась" },
  // П15: сохранены коротким путём — без OEM или характеристик. Дозаполнить с компьютера.
  { id: "to_fill", label: "Дозаполнить" },
  // П17: сигналы дашборда ведут сюда же.
  { id: "illiquid", label: "Неликвид" },
  { id: "consumables_out", label: "Расходники закончились" },
] as const;

type PartsPage = { rows: PartListRow[]; total: number; page: number; pages: number; pageSize: number };

/** Плашка «Отменить» переживает переход по страницам списка и обновление вкладки: до конца своих 5 минут. */
type Undo = { moveId: number; partId: string; name: string; amount: number; until: string };
const undoKey = "naa:admin:offline-undo";
// Часы — вне компонента: вызываются из обработчиков и таймера, а не при отрисовке.
const nowMs = () => Date.now();
function readUndos(): Undo[] {
  try { if (typeof window === "undefined") return []; const list = JSON.parse(window.sessionStorage.getItem(undoKey) ?? "[]") as Undo[]; return Array.isArray(list) ? list.filter((item) => Date.parse(item.until) > Date.now()) : []; }
  catch { return []; }
}
function writeUndos(list: Undo[]) {
  try { window.sessionStorage.setItem(undoKey, JSON.stringify(list)); } catch { /* без хранилища плашка живёт до ухода со страницы */ }
}

/**
 * П11: список деталей приходит страницами по 40 строк: поиск и фильтр выполняет сервер (SQL до LIMIT),
 * поэтому находится любая деталь склада. Фильтр, поиск и страница — в адресе: ссылкой можно поделиться,
 * «Назад» возвращает к тому же списку. В строке — только нужное и миниатюра 48 px; полная деталь
 * загружается, когда её открыли.
 */
export function PartsBoard({ page, counts, filter, query: initialQuery, types, categories, donors, makes, locations, typeUsage, openWizard = false, templates = [], brands = [], categoryRefs = [], rates, priceRules, owner = false }: {
  page: PartsPage; counts: Record<string, number>; filter: string; query: string; types: PartType[]; categories: Category[]; donors: Donor[]; makes: VehicleMake[];
  locations: string[]; typeUsage: Record<string, number>; openWizard?: boolean; rates: RatesView; priceRules: PriceRulesView; owner?: boolean;
  templates?: AttrTemplate[]; brands?: { id: string; name: string }[]; categoryRefs?: CategoryRef[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(initialQuery);
  const typing = useRef<ReturnType<typeof setTimeout> | null>(null);
  function go(next: { filter?: string; q?: string; page?: number }) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(next)) {
      if (value === undefined || value === "" || (key === "filter" && value === "all") || (key === "page" && value === 1)) params.delete(key); else params.set(key, String(value));
    }
    if (next.filter !== undefined || next.q !== undefined) params.delete("page");
    router.replace(params.size ? `${pathname}?${params}` : pathname, { scroll: false });
  }
  function search(value: string) {
    setQuery(value);
    if (typing.current) clearTimeout(typing.current);
    typing.current = setTimeout(() => go({ q: value.trim() }), 300);
  }
  async function open(id: string, withMoves: boolean) {
    setError("");
    try {
      const [detail, history] = await Promise.all([staffCall<{ part: Part | null; money: PartMoney }>("parts", { action: "part-detail", id }), withMoves ? staffCall<{ moves: Move[] }>("parts", { action: "stock-moves", id }) : Promise.resolve(null)]);
      if (!detail.part) { setError("Деталь не найдена."); return; }
      setMoves(history?.moves ?? null);
      setEditMoney(detail.money);
      setEdit(detail.part);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось открыть деталь"); }
  }
  const [wizard, setWizard] = useState(openWizard);
  /*
   * П15: «+ Деталь» в нижнем меню ведёт на ?add=1. Если страница «Детали» уже открыта, React не
   * пересоздаёт список, и начальное состояние мастер не открывало. Теперь на этой же странице кнопка
   * шлёт событие naa:quick-add (AdminShell), а при закрытии мастера add=1 убирается из адреса.
   */
  useEffect(() => {
    const open = (event: Event) => { if ((event as CustomEvent).detail === "inventory") setWizard(true); };
    window.addEventListener("naa:quick-add", open);
    return () => window.removeEventListener("naa:quick-add", open);
  }, []);
  function closeWizard() {
    setWizard(false);
    if (searchParams.get("add") || searchParams.get("new")) {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("add"); params.delete("new");
      router.replace(params.size ? `${pathname}?${params}` : pathname, { scroll: false });
    }
  }
  const [editMoney, setEditMoney] = useState<PartMoney | null>(null);
  const [edit, setEdit] = useState<Part | null>(null);
  const [moves, setMoves] = useState<Move[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const visible = page.rows;
  const text = initialQuery.trim();

  /*
   * П12: «−1» открывает поле цены с подставленной ценой сайта. Продажа пишет склад и деньги одной
   * транзакцией на сервере. Список после продажи НЕ перезапрашивается: остаток меняется прямо
   * в строке, и строка не уезжает из-под курсора (в фильтрах «Остаток 0» и «Давно не продавалась»
   * перезапрос выкинул бы или добавил её). Плашка «Отменить» живёт ровно до undoUntil с сервера — 5 минут.
   */
  const [selling, setSelling] = useState<{ id: string; money: MoneyValue } | null>(null);
  const [stockNow, setStockNow] = useState<Record<string, number>>({});
  const [seenRows, setSeenRows] = useState(page.rows);
  if (seenRows !== page.rows) { setSeenRows(page.rows); setStockNow({}); }
  const [undos, setUndos] = useState<Undo[]>([]);
  // Хранилище вкладки читается после первой отрисовки: сервер его не видит, иначе разметка разойдётся.
  const [restored, setRestored] = useState(false);
  useEffect(() => { const frame = requestAnimationFrame(() => { setUndos((current) => [...current, ...readUndos().filter((saved) => !current.some((item) => item.moveId === saved.moveId))]); setRestored(true); }); return () => cancelAnimationFrame(frame); }, []);
  const [clock, setClock] = useState(nowMs);
  useEffect(() => {
    if (!undos.length) return;
    const timer = setInterval(() => setClock(nowMs()), 1000);
    return () => clearInterval(timer);
  }, [undos.length]);
  const liveUndos = undos.filter((item) => Date.parse(item.until) > clock);
  const undoSnapshot = JSON.stringify(liveUndos);
  // Пишем только после того, как сохранённое прочитано: иначе первая отрисовка затёрла бы его пустым списком.
  useEffect(() => { if (restored) writeUndos(JSON.parse(undoSnapshot) as Undo[]); }, [undoSnapshot, restored]);

  async function sell(part: PartListRow, value: MoneyValue) {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await staffCall<{ moveId: number; undoUntil: string; amount: number; stock: number }>("parts", { action: "sell-offline", id: part.id, money: value });
      setStockNow((current) => ({ ...current, [part.id]: result.stock }));
      setUndos((current) => [{ moveId: result.moveId, partId: part.id, name: part.nameRu, amount: result.amount, until: result.undoUntil }, ...current].slice(0, 5));
      setClock(nowMs());
      setSelling(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось списать"); }
    finally { setBusy(false); }
  }
  async function undo(item: Undo) {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await staffCall<{ stock: number }>("parts", { action: "undo-move", id: item.moveId });
      setStockNow((current) => ({ ...current, [item.partId]: result.stock }));
      setUndos((current) => current.filter((row) => row.moveId !== item.moveId));
      setNotice(`Продажа «${item.name}» отменена: остаток и выручка вернулись обратными записями.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось отменить"); }
    finally { setBusy(false); }
  }

  async function run(body: Record<string, unknown>, success: string) {
    setBusy(true); setError(""); setNotice("");
    try { await staffCall("parts", body); setNotice(success); router.refresh(); return true; }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось сохранить"); return false; }
    finally { setBusy(false); }
  }

  const count = (id: string) => counts[id] ?? 0;

  return <>
    <div className="admin-row">
      <div className="admin-tabs">{filters.map((item) => <button className={filter === item.id ? "is-active" : ""} key={item.id} onClick={() => go({ filter: item.id })} type="button">{item.label} <small>{count(item.id)}</small></button>)}</div>
      <button className="admin-button" data-open-wizard onClick={() => setWizard(true)} type="button">+ Деталь</button>
    </div>
    <div className="admin-table-tools"><input aria-label="Поиск по деталям" onChange={(event) => search(event.target.value)} placeholder="Артикул, название, машина или место" value={query} /><small className="admin-muted" data-parts-total>Найдено: {page.total}</small></div>
    {notice && <p className="admin-success" role="status">{notice}</p>}
    {error && !edit && <p className="admin-error" role="alert">{error}</p>}
    {/* Плашки «Отменить» — поверх страницы внизу экрана: список под курсором не сдвигается. */}
    {/* Плашки компактные: видны две последние продажи в одну строку, остальные — счётчиком. Раньше пять
        плашек по три строки закрывали полэкрана вместе с кнопками «−1». Отменить старую можно и в «Истории остатка». */}
    {liveUndos.length > 0 && <div className="admin-undo-stack">{liveUndos.slice(0, 2).map((item) => {
      const left = Math.max(0, Math.ceil((Date.parse(item.until) - clock) / 1000));
      return <div className="admin-success admin-undo-bar" data-undo-bar={item.moveId} key={item.moveId} role="status">
        <span title={`Продано офлайн: «${item.name}» за ${money(item.amount)}`}>−1 «{item.name}» · {money(item.amount)} · {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>
        <button className="admin-ghost-button" data-undo={item.moveId} disabled={busy} onClick={() => void undo(item)} type="button"><Undo2 size={14} />Отменить</button>
      </div>;
    })}{liveUndos.length > 2 && <div className="admin-success admin-undo-bar" data-undo-more><span>Ещё {liveUndos.length - 2} продаж можно отменить в «Истории остатка» детали.</span></div>}</div>}

    <div className="admin-list">
      {visible.map((part) => <div className="admin-card admin-part-row" key={part.id}>
        <span className="admin-part-photo">
          {/* Миниатюра 48 px через оптимизатор картинок: даже у старых фото без копии 96 px в квадрат не грузится оригинал. */}
          {part.photo ? <Image alt="" height={48} loading="lazy" sizes="48px" src={part.photo} width={48} /> : <span className="admin-part-nophoto">нет фото</span>}
        </span>
        <span className="admin-part-main">
          <Link href={`/products/${part.id}`} target="_blank"><strong>{part.nameRu}</strong></Link>
          <small><span data-part-code={part.id}>{part.stockCode || "код не выдан"}</span>{part.donorTitle ? ` · ${part.donorTitle}` : ""} · {conditionLabel(part.condition)}{part.location ? ` · ${part.location}` : ""}</small>
        </span>
        <span className="admin-part-price">{part.priceMode === "fixed" && part.priceMdl !== null ? money(part.priceMdl) : "по запросу"}</span>
        <span className="admin-part-stock" data-part-stock={part.id}>{stockNow[part.id] ?? part.stock} шт.</span>
        <span className="admin-part-status">
          {part.hidden ? <span className="admin-chip" data-status="closed">скрыта</span> : part.stock === 0 ? <span className="admin-chip" data-status="received">нет в наличии</span> : <span className="admin-chip" data-status="issued">на сайте</span>}
        </span>
        <span className="admin-part-actions">
          <button aria-label="Продано офлайн, минус один" className="admin-icon-button" data-sell={part.id} disabled={busy || (stockNow[part.id] ?? part.stock) < 1} onClick={() => setSelling({ id: part.id, money: rubMoney(part.priceMdl) })} title="−1 продано офлайн" type="button"><Minus size={16} /></button>
          <button aria-label="История остатка" className="admin-icon-button" disabled={busy} onClick={() => void open(part.id, true)} type="button"><History size={16} /></button>
          <button aria-label={part.hidden ? "Показать на сайте" : "Скрыть с сайта"} className="admin-icon-button" disabled={busy} onClick={async () => void (await run({ action: "part-hidden", id: part.id, hidden: !part.hidden }, part.hidden ? "Деталь снова на сайте" : "Деталь скрыта"))} type="button">{part.hidden ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          <a aria-label="Печать бирки" className="admin-icon-button" data-label-link={part.id} href={`/admin/labels?ids=${encodeURIComponent(part.id)}`} rel="noreferrer" target="_blank" title="Печать бирки"><Printer size={16} /></a>
          <button aria-label="Изменить" className="admin-icon-button" onClick={() => void open(part.id, false)} type="button"><Pencil size={16} /></button>
        </span>
        {selling?.id === part.id && <form className="admin-sell-form" data-sell-form={part.id} ref={(form) => { if (form && form.dataset.shown !== "1") { form.dataset.shown = "1"; form.scrollIntoView({ block: "center" }); } }} onSubmit={(event) => { event.preventDefault(); void sell(part, selling.money); }}>
          <MoneyInput autoFocus label="Продано за" name="price" onChange={(next) => setSelling({ id: part.id, money: next })} rates={rates} value={selling.money} />
          <button className="admin-button" data-sell-confirm disabled={busy || moneyRub(selling.money) === null} type="submit">Продать −1</button>
          <button className="admin-ghost-button" onClick={() => setSelling(null)} type="button">Отмена</button>
          <small className="admin-muted">{part.priceMdl === null ? "У детали нет цены на сайте — впишите, за сколько продали." : "Подставлена цена сайта. Продали дешевле — исправьте."}</small>
        </form>}
      </div>)}
      {!visible.length && <div className="admin-card admin-muted">{text || filter !== "all" ? "Ничего не найдено" : "Деталей пока нет. Нажмите «+ Деталь по шагам»."}</div>}
    </div>
    {page.pages > 1 && <nav aria-label="Страницы списка деталей" className="admin-row" data-parts-pages>
      <button className="admin-button" disabled={page.page <= 1} onClick={() => go({ page: page.page - 1 })} type="button">← Назад</button>
      <span className="admin-muted">Страница {page.page} из {page.pages} · по {page.pageSize}</span>
      <button className="admin-button" disabled={page.page >= page.pages} onClick={() => go({ page: page.page + 1 })} type="button">Дальше →</button>
    </nav>}

    {wizard && <AddPartWizard brands={brands} categoryRefs={categoryRefs} templates={templates} categories={categories} donors={donors} locations={locations} makes={makes} onClose={closeWizard} priceRules={priceRules} typeUsage={typeUsage} types={types} />}
    {edit && <PartEditor brands={brands} categoryRefs={categoryRefs} templates={templates} categories={categories} error={error} key={edit.id} moneyInfo={editMoney} moves={moves} onClose={() => { setEdit(null); setMoves(null); }} owner={owner} part={edit} priceRules={priceRules} run={run} />}
  </>;
}

function PartEditor({ part, categories, moves, error, run, onClose, templates, brands, categoryRefs, priceRules, owner, moneyInfo }: {
  part: Part; categories: Category[]; moves: Move[] | null; error: string; priceRules: PriceRulesView; owner: boolean; moneyInfo: PartMoney | null;
  run: (body: Record<string, unknown>, success: string) => Promise<boolean>; onClose: () => void;
  templates: AttrTemplate[]; brands: { id: string; name: string }[]; categoryRefs: CategoryRef[];
}) {
  // Поля П6. Старая деталь открывается с пустыми характеристиками и сохраняется без потерь:
  // на сервер уходят только поля шаблона, остальное у детали не трогается.
  const fields = fieldsFor(templates, categoryRefs, part.categoryId, part.partTypeId);
  const [oem, setOem] = useState(part.oem ?? "");
  const [brandId, setBrandId] = useState(part.brandId ?? "");
  const [attrs, setAttrs] = useState<AttrDraft>(draftFrom(part.attrs ?? {}));
  const [crossText, setCrossText] = useState(crossToText(part.crossNumbers ?? []));
  const [conditionNote, setConditionNote] = useState(part.conditionNote ?? "");
  const [fitments, setFitments] = useState<Fitment[] | null>(null);
  const [fitment, setFitment] = useState({ make: "", model: "", generation: "", yearFrom: "", yearTo: "", engine: "", verified: false });
  async function loadFitments() {
    try { setFitments((await staffCall<{ fitments: Fitment[] }>("parts", { action: "fitments", id: part.id })).fitments); } catch { setFitments([]); }
  }
  useEffect(() => {
    let alive = true;
    staffCall<{ fitments: Fitment[] }>("parts", { action: "fitments", id: part.id })
      .then((result) => { if (alive) setFitments(result.fitments); }, () => { if (alive) setFitments([]); });
    return () => { alive = false; };
  }, [part.id]);
  const [nameRu, setNameRu] = useState(part.nameRu);
  const [nameRo, setNameRo] = useState(part.nameRo);
  const [condition, setCondition] = useState(part.condition);
  // П15: цена — тем же полем суммы с валютой. Если цену вводили в долларах, форма открывается с ними.
  const [price, setPrice] = useState<MoneyValue>(moneyInfo?.price && moneyInfo.price.currency !== "RUB" ? { amount: String(moneyInfo.price.amount), currency: moneyInfo.price.currency, rate: String(moneyInfo.price.rate ?? "") } : rubMoney(part.priceMdl));
  const [cost, setCost] = useState(moneyInfo?.cost === null || moneyInfo?.cost === undefined ? "" : String(moneyInfo.cost));
  const [onRequest, setOnRequest] = useState(part.priceMode !== "fixed");
  const [stock, setStock] = useState(String(part.stock));
  const [location, setLocation] = useState(part.location);
  const [stockCode, setStockCode] = useState(part.stockCode);
  const [includes, setIncludes] = useState(part.includes);
  const [applicability, setApplicability] = useState(part.applicability);
  const [photos, setPhotos] = useState<Photo[]>(part.photos);
  const [dragged, setDragged] = useState<number | null>(null);

  async function savePhotos(next: Photo[]) {
    setPhotos(next);
    await run({ action: "part-photos", id: part.id, photos: next.map((photo) => ({ src: photo.src, closeup: photo.closeup, preview: photo.preview ?? "" })) }, "Фото сохранены");
  }

  return <div className="admin-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section aria-label={part.nameRu} className="admin-detail" role="dialog">
      <header><h2>{part.nameRu}</h2><button aria-label="Закрыть" onClick={onClose} type="button"><X size={22} /></button></header>
      <MarketplacePanel id={part.id} />
      <p className="admin-muted">Код на складе <strong data-edit-code>{part.stockCode || "не выдан"}</strong> · <a href={`/admin/labels?ids=${encodeURIComponent(part.id)}`} rel="noreferrer" target="_blank">печать бирки</a> · адрес страницы не меняется после переименования{part.donorTitle ? ` · снято с ${part.donorTitle}` : ""}</p>
      {part.returnRestricted && <p className="admin-warning">Возврату не подлежит — это видно и в карточке заказа.</p>}

      <div className="admin-form-grid">
        <label className="admin-field admin-field-wide">Название, русский<input onChange={(event) => setNameRu(event.target.value)} value={nameRu} /></label>
        <label className="admin-field admin-field-wide">Название, румынский<input onChange={(event) => setNameRo(event.target.value)} value={nameRo} /></label>
        <label className="admin-field">Состояние<select onChange={(event) => setCondition(event.target.value)} value={condition}><option value="">Не указано</option>{conditions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
        <MoneyInput disabled={onRequest} label="Цена" name="edit-price" onChange={setPrice} price={priceRules} rates={priceRules} required={!onRequest} value={price} />
        <label className="admin-field admin-field-check"><input checked={onRequest} onChange={(event) => setOnRequest(event.target.checked)} type="checkbox" />Цена по запросу</label>
        {owner && <label className="admin-field">Себестоимость, руб. ПМР<input data-edit-cost inputMode="numeric" onChange={(event) => setCost(event.target.value)} placeholder="не указана" value={cost} /><span className="admin-note">видит только владелец</span></label>}
        <label className="admin-field">Остаток<input min="0" onChange={(event) => setStock(event.target.value)} type="number" value={stock} /></label>
        <StockCodeField onChange={setStockCode} partId={part.id} placeholder={part.stockCode} value={stockCode} />
        <label className="admin-field">Место на складе<input onChange={(event) => setLocation(event.target.value)} value={location} /></label>
        <label className="admin-field admin-field-wide">Применимость<input onChange={(event) => setApplicability(event.target.value)} value={applicability} /></label>
        <label className="admin-field admin-field-wide">Что входит в сборку<textarea onChange={(event) => setIncludes(event.target.value)} rows={2} value={includes} /></label>
        <label className="admin-field">Бренд детали<select onChange={(event) => setBrandId(event.target.value)} value={brandId}><option value="">не указан</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select></label>
        <label className="admin-field">Номер OEM<input onChange={(event) => setOem(event.target.value)} placeholder="Сфотографируйте табличку с номером" value={oem} /></label>
        <label className="admin-field admin-field-wide">Состояние словами<input onChange={(event) => setConditionNote(event.target.value)} placeholder="скол на нижнем ухе, стекло целое" value={conditionNote} /></label>
        <label className="admin-field admin-field-wide">Кросс-номера<input onChange={(event) => setCrossText(event.target.value)} placeholder="Brembo: P 50 011; Bosch: 0986494071" value={crossText} /></label>
        <p className="admin-note admin-field-wide">Категория каталога: {categories.find((item) => item.id === part.categoryId)?.nameRu ?? "без категории"}. Её меняют в карточке склада на вкладке «Детали» через справочник.</p>
      </div>
      {fields.length > 0 && <div className="admin-card admin-sub-card"><h3>Характеристики</h3><p className="admin-muted">Все поля необязательные.</p><AttributeFields onChange={setAttrs} templates={fields} value={attrs} /></div>}
      {error && <p className="admin-error" role="alert">{error}</p>}
      <div className="admin-image-actions">
        <button className="admin-button" data-edit-save onClick={async () => void (await run({ action: "update-part", id: part.id, nameRu, nameRo, condition, money: onRequest ? undefined : price, priceOnRequest: onRequest, stock, location, stockCode, includes, applicability, oem, brandId: brandId || null, conditionNote, crossNumbers: crossText, attrs: Object.fromEntries(fields.map((field) => [field.key, attrs[field.key] ?? ""])), ...(owner ? { cost } : {}) }, "Деталь сохранена"))} type="button">Сохранить</button>
      </div>
      {moneyInfo && moneyInfo.history.length > 0 && <details className="admin-card admin-sub-card" data-price-history>
        <summary>История цены · {moneyInfo.history.length}</summary>
        <div className="admin-list">{moneyInfo.history.map((row, index) => <div className="admin-row" data-price-row key={`${row.at}-${index}`}>
          <span>{row.priceRub === null ? "цена по запросу" : row.currency !== "RUB" && row.amount !== null ? moneyLine({ amount: row.amount, currency: row.currency, rate: row.rate }, row.priceRub) : `${row.priceRub.toLocaleString("ru-RU")} руб. ПМР`}</span>
          <span className="admin-muted">{row.actor} · {when(row.at)}</span>
        </div>)}</div>
      </details>}

      <div className="admin-card admin-sub-card">
        <h3>Подходит к другим машинам</h3>
        <p className="admin-muted">Донор — это машина, с которой деталь снята, а не обещание, что она подойдёт на другие. Сюда — только кузова, которые вы сверили; отметьте «проверено».</p>
        <div className="admin-list">
          {(fitments ?? []).map((item) => <div className="admin-row" key={item.id}>
            <span>{[item.make, item.model, item.generation, item.yearFrom || item.yearTo ? `${item.yearFrom ?? ""}–${item.yearTo ?? ""}` : "", item.engine].filter(Boolean).join(" ")}{item.verified ? ` · проверено (${item.verifiedBy || "оператор"})` : " · не проверено"}{item.note ? ` · ${item.note}` : ""}</span>
            <button className="admin-icon-button" aria-label="Удалить" onClick={async () => { if (await run({ action: "remove-fitment", id: item.id }, "Удалено")) void loadFitments(); }} type="button"><Trash size={14} /></button>
          </div>)}
          {fitments && !fitments.length && <p className="admin-muted">Пока только донор.</p>}
        </div>
        <div className="admin-form-grid">
          {([["make", "Марка"], ["model", "Модель"], ["generation", "Кузов"], ["yearFrom", "Год с"], ["yearTo", "Год по"], ["engine", "Двигатель"]] as const).map(([key, label]) => <label className="admin-field" key={key}>{label}<input onChange={(event) => setFitment({ ...fitment, [key]: event.target.value })} value={fitment[key]} /></label>)}
          <label className="admin-field admin-field-check"><input checked={fitment.verified} onChange={(event) => setFitment({ ...fitment, verified: event.target.checked })} type="checkbox" />Проверено</label>
        </div>
        <button className="admin-ghost-button" onClick={async () => { if (await run({ action: "add-fitment", id: part.id, ...fitment }, "Применимость добавлена")) { setFitment({ make: "", model: "", generation: "", yearFrom: "", yearTo: "", engine: "", verified: false }); void loadFitments(); } }} type="button">Добавить машину</button>
      </div>

      <div className="admin-card admin-sub-card">
        <h3>Фото</h3>
        <p className="admin-muted">Перетащите, чтобы изменить порядок. Первое фото — обложка.</p>
        {photos.length > 0 && <div className="admin-gallery-grid">{photos.map((photo, index) => <figure
          className="admin-gallery-item"
          draggable
          key={photo.src}
          onDragEnd={() => setDragged(null)}
          onDragOver={(event) => event.preventDefault()}
          onDragStart={() => setDragged(index)}
          onDrop={async () => {
            if (dragged === null || dragged === index) return;
            const next = [...photos];
            const [moved] = next.splice(dragged, 1);
            next.splice(index, 0, moved);
            void (await savePhotos(next));
            setDragged(null);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt="" decoding="async" height={160} loading="lazy" src={photo.preview || photo.src} width={160} />
          {index === 0 && <span className="admin-gallery-cover">Обложка</span>}
          <figcaption>
            <label><input checked={photo.closeup} onChange={async (event) => void (await savePhotos(photos.map((item, position) => (position === index ? { ...item, closeup: event.target.checked } : item))))} type="checkbox" />крупный план</label>
            <button aria-label="Удалить фото" className="admin-icon-button" onClick={async () => { if (window.confirm("Удалить это фото?")) void (await savePhotos(photos.filter((_, position) => position !== index))); }} type="button"><Trash size={14} /></button>
          </figcaption>
        </figure>)}</div>}
        {photos.length < 10 && <ImagePicker label="Добавить фото" onChange={async (next) => { const src = next.part; if (src) void (await savePhotos([...photos, { src, closeup: false, preview: next.preview ?? "" }])); }} presets={["part"]} previewPreset="part-preview" value={{}} />}
      </div>

      {moves && <div className="admin-card admin-sub-card">
        <h3>История остатка</h3>
        <div className="admin-list">
          {moves.map((move) => <div className="admin-row" key={move.id}>
            <div className="admin-tree-name"><strong>{move.delta > 0 ? `+${move.delta}` : move.delta}</strong><small className="admin-muted">{reasons[move.reason] ?? move.reason}{move.orderId !== null ? ` · заказ № ${move.orderId + 1000}` : ""}</small></div>
            <span className="admin-muted">{move.actor} · {when(move.at)}</span>
            {move.canUndo && <button className="admin-ghost-button" onClick={async () => void (await run({ action: "undo-move", id: move.id }, "Списание отменено"))} type="button"><Undo2 size={14} />Отменить</button>}
          </div>)}
          {!moves.length && <p className="admin-muted">Остаток ещё не менялся.</p>}
        </div>
      </div>}
    </section>
  </div>;
}
