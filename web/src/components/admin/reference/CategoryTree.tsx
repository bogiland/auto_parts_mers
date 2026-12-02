"use client";
// Дерево с перетаскиванием, стрелками порядка и карточкой правки — всё это состояние живёт в браузере.

import { useRouter } from "next/navigation";
import { useState, type DragEvent } from "react";
import { ChevronDown, ChevronRight, ChevronUp, CornerDownRight, CornerLeftUp, GripVertical, Pencil, Plus, Trash, X } from "lucide-react";
import { genders, partName, type Gender } from "@/lib/part-naming";
import { SingleImageField } from "@/components/admin/ImagePicker";
import type { CategoryNode } from "@/lib/reference-db";
import { referenceAction, slugPreview } from "./reference-client";

type Draft = { seoText?: string; id: string | null; parentId: string | null; slug: string; nameRu: string; nameRo: string; image: string; intro: string; seoTitle: string; seoDescription: string; visible: boolean };
const empty = (parentId: string | null): Draft => ({ id: null, parentId, slug: "", nameRu: "", nameRo: "", image: "", intro: "", seoTitle: "", seoDescription: "", visible: true });
const toDraft = (node: CategoryNode): Draft => ({ seoText: node.seoText, id: node.id, parentId: node.parentId, slug: node.slug, nameRu: node.nameRu, nameRo: node.nameRo, image: node.image, intro: node.intro, seoTitle: node.seoTitle, seoDescription: node.seoDescription, visible: node.visible });

