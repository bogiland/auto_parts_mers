"use client";

// Клиентский компонент: виджет Turnstile или проверочный пример, общий для всех форм (П18).
import { useCallback, useEffect, useState } from "react";

import { Turnstile } from "@/components/reviews/Turnstile";

type Config = { mode: "turnstile"; sitekey: string } | { mode: "development"; question: string; token: string } | { mode: "unavailable" };

export type HumanValues = { turnstileToken?: string; humanToken?: string; humanAnswer?: string };

/**
 * Хук формы: `fields()` — что добавить в тело запроса, `widget` — что показать,
 * `ready` — можно ли отправлять, `reset()` — после каждой отправки (токен одноразовый).
 */
export function useHumanCheck(enabled = true) {
  const [config, setConfig] = useState<Config | null>(null);
  const [token, setToken] = useState("");
  const [answer, setAnswer] = useState("");
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetch("/api/human-check", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: Config) => { if (!cancelled) setConfig(data); })
      .catch(() => { if (!cancelled) setConfig({ mode: "unavailable" }); });
    return () => { cancelled = true; };
  }, [enabled, round]);

  const reset = useCallback(() => { setToken(""); setAnswer(""); setRound((value) => value + 1); }, []);

  const fields = (): HumanValues => {
    if (config?.mode === "turnstile") return { turnstileToken: token };
    if (config?.mode === "development") return { humanToken: config.token, humanAnswer: answer };
    return {};
  };

  const ready = config?.mode === "turnstile" ? Boolean(token) : config?.mode === "development" ? answer.trim() !== "" : false;

  const widget = !enabled ? null
    : config?.mode === "turnstile" ? <Turnstile key={round} sitekey={config.sitekey} onToken={setToken} />
    : config?.mode === "development" ? <label className="grid gap-1 text-body text-ink">Проверка: сколько будет {config.question}?
        <input className="h-control min-w-0 rounded-ui border border-line bg-white px-3 text-body text-ink outline-none focus:border-accent" data-human-answer inputMode="numeric" name="humanAnswer" onChange={(event) => setAnswer(event.target.value)} required data-error="Ответьте на проверочный вопрос." value={answer} />
      </label>
    : config?.mode === "unavailable" ? <p className="text-meta text-ink-2">Проверка временно недоступна. Позвоните или напишите в Viber — номер ниже.</p>
    : null;

  return { fields, ready, reset, widget, mode: config?.mode };
}
