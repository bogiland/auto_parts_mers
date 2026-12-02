import "server-only";

import { cache } from "react";

import { one } from "@/lib/db";

/**
 * Общие данные витрины в памяти процесса (П10): настройки, категории, рейтинги, баннеры, справочники.
 *
 * Значение живёт, пока не выросла версия в cache_versions. Её поднимает триггер базы на любое
 * изменение нужных таблиц (db/operations.sql), поэтому правка товара в админке, продажа через
 * Telegram-бота или импорт сразу сбрасывают кэш — и в этом процессе, и в любом другом.
 * Версия читается один раз на запрос (React cache), то есть один короткий запрос вместо десятков.
 * Сессии, корзина и всё, что зависит от посетителя, сюда не кладутся.
 */
type Entry = { version: string; value: Promise<unknown> };
type Globals = typeof globalThis & { naaShared?: Map<string, Entry> };
const store = ((globalThis as Globals).naaShared ??= new Map());

/** Версия на один запрос: все общие данные страницы сверяются с одной и той же версией. */
export const storefrontVersion = cache(async (): Promise<string> => {
  const row = await one<{ version: string }>("SELECT version::text AS version FROM cache_versions WHERE key = 'storefront'").catch(() => null);
  // Таблицы ещё нет (база до П10): кэш не используется, данные читаются как раньше.
  return row?.version ?? "";
});

export async function shared<T>(key: string, load: () => Promise<T>): Promise<T> {
  const version = await storefrontVersion();
  if (!version) return load();
  const hit = store.get(key);
  // Каждый получает свою копию: страница может отсортировать или дописать массив, и это не должно
  // попасть в кэш соседнего запроса. Кэшируются небольшие наборы, копия дешевле запроса к базе.
  if (hit && hit.version === version) return structuredClone(await (hit.value as Promise<T>));
  const value = load();
  store.set(key, { version, value });
  // Ошибка чтения не должна застрять в кэше до следующей правки.
  value.catch(() => { if (store.get(key)?.value === value) store.delete(key); });
  return structuredClone(await value);
}

