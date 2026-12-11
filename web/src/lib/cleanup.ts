import "server-only";

import { readdir, rm, stat } from "node:fs/promises";
import path from "node:path";

import { getSettings } from "@/lib/checkout-db";
import { one, run } from "@/lib/db";

/**
 * П31. Плановая очистка: раз в сутки из цикла воркера (/api/operations/tick).
 * - журнал событий операций (operations_events) и отправленные сообщения Telegram старше срока из настроек
 *   («Хранить журнал событий, дней», по умолчанию 90). Необработанные события не трогаются;
 * - истёкшие и отозванные сессии сотрудников и покупателей (с запасом к сроку бездействия);
 * - уменьшенные копии картинок в кэше Next старше срока (по умолчанию 30 дней). Потолок по размеру
 *   задаёт сам Next: images.maximumDiskCacheSize в next.config.ts.
 * Журнал действий сотрудников (staff_audit) не чистится: он вечный по замыслу.
 */
export const defaultRetention = { eventsDays: 90, imageCacheDays: 30 };
const everyMs = 24 * 60 * 60 * 1000;
const staffSessionKeepMs = 24 * 60 * 60 * 1000; // бездействие обрывает сессию сотрудника за 2 ч
const customerSessionKeepMs = 61 * 24 * 60 * 60 * 1000; // у покупателя — за 60 дней

export type CleanupResult = { skipped: true } | { skipped: false; events: number; outbox: number; staffSessions: number; customerSessions: number; imageCacheEntries: number };

export async function retention() {
  const stored = (await getSettings() as { retention?: Partial<typeof defaultRetention> }).retention ?? {};
  return { eventsDays: stored.eventsDays ?? defaultRetention.eventsDays, imageCacheDays: stored.imageCacheDays ?? defaultRetention.imageCacheDays };
}

/** Удаляет папки кэша оптимизатора, где все файлы старше срока. Возвращает число удалённых записей. */
export async function pruneImageCache(days: number, directory = path.join(process.cwd(), process.env.NAA_DIST_DIR || ".next", "cache", "images")) {
  const border = Date.now() - days * 24 * 60 * 60 * 1000;
  let removed = 0;
  let entries: string[] = [];
  try { entries = await readdir(directory); } catch { return 0; }
  for (const entry of entries) {
    const folder = path.join(directory, entry);
    try {
      const files = await readdir(folder);
      const times = await Promise.all(files.map(async (file) => (await stat(path.join(folder, file))).mtimeMs));
      if (times.every((time) => time < border)) { await rm(folder, { recursive: true, force: true }); removed++; }
    } catch { /* запись удалил сам Next или это не папка */ }
  }
  return removed;
}

export async function runCleanup({ force = false, now = Date.now() } = {}): Promise<CleanupResult> {
  const last = await one<{ value: string }>("SELECT value FROM telegram_state WHERE key = 'cleanup_at'");
  if (!force && last && now - Date.parse(last.value) < everyMs) return { skipped: true };
  // Метка ставится до работы: второй воркер в ту же минуту очистку не повторит.
  await run("INSERT INTO telegram_state(key, value) VALUES('cleanup_at', $1) ON CONFLICT(key) DO UPDATE SET value = EXCLUDED.value", [new Date(now).toISOString()]);
  const { eventsDays, imageCacheDays } = await retention();
  const border = new Date(now - eventsDays * 24 * 60 * 60 * 1000).toISOString();
  const events = await run("DELETE FROM operations_events WHERE processed_at IS NOT NULL AND created_at < $1", [border]);
  const outbox = await run("DELETE FROM telegram_outbox WHERE sent_at IS NOT NULL AND sent_at < $1", [border]);
  const staffSessions = await run("DELETE FROM staff_sessions WHERE revoked = 1 OR last_seen < $1", [now - staffSessionKeepMs]);
  const customerSessions = await run("DELETE FROM customer_sessions WHERE revoked = 1 OR last_seen < $1", [now - customerSessionKeepMs]);
  const imageCacheEntries = await pruneImageCache(imageCacheDays);
  return { skipped: false, events, outbox, staffSessions, customerSessions, imageCacheEntries };
}
