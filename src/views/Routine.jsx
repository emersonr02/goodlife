import { useState } from "react";
import { BUFFER_OPTIONS, bufferOf } from "../lib/dayFlow.js";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Card, Chips, Empty, Field, PageHead } from "../ui/kit.jsx";
import { KINDS, activePeriod, blocksFor, inBlock, isSleep, routinePeriods } from "../lib/routine.js";
import { isWorkBlock } from "../lib/dayFlow.js";
import { nextPlanDay } from "../lib/training.js";
import { Ico } from "../ui/icons.jsx";
import { WorkButton } from "../ui/WorkTimes.jsx";
import { BlockEdit } from "../ui/BlockEdit.jsx";
import { fmtDate, nowHM, todayKey, shiftDay } from "../lib/dates.js";
import { clone, uid } from "../lib/format.js";
import { DayStrip } from "../ui/controls.jsx";

const DAYS = [["weekday", "Segunda a sexta"], ["saturday", "Sábado"], ["sunday", "Domingo"]];
const KIND_ICON = { work: "work", intern: "intern", gym: "gym", rest: "rest", free: "free", home: "home", sleep: "zzz" };

/** Today's blocks as a list: done, now (with its action) and later. Tapping one edits it. */
function TodayBlocks({ blocks, onEdit, routine, trainHref }) {
  const hm = nowHM();
  return (
    <ul className="today-blocks">
      {blocks.filter(b => !isSleep(b)).map((b, i) => {
        const now = inBlock(b, hm), done = !now && b.end <= hm && b.start <= hm;
        return (
          <li key={i} className={"tb " + (b.kind || "home") + (now ? " now" : "") + (done ? " done" : "")}>
            <button type="button" className="tb-main" onClick={() => onEdit(b)} aria-label={"Editar " + b.label}>
              <span className="tb-icon"><Ico name={KIND_ICON[b.kind] || "home"} size={20} /></span>
              <span className="tb-text"><b>{b.label}</b><span className="muted small num">{b.start}–{b.end}{done ? ", concluído" : b.moved ? ", ajustado hoje" : ""}</span></span>
              {now ? <span className="pill">Agora</span> : done ? <Ico name="check" size={18} /> : null}
            </button>
            {now && isWorkBlock(b) && <WorkButton routine={routine} />}
            {now && b.kind === "gym" && <a className="btn train tb-act" href={trainHref}>Começar treino</a>}
          </li>
        );
      })}
    </ul>
  );
}

function Blocks({ list, highlight }) {
  const hm = nowHM();
  return <div className="blocks">{list.map((b, i) => <div key={i} className={"blk " + (b.kind || "") + (highlight && inBlock(b, hm) ? " current" : "")}><span className="t">{b.start}{b.end && "–" + b.end}</span><span>{b.label}</span></div>)}</div>;
}

