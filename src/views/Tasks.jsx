import { EditSheet } from "../ui/RecordEditor.jsx";
import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Card, Chips, DeleteButton, Empty, Field, PageHead, Pill } from "../ui/kit.jsx";
import { BUCKETS, REPEATS, bucket, completion, repeatLabel } from "../lib/tasks.js";
import { fmtShort, todayKey } from "../lib/dates.js";
import { parseCommand } from "../lib/nlp.js";
import { billForTask } from "../lib/bills.js";

const DEFAULT_PROJECTS = ["Pessoal", "Casa", "Finanças", "Saúde", "Trabalho"];

export function useProjects() {
  const d = useData();
  return useMemo(() => {
    const set = new Set(((d.config && d.config.projects) || DEFAULT_PROJECTS));
    d.tasks.forEach(t => t.project && set.add(t.project));
    return [...set];
  }, [d.config, d.tasks]);
}

export const TASK_FIELDS = [
  { k: "title", label: "Tarefa", required: true },
  { k: "due", label: "Dia", type: "date" },
  { k: "time", label: "Hora", type: "time" },
  { k: "minutes", label: "Duração (min)", type: "number", step: "5" },
  { k: "repeat", label: "Repete", type: "select", options: REPEATS },
  { k: "project", label: "Projeto" },
  { k: "notes", label: "Notas", type: "textarea" }
];

export function TaskRow({ task }) {
  const d = useData();
  const [edit, setEdit] = useState(null);
  const toast = useToast();
  const b = bucket(task);
  const recurring = task.repeat && task.repeat !== "none";
  async function toggle() {
    if (task.done) { await d.patch("tasks/" + task.id, { done: false, doneAt: null }); return }
    const upd = completion(task);
    if (await d.patch("tasks/" + task.id, upd)) toast(recurring ? "Feito. Próxima: " + fmtShort(upd.due) + "." : "Tarefa concluída.");
  }
  return (
    <div className={"task" + (task.done ? " done" : "")}>
      <button className="taskbox" aria-pressed={!!task.done} aria-label={task.done ? "Marcar como por fazer" : "Concluir " + task.title} onClick={toggle} />
      <button type="button" className="main linkrow" onClick={() => setEdit(task)}>
        <div className="task-title">{task.title}</div>
        <div className="muted small">
          {task.due && <span className={b === "overdue" ? "overdue" : ""}>{task.due === todayKey() ? "hoje" : fmtShort(task.due)}{task.time ? " às " + task.time : ""}</span>}
          {recurring && <span>, {repeatLabel(task.repeat).toLowerCase()}</span>}
          {task.project && <span>, {task.project}</span>}
          {task.notes && <span>, {task.notes}</span>}
        </div>
        {!task.done && billForTask(task, d.config) && <div className="muted small bill-note">Esta conta já está em Contas do mês, que te lembra dela. Podes apagar esta tarefa.</div>}
      </button>
      <DeleteButton label={"Apagar " + task.title} onConfirm={() => d.remove("tasks/" + task.id)} />
      <EditSheet item={edit} title="Editar tarefa" onClose={() => setEdit(null)} path={t => "tasks/" + t.id} fields={TASK_FIELDS} deleteText="Apagar tarefa" />
    </div>
  );
}

/** What a typed line means as a task: "sexta às 10h ligar ao banco" -> title, day, time. */
function readLine(text) {
  const r = parseCommand(text);
  if (!r || (r.kind !== "task" && r.kind !== "event")) return { title: String(text || "").trim() };
  return { title: r.title || String(text).trim(), due: r.due || "", time: r.time || "", minutes: r.minutes || 0, repeat: r.repeat || "" };
}

