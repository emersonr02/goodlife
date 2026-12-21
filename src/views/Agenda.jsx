import { EditSheet } from "../ui/RecordEditor.jsx";
import { ClashResolver, gymClashes } from "../ui/ClashResolver.jsx";
import { BlockEdit } from "../ui/BlockEdit.jsx";
import { TASK_FIELDS } from "./Tasks.jsx";
import { useMemo, useRef, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Ico } from "../ui/icons.jsx";
import { Sheet } from "../ui/kit.jsx";
import { WEEKDAYS_SHORT, WEEKDAYS_LONG, MONTHS, todayKey, mondayOf, shiftDay, parseDay, fmtShort } from "../lib/dates.js";
import { dayAgenda, weekLoad, toMin, toHM } from "../lib/agenda.js";
import { buildICS } from "../lib/ics.js";
import { planSync, sourcesOf, localEvent } from "../lib/calendarSync.js";
import { applyPlan } from "../data/calendarSources.js";
import { saveTextFile } from "../native/files.js";
import { CalendarLinks } from "./calendars.jsx";
import "./agenda.css";

const span = m => (m >= 60 ? Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) : "") : m + " min");
const BLOCK_NAME = { work: "Trabalho", intern: "Estágio", gym: "Treino", rest: "Descanso", free: "Livre", home: "Casa" };

