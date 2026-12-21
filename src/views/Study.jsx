import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Card, DeleteButton, Empty, Field, PageHead, Pill, Sheet, Tile, Chips } from "../ui/kit.jsx";
import { Ico } from "../ui/icons.jsx";
import { ITEM_KINDS, ITEM_STATUS, isOpen, subjectLabel, subjectStats, upcoming } from "../lib/study.js";
import { fmtShort, todayKey } from "../lib/dates.js";

const when = d => d === 0 ? "hoje" : d === 1 ? "amanhã" : d < 0 ? (d === -1 ? "ontem" : "há " + -d + " dias") : "daqui a " + d + " dias";

function ItemForm({ item, subjects, defaultSubject, onDone }) {
  const d = useData();
  const toast = useToast();
  const [f, setF] = useState(() => ({ kind: "trabalho", title: "", subjectId: defaultSubject || (subjects[0] && subjects[0].id) || "", due: "", time: "", room: "", group: "", myPart: "", weight: "", status: "todo", grade: "", notes: "", ...(item || {}) }));
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  return (
    <form className="f" onSubmit={async e => {
      e.preventDefault();
      if (!f.title.trim()) return toast("Escreva o nome.");
      if (!f.due) return toast("Escolha a data.");
      const { id, daysLeft, ...rest } = f;
      const data = { ...rest, title: f.title.trim() };
      const ok = item ? await d.patch("studyItems/" + item.id, data) : await d.add("studyItems", data);
      if (ok) { toast((item ? "Salvo: " : ITEM_KINDS[f.kind].name + " marcado: ") + data.title + ", " + fmtShort(f.due) + "."); onDone() }
    }}>
      <Chips label="Tipo" value={f.kind} onChange={v => set("kind", v)} options={Object.entries(ITEM_KINDS).map(([k, x]) => [k, x.name])} />
      <Field label="Nome"><input type="text" maxLength={100} required value={f.title} onChange={e => set("title", e.target.value)} placeholder={f.kind === "prova" ? "ex.: Teste de JavaScript" : "ex.: Landing page"} /></Field>
      <div className="row">
        <Field label="Disciplina">
          <select value={f.subjectId} onChange={e => set("subjectId", e.target.value)}>
            <option value="">Sem disciplina</option>
            {subjects.map(s => <option key={s.id} value={s.id}>{subjectLabel(s)}</option>)}
          </select>
        </Field>
        <Field label={f.kind === "prova" ? "Dia" : "Entrega"}><input type="date" required value={f.due} onChange={e => set("due", e.target.value)} /></Field>
        <Field label="Hora" hint="Opcional"><input type="time" value={f.time} onChange={e => set("time", e.target.value)} /></Field>
      </div>
      <details className="guide" open={!!item}>
        <summary>Grupo, estado e nota</summary>
        <div className="row">
          <Field label="Sala ou local"><input type="text" maxLength={60} value={f.room} onChange={e => set("room", e.target.value)} /></Field>
          <Field label="Grupo"><input type="text" maxLength={120} value={f.group} onChange={e => set("group", e.target.value)} placeholder="Nomes, separados por vírgula" /></Field>
        </div>
        <Field label="A minha parte"><input type="text" maxLength={200} value={f.myPart} onChange={e => set("myPart", e.target.value)} /></Field>
        <div className="row">
          <Field label="Estado"><select value={f.status} onChange={e => set("status", e.target.value)}>{Object.entries(ITEM_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Nota (0 a 20)"><input type="number" inputMode="decimal" min="0" max="20" step="0.1" value={f.grade} onChange={e => set("grade", e.target.value)} /></Field>
          <Field label="Peso na média" hint="1 se não souber"><input type="number" inputMode="decimal" min="0" step="0.5" value={f.weight} onChange={e => set("weight", e.target.value)} /></Field>
        </div>
        <Field label="Notas"><textarea rows={2} maxLength={500} value={f.notes} onChange={e => set("notes", e.target.value)} /></Field>
      </details>
      <button className="btn primary" type="submit">{item ? "Salvar" : "Marcar"}</button>
    </form>
  );
}

function SubjectForm({ subject, onDone }) {
  const d = useData();
  const toast = useToast();
  const [f, setF] = useState(() => ({ code: "", name: "", teacher: "", hours: "", status: "active", ...(subject || {}) }));
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  return (
    <form className="f" onSubmit={async e => {
      e.preventDefault();
      if (!f.name.trim() && !f.code.trim()) return toast("Escreva o nome da disciplina.");
      const { id, ...rest } = f;
      const data = { ...rest, name: f.name.trim(), code: f.code.trim(), materials: (subject && subject.materials) || [] };
      const ok = subject ? await d.patch("subjects/" + subject.id, data) : await d.add("subjects", data);
      if (ok) { toast((subject ? "Salvo: " : "Disciplina criada: ") + subjectLabel(data) + "."); onDone() }
    }}>
      <div className="row">
        <Field label="Código" hint="UFCD ou UC, opcional"><input type="text" maxLength={20} value={f.code} onChange={e => set("code", e.target.value)} placeholder="ex.: UFCD 5414" /></Field>
        <Field label="Nome"><input type="text" maxLength={80} value={f.name} onChange={e => set("name", e.target.value)} placeholder="ex.: Programação web" /></Field>
      </div>
      <div className="row">
        <Field label="Formador ou professor"><input type="text" maxLength={60} value={f.teacher} onChange={e => set("teacher", e.target.value)} /></Field>
        <Field label="Horas"><input type="number" inputMode="numeric" min="0" value={f.hours} onChange={e => set("hours", e.target.value)} /></Field>
        <Field label="Estado"><select value={f.status} onChange={e => set("status", e.target.value)}><option value="active">A decorrer</option><option value="done">Terminada</option></select></Field>
      </div>
      <button className="btn primary" type="submit">{subject ? "Salvar" : "Criar disciplina"}</button>
    </form>
  );
}

function Materials({ subject }) {
  const d = useData();
  const toast = useToast();
  const [m, setM] = useState("");
  const list = subject.materials || [];
  const save = materials => d.patch("subjects/" + subject.id, { materials });
  return (
    <div className="study-mats">
      {list.length ? (
        <ul className="list" aria-label={"Materiais de " + subjectLabel(subject)}>
          {list.map(x => (
            <li key={x.id} className="study-mat">
              <Ico name={x.url ? "link" : "library"} />
              <div className="main">
                {x.url ? <a href={x.url} target="_blank" rel="noreferrer">{x.title || x.url}</a> : <span>{x.title}</span>}
                {x.note && <div className="muted small">{x.note}</div>}
              </div>
              <DeleteButton label={"Apagar " + (x.title || "material")} onConfirm={() => save(list.filter(y => y.id !== x.id))} />
            </li>
          ))}
        </ul>
      ) : <p className="muted small">Sem materiais. Adicione aqui os links dos slides, do Moodle ou da pasta compartilhada, e apontamentos curtos.</p>}
      <form className="task-line" onSubmit={async e => {
        e.preventDefault();
        // one line: "Slides módulo 1 https://…" keeps the name and the link apart
        const url = (m.match(/https?:\/\/\S+/i) || [""])[0];
        const title = m.replace(url, "").replace(/\s+/g, " ").trim();
        if (!title && !url) return toast("Escreva o material ou cole o link.");
        if (await save([...list, { id: Date.now().toString(36), title: title || url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60), url, note: "" }])) setM("");
      }}>
        <input type="text" maxLength={480} value={m} onChange={e => setM(e.target.value)} placeholder="Nome, link ou os dois" aria-label="Novo material: nome, link ou os dois" />
        <button className="btn" type="submit">Juntar</button>
      </form>
    </div>
  );
}

function ItemRow({ it, subjects, onEdit, today }) {
  const d = useData();
  const toast = useToast();
  const subj = subjects.find(s => s.id === it.subjectId);
  const days = it.daysLeft ?? Math.round((new Date(it.due + "T12:00") - new Date(today + "T12:00")) / 864e5);
  const late = isOpen(it) && days < 0;
  const status = it.status || "todo";
  return (
    <div className={"task study-item" + (isOpen(it) ? "" : " done")}>
      <span className={"study-kind k-" + it.kind}>{(ITEM_KINDS[it.kind] || ITEM_KINDS.trabalho).name}</span>
      <button className="main linklike" onClick={() => onEdit(it)} aria-label={"Editar " + it.title}>
        <span className="task-title">{it.title}</span>
        <span className="muted small">
          <span className={late ? "overdue" : ""}>{fmtShort(it.due)}{it.time ? " às " + it.time : ""}{isOpen(it) ? ", " + when(days) : ""}</span>
          {subj && <span>, {subj.code || subj.name}</span>}
          {it.group && <span>, em grupo</span>}
          {it.grade !== undefined && it.grade !== "" && <span>, nota {String(it.grade).replace(".", ",")}</span>}
        </span>
      </button>
      {isOpen(it)
        ? <button className="btn small" onClick={async () => { if (await d.patch("studyItems/" + it.id, { status: "done" })) toast(it.kind === "prova" ? "Prova feita. Adicione a nota quando sair." : "Entregue: " + it.title + ".") }}>{it.kind === "prova" ? "Feita" : "Entregue"}</button>
        : <Pill tone={status === "graded" ? "good" : ""}>{ITEM_STATUS[status]}</Pill>}
    </div>
  );
}

export function Study() {
  const d = useData();
  const tk = todayKey();
  const subjects = d.subjects || [];
  const items = d.studyItems || [];
  const [sheet, setSheet] = useState(null); // {type:"item"|"subject", value?}
  const [filter, setFilter] = useState("all");
  const [showDone, setShowDone] = useState(false);
  const next = useMemo(() => upcoming(items.filter(it => filter === "all" || it.subjectId === filter), tk, 3650), [items, filter, tk]);
  const soon = next.filter(it => it.daysLeft <= 7);
  const late = next.filter(it => it.daysLeft < 0);
  const done = items.filter(it => !isOpen(it) && (filter === "all" || it.subjectId === filter)).sort((a, b) => b.due.localeCompare(a.due));
  const graded = items.filter(it => it.grade !== undefined && it.grade !== "" && !isNaN(Number(it.grade)));
  const avg = graded.length ? graded.reduce((a, it) => a + Number(it.grade), 0) / graded.length : null;
  const active = subjects.filter(s => s.status !== "done");
  const close = () => setSheet(null);

  return (
    <>
      <PageHead title="Estudos" kicker={next.length ? next.length + " por entregar" : "Tudo entregue"}>
        <span className="head-actions">
          <button className="btn primary" onClick={() => setSheet({ type: "item" })}><Ico name="plus" /> Trabalho ou prova</button>
          <button className="btn" onClick={() => setSheet({ type: "subject" })}>Disciplina</button>
        </span>
      </PageHead>

      <div className="tiles">
        <Tile label="Esta semana" value={soon.length} sub={late.length ? late.length + (late.length > 1 ? " atrasadas" : " atrasada") : soon.length ? "a próxima " + when(soon[0].daysLeft) : "nada para entregar"} tone={late.length ? "alert" : ""} />
        <Tile label="Disciplinas" value={active.length} sub={subjects.length - active.length ? (subjects.length - active.length) + " terminadas" : "em andamento"} />
        <Tile label="Média" value={avg == null ? "—" : avg.toFixed(1).replace(".", ",")} sub={graded.length ? graded.length + (graded.length > 1 ? " notas" : " nota") : "ainda sem notas"} />
      </div>

      {subjects.length > 1 && <Chips label="Disciplina" value={filter} onChange={setFilter} options={[["all", "Todas"], ...subjects.map(s => [s.id, s.code || s.name])]} />}

      <Card title="Próximas entregas e provas" aside={next.length || ""} className={late.length ? "bad-border" : ""}>
        {next.length
          ? <div className="list">{next.map(it => <ItemRow key={it.id} it={it} subjects={subjects} today={tk} onEdit={v => setSheet({ type: "item", value: v })} />)}</div>
          : <Empty>{items.length ? "Nada por entregar." : "Marca aqui os trabalhos, fichas e provas. Entram na Agenda e no Hoje, e recebe um lembrete dois dias antes e no próprio dia."}</Empty>}
      </Card>

      {subjects.filter(s => filter === "all" || s.id === filter).map(s => {
        const st = subjectStats(s, items, tk);
        return (
          <Card key={s.id} title={subjectLabel(s)} aside={s.status === "done" ? "Terminada" : st.open ? st.open + " por entregar" : ""}>
            <p className="muted small">
              {[s.teacher, s.hours && s.hours + " horas", st.avg != null && "Média " + String(st.avg).replace(".", ","), st.next && "Próxima: " + st.next.title + ", " + fmtShort(st.next.due)].filter(Boolean).join(". ") || "Sem trabalhos marcados."}
            </p>
            <Materials subject={s} />
            <div className="btn-row">
              <button className="btn small" onClick={() => setSheet({ type: "item", subject: s.id })}><Ico name="plus" /> Trabalho ou prova</button>
              <button className="btn small ghost" onClick={() => setSheet({ type: "subject", value: s })}><Ico name="edit" /> Editar</button>
              <DeleteButton label={"Apagar " + subjectLabel(s)} onConfirm={async () => {
                for (const it of items.filter(x => x.subjectId === s.id)) await d.patch("studyItems/" + it.id, { subjectId: "" });
                await d.remove("subjects/" + s.id);
              }} />
            </div>
          </Card>
        );
      })}

      {!subjects.length && <Empty>Crie as disciplinas (uma UFCD, uma UC ou uma matéria) para juntar os materiais e ver a média de cada uma.</Empty>}

      {done.length > 0 && (showDone
        ? <Card title="Entregues e avaliados" aside={done.length}>
            <div className="list">{done.map(it => (
              <div key={it.id} className="study-done-row">
                <ItemRow it={it} subjects={subjects} today={tk} onEdit={v => setSheet({ type: "item", value: v })} />
                <DeleteButton label={"Apagar " + it.title} onConfirm={() => d.remove("studyItems/" + it.id)} />
              </div>
            ))}</div>
          </Card>
        : <button className="btn" onClick={() => setShowDone(true)}>Mostrar {done.length} entregues</button>)}

      <Sheet open={!!sheet} onClose={close} focusFirst title={sheet && sheet.type === "subject" ? (sheet.value ? "Editar disciplina" : "Nova disciplina") : (sheet && sheet.value ? "Editar" : "Trabalho ou prova")}>
        {sheet && sheet.type === "subject" && <SubjectForm subject={sheet.value} onDone={close} />}
        {sheet && sheet.type === "item" && (
          <>
            <ItemForm item={sheet.value} subjects={subjects} defaultSubject={sheet.subject} onDone={close} />
            {sheet.value && <div className="btn-row"><DeleteButton label={"Apagar " + sheet.value.title} onConfirm={async () => { await d.remove("studyItems/" + sheet.value.id); close() }} /></div>}
          </>
        )}
      </Sheet>
    </>
  );
}
