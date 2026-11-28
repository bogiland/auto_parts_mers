// П10: копия корзины и избранного в куках — чтобы сервер сразу отрисовал сердечки, счётчики
// и корзину такими, какие они у посетителя, без мигания после загрузки. Главная копия — localStorage,
// кука только повторяет её (пишется при каждом изменении). Без ПД: только ID деталей и количество.
export const cartCookie = "naa_cart";
export const favoritesCookie = "naa_fav";
const maxLength = 3000;
const idPattern = /^[A-Za-z0-9_.-]{1,120}$/;

export type StoredCartItem = { id: string; quantity: number };

export function serializeCart(items: StoredCartItem[]) {
  return encodeURIComponent(items.map((item) => `${item.id}:${item.quantity}`).join(",")).slice(0, maxLength);
}

export function parseCart(value: string | undefined): StoredCartItem[] {
  if (!value) return [];
  let text = "";
  try { text = decodeURIComponent(value); } catch { return []; }
  return text.split(",").map((pair) => { const [id, quantity] = pair.split(":"); return { id, quantity: Number(quantity) }; })
    .filter((item) => idPattern.test(item.id ?? "") && Number.isSafeInteger(item.quantity) && item.quantity > 0 && item.quantity < 1000).slice(0, 100);
}

export function serializeFavorites(ids: readonly string[]) {
  return encodeURIComponent(ids.join(",")).slice(0, maxLength);
}

export function parseFavorites(value: string | undefined): string[] {
  if (!value) return [];
  try { return [...new Set(decodeURIComponent(value).split(",").filter((id) => idPattern.test(id)))].slice(0, 200); } catch { return []; }
}

/** Запись куки в браузере: год, весь сайт, без доступа с чужих сайтов. */
export function writeCookie(name: string, value: string) {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}
