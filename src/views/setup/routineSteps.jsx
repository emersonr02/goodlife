// Setup steps for the routine: wake-up and sleep, work, extra commitments, gym time, weekend,
// and a preview of the generated day before saving.
import { useMemo, useState } from "react";
import { ChoiceCards, ChipSelect, DayStrip, Switch } from "../../ui/controls.jsx";
import { generateRoutine } from "../../lib/routineGen.js";
import { bedtimeFor } from "../../lib/body.js";
import { routinePeriods } from "../../lib/routine.js";
import { fmtDate } from "../../lib/dates.js";
import { num1 } from "../../lib/format.js";

const toMin = hm => { const [h, m] = String(hm || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0) };
const dur = b => (toMin(b.end) - toMin(b.start) + 1440) % 1440;

/** Reads the answers back from a saved routine, so redoing it starts from what is there. */
export function routineAnswersFromDoc(doc) {
  const def = { wake: "07:00", sleepHours: 7.5, weekendWake: "09:00", work: { label: "Trabalho", start: "09:00", end: "18:00", place: "" }, commute: 20, extra: null, evening: null, gym: { when: "after", minutes: 60 }, project: "" };
  const periods = routinePeriods(doc);
  if (!periods.length) return def;
  const p = periods[0];
  const wd = (p.blocks && p.blocks.weekday) || [];
  if (!wd.length) return def;
  const sleep = wd.find(b => /dormir/i.test(b.label));
  const wake = sleep ? sleep.end : def.wake;
  const sleepHours = sleep ? Math.max(5, Math.round(((dur(sleep) - 15) / 60) * 4) / 4) : def.sleepHours;
  const work = wd.find(b => b.kind === "work");
  const go = wd.find(b => /^ir para/i.test(b.label));
  const workEnd = work ? toMin(work.end) : 0;
  const interns = wd.filter(b => b.kind === "intern");
  const extraB = interns.find(b => toMin(b.start) >= workEnd - 5 && toMin(b.start) < 20 * 60);
  const eveningB = interns.find(b => b !== extraB && toMin(b.start) >= 20 * 60);
  const gymB = wd.find(b => b.kind === "gym");
  const sat = ((p.blocks && p.blocks.saturday) || [])[0];
  const proj = ((p.blocks && p.blocks.saturday) || []).find(b => /projeto pessoal/i.test(b.label));
  const until = p.validUntil || (doc && doc.validUntil) || "";
  return {
    wake, sleepHours,
    weekendWake: sat ? sat.start : def.weekendWake,
    work: work ? { label: work.label, start: work.start, end: work.end, place: go ? go.label.replace(/^ir para\s*/i, "") : "" } : null,
    commute: go ? dur(go) : work ? def.commute : 0,
    extra: extraB ? { label: extraB.label, start: extraB.start, end: extraB.end, until } : null,
    evening: eveningB ? { label: eveningB.label.replace(/\s*\(m[aá]x\.[^)]*\)/i, ""), minutes: dur(eveningB), keepAfter: false } : null,
    gym: gymB ? { when: work && toMin(gymB.start) < toMin(work.start) ? "morning" : toMin(gymB.start) >= 19 * 60 + 30 && !extraB ? "evening" : "after", minutes: dur(gymB) || 60 } : { when: "none", minutes: 60 },
    project: proj ? (proj.label.match(/\((.*)\)/) || [])[1] || "" : ""
  };
}

function WakeBody({ a, set }) {
  const r = a.routine;
  return (
    <>
      <input className="time-big" type="time" value={r.wake} onChange={e => set("routine.wake", e.target.value)} aria-label="Hora de acordar" />
      <p className="field-lbl">Quantas horas queres dormir?</p>
      <ChipSelect label="Horas de sono" value={Number(r.sleepHours)} onChange={v => set("routine.sleepHours", v)} options={[[6.5, "6,5 h"], [7, "7 h"], [7.5, "7,5 h"], [8, "8 h"], [8.5, "8,5 h"], [9, "9 h"]]} />
      <p className="callout sleep">Para dormires <b>{num1(r.sleepHours)} h</b> e acordares às <b>{r.wake}</b>, deitas-te às <b>{bedtimeFor(r.wake, Number(r.sleepHours))}</b>. Conto 15 minutos para adormecer.</p>
      <p className="field-lbl">E ao fim de semana, a que horas acordas?</p>
      <input className="time-big" type="time" value={r.weekendWake} onChange={e => set("routine.weekendWake", e.target.value)} aria-label="Hora de acordar ao fim de semana" />
    </>
  );
}

function WorkBody({ a, set }) {
  const r = a.routine;
  const mode = r.work ? (Number(r.commute) > 0 ? "out" : "remote") : "none";
  return (
    <>
      <ChoiceCards label="Trabalho" columns={1} value={mode} onChange={v => {
        if (v === "none") set("routine.work", null);
        else { set("routine.work", r.work || { label: "Trabalho", start: "09:00", end: "18:00", place: "" }); set("routine.commute", v === "remote" ? 0 : Number(r.commute) || 20) }
      }} options={[
        { id: "out", title: "Trabalho ou estudo fora", icon: "work" },
        { id: "remote", title: "Trabalho a partir de casa", icon: "home" },
        { id: "none", title: "Não tenho horário fixo", icon: "free" }
      ]} />
      {r.work && (
        <>
          <div className="pair">
            <label>Entrada<input className="time-big" type="time" value={r.work.start} onChange={e => set("routine.work.start", e.target.value)} /></label>
            <label>Saída<input className="time-big" type="time" value={r.work.end} onChange={e => set("routine.work.end", e.target.value)} /></label>
          </div>
          <label className="fld">Como lhe chamas<input type="text" maxLength={40} value={r.work.label} onChange={e => set("routine.work.label", e.target.value)} placeholder="ex.: Trabalho" /></label>
          {mode === "out" && (
            <>
              <p className="field-lbl">Quanto tempo demoras a chegar?</p>
              <ChipSelect label="Deslocação" small value={Number(r.commute)} onChange={v => set("routine.commute", v)} options={[[10, "10 min"], [15, "15 min"], [20, "20 min"], [30, "30 min"], [45, "45 min"], [60, "1 hora"]]} />
            </>
          )}
        </>
      )}
    </>
  );
}

