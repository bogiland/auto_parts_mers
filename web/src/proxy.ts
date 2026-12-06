import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { guestCookie, guestCookieMaxAge, guestIdShape, newGuestId } from "@/lib/guest-cookie";
import { defaultLocale, needsLocale } from "@/lib/locale";
import { landingSource, trafficCookie } from "@/lib/traffic-source";
import { productDestination } from "@/lib/seo-redirects";

/**
 * Гостевая сессия выдаётся при обычном заходе на сайт, до оформления заказа.
 * Так повтор после обрыва связи попадает в ту же область, что и первая попытка,
 * и покупатель получает свой заказ, а не отказ. Внутри куки только случайный
 * идентификатор: ни телефона, ни имени, ни адреса.
 */
/** Страницы с персональными данными: их нельзя класть ни в какой кэш. */
const privatePath = /^(\/(ru|ro))?\/(receipt|account|order\/s|ad-report)(\/|$)/;

/**
 * П19. Старые адреса без языка и переименованные разделы — постоянным 301 на новый адрес.
 * Сайт ещё не в индексе, но ссылки уже разосланы в Viber и стоят в объявлениях.
 */
const renamed: Record<string, string> = { "/media": "/news" };

/**
 * Правила содержимого.
 *
 * frame-ancestors запрещает открывать наши страницы в чужом окне — без него
 * поверх кнопки «Оформить» или «Сменить роль» кладут прозрачный слой и нажимают
 * её чужими руками. form-action закрывает отправку наших форм на сторону.
 *
 * script-src оставлен с 'unsafe-inline': Next кладёт на страницу встроенные
 * скрипты, и без разрешения сайт перестаёт работать целиком. Чтобы убрать это
 * послабление, нужен одноразовый код на каждый запрос (nonce) — отдельная работа,
 * в этот пункт она не входит. Поэтому правило пока ограничивает источники,
 * но не защищает от встроенного скрипта.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com",
  "connect-src 'self' https://challenges.cloudflare.com",
  "frame-src https://challenges.cloudflare.com",
].join("; ");

/**
 * Самый большой запрос, который вообще имеет смысл принимать: карточка детали
 * с десятью фотографиями. Проверка стоит здесь, до маршрута, чтобы заведомо
 * неподъёмный запрос получал отказ как можно раньше.
 */
const maxBodyBytes = 12_000_000;

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // Read uploads at request time: Next's public-file index is fixed at startup.
  if (path.startsWith("/uploads/")) {
    const url = request.nextUrl.clone();
    url.pathname = `/api/public-upload/${path.slice("/uploads/".length)}`;
    return NextResponse.rewrite(url);
  }
  const bare = path.replace(/^\/(ru|ro)(?=\/|$)/, "") || "/";
  const productAlias = /^(GET|HEAD)$/.test(request.method) ? /^\/products\/([^/]+)\/?$/.exec(bare)?.[1] : undefined;
  let decodedAlias = productAlias;
  try { if (productAlias) decodedAlias = decodeURIComponent(productAlias); } catch { decodedAlias = undefined; }
  const destination = decodedAlias ? await productDestination(decodedAlias) : null;
  const movedProduct = destination && destination !== productAlias ? `/products/${destination}` : null;
  if (movedProduct || renamed[bare.replace(/\/$/, "")] || needsLocale(path)) {
    const url = request.nextUrl.clone();
    const lang = path.startsWith("/ro") ? "ro" : defaultLocale;
    const target = movedProduct || renamed[bare.replace(/\/$/, "")] || bare;
    url.pathname = `/${lang}${target === "/" ? "" : target}`;
    return NextResponse.redirect(url, 301);
  }

  const declared = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBodyBytes) {
    return new NextResponse(null, { status: 413, headers: { "Cache-Control": "no-store", Connection: "close" } });
  }

  // П19: путь страницы — для canonical по умолчанию (layout читает его из заголовка запроса).
  const forwarded = new Headers(request.headers);
  forwarded.set("x-naa-path", path);
  const response = NextResponse.next({ request: { headers: forwarded } });
  if (request.method === "GET" && /^\/(ru|ro)(\/|$)/.test(path) && !request.cookies.has(trafficCookie)) {
    response.cookies.set(trafficCookie, JSON.stringify(landingSource(request.nextUrl, request.headers.get("referer"))), {
      httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/",
    });
  }

  // Общие заголовки для всех страниц и запросов.
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Content-Security-Policy", contentSecurityPolicy);
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");

  // HSTS только там, где сайт действительно открыт по HTTPS: на локальной машине
  // этот заголовок заставит браузер месяцами отказываться открывать http://localhost.
  const https = request.headers.get("x-forwarded-proto") === "https" || request.nextUrl.protocol === "https:";
  if (https && process.env.NODE_ENV === "production") {
    response.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }

  if (privatePath.test(request.nextUrl.pathname)) {
    // Заголовок из next.config для динамической страницы перебивается самим Next,
    // поэтому ставим его здесь — после рендера он уже не меняется.
    response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
    response.headers.set("Referrer-Policy", "no-referrer");
  }

  const stored = request.cookies.get(guestCookie)?.value;
  if (!stored || !guestIdShape.test(stored)) {
    response.cookies.set({
      name: guestCookie,
      value: newGuestId(),
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: guestCookieMaxAge,
    });
  }
  return response;
}

export const config = {
  // Только обычные страницы: статика, изображения и служебные файлы не трогаются.
  matcher: ["/((?!_next/static|_next/image|images|demo|favicon.ico|robots.txt|sitemap.xml).*)"],
};