export function TaskForm({ onDone, defaultProject }) {
  const d = useData();
  const toast = useToast();
  const projects = useProjects();
  const blank = { line: "", due: "", time: "", repeat: "", project: defaultProject || "", notes: "" };
  const [f, setF] = useState(blank);
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  const read = readLine(f.line);
  const due = f.due || read.due || todayKey();
  const time = f.time || read.time || "";
  const repeat = f.repeat || read.repeat || "none";
  const hint = f.line.trim() ? [(due === todayKey() ? "Hoje" : fmtShort(due)) + (time ? " às " + time : ""), repeat !== "none" && repeatLabel(repeat).toLowerCase()].filter(Boolean).join(", ") : "";
  return (
    <form className="f" onSubmit={async e => {
      e.preventDefault();
      if (!read.title) return toast("Escreve a tarefa.");
      const task = { title: read.title, due, repeat, project: f.project.trim(), notes: f.notes.trim(), done: false };
      if (time) { task.time = time; task.minutes = read.minutes || 30 }
      const id = await d.add("tasks", task);
      if (id) { toast("Tarefa criada: " + read.title + ", " + hint.charAt(0).toLowerCase() + hint.slice(1) + "."); setF({ ...blank, project: f.project }); onDone && onDone() }
    }}>
      <div className="task-line">
        <input type="text" maxLength={140} required value={f.line} onChange={e => set("line", e.target.value)} placeholder="ex.: sexta às 10h ligar ao banco" aria-label="Nova tarefa" aria-describedby="task-hint" />
        <button className="btn primary" type="submit">Criar</button>
      </div>
      <p id="task-hint" className="muted small task-hint" aria-live="polite">{hint ? read.title + ": " + hint : "Escreve a tarefa com o dia e a hora, se tiver."}</p>
      <details className="guide">
        <summary>Mais opções</summary>
        <div className="row">
          <Field label="Data"><input type="date" value={f.due || due} onChange={e => set("due", e.target.value)} /></Field>
          <Field label="Hora"><input type="time" value={f.time || time} onChange={e => set("time", e.target.value)} /></Field>
          <Field label="Repete"><select value={repeat} onChange={e => set("repeat", e.target.value)}>{REPEATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        </div>
        <div className="row">
          <Field label="Projeto"><input type="text" list="projects" maxLength={40} value={f.project} onChange={e => set("project", e.target.value)} /></Field>
          <Field label="Nota"><input type="text" maxLength={140} value={f.notes} onChange={e => set("notes", e.target.value)} /></Field>
        </div>
        <datalist id="projects">{projects.map(p => <option key={p} value={p} />)}</datalist>
      </details>
    </form>
  );
}

export function Tasks() {
  const d = useData();
  const projects = useProjects();
  const [project, setProject] = useState("all");
  const [showDone, setShowDone] = useState(false);
  const list = d.tasks.filter(t => project === "all" || t.project === project);
  const groups = BUCKETS.map(([k, l]) => [k, l, list.filter(t => bucket(t) === k).sort((a, b) => (a.due || "9").localeCompare(b.due || "9"))]);
  const open = list.filter(t => !t.done).length;
  return (
    <>
      <PageHead title="Tarefas" kicker={open + " por fazer"} />
      <Card title="Nova tarefa"><TaskForm defaultProject={project === "all" ? "" : project} /></Card>
      <Chips label="Projeto" value={project} onChange={setProject} options={[["all", "Todas"], ...projects.filter(p => d.tasks.some(t => t.project === p)).map(p => [p, p])]} />
      {!list.length && <Empty>Sem tarefas. As recorrentes (por exemplo pagar a prestação todos os dias 10) avançam sozinhas para a próxima data quando as concluis.</Empty>}
      {groups.map(([k, l, items]) => {
        if (!items.length) return null;
        if (k === "done" && !showDone) return <button key={k} className="btn" onClick={() => setShowDone(true)}>{items.length === 1 ? "Mostrar a tarefa feita" : "Mostrar " + items.length + " feitas"}</button>;
        return (
          <Card key={k} title={l} aside={items.length} className={k === "overdue" ? "bad-border" : ""}>
            <div className="list">{items.map(t => <TaskRow key={t.id} task={t} />)}</div>
          </Card>
        );
      })}
      <p className="muted small">Projetos sugeridos: {projects.map(p => <Pill key={p}>{p}</Pill>)}</p>
    </>
  );
}