function ExtraBody({ a, set }) {
  const r = a.routine;
  return (
    <>
      <Switch label="Tenho outro compromisso depois do trabalho" desc="Estágio, aulas, um segundo trabalho…" checked={!!r.extra} onChange={on => set("routine.extra", on ? { label: "Estágio", start: (r.work && r.work.end) || "18:00", end: "19:30", until: "" } : null)} />
      {r.extra && (
        <>
          <label className="fld">Nome<input type="text" maxLength={40} value={r.extra.label} onChange={e => set("routine.extra.label", e.target.value)} /></label>
          <div className="pair">
            <label>Começa<input className="time-big" type="time" value={r.extra.start} onChange={e => set("routine.extra.start", e.target.value)} /></label>
            <label>Acaba<input className="time-big" type="time" value={r.extra.end} onChange={e => set("routine.extra.end", e.target.value)} /></label>
          </div>
          <label className="fld">Até quando? <input type="date" value={r.extra.until || ""} onChange={e => set("routine.extra.until", e.target.value)} /><span className="hint">Deixa em branco se não tem fim. Com data, a rotina muda sozinha nesse dia.</span></label>
        </>
      )}
      <Switch label="Levo tarefas para fazer à noite" checked={!!r.evening} onChange={on => set("routine.evening", on ? { label: r.extra ? "Tarefas do " + r.extra.label.toLowerCase() : "Tarefas", minutes: 60, keepAfter: false } : null)} />
      {r.evening && (
        <>
          <label className="fld">Nome<input type="text" maxLength={40} value={r.evening.label} onChange={e => set("routine.evening.label", e.target.value)} /></label>
          <ChipSelect label="Tempo à noite" small value={Number(r.evening.minutes)} onChange={v => set("routine.evening.minutes", v)} options={[[30, "30 min"], [60, "1 hora"], [90, "1h30"], [120, "2 horas"]]} />
          <p className="muted small">Se não couber antes da hora de deitar, encurto o bloco. O sono vem primeiro.</p>
        </>
      )}
    </>
  );
}

function GymTimeBody({ a, set }) {
  const r = a.routine;
  return <ChoiceCards label="Quando treinas" columns={1} tone="train" value={(r.gym && r.gym.when) || "after"} onChange={v => set("routine.gym", { ...(r.gym || {}), when: v })}
    options={[
      { id: "morning", title: "De manhã, antes de sair", icon: "sunrise" },
      { id: "after", title: "Logo a seguir ao trabalho", icon: "training" },
      { id: "evening", title: "À noite, depois de jantar", icon: "sleep" },
      { id: "none", title: "Não treino durante a semana", icon: "free" }
    ]} />;
}

function WeekendBody({ a, set }) {
  return (
    <>
      <input className="text-big" type="text" maxLength={50} value={a.routine.project || ""} onChange={e => set("routine.project", e.target.value)} placeholder="ex.: a minha app, impressão 3D" aria-label="Projeto pessoal" />
      <p className="muted small">Fica com um bloco de 2 horas no sábado de manhã. Deixa em branco se preferires tempo livre.</p>
    </>
  );
}

const DAY_TABS = [["weekday", "Dias úteis"], ["saturday", "Sábado"], ["sunday", "Domingo"]];

function PreviewBody({ a }) {
  const r = useMemo(() => generateRoutine(a.routine), [a.routine]);
  const [pi, setPi] = useState(0);
  const [day, setDay] = useState("weekday");
  const p = r.periods[Math.min(pi, r.periods.length - 1)];
  const blocks = p.blocks[day] || [];
  return (
    <>
      {r.periods.length > 1 && (
        <ChipSelect label="Período" small value={pi} onChange={setPi} options={r.periods.map((x, k) => [k, x.validUntil ? "Até " + fmtDate(x.validUntil) : "Depois"])} />
      )}
      <ChipSelect label="Dia" small value={day} onChange={setDay} options={DAY_TABS} />
      <DayStrip blocks={blocks} />
      <div className="blocks">
        {blocks.map((b, k) => <div key={k} className={"blk " + (b.kind || "")}><span className="t num">{b.start}–{b.end}</span><span>{b.label}</span></div>)}
      </div>
    </>
  );
}

export const routineSteps = [
  { id: "wake", title: "A que horas acordas nos dias úteis?", Body: WakeBody },
  { id: "work", title: "Como é o teu dia de trabalho?", Body: WorkBody },
  { id: "extra", title: "E depois do trabalho?", hint: "Compromissos fixos e tarefas que levas para casa.", Body: ExtraBody, when: a => !!a.routine.work },
  { id: "gym-time", title: "Quando treinas?", Body: GymTimeBody },
  { id: "weekend", title: "Tens um projeto pessoal para o fim de semana?", Body: WeekendBody },
  { id: "routine-preview", title: "A tua semana", hint: "Gerada a partir das tuas respostas. Depois podes afinar cada bloco em Rotina.", Body: PreviewBody, cta: "Fica assim" }
];
