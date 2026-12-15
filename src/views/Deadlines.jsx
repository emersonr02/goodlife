import { useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Card, DeleteBlock, DeleteButton, Empty, Field, NumInput, PageHead, Sheet } from "../ui/kit.jsx";
import { ChipSelect } from "../ui/controls.jsx";
import { Ico } from "../ui/icons.jsx";
import { KINDS, PRESETS, activeDeadlines, afterDone, dueSoon, kindLabel, statusOf, whenText } from "../lib/deadlines.js";
import { parseDay, todayKey } from "../lib/dates.js";
import { toNum } from "../lib/format.js";

const ICON = { doc: "doc", car: "car", health: "heart", home: "home", contract: "receipt", other: "deadline" };
const fmt = day => parseDay(day).toLocaleDateString("pt-PT", { day: "numeric", month: "short", year: "numeric" });
const EVERY = [[0, "Só uma vez"], [3, "3 meses"], [6, "6 meses"], [12, "Todos os anos"], [24, "2 anos"]];

function DeadlineForm({ item, onDone }) {
  const d = useData();
  const toast = useToast();
  const [x, setX] = useState(() => item ? { ...item, months: Number(item.months) || 0 } : { kind: "doc", title: "", due: "", months: 0, note: "", km: "" });
  const set = (k, v) => setX(s => ({ ...s, [k]: v }));
  async function save() {
    if (!x.title.trim() || !x.due) return toast("Indica o que é e a data.");
    const { id, st, ...rest } = x;
    const doc = { ...rest, title: x.title.trim(), months: Number(x.months) || 0, km: toNum(x.km) || null, done: false };
    if (item && item.id) await d.save("deadlines/" + item.id, doc);
    else await d.add("deadlines", { ...doc, createdAt: new Date().toISOString() });
    toast(doc.title + ": aviso 60 e 15 dias antes.");
    onDone();
  }
  return (
    <div className="sheet-body">
      <ChipSelect label="Área" small value={x.kind} onChange={v => set("kind", v)} options={KINDS} />
      {!item && PRESETS[x.kind].length > 0 && (
        <div className="portion-chips" role="group" aria-label="Sugestões">
          {PRESETS[x.kind].map(([t, m]) => <button key={t} type="button" aria-pressed={x.title === t} onClick={() => setX(s => ({ ...s, title: t, months: m }))}>{t}</button>)}
        </div>
      )}
      <Field label="O quê" wide><input type="text" maxLength={80} value={x.title} onChange={e => set("title", e.target.value)} placeholder="ex.: Cartão de cidadão" /></Field>
      <div className="row">
        <Field label="Data limite"><input type="date" value={x.due} onChange={e => set("due", e.target.value)} /></Field>
        <Field label="Repete"><select value={x.months} onChange={e => set("months", Number(e.target.value))}>{EVERY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      </div>
      {x.kind === "car" && <Field label="Ou aos quilómetros" hint="Opcional, para a revisão ou os pneus."><NumInput min="0" step="1000" value={x.km || ""} onChange={v => set("km", v)} /></Field>}
      <Field label="Nota" wide><input type="text" maxLength={140} value={x.note || ""} onChange={e => set("note", e.target.value)} placeholder="ex.: marcar no portal das Finanças" /></Field>
      <button type="button" className="btn primary lg block" onClick={save}>Guardar</button>
      {item && item.id && <DeleteBlock text="Apagar prazo" onConfirm={async () => { await d.remove("deadlines/" + item.id); onDone() }} />}
    </div>
  );
}

/** Marks a deadline as done: repeating ones move to the next date. */
export function useDeadlineDone() {
  const d = useData();
  const toast = useToast();
  return async x => {
    const next = afterDone(x, todayKey());
    await d.patch("deadlines/" + x.id, next);
    toast(next.done ? x.title + ": feito." : x.title + ": feito. O próximo fica a " + fmt(next.due) + ".");
  };
}

function Row({ x, onEdit, onDone }) {
  const d = useData();
  const st = statusOf(x);
  return (
    <li className={"dl-row " + st.level}>
      <span className="dl-ico" aria-hidden="true"><Ico name={ICON[x.kind] || "deadline"} size={20} /></span>
      <button type="button" className="main linkrow" onClick={() => onEdit(x)}>
        <b>{x.title}</b>
        <span className="muted small">{fmt(x.due)}, {whenText(st.n)}{x.months ? ", repete" : ""}{x.km ? ", ou aos " + x.km.toLocaleString("pt-PT") + " km" : ""}{x.note ? ". " + x.note : ""}</span>
      </button>
      <span className="inline-form">
        {(st.level === "late" || st.level === "soon" || st.level === "near") && <button type="button" className="btn small" onClick={() => onDone(x)}>Feito</button>}
        <DeleteButton label={"Apagar " + x.title} onConfirm={() => d.remove("deadlines/" + x.id)} />
      </span>
    </li>
  );
}

export function Deadlines() {
  const d = useData();
  const [edit, setEdit] = useState(null);
  const done = useDeadlineDone();
  const list = activeDeadlines(d.deadlines);
  const urgent = dueSoon(d.deadlines);
  const byKind = KINDS.map(([k, l]) => [k, l, list.filter(x => (x.kind || "other") === k && !urgent.some(u => u.id === x.id))]).filter(([, , xs]) => xs.length);
  return (
    <>
      <PageHead title="Prazos">
        <button type="button" className="btn primary" onClick={() => setEdit({})}><Ico name="plus" size={18} /> Prazo</button>
      </PageHead>
      <p className="muted">Documentos, carro, saúde, casa e contratos. Avisa 60 e 15 dias antes e no próprio dia; os que se repetem passam sozinhos para a data seguinte quando marcas Feito.</p>
      {urgent.length > 0 && (
        <Card title="A tratar já">
          <ul className="dl-list">{urgent.map(x => <Row key={x.id} x={x} onEdit={setEdit} onDone={done} />)}</ul>
        </Card>
      )}
      {byKind.map(([k, l, xs]) => (
        <Card key={k} title={l}>
          <ul className="dl-list">{xs.map(x => <Row key={x.id} x={x} onEdit={setEdit} onDone={done} />)}</ul>
        </Card>
      ))}
      {!list.length && <Empty>Começa pelos documentos: o cartão de cidadão ou de residência e a carta de condução. Depois a inspeção e o seguro do carro.</Empty>}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit && edit.id ? "Editar prazo" : "Novo prazo"}>
        {edit && <DeadlineForm item={edit.id ? edit : null} onDone={() => setEdit(null)} />}
      </Sheet>
    </>
  );
}

/** On Hoje: the deadlines that are late or within 15 days. */
export function DeadlinesMini() {
  const d = useData();
  const done = useDeadlineDone();
  const urgent = dueSoon(d.deadlines);
  if (!urgent.length) return null;
  return (
    <section className="card dl-mini">
      <div className="card-head"><h2>Prazos</h2><a className="linklike small" href="#prazos">ver todos</a></div>
      <ul className="dl-list">
        {urgent.slice(0, 3).map(x => (
          <li key={x.id} className={"dl-row " + x.st.level}>
            <span className="dl-ico" aria-hidden="true"><Ico name={ICON[x.kind] || "deadline"} size={20} /></span>
            <span className="main"><b>{x.title}</b><span className="muted small">{kindLabel(x.kind)}, {whenText(x.st.n)}</span></span>
            <button type="button" className="btn small" onClick={() => done(x)}>Feito</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
