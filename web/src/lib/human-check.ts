import "server-only";

import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

import { allow } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";

/**
 * П18. Проверка «человек ли это» — одна на все публичные формы: заказ, заявка эксперту,
 * «Узнать цену», заявка с донора и из пустого каталога, отклик на вакансию, отзыв.
 *
 * Боевой режим — Cloudflare Turnstile: виджет на странице, токен проверяется здесь,
 * на сервере, запросом в Cloudflare. Без ключей (локальная разработка) — пример
 * на сложение с подписью сервера. Ответ на пример одноразовый: повторно тот же
 * токен не принимается, поэтому один решённый пример не превращается в сто заявок.
 *
 * На боевом сервере ключи обязательны: без них `config()` отвечает «недоступно»,
 * а `npm run check:prod` останавливает выкладку.
 */

export type HumanCheckConfig =
  | { mode: "turnstile"; sitekey: string }
  | { mode: "development"; question: string; token: string }
  | { mode: "unavailable" };

const testKey = /^[123]x0{10}/;

function secret(): string {
  const value = process.env.OPERATIONS_SECRET;
  if (!value) throw new Error("OPERATIONS_SECRET не задан.");
  return value;
}

function sign(value: string): string {
  return createHmac("sha256", secret()).update(`human\u0000${value}`).digest("hex");
}

/** Включён ли Turnstile. На проде тестовые ключи Cloudflare и пустой адрес сайта не считаются. */
export function turnstileReady(): boolean {
  const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const key = process.env.TURNSTILE_SECRET_KEY;
  if (!sitekey || !key) return false;
  if (process.env.NODE_ENV === "production" && (testKey.test(sitekey) || testKey.test(key) || !process.env.NEXT_PUBLIC_SITE_URL)) return false;
  return true;
}

export function humanCheckConfig(): HumanCheckConfig {
  if (turnstileReady()) return { mode: "turnstile", sitekey: String(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) };
  // Ключи заданы, но не годятся, или это боевой сервер без ключей — пример на сложение
  // туда не подставляем: его решает любой скрипт, это защита только для разработки.
  if (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || process.env.TURNSTILE_SECRET_KEY) return { mode: "unavailable" };
  if (process.env.NODE_ENV === "production" && process.env.NAA_ALLOW_DEV_CHECK !== "1") return { mode: "unavailable" };
  try { return { mode: "development", ...challenge() }; }
  catch { return { mode: "unavailable" }; }
}

export function challenge(): { question: string; token: string } {
  const a = randomInt(1, 10), b = randomInt(1, 10), expires = Date.now() + 10 * 60_000, nonce = randomInt(1, 1_000_000_000);
  const payload = `${a}.${b}.${expires}.${nonce}`;
  return { question: `${a} + ${b}`, token: `${payload}.${sign(payload)}` };
}

/** Подпись и ответ верны, срок не истёк. Одноразовость проверяет `verifyHuman`. */
export function validChallenge(token: unknown, answer: unknown): boolean {
  if (typeof token !== "string" || token.length > 200) return false;
  const parts = token.split(".");
  if (parts.length !== 5) return false;
  const [a, b, expires, , signature] = parts;
  let expected: string;
  try { expected = sign(parts.slice(0, 4).join(".")); } catch { return false; }
  if (!/^[a-f0-9]{64}$/.test(signature) || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return false;
  return Number(expires) > Date.now() && String(answer ?? "").trim() !== "" && Number(answer) === Number(a) + Number(b);
}

export type HumanAnswer = { turnstileToken?: unknown; humanToken?: unknown; humanAnswer?: unknown };

/** Поля проверки из тела запроса: у всех форм они называются одинаково. */
export function humanFields(body: Record<string, unknown>): HumanAnswer {
  return { turnstileToken: body.turnstileToken, humanToken: body.humanToken, humanAnswer: body.humanAnswer };
}

/**
 * Проверка на сервере. `true` — человек. Для Turnstile токен одноразовый
 * на стороне Cloudflare; для примера одноразовость держим сами — через тот же
 * счётчик в базе, что и лимиты: второе использование токена получает отказ.
 */
export async function verifyHuman(answer: HumanAnswer): Promise<boolean> {
  if (turnstileReady()) return verifyTurnstile(answer.turnstileToken);
  const config = humanCheckConfig();
  if (config.mode !== "development") return false;
  if (!validChallenge(answer.humanToken, answer.humanAnswer)) return false;
  const nonce = String(answer.humanToken).split(".")[3];
  return allow("human:nonce", nonce, { limit: 1, windowMs: 15 * 60_000 });
}

export function humanRefused(): Response {
  return Response.json(
    { field: "human", message: "Подтвердите, что вы не робот, и отправьте ещё раз." },
    { status: 400, headers: { "Cache-Control": "no-store" } },
  );
}
