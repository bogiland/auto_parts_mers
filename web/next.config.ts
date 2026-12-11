import type { NextConfig } from "next";

// Чек и кабинет содержат персональные данные: их нельзя класть в общий кэш,
// а адрес с токеном не должен утекать в Referer при переходе по ссылке со страницы.
const privatePaths = ["/:lang/receipt/:token*", "/:lang/account/:path*", "/:lang/order/s/:token*", "/:lang/ad-report/:token*"];

const nextConfig: NextConfig = {
  // Отдельная папка сборки для локальной проверки рядом с работающим сервером (NAA_DIST_DIR=.next-qa).
  // На проде переменная не задана — сборка, как и раньше, в .next.
  ...(process.env.NAA_DIST_DIR ? { distDir: process.env.NAA_DIST_DIR } : {}),
  // П18: в Docker собирается автономный сервер (.next/standalone) — образ без исходников и dev-зависимостей.
  ...(process.env.NAA_STANDALONE === "1" ? { output: "standalone" as const } : {}),
  // П31: кэш уменьшенных копий картинок с потолком. Без него Next берёт половину свободного диска.
  // При переполнении удаляются давно не запрошенные копии; копии старше срока из настроек чистит
  // ежедневная очистка (src/lib/cleanup.ts). Фото деталей в списках идут готовым превью мимо оптимизатора.
  images: {
    maximumDiskCacheSize: Number(process.env.NAA_IMAGE_CACHE_MB || 1024) * 1024 * 1024,
    minimumCacheTTL: 24 * 60 * 60,
  },
  async headers() {
    return privatePaths.map((source) => ({
      source,
      headers: [
        { key: "Cache-Control", value: "no-store, max-age=0, must-revalidate" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
      ],
    }));
  },
};

export default nextConfig;
