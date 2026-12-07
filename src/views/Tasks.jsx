import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Card, Chips, DeleteButton, Empty, Field, PageHead, Pill } from "../ui/kit.jsx";
import { BUCKETS, REPEATS, bucket, completion, repeatLabel } from "../lib/tasks.js";
import { fmtShort, todayKey } from "../lib/dates.js";

const DEFAULT_PROJECTS = ["Pessoal", "Casa", "Finanças", "Saúde", "Trabalho"];

export function useProjects() {
  const d = useData();
  return useMemo(() => {
    const set = new Set(((d.config && d.config.projects) || DEFAULT_PROJECTS));
    d.tasks.forEach(t => t.project && set.add(t.project));
    return [...set];
  }, [d.config, d.tasks]);
}

export function TaskRow({ task }) {
  const d = useData();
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
      <div className="main">
        <div className="task-title">{task.title}</div>
        <div className="muted small">
          {task.due && <span className={b === "overdue" ? "overdue" : ""}>{task.due === todayKey() ? "hoje" : fmtShort(task.due)}</span>}
          {recurring && <span> · {repeatLabel(task.repeat).toLowerCase()}</span>}
          {task.project && <span> · {task.project}</span>}
          {task.notes && <span> · {task.notes}</span>}
        </div>
      </div>
      <DeleteButton label={"Apagar " + task.title} onConfirm={() => d.remove("tasks/" + task.id)} />
    </div>
  );
}

export function TaskForm({ onDone, defaultProject }) {
  const d = useData();
  const toast = useToast();
  const projects = useProjects();
  const [f, setF] = useState({ title: "", due: todayKey(), repeat: "none", project: defaultProject || "", notes: "" });
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  return (
    <form className="f" onSubmit={async e => {
      e.preventDefault();
      if (!f.title.trim()) return toast("Escreve a tarefa.");
      const id = await d.add("tasks", { title: f.title.trim(), due: f.due || "", repeat: f.repeat, project: f.project.trim(), notes: f.notes.trim(), done: false });
      if (id) { toast("Tarefa criada."); setF(s => ({ ...s, title: "", notes: "" })); onDone && onDone() }
    }}>
      <Field label="Tarefa" wide><input type="text" maxLength={120} required value={f.title} onChange={e => set("title", e.target.value)} placeholder="ex.: pagar a prestação do terreno" /></Field>
      <div className="row">
        <Field label="Data"><input type="date" value={f.due} onChange={e => set("due", e.target.value)} /></Field>
        <Field label="Repete"><select value={f.repeat} onChange={e => set("repeat", e.target.value)}>{REPEATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Projeto"><input type="text" list="projects" maxLength={40} value={f.project} onChange={e => set("project", e.target.value)} /></Field>
      </div>
      <datalist id="projects">{projects.map(p => <option key={p} value={p} />)}</datalist>
      <Field label="Nota" wide><input type="text" maxLength={140} value={f.notes} onChange={e => set("notes", e.target.value)} /></Field>
      <div><button className="btn primary" type="submit">Criar tarefa</button></div>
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
        if (k === "done" && !showDone) return <button key={k} className="btn" onClick={() => setShowDone(true)}>Mostrar {items.length} feitas</button>;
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
