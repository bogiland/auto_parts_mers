"use client";
// Клиентский: вакансии и отклики — один раздел с вкладками, черновик вакансии правится в панели.

import { useCallback, useEffect, useState } from "react";
import { SingleImageField } from "@/components/admin/ImagePicker";
import { RecordPanel } from "@/components/admin/RecordPanel";

type SalaryKind = "" | "amount" | "range" | "interview";
type Job = {
  id: number; title: string; description: string; schedule: string; location: string; image: string; is_open: boolean;
  duties: string; requirements: string; benefits: string; salary_kind: SalaryKind; salary_from: number | null; salary_to: number | null; apply_ways: string[];
};
type Application = { id: number; vacancy_title: string; name: string; phone: string; messenger: string; about: string; stage: string; notes: string; task: string; created_at: string };

const stages = [["new", "Новый"], ["contacted", "Связались"], ["interview", "Собеседование"], ["hired", "Принят"], ["refused", "Отказ"]] as const;
const ways = [["form", "Форма на сайте"], ["phone", "Звонок"], ["viber", "Viber"]] as const;
const blank = (schedule: string): Job => ({ id: 0, title: "", description: "", schedule, location: "Слободзея", image: "", is_open: false, duties: "", requirements: "", benefits: "", salary_kind: "", salary_from: null, salary_to: null, apply_ways: ["form", "phone", "viber"] });
const stamp = (value: string) => new Date(value).toLocaleString("ru-RU", { timeZone: "Europe/Chisinau", dateStyle: "short", timeStyle: "short" });

/** Что не заполнено для публикации — тот же список, что проверяет сервер. */
function missing(job: Job) {
  const list: string[] = [];
  if (job.title.trim().length < 2) list.push("название");
  if (!job.duties.trim() && job.description.trim().length < 10) list.push("чем занимается");
  if (!job.schedule.trim()) list.push("график");
  if (!job.salary_kind || (job.salary_kind === "amount" && !job.salary_from) || (job.salary_kind === "range" && (!job.salary_from || !job.salary_to))) list.push("зарплата");
  if (!job.apply_ways.length) list.push("как откликнуться");
  return list;
}