function WeekRow({ load, day, today, onPick }) {
  const max = Math.max(240, ...load.map(x => x.busy));
  return (
    <div className="ag-week" role="tablist" aria-label="Dias da semana">
      {load.map(x => {
        const dt = parseDay(x.day);
        return (
          <button key={x.day} type="button" role="tab" aria-selected={x.day === day} className={"ag-day" + (x.day === day ? " on" : "") + (x.day === today ? " today" : "")} onClick={() => onPick(x.day)}>
            <span className="wd">{WEEKDAYS_SHORT[dt.getDay()]}</span>
            <span className="n num">{dt.getDate()}</span>
            <span className="load" aria-hidden="true"><i style={{ height: Math.round((x.busy / max) * 100) + "%" }} /></span>
            <span className="sr-only">{x.events ? x.events + " compromissos" : "sem compromissos"}{x.clashes ? ", com conflito" : ""}</span>
            {x.clashes > 0 && <span className="clash-dot" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

function Timeline({ ag, isToday, onMove, onDone, onEdit, onBlock }) {
  const nowMin = isToday ? new Date().getHours() * 60 + new Date().getMinutes() : null;
  const clashOf = new Map(ag.clashes.filter(c => c.kind === "gym" || c.kind === "sleep").map(c => [c.item.kind + c.item.id, c]));
  const rows = [
    ...ag.items.map(i => ({ ...i, row: i.hard ? i.kind : "block" })),
    ...ag.gaps.filter(f => f.endMin - f.startMin >= 45).map(f => ({ row: "free", startMin: f.startMin, endMin: f.endMin, start: toHM(f.startMin), end: toHM(f.endMin) }))
  ].sort((a, b) => a.startMin - b.startMin || (a.row === "free" ? 1 : -1));
  return (
    <ol className="tl">
      {/* the wake-up line only when no block already starts at that time */}
      {!rows.some(r => r.start === ag.wake) && <li className="tl-edge"><span className="t num">{ag.wake}</span><span>Acordar</span></li>}
      {rows.map((r, i) => {
        const past = nowMin != null && r.endMin <= nowMin;
        const now = nowMin != null && r.startMin <= nowMin && nowMin < r.endMin;
        const c = r.row !== "free" && r.row !== "block" ? clashOf.get(r.kind + r.id) : null;
        if (r.row === "free") return (
          <li key={"f" + i} className={"tl-row free" + (past ? " past" : "")}>
            <span className="t num">{r.start}</span>
            <span className="what">Livre durante {span(r.endMin - r.startMin)}</span>
          </li>
        );
        if (r.row === "block") return (
          <li key={"b" + i} className={"tl-row block k-" + (r.block || "home") + (past ? " past" : "") + (now ? " now" : "")}>
            <span className="t num">{r.start}<span>{r.end}</span></span>
            <span className="what"><button type="button" className="linkrow tl-title" onClick={() => onBlock && onBlock(r)}>{r.label}</button><span>{r.moved ? "Ajustado neste dia" : BLOCK_NAME[r.block] ? "Rotina" : ""}</span></span>
          </li>
        );
        return (
          <li key={r.kind + r.id} className={"tl-row hard " + r.kind + (past ? " past" : "") + (now ? " now" : "") + (c ? " clash" : "")}>
            <span className="t num">{r.start}<span>{r.end}</span></span>
            <span className="what">
              {(r.kind === "task" || r.sourceId === "goodlife") ? <button type="button" className="linkrow tl-title" onClick={() => onEdit(r)}>{r.title}</button> : r.title}
              <span>{[r.location, r.kind === "task" ? "Tarefa" : r.sourceId === "goodlife" ? "" : r.calendar || r.sourceName].filter(Boolean).join(", ")}</span>
              {c && <span className="clash-text">{c.kind === "gym" ? (c.move ? "Coincide com o treino" : "Coincide com o treino e hoje não há outro espaço") : "Acaba depois da hora de deitar (" + c.block.start + ")"}</span>}
            </span>
            {c && c.kind === "gym" && <button type="button" className="btn small" onClick={() => onMove(c)}>Resolver</button>}
            {!c && r.kind === "task" && <button type="button" className="tl-check" aria-label={"Feita: " + r.title} onClick={() => onDone(r.task)}><Ico name="check" size={18} /></button>}
          </li>
        );
      })}
      <li className="tl-edge"><span className="t num">{ag.bed}</span><span>Deitar</span></li>
    </ol>
  );
}

function NewEvent({ open, onClose, day, onClash }) {
  const d = useData();
  const toast = useToast();
  const [f, setF] = useState({ title: "", day, time: "18:00", minutes: 60, location: "" });
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  async function save(e) {
    e.preventDefault();
    if (!f.title.trim()) return;
    const id = d.newId("events"), ev = localEvent({ ...f, title: f.title.trim() });
    if (await d.save("events/" + id, ev)) {
      toast("Compromisso marcado: " + f.title.trim() + ", " + fmtShort(f.day) + " às " + f.time + ".");
      const { clashes } = gymClashes(d, f.day, id, [{ id, ...ev }]);
      onClose();
      if (clashes[0] && onClash) onClash(clashes[0], f.day);
    }
  }
  return (
    <Sheet open={open} onClose={onClose} title="Novo compromisso" focusFirst>
      <form className="f" onSubmit={save}>
        <label className="fld">O quê<input value={f.title} onChange={e => set("title", e.target.value)} placeholder="Dentista, jantar, reunião…" required /></label>
        <div className="row">
          <label className="fld">Dia<input type="date" value={f.day} onChange={e => set("day", e.target.value)} required /></label>
          <label className="fld">Hora<input type="time" value={f.time} onChange={e => set("time", e.target.value)} required /></label>
        </div>
        <div className="fld" role="group" aria-label="Duração">Duração
          <div className="chipset small">
            {[30, 60, 90, 120, 180].map(m => <button key={m} type="button" aria-pressed={f.minutes === m} onClick={() => set("minutes", m)}>{span(m)}</button>)}
          </div>
        </div>
        <label className="fld">Onde (opcional)<input value={f.location} onChange={e => set("location", e.target.value)} /></label>
        <button className="btn primary lg" type="submit">Marcar</button>
      </form>
    </Sheet>
  );
}

export function Agenda() {
  const [editTask, setEditTask] = useState(null);
  const [editEv, setEditEv] = useState(null);
  const d = useData();
  const toast = useToast();
  const tk = todayKey();
  const [week, setWeek] = useState(() => mondayOf(parseDay(tk)));
  const [day, setDay] = useState(tk);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState("");
  const fileRef = useRef(null);
  const ctx = { routine: d.routine, events: d.events, tasks: d.tasks, config: d.config || {} };
  const load = useMemo(() => weekLoad(ctx, week, 7), [d.routine, d.events, d.tasks, week]);
  const ag = useMemo(() => dayAgenda(ctx, day, day === tk ? new Date() : null), [d.routine, d.events, d.tasks, day]);
  const sources = useMemo(() => sourcesOf(d.events, tk).filter(s => s.kind === "ics"), [d.events, tk]);
  const dt = parseDay(day);
  const end = parseDay(shiftDay(week, 6));

  function goWeek(delta) {
    const w = shiftDay(week, 7 * delta);
    setWeek(w);
    setDay(w <= tk && tk <= shiftDay(w, 6) ? tk : w);
  }

  const [resolve, setResolve] = useState(null);
  const [editBlock, setEditBlock] = useState(null);
  function onMove(c) { setResolve(c) }

  async function onDone(t) {
    const { completion } = await import("../lib/tasks.js");
    if (await d.patch("tasks/" + t.id, completion(t, day))) toast("Tarefa feita.");
  }

  async function importFile(file) {
    if (!file) return;
    setBusy("Lendo o calendário…");
    try {
      const text = await file.text();
      const { readICS } = await import("../lib/icsRead.js");
      const parsed = await readICS(text, { from: shiftDay(tk, -7), to: shiftDay(tk, 120) });
      if (!parsed.events.length) { toast("O arquivo não tem eventos entre a semana passada e os próximos 4 meses."); setBusy(""); return }
      const name = parsed.name || file.name.replace(/\.ics$/i, "");
      const source = { id: "ics-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40), name, kind: "ics" };
      const plan = planSync(d.events, source, parsed.events);
      setBusy("A salvar " + plan.put.length + " eventos…");
      if (await applyPlan(d, plan)) toast(name + ": " + plan.put.length + " eventos na agenda.");
    } catch (_) { toast("Não foi possível ler esse arquivo. Confirme que é um .ics.") }
    setBusy("");
    if (fileRef.current) fileRef.current.value = "";
  }

  async function removeSource(s) {
    setBusy("Removendo…");
    if (await applyPlan(d, planSync(d.events, s, []))) toast(s.name + " removido da agenda.");
    setBusy("");
  }

  async function exportIcs() {
    const text = buildICS({ routine: d.routine, config: d.config || {}, tasks: d.tasks, events: d.events.filter(e => e.sourceId === "goodlife" || e.sourceId === "study") });
    const how = await saveTextFile("goodlife.ics", text, "text/calendar");
    if (how) toast(how === "shared" ? "Escolha o app de calendário para abrir o arquivo." : "Arquivo goodlife.ics transferido. Abra no seu calendário.");
  }

  return (
    <div className="agenda-view">
      <div className="ag-head">
        <div>
          <span className="wd">{WEEKDAYS_LONG[dt.getDay()]}</span>
          <h1>{dt.getDate()} {MONTHS[dt.getMonth()]}</h1>
        </div>
        <button type="button" className="btn primary" onClick={() => setAdding(true)}><Ico name="plus" size={18} /> Compromisso</button>
      </div>

      <div className="ag-weeknav">
        <button type="button" className="icon-btn" aria-label="Semana anterior" onClick={() => goWeek(-1)}><Ico name="back" size={20} /></button>
        <span>{parseDay(week).getDate()} {MONTHS[parseDay(week).getMonth()].slice(0, 3)} a {end.getDate()} {MONTHS[end.getMonth()].slice(0, 3)}</span>
        <button type="button" className="icon-btn" aria-label="Semana seguinte" onClick={() => goWeek(1)}><Ico name="next" size={20} /></button>
      </div>
      <WeekRow load={load} day={day} today={tk} onPick={setDay} />
      <p className="muted small ag-hint">A barra de cada dia mostra o tempo ocupado com compromissos.</p>

      {ag.allDay.length > 0 && <div className="ag-allday">{ag.allDay.map(e => <span key={e.id} className="pill">{e.title}</span>)}</div>}
      <Timeline ag={ag} isToday={day === tk} onMove={onMove} onDone={onDone} onBlock={r => setEditBlock({ label: r.label, start: r.start, end: r.end, kind: r.block })} onEdit={r => r.kind === "task" ? setEditTask(r.task) : setEditEv(d.events.find(e => e.id === r.id) || null)} />
      <EditSheet item={editTask} title="Editar tarefa" onClose={() => setEditTask(null)} path={t => "tasks/" + t.id} fields={TASK_FIELDS} deleteText="Apagar tarefa" />
      <EditSheet item={editEv && { ...editEv, day: editEv.start.slice(0, 10), time: editEv.start.slice(11, 16), minutes: Math.max(5, Math.round((new Date(editEv.end) - new Date(editEv.start)) / 60000)) || 60 }} title="Editar compromisso" onClose={() => setEditEv(null)} path={e => "events/" + e.id} deleteText="Apagar compromisso" fields={[
        { k: "title", label: "O quê", required: true },
        { k: "day", label: "Dia", type: "date", required: true },
        { k: "time", label: "Hora", type: "time", required: true },
        { k: "minutes", label: "Duração (min)", type: "number", step: "5" },
        { k: "location", label: "Onde" }
      ]} transform={p => { const { day, time, minutes, ...rest } = p; const ev = localEvent({ title: rest.title, day, time, minutes, location: rest.location || "" }); return { title: ev.title, start: ev.start, end: ev.end, location: ev.location } }} />

      <section className="card ag-cals">
        <h2>Calendários</h2>
        <p className="muted">A Avida junta os seus compromissos à rotina para avisar quando um choca com o treino e encontrar espaço para as tarefas.</p>
        <CalendarLinks onBusy={setBusy} />
        {sources.length > 0 && (
          <ul className="src-list">
            {sources.map(s => (
              <li key={s.id}>
                <Ico name="event" size={20} />
                <span><b>{s.name}</b><span>{s.count === 1 ? "1 evento futuro" : s.count + " eventos futuros"}</span></span>
                <button type="button" className="btn ghost small" onClick={() => removeSource(s)} disabled={!!busy}>Remover</button>
              </li>
            ))}
          </ul>
        )}
        <div className="ag-io">
          <label className="btn soft">
            <Ico name="upload" size={18} /> Importar arquivo .ics
            <input ref={fileRef} type="file" accept=".ics,text/calendar" className="sr-only" onChange={e => importFile(e.target.files && e.target.files[0])} />
          </label>
          <button type="button" className="btn soft" onClick={exportIcs}><Ico name="download" size={18} /> Levar a Avida para o calendário</button>
        </div>
        <p className="muted small">O arquivo exportado tem a rotina, os pagamentos fixos e as tarefas com data. Abra no Google Calendar, Outlook ou Calendário do iPhone.</p>
        {busy && <p className="ag-busy" role="status">{busy}</p>}
      </section>

      <NewEvent key={day + adding} open={adding} onClose={() => setAdding(false)} day={day} onClash={(c, dd) => setResolve({ ...c, day: dd })} />
      {editBlock && <BlockEdit block={editBlock} day={day} onClose={() => setEditBlock(null)} />}
      <ClashResolver open={!!resolve} clash={resolve} day={(resolve && resolve.day) || day} onClose={() => setResolve(null)} />
    </div>
  );
}
