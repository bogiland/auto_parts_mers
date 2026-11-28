"use client";

// Клиентские части рекламного места: учёт показа (нужен IntersectionObserver браузера)
// и предпросмотр баннера владельцем по ссылке ?preview_ad= из админки.
import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";

export function AdImpression({ id, children }: { id: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let sent = false;
    const observer = new IntersectionObserver((entries) => {
      if (!sent && entries.some((entry) => entry.isIntersecting)) {
        sent = true;
        fetch("/api/ads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }), keepalive: true }).catch(() => {});
        observer.disconnect();
      }
    }, { threshold: 0.5 });
    observer.observe(element);
    return () => observer.disconnect();
  }, [id]);
  return <div className="col-span-full min-w-0" ref={ref}>{children}</div>;
}

/** Только при ?preview_ad=<id>: владелец смотрит баннер до запуска. Без параметра запросов нет. */
export function AdPreview({ slot }: { slot: string }) {
  const [banner, setBanner] = useState<{ image: string; advertiser: string } | null>(null);
  useEffect(() => {
    const preview = new URLSearchParams(window.location.search).get("preview_ad");
    if (!preview) return;
    let live = true;
    fetch(`/api/ads?slot=${slot}&preview=${encodeURIComponent(preview)}`).then((response) => (response.ok ? response.json() : null)).then((data) => { if (live) setBanner(data?.banner ?? null); }).catch(() => {});
    return () => { live = false; };
  }, [slot]);
  if (!banner) return null;
  return <div className="col-span-full min-w-0"><p className="text-meta text-ink-2">Реклама · предпросмотр</p><span className={`relative block overflow-hidden rounded-ui ${slot === "footer" ? "aspect-[1336/120]" : "aspect-[1064/160]"}`}><Image alt={banner.advertiser} className="object-contain" fill sizes="100vw" src={banner.image} /></span></div>;
}
