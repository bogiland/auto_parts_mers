// П15: черновик новой детали переживает перезагрузку страницы. Поля — в localStorage (мало места),
// фото — в IndexedDB (там помещаются несколько снимков). Любая ошибка хранилища (приватный режим,
// запрет сайта) не ломает форму: черновик просто не сохранится.

export type WizardPhoto = { src: string; closeup: boolean };
export type WizardDraft = {
  step: number;
  /** П25: свой складской код; пусто — по шаблону. Старые черновики без поля читаются как пустое. */
  stockCode?: string;
  donorId: string;
  typeId: string;
  brandId: string;
  money: { amount: string; currency: string; rate: string };
  onRequest: boolean;
  side: string;
  position: string;
  condition: string;
  oem: string;
  stock: string;
  location: string;
  nameRu: string;
  nameRo: string;
  categoryId: string;
  categoryTouched: boolean;
  applicability: string;
  includes: string;
  conditionNote: string;
  crossText: string;
  attrs: Record<string, string>;
  savedAt: number;
};

const fieldsKey = "naa-part-draft-v1";
const dbName = "naa-admin";
const store = "drafts";
const photosKey = "part-photos";

export function readDraftFields(): WizardDraft | null {
  try {
    const raw = window.localStorage.getItem(fieldsKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WizardDraft;
    // Черновик старше двух суток уже не помнят — не подсовываем его.
    return parsed && typeof parsed === "object" && Date.now() - Number(parsed.savedAt ?? 0) < 2 * 86_400_000 ? parsed : null;
  } catch { return null; }
}

export function writeDraftFields(draft: WizardDraft) {
  try { window.localStorage.setItem(fieldsKey, JSON.stringify(draft)); } catch { /* хранилище недоступно */ }
}

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(dbName, 1);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}

export async function readDraftPhotos(): Promise<WizardPhoto[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const request = db.transaction(store, "readonly").objectStore(store).get(photosKey);
      request.onsuccess = () => { db.close(); resolve(Array.isArray(request.result) ? request.result as WizardPhoto[] : []); };
      request.onerror = () => { db.close(); resolve([]); };
    } catch { db.close(); resolve([]); }
  });
}

export async function writeDraftPhotos(photos: WizardPhoto[]) {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const transaction = db.transaction(store, "readwrite");
      transaction.objectStore(store).put(photos, photosKey);
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => { db.close(); resolve(); };
    } catch { db.close(); resolve(); }
  });
}

export async function clearDraft() {
  try { window.localStorage.removeItem(fieldsKey); } catch { /* хранилище недоступно */ }
  await writeDraftPhotos([]);
}

/** Последние бренды — сверху списка. Храним до восьми id. */
const brandsKey = "naa-recent-brands";
export function recentBrands(): string[] {
  try { const list = JSON.parse(window.localStorage.getItem(brandsKey) ?? "[]"); return Array.isArray(list) ? list.map(String).slice(0, 8) : []; } catch { return []; }
}
export function rememberBrand(id: string) {
  try { window.localStorage.setItem(brandsKey, JSON.stringify([id, ...recentBrands().filter((item) => item !== id)].slice(0, 8))); } catch { /* хранилище недоступно */ }
}

/**
 * Фото с телефона: 4000 точек и 5 МБ — уменьшаем в браузере до 2000 по большей стороне и сжимаем.
 * Сервер всё равно перекодирует в WebP с превью и миниатюрой; крупный план — до 3000.
 */
export async function shrinkPhoto(file: File, closeup = false): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new window.Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Не удалось открыть фото."));
      element.src = url;
    });
    const limit = closeup ? 3000 : 2000;
    const scale = Math.min(1, limit / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.75, 0.6]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length < 2_800_000) return data;
    }
    throw new Error("Фото слишком тяжёлое даже после сжатия.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