function PeriodEditor({ period, onChange }) {
  const set = (k, v) => onChange({ ...period, [k]: v });
  const setBlock = (day, i, k, v) => onChange({ ...period, blocks: { ...period.blocks, [day]: period.blocks[day].map((b, j) => j === i ? { ...b, [k]: v } : b) } });
  return (
    <div className="f">
      <div className="row">
        <Field label="Nome"><input type="text" maxLength={40} value={period.name || ""} onChange={e => set("name", e.target.value)} /></Field>
        <Field label="Começa em" hint="vazio = desde sempre"><input type="date" value={period.validFrom || ""} onChange={e => set("validFrom", e.target.value)} /></Field>
        <Field label="Acaba em" hint="vazio = sem fim"><input type="date" value={period.validUntil || ""} onChange={e => set("validUntil", e.target.value)} /></Field>
      </div>
      <Field label="Nota no topo" wide><input type="text" maxLength={400} value={period.note || ""} onChange={e => set("note", e.target.value)} /></Field>
      {DAYS.map(([dk, dl]) => (
        <div key={dk} className="ed">
          <h3>{dl}</h3>
          {(period.blocks[dk] || []).map((b, i) => (
            <div className="blk-row" key={i}>
              <input type="time" aria-label="Início" value={b.start || ""} onChange={e => setBlock(dk, i, "start", e.target.value)} />
              <input type="time" aria-label="Fim" value={b.end || ""} onChange={e => setBlock(dk, i, "end", e.target.value)} />
              <input type="text" aria-label="Atividade" maxLength={80} value={b.label || ""} onChange={e => setBlock(dk, i, "label", e.target.value)} />
              <select aria-label="Tipo" value={b.kind || "home"} onChange={e => setBlock(dk, i, "kind", e.target.value)}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              <button type="button" className="del" aria-label="Remover bloco" onClick={() => onChange({ ...period, blocks: { ...period.blocks, [dk]: period.blocks[dk].filter((_, j) => j !== i) } })}>×</button>
            </div>
          ))}
          <div><button type="button" className="btn" onClick={() => onChange({ ...period, blocks: { ...period.blocks, [dk]: [...(period.blocks[dk] || []), { start: "", end: "", label: "", kind: "home" }] } })}>Adicionar bloco</button></div>
        </div>
      ))}
    </div>
  );
}

const sortBlocks = list => list.filter(b => b.start && String(b.label || "").trim()).sort((a, b) => ((a.start < "05:00" ? "z" : "") + a.start).localeCompare((b.start < "05:00" ? "z" : "") + b.start));

