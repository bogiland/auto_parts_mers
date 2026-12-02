export const trafficCookie = "naa_traffic";
const keys = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "gclid"] as const;
export type TrafficSource = Partial<Record<(typeof keys)[number], string>> & { referrer?: string; landing?: string };
const bounded = (value: unknown) => typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 200) : "";

export function landingSource(url: URL, referrer: string | null): TrafficSource {
  const result: TrafficSource = {};
  for (const key of keys) { const value = bounded(url.searchParams.get(key)); if (value) result[key] = value; }
  try { const host = new URL(referrer || "").hostname; if (host !== url.hostname) result.referrer = host; } catch { /* direct visit */ }
  // Never retain private token links or search queries as landing pages.
  result.landing = /\/(receipt|order|account|ad-report)(\/|$)/.test(url.pathname) ? "/" : url.pathname.slice(0, 300);
  return result;
}

export function readTrafficSource(request: Request): TrafficSource | null {
  const raw = request.headers.get("cookie")?.split(";").map((item) => item.trim()).find((item) => item.startsWith(`${trafficCookie}=`))?.slice(trafficCookie.length + 1);
  if (!raw || raw.length > 4000) return null;
  try {
    const value = JSON.parse(decodeURIComponent(raw));
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const result: TrafficSource = {};
    for (const key of [...keys, "referrer", "landing"] as const) {
      const field = bounded(value[key]); if (field) result[key] = field;
    }
    return result;
  } catch { return null; }
}