export function VacanciesAdmin({ initialTab = "jobs", warehouseHours = "" }: { initialTab?: "jobs" | "candidates"; warehouseHours?: string }) {
  const [tab, setTab] = useState(initialTab);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [draft, setDraft] = useState<Job | null>(null);
  const [selected, setSelected] = useState<Application | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const schedule = warehouseHours ? `${warehouseHours.replace("-", "–")} (часы склада)` : "";

  const refresh = useCallback(async () => {
    const response = await fetch("/api/staff/vacancies", { cache: "no-store" });
    if (!response.ok) { setError("Не удалось загрузить вакансии."); return; }
    const data = await response.json();
    setJobs(data.vacancies); setApplications(data.applications);
  }, []);
  useEffect(() => { const timer = setTimeout(() => void refresh(), 0); return () => clearTimeout(timer); }, [refresh]);

  async function save(data: Record<string, unknown>, success: string) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/staff/vacancies", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message);
      await refresh(); setNotice(success); return true;
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Ошибка"); return false; }
    finally { setBusy(false); }
  }

  const fresh = applications.filter((item) => item.stage === "new").length;
  return <div className="flex flex-col gap-4" data-vacancies>
    <nav aria-label="Вакансии и отклики" className="admin-tabs">
      <button className={tab === "jobs" ? "is-active" : ""} data-tab="jobs" onClick={() => setTab("jobs")} type="button">Вакансии <small>{jobs.length}</small></button>
      <button className={tab === "candidates" ? "is-active" : ""} data-tab="candidates" onClick={() => setTab("candidates")} type="button">Отклики <small>{fresh ? `${fresh} новых` : applications.length}</small></button>
    </nav>
    {notice && <p className="admin-success" data-notice role="status">{notice}</p>}
    {error && !draft && !selected && <p className="admin-error" role="alert">{error}</p>}

    {tab === "jobs" && <>
      <div className="admin-row"><p className="admin-muted">Черновик на сайте не виден. Опубликовать можно, когда заполнены график, зарплата и способ отклика.</p><button className="admin-button" data-new-vacancy onClick={() => { setDraft(blank(schedule)); setError(""); }} type="button">+ Вакансия</button></div>
      <div className="admin-list">{jobs.map((job) => <button className="admin-card admin-record admin-row" data-vacancy={job.id} key={job.id} onClick={() => { setDraft({ ...job, schedule: job.schedule || schedule }); setError(""); }} type="button">
        <span className="admin-tree-name"><strong>{job.title}</strong><small className="admin-muted">{[job.schedule, job.location].filter(Boolean).join(" · ") || "условия не заполнены"}</small></span>
        <span className="admin-chip" data-status={job.is_open ? "issued" : "received"}>{job.is_open ? "Опубликована" : missing(job).length ? `Черновик · нет: ${missing(job).join(", ")}` : "Черновик · готова к публикации"}</span>
      </button>)}</div>
    </>}

    {tab === "candidates" && <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">{stages.map(([stage, label]) => <section className="min-w-0" key={stage}>
      <h2 className="text-block font-bold">{label} · {applications.filter((item) => item.stage === stage).length}</h2>
      {applications.filter((item) => item.stage === stage).map((item) => <button className="admin-card w-full text-left mt-2" data-application={item.id} key={item.id} onClick={() => { setSelected(item); setError(""); }} type="button">
        <strong>{item.name}</strong><p>{item.vacancy_title}</p><p className="admin-muted">{stamp(item.created_at)}</p>{item.about && <p className="admin-muted line-clamp-2">{item.about}</p>}
      </button>)}
    </section>)}</div>}

    {draft && <RecordPanel name="vacancy" onClose={() => setDraft(null)} title={draft.id ? draft.title || "Вакансия" : "Новая вакансия"} wide>
      <form className="flex flex-col gap-4" onSubmit={async (event) => { event.preventDefault(); if (await save({ action: "vacancy", ...draft }, draft.is_open ? `Вакансия «${draft.title}» опубликована — она на сайте` : `Вакансия «${draft.title}» сохранена черновиком`)) setDraft(null); }}>
        <label className="admin-field">Название<input data-field="title" onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="Кладовщик на склад запчастей" required value={draft.title} /></label>
        <label className="admin-field">Чем занимается<textarea data-field="duties" onChange={(event) => setDraft({ ...draft, duties: event.target.value })} placeholder="По строке на обязанность" rows={5} value={draft.duties} /></label>
        {!draft.duties && draft.description && <p className="admin-note">Старый текст вакансии: «{draft.description.slice(0, 200)}». Пока «Чем занимается» пусто, на сайте показывается он.</p>}
        <label className="admin-field">График<input data-field="schedule" onChange={(event) => setDraft({ ...draft, schedule: event.target.value })} placeholder="Пн–Пт 9:00–18:00" value={draft.schedule} /><span className="admin-note">Подставлено из часов склада — поправьте дни и время.</span></label>
        <fieldset className="admin-field"><legend>Зарплата, руб. ПМР</legend>
          <select data-field="salary-kind" onChange={(event) => setDraft({ ...draft, salary_kind: event.target.value as SalaryKind })} value={draft.salary_kind}>
            <option value="">Не указана</option><option value="amount">Сумма</option><option value="range">Вилка от — до</option><option value="interview">Обсуждается на собеседовании</option>
          </select>
          {(draft.salary_kind === "amount" || draft.salary_kind === "range") && <div className="admin-form-grid">
            <label className="admin-field">{draft.salary_kind === "range" ? "От" : "Сумма"}<input data-field="salary-from" inputMode="numeric" onChange={(event) => setDraft({ ...draft, salary_from: event.target.value ? Number(event.target.value.replace(/\D/g, "")) : null })} value={draft.salary_from ?? ""} /></label>
            {draft.salary_kind === "range" && <label className="admin-field">До<input data-field="salary-to" inputMode="numeric" onChange={(event) => setDraft({ ...draft, salary_to: event.target.value ? Number(event.target.value.replace(/\D/g, "")) : null })} value={draft.salary_to ?? ""} /></label>}
          </div>}
        </fieldset>
        <label className="admin-field">Требования<textarea data-field="requirements" onChange={(event) => setDraft({ ...draft, requirements: event.target.value })} rows={3} value={draft.requirements} /></label>
        <label className="admin-field">Что даём<textarea data-field="benefits" onChange={(event) => setDraft({ ...draft, benefits: event.target.value })} placeholder="Официальное оформление, обучение, обед…" rows={3} value={draft.benefits} /></label>
        <label className="admin-field">Место работы<input onChange={(event) => setDraft({ ...draft, location: event.target.value })} value={draft.location} /></label>
        <fieldset className="admin-field"><legend>Как откликнуться</legend><div className="admin-chip-row">{ways.map(([id, label]) => <label className="admin-field-check" key={id}><input checked={draft.apply_ways.includes(id)} data-way={id} onChange={(event) => setDraft({ ...draft, apply_ways: event.target.checked ? [...draft.apply_ways, id] : draft.apply_ways.filter((way) => way !== id) })} type="checkbox" />{label}</label>)}</div></fieldset>
        <SingleImageField label="Фото вакансии (необязательно)" onChange={(image) => setDraft({ ...draft, image })} preset="article" value={draft.image} />
        <label className="admin-field-check"><input checked={draft.is_open} data-field="publish" onChange={(event) => setDraft({ ...draft, is_open: event.target.checked })} type="checkbox" /> Опубликовать на сайте</label>
        {draft.is_open && missing(draft).length > 0 && <p className="admin-warning" role="status">Чтобы опубликовать, заполните: {missing(draft).join(", ")}.</p>}
        {error && <p className="admin-error" role="alert">{error}</p>}
        <div className="admin-image-actions"><button className="admin-button" data-save-vacancy disabled={busy || (draft.is_open && missing(draft).length > 0)} type="submit">{draft.is_open ? "Опубликовать" : "Сохранить черновик"}</button><button className="admin-ghost-button" onClick={() => setDraft(null)} type="button">Закрыть</button></div>
      </form>
    </RecordPanel>}

    {selected && <RecordPanel name="application" onClose={() => setSelected(null)} title={`${selected.name} · ${selected.vacancy_title}`}>
      <p>Отклик от {stamp(selected.created_at)}</p>
      <p>{selected.phone}{selected.messenger ? ` · удобно: ${selected.messenger}` : ""}</p>
      <div className="admin-image-actions"><a className="admin-ghost-button" href={`tel:${selected.phone}`}>Позвонить</a><a className="admin-ghost-button" href={`viber://chat?number=${encodeURIComponent(selected.phone)}`}>Viber</a><a className="admin-ghost-button" href={`https://wa.me/${selected.phone.replace(/\D/g, "")}`} rel="noreferrer" target="_blank">WhatsApp</a></div>
      <h3 className="text-block font-bold mt-4">Что написал кандидат</h3>
      <p className="whitespace-pre-wrap" data-application-text>{selected.about || "Кандидат ничего не написал."}</p>
      <form className="flex flex-col gap-4 mt-4" onSubmit={async (event) => { event.preventDefault(); if (await save({ action: "application", ...selected }, "Отклик сохранён")) setSelected(null); }}>
        <label className="admin-field">Статус<select onChange={(event) => setSelected({ ...selected, stage: event.target.value })} value={selected.stage}>{stages.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <label className="admin-field">Заметки<textarea onChange={(event) => setSelected({ ...selected, notes: event.target.value })} value={selected.notes} /></label>
        <label className="admin-field">Следующая задача<input onChange={(event) => setSelected({ ...selected, task: event.target.value })} value={selected.task} /></label>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <button className="admin-button" disabled={busy} type="submit">Сохранить</button>
      </form>
    </RecordPanel>}
  </div>;
}