export function RoutineView() {
  const d = useData();
  const toast = useToast();
  const periods = routinePeriods(d.routine);
  const active = activePeriod(d.routine, todayKey());
  const [selId, setSelId] = useState(null);
  const [view, setView] = useState("hoje");
  const [editBlock, setEditBlock] = useState(null);
  const todayBlocks = d.routine ? blocksFor(d.routine, new Date()).filter(b => !isSleep(b)) : [];
  const nowBlock = todayBlocks.find(b => inBlock(b, nowHM()));
  const plan = (d.config && d.config.workoutPlan) || [];
  const trainHref = "#treinar/" + Math.max(0, plan.length ? nextPlanDay(plan, d.workouts) : 0);
  const [draft, setDraft] = useState(null);
  const sel = periods.find(p => p.id === selId) || active;
  const wd = new Date().getDay();

  function startEdit(p) { setDraft(clone(p)) }
  function newPeriod() {
    const base = active ? clone(active) : { blocks: { weekday: [], saturday: [], sunday: [] } };
    const from = active && active.validUntil ? shiftDay(active.validUntil, 1) : todayKey();
    setDraft({ ...base, id: uid(), name: "Nova rotina", validFrom: from, validUntil: "", note: "" });
  }
  async function save() {
    const clean = { ...draft, blocks: Object.fromEntries(DAYS.map(([k]) => [k, sortBlocks(draft.blocks[k] || [])])) };
    const others = periods.filter(p => p.id !== clean.id);
    const all = [...others, clean].sort((a, b) => (a.validFrom || "").localeCompare(b.validFrom || ""));
    if (await d.save("config/routine", { ...(d.routine || {}), periods: all })) { toast("Rotina salva."); setSelId(clean.id); setDraft(null) }
  }
  async function removePeriod(id) {
    if (await d.save("config/routine", { ...(d.routine || {}), periods: periods.filter(p => p.id !== id) })) { toast("Rotina apagada."); setSelId(null); setDraft(null) }
  }

  if (draft) return (
    <>
      <PageHead title="Editar rotina" />
      <Card><PeriodEditor period={draft} onChange={setDraft} /></Card>
      <div className="savebar"><span>Alterações por salvar</span><span className="inline-form">
        {periods.some(p => p.id === draft.id) && periods.length > 1 && <button className="btn" onClick={() => removePeriod(draft.id)}>Apagar esta rotina</button>}
        <button className="btn" onClick={() => setDraft(null)}>Cancelar</button><button className="btn primary" onClick={save}>Salvar</button></span></div>
    </>
  );

  return (
    <>
      <PageHead title="Rotina" sub={todayBlocks.length ? todayBlocks.length + " blocos hoje" + (nowBlock ? ", agora: " + nowBlock.label.toLowerCase() : "") : null} />
      <div className="tabs-bar" role="tablist" aria-label="Rotina">
        {[["hoje", "Hoje"], ["semana", "Semana"]].map(([k, l]) => <button key={k} role="tab" aria-selected={view === k} className={view === k ? "on" : ""} onClick={() => setView(k)}>{l}</button>)}
      </div>
      {view === "hoje" && (todayBlocks.length ? <TodayBlocks blocks={todayBlocks} routine={d.routine} trainHref={trainHref} onEdit={setEditBlock} /> : <Empty>Sem rotina para hoje. Crie uma em Semana.</Empty>)}
      {editBlock && <BlockEdit block={editBlock} day={todayKey()} onClose={() => setEditBlock(null)} />}
      {view === "semana" && <span className="inline-form"><a className="btn soft small" href="#configurar/rotina">Refazer com perguntas</a>{sel && <button className="btn small" onClick={() => startEdit(sel)}>Editar</button>}<button className="btn small" onClick={newPeriod}>Nova rotina</button></span>}
      {periods.length > 1 && <Chips label="Rotinas" value={sel && sel.id} onChange={setSelId} options={periods.map(p => [p.id, (p.name || "Rotina") + (p === active ? " (atual)" : "")])} />}
      {view === "semana" && (!sel ? <Empty>Ainda sem rotina. Toque em "Nova rotina".</Empty> : (
        <>
          <p className="muted small">{sel.validFrom || sel.validUntil ? <>Válida {sel.validFrom ? "de " + fmtDate(sel.validFrom) : ""} {sel.validUntil ? "até " + fmtDate(sel.validUntil) : "em diante"}.</> : "Sem datas: vale sempre."} {sel === active && "É a rotina de hoje."}</p>
          <div className="legend">
            {[["--k-work", "Trabalho e projetos"], ["--money", "Estágio"], ["--train", "Ginásio"], ["--sleep", "Descanso e leitura"], ["--food", "Livre"], ["--panel-3", "Casa e preparação"]].map(([c, l]) => <span key={l} style={{ "--c": "var(" + c + ")" }}>{l}</span>)}
          </div>
          {DAYS.some(([dk]) => ((sel.blocks && sel.blocks[dk]) || []).length) && <div className="card"><DayStrip blocks={(sel.blocks && sel.blocks[wd === 0 ? "sunday" : wd === 6 ? "saturday" : "weekday"]) || []} hm={sel === active ? nowHM() : null} /></div>}
          {sel.note && <div className="note">{sel.note}</div>}
          <div className="days3">
            {DAYS.map(([dk, dl]) => <Card key={dk} title={dl}><Blocks list={(sel.blocks && sel.blocks[dk]) || []} highlight={sel === active && (dk === "weekday" ? wd >= 1 && wd <= 5 : dk === "saturday" ? wd === 6 : wd === 0)} />{dk === "weekday" && sel.weekdayNote && <p className="muted small" style={{ margin: 0 }}>{sel.weekdayNote}</p>}</Card>)}
          </div>
          <Card title="Dia real">
            <p className="muted small" style={{ margin: 0 }}>Ao começar um treino, o ginásio do dia passa para a hora real. Depois dele fica uma folga para banho e deslocamento, e o trabalho é calculado a partir daí. O resto do dia se ajusta.</p>
            <p className="food-sec">Folga depois do treino</p>
            <div className="slot-chips">{BUFFER_OPTIONS.map(m => <button key={m} type="button" aria-pressed={bufferOf(d.routine) === m} onClick={async () => { if (await d.patch("config/routine", { buffer: m })) toast("Folga de " + m + " min depois do treino.") }}>{m} min</button>)}</div>
          </Card>
        </>
      ))}
    </>
  );
}