export function CategoryTree({ tree, flat }: { tree: CategoryNode[]; flat: CategoryNode[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [slugUnlocked, setSlugUnlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [drag, setDrag] = useState<string | null>(null);
  const [removing, setRemoving] = useState<CategoryNode | null>(null);
  const [moveTo, setMoveTo] = useState("");
  // П15: тип детали создаётся прямо из категории — сразу с RO-названием и флагом «без возврата».
  const [typeDraft, setTypeDraft] = useState<{ categoryId: string; categoryName: string; nameRu: string; nameRo: string; returnRestricted: boolean; hasSide: boolean; hasPosition: boolean; gender: Gender | "" } | null>(null);

  async function run(body: Record<string, unknown>, success: string) {
    setBusy(true); setError(""); setNotice("");
    try { await referenceAction(body); setNotice(success); router.refresh(); return true; }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось сохранить"); return false; }
    finally { setBusy(false); }
  }

  async function save() {
    if (!draft) return;
    const saved = await run({ action: "save-category", ...draft, slug: draft.slug || slugPreview(draft.nameRu) }, draft.id ? "Категория сохранена" : "Категория создана");
    if (saved) { setDraft(null); setSlugUnlocked(false); }
  }

  const siblingsOf = (parentId: string | null) => (parentId ? flat.find((node) => node.id === parentId)?.children ?? [] : tree);

  async function shift(node: CategoryNode, direction: -1 | 1) {
    const siblings = siblingsOf(node.parentId);
    const position = siblings.findIndex((item) => item.id === node.id);
    const next = position + direction;
    if (next < 0 || next >= siblings.length) return;
    await run({ action: "move-category", seoText: node.seoText, id: node.id, parentId: node.parentId, index: next }, "Порядок изменён");
  }

  async function indent(node: CategoryNode) {
    const siblings = siblingsOf(node.parentId);
    const previous = siblings[siblings.findIndex((item) => item.id === node.id) - 1];
    if (!previous) { setError("Вложить можно только под категорию, которая стоит выше в том же уровне."); return; }
    await run({ action: "move-category", seoText: node.seoText, id: node.id, parentId: previous.id, index: previous.children.length }, `«${node.nameRu}» вложена в «${previous.nameRu}»`);
  }

  async function outdent(node: CategoryNode) {
    if (!node.parentId) return;
    const parent = flat.find((item) => item.id === node.parentId);
    const grandParent = parent?.parentId ?? null;
    const index = siblingsOf(grandParent).findIndex((item) => item.id === node.parentId) + 1;
    await run({ action: "move-category", seoText: node.seoText, id: node.id, parentId: grandParent, index: Math.max(0, index) }, "Категория поднята на уровень выше");
  }

  async function drop(event: DragEvent, node: CategoryNode, mode: "before" | "into") {
    event.preventDefault();
    event.stopPropagation();
    if (!drag || drag === node.id) { setDrag(null); return; }
    const parentId = mode === "into" ? node.id : node.parentId;
    const index = mode === "into" ? node.children.length : siblingsOf(node.parentId).findIndex((item) => item.id === node.id);
    setDrag(null);
    await run({ action: "move-category", id: drag, parentId, index: Math.max(0, index) }, mode === "into" ? `Вложено в «${node.nameRu}»` : "Порядок изменён");
  }

  function rows(nodes: CategoryNode[]): React.ReactNode {
    return nodes.map((node) => <div className="admin-tree-branch" key={node.id}>
      <div className="admin-tree-drop" onDragOver={(event) => event.preventDefault()} onDrop={async (event) => void (await drop(event, node, "before"))} />
      <div className={`admin-tree-row ${drag === node.id ? "is-dragging" : ""}`} data-depth={node.depth} draggable onDragEnd={() => setDrag(null)} onDragOver={(event) => event.preventDefault()} onDragStart={() => setDrag(node.id)} onDrop={async (event) => void (await drop(event, node, "into"))}>
        <span className="admin-tree-grip" title="Перетащите, чтобы изменить порядок или вложенность"><GripVertical size={16} /></span>
        {node.children.length > 0 ? <button aria-label={collapsed.includes(node.id) ? "Развернуть" : "Свернуть"} className="admin-icon-button" onClick={() => setCollapsed((current) => current.includes(node.id) ? current.filter((id) => id !== node.id) : [...current, node.id])} type="button">{collapsed.includes(node.id) ? <ChevronRight size={16} /> : <ChevronDown size={16} />}</button> : <span className="admin-tree-spacer" />}
        <div className="admin-tree-name"><strong>{node.nameRu}</strong><small className="admin-muted">/{node.slug}{node.nameRo ? ` · RO: ${node.nameRo}` : ""}</small></div>
        <span className="admin-tree-count">{node.parts} дет. · {node.inStock} в наличии</span>
        {!node.visible && <span className="admin-chip">Скрыта</span>}
        {/* П15: в строке две понятные кнопки вместо семи иконок. Порядок, вложенность и показ — в карточке
            правки; удаление — отдельной кнопкой внизу карточки, рядом с «Изменить» его больше нет. */}
        <div className="admin-tree-actions">
          <button className="admin-ghost-button" data-category-add-type={node.id} onClick={() => { setTypeDraft({ categoryId: node.id, categoryName: node.nameRu, nameRu: "", nameRo: "", returnRestricted: false, hasSide: false, hasPosition: false, gender: "" }); setError(""); }} type="button"><Plus size={14} />Тип</button>
          <button className="admin-ghost-button" data-category-edit={node.id} onClick={() => { setDraft(toDraft(node)); setSlugUnlocked(false); setError(""); }} type="button"><Pencil size={14} />Изменить</button>
        </div>
      </div>
      {node.children.length > 0 && !collapsed.includes(node.id) && <div className="admin-tree-children">{rows(node.children)}</div>}
    </div>);
  }

  return <section className="admin-card">
    <div className="admin-row"><div><h2>Категории каталога</h2><p className="admin-muted">До трёх уровней. Порядок и вложенность — перетаскиванием или в карточке «Изменить». «+ Тип» добавляет тип детали прямо в категорию. Изменения видны на сайте сразу.</p></div><button className="admin-button" onClick={() => { setDraft(empty(null)); setSlugUnlocked(true); setError(""); }} type="button"><Plus size={16} />Категория</button></div>
    {notice && <p className="admin-success" role="status">{notice}</p>}
    {error && !draft && !removing && <p className="admin-error" role="alert">{error}</p>}
    <div className="admin-tree">{tree.length ? rows(tree) : <p className="admin-muted">Категорий пока нет. Создайте первую — она сразу появится в меню каталога.</p>}</div>

    {draft && <div className="admin-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDraft(null); }}>
      <section aria-label="Категория" className="admin-detail" role="dialog">
        <header><h2>{draft.id ? "Категория" : "Новая категория"}</h2><button aria-label="Закрыть" onClick={() => setDraft(null)} type="button"><X size={22} /></button></header>
        <div className="admin-form-grid">
          <label className="admin-field">Название RU<input onChange={(event) => setDraft({ ...draft, nameRu: event.target.value, slug: draft.id && !slugUnlocked ? draft.slug : slugPreview(event.target.value) })} value={draft.nameRu} /></label>
          <label className="admin-field">Название RO<input onChange={(event) => setDraft({ ...draft, nameRo: event.target.value })} placeholder="Для румынской версии" value={draft.nameRo} /></label>
          <label className="admin-field">Адрес страницы
            <input disabled={Boolean(draft.id) && !slugUnlocked} onChange={(event) => setDraft({ ...draft, slug: slugPreview(event.target.value) })} value={draft.slug} />
            <small className="admin-muted">/catalog/legkovye/{draft.slug || "adres"}</small>
            {draft.id && !slugUnlocked && <button className="admin-link-button" onClick={() => setSlugUnlocked(true)} type="button">Изменить адрес — со старого поставим переадресацию</button>}
          </label>
          <label className="admin-field">Родительская категория
            <select onChange={(event) => setDraft({ ...draft, parentId: event.target.value || null })} value={draft.parentId ?? ""}>
              <option value="">Верхний уровень</option>
              {flat.filter((node) => node.id !== draft.id && node.depth < 3).map((node) => <option key={node.id} value={node.id}>{"— ".repeat(node.depth - 1)}{node.nameRu}</option>)}
            </select>
          </label>
          <label className="admin-field admin-field-wide">Короткий текст для страницы<textarea onChange={(event) => setDraft({ ...draft, intro: event.target.value })} rows={3} value={draft.intro} /></label>
          <label className="admin-field admin-field-wide">SEO-текст (пусто — абзац из наличия)<textarea maxLength={6000} onChange={(event) => setDraft({ ...draft, seoText: event.target.value })} rows={4} value={draft.seoText ?? ""} /></label>
          <label className="admin-field">Заголовок для поиска<input onChange={(event) => setDraft({ ...draft, seoTitle: event.target.value })} placeholder={draft.nameRu ? `${draft.nameRu} — NAA.md` : ""} value={draft.seoTitle} /></label>
          <label className="admin-field admin-field-wide">Описание для поиска<textarea onChange={(event) => setDraft({ ...draft, seoDescription: event.target.value })} rows={2} value={draft.seoDescription} /></label>
          <label className="admin-field admin-field-check"><input checked={draft.visible} onChange={(event) => setDraft({ ...draft, visible: event.target.checked })} type="checkbox" /><span>Показывать в меню и на главной</span></label>
        </div>
        <SingleImageField help="Если картинки нет, в меню останется только название." label="Картинка категории" onChange={(next) => setDraft({ ...draft, image: next })} preset="category" value={draft.image} />
        {(() => { const node = draft.id ? flat.find((item) => item.id === draft.id) : null; return node ? <div className="admin-card admin-sub-card" data-category-order>
          <h3>Место в дереве</h3>
          <p className="admin-muted">Можно и перетаскиванием в списке.</p>
          <div className="admin-image-actions">
            <button className="admin-ghost-button" disabled={busy} onClick={async () => void (await shift(node, -1))} type="button"><ChevronUp size={14} />Выше</button>
            <button className="admin-ghost-button" disabled={busy} onClick={async () => void (await shift(node, 1))} type="button"><ChevronDown size={14} />Ниже</button>
            <button className="admin-ghost-button" disabled={busy} onClick={async () => void (await indent(node))} type="button"><CornerDownRight size={14} />Вложить в верхнюю</button>
            <button className="admin-ghost-button" disabled={busy || !node.parentId} onClick={async () => void (await outdent(node))} type="button"><CornerLeftUp size={14} />На уровень выше</button>
          </div>
        </div> : null; })()}
        {error && <p className="admin-error" role="alert">{error}</p>}
        <div className="admin-image-actions"><button className="admin-button" disabled={busy} onClick={async () => void (await save())} type="button">{busy ? "Сохраняем…" : "Сохранить"}</button><button className="admin-ghost-button" onClick={() => setDraft(null)} type="button">Отмена</button></div>
        {draft.id && <div className="admin-danger-zone">
          <button className="admin-ghost-button admin-danger" data-category-delete onClick={() => { const node = flat.find((item) => item.id === draft.id); if (node) { setDraft(null); setRemoving(node); setMoveTo(""); setError(""); } }} type="button"><Trash size={14} />Удалить категорию…</button>
        </div>}
      </section>
    </div>}

    {typeDraft && <div className="admin-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setTypeDraft(null); }}>
      <section aria-label="Новый тип детали" className="admin-detail" data-type-from-category role="dialog">
        <header><h2>Новый тип в «{typeDraft.categoryName}»</h2><button aria-label="Закрыть" onClick={() => setTypeDraft(null)} type="button"><X size={22} /></button></header>
        <p className="admin-muted">Деталь этого типа сама попадёт в категорию «{typeDraft.categoryName}».</p>
        <div className="admin-form-grid">
          <label className="admin-field">Название RU<input autoFocus data-new-type-ru onChange={(event) => setTypeDraft({ ...typeDraft, nameRu: event.target.value })} placeholder="Зеркало" value={typeDraft.nameRu} /></label>
          <label className="admin-field">Название RO<input data-new-type-ro onChange={(event) => setTypeDraft({ ...typeDraft, nameRo: event.target.value })} placeholder="Oglindă" value={typeDraft.nameRo} /></label>
          <label className="admin-field admin-field-check"><input checked={typeDraft.returnRestricted} data-new-type-noreturn onChange={(event) => setTypeDraft({ ...typeDraft, returnRestricted: event.target.checked })} type="checkbox" /><span>Без возврата (двигатели, КПП, агрегаты)</span></label>
          <label className="admin-field admin-field-check"><input checked={typeDraft.hasSide} onChange={(event) => setTypeDraft({ ...typeDraft, hasSide: event.target.checked })} type="checkbox" /><span>Есть сторона: левая / правая</span></label>
          <label className="admin-field admin-field-check"><input checked={typeDraft.hasPosition} onChange={(event) => setTypeDraft({ ...typeDraft, hasPosition: event.target.checked })} type="checkbox" /><span>Есть положение: перед / зад</span></label>
          <label className="admin-field">Род для названия<select onChange={(event) => setTypeDraft({ ...typeDraft, gender: event.target.value as Gender | "" })} value={typeDraft.gender}><option value="">Определить по названию</option>{genders.map((item) => <option key={item.id} value={item.id}>{item.label}: {item.sample}</option>)}</select></label>
        </div>
        {typeDraft.nameRu && (typeDraft.hasSide || typeDraft.hasPosition) && <p className="admin-note">Название детали: <strong>{partName({ ...typeDraft, gender: typeDraft.gender || null }, "left", "front")}</strong></p>}
        {error && <p className="admin-error" role="alert">{error}</p>}
        <div className="admin-image-actions"><button className="admin-button" data-new-type-save disabled={busy || typeDraft.nameRu.trim().length < 2} onClick={async () => { if (await run({ action: "save-part-type", nameRu: typeDraft.nameRu, nameRo: typeDraft.nameRo, categoryId: typeDraft.categoryId, returnRestricted: typeDraft.returnRestricted, hasSide: typeDraft.hasSide, hasPosition: typeDraft.hasPosition, gender: typeDraft.gender || null }, `Тип «${typeDraft.nameRu.trim()}» добавлен в «${typeDraft.categoryName}»`)) setTypeDraft(null); }} type="button">Добавить тип</button><button className="admin-ghost-button" onClick={() => setTypeDraft(null)} type="button">Отмена</button></div>
      </section>
    </div>}

    {removing && <div className="admin-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setRemoving(null); }}>
      <section aria-label="Удаление категории" className="admin-detail" role="dialog">
        <header><h2>Удалить «{removing.nameRu}»?</h2><button aria-label="Закрыть" onClick={() => setRemoving(null)} type="button"><X size={22} /></button></header>
        {removing.children.length > 0 && <p className="admin-note">Внутри есть вложенные категории. Сначала перенесите или удалите их.</p>}
        {removing.parts > 0 && <>
          <p>В категории {removing.parts} дет. Удалить её можно только вместе с переносом деталей.</p>
          <label className="admin-field">Перенести детали в
            <select onChange={(event) => setMoveTo(event.target.value)} value={moveTo}>
              <option value="">Выберите категорию</option>
              {flat.filter((node) => node.id !== removing.id).map((node) => <option key={node.id} value={node.id}>{"— ".repeat(node.depth - 1)}{node.nameRu}</option>)}
            </select>
          </label>
        </>}
        {error && <p className="admin-error" role="alert">{error}</p>}
        <div className="admin-image-actions">
          <button className="admin-button" disabled={busy || removing.children.length > 0 || (removing.parts > 0 && !moveTo)} onClick={async () => { if (await run({ action: "delete-category", id: removing.id, moveTo: moveTo || null }, "Категория удалена")) setRemoving(null); }} type="button">Удалить</button>
          <button className="admin-ghost-button" onClick={() => setRemoving(null)} type="button">Отмена</button>
        </div>
      </section>
    </div>}
  </section>;
}
