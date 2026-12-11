"use client";
// Клиентский компонент: поле складского кода с проверкой повтора по мере ввода (П25).

import { useEffect, useState } from "react";

import { staffCall } from "@/components/admin/staff-client";
import { normalizeStockCode, stockCodeProblem } from "@/lib/stock-code";

type Owner = { id: string; name: string; stock_code: string } | null;

/**
 * «Код на складе»: необязательное поле. Пусто — код соберётся по шаблону из настроек (W212-07-015).
 * Свой код: буквы и цифры, дефис можно, без пробелов, регистр не важен. Повтор — предупреждение со ссылкой.
 */
export function StockCodeField({ value, onChange, partId = "", placeholder = "пусто — создастся сам, например W212-07-015" }: { value: string; onChange: (value: string) => void; partId?: string; placeholder?: string }) {
  const [owner, setOwner] = useState<Owner>(null);
  const code = normalizeStockCode(value);
  const problem = stockCodeProblem(code);

  useEffect(() => {
    if (!code || problem) { const reset = setTimeout(() => setOwner(null), 0); return () => clearTimeout(reset); }
    const timer = setTimeout(() => {
      staffCall<{ owner: Owner }>("parts", { action: "stock-code-check", code, exceptId: partId })
        .then((data) => setOwner(data.owner))
        .catch(() => setOwner(null));
    }, 300);
    return () => clearTimeout(timer);
  }, [code, problem, partId]);

  return <label className="admin-field" data-stock-code-field>
    Код на складе
    <input autoCapitalize="characters" autoComplete="off" data-stock-code-input maxLength={24} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} spellCheck={false} value={value} />
    {problem && <span className="admin-error" data-stock-code-problem role="alert">{problem}</span>}
    {!problem && owner && <span className="admin-warning" data-stock-code-taken role="alert">Код {owner.stock_code} уже у детали «{owner.name}». <a href={`/admin/part/${encodeURIComponent(owner.id)}`} rel="noreferrer" target="_blank">Открыть ту деталь</a></span>}
    {!problem && !owner && code && <span className="admin-note">Сохранится как {code}</span>}
  </label>;
}
